// Die nächsten Züge einer Variante: als Liste, als Satz je Zug und als Plan in einem Satz.
import { Chess, type Color, type Move, type PieceSymbol } from 'chess.js'
import type { Analysezeile } from '../engine/uci'
import { sanDeutsch, spieleUci } from '../game/notation'
import { alsSatz, zugFakten, type Fakt } from './fakten'
import { materialbilanz, tauschText } from './material'
import { DEM, DEN, NAME, gross, liste } from './sprache'

export interface Folgezug {
  uci: string
  /** Internationale Schreibweise, für die Anzeige mit sanDeutsch umwandeln. */
  san: string
  farbe: Color
  zug: Move
  /** Stellung vor und nach dem Zug. */
  vorher: string
  nachher: string
}

/** So viele Halbzüge zeigt die App von einer Variante. */
export const FOLGE_LAENGE = 10

const bekannt = new Map<string, Folgezug[]>()

/** Die nächsten Halbzüge einer Variante als Zugliste. Mehrere Teile des Coachs fragen dieselben Varianten ab. */
export function folgezuege(fen: string, pv: string[], maximal = FOLGE_LAENGE): Folgezug[] {
  const schluessel = `${fen}|${pv.slice(0, maximal).join(' ')}`
  const schon = bekannt.get(schluessel)
  if (schon) return schon
  const spiel = new Chess(fen)
  const liste: Folgezug[] = []
  for (const uci of pv.slice(0, maximal)) {
    const zug = spieleUci(spiel, uci)
    if (!zug) break
    liste.push({ uci, san: zug.san, farbe: zug.color, zug, vorher: zug.before, nachher: zug.after })
  }
  if (bekannt.size > 60) bekannt.clear()
  bekannt.set(schluessel, liste)
  return liste
}

/**
 * Wozu ein ruhiger Zug dient, abgelesen an der Fortsetzung von Stockfish: Die Figur zieht gleich
 * weiter, oder sie unterstützt den nächsten eigenen Zug.
 */
function zweck(zug: Move, folge: string[]): Fakt | null {
  const spiel = new Chess(zug.after)
  for (let i = 0; i < Math.min(folge.length, 4); i++) {
    const z = spieleUci(spiel, folge[i])
    // Schlägt der Gegner die Figur, war sie nirgendwohin unterwegs.
    if (!z || (i % 2 === 0 && z.to === zug.to)) return null
    if (i % 2 === 0) continue
    if (z.from === zug.to) {
      if (z.to === zug.from || zug.piece === 'p' || z.captured) return null
      // Wäre das Feld auch direkt erreichbar gewesen, hatte der Zug einen anderen Grund.
      if (new Chess(zug.before).moves({ square: zug.from, verbose: true }).some((m) => m.to === z.to)) return null
      return { art: 'unterwegs', gewicht: 17, text: `bringt ${DEN[zug.piece]} auf den Weg nach ${z.to}` }
    }
    if (i > 1 || z.isKingsideCastle() || z.isQueensideCastle()) continue
    if (z.to === zug.from) return { art: 'vorbereitet', gewicht: 18, text: `macht ${DEM[z.piece]} das Feld ${z.to} frei` }
    // Hätte die Figur den Zug auch von ihrem alten Feld aus gestützt, war er keine Vorbereitung.
    const danach = new Chess(z.after)
    const jetzt = danach.attackers(z.to, zug.color).includes(zug.to)
    danach.remove(zug.to)
    danach.put({ type: zug.piece, color: zug.color }, zug.from)
    if (zug.piece !== 'k' && jetzt && !danach.attackers(z.to, zug.color).includes(zug.from)) {
      return { art: 'vorbereitet', gewicht: 18, text: `bereitet ${sanDeutsch(z.san)} vor` }
    }
  }
  return null
}

export interface Umstaende {
  /** Zieht der Gegner der lesenden Person? Dann heißen seine Ziele „deine Dame“. */
  gegnerZieht?: boolean
  /** Gewinnchance nach dem Zug. In verlorener Stellung ist Hinstellen kein Opfer. */
  gewinn?: number
}

