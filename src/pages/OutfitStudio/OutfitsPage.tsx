import { Layers } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/common'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function OutfitsPage() {
  useDocumentTitle('Outfits')
  return (
    <>
      <PageHeader title="Outfits" count={0} />
      <div className="px-5 lg:px-10">
        <EmptyState
          icon={<Layers />}
          title="No outfits yet"
          description="Pick a top, a bottom and shoes from your wardrobe, add accessories if you like, and save the look here."
        />
      </div>
    </>
  )
}
