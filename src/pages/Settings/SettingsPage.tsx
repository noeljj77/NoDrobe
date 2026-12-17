import { useState } from 'react'
import { Archive, Bug, CloudCog, Info, LogOut, Smartphone, Tags, UserRound, WashingMachine } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/app/providers/AuthProvider'
import { useProfile } from '@/features/profile/useProfile'
import { ListGroup, ListRowButton, ListRowLink, ListRowStatic, PageHeader, SegmentedControl, Switch } from '@/components/common'
import { useTheme } from '@/app/providers/ThemeProvider'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import type { ThemePreference } from '@/utils/theme'
import { useLaundryReminder, useSaveLaundryReminder } from '@/features/laundry/hooks'
import { DEFAULT_REMINDER, REMINDER_THRESHOLDS } from '@/features/laundry/laundry'
import { useOutbox } from '@/services/offline/outbox'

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
  const outbox = useOutbox()

  const handleSignOut = async () => {
    if (
      outbox.length > 0 &&
      !window.confirm(
        `${outbox.length === 1 ? '1 change hasn’t' : `${outbox.length} changes haven’t`} synced yet and will be lost if you sign out. Sign out anyway?`,
      )
    )
      return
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
          <h2 className="mb-2 px-4 text-[15px] font-semibold text-muted">Appearance</h2>
          <SegmentedControl label="Theme" value={preference} options={THEME_OPTIONS} onChange={setPreference} />
        </section>

        <ListGroup title="Wardrobe">
          <ListRowLink to="/settings/types" icon={<Tags />} color="bg-[#ff9500]" label="Clothing types" description="Add your own types, like Kurta sets" />
        </ListGroup>

        <LaundrySettings />

        <ListGroup title="Data">
          <ListRowLink to="/settings/data" icon={<Archive />} color="bg-[#34c759]" label="Export & backup" description="Keep a copy of your wardrobe, or restore one" />
          <ListRowLink
            to="/settings/offline"
            icon={<CloudCog />}
            color="bg-[#007aff]"
            label="Offline & sync"
            description={outbox.length ? `${outbox.length} ${outbox.length === 1 ? 'change' : 'changes'} not synced yet` : 'What works offline, and space used'}
          />
        </ListGroup>

        <ListGroup title="Account">
          <ListRowStatic icon={<UserRound />} color="bg-[#8e8e93]" label={profile?.display_name ?? "Signed in"} description={user?.email} />
          <ListRowButton
            icon={<LogOut />}
            color="bg-[#ff3b30]"
            label={signingOut ? "Signing out…" : "Sign out"}
            onClick={() => void handleSignOut()}
          />
        </ListGroup>

        <ListGroup title="App">
          <ListRowLink to="/install" icon={<Smartphone />} color="bg-[#5856d6]" label="Install on iPhone" />
          <ListRowLink to="/settings/problems" icon={<Bug />} color="bg-[#8e8e93]" label="Problem reports" description="What went wrong, noted so it can be fixed" />
          <ListRowStatic icon={<Info />} color="bg-[#8e8e93]" label="About NoDrobe" description="Your wardrobe, figured out." trailing={`v${__APP_VERSION__}`} />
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
      <label className="flex min-h-14 cursor-pointer items-center gap-3.5 px-4 py-2.5">
        <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[8px] bg-[#30b0c7] text-white">
          <WashingMachine className="size-[18px]" strokeWidth={2} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] leading-snug tracking-[-0.01em]">Laundry reminder</span>
          <span className="mt-0.5 block text-[14px] leading-snug text-muted">A note on Home when the laundry piles up. No notifications.</span>
        </span>
        <Switch
          checked={reminder.enabled}
          disabled={!data}
          onChange={(e) => save.mutate({ ...reminder, enabled: e.target.checked })} />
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
