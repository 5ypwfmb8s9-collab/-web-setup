import type { ReactNode } from 'react'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import { gehe } from '../navigation'

/** Karte mit Zeilen, getrennt durch eingerückte Linien wie in der Vorlage. */
export function Karte({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-[13px] bg-karte ${className ?? ''}`}>{children}</div>
}

interface ZeileProps {
  icon?: LucideIcon
  iconFarbe?: string
  titel: string
  text?: string
  /** Kurzer Wert rechts, z. B. „12“. */
  wert?: ReactNode
  zu?: string
  onClick?: () => void
  pfeil?: boolean
}

export function Zeile({ icon: Icon, iconFarbe, titel, text, wert, zu, onClick, pfeil }: ZeileProps) {
  const inhalt = (
    <>
      {Icon && <Icon aria-hidden="true" strokeWidth={1.9} className="ml-[18px] size-[23px] shrink-0 self-center" style={{ color: iconFarbe ?? 'var(--color-orange)' }} />}
      <span className={`flex min-w-0 flex-1 items-center gap-3 border-linie py-2.5 pr-[19px] group-not-first:border-t-[0.5px] ${Icon ? 'ml-[17px]' : 'ml-4'}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-[16.5px] leading-[21px]">{titel}</span>
          {text && <span className="mt-px block text-[13.5px] leading-[18px] text-leise">{text}</span>}
        </span>
        {wert !== undefined && <span className="shrink-0 text-[15px] text-leise tabular-nums">{wert}</span>}
        {(pfeil ?? Boolean(zu || onClick)) && <ChevronRight aria-hidden="true" className="-mr-1 size-[19px] shrink-0 text-[#636366]" strokeWidth={2} />}
      </span>
    </>
  )
  const klasse = 'group flex min-h-[50px] w-full items-stretch text-left'
  if (zu) {
    return (
      <a href={`#${zu}`} className={`${klasse} transition-colors hover:bg-karte-hoch/60 active:bg-karte-hoch`} onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe(zu) } }}>
        {inhalt}
      </a>
    )
  }
  if (onClick) {
    return <button type="button" onClick={onClick} className={`${klasse} transition-colors hover:bg-karte-hoch/60 active:bg-karte-hoch`}>{inhalt}</button>
  }
  return <div className={klasse}>{inhalt}</div>
}

export function Ueberschrift({ children, neben }: { children: ReactNode; neben?: ReactNode }) {
  return (
    <div className="mt-6 mb-2.5 flex items-baseline justify-between gap-3">
      <h2 className="text-[18px] leading-6 font-semibold">{children}</h2>
      {neben}
    </div>
  )
}
