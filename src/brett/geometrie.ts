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

/** Maße der Pfeile in Feldbreiten, wie bei chess.com. */
const PFEIL = { start: 0.36, spitze: 0.36, breite: 0.26 }

/**
 * Umriss eines Pfeils in einem Brett von 8 × 8 Einheiten, von Feldmitte zu Feldmitte. Beim
 * Springerzug läuft er über Eck: erst zwei Felder, dann eins.
 */
export function pfeilPfad(von: Punkt, nach: Punkt, dicke = 0.22): string {
  const dx = nach.s - von.s
  const dy = nach.z - von.z
  const h = dicke / 2
  const { start, spitze, breite } = PFEIL
  const springer = Math.abs(dx * dy) === 2
  const laenge = springer ? 2 : Math.hypot(dx, dy)
  // Achse in Laufrichtung (e) und quer dazu (q). Beim Springer zeigt q zum Zielfeld.
  const lang = Math.abs(dx) > Math.abs(dy)
  const e = springer ? (lang ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) }) : { x: dx / laenge, y: dy / laenge }
  const q = springer ? (lang ? { x: 0, y: Math.sign(dy) } : { x: Math.sign(dx), y: 0 }) : { x: -e.y, y: e.x }
  const p = (l: number, b: number) => `${(von.s + 0.5 + e.x * l + q.x * b).toFixed(3)} ${(von.z + 0.5 + e.y * l + q.y * b).toFixed(3)}`
  const ecken = springer
    ? [p(start, -h), p(2 + h, -h), p(2 + h, 1 - spitze), p(2 + breite, 1 - spitze), p(2, 1), p(2 - breite, 1 - spitze), p(2 - h, 1 - spitze), p(2 - h, h), p(start, h)]
    : [p(start, -h), p(laenge - spitze, -h), p(laenge - spitze, -breite), p(laenge, 0), p(laenge - spitze, breite), p(laenge - spitze, h), p(start, h)]
  return `M${ecken.join('L')}Z`
}
