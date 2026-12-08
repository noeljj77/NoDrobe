import { BarChart3 } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/common'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function StatisticsPage() {
  useDocumentTitle('Statistics')
  return (
    <>
      <PageHeader title="Statistics" back="/" />
      <div className="px-5 lg:px-10">
        <EmptyState
          icon={<BarChart3 />}
          title="No statistics yet"
          description="As you add clothes and log what you wear, this shows your most and least worn pieces, wardrobe value and habits over time."
        />
      </div>
    </>
  )
}
