import type { Color } from 'chess.js'
import { Crosshair } from 'lucide-react'
import { figurBild, freistehend } from '../brett/figuren'
import type { Folgezug } from '../coach/folge'
import { sanTeile, zugInWorten } from '../game/notation'
import { Tipphaptik } from '../haptik/Tipphaptik'

/** Ein Zug als Figurenbild und Feld, z. B. ♘ f3. Für Anfänger leichter zu lesen als „Sf3“. */
export function ZugBild({ san, farbe, className, bild = 'size-[23px]' }: { san: string; farbe: Color; className?: string; bild?: string }) {
  const { figur, rest } = sanTeile(san)
  const rochade = san.startsWith('O')
  return (
    <span className={`inline-flex items-center gap-[1px] whitespace-nowrap tabular-nums ${className ?? ''}`}>
      {!rochade && <img src={figurBild(farbe, figur)} alt="" className={`${bild} shrink-0 ${freistehend(farbe)}`} />}
      <span>{rest}</span>
    </span>
  )
}

/** Zug für das Feld am Rand einer Liste. Lange Züge wie „exd5“ stehen kleiner da, damit sie hineinpassen. */
export function Randzug({ san, farbe }: { san: string; farbe: Color }) {
  const lang = sanTeile(san).rest.length > 3 && !san.startsWith('O')
  return <ZugBild san={san} farbe={farbe} className={`font-semibold ${lang ? 'text-[14px]' : 'text-[16px]'}`} bild={lang ? 'size-[17px]' : 'size-[20px]'} />
}

/** Die nächsten Züge als Tabelle: oben du, unten der Gegner, von links nach rechts. Jeder Zug lässt sich antippen. */
export function LinienRaster({ folge, ich, schritt, onSchritt, spalten = 5, drohungen = [] }: {
  folge: Folgezug[]
  ich: Color
  /** Zuletzt gezeigter Zug, 1 = erster Zug der Folge, 0 = noch keiner. */
  schritt: number
  onSchritt: (schritt: number) => void
  spalten?: number
  /** An diesen Stellen der Folge entsteht eine Mattdrohung. */
  drohungen?: number[]
}) {
  if (folge.length === 0) return null
  const reihen = [folge[0].farbe, folge[0].farbe === 'w' ? 'b' : 'w'] as Color[]
  return (
    <div className="grid items-stretch gap-px" style={{ gridTemplateColumns: `auto repeat(${spalten}, minmax(0, 1fr))` }} role="group" aria-label="Die nächsten Züge">
      {reihen.map((farbe, r) => [
        <span key={farbe} className="flex items-center pr-2.5 text-[14.5px] text-leise">{farbe === ich ? 'Du' : 'Gegner'}</span>,
        ...Array.from({ length: spalten }, (_, s) => {
          const i = s * 2 + r
          const f = folge[i]
          if (!f) return <span key={farbe + s} className="min-h-10 bg-karte/35" />
          const aktiv = schritt === i + 1
          const gezeigt = schritt > i + 1
          const droht = drohungen.includes(i)
          return (
            <button
              key={farbe + s}
              type="button"
              onClick={() => onSchritt(i + 1)}
              aria-pressed={aktiv}
              aria-label={`Zug ${s + 1}, ${farbe === ich ? 'du' : 'Gegner'}: ${zugInWorten(f.zug)}${droht ? ', hier entsteht die Mattdrohung' : ''}`}
              className={`relative flex min-h-10 min-w-0 items-center justify-center text-[15px] font-medium transition-colors ${aktiv ? 'bg-weg text-tinte' : gezeigt ? 'bg-karte-hoch' : 'bg-karte hover:bg-karte-hoch'}`}
            >
              <ZugBild san={f.san} farbe={f.farbe} bild="size-[21px]" />
              {droht && <Crosshair aria-hidden="true" className={`absolute top-1 right-1 size-3 ${aktiv ? '' : 'text-weg'}`} strokeWidth={2.6} />}
              <Tipphaptik />
            </button>
          )
        }),
      ])}
    </div>
  )
}
