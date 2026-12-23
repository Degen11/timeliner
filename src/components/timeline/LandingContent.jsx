import { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Sparkles,
  ClipboardPaste,
  Share2,
  Eye,
  Filter,
  Download,
  Users,
  Calendar,
  ChevronRight,
  Layers,
} from 'lucide-react'
import { prefersReducedMotion } from '@/utils/constants'
import LandingHero from './LandingHero'

/* ─── Intersection Observer hook for scroll-reveal ─── */
function useInView() {
  const ref = useRef(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          observer.unobserve(el)
        }
      },
      { threshold: 0.15 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, inView]
}

/* ─── Animated number counter ─── */
function Counter({ target, duration = 2000, suffix = '' }) {
  const [count, setCount] = useState(0)
  const [ref, inView] = useInView()
  useEffect(() => {
    if (!inView) return
    let start = 0
    const step = target / (duration / 16)
    const timer = setInterval(() => {
      start += step
      if (start >= target) {
        setCount(target)
        clearInterval(timer)
      } else {
        setCount(Math.floor(start))
      }
    }, 16)
    return () => clearInterval(timer)
  }, [inView, target, duration])
  return (
    <span ref={ref}>
      {count.toLocaleString()}
      {suffix}
    </span>
  )
}

/* ─── Animated Step Card ─── */
function StepCard({ number, icon: Icon, title, description, delay = 0 }) {
  const [ref, inView] = useInView()
  return (
    <motion.div
      ref={ref}
      className="relative group"
      initial={{ opacity: 0, y: 30 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="landing-card-hover rounded-2xl bg-white border border-gray-200/60 p-6 lg:p-8 h-full relative overflow-hidden">
        {/* Step number watermark */}
        <span className="absolute -top-4 -right-2 text-[80px] font-display font-bold text-gray-100/80 leading-none select-none">
          {number}
        </span>

        <div className="relative z-10">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-secondary/10 to-blue-400/10 flex items-center justify-center mb-5">
            <Icon size={20} className="text-secondary" />
          </div>
          <h3 className="font-display text-lg font-bold text-text-strong mb-2">{title}</h3>
          <p className="text-sm text-text-muted leading-relaxed">{description}</p>
        </div>
      </div>
    </motion.div>
  )
}

/* ─── Feature row ─── */
function FeatureItem({ icon: Icon, title, description }) {
  return (
    <div className="flex gap-4 items-start">
      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-secondary/10 to-blue-400/5 flex items-center justify-center shrink-0 mt-0.5">
        <Icon size={18} className="text-secondary" />
      </div>
      <div>
        <h4 className="font-display text-sm font-bold text-text-strong mb-1">{title}</h4>
        <p className="text-sm text-text-muted leading-relaxed">{description}</p>
      </div>
    </div>
  )
}

/* ─── Main Component ─── */
export default function LandingContent({ onActivate }) {
  // Scroll-reveal refs
  const [problemRef, problemInView] = useInView()
  const [stepsRef, stepsInView] = useInView()
  const [featuresRef, featuresInView] = useInView()
  const [ctaRef, ctaInView] = useInView()

  const focusImport = () => {
    const field = document.querySelector('#landing-import textarea')
    field?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })
    field?.focus({ preventScroll: true })
  }

  return (
    <div className="flex flex-col items-center -mx-4 sm:-mx-6 -mt-6 overflow-hidden">
      {/* ════════════════════════════════════════════════════════
          HERO
         ════════════════════════════════════════════════════════ */}
      <LandingHero onActivate={onActivate} />

      {/* ════════════════════════════════════════════════════════
          PROBLEM STATEMENT
         ════════════════════════════════════════════════════════ */}
      <section
        ref={problemRef}
        className={`landing-section ${problemInView ? 'visible' : ''} w-full py-12 lg:py-16`}
      >
        <div className="max-w-3xl mx-auto px-6 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-secondary mb-4">
            The problem
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-text-strong leading-tight">
            Your memories are trapped in walls of text
          </h2>
          <p className="text-base text-text-muted leading-relaxed mt-4 max-w-2xl mx-auto">
            Journal entries, family histories, research notes — they all contain rich timelines buried
            in unstructured paragraphs. Extracting and organizing them manually takes hours.
          </p>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          HOW IT WORKS (3 Steps)
         ════════════════════════════════════════════════════════ */}
      <section
        ref={stepsRef}
        className={`landing-section ${stepsInView ? 'visible' : ''} w-full py-12 lg:py-16`}
      >
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-10">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-secondary mb-4">
              How it works
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-text-strong">
              Three steps. Seconds, not hours.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <StepCard
              number="1"
              icon={ClipboardPaste}
              title="Paste your text"
              description="Drop in any text — journal entries, biographies, research notes, family history. Messy formatting and partial dates are fine."
              delay={0}
            />
            <StepCard
              number="2"
              icon={Sparkles}
              title="AI extracts events"
              description="Our AI reads your text and identifies dates, events, people, and relationships. It handles approximate dates like 'summer 2019' or 'early 1990s'."
              delay={0.15}
            />
            <StepCard
              number="3"
              icon={Eye}
              title="Explore your timeline"
              description="View, edit, filter, and share your interactive timeline. Switch between vertical, horizontal, and grid views. Export anytime."
              delay={0.3}
            />
          </div>

          {/* Connector arrows between steps (desktop) */}
          <div className="hidden md:flex justify-around max-w-3xl mx-auto -mt-[210px] mb-[160px] pointer-events-none">
            <ChevronRight size={24} className="text-gray-300" />
            <ChevronRight size={24} className="text-gray-300" />
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          FEATURES
         ════════════════════════════════════════════════════════ */}
      <section
        ref={featuresRef}
        className={`landing-section ${featuresInView ? 'visible' : ''} w-full py-14 lg:py-20`}
      >
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-10">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-secondary mb-4">
              Features
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-text-strong">
              Everything you need to tell a story
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-8 max-w-3xl mx-auto">
            <FeatureItem
              icon={Layers}
              title="Three view modes"
              description="Vertical, horizontal, and grid views — each designed for different ways of exploring your timeline."
            />
            <FeatureItem
              icon={Users}
              title="People & relationships"
              description="AI identifies people in your text and connects them to events, making it easy to filter by person."
            />
            <FeatureItem
              icon={Calendar}
              title="Smart date handling"
              description="Handles partial dates, approximate dates, decades, and date ranges — 'summer 2019' just works."
            />
            <FeatureItem
              icon={Filter}
              title="Search & filter"
              description="Full-text search, filter by people or tags, and review flagged dates that need attention."
            />
            <FeatureItem
              icon={Share2}
              title="Share with a link"
              description="Generate a shareable URL that anyone can view — no account needed. Data is compressed into the URL itself."
            />
            <FeatureItem
              icon={Download}
              title="Export anything"
              description="Export to CSV, JSON, Markdown, plain text, or print as PDF. Your data is always yours."
            />
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          SOCIAL PROOF / CREDIBILITY
         ════════════════════════════════════════════════════════ */}
      <section className="w-full py-10 lg:py-14 border-t border-gray-200/60">
        <div className="max-w-4xl mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <p className="font-display text-3xl font-bold text-text-strong">
                <Counter target={10} suffix="s" />
              </p>
              <p className="text-sm text-text-muted mt-1">to generate a timeline</p>
            </div>
            <div>
              <p className="font-display text-3xl font-bold text-text-strong">
                <Counter target={3} />
              </p>
              <p className="text-sm text-text-muted mt-1">view modes</p>
            </div>
            <div>
              <p className="font-display text-3xl font-bold text-text-strong">
                <Counter target={5} suffix="+" />
              </p>
              <p className="text-sm text-text-muted mt-1">export formats</p>
            </div>
            <div>
              <p className="font-display text-3xl font-bold text-text-strong">
                <Counter target={0} />
              </p>
              <p className="text-sm text-text-muted mt-1">sign-ups required</p>
            </div>
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          FAQ — mirrors the FAQPage JSON-LD in index.html; keep them in sync
         ════════════════════════════════════════════════════════ */}
      <section className="w-full py-14 lg:py-20 border-t border-gray-200/60">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-10">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-secondary mb-4">FAQ</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-text-strong">
              Questions, answered
            </h2>
          </div>
          <div className="divide-y divide-gray-200/80 border-y border-gray-200/80">
            {LANDING_FAQ.map(({ question, answer }) => (
              <details key={question} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-base font-semibold text-text-strong [&::-webkit-details-marker]:hidden">
                  <h3>{question}</h3>
                  <ChevronRight
                    size={18}
                    aria-hidden="true"
                    className="shrink-0 text-text-muted transition-transform duration-200 group-open:rotate-90"
                  />
                </summary>
                <p className="mt-2 text-sm text-text-muted leading-relaxed">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════
          FINAL CTA
         ════════════════════════════════════════════════════════ */}
      <section
        ref={ctaRef}
        className={`landing-section ${ctaInView ? 'visible' : ''} w-full py-14 lg:py-20`}
      >
        <div className="max-w-2xl mx-auto px-6 text-center">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-text-strong leading-tight">
            Your stories deserve
            <br />
            <span className="landing-gradient-text">a timeline</span>
          </h2>
          <p className="text-base text-text-muted mt-4 max-w-md mx-auto">
            No sign-up. No credit card. Paste your text and watch it come to life in seconds.
          </p>
          <div className="mt-8">
            <button
              onClick={focusImport}
              className="inline-flex items-center gap-2.5 px-8 py-4 rounded-xl bg-text-strong text-white font-semibold text-base shadow-lg shadow-gray-900/10 hover:shadow-xl hover:shadow-gray-900/15 hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
            >
              Get started — it&apos;s free
              <ArrowRight size={18} />
            </button>
          </div>
          <p className="text-xs text-text-muted mt-6">
            Works with partial dates and messy notes. Export anytime.
          </p>
        </div>
      </section>
    </div>
  )
}

