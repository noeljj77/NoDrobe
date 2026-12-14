import { useId, useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { MAX_TAGS, parseTags } from '@/features/outfits/schema'

interface TagInputProps {
  label: string
  value: string[]
  onChange: (tags: string[]) => void
  error?: string
}

/** Free-form tags: type and press Return or comma; tap a tag to remove it. */
export function TagInput({ label, value, onChange, error }: TagInputProps) {
  const id = useId()
  const [draft, setDraft] = useState('')

  const commit = () => {
    if (!draft.trim()) return
    onChange(parseTags(draft, value))
    setDraft('')
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      commit()
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] font-medium">
        {label}
        <span className="ml-2 font-normal text-muted">Optional, up to {MAX_TAGS}</span>
      </label>
      <div className="flex min-h-12 flex-wrap items-center gap-1.5 rounded-[14px] bg-field px-2 py-1.5 focus-within:shadow-[0_0_0_2px_var(--c-ink)]">
        {value.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => onChange(value.filter((t) => t !== tag))}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-surface px-3 text-[15px] dark:bg-well"
            aria-label={`Remove tag ${tag}`}
          >
            {tag}
            <X className="size-3.5 text-muted" aria-hidden />
          </button>
        ))}
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={commit}
          enterKeyHint="done"
          disabled={value.length >= MAX_TAGS}
          placeholder={value.length ? '' : 'e.g. rainy day, layered'}
          className="h-9 min-w-[8rem] flex-1 bg-transparent px-2 text-[15px] outline-none placeholder:text-muted"
        />
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
