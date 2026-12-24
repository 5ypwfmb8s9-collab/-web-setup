import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Tipphaptik } from '../haptik/Tipphaptik'
import type { Lernfrage } from '../lernen/frage'
import { spiele } from '../ton/ton'

/** Antworten zum Antippen. Nach der Wahl zeigt jede, ob sie stimmt. */
export function Antworten({ optionen, richtig, antwort, onAntwort }: { optionen: string[]; richtig: number; antwort: number | null; onAntwort: (i: number) => void }) {
  // Lange Antworten stehen untereinander, kurze nebeneinander.
  const lang = optionen.some((o) => o.length > 12)
  return (
    <div className={`grid gap-2 ${lang ? 'grid-cols-1' : 'grid-cols-3'}`}>
      {optionen.map((o, i) => {
        const stimmt = antwort !== null && i === richtig
        const falsch = antwort === i && i !== richtig
        return (
          <button
            key={o + i}
            type="button"
            disabled={antwort !== null}
            onClick={() => {
              onAntwort(i)
              spiele(i === richtig ? 'richtig' : 'falsch')
            }}
            className={`flex min-h-12 items-center gap-2 rounded-[10px] ${lang ? 'justify-start px-3.5 text-left text-[15.5px] leading-5' : 'justify-center text-[16px]'} font-medium ${stimmt ? 'bg-gut text-tinte' : falsch ? 'bg-schlecht text-tinte' : 'bg-karte enabled:hover:bg-karte-hoch disabled:opacity-60'}`}
          >
            {stimmt && <Check aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.6} />}
            {falsch && <X aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.6} />}
            {o}
            {antwort === null && <Tipphaptik />}
          </button>
        )
      })}
    </div>
  )
}

/** Lernmodus: erst nachdenken, dann ziehen. Die Frage stammt aus der aktuellen Stellung. */
export function LernFrage({ frage, onHilfe, onFertig }: { frage: Lernfrage; onHilfe?: () => void; onFertig: () => void }) {
  const [antwort, setAntwort] = useState<number | null>(null)
  const [tipp, setTipp] = useState(0)
  const irrtum = antwort !== null && antwort !== frage.richtig ? frage.irrtum?.[antwort] : undefined
  return (
    <section aria-label="Lernfrage" className="flex flex-col gap-3">
      <h2 className="text-[17px] leading-6 font-semibold">{frage.frage}</h2>
      <Antworten optionen={frage.optionen} richtig={frage.richtig} antwort={antwort} onAntwort={(i) => { setAntwort(i); onHilfe?.() }} />
      {antwort === null && tipp > 0 && (
        <ul className="flex flex-col gap-1 text-[16px] leading-[22px] text-text">
          {frage.tipps.slice(0, tipp).map((t, i) => <li key={i}><b className="font-semibold text-weg">Tipp {i + 1}: </b>{t}</li>)}
        </ul>
      )}
      {antwort !== null && (
        <p role="status" className="text-[16px] leading-[22px]"><b className="font-semibold">{antwort === frage.richtig ? 'Richtig. ' : 'Nicht ganz. '}</b>{irrtum && `${irrtum} `}{frage.erklaerung}</p>
      )}
      <div className="flex gap-2">
        {antwort === null && tipp < 3 && <Knopf className="flex-1" onClick={() => { setTipp((n) => n + 1); onHilfe?.() }}>{tipp === 0 ? 'Tipp' : 'Nächster Tipp'}</Knopf>}
        <Knopf className="flex-1" art={antwort === null ? 'normal' : 'haupt'} onClick={onFertig}>{antwort === null ? 'Überspringen' : 'Weiter'}</Knopf>
      </div>
    </section>
  )
}