/* ─── FAQ copy (also published as FAQPage JSON-LD in index.html) ─── */
const LANDING_FAQ = [
  {
    question: 'How do I create a timeline from text?',
    answer:
      'Paste any text containing dates and events into Timeliner. The AI automatically extracts events and builds an interactive timeline. Supported formats include biographies, journals, historical accounts, research notes, and more.',
  },
  {
    question: 'Is Timeliner free to use?',
    answer:
      'Yes, Timeliner is completely free. Your timeline data is stored locally in your browser with optional cloud sync.',
  },
  {
    question: 'Can I share my timeline with others?',
    answer:
      'Yes. Use the Share button to generate a shareable link that anyone can view in their browser without creating an account.',
  },
  {
    question: 'What file formats can I import into Timeliner?',
    answer:
      'Timeliner supports plain text paste, CSV import, and JSON import. The AI can extract dated events from any unstructured text.',
  },
  {
    question: 'Does Timeliner work offline?',
    answer:
      'Yes. Timeliner is a Progressive Web App (PWA). After your first visit, the app is cached and your timelines work offline, stored locally in your browser. Extracting new events with AI needs a connection.',
  },
  {
    question: 'What types of timelines can I create?',
    answer:
      'You can create personal biographies, family histories, project timelines, historical event timelines, research chronologies, travel itineraries, and any other sequence of dated events.',
  },
]
