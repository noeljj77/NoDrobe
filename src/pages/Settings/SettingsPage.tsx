import { useState } from 'react'
import { Info, LogOut, Smartphone, Tags, UserRound, WashingMachine } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/app/providers/AuthProvider'
import { useProfile } from '@/features/profile/useProfile'
import { ListGroup, ListRowButton, ListRowLink, ListRowStatic, PageHeader, SegmentedControl } from '@/components/common'
import { useTheme } from '@/app/providers/ThemeProvider'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import type { ThemePreference } from '@/utils/theme'
import { useLaundryReminder, useSaveLaundryReminder } from '@/features/laundry/hooks'
import { DEFAULT_REMINDER, REMINDER_THRESHOLDS } from '@/features/laundry/laundry'

const THEME_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const satisfies readonly { value: ThemePreference; label: string }[]

export function SettingsPage() {
  useDocumentTitle('Settings')
  const { preference, setPreference } = useTheme()
  const { user, signOut } = useAuth()
  const { data: profile } = useProfile()
  const [signingOut, setSigningOut] = useState(false)

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await signOut()
    } catch (error) {
      setSigningOut(false)
      toast.error("Couldn't sign out", { description: error instanceof Error ? error.message : undefined })
    }
  }

  return (
    <>
      <PageHeader title="Settings" back="/" />
      <div className="px-5 lg:px-10">
        <section className="mb-7">
          <h2 className="mb-2 px-1 text-sm text-muted">Appearance</h2>
          <SegmentedControl label="Theme" value={preference} options={THEME_OPTIONS} onChange={setPreference} />
        </section>

        <ListGroup title="Wardrobe">
          <ListRowLink to="/settings/types" icon={<Tags />} label="Clothing types" description="Add your own types, like Kurta sets" />
        </ListGroup>

        <LaundrySettings />

        <ListGroup title="Account">
          <ListRowStatic icon={<UserRound />} label={profile?.display_name ?? "Signed in"} description={user?.email} />
          <ListRowButton
            icon={<LogOut />}
            label={signingOut ? "Signing out…" : "Sign out"}
            onClick={() => void handleSignOut()}
          />
        </ListGroup>

        <ListGroup title="App">
          <ListRowLink to="/install" icon={<Smartphone />} label="Install on iPhone" />
          <ListRowStatic icon={<Info />} label="About NoDrobe" description="Your wardrobe, figured out." trailing={`v${__APP_VERSION__}`} />
        </ListGroup>
      </div>
    </>
  )
}

function LaundrySettings() {
  const { data } = useLaundryReminder()
  const save = useSaveLaundryReminder()
  const reminder = data ?? DEFAULT_REMINDER
  return (
    <ListGroup title="Laundry">
      <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2.5">
        <WashingMachine className="size-5 shrink-0" strokeWidth={1.5} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px]">Laundry reminder</span>
          <span className="block text-[13px] text-muted">A note on Home when the laundry piles up. No notifications.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={reminder.enabled}
          disabled={!data}
          onChange={(e) => save.mutate({ ...reminder, enabled: e.target.checked })}
          className="size-5 accent-[var(--c-ink)]"
        />
      </label>
      {reminder.enabled && (
        <div className="px-4 py-3">
          <p className="mb-2 text-[13px] text-muted">Remind me when this many pieces are in the laundry</p>
          <SegmentedControl
            label="Reminder threshold"
            value={String(reminder.threshold)}
            options={REMINDER_THRESHOLDS.map((n) => ({ value: String(n), label: String(n) }))}
            onChange={(v) => save.mutate({ ...reminder, threshold: Number(v) })}
          />
        </div>
      )}
    </ListGroup>
  )
}
