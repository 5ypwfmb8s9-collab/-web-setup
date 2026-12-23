import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import type { Lernfrage } from '../lernen/frage'
import { spiele } from '../ton/ton'

/** Lernmodus: erst nachdenken, dann ziehen. Die Frage stammt aus der aktuellen Stellung. */
export function LernFrage({ frage, onFertig }: { frage: Lernfrage; onFertig: () => void }) {
  const [antwort, setAntwort] = useState<number | null>(null)
  const [tipp, setTipp] = useState(0)
  // Lange Antworten stehen untereinander, kurze nebeneinander.
  const lang = frage.optionen.some((o) => o.length > 12)
  const irrtum = antwort !== null && antwort !== frage.richtig ? frage.irrtum?.[antwort] : undefined
  return (
    <section aria-label="Lernfrage" className="flex flex-col gap-3">
      <h2 className="text-[17px] leading-6 font-semibold">{frage.frage}</h2>
      <div className={`grid gap-2 ${lang ? 'grid-cols-1' : 'grid-cols-3'}`}>
        {frage.optionen.map((o, i) => {
          const richtig = antwort !== null && i === frage.richtig
          const falsch = antwort === i && i !== frage.richtig
          return (
            <button
              key={o + i}
              type="button"
              disabled={antwort !== null}
              onClick={() => {
                setAntwort(i)
                spiele(i === frage.richtig ? 'richtig' : 'falsch')
              }}
              className={`flex min-h-12 items-center gap-2 rounded-[11px] ${lang ? 'justify-start px-3.5 text-left text-[15.5px] leading-5' : 'justify-center text-[16px]'} font-medium ${richtig ? 'bg-gut text-[#12200a]' : falsch ? 'bg-schlecht text-[#2a0c08]' : 'bg-karte enabled:hover:bg-karte-hoch disabled:opacity-60'}`}
            >
              {richtig && <Check aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.6} />}
              {falsch && <X aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.6} />}
              {o}
            </button>
          )
        })}
      </div>
      {antwort === null && tipp > 0 && (
        <ul className="flex flex-col gap-1 text-[15px] leading-[21px] text-[#d0d0d0]">
          {frage.tipps.slice(0, tipp).map((t, i) => <li key={i}><b className="font-semibold text-orange">Tipp {i + 1}: </b>{t}</li>)}
        </ul>
      )}
      {antwort !== null && (
        <p role="status" className="text-[15px] leading-[21px]"><b className="font-semibold">{antwort === frage.richtig ? 'Richtig. ' : 'Nicht ganz. '}</b>{irrtum && `${irrtum} `}{frage.erklaerung}</p>
      )}
      <div className="flex gap-2">
        {antwort === null && tipp < 3 && <Knopf className="flex-1" onClick={() => setTipp((n) => n + 1)}>{tipp === 0 ? 'Tipp' : 'Nächster Tipp'}</Knopf>}
        <Knopf className="flex-1" art={antwort === null ? 'normal' : 'haupt'} onClick={onFertig}>{antwort === null ? 'Überspringen' : 'Weiter'}</Knopf>
      </div>
    </section>
  )
}