/**
 * Fakten zu einem guten Zug, abgeglichen mit der Fortsetzung von Stockfish: Holt sich der Gegner
 * das Material zurück, war der Schlagzug kein Gewinn, sondern ein Tausch.
 */
export function gepruefteFakten(zug: Move, folge: string[], vorzug?: { to: string; captured?: string } | null, { gegnerZieht = false, gewinn = 50 }: Umstaende = {}): Fakt[] {
  const roh = zugFakten(new Chess(zug.before), zug, vorzug, gegnerZieht)
  const bleibt = !roh.some((f) => f.art === 'gewinnt') || folge.length < 2 || materialbilanz(zug.before, [zug.lan, ...folge], zug.color).wert > 0
  // Ein Bauer, den sich der Gegner nicht holen kann oder der gleich zurückkommt, ist kein Opfer.
  const kostet = zug.piece !== 'p' || Boolean(zug.promotion) || folge.length < 2 || materialbilanz(zug.before, [zug.lan, ...folge], zug.color).wert < 0
  const fakten = roh.filter((f) => f.art !== 'opfer' || roh.length === 1 || kostet).map((f) => {
    if (f.art === 'opfer' && gewinn < 35) return { ...f, gewicht: 5, text: f.text.replace(/^stellt (.+) zum Schlagen hin$/, `erlaubt ${gegnerZieht ? 'dir' : 'dem Gegner'}, $1 zu schlagen`) }
    // Ein guter Zug „stellt“ seine Figur nicht hin, er „bietet sie an“.
    if (f.art === 'opfer') return { ...f, text: f.text.replace(/^stellt (.+) zum Schlagen hin$/, 'bietet $1 als Opfer an') }
    if (f.art !== 'gewinnt' || bleibt) return f
    return { ...f, art: 'tausch' as const, gewicht: 41, text: f.text.replace(/^gewinnt /, 'schlägt ').replace(/ und gewinnt dabei Material$/, '') }
  }).sort((a, b) => b.gewicht - a.gewicht)
  // Erst wenn der Zug nichts Greifbares bewirkt, zählt, was er vorbereitet.
  const ziel = (fakten[0]?.gewicht ?? 0) < 20 ? zweck(zug, folge) : null
  return ziel ? [ziel, ...fakten.filter((f) => !['ruhig', 'mobilitaet'].includes(f.art))] : fakten
}

/** Erklärung zu einem Zug der Variante. Mit `ich` heißen die Figuren der lesenden Person „deine“. */
export function erklaereFolgezug(folge: Folgezug[], index: number, vorzug?: Move | null, ich?: Color): string {
  const f = folge[index]
  if (!f) return ''
  const davor = index > 0 ? folge[index - 1].zug : vorzug
  return alsSatz(gepruefteFakten(f.zug, folge.slice(index + 1).map((x) => x.uci), davor, { gegnerZieht: ich !== undefined && f.farbe !== ich }))
}

