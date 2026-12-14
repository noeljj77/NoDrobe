import { useRef, type ChangeEvent } from 'react'
import { Camera, Images } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/utils/cn'

const MAX_INPUT_BYTES = 40 * 1024 * 1024

interface PhotoPickerProps {
  onPick: (file: File) => void
  /** "large" for the first step of adding an item; "compact" for replacing a photo; "icons" for a narrow photo slot. */
  variant?: 'large' | 'compact' | 'icons'
  /** With "icons": what the buttons do, e.g. "Add back photo" (read out as "… with the camera"). */
  labelPrefix?: string
  /** Test id of the library input (only one per screen may use the default). */
  testId?: string
}

/**
 * Camera and photo-library buttons. On iPhone, `capture` opens the camera
 * directly; without it Safari offers the photo library. Desktop browsers
 * show a file dialog for both.
 */
export function PhotoPicker({ onPick, variant = 'large', labelPrefix = 'Choose photo', testId = 'photo-library-input' }: PhotoPickerProps) {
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

  const inputs = (
    <>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={handle} />
      <input ref={libraryRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={handle} data-testid={testId} />
    </>
  )

  if (variant === 'icons') {
    const icon = 'flex h-10 flex-1 items-center justify-center rounded-full bg-fill text-tint transition-opacity active:opacity-60'
    return (
      <div className="flex gap-2">
        <button type="button" className={icon} onClick={() => cameraRef.current?.click()} aria-label={`${labelPrefix} with the camera`}>
          <Camera className="size-[18px]" strokeWidth={1.75} aria-hidden />
        </button>
        <button type="button" className={icon} onClick={() => libraryRef.current?.click()} aria-label={`${labelPrefix} from the photo library`}>
          <Images className="size-[18px]" strokeWidth={1.75} aria-hidden />
        </button>
        {inputs}
      </div>
    )
  }

  const large = variant === 'large'
  const button = cn(
    'flex items-center transition-opacity active:opacity-60',
    large ? 'flex-col items-start gap-3 rounded-[20px] bg-field p-5 text-left [&_svg]:text-tint' : 'h-10 justify-center gap-1.5 rounded-full bg-fill px-2 text-[14px] font-medium text-tint',
    '[&_svg]:shrink-0',
  )

  return (
    <div className={cn('grid grid-cols-2', large ? 'gap-3' : 'gap-2')}>
      <button type="button" className={button} onClick={() => cameraRef.current?.click()}>
        <Camera className={large ? 'size-7' : 'size-4'} strokeWidth={1.5} aria-hidden />
        <span>
          <span className={cn('block whitespace-nowrap', large && 'text-[15px] font-medium')}>{large ? 'Take photo' : 'Camera'}</span>
          {large && <span className="mt-0.5 block text-[13px] text-muted">Opens the camera</span>}
        </span>
      </button>
      <button type="button" className={button} onClick={() => libraryRef.current?.click()}>
        <Images className={large ? 'size-7' : 'size-4'} strokeWidth={1.5} aria-hidden />
        <span>
          <span className={cn('block', large && 'text-[15px] font-medium')}>{large ? 'Photo library' : 'Library'}</span>
          {large && <span className="mt-0.5 block text-[13px] text-muted">Pick an existing photo</span>}
        </span>
      </button>
      {inputs}
    </div>
  )
}
