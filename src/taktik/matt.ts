// Welche Figuren setzen matt? Gerechnet wird nur mit chess.js: Was man vom Brett nehmen kann, ohne dass
// das Matt verschwindet, war nicht beteiligt. Übrig bleiben die Figuren, die es zusammen schaffen.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'

export interface Mattfigur {
  feld: Square
  art: PieceSymbol
}

export interface Helfer extends Mattfigur {
  /** Diese Figuren dürfte der König sonst schlagen. */
  deckt: Mattfigur[]
  /** Auf diese Felder käme der König sonst. */
  nimmt: Square[]
  /** Diese Figuren des Gegners würden sonst dazwischenziehen oder schlagen. Sie dürfen nicht, weil dahinter ihr König steht. */
  fesselt: Mattfigur[]
  /** Auch diese würden eingreifen, aber die Figur steht ihnen im Weg. */
  verstellt: Mattfigur[]
}

export interface Matt {
  /** Wer matt gesetzt hat. */
  farbe: Color
  koenig: Square
  geber: Mattfigur[]
  helfer: Helfer[]
  /** Felder neben dem König, auf denen seine eigenen Figuren stehen. */
  versperrt: Square[]
  /** Alle anderen Felder neben ihm. Sie sind angegriffen. */
  bedroht: Square[]
}

/** Wird in dieser Reihenfolge geprüft. Genügt eine von mehreren Figuren, bleibt so die stärkste stehen. */
const REIHENFOLGE: PieceSymbol[] = ['k', 'p', 'n', 'b', 'r', 'q']

function nachbarn(feld: Square): Square[] {
  const [l, r] = [feld.charCodeAt(0), Number(feld[1])]
  return [-1, 0, 1].flatMap((dl) => [-1, 0, 1].map((dr) => String.fromCharCode(l + dl) + (r + dr))).filter((f) => f !== feld && /^[a-h][1-8]$/.test(f)) as Square[]
}

/** Zerlegt eine Mattstellung, oder null, wenn es kein Matt ist. */
export function mattAus(fen: string): Matt | null {
  const spiel = new Chess(fen)
  if (!spiel.isCheckmate()) return null
  const er = spiel.turn()
  const farbe: Color = er === 'w' ? 'b' : 'w'
  const figuren = spiel.board().flat().filter((f) => f !== null)
  const koenig = figuren.find((f) => f.type === 'k' && f.color === er)!.square
  const angreifer = new Set(spiel.attackers(koenig, farbe))
  const eigene = figuren.filter((f) => f.color === farbe)
  let beteiligt: Mattfigur[] = REIHENFOLGE.flatMap((art) => eigene.filter((f) => f.type === art && !angreifer.has(f.square)).map((f) => ({ feld: f.square, art })))
  // Mehrere Durchgänge: Verschwindet eine Figur, öffnet sie manchmal einer anderen die Linie, und eine dritte wird überflüssig.
  for (let vorher = Infinity; beteiligt.length < vorher;) {
    vorher = beteiligt.length
    beteiligt = beteiligt.filter(({ feld, art }) => {
      spiel.remove(feld)
      if (spiel.isCheckmate()) return false
      spiel.put({ type: art, color: farbe }, feld)
      return true
    })
  }
  const helfer = beteiligt.map((h): Helfer => {
    // Ohne diese eine Figur: Was könnte der Gegner dann?
    spiel.remove(h.feld)
    const zuege = spiel.moves({ verbose: true })
    spiel.put({ type: h.art, color: farbe }, h.feld)
    const flucht = zuege.filter((z) => z.piece === 'k')
    const gehalten = [...new Map(zuege.filter((z) => z.piece !== 'k').map((z): [Square, Mattfigur] => [z.from, { feld: z.from, art: z.piece }])).values()]
    const fesselt = gehalten.filter(({ feld }) => {
      const figur = spiel.remove(feld)!
      const trifft = spiel.attackers(koenig, farbe).includes(h.feld)
      spiel.put(figur, feld)
      return trifft
    })
    return {
      ...h,
      deckt: flucht.flatMap((z) => (z.captured ? [{ feld: z.to, art: z.captured }] : [])),
      nimmt: flucht.filter((z) => !z.captured).map((z) => z.to).sort(),
      fesselt,
      verstellt: gehalten.filter((f) => !fesselt.includes(f)),
    }
  })
  const neben = nachbarn(koenig)
  const versperrt = neben.filter((f) => spiel.get(f)?.color === er)
  return {
    farbe, koenig, helfer, versperrt,
    geber: eigene.filter((f) => angreifer.has(f.square)).map((f) => ({ feld: f.square, art: f.type })),
    bedroht: neben.filter((f) => !versperrt.includes(f)),
  }
}

/** Richtung und Entfernung von einem Feld zum anderen. Felder auf einer Linie haben dieselbe Richtung. */
function strecke(von: Square, nach: Square): { richtung: string; weite: number } {
  const [l, r] = [nach.charCodeAt(0) - von.charCodeAt(0), Number(nach[1]) - Number(von[1])]
  const weite = Math.max(Math.abs(l), Math.abs(r))
  return { richtung: `${l / weite}/${r / weite}`, weite }
}

/**
 * Von jeder beteiligten Figur zu den Feldern, auf die es bei ihr ankommt. Liegen mehrere auf einer Linie, genügt der
 * Pfeil zum letzten. Steht die Figur mit dem Schach direkt neben dem König, braucht sie keinen.
 */
export function mattPfeile(m: Matt): { von: Square; nach: Square }[] {
  const helfer = m.helfer.flatMap((h) => {
    const weiteste = new Map<string, { nach: Square; weite: number }>()
    for (const nach of [...[...h.deckt, ...h.fesselt].map((f) => f.feld), ...h.nimmt]) {
      const { richtung, weite } = strecke(h.feld, nach)
      if (weite > (weiteste.get(richtung)?.weite ?? 0)) weiteste.set(richtung, { nach, weite })
    }
    return [...weiteste.values()].map(({ nach }) => ({ von: h.feld, nach }))
  })
  return [...m.geber.filter((f) => strecke(f.feld, m.koenig).weite > 1).map((f) => ({ von: f.feld, nach: m.koenig })), ...helfer]
}
