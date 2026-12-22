import { useMemo, useState } from 'react'
import { Chess, type Square } from 'chess.js'
import {
  nachAufgabe,
  RAETSEL,
  type Raetsel,
  START_FORTSCHRITT,
  startStellung,
  THEMA_TEXT,
  waehleRaetsel,
  type Fortschritt,
  type Thema,
} from '../taktik/puzzles'
import { zielfelder, zugPruefen, type Umwandlung } from '../game/rules'
import { Brett } from './Brett'
import { lese } from '../speicher/db'
import { aktivitaetMerken, taktikFortschrittMerken } from '../speicher/aktionen'
import { useEffect } from 'react'

const THEMEN = Object.keys(THEMA_TEXT) as Thema[]
const STUFEN_NAME = { leicht: 'leicht', mittel: 'mittel', schwer: 'schwer' } as const

const UMWANDLUNG_WAHL: { wert: Umwandlung; text: string }[] = [
  { wert: 'q', text: 'Dame' },
  { wert: 'r', text: 'Turm' },
  { wert: 'b', text: 'Läufer' },
  { wert: 'n', text: 'Springer' },
]

interface Stand {
  aufgabe: Raetsel
  fen: string
  letzter: { von: Square; nach: Square } | null
  /** Index der nächsten Lösungszüge; gerade Indizes sind Züge des Spielers. */
  index: number
  loesung: string[]
  status: 'laeuft' | 'geloest' | 'verloren'
}

function startStand(r: Raetsel): Stand {
  const { spiel, loesung } = startStellung(r)
  const erster = r.moves[0]
  return {
    aufgabe: r,
    fen: spiel.fen(),
    letzter: { von: erster.slice(0, 2) as Square, nach: erster.slice(2, 4) as Square },
    index: 0,
    loesung,
    status: 'laeuft',
  }
}

