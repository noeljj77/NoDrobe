import { Compass } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/common'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function DiscoverPage() {
  useDocumentTitle('Discover')
  return (
    <>
      <PageHeader title="Discover" subtitle="Outfit ideas made only from clothes you own." />
      <div className="px-5 lg:px-10">
        <EmptyState
          icon={<Compass />}
          title="Discover needs a few pieces first"
          description="Add at least one top, one bottom and one pair of shoes. NoDrobe will then suggest combinations by occasion, colour, style and weather."
        />
      </div>
    </>
  )
}
