import { useState } from 'react'
import type { Lernfrage } from '../lernen/frage'

interface Props {
  frage: Lernfrage
}

/** Lernkarte: Frage vor dem Zug, Bewertung der Antwort, drei Tipps in Stufen. */
export function LernPanel({ frage }: Props) {
  const [antwort, setAntwort] = useState<number | null>(null)
  const [tippStufe, setTippStufe] = useState(0)

  const richtig = antwort !== null && antwort === frage.richtig

  return (
    <section className="rounded-xl bg-stone-800 p-4" aria-label="Lernfrage">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-400">Lernfrage vor deinem Zug</h2>
      <p className="mt-2 font-semibold">{frage.frage}</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {frage.optionen.map((o, i) => (
          <button
            key={o + i}
            type="button"
            onClick={() => setAntwort(i)}
            className={`rounded-lg py-2 font-medium ${
              antwort === i ? (i === frage.richtig ? 'bg-emerald-700' : 'bg-red-800') : 'bg-stone-700'
            }`}
          >
            {o}
          </button>
        ))}
      </div>

      {antwort !== null && (
        <p className={`mt-3 font-semibold ${richtig ? 'text-emerald-300' : 'text-amber-300'}`} role="status">
          {richtig ? 'Richtig.' : 'Nicht ganz.'}
        </p>
      )}
      {antwort !== null && <p className="mt-1 text-sm text-stone-200">{frage.erklaerung}</p>}

      <div className="mt-3">
        {tippStufe === 0 ? (
          <button
            type="button"
            onClick={() => setTippStufe(1)}
            className="rounded-lg bg-stone-700 px-3 py-2 text-sm"
          >
            Tipp anzeigen
          </button>
        ) : (
          <ul className="space-y-1 text-sm text-sky-200">
            {frage.tipps.slice(0, tippStufe).map((t, i) => (
              <li key={i}>
                <span className="font-semibold">Tipp {i + 1}: </span>
                {t}
              </li>
            ))}
          </ul>
        )}
        {tippStufe > 0 && tippStufe < 3 && (
          <button
            type="button"
            onClick={() => setTippStufe((v) => v + 1)}
            className="mt-2 rounded-lg bg-stone-700 px-3 py-2 text-sm"
          >
            Nächster Tipp
          </button>
        )}
      </div>
    </section>
  )
}
