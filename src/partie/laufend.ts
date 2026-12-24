// Die eine laufende Partie der App, verbunden mit Stockfish und dem Speicher.
import { merkeFehler } from '../fehler/merken'
import { useSyncExternalStore } from 'react'
import { leistungIn } from '../analyse/elo'
import { analyseEngine, gegnerZug } from '../engine/engines'
import { stufeZu } from '../engine/stufen'
import { ladeBuch, theorieZug } from '../eroeffnung/buch'
import { erstellePgn } from '../game/pgn'
import { uciVon } from '../game/notation'
import { einstellung, setzeEinstellung, type Einstellungen } from '../speicher/einstellungen'
import { partieMerken } from '../speicher/partien'
import { PartieSteuerung } from './steuerung'
import type { Rechengrenzen } from './vorschlag'

const GRENZEN: Record<Einstellungen['engine']['gruendlichkeit'], Rechengrenzen> = {
  schnell: { zeigeTiefe: 14, zeigeMs: 700, tiefe: 15, ms: 1200 },
  normal: { zeigeTiefe: 15, zeigeMs: 1000, tiefe: 16, ms: 2500 },
  gruendlich: { zeigeTiefe: 17, zeigeMs: 2000, tiefe: 20, ms: 8000 },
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
