// Deutsche Formen der Figurennamen und kleine Helfer für Sätze.
import type { PieceSymbol } from 'chess.js'

/** „den Springer“ */
export const DEN: Record<PieceSymbol, string> = {
  p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König',
}
/** „der Springer“ */
export const DER: Record<PieceSymbol, string> = {
  p: 'der Bauer', n: 'der Springer', b: 'der Läufer', r: 'der Turm', q: 'die Dame', k: 'der König',
}
/** „dein Springer“ */
export const DEIN: Record<PieceSymbol, string> = {
  p: 'dein Bauer', n: 'dein Springer', b: 'dein Läufer', r: 'dein Turm', q: 'deine Dame', k: 'dein König',
}
/** „dem Springer“ */
export const DEM: Record<PieceSymbol, string> = {
  p: 'dem Bauern', n: 'dem Springer', b: 'dem Läufer', r: 'dem Turm', q: 'der Dame', k: 'dem König',
}
/** „des Springers“ */
export const DES: Record<PieceSymbol, string> = {
  p: 'des Bauern', n: 'des Springers', b: 'des Läufers', r: 'des Turms', q: 'der Dame', k: 'des Königs',
}
/** „zum Springer“ */
export const ZUM: Record<PieceSymbol, string> = {
  p: 'zum Bauern', n: 'zum Springer', b: 'zum Läufer', r: 'zum Turm', q: 'zur Dame', k: 'zum König',
}
/** „deinen Springer“ */
export const DEINEN: Record<PieceSymbol, string> = {
  p: 'deinen Bauern', n: 'deinen Springer', b: 'deinen Läufer', r: 'deinen Turm', q: 'deine Dame', k: 'deinen König',
}
/** „deinem Springer“ */
export const DEINEM: Record<PieceSymbol, string> = {
  p: 'deinem Bauern', n: 'deinem Springer', b: 'deinem Läufer', r: 'deinem Turm', q: 'deiner Dame', k: 'deinem König',
}
/** „einen Springer“ */
export const EINEN: Record<PieceSymbol, string> = {
  p: 'einen Bauern', n: 'einen Springer', b: 'einen Läufer', r: 'einen Turm', q: 'die Dame', k: 'den König',
}
export const NAME: Record<PieceSymbol, string> = {
  p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König',
}
const MEHRZAHL: Record<PieceSymbol, string> = {
  p: 'Bauern', n: 'Springer', b: 'Läufer', r: 'Türme', q: 'Damen', k: 'Könige',
}
const ZAHLWORT = ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht']

export function anzahl(figur: PieceSymbol, n: number): string {
  return n === 1 ? EINEN[figur] : `${ZAHLWORT[n] ?? n} ${MEHRZAHL[figur]}`
}

export function mehrzahl(figur: PieceSymbol): string {
  return MEHRZAHL[figur]
}

export function gross(satz: string): string {
  return satz ? satz[0].toUpperCase() + satz.slice(1) : satz
}

/** Verbindet Teile: „a“, „a und b“, „a, b und c“. */
export function liste(teile: string[]): string {
  if (teile.length <= 1) return teile[0] ?? ''
  return `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}`
}

export const prozent = (n: number) => `${Math.round(n)}`

/** „im nächsten Zug“ oder „in 3 Zügen“. */
export const zuegeText = (n: number) => (n === 1 ? 'im nächsten Zug' : `in ${n} Zügen`)

/** Bauernwert mit Vorzeichen und Komma, z. B. „+1,2“. */
export function formatBauern(cp: number): string {
  const b = (Math.abs(cp) / 100).toFixed(1).replace('.', ',')
  if (b === '0,0') return '0,0'
  return (cp > 0 ? '+' : '−') + b
}
