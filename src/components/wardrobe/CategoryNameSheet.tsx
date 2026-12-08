import { useState, type FormEvent } from 'react'
import { BottomSheet, Button, TextField } from '@/components/common'
import { MAX_CATEGORY_NAME } from '@/features/clothing/categories'

interface CategoryNameSheetProps {
  open: boolean
  onClose: () => void
  title: string
  initialName?: string
  submitLabel: string
  onSubmit: (name: string) => Promise<unknown>
}

/** Small sheet for naming a clothing type (create or rename). */
export function CategoryNameSheet({ open, onClose, title, initialName = '', submitLabel, onSubmit }: CategoryNameSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      {/* Remount per open so the field starts from initialName each time. */}
      {open && <NameForm initialName={initialName} submitLabel={submitLabel} onSubmit={onSubmit} onDone={onClose} />}
    </BottomSheet>
  )
}

function NameForm({ initialName, submitLabel, onSubmit, onDone }: { initialName: string; submitLabel: string; onSubmit: (name: string) => Promise<unknown>; onDone: () => void }) {
  const [name, setName] = useState(initialName)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError('Enter a name')
    if (trimmed.length > MAX_CATEGORY_NAME) return setError(`Use ${MAX_CATEGORY_NAME} characters or fewer`)
    setBusy(true)
    try {
      await onSubmit(trimmed)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-5 pb-5" noValidate>
      <TextField
        label="Name"
        value={name}
        onChange={(e) => {
          setName(e.target.value)
          setError(undefined)
        }}
        error={error}
        data-autofocus
        autoCapitalize="sentences"
        maxLength={MAX_CATEGORY_NAME + 10}
        placeholder="e.g. Kurta sets"
      />
      <Button type="submit" fullWidth loading={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
