// Lokale Coach-Texte: kurze Sätze aus berechneten Fakten und den Zahlen von Stockfish.
// Sie erscheinen sofort nach dem Zug und bleiben stehen, wenn kein KI-Text verfügbar ist.
import { Chess, type Color, type Move, type PieceSymbol } from 'chess.js'
import type { Analysezeile } from '../engine/uci'
import { findeUci, sanDeutsch, spieleUci } from '../game/notation'
import { SCHLECHT, type Bewertung, type Zugurteil } from './einstufung'
import { alsSatz, faktenSatz, zugFakten, type Fakt } from './fakten'
import { nachteile } from './nachteile'
import { differenz, materialText, materialbilanz, umgekehrt } from './material'
import { DEN, NAME, gross, liste } from './sprache'

export const TITEL: Record<Bewertung, string> = {
  brillant: 'Brillanter Zug',
  stark: 'Großartiger Zug',
  bester: 'Bester Zug',
  ausgezeichnet: 'Ausgezeichneter Zug',
  gut: 'Guter Zug',
  erzwungen: 'Einziger erlaubter Zug',
  ungenau: 'Ungenauer Zug',
  fehler: 'Fehler',
  patzer: 'Patzer',
}

export interface CoachText {
  titel: string
  /** Warum der Zug gut oder schlecht ist, höchstens drei kurze Sätze. */
  warum: string[]
  /** Der stärkere Zug mit Begründung, wenn es einen nennenswert besseren gab. */
  /** `san` ist die internationale Schreibweise für die Anzeige mit Figurenbild. */
  besser: { uci: string; san: string; text: string } | null
}

const prozent = (n: number) => `${Math.round(n)}`
const zuegeText = (n: number) => (n === 1 ? 'im nächsten Zug' : `in ${n} Zügen`)

function zugMit(fen: string, uci: string | undefined | null): { spiel: Chess; zug: Move } | null {
  if (!uci) return null
  const spiel = new Chess(fen)
  const zug = findeUci(spiel, uci)
  return zug ? { spiel, zug } : null
}

/** Text zum eigenen Zug. */
export function textZumZug(fenVorher: string, uci: string, urteil: Zugurteil, vorzug?: Move | null): CoachText {
  const eigener = zugMit(fenVorher, uci)
  if (!eigener) return { titel: TITEL[urteil.bewertung], warum: [], besser: null }
  const { spiel, zug } = eigener
  const san = sanDeutsch(zug.san)
  const farbe = zug.color
  const fakten = zugFakten(spiel, zug, vorzug)
  const warum: string[] = []
  const titel = TITEL[urteil.bewertung]

  if (zug.san.endsWith('#')) return { titel, warum: [`${san} setzt matt. Partie gewonnen!`], besser: null }

  const besterZug = urteil.bestzug && urteil.bestzug !== uci ? zugMit(fenVorher, urteil.bestzug) : null
  const schlecht = SCHLECHT.includes(urteil.bewertung)

  if (!schlecht) {
    // Ein Opfer nur dann so nennen, wenn der Zug auch wirklich gut ist – hier ist er es.
    warum.push(`${san} ${faktenSatz(fakten.map(alsStaerke))}.`)
    if (urteil.bewertung === 'brillant') {
      warum.push(urteil.mattNachher && urteil.mattNachher > 0
        ? `Wer das Opfer annimmt, wird ${zuegeText(urteil.mattNachher)} matt gesetzt.`
        : `Trotz des Opfers liegt deine Gewinnchance bei ${prozent(urteil.gewinnNachher)} Prozent.`)
    } else {
      // Stockfish zählt den gespielten Zug mit. Danach fehlt also ein Zug weniger.
      if (urteil.mattNachher && urteil.mattNachher > 1) warum.push(`Danach kannst du ${zuegeText(urteil.mattNachher - 1)} matt setzen.`)
      if (urteil.bewertung === 'stark') warum.push('Jeder andere Zug wäre deutlich schwächer gewesen.')
    }
  } else {
    // Was macht der Gegner daraus? Das ist der eigentliche Grund, warum der Zug schlecht ist.
    const antwort = zugMit(zug.after, urteil.folge[0])
    if (urteil.mattNachher !== null && urteil.mattNachher < 0) {
      warum.push(`Nach ${san} kann der Gegner ${zuegeText(-urteil.mattNachher)} matt setzen.`)
    } else if (urteil.mattVorher !== null && urteil.mattVorher > 0) {
      warum.push(`Du konntest ${zuegeText(urteil.mattVorher)} matt setzen. Nach ${san} geht das nicht mehr.`)
    }
    if (antwort) {
      const f = zugFakten(antwort.spiel, antwort.zug, zug)
      if (f[0] && f[0].art !== 'ruhig') warum.push(`Darauf ist ${sanDeutsch(antwort.zug.san)} stark: Der Zug ${faktenSatz(f.map(alsStaerke))}.`)
    }
    const kosten = materialkosten(fenVorher, uci, urteil, farbe)
    // Kostet der Zug Material, ist das der Grund. Sonst liegt es oft an einem Verstoß gegen eine Grundregel.
    const nachteil = nachteile(spiel, zug).find((n) => !kosten || n.art === 'uebersehen')
    if (nachteil && warum.length < 3) warum.unshift(nachteil.text)
    if (kosten && warum.length < 3) warum.push(kosten)
    if (warum.length < 3) {
      warum.push(`Deine Gewinnchance sinkt von ${prozent(urteil.gewinnVorher)} auf ${prozent(urteil.gewinnNachher)} Prozent.`)
    }
  }

  const zeigeBesser = besterZug && (schlecht || urteil.verlust > 2)
  return {
    titel,
    warum,
    besser: zeigeBesser
      ? {
          uci: urteil.bestzug as string,
          san: besterZug.zug.san,
          text: begruendungBesser(besterZug, urteil, vorzug),
        }
      : null,
  }
}

