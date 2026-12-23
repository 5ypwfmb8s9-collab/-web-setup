// Abgleich zweier Stellungen: Welche Figur ist wohin gezogen? Jede Figur behält ihre Kennung,
// solange sie auf dem Brett ist. Nur so kann sie auf dem Bildschirm gleiten statt zu springen.
import type { Color, PieceSymbol, Square } from 'chess.js'

export interface BrettFigur {
  id: number
  farbe: Color
  art: PieceSymbol
  feld: Square
}

export interface Abgleich {
  fen: string
  /** Nach Kennung sortiert. Die Reihenfolge im Dokument darf sich nie ändern, sonst reißt die Bewegung ab. */
  figuren: BrettFigur[]
  /** Gerade geschlagene Figuren. Sie bleiben sichtbar, bis der Schläger angekommen ist. */
  geschlagen: BrettFigur[]
  naechsteId: number
}

/** Liest die Figuren aus einer FEN. */
export function figurenAus(fen: string): Omit<BrettFigur, 'id'>[] {
  const liste: Omit<BrettFigur, 'id'>[] = []
  fen.split(' ')[0].split('/').forEach((zeile, z) => {
    let s = 0
    for (const c of zeile) {
      if (c >= '1' && c <= '8') s += Number(c)
      else {
        const art = c.toLowerCase() as PieceSymbol
        liste.push({ farbe: c === art ? 'b' : 'w', art, feld: ('abcdefgh'[s] + (8 - z)) as Square })
        s++
      }
    }
  })
  return liste
}

export function ersterAbgleich(fen: string): Abgleich {
  const figuren = figurenAus(fen).map((f, id) => ({ ...f, id }))
  return { fen, figuren, geschlagen: [], naechsteId: figuren.length }
}

function abstand(a: string, b: string): number {
  return Math.hypot(a.charCodeAt(0) - b.charCodeAt(0), a.charCodeAt(1) - b.charCodeAt(1))
}

export function gleicheAb(alt: Abgleich, fen: string): Abgleich {
  const ziel = figurenAus(fen)
  const frei = new Map(alt.figuren.map((f) => [f.id, f]))
  const nachFeld = new Map(alt.figuren.map((f) => [f.feld as string, f]))
  const neu: (BrettFigur | null)[] = ziel.map(() => null)

  // 1. Was stehen geblieben ist, bleibt dieselbe Figur.
  ziel.forEach((z, i) => {
    const f = nachFeld.get(z.feld)
    if (f && f.farbe === z.farbe && f.art === z.art) {
      neu[i] = f
      frei.delete(f.id)
    }
  })

  // 2. Gezogene Figuren: gleiche Farbe und Art, das nächste freie Paar zuerst.
  const paare: { i: number; id: number; weite: number }[] = []
  ziel.forEach((z, i) => {
    if (neu[i]) return
    for (const f of frei.values()) {
      if (f.farbe === z.farbe && f.art === z.art) paare.push({ i, id: f.id, weite: abstand(f.feld, z.feld) })
    }
  })
  paare.sort((a, b) => a.weite - b.weite)
  for (const { i, id } of paare) {
    const f = frei.get(id)
    if (neu[i] || !f) continue
    neu[i] = { ...f, feld: ziel[i].feld }
    frei.delete(id)
  }

  // 3. Umwandlung (und ihre Rücknahme): Bauer und neue Figur sind dasselbe Element.
  ziel.forEach((z, i) => {
    if (neu[i]) return
    const partner = [...frei.values()].find(
      (f) => f.farbe === z.farbe && (f.art === 'p') !== (z.art === 'p') && abstand(f.feld, z.feld) < 1.5 &&
        '18'.includes((z.art === 'p' ? f.feld : z.feld)[1]),
    )
    if (!partner) return
    neu[i] = { ...partner, art: z.art, feld: z.feld }
    frei.delete(partner.id)
  })

  // 4. Der Rest ist neu auf dem Brett, zum Beispiel nach dem Zurücknehmen eines Schlagzugs.
  let naechsteId = alt.naechsteId
  const figuren = ziel.map((z, i) => neu[i] ?? { ...z, id: naechsteId++ }).sort((a, b) => a.id - b.id)
  const besetzt = new Set(figuren.map((f) => f.feld))
  // Nur wo jetzt eine andere Figur steht (oder ein Bauer en passant fiel), wurde wirklich geschlagen.
  const geschlagen = [...frei.values()].filter((f) => besetzt.has(f.feld) || frei.size === 1)
  return { fen, figuren, geschlagen, naechsteId }
}
