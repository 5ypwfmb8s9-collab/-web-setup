// Der Coach. Alle Aussagen kommen aus der echten Stellung und den Stockfish-Daten.
// Bewertungen sind in Bauerneinheiten (1 Bauer = 100 Centipawn) angegeben.
import { Chess, type Move } from 'chess.js'
import { bewertungInCp, type Analysezeile } from '../engine/uci'
import { DEINE_FIGUR_AKK, FIGUR_AKK } from '../game/rules'
import { ideen, strategie, warumBesser, type Idee } from './erklaerung'
import { istBrillant } from './brillant'

export type Bewertung = 'brillant' | 'stark' | 'bester' | 'gut' | 'ungenau' | 'fehler' | 'patzer'

export interface CoachEingabe {
  /** Stellung vor dem Zug, Spieler am Zug. */
  fenVorher: string
  /** Der gespielte Zug in UCI, z. B. "e2e4". */
  zugUci: string
  /** Analyse der Stellung vor dem Zug (Sicht: Spieler am Zug). */
  analyseVorher: Analysezeile | null
  /** Analyse der Stellung nach dem Zug (Sicht: Gegner am Zug). */
  analyseNachher: Analysezeile | null
  /** Zweitbeste Variante der Stellung vor dem Zug (Sicht: Spieler am Zug), falls bekannt. */
  zweitAnalyse?: Analysezeile | null
  /** Der beste Zug laut Stockfish, falls bekannt. */
  bestzugUci: string | null
}

export interface CoachUrteil {
  bewertung: Bewertung
  titel: string
  /** Verlust gegenüber dem besten Zug in Bauern, 0 wenn der Zug der beste war. */
  verlustBauern: number
  /** Kurze Sätze mit den Gründen. */
  begruendung: string[]
  /** Besserer Zug als Pfeil, nur wenn der gespielte Zug nicht der beste war. */
  besserZug: { von: string; nach: string; san: string } | null
  /** Drohung des Gegners nach dem Zug, falls eine erkannt wurde. */
  drohung: string | null
  /** Warum der beste Zug stärker ist (leer, wenn der gespielte Zug der beste war). */
  warumBesser: string[]
  /** Die nächsten Züge laut Stockfish, mit Erklärung je Zug. */
  ideen: Idee[]
  /** Plan für die Seite am Zug. */
  strategie: string[]
}

/** Formatiert Centipawn als Bauern, z. B. "+1,2" oder "−0,3". */
export function formatBauern(cp: number): string {
  const b = (Math.abs(cp) / 100).toFixed(1).replace('.', ',')
  if (cp === 0) return '0,0'
  return (cp > 0 ? '+' : '−') + b
}

/** Ordnet den Verlust (in Centipawn) einer Bewertung zu. */
export function klassifiziere(verlustCp: number, warBesterZug: boolean): Bewertung {
  if (warBesterZug || verlustCp <= 10) return 'bester'
  if (verlustCp <= 50) return 'gut'
  if (verlustCp <= 100) return 'ungenau'
  if (verlustCp <= 250) return 'fehler'
  return 'patzer'
}

/** Ab diesem Vorsprung gegenüber der zweitbesten Variante ist der beste Zug „stark“. */
export const STARK_ABSTAND_CP = 150

const TITEL: Record<Bewertung, string> = {
  brillant: 'Brillanter Zug',
  stark: 'Starker Zug',
  bester: 'Bester Zug',
  gut: 'Guter Zug',
  ungenau: 'Ungenauer Zug',
  fehler: 'Fehler',
  patzer: 'Patzer',
}

