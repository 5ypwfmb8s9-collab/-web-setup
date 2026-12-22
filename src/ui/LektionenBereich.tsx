import { useState } from 'react'
import { KAPITEL, LEKTIONEN } from '../lektionen/daten'
import { LektionAnsicht } from './LektionAnsicht'

/**
 * Lektionsübersicht und offene Lektion. Der Fortschritt bleibt bis zum Neuladen erhalten;
 * die dauerhafte Speicherung in IndexedDB folgt in Phase 6.
 */
export function LektionenBereich() {
  const [offen, setOffen] = useState<number | null>(null)
  const [geloest, setGeloest] = useState<Set<string>>(new Set())

  const lektion = LEKTIONEN.find((l) => l.id === offen)
  if (lektion) {
    return (
      <LektionAnsicht
        key={lektion.id}
        lektion={lektion}
        geloest={geloest}
        onGeloest={(s) => setGeloest((alt) => new Set(alt).add(s))}
        onZurueck={() => setOffen(null)}
      />
    )
  }

  return (
    <section className="flex flex-col gap-5">
      <h2 className="text-xl font-bold">Lektionen</h2>
      {KAPITEL.map((kap) => (
        <div key={kap}>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-400">{kap}</h3>
          <ul className="flex flex-col gap-2">
            {LEKTIONEN.filter((l) => l.kapitel === kap).map((l) => {
              const erledigt = l.aufgaben.filter((_, i) => geloest.has(`${l.id}:${i}`)).length
              const fertig = erledigt === l.aufgaben.length
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => setOffen(l.id)}
                    className="flex w-full items-center justify-between rounded-xl bg-stone-800 p-4 text-left"
                  >
                    <span>
                      <span className="text-stone-400">{l.id}. </span>
                      <span className="font-medium">{l.titel}</span>
                    </span>
                    <span className={fertig ? 'text-emerald-300' : 'text-stone-400'}>
                      {fertig ? '✓' : `${erledigt}/${l.aufgaben.length}`}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
