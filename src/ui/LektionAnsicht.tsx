import { useMemo, useState } from 'react'
import { Chess, type Square } from 'chess.js'
import { zielfelder, zugPruefen, type Umwandlung } from '../game/rules'
import type { Lektion } from '../lektionen/daten'
import { Brett } from './Brett'
import { aktivitaetMerken } from '../speicher/aktionen'

interface Props {
  lektion: Lektion
  geloest: Set<string>
  onGeloest: (schluessel: string) => void
  onZurueck: () => void
}

const UMWANDLUNG_WAHL: { wert: Umwandlung; text: string }[] = [
  { wert: 'q', text: 'Dame' },
  { wert: 'r', text: 'Turm' },
  { wert: 'b', text: 'Läufer' },
  { wert: 'n', text: 'Springer' },
]

export function LektionAnsicht({ lektion, geloest, onGeloest, onZurueck }: Props) {
  const [index, setIndex] = useState(0)
  const [auswahl, setAuswahl] = useState<Square | null>(null)
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'fehler' | 'info'; text: string } | null>(null)
  const [hinweisOffen, setHinweisOffen] = useState(false)
  const [umwandlung, setUmwandlung] = useState<{ von: Square; nach: Square } | null>(null)

  const aufgabe = lektion.aufgaben[index]
  const schluessel = (i: number) => `${lektion.id}:${i}`
  const stellung = useMemo(() => new Chess(aufgabe.fen), [aufgabe.fen])
  const loest = geloest.has(schluessel(index))
  const alleGeloest = lektion.aufgaben.every((_, i) => geloest.has(schluessel(i)))

  function zugVersuchen(von: Square, nach: Square, wahl?: Umwandlung) {
    if (loest) return
    const pruefung = zugPruefen(stellung, von, nach)
    if (!pruefung.legal) {
      setMeldung({ art: 'fehler', text: 'Dieser Zug ist nicht erlaubt.' })
      setAuswahl(null)
      return
    }
    if (pruefung.umwandlungNoetig && !wahl) {
      setUmwandlung({ von, nach })
      return
    }
    setUmwandlung(null)
    const uci = von + nach + (wahl ?? '')
    if (aufgabe.loesungen.includes(uci)) {
      onGeloest(schluessel(index))
      void aktivitaetMerken({ typ: 'lektion', thema: lektion.kapitel, richtig: true })
      setMeldung({ art: 'gut', text: `Richtig! ${aufgabe.erklaerung}` })
      setAuswahl(null)
      return
    }
    const falsch = aufgabe.falsch?.find((f) => f.zug === uci)
    if (falsch) {
      setMeldung({ art: 'fehler', text: falsch.text })
    } else {
      setMeldung({ art: 'info', text: 'Der Zug ist erlaubt, aber nicht die Lösung. Versuch es noch einmal.' })
    }
    setAuswahl(null)
  }

  function weiter() {
    setMeldung(null)
    setHinweisOffen(false)
    setAuswahl(null)
    setUmwandlung(null)
    setIndex((i) => Math.min(i + 1, lektion.aufgaben.length - 1))
  }

  return (
    <section className="flex flex-col gap-4" aria-label={`Lektion ${lektion.id}`}>
      <button type="button" onClick={onZurueck} className="self-start rounded-lg bg-stone-800 px-3 py-2 text-sm">
        ← Alle Lektionen
      </button>

      <div>
        <p className="text-xs uppercase tracking-wide text-stone-400">
          {lektion.kapitel} · Lektion {lektion.id}
        </p>
        <h2 className="text-xl font-bold">{lektion.titel}</h2>
      </div>

      <div className="rounded-xl bg-stone-800 p-4 text-stone-200">
        {lektion.text.map((absatz) => (
          <p key={absatz} className="mb-2 last:mb-0">
            {absatz}
          </p>
        ))}
      </div>

      <div className="flex items-center justify-between text-sm text-stone-400">
        <span>
          Aufgabe {index + 1} von {lektion.aufgaben.length}
        </span>
        <span>{loest ? '✓ gelöst' : 'offen'}</span>
      </div>

      <p className="rounded-lg bg-sky-950/60 p-3 font-semibold text-sky-100">{aufgabe.anweisung}</p>

      <Brett
        spiel={stellung}
        auswahl={auswahl}
        ziele={auswahl ? zielfelder(stellung, auswahl) : []}
        letzter={null}
        schach={null}
        pfeil={null}
        gesperrt={loest}
        onZug={(von, nach) => zugVersuchen(von, nach)}
        onAuswahl={setAuswahl}
      />

      {umwandlung && (
        <div className="rounded-xl bg-stone-800 p-3">
          <p className="mb-2 font-semibold">Welche Figur?</p>
          <div className="grid grid-cols-4 gap-2">
            {UMWANDLUNG_WAHL.map((u) => (
              <button
                key={u.wert}
                type="button"
                className="rounded-lg bg-stone-700 py-2"
                onClick={() => zugVersuchen(umwandlung.von, umwandlung.nach, u.wert)}
              >
                {u.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {meldung && (
        <p
          role="status"
          className={`rounded-lg p-3 ${
            meldung.art === 'gut'
              ? 'bg-emerald-950/70 text-emerald-200'
              : meldung.art === 'fehler'
                ? 'bg-red-950/60 text-red-200'
                : 'bg-stone-800 text-stone-200'
          }`}
        >
          {meldung.text}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setHinweisOffen(true)}
          disabled={loest || hinweisOffen}
          className="flex-1 rounded-lg bg-stone-700 py-3 disabled:opacity-40"
        >
          Hinweis
        </button>
        {loest && index < lektion.aufgaben.length - 1 && (
          <button type="button" onClick={weiter} className="flex-1 rounded-lg bg-emerald-700 py-3 font-medium">
            Nächste Aufgabe
          </button>
        )}
      </div>
      {hinweisOffen && !loest && <p className="text-sm text-sky-200">Hinweis: {aufgabe.hinweis}</p>}

      {alleGeloest && (
        <p className="rounded-lg bg-emerald-900/50 p-3 font-semibold text-emerald-100" role="status">
          Lektion abgeschlossen. Gut gemacht!
        </p>
      )}
    </section>
  )
}

