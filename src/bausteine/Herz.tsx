import { useId, useState } from 'react'
import { Tipphaptik } from '../haptik/Tipphaptik'

const UMRISS = 'M12 20.4C5.6 15.6 3 12.3 3 8.8A4.9 4.9 0 0 1 12 6.3A4.9 4.9 0 0 1 21 8.8C21 12.3 18.4 15.6 12 20.4Z'
/** Drei Wellen nebeneinander, jede 24 breit. So bleibt das Herz auch gefüllt, wenn sie eine Länge weiterwandern. */
const WELLE = 'M-24 0Q-18 -3 -12 0T0 0T12 0T24 0T36 0T48 0V30H-24Z'

/** Ein Liebling. Beim Antippen läuft das Herz mit einer schwappenden Welle voll, beim Entfernen wieder leer. */
export function Herz({ an, onChange, name }: { an: boolean; onChange: (an: boolean) => void; name: string }) {
  const form = useId()
  const [bewegt, setBewegt] = useState(false)
  return (
    <button
      type="button"
      aria-pressed={an}
      aria-label={name}
      data-bewegt={bewegt ? '' : undefined}
      onClick={() => { setBewegt(true); onChange(!an) }}
      className="herz flex size-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-karte active:bg-karte-hoch"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[27px]">
        <clipPath id={form}><path d={UMRISS} /></clipPath>
        <g clipPath={`url(#${form})`}>
          <g className="herz-pegel">
            <path d={WELLE} className="herz-welle herz-hinten" />
            <path d={WELLE} className="herz-welle" />
          </g>
        </g>
        <path d={UMRISS} className="herz-rand" fill="none" strokeWidth="1.9" strokeLinejoin="round" />
      </svg>
      <Tipphaptik />
    </button>
  )
}
