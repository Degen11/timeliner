import { useLayoutEffect } from 'react'
import { LogoIcon } from '@/components/layout/Logo'
import { useBareShell } from '@/components/layout/shellContexts'
import { isIOS } from '@/utils/platform'

const BUTTON = 'inline-flex min-h-[54px] w-full items-center justify-center rounded-[14px] px-5 text-[17px] cursor-pointer active:opacity-80'

/** What the landing page is to the website, for the app on a home screen: a way to start, without the pitch. */
export default function AppWelcome({ onPaste, onUpload }) {
  const setBare = useBareShell()
  useLayoutEffect(() => {
    setBare?.(true)
    return () => setBare?.(false)
  }, [setBare])

  return (
    <div className="flex min-h-dvh flex-col bg-sky px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-8">
        <div className="my-auto flex flex-col gap-4">
          <LogoIcon size={56} />
          <h1 className="text-balance font-display text-5xl font-medium leading-[.95] text-text-strong">Start your first timeline</h1>
          <p className="text-pretty text-[17px] leading-normal text-text-strong">
            Paste a biography, a journal or your notes. Timeliner finds the dates, people and places and puts them in order.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <button type="button" onClick={onPaste} className={`${BUTTON} bg-highlight font-bold text-ink`}>Paste text</button>
          <button type="button" onClick={onUpload} className={`${BUTTON} border border-gray-300 bg-surface font-semibold text-text-strong`}>Choose a file</button>
          {isIOS() && (
            <p className="text-pretty pt-1 text-center text-[15px] leading-snug text-text-default">
              Made timelines in your browser? They stay there. Save a Backup from Export &amp; share, then choose that file here.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
