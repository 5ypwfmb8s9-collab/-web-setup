// Umrechnung zwischen Feldnamen und Position auf dem Bildschirm.
import type { Color, Square } from 'chess.js'

export interface Punkt {
  /** Spalte von links und Zeile von oben, jeweils 0 bis 7. */
  s: number
  z: number
}

export function punktVon(feld: string, unten: Color = 'w'): Punkt {
  const s = feld.charCodeAt(0) - 97
  const z = 8 - Number(feld[1])
  return unten === 'w' ? { s, z } : { s: 7 - s, z: 7 - z }
}

export function feldBei(s: number, z: number, unten: Color = 'w'): Square | null {
  if (s < 0 || s > 7 || z < 0 || z > 7) return null
  const [x, y] = unten === 'w' ? [s, z] : [7 - s, 7 - z]
  return ('abcdefgh'[x] + (8 - y)) as Square
}

/** Pfeil von Feldmitte zu Feldmitte als Umriss in einem Brett von 8 × 8 Einheiten. */
export function pfeilPfad(von: Punkt, nach: Punkt, dicke = 0.17): string {
  const x1 = von.s + 0.5
  const y1 = von.z + 0.5
  const x2 = nach.s + 0.5
  const y2 = nach.z + 0.5
  const laenge = Math.hypot(x2 - x1, y2 - y1)
  const ex = (x2 - x1) / laenge
  const ey = (y2 - y1) / laenge
  const kopf = 0.42
  const start = 0.3
  const p = (l: number, q: number) => `${(x1 + ex * l - ey * q).toFixed(3)} ${(y1 + ey * l + ex * q).toFixed(3)}`
  const hals = laenge - kopf - 0.04
  const h = dicke / 2
  return `M${p(start, -h)}L${p(hals, -h)}L${p(hals, -h * 3)}L${p(laenge - 0.04, 0)}L${p(hals, h * 3)}L${p(hals, h)}L${p(start, h)}Z`
}