/** Erstellt das Urteil zum gespielten Zug. */
export function bewerteZug(eingabe: CoachEingabe): CoachUrteil {
  const vorher = new Chess(eingabe.fenVorher)
  const zug = vorher.moves({ verbose: true }).find((z) => z.lan === eingabe.zugUci || z.from + z.to + (z.promotion ?? '') === eingabe.zugUci)
  if (!zug) {
    throw new Error('Der Zug passt nicht zur Stellung.')
  }
  const warBester = eingabe.bestzugUci === eingabe.zugUci

  // Sicht des Spielers am Zug: vorher direkt, nachher gegnerische Bewertung negieren.
  const bestCp = eingabe.analyseVorher ? bewertungInCp(eingabe.analyseVorher) : null
  const gespieltCp = eingabe.analyseNachher ? -bewertungInCp(eingabe.analyseNachher) : null

  const verlustCp =
    bestCp !== null && gespieltCp !== null ? Math.max(0, bestCp - gespieltCp) : 0
  let bewertung = klassifiziere(verlustCp, warBester)
  // Besondere Züge nur für den besten Zug: Brillant (Opfer mit Gewinn) oder Stark (klar besser als die Alternative).
  if (warBester && bestCp !== null && eingabe.analyseVorher) {
    const hauptvariante = eingabe.analyseVorher.pv
    if (istBrillant(vorher, hauptvariante)) {
      bewertung = 'brillant'
    } else if (eingabe.zweitAnalyse && bestCp - bewertungInCp(eingabe.zweitAnalyse) >= STARK_ABSTAND_CP) {
      bewertung = 'stark'
    }
  }

  const begruendung: string[] = []
  if (gespieltCp !== null) {
    begruendung.push(`Nach deinem Zug steht es aus deiner Sicht ${formatBauern(gespieltCp)} Bauern.`)
  }

  let besserZug: CoachUrteil['besserZug'] = null
  if (!warBester && eingabe.bestzugUci) {
    const bestZugObj = vorher
      .moves({ verbose: true })
      .find((z) => z.from + z.to + (z.promotion ?? '') === eingabe.bestzugUci)
    if (bestZugObj) {
      besserZug = { von: bestZugObj.from, nach: bestZugObj.to, san: bestZugObj.san }
      begruendung.push(`Der beste Zug wäre ${bestZugObj.san}.`)
      if (bestZugObj.captured) {
        begruendung.push(`Mit ${bestZugObj.san} schlägst du ${FIGUR_AKK[bestZugObj.captured]}.`)
      }
      if (bestCp !== null && gespieltCp !== null && verlustCp > 0) {
        begruendung.push(
          `Mit dem besten Zug stünde es ${formatBauern(bestCp)}, du verlierst also ${(verlustCp / 100).toFixed(1).replace('.', ',')} Bauern.`,
        )
      }
    }
  }

  const drohung = erkenneDrohung(eingabe.fenVorher, zug, eingabe.analyseNachher)

  const hauptvariante = eingabe.analyseVorher?.pv ?? []
  const beste = eingabe.bestzugUci ?? hauptvariante[0] ?? null

  return {
    bewertung,
    titel: TITEL[bewertung],
    verlustBauern: verlustCp / 100,
    begruendung,
    besserZug,
    drohung,
    warumBesser: warumBesser(vorher, eingabe.zugUci, beste),
    ideen: ideen(vorher, hauptvariante),
    strategie: strategie(vorher),
  }
}

/** Prüft die beste Antwort des Gegners nach dem Zug auf eine Schlagdrohung oder Schach. */
function erkenneDrohung(
  fenVorher: string,
  zug: Move,
  analyseNachher: Analysezeile | null,
): string | null {
  const nach = new Chess(fenVorher)
  nach.move({ from: zug.from, to: zug.to, promotion: zug.promotion })
  const antwortUci = analyseNachher?.pv[0]
  if (!antwortUci) return null
  const antwort = nach
    .moves({ verbose: true })
    .find((z) => z.from + z.to + (z.promotion ?? '') === antwortUci)
  if (!antwort) return null
  if (antwort.captured) {
    return `Der Gegner könnte danach ${DEINE_FIGUR_AKK[antwort.captured]} auf ${antwort.to} schlagen.`
  }
  if (antwort.san.includes('+')) {
    return 'Der Gegner könnte danach Schach geben.'
  }
  return null
}
