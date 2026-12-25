import { useEffect, useId, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/utils/cn'
import { MAX_TAG_LENGTH, MAX_TAGS, parseTags } from '@/features/outfits/schema'

interface TagInputProps {
  label: string
  value: string[]
  onChange: (tags: string[]) => void
  error?: string
  /** So the form can move to this field when it needs attention. */
  inputRef?: Ref<HTMLInputElement>
}

/** Free-form tags: type and press Return or comma; tap a tag to remove it. One that's too long goes back into the field to shorten. */
export function TagInput({ label, value, onChange, error, inputRef }: TagInputProps) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const tooLong = value.find((t) => t.length > MAX_TAG_LENGTH)
  // The long tag pushes the field down, maybe under the Save bar: keep the message in sight.
  const message = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (tooLong) message.current?.scrollIntoView({ block: 'nearest' })
  }, [tooLong])
  const problem = tooLong ? `Tags can be up to ${MAX_TAG_LENGTH} characters. Tap the long one to shorten it.` : error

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
            onClick={(e) => {
              onChange(value.filter((t) => t !== tag))
              if (tag.length <= MAX_TAG_LENGTH) return
              setDraft(tag)
              e.currentTarget.parentElement?.querySelector('input')?.focus()
            }}
            className={cn(
              'inline-flex min-h-9 max-w-full items-center gap-1 rounded-[1.125rem] bg-surface px-3 py-1 text-left text-[15px] dark:bg-well',
              tag.length > MAX_TAG_LENGTH && 'text-danger',
            )}
            aria-label={tag.length > MAX_TAG_LENGTH ? `Shorten tag ${tag}` : `Remove tag ${tag}`}
          >
            <span className="min-w-0">{tag}</span>
            <X className="size-3.5 shrink-0 text-muted" aria-hidden />
          </button>
        ))}
        <input
          id={id}
          ref={inputRef}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={commit}
          enterKeyHint="done"
          disabled={value.length >= MAX_TAGS && !draft}
          placeholder={value.length ? '' : 'e.g. rainy day, layered'}
          className="h-9 min-w-[8rem] flex-1 bg-transparent px-2 outline-none placeholder:text-muted"
        />
      </div>
      {problem && (
        <p ref={message} id={`${id}-problem`} role="alert" className="text-[13px] text-danger">
          {problem}
        </p>
      )}
    </div>
  )
}
