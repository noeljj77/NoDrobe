import { useRef, type ChangeEvent } from 'react'
import { Camera, Images } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/utils/cn'

const MAX_INPUT_BYTES = 40 * 1024 * 1024

interface PhotoPickerProps {
  onPick: (file: File) => void
  /** "large" for the first step of adding an item; "compact" for replacing a photo. */
  variant?: 'large' | 'compact'
}

/**
 * Camera and photo-library buttons. On iPhone, `capture` opens the camera
 * directly; without it Safari offers the photo library. Desktop browsers
 * show a file dialog for both.
 */
export function PhotoPicker({ onPick, variant = 'large' }: PhotoPickerProps) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const libraryRef = useRef<HTMLInputElement>(null)

  const handle = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow picking the same file again
    if (!file) return
    if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) {
      toast.error('Choose a photo (JPEG, PNG, HEIC or WebP).')
      return
    }
    if (file.size > MAX_INPUT_BYTES) {
      toast.error('This photo is over 40 MB. Choose a smaller one.')
      return
    }
    onPick(file)
  }

  const large = variant === 'large'
  const button = cn(
    'flex items-center gap-3 rounded-[var(--radius-photo)] border border-line bg-surface text-left transition-colors active:bg-well',
    large ? 'flex-col items-start p-5' : 'h-11 justify-center px-4 text-sm',
  )

  return (
    <div className={cn('grid gap-3', large ? 'grid-cols-2' : 'grid-cols-2')}>
      <button type="button" className={button} onClick={() => cameraRef.current?.click()}>
        <Camera className={large ? 'size-7' : 'size-4'} strokeWidth={1.25} aria-hidden />
        <span>
          <span className={cn('block whitespace-nowrap', large && 'text-[15px] font-medium')}>{large ? 'Take photo' : 'Camera'}</span>
          {large && <span className="mt-0.5 block text-[13px] text-muted">Opens the camera</span>}
        </span>
      </button>
      <button type="button" className={button} onClick={() => libraryRef.current?.click()}>
        <Images className={large ? 'size-7' : 'size-4'} strokeWidth={1.25} aria-hidden />
        <span>
          <span className={cn('block', large && 'text-[15px] font-medium')}>{large ? 'Photo library' : 'Library'}</span>
          {large && <span className="mt-0.5 block text-[13px] text-muted">Pick an existing photo</span>}
        </span>
      </button>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={handle} />
      <input ref={libraryRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={handle} data-testid="photo-library-input" />
    </div>
  )
}
