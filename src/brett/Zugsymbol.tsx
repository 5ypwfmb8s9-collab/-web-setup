import { ZUG_SYMBOLE, type SymbolArt } from '../coach/symbole'

/** Runder Zug-Aufkleber wie bei chess.com. */
export function Zugsymbol({ art, className, stumm }: { art: SymbolArt; className?: string; stumm?: boolean }) {
  const s = ZUG_SYMBOLE[art]
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      data-zugsymbol={art}
      {...(stumm ? { 'aria-hidden': true } : { role: 'img', 'aria-label': s.titel })}
    >
      <circle cx="12" cy="12.6" r="11.4" fill="#000" opacity="0.28" />
      <circle cx="12" cy="12" r="11.4" fill={s.farbe} />
      {s.flaeche && <path d={s.flaeche} fill="#fff" />}
      {s.linie && <path d={s.linie} fill="none" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}
