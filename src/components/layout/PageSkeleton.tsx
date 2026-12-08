import { Skeleton } from '@/components/common'

export function PageSkeleton() {
  return (
    <div className="px-5 pt-16 lg:px-10" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-11 w-48 rounded-lg" />
      <div className="mt-8 grid grid-cols-2 gap-3">
        <Skeleton className="aspect-[4/5]" />
        <Skeleton className="aspect-[4/5]" />
        <Skeleton className="aspect-[4/5]" />
        <Skeleton className="aspect-[4/5]" />
      </div>
    </div>
  )
}
