import { Crosshair } from 'lucide-react'
import { ZugBild } from '../bausteine/LinienRaster'
import { Tipphaptik } from '../haptik/Tipphaptik'
import type { Angriffszug } from '../taktik/vorbereitung'

/** „Matt vorbereiten“ nach der Lösung: jeder eigene Zug mit seiner Aufgabe. Markiert ist der, der die Mattdrohung erzeugt. */
export function Angriffsweg({ zuege, texte, schritt, onSchritt }: {
  zuege: Angriffszug[]
  /** Sätze von Claude, wenn es welche gibt. */
  texte?: Record<number, string>
  /** Dieser Zug steht gerade auf dem Brett, 1 = der erste der Lösung. */
  schritt: number
  onSchritt: (schritt: number) => void
}) {
  return (
    <ol aria-label="So lief der Angriff" className="flex flex-col gap-1">
      {zuege.map(({ i, zug, text, vorbereitung }) => (
        <li key={i}>
          <button type="button" aria-pressed={schritt === i + 1} onClick={() => onSchritt(i + 1)} className={`relative flex min-h-11 w-full items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-left text-[16px] leading-[21px] transition-colors ${schritt === i + 1 ? 'bg-karte-hoch' : vorbereitung ? 'bg-karte' : 'hover:bg-karte'}`}>
            <span className="flex size-5 shrink-0 items-center justify-center">
              {vorbereitung ? <Crosshair aria-label="Hier entsteht die Mattdrohung" className="size-5 text-weg" strokeWidth={2} /> : <span aria-hidden="true" className="size-1.5 rounded-full bg-leise" />}
            </span>
            <ZugBild san={zug.san} farbe={zug.color} className="min-w-[58px] shrink-0 font-semibold" bild="size-[21px]" />
            <span className={`flex-1 ${vorbereitung ? 'font-medium text-weg' : ''}`}>{texte?.[i] ?? text}</span>
            <Tipphaptik />
          </button>
        </li>
      ))}
    </ol>
  )
}
