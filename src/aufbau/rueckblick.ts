// Nach der Aufgabe: Was konnte meine Figur vorher nicht, und was kann sie jetzt? Wie entstand der Angriff? Und wie
// lauten die Antworten auf die fünf Fragen? Alles stammt aus den gespielten Zügen und den geprüften Antworten.
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { mattAus, sperrt } from '../taktik/matt'
import type { Pfeil } from '../brett/Brett'
import { DEIN } from '../coach/sprache'
import { spieleUci, uciVon, zugInWorten } from '../game/notation'
import { beteiligte, gegnerName, uciIn, type Aufbauaufgabe, type Loesung } from './aufgabe'
import type { Mattplan } from './bild'
import { FRAGEN, abgewehrt, denkfolge } from './denkfolge'
import { entstehung, liegtZwischen } from './entstehung'
import { verlockend } from './merkmale'
import { mattfolge } from './uebung'
import { aufgabenText, planPfeile, warumScheitert, wirkungen } from './wirkung'

/** Eine Stellung mit dem, was man darin sehen soll. */
export interface Blick {
  titel: string
  text: string
  fen: string
  letzter: Move | null
  felder: Square[]
  pfeile: Pfeil[]
}

export interface Rueckblick {
  /** Vorher und Nachher. Bei einem verlockenden, falschen Angriff: der Angriff und der bessere Zug. */
  vergleich: [Blick, Blick] | null
  /** Die entscheidenden Züge einzeln. */
  schritte: Blick[]
  /** Die fünf Fragen mit ihren Antworten. Leer, wenn es nichts aufzubauen gab. */
  fragen: Blick[]
}

/** Was meine gezogene Figur von ihrem alten Feld aus noch nicht konnte. Gerechnet im Mattbild des Plans. */
export function vorherText(fen: string, von: Square, nach: Square, art: PieceSymbol, plan: Mattplan): string {
  const spiel = new Chess(fen)
  const wer = DEIN[art]
  if (nach === plan.geber.feld) {
    const kam = spiel.moves({ verbose: true, square: von }).some((z) => z.to === plan.mattfeld)
    return kam ? `Auf ${plan.mattfeld} war es vorher noch kein Matt.` : `Von ${von} kam ${wer} noch nicht nach ${plan.mattfeld}.`
  }
  const m = mattAus(plan.zug.after)
  const h = m?.helfer.find((x) => x.feld === nach)
  if (m && h) {
    const zielt = (f: Square) => spiel.attackers(f, plan.zug.color).includes(von)
    if (h.deckt.some((d) => d.feld === plan.mattfeld)) {
      if (!zielt(plan.mattfeld)) return `Von ${von} deckte ${wer} ${plan.mattfeld} noch nicht.`
    } else {
      const neu = sperrt(h, m).find((f) => !zielt(f))
      if (neu) return `Von ${von} nahm ${wer} dem König ${neu} noch nicht.`
    }
  }
  const stoerte = [plan.geber.feld, plan.helfer?.feld].some((f) => f && liegtZwischen(von, f, plan.mattfeld))
  return stoerte ? `Auf ${von} stand ${wer} noch im Weg.` : `Auf ${plan.mattfeld} war es vorher noch kein Matt.`
}

/** Meine gezogenen Figuren, jede mit ihrem ersten und ihrem letzten Feld. */
function wege(zuege: Move[]): { von: Square; nach: Square; art: PieceSymbol }[] {
  const alle: { von: Square; nach: Square; art: PieceSymbol }[] = []
  for (const z of zuege) {
    const alt = alle.find((w) => w.nach === z.from)
    if (alt) alt.nach = z.to
    else alle.push({ von: z.from, nach: z.to, art: z.piece })
  }
  return alle
}

