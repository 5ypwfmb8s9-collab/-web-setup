// Die zehn Welten auf dem Level-Pfad. Jede übt ein Motiv und hat ihre eigenen Brettfarben.
import type { PieceSymbol } from 'chess.js'
import type { Thema } from '../taktik/themen'

export interface Welt {
  name: string
  /** Wohin der Weg führt, z. B. „ins Beutefeld“. */
  dorthin: string
  /** Diese Motive kommen hier neu dazu, das leichteste zuerst. */
  themen: Thema[]
  /** Mit dieser Figur ziehst du durch die Welt. */
  figur: PieceSymbol
  /** Diese schwarze Figur bewacht die Prüfung am Ende. */
  waechter: PieceSymbol
  farben: { hell: string; dunkel: string; grund: string }
  /** Das Motiv der Welt auf drei mal drei Feldern, von oben links nach unten rechts. Großbuchstaben sind Weiß. */
  bild: string
}

export const WELTEN: Welt[] = [
  { name: 'Mattwiese', dorthin: 'auf die Mattwiese', themen: ['mateIn1'], figur: 'p', waechter: 'p', farben: { hell: '#e9efdc', dunkel: '#83b08a', grund: '#1b3831' }, bild: '..k/.Q./P..' },
  { name: 'Beutefeld', dorthin: 'ins Beutefeld', themen: ['hangingPiece'], figur: 'p', waechter: 'n', farben: { hell: '#f4ebd3', dunkel: '#cba661', grund: '#383020' }, bild: '.../.../R.n' },
  { name: 'Gabelwald', dorthin: 'in den Gabelwald', themen: ['fork'], figur: 'n', waechter: 'n', farben: { hell: '#dfeeea', dunkel: '#64a4a3', grund: '#14373a' }, bild: 'k.q/.../.N.' },
  { name: 'Fesselburg', dorthin: 'zur Fesselburg', themen: ['pin', 'skewer'], figur: 'n', waechter: 'b', farben: { hell: '#e8eaf0', dunkel: '#949cb6', grund: '#2a2e40' }, bild: '..k/.n./B..' },
  { name: 'Jagdrevier', dorthin: 'ins Jagdrevier', themen: ['mateIn2', 'backRankMate'], figur: 'b', waechter: 'b', farben: { hell: '#f5e5dd', dunkel: '#d08d7b', grund: '#3b2328' }, bild: 'R.k/.pp/...' },
  { name: 'Abzugsschlucht', dorthin: 'in die Abzugsschlucht', themen: ['discoveredAttack', 'discoveredCheck', 'doubleCheck'], figur: 'b', waechter: 'r', farben: { hell: '#eeedda', dunkel: '#a5ab68', grund: '#2b3019' }, bild: '..q/.N./B..' },
  { name: 'Endspielküste', dorthin: 'an die Endspielküste', themen: ['advancedPawn', 'promotion', 'pawnEndgame', 'rookEndgame'], figur: 'r', waechter: 'r', farben: { hell: '#e1eff6', dunkel: '#66a4c9', grund: '#13334b' }, bild: '.../KP./..k' },
  { name: 'Lockvogeltal', dorthin: 'ins Lockvogeltal', themen: ['deflection', 'attraction', 'capturingDefender'], figur: 'r', waechter: 'q', farben: { hell: '#f8e5ef', dunkel: '#d28fb1', grund: '#402338' }, bild: 'n../..b/R.R' },
  { name: 'Opferberg', dorthin: 'auf den Opferberg', themen: ['sacrifice', 'kingsideAttack', 'exposedKing'], figur: 'q', waechter: 'q', farben: { hell: '#f9e8db', dunkel: '#dd9464', grund: '#42241c' }, bild: '.k./ppB/...' },
  { name: 'Meistergipfel', dorthin: 'auf den Meistergipfel', themen: ['mateIn3', 'quietMove', 'trappedPiece', 'intermezzo'], figur: 'k', waechter: 'k', farben: { hell: '#f6f1e2', dunkel: '#d8bd6c', grund: '#1f2748' }, bild: '.rk/Npp/...' },
]

export const JE_WELT = 10
export const ANZAHL = WELTEN.length * JE_WELT

export type LevelArt = 'motiv' | 'mischung' | 'pruefung'

export interface LevelPlan {
  nr: number
  /** Nummer der Welt ab 0 und Platz darin ab 1. */
  welt: number
  platz: number
  art: LevelArt
  /** Ein Motiv je Aufgabe. Bei Mischung und Prüfung ist jedes aus einer anderen Welt, von dieser zurück bis zur ersten. */
  themen: Thema[]
  /** So schwer sollen die Aufgaben sein, als Wertung bei Lichess. */
  wertung: number
}

/** Was in Level `nr` geübt wird. Danach sucht scripts/level.mjs die Aufgaben aus. */
export function planVon(nr: number): LevelPlan {
  const welt = Math.floor((nr - 1) / JE_WELT)
  const platz = ((nr - 1) % JE_WELT) + 1
  // In der ersten Welt gibt es noch nichts zu mischen.
  const art: LevelArt = platz === JE_WELT ? 'pruefung' : welt > 0 && (platz === 5 || platz === 8) ? 'mischung' : 'motiv'
  const anzahl = art === 'pruefung' ? 5 : welt === 0 ? 3 : 4
  const themen = Array.from({ length: anzahl }, (_, i) => {
    const eigene = WELTEN[welt].themen
    if (art === 'motiv') return eigene[Math.floor(((platz - 1) * eigene.length) / (JE_WELT - 1))]
    const zurueck = Math.round((welt * (anzahl - 1 - i)) / (anzahl - 1))
    // Das zweite gemischte Level einer Welt nimmt die Welten dazwischen.
    const { themen: dort } = WELTEN[Math.min(welt, zurueck + (platz === 8 ? 1 : 0))]
    return dort[(nr + i) % dort.length]
  })
  return { nr, welt, platz, art, themen, wertung: 450 + welt * 150 + (platz - 1) * 20 }
}
