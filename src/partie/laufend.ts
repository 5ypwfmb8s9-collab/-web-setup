// Die eine laufende Partie der App, verbunden mit Stockfish und dem Speicher.
import { merkeFehler } from '../fehler/merken'
import { useSyncExternalStore } from 'react'
import { leistungIn } from '../analyse/elo'
import { analyseEngine, gegnerZug } from '../engine/engines'
import { stufeZu } from '../engine/stufen'
import { ladeBuch, theorieZug } from '../eroeffnung/buch'
import { erstellePgn } from '../game/pgn'
import { uciVon } from '../game/notation'
import { einstellung, setzeEinstellung } from '../speicher/einstellungen'
import { partieMerken } from '../speicher/partien'
import { PartieSteuerung } from './steuerung'

const GRENZEN = {
  schnell: { ms: 4000, tiefe: 18 },
  normal: { ms: 10_000, tiefe: 22 },
  gruendlich: { ms: 25_000, tiefe: 28 },
}

void ladeBuch()

export const partie = new PartieSteuerung({
  analyse: (auftrag) => analyseEngine.suche(auftrag),
  gegnerZug: (zuege, stufe) => gegnerZug(zuege, stufe),
  grenzen: () => GRENZEN[einstellung('engine').gruendlichkeit],
  warte: (ms) => new Promise((r) => setTimeout(r, ms)),
  theorie: theorieZug,
  sichere: (p) => setzeEinstellung('laufendePartie', p),
  beurteilt: merkeFehler,
  beendet: (z) => {
    // Ohne einen einzigen selbst gespielten Zug gibt es nichts aufzuheben.
    if (z.zuege.length <= z.vorgabe) return
    const stufe = stufeZu(z.stufe).name
    void partieMerken({
      id: z.id,
      datum: z.beginn,
      stufe,
      uci: z.zuege.map(uciVon),
      vorgabe: z.vorgabe,
      pgn: erstellePgn(z.zuege, { stufe, datum: new Date(z.beginn), farbe: z.farbe, aufgegeben: z.ende?.ergebnis === 'niederlage' && z.ende.text.includes('aufgegeben') }),
      farbe: z.farbe,
      ergebnis: z.ende?.ergebnis,
      text: z.ende?.text,
      leistung: leistungIn(z),
    })
  },
})

export function usePartie() {
  return useSyncExternalStore(partie.beobachte, partie.zustand)
}

export function useEngineStatus() {
  return useSyncExternalStore(analyseEngine.beobachte, () => analyseEngine.status)
}
