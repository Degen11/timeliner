import { MAIN_BUTTON, SIDE_BUTTON, SPLIT } from './styles'

const PREVIEW_LENGTH = 420

/** No events came back, or the request failed. The text is always kept. */
export default function OopsStage({ text, message, mainLabel, onMain, sideLabel, onSide }) {
  return (
    <div className={`rise-in ${SPLIT} md:min-h-[420px] md:grid-cols-2`}>
      <div className="order-last p-5 md:order-none md:p-7">
        <strong className="mb-2.5 block text-text-strong">Your text</strong>
        <p className="whitespace-pre-line text-lg leading-relaxed text-text-strong [overflow-wrap:anywhere] md:text-xl md:leading-[1.7]">
          {text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH)}…` : text}
        </p>
      </div>
      <div role="alert" className="flex flex-col justify-center gap-4 bg-surface-raised p-5 md:p-7">
        <svg width="220" height="34" viewBox="0 0 220 34" aria-hidden="true">
          <path d="M17 17h186" stroke="#f97316" strokeWidth="3" strokeDasharray="7 7" />
          {[17, 110, 203].map((x) => (
            <circle key={x} cx={x} cy="17" r="10" fill="var(--color-surface)" stroke="var(--color-gray-400)" strokeWidth="3" />
          ))}
        </svg>
        <p className="text-pretty text-xl text-text-strong">{message}</p>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          <button type="button" onClick={onMain} className={MAIN_BUTTON}>{mainLabel}</button>
          <button type="button" onClick={onSide} className={`${SIDE_BUTTON} sm:text-lg`}>{sideLabel}</button>
        </div>
      </div>
    </div>
  )
}
