// Kurze Kennung einer Stellung für das Eröffnungsbuch.
const ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

export const KENNUNG_LAENGE = 7

/** Zahl als Text fester Länge zur Basis 64. */
export function basis64(zahl: number, laenge: number): string {
  let text = ''
  for (let i = 0, rest = zahl; i < laenge; i++) {
    text = ZEICHEN[rest % 64] + text
    rest = Math.floor(rest / 64)
  }
  return text
}

export function ausBasis64(text: string): number {
  let zahl = 0
  for (const z of text) zahl = zahl * 64 + ZEICHEN.indexOf(z)
  return zahl
}

/**
 * Figuren, Zugrecht, Rochaderechte und en passant, auf 42 Bit verdichtet. Die Zugzähler bleiben
 * außen vor: Dieselbe Stellung gehört zur Theorie, egal auf welchem Weg sie entstanden ist.
 */
export function kennung(fen: string): string {
  const text = fen.split(' ').slice(0, 4).join(' ')
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const z = text.charCodeAt(i)
    a = Math.imul(a ^ z, 2654435761)
    b = Math.imul(b ^ z, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return basis64((b >>> 0) * 1024 + ((a >>> 0) & 1023), KENNUNG_LAENGE)
}
