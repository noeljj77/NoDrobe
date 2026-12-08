import { Check, Ellipsis, Share, SquarePlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { PageHeader } from '@/components/common'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { isIOSNonSafari, isStandalone } from '@/utils/platform'

interface Step {
  title: string
  body: ReactNode
}

const STEPS: Step[] = [
  {
    title: 'Open NoDrobe in Safari',
    body: 'Installing works from Safari on iPhone. Use the same address you are on now.',
  },
  {
    title: 'Tap Share',
    body: (
      <>
        The <Share className="inline size-4 align-[-2px]" aria-label="Share" /> icon sits in Safari's toolbar. If you
        only see <Ellipsis className="inline size-4 align-[-2px]" aria-label="More" />, tap it first.
      </>
    ),
  },
  {
    title: 'Choose Add to Home Screen',
    body: (
      <>
        Look for <SquarePlus className="inline size-4 align-[-2px]" aria-hidden /> Add to Home Screen. Scroll the
        list, or tap View More, if it is not visible straight away.
      </>
    ),
  },
  {
    title: 'Confirm with Add',
    body: 'Keep Open as Web App switched on if you see it. NoDrobe then opens full screen from its own icon.',
  },
]

export function InstallPage() {
  useDocumentTitle('Install on iPhone')
  const installed = isStandalone()
  const otherBrowser = isIOSNonSafari()

  return (
    <>
      <PageHeader title="Install on iPhone" back subtitle="NoDrobe installs from the web. No App Store needed." />
      <div className="px-5 lg:px-10">
        {installed ? (
          <p className="flex items-center gap-3 rounded-[var(--radius-photo)] bg-well/60 px-5 py-4 text-[15px]">
            <Check className="size-5 text-clean" aria-hidden />
            NoDrobe is installed. You're using it from your Home Screen.
          </p>
        ) : (
          <>
            {otherBrowser && (
              <p className="mb-6 rounded-[var(--radius-photo)] border border-line bg-surface px-5 py-4 text-[15px]">
                You're in a different browser. Copy this page's address, open Safari, and paste it there to install.
              </p>
            )}
            <ol className="space-y-6">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line font-display text-[15px] tabular-nums">
                    {i + 1}
                  </span>
                  <div className="pt-1">
                    <h2 className="text-[15px] font-medium">{step.title}</h2>
                    <p className="mt-1 text-[15px] leading-relaxed text-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}

        <section className="mt-10 border-t border-line pt-6">
          <h2 className="font-display text-xl">Good to know</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-muted">
            <li>Your clothes and photos are stored in your private NoDrobe account, not on the phone alone.</li>
            <li>The app opens without a connection, but saving changes needs one.</li>
            <li>Notifications are optional and only work once NoDrobe is on your Home Screen.</li>
          </ul>
        </section>
      </div>
    </>
  )
}
