// Das Profil einer Stellung: was eine Seite auf lange Sicht hat und was ihr fehlt.
// Gezählt wird nur, was auf dem Brett nachprüfbar ist. Daraus entstehen die Gründe für ruhige
// Züge und die Pläne des Strategie-Coachs.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { WERT, mitZugrecht } from './material'

export interface Figur {
  feld: Square
  art: PieceSymbol
  farbe: Color
}

export interface Seite {
  farbe: Color
  koenig: Square
  /** Der König steht auf einem Flügel und nicht mehr in der Mitte. */
  koenigSicher: boolean
  /** Darf noch rochieren (kurz oder lang). */
  darfRochieren: boolean
  /** Eigene Bauern direkt vor dem König, höchstens drei. */
  schild: number
  /** Linien am König ohne eigenen Bauern. */
  offenAmKoenig: string[]
  /** Gegnerische Figuren (ohne Bauern und König), die Felder rund um den König angreifen. */
  angreifer: Square[]
  /** Leichtfiguren auf ihrem Startfeld. */
  daheim: Figur[]
  /** Brauchbare Felder je Figur, ohne Bauern und König. */
  reichweite: Map<Square, number>
  aktivitaet: number
  bauern: Square[]
  /** Linien mit zwei oder mehr eigenen Bauern. */
  doppelt: string[]
  isoliert: Square[]
  rueckstaendig: Square[]
  frei: Square[]
  /** Eigene Bauern auf d4, e4, d5, e5 zählen doppelt, dazu jeder Angriff auf diese Felder. */
  zentrum: number
  laeuferpaar: boolean
  /** Türme auf Linien ohne eigenen Bauern. */
  aktiveTuerme: Square[]
}

export interface Profil {
  w: Seite
  b: Seite
  figuren: Figur[]
  offeneLinien: string[]
  phase: 'eroeffnung' | 'mittelspiel' | 'endspiel'
}

export const ZENTRUM: Square[] = ['d4', 'e4', 'd5', 'e5']
const LINIEN = 'abcdefgh'
const START: Record<Color, Record<string, PieceSymbol>> = {
  w: { b1: 'n', g1: 'n', c1: 'b', f1: 'b' },
  b: { b8: 'n', g8: 'n', c8: 'b', f8: 'b' },
}

export const andere = (f: Color): Color => (f === 'w' ? 'b' : 'w')
export const linieVon = (feld: string) => feld.charCodeAt(0) - 97
export const reiheVon = (feld: string) => Number(feld[1])
/** Reihe aus Sicht der Farbe: 1 ist die eigene Grundreihe, 8 die des Gegners. */
export const eigeneReihe = (feld: string, farbe: Color) => (farbe === 'w' ? reiheVon(feld) : 9 - reiheVon(feld))
export const feldAus = (l: number, r: number): Square | null =>
  l < 0 || l > 7 || r < 1 || r > 8 ? null : ((LINIEN[l] + r) as Square)

export function figurenAuf(spiel: Chess): Figur[] {
  return spiel.board().flat().flatMap((f) => (f ? [{ feld: f.square, art: f.type, farbe: f.color }] : []))
}

export function bauernVon(spiel: Chess, farbe: Color): Square[] {
  return spiel.board().flat().flatMap((f) => (f?.type === 'p' && f.color === farbe ? [f.square] : []))
}

/** Sind die Türme auf der Grundreihe verbunden, also ohne Figur dazwischen? */
export function verbundeneTuerme(spiel: Chess, farbe: Color): boolean {
  const r = farbe === 'w' ? 1 : 8
  const reihe = [0, 1, 2, 3, 4, 5, 6, 7].map((l) => spiel.get(feldAus(l, r) as Square))
  const tuerme = reihe.flatMap((f, i) => (f?.type === 'r' && f.color === farbe ? [i] : []))
  return tuerme.length === 2 && reihe.slice(tuerme[0] + 1, tuerme[1]).every((f) => !f)
}

/** Felder rund um den König, mit einer Reihe Vorsprung in Richtung Gegner. */
export function koenigszone(koenig: Square, farbe: Color): Square[] {
  const l = linieVon(koenig)
  const r = reiheVon(koenig)
  const vor = farbe === 'w' ? 1 : -1
  const felder: Square[] = []
  for (const dl of [-1, 0, 1]) for (const dr of [-1, 0, 1, 2]) {
    const f = feldAus(l + dl, r + dr * vor)
    if (f && !felder.includes(f)) felder.push(f)
  }
  return felder
}

/** Kann ein gegnerischer Bauer dieses Feld jemals angreifen? */
export function vonBauernAngreifbar(feld: string, farbe: Color, gegnerBauern: string[]): boolean {
  return gegnerBauern.some((b) => Math.abs(linieVon(b) - linieVon(feld)) === 1 && eigeneReihe(b, farbe) > eigeneReihe(feld, farbe))
}