/** Der Plan hinter der besten Fortsetzung, in einem Satz aus den eigenen Zügen der Variante. */
export function plan(folge: Folgezug[], zeile: Pick<Analysezeile, 'matt'> | undefined, farbe: Color, vorzug?: Move | null): string {
  const eigene = folge.map((f, i) => ({ ...f, i })).filter((f) => f.farbe === farbe)
  if (eigene.length === 0) return ''
  if (zeile?.matt !== undefined && zeile.matt > 0 && folge[0].farbe === farbe) {
    return zeile.matt === 1 ? `Setz matt mit ${sanDeutsch(eigene[0].san)}.` : `Setz in ${zeile.matt} Zügen matt. Beginne mit ${sanDeutsch(eigene[0].san)}.`
  }
  // Ein Schlagzug ist nur dann ein Gewinn, wenn am Ende der Folge wirklich mehr auf dem Brett steht.
  const gewinn = materialbilanz(folge[0].vorher, folge.map((f) => f.uci), farbe)
  const schritte: string[] = []
  const entwickelt: PieceSymbol[] = []
  const mitte: string[] = []
  let tausch = false
  const nimm = (s: string) => {
    if (!schritte.includes(s) && schritte.length < 3) schritte.push(s)
  }
  for (const f of eigene) {
    const fakten = zugFakten(new Chess(f.vorher), f.zug, f.i > 0 ? folge[f.i - 1].zug : vorzug)
    const arten = new Set(fakten.map((x) => x.art))
    const san = sanDeutsch(f.san)
    // Zurückschlagen versteht sich von selbst und ist kein Plan.
    if (arten.has('zurueck')) continue
    if (arten.has('gewinnt') && gewinn.wert > 0) {
      if (!tausch) nimm(`gewinn mit ${san} ${tauschText(gewinn.arten)}`)
      tausch = true
    } else if (arten.has('gabel')) nimm(`nutze die Gabel ${san}`)
    else if (arten.has('rochade')) nimm('bring den König mit der Rochade in Sicherheit')
    else if (arten.has('entwicklung')) {
      if (!entwickelt.includes(f.zug.piece)) entwickelt.push(f.zug.piece)
      nimm('@entwickeln')
    } else if (arten.has('freibauer')) nimm('schieb den Freibauern vor')
    else if (arten.has('linie')) nimm(`aktiviere den Turm mit ${san}`)
    else if (arten.has('fesselung') && !f.zug.captured) nimm(`fessle mit ${san}`)
    else if (f.zug.piece === 'p' && fakten.some((x) => x.text === 'besetzt das Zentrum')) {
      mitte.push(san)
      nimm('@mitte')
    }
    else if ((arten.has('tausch') || arten.has('gewinnt')) && !tausch) {
      nimm(`tausche mit ${san}`)
      tausch = true
    }
  }
  const fertig = schritte.map((s) => {
    if (s === '@mitte') return `besetze die Mitte mit ${liste(mitte)}`
    if (s !== '@entwickeln') return s
    return entwickelt.length === 1 ? `entwickle ${DEN[entwickelt[0]]}` : `entwickle ${liste(entwickelt.map((e) => NAME[e]))}`
  })
  if (fertig.length === 0) {
    const zuege = eigene.slice(0, 3).map((f) => sanDeutsch(f.san))
    return zuege.length === 1 ? `Spiel ${zuege[0]}.` : `Verbessere deine Stellung mit ${liste(zuege)}.`
  }
  if (fertig.length === 1) return `${gross(fertig[0])}.`
  return `${gross(fertig[0])}, dann ${fertig.slice(1).join(' und ')}.`
}

/** Woran es in der Stellung hängt: höchstens zwei Merkmale, die sofort auffallen sollten. */
export function merkmale(spiel: Chess, farbe: Color): string[] {
  const gegner: Color = farbe === 'w' ? 'b' : 'w'
  const figuren = spiel.board().flat().filter((f) => f !== null)
  const grund = (f: Color) => (f === 'w' ? '1' : '8')
  const saetze: string[] = []
  const zuhause = (f: Color) => figuren.filter((x) => x.color === f && (x.type === 'n' || x.type === 'b') && x.square[1] === grund(f)).length
  const koenig = (f: Color) => figuren.find((x) => x.type === 'k' && x.color === f)!.square
  const schwere = figuren.filter((f) => f.type === 'q' || f.type === 'r').length
  const imZentrum = (f: Color) => ['d', 'e'].includes(koenig(f)[0]) && schwere >= 4
  const eigene = zuhause(farbe)
  if (eigene >= 2 && spiel.moveNumber() > 4) saetze.push(`${gross(['', 'eine', 'zwei', 'drei', 'vier'][eigene])} deiner Leichtfiguren stehen noch auf der Grundreihe.`)
  if (imZentrum(farbe) && spiel.moveNumber() > 6) saetze.push('Dein König steht noch in der Mitte.')
  if (imZentrum(gegner) && spiel.moveNumber() > 8) saetze.push('Der gegnerische König steht noch in der Mitte: Öffne Linien.')
  return saetze.slice(0, 2)
}
