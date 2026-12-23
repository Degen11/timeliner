import { Link } from 'react-router-dom'
import { Globe } from 'lucide-react'
import { SiGithub } from '@icons-pack/react-simple-icons'

const LINK = 'inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-[3px]'

export default function LandingFooter({ onPaste }) {
  return (
    <footer className="bg-tint-sunset px-4 text-text-strong sm:px-6">
      <div className="mx-auto max-w-[1272px]">
        <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5 pb-6 pt-10 sm:pb-7 sm:pt-12">
          <h2 className="font-display text-[clamp(46px,5.6vw,80px)] font-medium leading-[.9]">What will you paste first?</h2>
          <button
            type="button"
            onClick={onPaste}
            className="min-h-14 w-full rounded-[14px] bg-text-strong px-7 text-xl font-bold text-canvas transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer sm:min-h-[58px] sm:w-auto"
          >
            Paste your text
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1 pb-[max(18px,env(safe-area-inset-bottom))] text-base">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-0.5">
            <span className="font-semibold max-sm:w-full">Built by Degen Hill</span>
            <a href="https://www.degenh.com" target="_blank" rel="noopener noreferrer" className={LINK}>
              <Globe size={18} aria-hidden="true" />
              degenh.com
            </a>
            <a href="https://github.com/Degen11" target="_blank" rel="noopener noreferrer" className={LINK}>
              <SiGithub size={18} aria-hidden="true" />
              GitHub
            </a>
            <Link to="/privacy" className={LINK}>Privacy Policy</Link>
          </div>
          <span>Your timelines stay in your browser, with optional cloud sync.</span>
        </div>
      </div>
    </footer>
  )
}
