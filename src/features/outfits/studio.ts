import type { CategoryIndex, ClothingItem } from '@/features/clothing/types'
import { recommend, toCandidates } from '@/services/recommendation/engine'
import { orderSelection } from './builder'
import { ROLE_BY_ID, roleForItem, roleOrder } from './roles'
import type { OutfitRole, Selection } from './types'

/** One swipeable row of the outfit editor: a slot and the piece it shows. */
export interface StudioRow {
  key: string
  role: OutfitRole
  /** Null when the wardrobe has nothing for this slot yet. */
  itemId: string | null
  /** Kept as it is when the rest is shuffled. */
  locked: boolean
}

const DEFAULT_ROLES: readonly OutfitRole[] = ['top', 'bottom', 'footwear']
let made = 0
/** Rows kept in a draft, with keys of their own again (the counter starts over with the app). */
export const rowsFromDraft = (rows: readonly StudioRow[], exists: (itemId: string) => boolean): StudioRow[] =>
  rows.map((r) => row(r.role, r.itemId && exists(r.itemId) ? r.itemId : null, r.locked))
const row = (role: OutfitRole, itemId: string | null, locked = false): StudioRow => ({ key: `${role}-${++made}`, role, itemId, locked })

const inOrder = (rows: StudioRow[]) =>
  rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => roleOrder(a.r.role) - roleOrder(b.r.role) || a.i - b.i)
    .map(({ r }) => r)

/**
 * The clothes a row swipes through: what belongs in its slot (anything, for an extra piece),
 * without pieces other rows already wear. Clothes in the laundry come last.
 */
export function optionsFor(target: StudioRow, rows: readonly StudioRow[], items: readonly ClothingItem[], categories: CategoryIndex): ClothingItem[] {
  const elsewhere = new Set(rows.filter((r) => r.key !== target.key).map((r) => r.itemId))
  const fits = items.filter(
    (i) => i.id === target.itemId || (!elsewhere.has(i.id) && (target.role === 'other' || roleForItem(i, categories) === target.role)),
  )
  const washing = (i: ClothingItem) => i.laundry_status === 'in_laundry'
  return [...fits.filter((i) => !washing(i)), ...fits.filter(washing)]
}

/**
 * Pieces that go together for a new outfit's rows, so it opens on something worth
 * wearing. Empty when there's no good match; the rows then show the newest pieces.
 */
export function suggestPieces(roles: readonly OutfitRole[], items: readonly ClothingItem[], categories: CategoryIndex, today: string, seed: number, start?: ClothingItem): ReadonlyMap<OutfitRole, string> {
  const startRole = start && roleForItem(start, categories)
  const wanted = (role: OutfitRole) => (startRole === 'full_body' ? role !== 'top' && role !== 'bottom' : role !== 'full_body') || role === startRole
  const fitting = toCandidates(items, categories).filter(
    (c) => c.item.id === start?.id || (c.role !== startRole && roles.includes(c.role) && wanted(c.role)),
  )
  // The editor is all pictures: pieces without one only step in where a slot has nothing else.
  const pictured = new Set(fitting.filter((c) => c.item.thumbnail_path).map((c) => c.role))
  const candidates = fitting.filter((c) => c.item.thumbnail_path || c.item.id === start?.id || !pictured.has(c.role))
  const found = recommend({ candidates, prefs: { accessories: roles.includes('accessory'), allowPartial: true }, today, seed })
  return new Map(found.ok ? found.recommendation.pieces.map((p) => [p.role, p.item.id]) : [])
}

/** A new outfit: each remembered row showing its suggested piece, or else the first that fits; built around `start` if given. */
export function startRows(
  roles: readonly OutfitRole[],
  items: readonly ClothingItem[],
  categories: CategoryIndex,
  start?: ClothingItem,
  suggested: ReadonlyMap<OutfitRole, string> = new Map(),
): StudioRow[] {
  let rows: StudioRow[] = []
  for (const role of roles) {
    const next = row(role, null)
    const options = optionsFor(next, rows, items, categories)
    next.itemId = (options.find((i) => i.id === suggested.get(role)) ?? options[0])?.id ?? null
    // An empty core slot says what's missing; an empty extra would only be clutter.
    if (next.itemId || DEFAULT_ROLES.includes(role)) rows.push(next)
  }
  if (start) rows = addRow(rows, roleForItem(start, categories), start.id, true)
  return inOrder(rows)
}

export const rowsFromSelection = (selection: readonly Selection[]) => inOrder(selection.map((s) => row(s.role, s.itemId)))

export const selectionOf = (rows: readonly StudioRow[]): Selection[] =>
  orderSelection(rows.flatMap((r) => (r.itemId ? [{ itemId: r.itemId, role: r.role }] : [])))

/**
 * Wear one more piece. A slot that holds one piece is replaced; a full outfit (a saree, say)
 * takes the place of top and bottom, and the other way round.
 */
export function addRow(rows: readonly StudioRow[], role: OutfitRole, itemId: string | null, locked = false): StudioRow[] {
  const clears = (r: StudioRow) =>
    (itemId !== null && r.itemId === itemId) ||
    (ROLE_BY_ID.get(role)?.single && r.role === role) ||
    (role === 'full_body' && (r.role === 'top' || r.role === 'bottom')) ||
    ((role === 'top' || role === 'bottom') && r.role === 'full_body')
  return inOrder([...rows.filter((r) => !clears(r)), row(role, itemId, locked)])
}

/** Another look at random: every unlocked row gets a different clean piece where there is one. */
export function shuffleRows(rows: readonly StudioRow[], items: readonly ClothingItem[], categories: CategoryIndex, random: () => number = Math.random): StudioRow[] {
  let next = [...rows]
  for (const r of rows) {
    if (r.locked) continue
    const others = optionsFor(r, next, items, categories).filter((i) => i.id !== r.itemId)
    const clean = others.filter((i) => i.laundry_status !== 'in_laundry')
    const pool = clean.length ? clean : others
    if (pool.length === 0) continue
    const pick = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!
    next = next.map((x) => (x.key === r.key ? { ...x, itemId: pick.id } : x))
  }
  return next
}

/** The rows a new outfit starts with, as the owner last arranged them on this device. */
const LAYOUT_KEY = 'nodrobe.outfit.rows'

export function loadLayout(): OutfitRole[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null')
    if (Array.isArray(saved)) {
      const roles = saved.filter((r): r is OutfitRole => ROLE_BY_ID.has(r as OutfitRole)).slice(0, 8)
      if (roles.length) return roles
    }
  } catch {
    // Private browsing or a damaged note: start with the usual rows.
  }
  return [...DEFAULT_ROLES]
}

export function saveLayout(rows: readonly StudioRow[]): void {
  try {
    if (rows.length) localStorage.setItem(LAYOUT_KEY, JSON.stringify(rows.map((r) => r.role)))
  } catch {
    // Not worth mentioning: only the starting rows are forgotten.
  }
}