/** Ein guter Zug „stellt“ seine Figur nicht hin, er „bietet sie an“. */
function alsStaerke(f: Fakt): Fakt {
  if (f.art !== 'opfer') return f
  const text = f.text.replace(/^stellt (.+) zum Schlagen hin$/, 'bietet $1 als Opfer an')
  return { ...f, text }
}

function begruendungBesser(b: { spiel: Chess; zug: Move }, urteil: Zugurteil, vorzug?: Move | null): string {
  if (urteil.mattVorher !== null && urteil.mattVorher > 0) {
    return b.zug.san.endsWith('#') ? 'Setzt sofort matt.' : `Führt ${zuegeText(urteil.mattVorher)} zum Matt.`
  }
  const satz = alsSatz(zugFakten(b.spiel, b.zug, vorzug).map(alsStaerke))
  const bilanz = materialbilanz(b.spiel.fen(), urteil.besteFolge, b.zug.color)
  if (bilanz.wert >= 1 && !satz.includes('gewinnt')) return `${satz} Am Ende gewinnst du ${materialText(bilanz.arten)}.`
  return satz
}

function materialkosten(fen: string, uci: string, urteil: Zugurteil, farbe: Color): string | null {
  const gespielt = materialbilanz(fen, [uci, ...urteil.folge], farbe)
  const beste = materialbilanz(fen, urteil.besteFolge, farbe)
  const verlust = differenz(beste, gespielt)
  if (verlust.wert < 1) return null
  if (gespielt.wert < 0) return `Bei bestem Spiel des Gegners verlierst du ${materialText(umgekehrt(gespielt.arten))}.`
  if (beste.wert > 0 && gespielt.wert <= 0) return `Du lässt dir ${materialText(beste.arten)} entgehen.`
  return null
}

/** Kurzer Satz zum Zug des Gegners. */
export function textZumGegnerzug(fenVorher: string, uci: string, urteil: Zugurteil | null, vorzug?: Move | null): string {
  const z = zugMit(fenVorher, uci)
  if (!z) return ''
  const fakten = zugFakten(z.spiel, z.zug, vorzug)
  const satz = alsSatz(urteil && SCHLECHT.includes(urteil.bewertung) ? fakten : fakten.map(alsStaerke))
  if (!urteil) return satz
  if (urteil.bewertung === 'patzer') return `${satz} Das ist ein Patzer. Findest du den besten Zug dagegen?`
  if (urteil.bewertung === 'fehler') return `${satz} Das ist ein Fehler, den du ausnutzen kannst.`
  return satz
}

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

/** Die nächsten Halbzüge einer Variante als Zugliste. */
export function folgezuege(fen: string, pv: string[], maximal = 10): Folgezug[] {
  const spiel = new Chess(fen)
  const liste: Folgezug[] = []
  for (const uci of pv.slice(0, maximal)) {
    const zug = spieleUci(spiel, uci)
    if (!zug) break
    liste.push({ uci, san: zug.san, farbe: zug.color, zug, vorher: zug.before, nachher: zug.after })
  }
  return liste
}

/** Erklärung zu einem Zug der Variante. */
export function erklaereFolgezug(folge: Folgezug[], index: number, vorzug?: Move | null): string {
  const f = folge[index]
  if (!f) return ''
  const davor = index > 0 ? folge[index - 1].zug : vorzug
  return alsSatz(zugFakten(new Chess(f.vorher), f.zug, davor).map(alsStaerke))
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
      if (!tausch) nimm(`gewinn mit ${san} ${materialText(gewinn.arten)}`)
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
