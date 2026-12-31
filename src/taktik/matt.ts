// Welche Figuren setzen matt? Gerechnet wird nur mit chess.js: Zuerst alles, was dem König noch helfen würde, wenn es
// erlaubt wäre, und welche Figuren es verbieten. Wer dafür nicht gebraucht wird, war nicht beteiligt.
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

/** Ein Zug, der gegen das Schach helfen würde, wenn er erlaubt wäre. */
interface Ausweg {
  nach: Square
  /** Diese Figur würde der König schlagen. */
  schlaegt?: PieceSymbol
  /** Hier zieht nicht der König. Die Figur dürfte helfen, wenn dahinter nicht ihr König stünde. */
  gefesselt?: Mattfigur
  /** Nach dem Zug stünde der König vor diesen Figuren im Schach. */
  waechter: Square[]
}

/** Alle Auswege auf dem vollen Brett. Eine Figur, der eine andere im Weg steht, bewacht nichts. */
function auswege(spiel: Chess, koenig: Square, farbe: Color, geber: Square[]): Ausweg[] {
  const er = spiel.turn()
  // Ohne König auf dem Brett sieht man, welche Felder hinter ihm angegriffen sind. Und chess.js nennt auch die Züge gefesselter Figuren.
  spiel.remove(koenig)
  const flucht = nachbarn(koenig).filter((nach) => spiel.get(nach)?.color !== er).map((nach): Ausweg => {
    const figur = spiel.remove(nach)
    const waechter = spiel.attackers(nach, farbe)
    if (figur) spiel.put(figur, nach)
    return { nach, schlaegt: figur?.type, waechter }
  })
  // Gegen ein Doppelschach hilft nur der König.
  const seine = geber.length > 1 ? [] : spiel.board().flat().filter((f) => f?.color === er)
  const gefesselt = seine.flatMap((f): Ausweg[] => {
    const { square, type } = f!
    spiel.remove(square)
    const waechter = spiel.attackers(koenig, farbe).filter((w) => w !== geber[0])
    spiel.put({ type, color: er }, square)
    if (waechter.length === 0) return []
    const hilft = spiel.moves({ square, verbose: true }).find((z) => {
      spiel.move(z)
      const nochSchach = spiel.attackers(koenig, farbe).includes(geber[0])
      spiel.undo()
      return !nochSchach
    })
    return hilft ? [{ nach: hilft.to, gefesselt: { feld: square, art: type }, waechter }] : []
  })
  spiel.put({ type: 'k', color: er }, koenig)
  return [...flucht, ...gefesselt]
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
  const alle = auswege(spiel, koenig, farbe, [...angreifer])
  let beteiligt: Mattfigur[] = REIHENFOLGE.flatMap((art) => eigene.filter((f) => f.type === art && !angreifer.has(f.square)).map((f) => ({ feld: f.square, art })))
  /** Die Auswege, die nur mit dieser Figur versperrt sind. */
  const nurDank = (feld: Square) => alle.filter(({ waechter }) => !waechter.some((w) => angreifer.has(w) || (w !== feld && beteiligt.some((f) => f.feld === w))))
  // Wer keinen Ausweg allein bewacht, wird vom Brett genommen. Bleibt es dann nicht matt, stand die Figur jemandem im Weg.
  // Mehrere Durchgänge: Verschwindet eine Figur, wird manchmal auch eine andere überflüssig.
  for (let vorher = Infinity; beteiligt.length < vorher;) {
    vorher = beteiligt.length
    for (const f of beteiligt) {
      if (nurDank(f.feld).length > 0) continue
      spiel.remove(f.feld)
      if (spiel.isCheckmate()) beteiligt = beteiligt.filter((x) => x !== f)
      else spiel.put({ type: f.art, color: farbe }, f.feld)
    }
  }
  const helfer = beteiligt.map((h): Helfer => {
    const seine = nurDank(h.feld)
    const fesselt = seine.flatMap((a) => (a.gefesselt ? [a.gefesselt] : []))
    spiel.remove(h.feld)
    const frei = spiel.moves({ verbose: true }).filter((z) => z.piece !== 'k' && !fesselt.some((f) => f.feld === z.from))
    spiel.put({ type: h.art, color: farbe }, h.feld)
    return {
      ...h,
      deckt: seine.flatMap((a) => (a.schlaegt ? [{ feld: a.nach, art: a.schlaegt }] : [])),
      nimmt: seine.filter((a) => !a.schlaegt && !a.gefesselt).map((a) => a.nach).sort(),
      fesselt,
      verstellt: [...new Map(frei.map((z): [Square, Mattfigur] => [z.from, { feld: z.from, art: z.piece }])).values()],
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

/** Alle Felder, die eine Figur dem König nimmt. Steht dort eine deiner Figuren, könnte er sie sonst schlagen. Wer Schach gibt, zählt nicht. */
export const sperrt = (h: Helfer, m: Matt): Square[] => [...h.nimmt, ...h.deckt.map((f) => f.feld).filter((f) => !m.geber.some((g) => g.feld === f))]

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
