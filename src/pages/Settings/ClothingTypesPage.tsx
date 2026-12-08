import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, IconButton, PageHeader, Skeleton } from '@/components/common'
import { CategoryNameSheet } from '@/components/wardrobe/CategoryNameSheet'
import { useAuth } from '@/app/providers/AuthProvider'
import { useCategories, useCategoryMutations, useClothingItems } from '@/features/clothing/hooks'
import type { Category } from '@/features/clothing/types'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

type SheetState = { mode: 'create'; parent: Category } | { mode: 'rename'; category: Category } | null

export function ClothingTypesPage() {
  useDocumentTitle('Clothing types')
  const { user } = useAuth()
  const { index, isPending } = useCategories()
  const { data: items = [] } = useClothingItems()
  const { create, rename, remove } = useCategoryMutations()
  const [sheet, setSheet] = useState<SheetState>(null)

  const usage = useMemo(() => {
    const counts = new Map<string, number>()
    for (const i of items) if (i.subcategory_id) counts.set(i.subcategory_id, (counts.get(i.subcategory_id) ?? 0) + 1)
    return counts
  }, [items])

  const onDelete = (c: Category) => {
    const used = usage.get(c.id) ?? 0
    if (used > 0) {
      toast.error(`“${c.name}” is used by ${used === 1 ? '1 piece' : `${used} pieces`}. Change their type first.`)
      return
    }
    if (!window.confirm(`Delete the type “${c.name}”?`)) return
    remove.mutate(c, { onSuccess: () => toast.success(`Deleted “${c.name}”`), onError: (e) => toast.error(e.message) })
  }

  return (
    <>
      <PageHeader
        title="Clothing types"
        back="/settings"
        subtitle="The built-in types cover most clothes. Add your own under any category; they appear when adding or filtering clothes."
      />
      <div className="px-5 pb-10 lg:px-10">
        {isPending ? (
          <Skeleton className="h-64 rounded-[var(--radius-photo)]" />
        ) : (
          <div className="flex flex-col gap-8">
            {index.topLevel
              .filter((p) => p.user_id === null)
              .map((parent) => {
                const children = index.children.get(parent.id) ?? []
                const custom = children.filter((c) => c.user_id !== null)
                const builtIn = children.filter((c) => c.user_id === null)
                return (
                  <section key={parent.id} aria-labelledby={`cat-${parent.id}`}>
                    <div className="mb-2 flex items-baseline justify-between">
                      <h2 id={`cat-${parent.id}`} className="font-display text-xl tracking-[-0.01em]">
                        {parent.name}
                      </h2>
                      <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setSheet({ mode: 'create', parent })}>
                        Add type
                      </Button>
                    </div>

                    {custom.length > 0 && (
                      <ul className="mb-3 divide-y divide-line overflow-hidden rounded-[var(--radius-photo)] border border-line bg-surface">
                        {custom.map((c) => (
                          <li key={c.id} className="flex min-h-14 items-center gap-2 pr-2 pl-4">
                            <span className="flex-1 text-[15px]">
                              {c.name}
                              <span className="ml-2 text-sm text-muted">{usage.get(c.id) ? `${usage.get(c.id)} ${usage.get(c.id) === 1 ? 'piece' : 'pieces'}` : 'Unused'}</span>
                            </span>
                            <IconButton label={`Rename ${c.name}`} onClick={() => setSheet({ mode: 'rename', category: c })}>
                              <Pencil className="size-4" strokeWidth={1.5} />
                            </IconButton>
                            <IconButton label={`Delete ${c.name}`} onClick={() => onDelete(c)} className="text-danger">
                              <Trash2 className="size-4" strokeWidth={1.5} />
                            </IconButton>
                          </li>
                        ))}
                      </ul>
                    )}

                    <p className="text-[14px] leading-relaxed text-muted">
                      {builtIn.map((c) => c.name).join(' · ')}
                    </p>
                  </section>
                )
              })}
          </div>
        )}
      </div>

      <CategoryNameSheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet?.mode === 'rename' ? `Rename “${sheet.category.name}”` : `New type in ${sheet?.mode === 'create' ? sheet.parent.name : ''}`}
        initialName={sheet?.mode === 'rename' ? sheet.category.name : ''}
        submitLabel={sheet?.mode === 'rename' ? 'Save' : 'Add type'}
        onSubmit={async (name) => {
          if (!sheet || !user) return
          if (sheet.mode === 'create') {
            await create.mutateAsync({ parentId: sheet.parent.id, name, userId: user.id })
            toast.success(`Added “${name}” to ${sheet.parent.name}`)
          } else {
            await rename.mutateAsync({ id: sheet.category.id, name })
            toast.success('Type renamed')
          }
        }}
      />
    </>
  )
}