/** `vor`: die Züge bis zur Aufgabe. `verlauf`: meine Züge und die Antworten. `plan`: das Matt, das jetzt droht. */
export function rueckblick(a: Aufbauaufgabe, vor: Move[], verlauf: Move[], gespielt: Loesung | null, plan: Mattplan | null): Rueckblick {
  const fen = vor.at(-1)!.after
  const ich = verlauf[0].color
  const gegner = gegnerName(ich)
  const meine = verlauf.filter((z) => z.color === ich)
  const letzter = meine.at(-1)!

  if (a.art === 'sofort') {
    const folge = mattfolge(fen, meine[0])
    return {
      vergleich: null, fragen: [],
      schritte: folge.map((z, i) => ({
        titel: zugInWorten(z), fen: z.after, letzter: z, felder: [], pfeile: [],
        text: z.san.endsWith('#') ? 'Das ist matt.' : i % 2 === 0 ? 'Danach führt jede Antwort zum Matt.' : 'Eine mögliche Antwort.',
      })),
    }
  }
  if (gespielt && !plan) {
    // Die Figur steht richtig, aber noch droht nichts. Dann zählt, was sich am König getan hat.
    const w = wirkungen(letzter, gespielt.weg[2] && uciVon(gespielt.weg[2]), gespielt.plan.mattfeld)[0]
    if (!w) return { vergleich: null, schritte: [], fragen: [] }
    return {
      vergleich: [
        { titel: 'Vorher', text: w.vorher, fen, letzter: vor.at(-1)!, felder: w.felder, pfeile: [] },
        { titel: 'Nachher', text: w.text, fen: letzter.after, letzter, felder: w.felder, pfeile: w.pfeile },
      ],
      schritte: [], fragen: fragenZu(fen, gespielt, a, vor.at(-1)!, letzter),
    }
  }
  if (!gespielt || !plan) {
    const lockt = verlockend(fen, a.zuege)
    if (!lockt) return { vergleich: null, schritte: [], fragen: [] }
    const grund = warumScheitert(lockt.zug, lockt.wert.folge, gegner)
    const spiel = new Chess(lockt.zug.after)
    const antwort = lockt.wert.folge[0] ? spieleUci(spiel, lockt.wert.folge[0]) : null
    const drohung = abgewehrt(fen, ich, a.droht, uciIn(a.zuege, letzter)?.folge)
    return {
      vergleich: [
        { titel: 'Der Angriff', text: `${zugInWorten(lockt.zug)}? ${grund.text}`, fen: antwort ? antwort.after : lockt.zug.after, letzter: antwort ?? lockt.zug, felder: grund.felder, pfeile: grund.pfeile },
        { titel: 'Dein Zug', text: drohung ? `Zuerst zählte: ${drohung.text}` : 'Danach stehst du klar besser als nach dem Angriff.', fen: letzter.after, letzter, felder: [], pfeile: [] },
      ],
      schritte: [], fragen: [],
    }
  }
  const bewegt = wege(meine)
  const vorher = [...new Set(bewegt.map((w) => vorherText(fen, w.von, w.nach, w.art, plan)))].slice(0, 2)
  return {
    vergleich: [
      { titel: 'Vorher', text: vorher.join('\n'), fen, letzter: vor.at(-1)!, felder: [plan.mattfeld], pfeile: [] },
      { titel: 'Nachher', text: aufgabenText(plan).join('\n'), fen: letzter.after, letzter, felder: [plan.mattfeld], pfeile: planPfeile(plan) },
    ],
    schritte: entstehung([...vor, ...verlauf], beteiligte(plan)).map((s) => ({ titel: zugInWorten(s.zug), text: s.text, fen: s.zug.after, letzter: s.zug, felder: s.felder, pfeile: s.pfeile })),
    fragen: fragenZu(fen, gespielt, a, vor.at(-1)!, letzter),
  }
}

function fragenZu(fen: string, l: Loesung, a: Aufbauaufgabe, davor: Move, letzter: Move): Blick[] {
  return denkfolge(fen, l, a.droht, l.wert.folge[0]).map((x, i) => {
    // Die Abwehr sieht man erst nach dem Aufbau.
    const zug = i === 4 && l.weg.at(-1)!.after === letzter.after ? letzter : i === 4 ? l.weg.at(-1)! : davor
    return { titel: FRAGEN[i], text: x.text, fen: zug.after, letzter: zug, felder: x.felder, pfeile: x.pfeile }
  })
}
