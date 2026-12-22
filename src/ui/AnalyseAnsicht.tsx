import { useState } from 'react'
import { Chess, type Square } from 'chess.js'
import { analysierePartie, type Auswerter, type PartieAnalyse } from '../analyse/partie'
import { aktivitaetMerken, partieMerken } from '../speicher/aktionen'
import { zielfelder, zugPruefen } from '../game/rules'
import { Brett } from './Brett'

interface Props {
  /** Züge der Partie in UCI-Schreibweise. */
  uciZuege: string[]
  pgn: string
  stufeName: string
  auswerter: Auswerter
  /** Ist die Analyse möglich (Engine bereit und gerade niemand am Zug)? */
  verfuegbar: boolean
}

export function AnalyseAnsicht({ uciZuege, pgn, stufeName, auswerter, verfuegbar }: Props) {
  const [laeuft, setLaeuft] = useState(false)
  const [fortschritt, setFortschritt] = useState<{ erledigt: number; gesamt: number } | null>(null)
  const [analyse, setAnalyse] = useState<PartieAnalyse | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [uebung, setUebung] = useState<number | null>(null)

  async function starten() {
    setLaeuft(true)
    setFehler(null)
    try {
      const ergebnis = await analysierePartie(uciZuege, auswerter, (erledigt, gesamt) =>
        setFortschritt({ erledigt, gesamt }),
      )
      setAnalyse(ergebnis)
      await partieMerken({
        id: `partie-${Date.now()}`,
        datum: new Date().toISOString(),
        stufe: stufeName,
        uci: uciZuege,
        pgn,
        analyse: {
          kurve: ergebnis.kurve,
          genauigkeit: ergebnis.genauigkeit,
          fehler: ergebnis.fehler.map((f) => ({
            halbzug: f.halbzug,
            fen: f.fen,
            gespielt: f.gespielt,
            bestzug: f.bestzug,
            verlustCp: f.verlustCp,
            bewertung: f.bewertung,
          })),
        },
      }).catch(() => undefined)
    } catch {
      setFehler('Die Analyse konnte nicht abgeschlossen werden. Versuche es noch einmal.')
    } finally {
      setLaeuft(false)
      setFortschritt(null)
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Partie-Analyse">
      <button
        type="button"
        onClick={starten}
        disabled={!verfuegbar || laeuft || uciZuege.length === 0}
        className="rounded-lg bg-emerald-700 py-2 font-medium disabled:opacity-40"
      >
        {laeuft && fortschritt
          ? `Analysiere… ${fortschritt.erledigt} von ${fortschritt.gesamt}`
          : 'Partie analysieren'}
      </button>
      {!verfuegbar && <p className="text-sm text-stone-400">Die Analyse ist möglich, sobald du am Zug bist.</p>}
      {fehler && <p className="text-sm text-red-300">{fehler}</p>}

      {analyse && (
        <>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-lg bg-stone-900 p-3">
              <p className="text-xs text-stone-400">Genauigkeit du</p>
              <p className="text-2xl font-bold">{analyse.genauigkeit.w.toFixed(1).replace('.', ',')}</p>
            </div>
            <div className="rounded-lg bg-stone-900 p-3">
              <p className="text-xs text-stone-400">Genauigkeit Stockfish</p>
              <p className="text-2xl font-bold">{analyse.genauigkeit.b.toFixed(1).replace('.', ',')}</p>
            </div>
          </div>

          <Kurve werte={analyse.kurve} />

          <h3 className="font-semibold">Deine drei wichtigsten Fehler</h3>
          {analyse.fehler.length === 0 && (
            <p className="text-sm text-emerald-200">Keine groben Fehler gefunden. Gut gespielt.</p>
          )}
          <ul className="flex flex-col gap-2">
            {analyse.fehler.map((f, i) => (
              <li key={f.halbzug} className="rounded-lg bg-stone-900 p-3 text-sm">
                <p>
                  Zug {Math.floor(f.halbzug / 2) + 1}: du hast {f.gespielt} gespielt. Verlust{' '}
                  {(f.verlustCp / 100).toFixed(1).replace('.', ',')} Bauern.
                  {f.bestzug && <> Besser wäre {f.bestzug}.</>}
                </p>
                <button
                  type="button"
                  onClick={() => setUebung(uebung === i ? null : i)}
                  className="mt-2 rounded-lg bg-stone-700 px-3 py-1"
                >
                  {uebung === i ? 'Übung schließen' : 'Stellung nachspielen'}
                </button>
                {uebung === i && f.bestzug && <Uebung fen={f.fen} bestzug={f.bestzug} />}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/** Bewertungskurve aus Sicht von Weiß, in Bauern. */
function Kurve({ werte }: { werte: number[] }) {
  const grenze = 5
  const breite = 300
  const hoehe = 120
  const n = Math.max(werte.length - 1, 1)
  const punkte = werte
    .map((w, i) => {
      const x = (i / n) * breite
      const y = hoehe / 2 - (Math.max(-grenze, Math.min(grenze, w)) / grenze) * (hoehe / 2)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  return (
    <figure className="rounded-lg bg-stone-900 p-2">
      <svg viewBox={`0 0 ${breite} ${hoehe}`} role="img" aria-label="Bewertungskurve der Partie" className="w-full">
        <line x1="0" x2={breite} y1={hoehe / 2} y2={hoehe / 2} stroke="#57534e" strokeDasharray="4 4" />
        <polyline points={punkte} fill="none" stroke="#34d399" strokeWidth="2" />
      </svg>
      <figcaption className="text-xs text-stone-400">
        Oben: Vorteil Weiß. Unten: Vorteil Schwarz. Begrenzt auf ±5 Bauern.
      </figcaption>
    </figure>
  )
}

/** Wiederholbare Übung: Der Spieler soll den besseren Zug aus der Stellung finden. */
function Uebung({ fen, bestzug }: { fen: string; bestzug: string }) {
  const [stand, setStand] = useState(fen)
  const [auswahl, setAuswahl] = useState<Square | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const aktuell = new Chess(stand)

  function ziehen(von: Square, nach: Square) {
    const pruefung = zugPruefen(aktuell, von, nach)
    if (!pruefung.legal) {
      setMeldung('Dieser Zug ist nicht erlaubt.')
      setAuswahl(null)
      return
    }
    const umwandlung = pruefung.umwandlungNoetig ? 'q' : undefined
    const uci = von + nach + (umwandlung ?? '')
    const richtig = uci === bestzug
    if (richtig) {
      setMeldung('Richtig! Das ist der bessere Zug.')
    } else {
      setMeldung(`Nicht der beste Zug. Der bessere wäre ${bestzug}.`)
    }
    void aktivitaetMerken({ typ: 'analyse', thema: 'Analyse-Übung', richtig })
    // Den gewählten Zug auf dem Brett zeigen
    const neu = new Chess(stand)
    neu.move({ from: von, to: nach, promotion: umwandlung } as never)
    setStand(neu.fen())
    setAuswahl(null)
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      <Brett
        spiel={aktuell}
        auswahl={auswahl}
        ziele={auswahl ? zielfelder(aktuell, auswahl) : []}
        letzter={null}
        schach={null}
        pfeil={null}
        gesperrt={false}
        onZug={ziehen}
        onAuswahl={setAuswahl}
      />
      {meldung && <p role="status" className="text-sm">{meldung}</p>}
      <button
        type="button"
        onClick={() => {
          setStand(fen)
          setMeldung(null)
        }}
        className="rounded-lg bg-stone-700 py-1 text-sm"
      >
        Stellung zurücksetzen
      </button>
    </div>
  )
}
