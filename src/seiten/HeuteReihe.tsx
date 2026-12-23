import { Zugsymbol } from '../brett/Zugsymbol'
import { useHeute } from '../fortschritt/heute'
import { tagVon } from '../fortschritt/statistik'
import { useAktivitaeten } from '../speicher/aktivitaeten'

/** In der Strategie zählt nur, was ohne Tipp und Fehlversuch gelang. Deshalb steht dort „auf Anhieb“, und alles andere ist ein Punkt, kein Fehler. */
const GESCHAFFT = { taktik: 'gelöst', strategie: 'auf Anhieb' }

/** Die letzten Aufgaben von heute als eine Reihe vom Brett, direkt über der Leiste. Auf niedrigen Bildschirmen braucht der Text den Platz. */
export function HeuteReihe({ typ }: { typ: 'taktik' | 'strategie' }) {
  const heute = tagVon(useHeute())
  const alle = useAktivitaeten().filter((a) => a.typ === typ && tagVon(a.zeit) === heute)
  const letzte = alle.slice(-8)
  const richtig = alle.filter((a) => a.richtig).length
  return (
    <div role="img" aria-label={alle.length === 0 ? 'Heute noch keine Aufgabe' : `Heute ${richtig} von ${alle.length} Aufgaben ${typ === 'strategie' ? 'auf Anhieb ' : ''}gelöst`} className="mt-auto pt-6 knapp:hidden">
      <p className="mb-2 flex justify-between text-[15px] text-leise">
        <span>Heute</span>
        <span className="tabular-nums">{alle.length === 0 ? 'Noch keine Aufgabe' : `${richtig} von ${alle.length} ${GESCHAFFT[typ]}`}</span>
      </p>
      <div className="-mx-4 grid grid-cols-8">
        {Array.from({ length: 8 }, (_, i) => {
          const a = letzte[i]
          return (
            <span key={i} className={`flex h-10 items-center justify-center ${a ? (i % 2 === 0 ? 'bg-dunkel' : 'bg-hell') : i % 2 === 0 ? 'bg-karte' : 'bg-karte-hoch'}`}>
              {a && (a.richtig || typ === 'taktik'
                ? <Zugsymbol art={a.richtig ? 'richtig' : 'falsch'} stumm className={`size-6 ${i === letzte.length - 1 ? 'frisch' : ''}`} />
                : <span className={`size-3 rounded-full bg-tinte/55 ${i === letzte.length - 1 ? 'frisch' : ''}`} />)}
            </span>
          )
        })}
      </div>
    </div>
  )
}
