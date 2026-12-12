import { useMemo } from 'react'
import { Link } from 'react-router'
import { format, parseISO } from 'date-fns'
import { Sparkles, WashingMachine } from 'lucide-react'
import { Button, EmptyState, PageHeader, Skeleton } from '@/components/common'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { useClothingItems } from '@/features/clothing/hooks'
import type { ClothingItem } from '@/features/clothing/types'
import { useSetLaundry } from '@/features/laundry/hooks'
import { groupLaundry } from '@/features/laundry/laundry'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function LaundryPage() {
  useDocumentTitle('Laundry')
  const { data, isPending, error } = useClothingItems()
  const { worn, inLaundry } = useMemo(() => groupLaundry(data ?? []), [data])
  const set = useSetLaundry()

  return (
    <>
      <PageHeader title="Laundry" back="/" subtitle="Mark pieces clean after washing. Worn pieces only go in the laundry if you say so." />
      <div className="px-5 pb-10 md:max-w-xl lg:px-10">
        {isPending ? (
          <Skeleton className="h-60 rounded-2xl" />
        ) : error ? (
          <p role="alert" className="text-[15px] text-muted">{error.message}</p>
        ) : worn.length + inLaundry.length === 0 ? (
          <EmptyState icon={<Sparkles />} title="Everything is clean" description="Pieces you wear show up here, so you can send them to the laundry and mark them clean after washing." />
        ) : (
          <div className="space-y-9">
            <Group
              title="In the laundry"
              items={inLaundry}
              empty="Nothing in the laundry."
              bulk={inLaundry.length > 1 ? { label: 'All washed', onClick: () => set.mutate({ ids: inLaundry.map((i) => i.id), status: 'clean' }) } : undefined}
              actions={(i) => [{ label: 'Clean', primary: true, onClick: () => set.mutate({ ids: [i.id], status: 'clean' }) }]}
            />
            <Group
              title="Worn since washing"
              items={worn}
              empty="Nothing worn since its last wash."
              bulk={worn.length > 1 ? { label: 'All to laundry', onClick: () => set.mutate({ ids: worn.map((i) => i.id), status: 'in_laundry' }) } : undefined}
              actions={(i) => [
                { label: 'Laundry', onClick: () => set.mutate({ ids: [i.id], status: 'in_laundry' }) },
                { label: 'Clean', primary: true, onClick: () => set.mutate({ ids: [i.id], status: 'clean' }) },
              ]}
            />
          </div>
        )}
      </div>
    </>
  )
}

interface Action {
  label: string
  primary?: boolean
  onClick: () => void
}

function Group({ title, items, empty, bulk, actions }: { title: string; items: ClothingItem[]; empty: string; bulk?: { label: string; onClick: () => void }; actions: (i: ClothingItem) => Action[] }) {
  const id = title.toLowerCase().replace(/\W+/g, '-')
  return (
    <section aria-labelledby={id}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id={id} className="text-sm font-medium">
          {title} <span className="font-normal text-muted">· {items.length}</span>
        </h2>
        {bulk && (
          <Button variant="ghost" size="sm" icon={<WashingMachine className="size-4" />} onClick={bulk.onClick}>
            {bulk.label}
          </Button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-[15px] text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {items.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-2">
              <Link to={`/wardrobe/${i.id}`} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-80">
                <ItemPhoto path={i.thumbnail_path} alt="" className="aspect-[4/5] w-11 shrink-0 rounded-lg" />
                <span className="min-w-0">
                  <span className="block truncate text-[15px]">{i.name}</span>
                  {i.last_worn_on && <span className="block text-[12px] text-muted">Last worn {format(parseISO(i.last_worn_on), 'd MMM')}</span>}
                </span>
              </Link>
              <div className="flex shrink-0 gap-1.5">
                {actions(i).map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={a.onClick}
                    aria-label={`${a.label}: ${i.name}`}
                    className={a.primary ? 'h-9 rounded-full bg-ink px-3.5 text-[13px] text-on-ink' : 'h-9 rounded-full bg-fill px-3.5 text-[14px] text-tint active:opacity-60'}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
