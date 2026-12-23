import type { KeyboardEvent, PointerEvent } from 'react'
import { Zugsymbol } from '../brett/Zugsymbol'
import type { Bewertung } from '../coach/einstufung'

/**
 * Verlauf der Partie: Die helle Fläche ist die Gewinnchance von Weiß, die dunkle die von Schwarz.
 * Tippen, Ziehen oder die Pfeiltasten springen zu einem Zug.
 */
export function GewinnKurve({ kurve, gezeigt, onZeige, marken, text }: {
  /** Gewinnchance von Weiß in Prozent, vor dem ersten Zug und nach jedem Halbzug. */
  kurve: number[]
  gezeigt: number
  onZeige: (n: number) => void
  /** Züge, die auf der Kurve ein Zeichen bekommen. */
  marken: { n: number; art: Bewertung }[]
  /** Beschreibt eine Stelle der Partie, z. B. „Zug 12, Dame schlägt b7“. */
  text: (n: number) => string
}) {
  const letzte = kurve.length - 1
  const x = (n: number) => (letzte === 0 ? 0 : (n / letzte) * 100)
  const linie = kurve.map((w, n) => `${n === 0 ? 'M' : 'L'}${x(n).toFixed(2)} ${(100 - w).toFixed(2)}`).join(' ')

  function springe(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const n = Math.max(0, Math.min(letzte, Math.round(((e.clientX - r.left) / r.width) * letzte)))
    if (n !== gezeigt) onZeige(n)
  }
  function taste(e: KeyboardEvent) {
    const ziel = { Home: 0, End: letzte }[e.key]
    if (ziel === undefined) return
    e.preventDefault()
    onZeige(ziel)
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Verlauf der Partie"
      aria-valuemin={0}
      aria-valuemax={letzte}
      aria-valuenow={gezeigt}
      aria-valuetext={`${text(gezeigt)}. Gewinnchance von Weiß: ${Math.round(kurve[gezeigt])} Prozent`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); springe(e) }}
      onPointerMove={(e) => { if (e.buttons > 0) springe(e) }}
      onKeyDown={taste}
      className="relative h-[104px] cursor-pointer touch-none knapp:h-[78px]"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full bg-karte-hoch">
        <path d={`${linie} L100 100 L0 100 Z`} fill="var(--color-text)" />
        <line x1="0" x2="100" y1="50" y2="50" stroke="var(--color-matt)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1={x(gezeigt)} x2={x(gezeigt)} y1="0" y2="100" stroke="#7a52e8" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      {marken.map((m) => (
        <span key={m.n} className="pointer-events-none absolute" style={{ left: `${Math.max(2.5, Math.min(97.5, x(m.n)))}%`, top: `${Math.max(10, Math.min(90, 100 - kurve[m.n]))}%` }}>
          <Zugsymbol art={m.art} stumm className="size-[18px] -translate-x-1/2 -translate-y-1/2" />
        </span>
      ))}
      <span aria-hidden="true" className="absolute top-1 left-2 text-[13px] leading-4 text-text">Schwarz</span>
      <span aria-hidden="true" className="absolute bottom-1 left-2 text-[13px] leading-4 text-tinte">Weiß</span>
    </div>
  )
}
