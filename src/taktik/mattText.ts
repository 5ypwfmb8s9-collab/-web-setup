// Sagt in einfachen Worten, welche Figuren matt setzen und was jede dazu tut.
import type { PieceSymbol } from 'chess.js'
import { DEIN, DEM, DEN, NAME, anzahl, gross, liste } from '../coach/sprache'
import type { Helfer, Matt, Mattfigur } from './matt'

const FOLGE: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p', 'k']

/** „Matt mit zwei Türmen“, „Matt nur mit der Dame“ oder mit dem Namen des Mattbilds „Kastenmatt mit Dame und Turm“ */
export function mattTitel(m: Matt, bild = 'Matt'): string {
  const arten = [...m.geber, ...m.helfer].map((f) => f.art)
  if (arten.length === 1) return `${bild} nur mit ${DEM[arten[0]]}`
  const teile = FOLGE.flatMap((art) => {
    const n = arten.filter((a) => a === art).length
    return n === 0 ? [] : [n === 1 ? NAME[art] : anzahl(art, n).replace(/([^n])$/, '$1n')]
  })
  return `${bild} mit ${liste(teile)}`
}

export interface Rolle extends Mattfigur {
  text: string
}

/** Eine Zeile je beteiligter Figur. Wer Schach gibt, steht oben. */
export function mattRollen(m: Matt): Rolle[] {
  const alle = [...m.geber, ...m.helfer]
  const wer = (f: Mattfigur) => gross(DEIN[f.art]) + (alle.filter((x) => x.art === f.art).length > 1 ? ` auf ${f.feld}` : '')
  const allein = alle.length > 1 ? '' : m.bedroht.length > 0 ? ' und nimmt dem König alle freien Felder' : '. Der König ist von eigenen Figuren umstellt'
  return [
    ...m.geber.map(({ feld, art }, i) => ({ feld, art, text: `${wer({ feld, art })} gibt ${i > 0 ? 'zugleich ' : ''}Schach${allein}.` })),
    ...m.helfer.map((h) => ({ feld: h.feld, art: h.art, text: `${wer(h)} ${liste(taten(h, alle))}.` })),
  ]
}

function taten({ art, deckt, fesselt, verstellt, nimmt }: Helfer, alle: Mattfigur[]): string[] {
  /** Sind mehrere gleiche Figuren beteiligt, muss klar sein, welche gemeint ist. */
  const gedeckt = (f: Mattfigur) => {
    // Sie hilft selbst nicht mit und wird sonst nirgends genannt. Schlagen könnte der König sie trotzdem.
    if (!alle.some((x) => x.feld === f.feld)) return `${DEN[f.art]} auf ${f.feld}`
    const gleiche = alle.filter((x) => x.art === f.art).length
    if (gleiche === 2 && f.art === art) return DEN[art].replace('den ', 'den anderen ').replace('die ', 'die andere ')
    return DEN[f.art] + (gleiche > 1 ? ` auf ${f.feld}` : '')
  }
  return [
    ...(deckt.length > 0 ? [`deckt ${liste(deckt.map(gedeckt))}`] : []),
    ...(fesselt.length > 0 ? [`fesselt ${liste(fesselt.map((f) => `${DEN[f.art]} auf ${f.feld}`))}`] : []),
    ...(verstellt.length > 0 ? [`verstellt ${liste(verstellt.map((f) => `${DEM[f.art]} auf ${f.feld}`))} den Weg`] : []),
    ...(nimmt.length > 0 ? [`nimmt dem ${art === 'k' ? 'gegnerischen ' : ''}König ${liste(nimmt)}`] : []),
  ]
}
