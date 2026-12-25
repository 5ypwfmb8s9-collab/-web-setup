import type { ReactNode } from 'react'
import { Check, ChevronRight, type LucideIcon } from 'lucide-react'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { Verweis } from './Verweis'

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

interface InhaltProps {
  icon?: LucideIcon
  /** Eigener Inhalt für das Randfeld, z. B. eine Figur oder eine Nummer. */
  feld?: ReactNode
  titel: string
  text?: string
  /** Kurzer Wert rechts, z. B. „12“. */
  wert?: ReactNode
  /** Was beim Antippen geschieht, z. B. „Lösen“. Steht rechts statt des Pfeils. */
  aktion?: string
  pfeil?: boolean
}

/** Randfeld, Beschriftung und Wert einer Zeile, ohne den Knopf darum. */
export function Zeileninhalt({ icon: Icon, feld, titel, text, wert, aktion, pfeil }: InhaltProps) {
  const rand = feld ?? (Icon && <Icon strokeWidth={1.9} className="size-6" />)
  return (
    <>
      {rand !== undefined && <Randfeld>{rand}</Randfeld>}
      <span className={`flex min-w-0 flex-1 items-center gap-3 border-linie py-2.5 pr-4 group-not-first:border-t ${rand !== undefined ? 'ml-4' : 'pl-4 breit:pl-0'}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] leading-[22px] font-medium">{titel}</span>
          {text && <span className="block text-[14.5px] leading-[19px] text-leise">{text}</span>}
        </span>
        {wert !== undefined && <span className="shrink-0 text-[15.5px] text-leise tabular-nums">{wert}</span>}
        {aktion && <span className="shrink-0 text-[15.5px] font-medium text-weg">{aktion}</span>}
        {pfeil && <ChevronRight aria-hidden="true" className="-mr-1.5 size-5 shrink-0 text-matt" strokeWidth={2} />}
      </span>
    </>
  )
}

export function Zeile({ zu, onClick, ...rest }: InhaltProps & { zu?: string; onClick?: () => void }) {
  const inhalt = <Zeileninhalt {...rest} pfeil={rest.pfeil ?? Boolean((zu || onClick) && !rest.aktion)} />
  const klasse = 'group flex min-h-[58px] w-full items-stretch text-left'
  if (zu) {
    return (
      <Verweis zu={zu} className={`${klasse} transition-colors hover:bg-karte/60 active:bg-karte`}>{inhalt}</Verweis>
    )
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${klasse} transition-colors hover:bg-karte/60 active:bg-karte`}>
        {inhalt}
        <Tipphaptik />
      </button>
    )
  }
  return <div className={klasse}>{inhalt}</div>
}

/** Auswahl in zwei Spalten, wenn der Name genügt. Die Symbole stehen wie auf einem Brett auf hellen und dunklen Feldern. */
export function Raster({ children }: { children: ReactNode }) {
  return <div className="raster -mx-4 grid grid-cols-2 breit:mx-0 breit:grid-cols-3">{children}</div>
}

export function Rasterfeld({ icon: Icon, titel, anteil, stand, gewaehlt, zu, onClick }: {
  icon: LucideIcon
  titel: string
  /** 0 bis 1, als Balken unter dem Namen. Vorgelesen wird `stand`. */
  anteil?: number
  stand?: string
  gewaehlt?: boolean
  zu?: string
  onClick?: () => void
}) {
  const inhalt = (
    <>
      <span aria-hidden="true" className="randfeld flex w-[52px] shrink-0 items-center justify-center"><Icon strokeWidth={1.9} className="size-[23px]" /></span>
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-[7px] py-2 pr-2.5 pl-3">
        <span className="rastername text-[16px] leading-[19px] font-medium">{titel}</span>
        {anteil !== undefined && anteil > 0 && (
          <span className="block h-1 bg-karte-hoch">
            <span className="sr-only">{stand}</span>
            <span aria-hidden="true" className="block h-full min-w-1 bg-weg" style={{ width: `${anteil * 100}%` }} />
          </span>
        )}
      </span>
      {gewaehlt && <Check aria-label="Ausgewählt" className="mr-3 size-5 shrink-0 self-center text-weg" strokeWidth={2.6} />}
    </>
  )
  const klasse = `flex min-h-[56px] items-stretch text-left transition-colors hover:bg-karte/60 active:bg-karte ${gewaehlt ? 'bg-karte' : ''}`
  if (zu) return <Verweis zu={zu} className={klasse}>{inhalt}</Verweis>
  return <button type="button" onClick={onClick} className={klasse}>{inhalt}<Tipphaptik /></button>
}

export function Ueberschrift({ children, neben }: { children: ReactNode; neben?: ReactNode }) {
  return (
    <div className="mt-8 mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-[21px] leading-[26px] font-semibold">{children}</h2>
      {neben}
    </div>
  )
}
