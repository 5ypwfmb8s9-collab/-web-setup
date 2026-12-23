// Felder-Ansicht: Strukturen auf dem Brett, berechnet aus der echten Stellung.
// Heuristiken sind bewusst einfach gehalten und in den Texten benannt.
import { Chess, type Color, type Square } from 'chess.js'
import { FIGURNAMEN } from '../game/rules'

export function istHell(sq: Square): boolean {
  const spalte = sq.charCodeAt(0) - 97
  const reihe = Number(sq[1])
  return (spalte + reihe) % 2 === 0
}

function spalte(sq: string): number {
  return sq.charCodeAt(0) - 97
}

function reihe(sq: string): number {
  return Number(sq[1])
}

function sq(spalteIdx: number, reiheNr: number): Square | null {
  if (spalteIdx < 0 || spalteIdx > 7 || reiheNr < 1 || reiheNr > 8) return null
  return (String.fromCharCode(97 + spalteIdx) + reiheNr) as Square
}

/** Alle Figuren als Liste. */
function figuren(spiel: Chess) {
  const liste: { feld: Square; farbe: Color; typ: string }[] = []
  for (const zeile of spiel.board()) {
    for (const f of zeile) {
      if (f) liste.push({ feld: f.square, farbe: f.color, typ: f.type })
    }
  }
  return liste
}

/**
 * Schwache Felder: Felder in der Zone der Seite, die keine eigenen Bauern mehr decken können.
 * Ein Bauer deckt ein Feld nur von einem Nachbarfeld aus, das weiter vorn liegt.
 */
export function schwacheFelder(spiel: Chess, farbe: Color, hell: boolean): Square[] {
  const bauern = figuren(spiel).filter((f) => f.typ === 'p' && f.farbe === farbe)
  const zone = farbe === 'b' ? [4, 5, 6] : [3, 4, 5]
  const ergebnis: Square[] = []
  for (const r of zone) {
    for (let s = 0; s < 8; s++) {
      const feld = sq(s, r)
      if (!feld || istHell(feld) !== hell) continue
      // Bauern, die das Feld irgendwann decken könnten: Nachbarspalte und weiter vorn.
      const kannDecken = bauern.some(
        (b) =>
          Math.abs(spalte(b.feld) - s) === 1 &&
          (farbe === 'b' ? reihe(b.feld) > r : reihe(b.feld) < r),
      )
      if (!kannDecken) ergebnis.push(feld)
    }
  }
  return ergebnis
}

/** Springer-Außenposten: Springer, der von einem eigenen Bauern gestützt wird und nicht von Gegner-Bauern angegriffen werden kann. */
export function aussenposten(spiel: Chess): { feld: Square; farbe: Color }[] {
  const liste = figuren(spiel)
  const bauern = liste.filter((f) => f.typ === 'p')
  const ergebnis: { feld: Square; farbe: Color }[] = []
  for (const f of liste) {
    if (f.typ !== 'n') continue
    const r = reihe(f.feld)
    const s = spalte(f.feld)
    const imGegnerLager = f.farbe === 'w' ? r >= 4 && r <= 6 : r >= 3 && r <= 5
    if (!imGegnerLager) continue
    const gestuetzt = bauern.some(
      (b) =>
        b.farbe === f.farbe &&
        Math.abs(spalte(b.feld) - s) === 1 &&
        reihe(b.feld) === (f.farbe === 'w' ? r - 1 : r + 1),
    )
    const angreifbar = bauern.some(
      (b) =>
        b.farbe !== f.farbe &&
        Math.abs(spalte(b.feld) - s) === 1 &&
        (f.farbe === 'w' ? reihe(b.feld) > r : reihe(b.feld) < r),
    )
    if (gestuetzt && !angreifbar) ergebnis.push({ feld: f.feld, farbe: f.farbe })
  }
  return ergebnis
}

/** Offene Diagonalen: Felder entlang der Diagonalen eigener Läufer, die mindestens drei Felder frei sind. */
export function offeneDiagonalen(spiel: Chess): Square[] {
  const liste = figuren(spiel)
  const frei = new Set<Square>()
  const richtungen = [
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ]
  for (const l of liste.filter((f) => f.typ === 'b')) {
    for (const [ds, dr] of richtungen) {
      const strahl: Square[] = []
      let s = spalte(l.feld) + ds
      let r = reihe(l.feld) + dr
      while (true) {
        const feld = sq(s, r)
        if (!feld) break
        if (spiel.get(feld)) break
        strahl.push(feld)
        s += ds
        r += dr
      }
      if (strahl.length >= 3) strahl.forEach((f) => frei.add(f))
    }
  }
  return [...frei]
}

export interface Laeuferurteil {
  feld: Square
  farbe: Color
  urteil: 'eingeschränkt' | 'aktiv' | 'neutral'
  text: string
}

/**
 * Läufer: Stehen viele eigene Bauern auf der gleichen Farbe wie der Läufer, ist er eingeschränkt.
 * Faustregel mit fester Grenze, die im Text genannt wird.
 */
export function laeuferUrteile(spiel: Chess, ich: Color = 'w'): Laeuferurteil[] {
  const liste = figuren(spiel)
  return liste
    .filter((f) => f.typ === 'b')
    .map((l) => {
      const gleicheFarbe = liste.filter(
        (b) => b.typ === 'p' && b.farbe === l.farbe && istHell(b.feld) === istHell(l.feld),
      ).length
      const farbeName = istHell(l.feld) ? 'hellen' : 'dunklen'
      const name = l.farbe === ich ? 'Dein' : 'Der gegnerische'
      if (gleicheFarbe >= 5) {
        return {
          feld: l.feld,
          farbe: l.farbe,
          urteil: 'eingeschränkt' as const,
          text: `${name} ${FIGURNAMEN.b} auf ${l.feld} steht auf ${farbeName} Feldern, auf denen ${gleicheFarbe} eigene Bauern stehen. Er ist eingeschränkt.`,
        }
      }
      if (gleicheFarbe <= 2) {
        return {
          feld: l.feld,
          farbe: l.farbe,
          urteil: 'aktiv' as const,
          text: `${name} ${FIGURNAMEN.b} auf ${l.feld} steht auf ${farbeName} Feldern, die kaum eigene Bauern blockieren. Er ist aktiv.`,
        }
      }
      return {
        feld: l.feld,
        farbe: l.farbe,
        urteil: 'neutral' as const,
        text: `${name} ${FIGURNAMEN.b} auf ${l.feld} hat ${gleicheFarbe} eigene Bauern auf seiner Farbe.`,
      }
    })
}

export const ZENTRUM = ['d4', 'e4', 'd5', 'e5'] as Square[]

/** Zentrumskontrolle: wie viele Figuren jede Seite auf den vier Zentrumsfeldern angreifen. */
export function zentrumsKontrolle(spiel: Chess): { feld: Square; weiss: number; schwarz: number }[] {
  return ZENTRUM.map((feld) => ({
    feld,
    weiss: spiel.attackers(feld, 'w').length,
    schwarz: spiel.attackers(feld, 'b').length,
  }))
}
