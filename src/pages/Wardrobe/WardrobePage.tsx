import { useState } from 'react'
import { Shirt } from 'lucide-react'
import { Chip, ChipRow, EmptyState, PageHeader } from '@/components/common'
import { WARDROBE_SECTIONS, type WardrobeSectionSlug } from '@/constants/categories'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function WardrobePage() {
  useDocumentTitle('Wardrobe')
  const [section, setSection] = useState<WardrobeSectionSlug>('all')
  const current = WARDROBE_SECTIONS.find((s) => s.slug === section)

  return (
    <>
      <PageHeader title="Wardrobe" count={0} />
      <div className="px-5 lg:px-10">
        <ChipRow label="Wardrobe sections">
          {WARDROBE_SECTIONS.map((s) => (
            <Chip key={s.slug} selected={s.slug === section} onClick={() => setSection(s.slug)}>
              {s.label}
            </Chip>
          ))}
        </ChipRow>
        <EmptyState
          className="mt-6"
          icon={<Shirt />}
          title={section === 'all' ? 'Your wardrobe is empty' : `No ${current?.label.toLowerCase()} yet`}
          description="Each piece you photograph appears here, ready to search, filter and build outfits with."
        />
      </div>
    </>
  )
}
