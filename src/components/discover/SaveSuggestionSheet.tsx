import { useState } from 'react'
import { Heart } from 'lucide-react'
import { BottomSheet, Button, TextField } from '@/components/common'
import { cn } from '@/utils/cn'

interface Props {
  open: boolean
  onClose: () => void
  defaultName: string
  defaultFavourite: boolean
  saving: boolean
  onSave: (values: { name: string; favourite: boolean }) => void
}

/** Name a suggestion and save it to My Outfits. Remount (key) to reset. */
export function SaveSuggestionSheet({ open, onClose, defaultName, defaultFavourite, saving, onSave }: Props) {
  const [name, setName] = useState(defaultName)
  const [favourite, setFavourite] = useState(defaultFavourite)
  const trimmed = name.trim()
  const error = trimmed.length === 0 ? 'Give the outfit a name' : trimmed.length > 80 ? 'Keep it under 80 characters' : undefined

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Save to My Outfits"
      footer={
        <Button fullWidth loading={saving} disabled={!!error} onClick={() => onSave({ name: trimmed, favourite })}>
          Save outfit
        </Button>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!error) onSave({ name: trimmed, favourite })
        }}
      >
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} error={name ? error : undefined} data-autofocus maxLength={90} />
        <label className="flex min-h-12 cursor-pointer items-center justify-between rounded-xl border border-line bg-surface px-4">
          <span className="flex items-center gap-3 text-[15px]">
            <Heart className={cn('size-5', favourite && 'fill-current')} strokeWidth={1.5} aria-hidden />
            Favourite
          </span>
          <input type="checkbox" checked={favourite} onChange={(e) => setFavourite(e.target.checked)} className="size-5 accent-[var(--c-ink)]" />
        </label>
      </form>
    </BottomSheet>
  )
}
