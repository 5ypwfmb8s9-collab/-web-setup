import type { KeyboardEvent, PointerEvent } from 'react'
import { achse } from './achse'

/**
 * Verlauf eines einzelnen Werts als Linie. Tippen oder Ziehen wählt einen Punkt, mit den
 * Pfeiltasten geht das auch ohne Maus. Den Wert zeigt die Überschrift darüber: So verdeckt
 * weder der Finger noch ein Kästchen etwas.
 */
export function Kurve({ werte, gewaehlt, onWahl, name, einheit, titel, hoehe = 148, enden }: {
  werte: number[]
  /** Ausgewählter Punkt, null = der letzte. */
  gewaehlt: number | null
  onWahl: (index: number | null) => void
  name: string
  /** Wert in Worten, z. B. „1043“. */
  einheit: (wert: number) => string
  /** Wozu gehört der Punkt? z. B. „Gabel, gelöst, 3. Dezember“. */
  titel: (index: number) => string
  hoehe?: number
  /** Beschriftung am Anfang und am Ende der Zeitachse. */
  enden?: [string, string]
}) {
  const letzte = werte.length - 1
  const { unten, oben, stufen } = achse(Math.min(...werte), Math.max(...werte))
  const x = (i: number) => (letzte === 0 ? 100 : (i / letzte) * 100)
  const y = (w: number) => 100 - ((w - unten) / (oben - unten)) * 100
  const linie = werte.map((w, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(2)} ${y(w).toFixed(2)}`).join(' ')
  const i = gewaehlt ?? letzte

  function naechster(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    onWahl(Math.max(0, Math.min(letzte, Math.round(((e.clientX - r.left) / r.width) * letzte))))
  }
  function taste(e: KeyboardEvent) {
    const neu = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: letzte }[e.key]
    if (neu === undefined) return
    e.preventDefault()
    onWahl(Math.max(0, Math.min(letzte, neu)))
  }

  return (
    <div>
      <div className="flex gap-2.5">
        <div
          role="slider"
          tabIndex={0}
          aria-label={name}
          aria-valuemin={0}
          aria-valuemax={letzte}
          aria-valuenow={i}
          aria-valuetext={`${einheit(werte[i])}, ${titel(i)}`}
          onPointerDown={naechster}
          onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons > 0) naechster(e) }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') onWahl(null) }}
          onBlur={() => onWahl(null)}
          onKeyDown={taste}
          className="relative flex-1 touch-pan-y"
          style={{ height: hoehe }}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
            {stufen.map((s) => <line key={s} x1="0" x2="100" y1={y(s)} y2={y(s)} stroke="var(--color-linie)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
            {werte.length > 1 && (
              <>
                <path d={`${linie} L100 100 L0 100 Z`} fill="var(--color-weg)" opacity="0.1" />
                <path d={linie} fill="none" stroke="var(--color-weg)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </>
            )}
            {gewaehlt !== null && <line x1={x(i)} x2={x(i)} y1="0" y2="100" stroke="var(--color-leise)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
          </svg>
          <span className="pointer-events-none absolute size-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-karte bg-weg" style={{ left: `${x(i)}%`, top: `${y(werte[i])}%` }} />
        </div>
        <div aria-hidden="true" className="relative w-9 text-[13px] text-matt tabular-nums" style={{ height: hoehe }}>
          {stufen.map((s) => <span key={s} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(s)}%` }}>{s}</span>)}
        </div>
      </div>
      {enden && <div aria-hidden="true" className="mt-2 mr-[46px] flex justify-between text-[13px] text-matt"><span>{enden[0]}</span><span>{enden[1]}</span></div>}
    </div>
  )
}
