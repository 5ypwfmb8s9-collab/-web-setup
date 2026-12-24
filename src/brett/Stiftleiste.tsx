import { Eraser, Undo2 } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { ZEICHENFARBEN, type Stift, type Zeichenfarbe } from './stift'

const KNOPF = 'flex size-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-karte active:bg-karte-hoch disabled:opacity-35'

/** Steht an der Stelle der Werkzeugleiste, solange mit dem Stift gezeichnet wird. */
export function Stiftleiste({ stift }: { stift: Stift }) {
  return (
    <div role="toolbar" aria-label="Zeichnen" className="shrink-0 border-t border-linie bg-grund px-2 pt-2 pb-[max(6px,calc(var(--unten)*0.75))]">
      <p className="px-2 text-[14px] leading-[18px] text-leise">
        Wische für einen Pfeil, tippe für ein Feld. Ohne Stift geht es auch: doppelt tippen, für einen Pfeil dabei ziehen.
        <span className="hidden mausgeraet:inline"> Mit der Maus geht es auch ohne Stift: rechte Taste, dazu Umschalt, Alt oder Strg für andere Farben.</span>
      </p>
      <div className="mt-1 flex items-center">
        <div role="radiogroup" aria-label="Farbe" className="flex">
          {(Object.keys(ZEICHENFARBEN) as Zeichenfarbe[]).map((farbe) => (
            <button key={farbe} type="button" role="radio" aria-checked={stift.farbe === farbe} aria-label={ZEICHENFARBEN[farbe].name} onClick={() => stift.setzeFarbe(farbe)} className="flex h-11 w-10 items-center justify-center">
              <span className={`size-[26px] rounded-full transition-shadow ${stift.farbe === farbe ? 'shadow-[0_0_0_2px_var(--color-grund),0_0_0_4.5px_var(--color-text)]' : ''}`} style={{ backgroundColor: ZEICHENFARBEN[farbe].knopf }} />
              <Tipphaptik />
            </button>
          ))}
        </div>
        <button type="button" aria-label="Letzten Strich zurücknehmen" onClick={stift.zurueck} disabled={!stift.kannZurueck} className={`${KNOPF} ml-auto`}><Undo2 aria-hidden="true" className="size-[22px]" strokeWidth={1.9} />{stift.kannZurueck && <Tipphaptik />}</button>
        <button type="button" aria-label="Zeichnung löschen" onClick={stift.leere} disabled={stift.striche.length === 0} className={KNOPF}><Eraser aria-hidden="true" className="size-[22px]" strokeWidth={1.9} />{stift.striche.length > 0 && <Tipphaptik />}</button>
        <Knopf art="haupt" className="ml-1.5" onClick={() => stift.setzeAn(false)}>Fertig</Knopf>
      </div>
    </div>
  )
}
