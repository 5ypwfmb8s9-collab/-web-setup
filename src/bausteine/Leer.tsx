import type { ReactNode } from 'react'
import type { Color, PieceSymbol } from 'chess.js'
import { figurBild } from '../brett/figuren'
import { gehe } from '../navigation'
import { Knopf } from './Bedienung'

export interface LeerFigur {
  /** Spalte 0 bis 3 und Zeile 0 bis 2 des kleinen Ausschnitts. */
  s: number
  z: number
  farbe: Color
  art: PieceSymbol
  /** Hier stand sie vorher. */
  blass?: boolean
}

/** Leere Seite: ein kleiner Ausschnitt vom Brett, ein Satz und der Knopf, mit dem sie sich füllt. */
export function Leer({ figuren, weg = [], titel, children, knopf, zu }: {
  figuren: LeerFigur[]
  /** Hervorgehobene Felder als [Spalte, Zeile]. */
  weg?: [number, number][]
  titel: string
  children: ReactNode
  knopf: string
  zu: string
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--oben)-var(--unten)-190px)] max-w-[340px] flex-col items-center justify-center py-6 text-center">
      <div aria-hidden="true" className="relative aspect-[4/3] w-[232px] overflow-hidden rounded-[10px] bg-[conic-gradient(var(--color-dunkel)_25%,var(--color-hell)_0_50%,var(--color-dunkel)_0_75%,var(--color-hell)_0)] bg-[length:50%_66.667%]">
        {weg.map(([s, z]) => <span key={`${s}${z}`} className="absolute h-1/3 w-1/4 bg-[rgb(158_128_255/0.6)]" style={{ left: `${s * 25}%`, top: `${z * 33.333}%` }} />)}
        {figuren.map((f) => <img key={`${f.s}${f.z}`} src={figurBild(f.farbe, f.art)} alt="" className={`absolute h-1/3 w-1/4 ${f.blass ? 'opacity-30' : ''}`} style={{ left: `${f.s * 25}%`, top: `${f.z * 33.333}%` }} />)}
      </div>
      <h2 className="mt-6 text-[23px] leading-7 font-semibold">{titel}</h2>
      <div className="mt-2 flex flex-col gap-2 text-[16px] leading-[22px] text-leise">{children}</div>
      <Knopf art="haupt" className="mt-6 min-w-[220px]" onClick={() => gehe(zu)}>{knopf}</Knopf>
    </div>
  )
}
