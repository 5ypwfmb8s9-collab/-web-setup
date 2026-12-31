// Zeigt die Schlussstellung wirklich dieses Mattbild? Die Kennzeichen der Datenbank sind manchmal ungenau: „Eckmatt“
// steht dort auch, wenn der König mitten auf dem Brett steht. Hier wird jede Beschreibung aus themen.ts nachgeprüft.
import type { PieceSymbol, Square } from 'chess.js'
import { sperrt, type Helfer, type Matt, type Mattfigur } from './matt.ts'
import type { Thema } from './themen'

/** Weg von einem Feld zum anderen in Linien und Reihen. */
function weg(von: Square, nach: Square): [number, number] {
  return [nach.charCodeAt(0) - von.charCodeAt(0), Number(nach[1]) - Number(von[1])]
}
const abstand = (a: Square, b: Square) => Math.max(...weg(a, b).map(Math.abs))
const neben = (a: Square, b: Square) => abstand(a, b) === 1
const gleicheReihe = (a: Square, b: Square) => a[1] === b[1]

const amRand = (feld: Square) => /[ah]|[18]/.test(feld)
const inDerEcke = (feld: Square) => /[ah][18]/.test(feld)
/** Die Reihe, auf der seine Figuren am Anfang standen, und die davor, aus Sicht des Königs. */
const grundreihe = (m: Matt) => (m.farbe === 'w' ? '8' : '1')
const vorletzte = (m: Matt) => (m.farbe === 'w' ? '7' : '2')

/** Steht auf dem Feld, das so weit vom König entfernt ist, eine seiner eigenen Figuren? */
function versperrt(m: Matt, linien: number, reihen: number): boolean {
  return m.versperrt.includes((String.fromCharCode(m.koenig.charCodeAt(0) + linien) + (Number(m.koenig[1]) + reihen)) as Square)
}

const hilft = (m: Matt, art: PieceSymbol, wie: (h: Helfer) => boolean) => m.helfer.some((h) => h.art === art && wie(h))
const nimmtFelder = (m: Matt) => (h: Helfer) => sperrt(h, m).length > 0
const deckt = (f: Mattfigur) => (h: Helfer) => h.deckt.some((d) => d.feld === f.feld)

/** Diagonale durch zwei Felder: ihre Richtung und welche von den parallelen es ist. */
function diagonale(a: Square, b: Square): { steigt: boolean; nummer: number } | null {
  const [l, r] = weg(a, b)
  if (Math.abs(l) !== Math.abs(r)) return null
  const steigt = l * r > 0
  return { steigt, nummer: a.charCodeAt(0) + (steigt ? -1 : 1) * Number(a[1]) }
}

/** Die Diagonale des Läufers mit dem Schach und alle, auf denen der zweite Läufer hilft. */
function laeufer(m: Matt, g: Mattfigur, passt: (gleicheRichtung: boolean, versatz: number) => boolean): boolean {
  const schach = diagonale(g.feld, m.koenig)
  return g.art === 'b' && schach !== null && hilft(m, 'b', (h) => sperrt(h, m).some((f) => {
    const d = diagonale(h.feld, f)
    return d !== null && passt(d.steigt === schach.steigt, Math.abs(d.nummer - schach.nummer))
  }))
}

/** `g` ist die Figur, die Schach gibt. */
const PASST: Partial<Record<Thema, (m: Matt, g: Mattfigur) => boolean>> = {
  backRankMate: (m, g) => m.koenig[1] === grundreihe(m) && 'rq'.includes(g.art) && gleicheReihe(g.feld, m.koenig) && m.versperrt.some((f) => !gleicheReihe(f, m.koenig)),
  smotheredMate: (m, g) => g.art === 'n' && m.bedroht.length === 0,
  operaMate: (m, g) => g.art === 'r' && neben(g.feld, m.koenig) && hilft(m, 'b', deckt(g)),
  pillsburysMate: (m, g) => g.art === 'r' && hilft(m, 'b', nimmtFelder(m)),
  epauletteMate: (m) => versperrt(m, -1, 0) && versperrt(m, 1, 0),
  arabianMate: (m, g) => inDerEcke(m.koenig) && g.art === 'r' && neben(g.feld, m.koenig) && hilft(m, 'n', deckt(g)),
  anastasiaMate: (m, g) => amRand(m.koenig) && 'rq'.includes(g.art) && hilft(m, 'n', nimmtFelder(m)) && m.versperrt.length > 0,
  bodenMate: (m, g) => laeufer(m, g, (gleich) => !gleich),
  doubleBishopMate: (m, g) => laeufer(m, g, (gleich, versatz) => gleich && versatz === 1),
  hookMate: (m, g) => g.art === 'r' && m.helfer.some((n) => n.art === 'n' && deckt(g)(n) && hilft(m, 'p', deckt(n))),
  cornerMate: (m, g) => inDerEcke(m.koenig) && g.art === 'n' && (hilft(m, 'r', nimmtFelder(m)) || hilft(m, 'q', nimmtFelder(m))),
  triangleMate: (m, g) => g.art === 'q' && neben(g.feld, m.koenig) && hilft(m, 'r', (t) => neben(t.feld, m.koenig) && abstand(g.feld, t.feld) === 2 && weg(g.feld, t.feld).includes(0)),
  swallowstailMate: (m, g) => gedeckteDame(m, g) && weg(g.feld, m.koenig).includes(0) && hinterDemKoenig(m, g),
  dovetailMate: (m, g) => gedeckteDame(m, g) && !weg(g.feld, m.koenig).includes(0) && hinterDemKoenig(m, g),
  morphysMate: (m, g) => g.art === 'b' && hilft(m, 'r', nimmtFelder(m)),
  blindSwineMate: (m, g) => g.art === 'r' && g.feld[1] === vorletzte(m) && hilft(m, 'r', (t) => t.feld[1] === vorletzte(m)),
  killBoxMate: (m, g) => g.art === 'r' && neben(g.feld, m.koenig) && hilft(m, 'q', (d) => deckt(g)(d) && nimmtFelder(m)(d)),
  vukovicMate: (m, g) => amRand(m.koenig) && g.art === 'r' && neben(g.feld, m.koenig) && m.helfer.some(deckt(g)) && hilft(m, 'n', nimmtFelder(m)),
  balestraMate: (m, g) => g.art === 'b' && hilft(m, 'q', nimmtFelder(m)),
}

const gedeckteDame = (m: Matt, g: Mattfigur) => g.art === 'q' && neben(g.feld, m.koenig) && m.helfer.some(deckt(g))

/** Eine Dame direkt neben dem König greift genau zwei seiner Felder nicht an. Dort stehen eigene Figuren. */
function hinterDemKoenig(m: Matt, g: Mattfigur): boolean {
  const [l, r] = weg(g.feld, m.koenig)
  if (l === 0) return versperrt(m, -1, r) && versperrt(m, 1, r)
  if (r === 0) return versperrt(m, l, -1) && versperrt(m, l, 1)
  return versperrt(m, l, 0) && versperrt(m, 0, r)
}

/** Nimmt aus den Themen einer Aufgabe die Mattbilder heraus, die auf dem Brett nicht zu sehen sind. */
export function nurEchteMattbilder(themen: Thema[], m: Matt | null): Thema[] {
  return themen.filter((t) => !t.endsWith('Mate') || (m !== null && m.geber.some((g) => PASST[t]?.(m, g))))
}
