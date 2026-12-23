const PAPER = 'var(--color-surface)'

const CARDS = [
  {
    title: 'A link',
    text: 'Opens in any browser. No account needed.',
    tint: 'bg-tint-ice',
    art: (
      <>
        <rect x="4" y="20" width="232" height="50" rx="25" fill={PAPER} stroke="currentColor" strokeWidth="4" />
        <circle cx="30" cy="45" r="9" fill="#f97316" />
        <path d="M54 45h112" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
        <rect x="180" y="26" width="50" height="38" rx="19" fill="currentColor" />
        <path d="M197 45h16M207 38l7 7-7 7" fill="none" stroke={PAPER} strokeWidth="4" />
      </>
    ),
  },
  {
    title: 'A PDF or poster',
    text: 'Pages to print, or one image to frame.',
    tint: 'bg-tint-apricot',
    art: (
      <>
        <path d="M62 4h84l26 24v62H62z" fill={PAPER} stroke="currentColor" strokeWidth="4" />
        <path d="M146 4v24h26M82 24v66" fill="none" stroke="currentColor" strokeWidth="4" />
        <circle cx="82" cy="36" r="7" fill="#f97316" />
        <circle cx="82" cy="62" r="7" fill="#f97316" />
        <path d="M98 36h34M98 62h54M98 74h40" stroke="currentColor" strokeWidth="5" />
      </>
    ),
  },
  {
    title: 'A calendar',
    text: 'Works with Google, Apple and Outlook.',
    tint: 'bg-tint-cream',
    art: (
      <>
        <rect x="60" y="12" width="120" height="76" rx="6" fill={PAPER} stroke="currentColor" strokeWidth="4" />
        <path d="M60 32h120" stroke="currentColor" strokeWidth="12" />
        <path d="M88 4v16M152 4v16" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
        {[86, 109, 155].map((x) => <circle key={x} cx={x} cy="54" r="5" fill="currentColor" />)}
        <circle cx="132" cy="54" r="9" fill="#f97316" />
        {[86, 109, 132].map((x) => <circle key={x} cx={x} cy="74" r="5" fill="currentColor" />)}
      </>
    ),
  },
  {
    title: 'A spreadsheet',
    text: 'CSV, Markdown, or a backup you can bring back.',
    tint: 'bg-tint-mint',
    art: (
      <>
        <rect x="40" y="6" width="160" height="80" rx="4" fill={PAPER} stroke="currentColor" strokeWidth="4" />
        <path d="M40 28h160M40 48h160M40 68h160M90 6v80M150 6v80" stroke="currentColor" strokeWidth="3" />
        <rect x="92" y="30" width="56" height="16" fill="#f97316" />
      </>
    ),
  },
]

export default function ShareCards() {
  return (
    <section className="px-4 pb-2 pt-11 sm:px-6 sm:pt-14">
      <div className="mx-auto max-w-[1272px]">
        <h2 className="landing-h2 mb-5 sm:mb-6">Then hand it to someone</h2>
        <ul className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
          {CARDS.map(({ title, text, tint, art }) => (
            <li key={title} className={`flex flex-col gap-3.5 rounded-[18px] p-3.5 text-text-strong sm:min-h-[230px] sm:justify-between sm:gap-[18px] sm:p-[22px] ${tint}`}>
              <svg viewBox="0 0 240 90" aria-hidden="true" className="max-h-[110px] w-full">{art}</svg>
              <div className="text-[15px] leading-snug sm:text-[17px] sm:leading-normal">
                <h3 className="mb-0.5 text-lg font-bold leading-tight sm:text-[22px]">{title}</h3>
                {text}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
