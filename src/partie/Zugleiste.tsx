import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Move } from 'chess.js'
import { Zugsymbol } from '../brett/Zugsymbol'
import type { Bewertung } from '../coach/einstufung'
import { ZUG_SYMBOLE } from '../coach/symbole'
import { sanDeutsch, zugInWorten } from '../game/notation'
import { Tipphaptik } from '../haptik/Tipphaptik'

export interface LeistenZug {
  zug: Move
  bewertung?: Bewertung
}

/** Diese Einstufungen sind der Normalfall und bekommen in der Leiste kein Zeichen. */
const UNAUFFAELLIG: Bewertung[] = ['gut', 'ausgezeichnet', 'theorie', 'erzwungen']

function Blaettern({ richtung, onClick, disabled }: { richtung: 'vor' | 'zurueck'; onClick: () => void; disabled: boolean }) {
  const Icon = richtung === 'vor' ? ChevronRight : ChevronLeft
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={richtung === 'vor' ? 'Einen Zug weiter' : 'Einen Zug zurückblättern'} className="flex w-12 shrink-0 items-center justify-center text-text hover:bg-karte active:bg-karte-hoch disabled:text-matt">
      <Icon aria-hidden="true" className="size-6" strokeWidth={2.2} />
      {!disabled && <Tipphaptik />}
    </button>
  )
}

/** Züge in einer Zeile. Antippen zeigt die Stellung nach diesem Zug. */
export function Zugleiste({ zuege, gezeigt, onZeige, name, leer }: {
  zuege: LeistenZug[]
  /** Stellung nach so vielen Halbzügen ist zu sehen. */
  gezeigt: number
  onZeige: (n: number) => void
  name: string
  leer?: string
}) {
  const rolle = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const kasten = rolle.current
    if (!kasten) return
    const knopf = kasten.querySelector<HTMLElement>('[aria-current="true"]')
    kasten.scrollLeft = knopf ? knopf.offsetLeft - kasten.clientWidth / 2 + knopf.offsetWidth / 2 : 0
  }, [gezeigt, zuege])
  return (
    <div className="flex h-9 items-stretch bg-grund knapp:h-[34px] breit:h-11" role="group" aria-label={name}>
      <Blaettern richtung="zurueck" onClick={() => onZeige(gezeigt - 1)} disabled={gezeigt <= 0} />
      <div ref={rolle} className="relative flex flex-1 items-center overflow-x-auto text-[15.5px] [scrollbar-width:none]">
        {zuege.length === 0 && <span className="w-full text-center text-[14.5px] text-matt">{leer}</span>}
        {zuege.map(({ zug, bewertung }, i) => {
          const symbol = bewertung && !UNAUFFAELLIG.includes(bewertung) ? ZUG_SYMBOLE[bewertung] : null
          const nummer = zug.before.split(' ')[5]
          const aktiv = gezeigt === i + 1
          return (
            <span key={i} className="flex shrink-0 items-center">
              {(zug.color === 'w' || i === 0) && <span className="pr-0.5 pl-2 text-[14px] text-matt tabular-nums">{nummer}{zug.color === 'w' ? '.' : '…'}</span>}
              <button
                type="button"
                aria-current={aktiv}
                aria-label={`Zug ${nummer}, ${zug.color === 'w' ? 'Weiß' : 'Schwarz'}: ${zugInWorten(zug)}${symbol ? `, ${symbol.titel}` : ''}`}
                onClick={() => onZeige(i + 1)}
                className={`flex h-9 items-center gap-1 rounded-[6px] px-1.5 ${aktiv ? 'bg-karte-hoch font-semibold text-text' : 'text-text hover:bg-karte'}`}
              >
                {bewertung && symbol && <Zugsymbol art={bewertung} stumm className="size-4 shrink-0" />}
                {sanDeutsch(zug.san)}
              </button>
            </span>
          )
        })}
      </div>
      <Blaettern richtung="vor" onClick={() => onZeige(gezeigt + 1)} disabled={gezeigt >= zuege.length} />
    </div>
  )
}
