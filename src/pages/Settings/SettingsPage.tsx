import { Info, Smartphone } from 'lucide-react'
import { ListGroup, ListRowLink, ListRowStatic, PageHeader, SegmentedControl } from '@/components/common'
import { useTheme } from '@/app/providers/ThemeProvider'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import type { ThemePreference } from '@/utils/theme'

const THEME_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const satisfies readonly { value: ThemePreference; label: string }[]

export function SettingsPage() {
  useDocumentTitle('Settings')
  const { preference, setPreference } = useTheme()

  return (
    <>
      <PageHeader title="Settings" back="/" />
      <div className="px-5 lg:px-10">
        <section className="mb-7">
          <h2 className="mb-2 px-1 text-sm text-muted">Appearance</h2>
          <SegmentedControl label="Theme" value={preference} options={THEME_OPTIONS} onChange={setPreference} />
        </section>

        <ListGroup title="App">
          <ListRowLink to="/install" icon={<Smartphone />} label="Install on iPhone" />
          <ListRowStatic icon={<Info />} label="About NoDrobe" description="Your wardrobe, figured out." trailing={`v${__APP_VERSION__}`} />
        </ListGroup>
      </div>
    </>
  )
}
