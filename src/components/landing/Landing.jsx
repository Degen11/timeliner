import { useLayoutEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import useTimelineStore from '@/store/useTimelineStore'
import { useBareShell } from '@/components/layout/shellContexts'
import { LogoIcon } from '@/components/layout/Logo'
import { LANDING_INTRO_MS, applyThemeColor } from '@/utils/constants'
import { isInstalledApp } from '@/utils/platform'
import AppWelcome from './AppWelcome'
import HeroDemo from './HeroDemo'
import ViewsDemo from './ViewsDemo'
import DatesTiles from './DatesTiles'
import ShareCards from './ShareCards'
import Questions from './Questions'
import LandingFooter from './LandingFooter'
import './landing.css'

// The entrance is CSS only, so on the prerendered page it starts at first
// paint, before any of this has loaded. React then replaces that markup, which
// would start it over: this is how far along it already is.
function introElapsed() {
  const painted = performance.getEntriesByType?.('paint').find((p) => p.name === 'first-contentful-paint')
  return painted ? performance.now() - painted.startTime : 0
}

function Intro() {
  return (
    <div className="intro" aria-hidden="true">
      <span className="intro-line" />
      <span className="intro-end intro-left" />
      <span className="intro-end intro-right" />
      <span className="intro-dot" />
      <span className="intro-lock">
        <span className="intro-tile"><LogoIcon size={34} /></span>
        <span className="intro-word">timeliner</span>
      </span>
    </div>
  )
}

function Header({ onReplay }) {
  const darkMode = useTimelineStore((s) => s.darkMode)
  const toggleDarkMode = useTimelineStore((s) => s.toggleDarkMode)
  return (
    <header className="mx-auto flex max-w-[1320px] items-center justify-between gap-6 px-4 py-2.5 sm:px-6 sm:py-[18px]">
      <button
        type="button"
        onClick={onReplay}
        aria-label="timeliner, play the opening again"
        className="intro-logo flex min-h-11 items-center gap-2.5 text-[22px] font-bold leading-[34px] tracking-tight text-text-strong cursor-pointer"
      >
        <LogoIcon size={34} />
        timeliner
      </button>
      <div className="flex items-center gap-7">
        <nav aria-label="On this page" className="hidden gap-7 font-semibold text-text-strong sm:flex">
          {[['#views', 'Views'], ['#dates', 'Tricky dates'], ['#questions', 'Questions']].map(([href, label]) => (
            <a key={href} href={href} className="py-2.5 underline-offset-4 hover:underline">{label}</a>
          ))}
        </nav>
        <button
          type="button"
          onClick={toggleDarkMode}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="-mr-2.5 grid h-11 w-11 place-items-center rounded-xl text-text-strong transition-colors duration-150 hover:bg-surface/60 cursor-pointer"
        >
          {darkMode ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
        </button>
      </div>
    </header>
  )
}

const MAIN =
  'inline-flex min-h-[54px] items-center justify-center whitespace-nowrap rounded-[14px] bg-highlight px-4 text-[17px] font-bold text-ink transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-highlight-hover cursor-pointer sm:px-6 sm:text-[19px]'
const SIDE =
  'inline-flex min-h-[54px] items-center justify-center rounded-[14px] border border-gray-300 whitespace-nowrap bg-surface px-3.5 text-[15px] font-semibold text-text-strong cursor-pointer sm:px-5 sm:text-lg'

function Page({ elapsed, onReplay, onPaste, onUpload }) {
  const playing = elapsed < LANDING_INTRO_MS
  const buttons = (
    <>
      <button type="button" onClick={onPaste} className={`${MAIN} max-[58.75rem]:flex-auto`}>Paste your own text</button>
      <button type="button" onClick={onUpload} className={`${SIDE} max-[58.75rem]:flex-auto`}>Upload a file</button>
    </>
  )
  return (
    <div
      className={`landing text-[17px] leading-normal text-text-default ${playing ? 'landing-intro' : ''}`}
      style={playing && elapsed > 0 ? { '--intro-shift': `${-Math.round(elapsed)}ms` } : undefined}
    >
      {playing && <Intro />}
      {playing && <div className="intro-wash" aria-hidden="true" />}
      <div className="intro-page bg-canvas">
        <div className="bg-sky">
          <Header onReplay={onReplay} />
          <section className="mx-auto max-w-[1320px] px-4 pb-10 pt-3 sm:px-6 sm:pb-14 sm:pt-5">
            <div className="mb-5 flex flex-col gap-3.5 min-[58.75rem]:mb-[30px] min-[58.75rem]:flex-row min-[58.75rem]:items-end min-[58.75rem]:gap-14">
              <h1 className="intro-rise text-balance font-display text-[clamp(48px,6.6vw,94px)] font-medium leading-[.9] text-text-strong min-[58.75rem]:flex-[999_1_640px]">
                Turn a page of writing into a timeline
              </h1>
              <p className="intro-rise text-pretty text-[17px] font-medium leading-[1.45] text-text-strong sm:text-xl sm:leading-[1.45] min-[58.75rem]:flex-[1_1_400px]">
                Paste a biography, a journal or your project notes. Timeliner finds the dates, people and places and puts
                them in order. You check them, fix anything and share it. Free, with no account.
              </p>
              {/* Phones get the buttons before the demo, so they're on the first screen */}
              <div className="intro-rise flex flex-wrap gap-2.5 pt-0.5 min-[58.75rem]:hidden">{buttons}</div>
            </div>
            <div className="intro-rise">
              <HeroDemo introLeft={Math.max(0, LANDING_INTRO_MS - elapsed)}>
                <div className="hidden flex-wrap items-center gap-x-[18px] gap-y-3 min-[58.75rem]:flex">
                  {buttons}
                  <span className="text-base text-text-muted">You check every event before it’s saved.</span>
                </div>
              </HeroDemo>
            </div>
          </section>
        </div>
        <ViewsDemo />
        <DatesTiles />
        <ShareCards />
        <Questions />
        <LandingFooter onPaste={onPaste} />
      </div>
    </div>
  )
}

/** What first-time visitors see. `onPaste` and `onUpload` open the import screens. */
export default function Landing(props) {
  // Someone who put the app on their phone doesn't need telling what it is
  const [inApp] = useState(isInstalledApp)
  return inApp ? <AppWelcome {...props} /> : <LandingPage {...props} />
}

function LandingPage({ onPaste, onUpload }) {
  const [run, setRun] = useState(() => ({ id: 0, elapsed: introElapsed() }))

  // It brings its own header and footer
  const setBare = useBareShell()
  useLayoutEffect(() => {
    setBare?.(true)
    return () => {
      setBare?.(false)
      // The page is still in the document here, so wait for it to go
      queueMicrotask(() => applyThemeColor(useTimelineStore.getState().darkMode))
    }
  }, [setBare])

  return (
    <Page
      key={run.id}
      elapsed={run.elapsed}
      onReplay={() => {
        window.scrollTo({ top: 0, behavior: 'instant' })
        setRun((r) => ({ id: r.id + 1, elapsed: 0 }))
      }}
      onPaste={onPaste}
      onUpload={onUpload}
    />
  )
}
