// Die Aufstellung: 16 Ziele, und jedes erreichte Ziel bringt eine weiße Figur auf ihr Ausgangsfeld.
// Bauern stehen für erste Schritte, Figuren für größere Ziele. Reine Funktionen, ohne Speicherzugriff.
import type { PieceSymbol } from 'chess.js'
import { STUFEN } from '../engine/stufen'
import { LEKTIONEN, kennungVon } from '../lektionen/daten'
import type { GespeichertePartie } from '../speicher/partien'
import { besteSerie, type Aktivitaet } from './statistik'

export interface Leistung {
  aktivitaeten: Aktivitaet[]
  /** Gelöste Aufgaben der Lektionen als „lektion:nummer“. */
  lektionen: string[]
  eroeffnungen: string[]
  sturmRekord: number
  partien: Pick<GespeichertePartie, 'stufe' | 'ergebnis' | 'auswertung'>[]
}

export interface Ziel {
  feld: string
  art: PieceSymbol
  titel: string
  text: string
  zahl: number
  /** Dort kommt man dem Ziel näher. */
  zu: string
}

export interface ZielStand extends Ziel {
  stand: number
  erreicht: boolean
}

type Zaehler = 'lektionen' | 'taktik' | 'strategie' | 'eroeffnungen' | 'serie' | 'sturm' | 'partien' | 'siege' | 'starkeSiege' | 'analysen'
const STARK = 5

const ZIELE: (Ziel & { was: Zaehler })[] = [
  { feld: 'a2', art: 'p', was: 'lektionen', zahl: 1, titel: 'Erste Lektion', text: 'Schaff alle Aufgaben einer Lektion.', zu: '/lernen' },
  { feld: 'b2', art: 'p', was: 'taktik', zahl: 10, titel: '10 Taktikaufgaben', text: 'Löse sie allein, ohne Tipp.', zu: '/aufgaben/t/mix' },
  { feld: 'c2', art: 'p', was: 'partien', zahl: 1, titel: 'Erste Partie', text: 'Spiel eine Partie bis zum Ende.', zu: '/partie/neu' },
  { feld: 'd2', art: 'p', was: 'strategie', zahl: 5, titel: '5 Strategieaufgaben', text: 'Finde Plan und Zug gleich beim ersten Versuch.', zu: '/aufgaben/plan/mix' },
  { feld: 'e2', art: 'p', was: 'eroeffnungen', zahl: 1, titel: 'Erste Eröffnung', text: 'Spiel eine Eröffnung ohne Fehler nach.', zu: '/lernen/eroeffnungen' },
  { feld: 'f2', art: 'p', was: 'serie', zahl: 3, titel: '3 Tage in Folge', text: 'Übe an drei Tagen hintereinander.', zu: '/aufgaben' },
  { feld: 'g2', art: 'p', was: 'sturm', zahl: 10, titel: '10 im Sturm', text: 'Löse 10 Aufgaben in einem Aufgaben-Sturm.', zu: '/aufgaben/sturm' },
  { feld: 'h2', art: 'p', was: 'analysen', zahl: 1, titel: 'Erste Auswertung', text: 'Lass Stockfish eine deiner Partien auswerten.', zu: '/fortschritt/partien' },
  { feld: 'a1', art: 'r', was: 'serie', zahl: 7, titel: '7 Tage in Folge', text: 'Übe eine ganze Woche lang jeden Tag.', zu: '/aufgaben' },
  { feld: 'b1', art: 'n', was: 'taktik', zahl: 100, titel: '100 Taktikaufgaben', text: 'Löse sie allein, ohne Tipp.', zu: '/aufgaben/t/mix' },
  { feld: 'c1', art: 'b', was: 'strategie', zahl: 40, titel: '40 Strategieaufgaben', text: 'Finde Plan und Zug gleich beim ersten Versuch.', zu: '/aufgaben/plan/mix' },
  { feld: 'd1', art: 'q', was: 'starkeSiege', zahl: 1, titel: `Sieg gegen Stufe ${STARK}`, text: `Gewinn gegen Stockfish auf Stufe ${STARK} oder höher.`, zu: '/partie/neu' },
  { feld: 'e1', art: 'k', was: 'lektionen', zahl: LEKTIONEN.length, titel: 'Alle Lektionen', text: 'Schaff alle Lektionen vom Brett bis zum Endspiel.', zu: '/lernen' },
  { feld: 'f1', art: 'b', was: 'eroeffnungen', zahl: 10, titel: '10 Eröffnungsvarianten', text: 'Spiel zehn verschiedene Varianten ohne Fehler nach.', zu: '/lernen/eroeffnungen' },
  { feld: 'g1', art: 'n', was: 'sturm', zahl: 25, titel: '25 im Sturm', text: 'Löse 25 Aufgaben in einem Aufgaben-Sturm.', zu: '/aufgaben/sturm' },
  { feld: 'h1', art: 'r', was: 'siege', zahl: 1, titel: 'Erster Sieg', text: 'Gewinn eine Partie gegen Stockfish.', zu: '/partie/neu' },
]

const starkeNamen = new Set(STUFEN.filter((s) => s.nummer >= STARK).map((s) => s.name))

/** Alle 16 Ziele mit ihrem Stand, erst die Bauern von a2 bis h2, dann die Grundreihe. */
export function aufstellung(l: Leistung): ZielStand[] {
  const geloest = new Set(l.lektionen)
  const allein = l.aktivitaeten.filter((a) => a.richtig && !a.hilfe && !a.wiederholt)
  const siege = l.partien.filter((p) => p.ergebnis === 'sieg')
  const stand: Record<Zaehler, number> = {
    lektionen: LEKTIONEN.filter((x) => x.aufgaben.every((a, i) => a.nachtrag || geloest.has(kennungVon(x, i)))).length,
    taktik: allein.filter((a) => a.typ === 'taktik').length,
    strategie: allein.filter((a) => a.typ === 'strategie').length,
    eroeffnungen: l.eroeffnungen.length,
    serie: besteSerie(l.aktivitaeten),
    sturm: l.sturmRekord,
    partien: l.partien.length,
    siege: siege.length,
    starkeSiege: siege.filter((p) => starkeNamen.has(p.stufe)).length,
    analysen: l.partien.filter((p) => p.auswertung).length,
  }
  return ZIELE.map(({ was, ...z }) => ({ ...z, stand: Math.min(z.zahl, stand[was]), erreicht: stand[was] >= z.zahl }))
}

/** Das offene Ziel, von dem schon der größte Teil geschafft ist. Bei Gleichstand das frühere. */
export function naechstesZiel(ziele: ZielStand[]): ZielStand | null {
  return ziele.filter((z) => !z.erreicht).reduce<ZielStand | null>((b, z) => (b === null || z.stand / z.zahl > b.stand / b.zahl ? z : b), null)
}
