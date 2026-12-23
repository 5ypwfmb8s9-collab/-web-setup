import { ZUG_SYMBOLE, type SymbolArt } from '../coach/symbole'

/** Runder Zug-Aufkleber wie bei chess.com: farbiger Kreis, weißes Zeichen, beide mit einem kleinen Schatten nach unten. */
export function Zugsymbol({ art, className, stumm }: { art: SymbolArt; className?: string; stumm?: boolean }) {
  const s = ZUG_SYMBOLE[art]
  const zeichen = (farbe: string) => (
    <>
      {/* Der feine Rand rundet nur die Ecken. */}
      {s.flaeche && <path d={s.flaeche} fill={farbe} stroke={farbe} strokeWidth="0.7" strokeLinejoin="round" />}
      {s.linie && <path d={s.linie} fill="none" stroke={farbe} strokeWidth={s.breite} />}
    </>
  )
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      data-zugsymbol={art}
      {...(stumm ? { 'aria-hidden': true } : { role: 'img', 'aria-label': s.titel })}
    >
      <circle cx="12" cy="12.6" r="11.4" fill="#000" opacity="0.3" />
      <circle cx="12" cy="11.8" r="11.4" fill={s.farbe} />
      <g opacity="0.2" transform="translate(0 .6)">{zeichen('#000')}</g>
      <g transform="translate(0 -.1)">{zeichen('#fff')}</g>
    </svg>
  )
}
