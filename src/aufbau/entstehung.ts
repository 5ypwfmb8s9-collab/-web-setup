// Wie ist der Angriff entstanden? Von den Figuren im Mattbild geht es rückwärts durch die Züge: Welcher hat eine von
// ihnen dorthin gebracht, und welcher hat ihr den Weg geöffnet?
import type { Move, Square } from 'chess.js'
import { linieVon, reiheVon } from '../coach/profil'
import { uciVon } from '../game/notation'
import { wirkungen, type Wirkung } from './wirkung'

/** Liegt `f` auf der geraden Strecke zwischen `a` und `b`? */
export function liegtZwischen(f: Square, a: Square, b: Square): boolean {
  if (f === a || f === b) return false
  const [x, y] = [linieVon, reiheVon].map((wo) => ({ f: wo(f), a: wo(a), b: wo(b) }))
  const gerade = x.a === x.b || y.a === y.b || Math.abs(x.a - x.b) === Math.abs(y.a - y.b)
  return gerade && (x.f - x.a) * (y.b - y.a) === (y.f - y.a) * (x.b - x.a)
    && Math.min(x.a, x.b) <= x.f && x.f <= Math.max(x.a, x.b) && Math.min(y.a, y.b) <= y.f && y.f <= Math.max(y.a, y.b)
}

/** Diese Figuren setzen am Ende zusammen matt. Die Felder gelten nach dem Zug `bis`. */
export interface Beteiligte {
  mattfeld: Square
  figuren: Square[]
}

/**
 * Die Stellen der Züge, die geholfen haben, der letzte zuerst. Gesucht wird ab `bis`, nur bei den Zügen derselben Seite.
 * Es hilft, wer selbst ins Mattbild kommt, wer einer Figur darin den Weg frei macht oder wer das Mattfeld räumt.
 */
export function beitraege(zuege: Move[], bis: number, { mattfeld, figuren }: Beteiligte): number[] {
  const orte = new Set(figuren)
  const funde: number[] = []
  for (let j = bis; j >= 0; j -= 2) {
    const z = zuege[j]
    if (orte.has(z.to)) {
      orte.delete(z.to)
      orte.add(z.from)
      funde.push(j)
    } else if (z.from === mattfeld || [...orte].some((o) => liegtZwischen(z.from, o, mattfeld))) funde.push(j)
  }
  return funde
}

export interface Bauschritt {
  zug: Move
  /** Seine Aufgabe in einem kurzen Satz. */
  text: string
  felder: Square[]
  pfeile: Wirkung['pfeile']
}

/** Die entscheidenden Züge der Reihe nach, jeder mit seiner Aufgabe. `zuege` enthält auch die Antworten des Gegners. */
export function entstehung(zuege: Move[], beteiligte: Beteiligte): Bauschritt[] {
  const letzter = zuege.length - 1
  const stellen = beitraege(zuege, letzter, beteiligte).reverse()
  return stellen.map((i, n) => {
    const zug = zuege[i]
    const naechster = zuege[stellen[n + 1]]
    const w = wirkungen(zug, naechster && uciVon(naechster), beteiligte.mattfeld)[0]
    if (w) return { zug, text: w.text, felder: w.felder, pfeile: w.pfeile }
    // Am König hat sich noch nichts getan. Dann zählt, wohin die Figur von hier aus kommt oder wem sie Platz macht.
    const weiter = zuege.slice(i + 1).find((z) => z.color === zug.color && z.from === zug.to)
    const text = weiter ? `Von hier geht es später nach ${weiter.to}.`
      : beteiligte.figuren.includes(zug.to) ? 'Hier steht die Figur richtig für das Matt.' : 'Das macht einer anderen Figur den Weg frei.'
    return { zug, text, felder: [zug.to], pfeile: weiter ? [{ von: weiter.from, nach: weiter.to, farbe: 'weg' }] : [] }
  })
}