/** Doppelbauern, vereinzelte, rückständige und freie Bauern einer Seite. */
export function bauernstruktur(farbe: Color, eigene: Square[], gegner: Square[]) {
  const linien = eigene.map((b) => b[0])
  const doppelt = [...new Set(linien.filter((l, i) => linien.indexOf(l) !== i))]
  const nachbarn = (b: Square) => eigene.filter((x) => Math.abs(linieVon(x) - linieVon(b)) === 1)
  const isoliert = eigene.filter((b) => nachbarn(b).length === 0)
  const frei = eigene.filter((b) => !gegner.some((g) => Math.abs(linieVon(g) - linieVon(b)) <= 1 && eigeneReihe(g, farbe) > eigeneReihe(b, farbe)))
  const rueckstaendig = eigene.filter((b) => {
    if (isoliert.includes(b) || frei.includes(b)) return false
    // Alle Nachbarn sind schon weiter vorn und können ihn nicht mehr decken …
    if (nachbarn(b).some((n) => eigeneReihe(n, farbe) <= eigeneReihe(b, farbe))) return false
    // … der Gegner hat auf der Linie keinen Bauern und beherrscht das Feld davor mit einem Bauern.
    if (gegner.some((g) => g[0] === b[0])) return false
    return gegner.some((g) => Math.abs(linieVon(g) - linieVon(b)) === 1 && eigeneReihe(g, farbe) === eigeneReihe(b, farbe) + 2)
  })
  return { doppelt, isoliert, frei, rueckstaendig }
}

function seite(spiel: Chess, figuren: Figur[], farbe: Color): Seite {
  const gegner = andere(farbe)
  const eigene = figuren.filter((f) => f.farbe === farbe)
  const bauern = eigene.filter((f) => f.art === 'p').map((f) => f.feld)
  const gegnerBauern = figuren.filter((f) => f.farbe === gegner && f.art === 'p').map((f) => f.feld)
  const koenig = eigene.find((f) => f.art === 'k')!.feld
  const rechte = spiel.getCastlingRights(farbe)
  const darfRochieren = rechte.k || rechte.q
  const amRand = 'abcgh'.includes(koenig[0])
  const am = [-1, 0, 1].map((d) => linieVon(koenig) + d).filter((l) => l >= 0 && l <= 7).map((l) => LINIEN[l])
  const schild = am.filter((l) => bauern.some((b) => b[0] === l && [1, 2].includes(eigeneReihe(b, farbe) - eigeneReihe(koenig, farbe)))).length

  const angreifer = new Set<Square>()
  for (const f of koenigszone(koenig, farbe)) {
    for (const a of spiel.attackers(f, gegner)) if (!['p', 'k'].includes(spiel.get(a)?.type ?? 'p')) angreifer.add(a)
  }

  // Ein Feld, auf dem ein gegnerischer Bauer schlagen könnte, ist für eine Figur nicht brauchbar.
  const reichweite = new Map<Square, number>()
  for (const f of eigene) if (!['p', 'k'].includes(f.art)) reichweite.set(f.feld, 0)
  const vor = farbe === 'w' ? 1 : -1
  const verboten = new Set(gegnerBauern.flatMap((b) => [-1, 1].map((d) => feldAus(linieVon(b) + d, reiheVon(b) - vor))))
  for (const z of mitZugrecht(spiel, farbe)?.moves({ verbose: true }) ?? []) {
    if (!reichweite.has(z.from) || (verboten.has(z.to) && WERT[z.captured ?? 'p'] < WERT[z.piece])) continue
    reichweite.set(z.from, reichweite.get(z.from)! + 1)
  }

  return {
    farbe,
    koenig,
    koenigSicher: amRand && eigeneReihe(koenig, farbe) <= 2,
    darfRochieren,
    schild,
    offenAmKoenig: am.filter((l) => !bauern.some((b) => b[0] === l)),
    angreifer: [...angreifer],
    daheim: eigene.filter((f) => START[farbe][f.feld] === f.art),
    reichweite,
    aktivitaet: [...reichweite.values()].reduce((s, n) => s + n, 0),
    bauern,
    ...bauernstruktur(farbe, bauern, gegnerBauern),
    zentrum: ZENTRUM.reduce((s, z) => s + spiel.attackers(z, farbe).length + (bauern.includes(z) ? 2 : 0), 0),
    laeuferpaar: eigene.filter((f) => f.art === 'b').length >= 2,
    aktiveTuerme: eigene.filter((f) => f.art === 'r' && !bauern.some((b) => b[0] === f.feld[0])).map((f) => f.feld),
  }
}

const speicher = new Map<string, Profil>()

export function profil(fen: string): Profil {
  const bekannt = speicher.get(fen)
  if (bekannt) return bekannt
  const spiel = new Chess(fen)
  const figuren = figurenAuf(spiel)
  const w = seite(spiel, figuren, 'w')
  const b = seite(spiel, figuren, 'b')
  const wert = figuren.reduce((s, f) => s + (f.art === 'p' || f.art === 'k' ? 0 : WERT[f.art]), 0)
  const ergebnis: Profil = {
    w, b, figuren,
    offeneLinien: [...LINIEN].filter((l) => ![...w.bauern, ...b.bauern].some((x) => x[0] === l)),
    phase: wert <= 26 ? 'endspiel' : spiel.moveNumber() <= 12 && w.daheim.length + b.daheim.length >= 2 ? 'eroeffnung' : 'mittelspiel',
  }
  if (speicher.size > 300) speicher.clear()
  speicher.set(fen, ergebnis)
  return ergebnis
}

/** Bauern, die kein eigener Bauer mehr decken kann. */
export function schwacheBauern(s: Seite): Square[] {
  return [...s.isoliert.filter((b) => !s.frei.includes(b)), ...s.rueckstaendig]
}
