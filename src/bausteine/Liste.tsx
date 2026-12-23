import type { ReactNode } from 'react'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import { gehe } from '../navigation'

/**
 * Offene Liste, auf dem Handy bis an den Rand des Bildschirms. Symbole stehen links auf Feldern,
 * die sich wie am Rand eines Schachbretts abwechseln.
 */
export function Liste({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`-mx-4 breit:mx-0 ${className ?? ''}`}>{children}</div>
}

/** Abgesetzte Fläche für Zahlen und Kurven. */
export function Karte({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-[10px] bg-karte ${className ?? ''}`}>{children}</div>
}

/** Helles oder dunkles Feld am Rand einer Liste. */
export function Randfeld({ children }: { children: ReactNode }) {
  return <span aria-hidden="true" className="randfeld flex w-[58px] shrink-0 items-center justify-center self-stretch">{children}</span>
}

interface ZeileProps {
  icon?: LucideIcon
  /** Eigener Inhalt für das Randfeld, z. B. eine Figur oder eine Nummer. */
  feld?: ReactNode
  titel: string
  text?: string
  /** Kurzer Wert rechts, z. B. „12“. */
  wert?: ReactNode
  /** Was beim Antippen geschieht, z. B. „Lösen“. Steht rechts statt des Pfeils. */
  aktion?: string
  zu?: string
  onClick?: () => void
  pfeil?: boolean
}

export function Zeile({ icon: Icon, feld, titel, text, wert, aktion, zu, onClick, pfeil }: ZeileProps) {
  const rand = feld ?? (Icon && <Icon strokeWidth={1.9} className="size-6" />)
  const inhalt = (
    <>
      {rand !== undefined && <Randfeld>{rand}</Randfeld>}
      <span className={`flex min-w-0 flex-1 items-center gap-3 border-linie py-2.5 pr-4 group-not-first:border-t ${rand !== undefined ? 'ml-4' : 'pl-4'}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] leading-[22px] font-medium">{titel}</span>
          {text && <span className="block text-[14.5px] leading-[19px] text-leise">{text}</span>}
        </span>
        {wert !== undefined && <span className="shrink-0 text-[15.5px] text-leise tabular-nums">{wert}</span>}
        {aktion && <span className="shrink-0 text-[15.5px] font-medium text-weg">{aktion}</span>}
        {(pfeil ?? Boolean((zu || onClick) && !aktion)) && <ChevronRight aria-hidden="true" className="-mr-1.5 size-5 shrink-0 text-matt" strokeWidth={2} />}
      </span>
    </>
  )
  const klasse = 'group flex min-h-[58px] w-full items-stretch text-left'
  if (zu) {
    return (
      <a href={`#${zu}`} className={`${klasse} transition-colors hover:bg-karte/60 active:bg-karte`} onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe(zu) } }}>
        {inhalt}
      </a>
    )
  }
  if (onClick) {
    return <button type="button" onClick={onClick} className={`${klasse} transition-colors hover:bg-karte/60 active:bg-karte`}>{inhalt}</button>
  }
  return <div className={klasse}>{inhalt}</div>
}

export function Ueberschrift({ children, neben }: { children: ReactNode; neben?: ReactNode }) {
  return (
    <div className="mt-8 mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-[21px] leading-[26px] font-semibold">{children}</h2>
      {neben}
    </div>
  )
}
