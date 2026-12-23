// Gewinnchancen und Genauigkeit nach den veröffentlichten Formeln von Lichess
// (https://lichess.org/page/accuracy). Rohe Bauernwerte täuschen: Bei +9 ist ein verlorener
// Bauer egal, bei Gleichstand kann er die Partie kosten. Gewinnchancen bilden das ab.
import type { Analysezeile } from './uci'

/** Gewinnchance in Prozent (0 bis 100) aus einer Bewertung in Centipawn. */
export function gewinnAusCp(cp: number): number {
  const begrenzt = Math.max(-1000, Math.min(1000, cp))
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * begrenzt)) - 1)
}

/** Gewinnchance der Seite am Zug. Ein erzwungenes Matt zählt als sicherer Gewinn oder Verlust. */
export function gewinnVon(z: Pick<Analysezeile, 'cp' | 'matt'>): number {
  if (z.matt !== undefined) return z.matt > 0 ? 100 : 0
  return gewinnAusCp(z.cp ?? 0)
}

/** Genauigkeit eines Zuges (0 bis 100) aus den Gewinnchancen vor und nach dem Zug. */
export function genauigkeitZug(vorher: number, nachher: number): number {
  if (nachher >= vorher) return 100
  const roh = 103.1668100711649 * Math.exp(-0.04354415386753951 * (vorher - nachher)) - 3.166924740191411
  return Math.max(0, Math.min(100, roh + 1))
}

function streuung(werte: number[]): number {
  const mittel = werte.reduce((s, w) => s + w, 0) / werte.length
  return Math.sqrt(werte.reduce((s, w) => s + (w - mittel) ** 2, 0) / werte.length)
}

/**
 * Genauigkeit einer ganzen Partie je Seite. `gewinnWeiss` enthält die Gewinnchance von Weiß
 * nach jedem Halbzug, der erste Wert ist die Stellung vor dem ersten Zug.
 */
export function genauigkeitPartie(gewinnWeiss: number[], startFarbe: 'w' | 'b' = 'w'): { w: number; b: number } {
  const zuege = gewinnWeiss.length - 1
  if (zuege < 1) return { w: 100, b: 100 }
  const fenster = Math.min(gewinnWeiss.length, Math.max(2, Math.min(8, Math.floor(zuege / 10))))
  const gewicht = (i: number) => {
    const start = Math.max(0, Math.min(i + 2 - fenster, gewinnWeiss.length - fenster))
    return Math.max(0.5, Math.min(12, streuung(gewinnWeiss.slice(start, start + fenster))))
  }
  const seite = (farbe: 'w' | 'b') => {
    const liste: { wert: number; gewicht: number }[] = []
    for (let i = 0; i < zuege; i++) {
      const amZug = i % 2 === 0 ? startFarbe : startFarbe === 'w' ? 'b' : 'w'
      if (amZug !== farbe) continue
      const [vor, nach] = [gewinnWeiss[i], gewinnWeiss[i + 1]]
      const wert = farbe === 'w' ? genauigkeitZug(vor, nach) : genauigkeitZug(nach, vor)
      liste.push({ wert, gewicht: gewicht(i) })
    }
    if (liste.length === 0) return 100
    const summe = liste.reduce((s, z) => s + z.gewicht, 0)
    const gewichtet = liste.reduce((s, z) => s + z.wert * z.gewicht, 0) / summe
    const harmonisch = liste.length / liste.reduce((s, z) => s + 1 / Math.max(1, z.wert), 0)
    return Math.round(((gewichtet + harmonisch) / 2) * 10) / 10
  }
  return { w: seite('w'), b: seite('b') }
}

/** Umkehrung von gewinnAusCp. An den Rändern begrenzt, dort sagt die Gewinnchance kaum noch etwas über das Material. */
export function cpAusGewinn(gewinn: number): number {
  const g = Math.min(97.5, Math.max(2.5, gewinn))
  return Math.log(g / (100 - g)) / 0.00368208
}