export function TaktikBereich() {
  const [fortschritt, setFortschritt] = useState<Fortschritt>(START_FORTSCHRITT)

  useEffect(() => {
    lese<{ name: string; wert: Fortschritt }>('einstellungen', 'taktik')
      .then((r) => {
        if (r) setFortschritt(r.wert)
      })
      .catch(() => undefined)
  }, [])
  const [gesehen, setGesehen] = useState<Set<string>>(new Set())
  const [thema, setThema] = useState<Thema | null>(null)
  const [stand, setStand] = useState<Stand | null>(() => {
    const r = waehleRaetsel(START_FORTSCHRITT.stufe, new Set())
    return r ? startStand(r) : null
  })
  const [auswahl, setAuswahl] = useState<Square | null>(null)
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'fehler' | 'info'; text: string } | null>(null)
  const [umwandlung, setUmwandlung] = useState<{ von: Square; nach: Square } | null>(null)

  const spiel = useMemo(() => (stand ? new Chess(stand.fen) : null), [stand])

  function naechste(f: Fortschritt = fortschritt, themaWahl: Thema | null = thema) {
    const r = waehleRaetsel(f.stufe, gesehen, themaWahl ?? undefined)
    setStand(r ? startStand(r) : null)
    if (r) setGesehen((alt) => new Set(alt).add(r.id))
    setAuswahl(null)
    setUmwandlung(null)
    setMeldung(null)
  }

  function zugSpieler(von: Square, nach: Square, wahl?: Umwandlung) {
    if (!stand || !spiel || stand.status !== 'laeuft') return
    const pruefung = zugPruefen(spiel, von, nach)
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
    const erwartet = stand.loesung[stand.index]
    if (uci !== erwartet) {
      const besterZug = new Chess(stand.fen)
      const san = zugSanVon(besterZug, erwartet)
      setStand({ ...stand, status: 'verloren' })
      const neu = nachAufgabe(fortschritt, false)
      setFortschritt(neu)
      void taktikFortschrittMerken(neu)
      void aktivitaetMerken({ typ: 'taktik', thema: stand.aufgabe.themes[0] ?? 'Taktik', richtig: false })
      setMeldung({ art: 'fehler', text: `Nicht ganz. Der beste Zug wäre ${san}.` })
      setAuswahl(null)
      return
    }

    // Richtiger Zug: Stellung weiterführen, Gegner antwortet automatisch
    const naechsteStellung = new Chess(stand.fen)
    naechsteStellung.move({ from: von, to: nach, promotion: wahl } as never)
    let index = stand.index + 1
    let letzter: Stand['letzter'] = { von, nach }
    if (index < stand.loesung.length) {
      const antwort = stand.loesung[index]
      const z = naechsteStellung.move({
        from: antwort.slice(0, 2),
        to: antwort.slice(2, 4),
        promotion: antwort[4],
      } as never)
      letzter = { von: z.from as Square, nach: z.to as Square }
      index++
    }
    const fertig = index >= stand.loesung.length
    if (fertig) {
      const neu = nachAufgabe(fortschritt, true)
      setFortschritt(neu)
      void taktikFortschrittMerken(neu)
      void aktivitaetMerken({ typ: 'taktik', thema: stand.aufgabe.themes[0] ?? 'Taktik', richtig: true })
    }
    setStand({
      ...stand,
      fen: naechsteStellung.fen(),
      letzter,
      index,
      status: fertig ? 'geloest' : 'laeuft',
    })
    setMeldung(
      fertig
        ? { art: 'gut', text: `Richtig! ${THEMA_TEXT[stand.aufgabe.themes[0]]?.erklaerung ?? ''}` }
        : { art: 'gut', text: 'Richtig! Weiter so.' },
    )
    setAuswahl(null)
  }

  if (!stand || !spiel) {
    return <p className="text-stone-300">Für diese Auswahl gibt es keine Aufgabe mehr.</p>
  }

  const aktiv = stand.status === 'laeuft'
  const zieleAuswahl = auswahl ? zielfelder(spiel, auswahl) : []
  const schachFeld = null

  return (
    <section className="flex flex-col gap-4" aria-label="Taktik-Aufgaben">
      <div>
        <h2 className="text-xl font-bold">Taktik-Aufgaben</h2>
        <p className="text-sm text-stone-400">
          Stufe {STUFEN_NAME[fortschritt.stufe]} · Serie {fortschritt.serie} von 3, bis zur nächsten Stufe
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Thema">
        <button
          type="button"
          aria-pressed={thema === null}
          onClick={() => setThema(null)}
          className={`rounded-full px-3 py-1 text-sm ${thema === null ? 'bg-emerald-700' : 'bg-stone-700'}`}
        >
          Alle Themen
        </button>
        {THEMEN.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={thema === t}
            onClick={() => setThema(t)}
            className={`rounded-full px-3 py-1 text-sm ${thema === t ? 'bg-emerald-700' : 'bg-stone-700'}`}
          >
            {THEMA_TEXT[t].name}
          </button>
        ))}
      </div>

      <p className="rounded-lg bg-sky-950/60 p-3 font-semibold text-sky-100">
        {aktiv
          ? 'Du bist am Zug. Finde den besten Zug.'
          : stand.status === 'geloest'
            ? 'Aufgabe gelöst.'
            : 'Aufgabe nicht gelöst. Der Zug steht oben in der Meldung.'}
      </p>

      <Brett
        spiel={spiel}
        auswahl={auswahl}
        ziele={zieleAuswahl}
        letzter={stand.letzter}
        schach={schachFeld}
        pfeil={null}
        gesperrt={!aktiv}
        onZug={(von, nach) => zugSpieler(von, nach)}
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
                onClick={() => zugSpieler(umwandlung.von, umwandlung.nach, u.wert)}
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
            meldung.art === 'gut' ? 'bg-emerald-950/70 text-emerald-200' : 'bg-red-950/60 text-red-200'
          }`}
        >
          {meldung.text}
        </p>
      )}

      <div className="flex flex-wrap gap-2 text-sm text-stone-300">
        {stand.aufgabe.themes.map((t) => (
          <span key={t} className="rounded-full bg-stone-800 px-3 py-1">
            {THEMA_TEXT[t].name}
          </span>
        ))}
      </div>

      {!aktiv && (
        <button
          type="button"
          onClick={() => naechste()}
          className="rounded-lg bg-emerald-700 py-3 font-medium"
        >
          Nächste Aufgabe
        </button>
      )}

      <p className="text-xs text-stone-500">
        Aufgaben aus der Lichess-Puzzle-Datenbank, Lizenz CC0 (lichess.org). Bereits {RAETSEL.length} Aufgaben im Angebot.
      </p>
    </section>
  )
}

/** SAN eines UCI-Zugs auf einer Stellung, z. B. "e2e4" → "e4". */
function zugSanVon(spiel: Chess, uci: string): string {
  const z = spiel.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] } as never)
  return z ? z.san : uci
}
