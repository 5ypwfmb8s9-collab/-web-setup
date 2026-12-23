import type { Color } from 'chess.js'
import { figurBild } from '../brett/figuren'
import type { Folgezug } from '../coach/texte'
import { sanTeile, zugInWorten } from '../game/notation'

/** Ein Zug als Figurenbild und Feld, z. B. ♘ f3. Für Anfänger leichter zu lesen als „Sf3“. */
export function ZugBild({ san, farbe, className, bild = 'size-[21px]' }: { san: string; farbe: Color; className?: string; bild?: string }) {
  const { figur, rest } = sanTeile(san)
  const rochade = san.startsWith('O')
  return (
    <span className={`inline-flex items-center gap-[1px] whitespace-nowrap tabular-nums ${className ?? ''}`}>
      {!rochade && <img src={figurBild(farbe, figur)} alt="" className={`${bild} shrink-0 ${farbe === 'b' ? '[filter:drop-shadow(0_0_0.7px_#fff)_drop-shadow(0_0_0.7px_#ddd)]' : ''}`} />}
      <span>{rochade ? san.replaceAll('O', '0') : rest}</span>
    </span>
  )
}

/** Die nächsten Züge als Tabelle: oben du, unten der Gegner, von links nach rechts. Jeder Zug lässt sich antippen. */
export function LinienRaster({ folge, ich, schritt, onSchritt, spalten = 5 }: {
  folge: Folgezug[]
  ich: Color
  /** Zuletzt gezeigter Zug, 1 = erster Zug der Folge, 0 = noch keiner. */
  schritt: number
  onSchritt: (schritt: number) => void
  spalten?: number
}) {
  if (folge.length === 0) return null
  const reihen = [folge[0].farbe, folge[0].farbe === 'w' ? 'b' : 'w'] as Color[]
  return (
    <div className="grid items-stretch gap-1" style={{ gridTemplateColumns: `auto repeat(${spalten}, minmax(0, 1fr))` }} role="group" aria-label="Die nächsten Züge">
      {reihen.map((farbe, r) => [
        <span key={farbe} className="flex items-center pr-1.5 text-[13px] text-leise">{farbe === ich ? 'Du' : 'Gegner'}</span>,
        ...Array.from({ length: spalten }, (_, s) => {
          const i = s * 2 + r
          const f = folge[i]
          if (!f) return <span key={farbe + s} className="min-h-[38px] rounded-[8px] bg-karte/35" />
          const aktiv = schritt === i + 1
          const gezeigt = schritt > i + 1
          return (
            <button
              key={farbe + s}
              type="button"
              onClick={() => onSchritt(i + 1)}
              aria-pressed={aktiv}
              aria-label={`Zug ${s + 1}, ${farbe === ich ? 'du' : 'Gegner'}: ${zugInWorten(f.zug)}`}
              className={`flex min-h-[38px] min-w-0 items-center justify-center rounded-[8px] text-[13.5px] font-medium transition-colors ${aktiv ? 'bg-orange text-auf-orange' : gezeigt ? 'bg-karte-hoch' : 'bg-karte hover:bg-karte-hoch'}`}
            >
              <ZugBild san={f.san} farbe={f.farbe} bild="size-[19px]" />
            </button>
          )
        }),
      ])}
    </div>
  )
}
