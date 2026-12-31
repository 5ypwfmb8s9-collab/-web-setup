// „Matt vorbereiten“: Welcher Zug der Lösung erzeugt die Mattdrohung, und wozu war jeder andere Zug gut?
import { Chess, type Color, type Move } from 'chess.js'
import { DEN, DER, gross } from '../coach/sprache'
import { drohung, drohungText, istRuhig } from './angriff'

export interface Angriffszug {
  /** Seine Stelle in der Lösung. */
  i: number
  zug: Move
  /** Seine Aufgabe in einem kurzen Satz. */
  text: string
  /** Genau hier entsteht eine Mattdrohung. */
  vorbereitung: boolean
}

const gegner = (c: Color): Color => (c === 'w' ? 'b' : 'w')

/** Was ein Schach erreicht: Wohin musste der König, oder wer kam dazwischen? */
function schachText(zug: Move, antwort: Move, geschlagen: string): string {
  const muss = new Chess(zug.after).moves().length === 1
  if (antwort.captured) return `${geschlagen || 'Gibt Schach'}. ${gross(DER[antwort.piece])} ${muss ? 'muss zurückschlagen' : 'schlägt zurück'}.`
  if (antwort.piece !== 'k') return `${geschlagen || 'Gibt Schach'}. ${gross(DER[antwort.piece])} ${muss ? 'muss' : 'geht'} auf ${antwort.to} dazwischen.`
  const treibt = `${muss ? 'zwingt' : 'treibt'} den König nach ${antwort.to}.`
  return geschlagen ? `${geschlagen} und ${treibt}` : gross(treibt)
}

function aufgabe(zug: Move, davor: Move | undefined, antwort: Move | undefined, ende: Move): Omit<Angriffszug, 'i' | 'zug'> {
  if (zug.san.endsWith('#')) return { text: 'Matt.', vorbereitung: false }
  const vorher = new Chess(zug.before)
  const droht = drohung(zug.after, ende)
  const alt = davor ? drohung(davor.after, ende) : null
  if (istRuhig(zug) && droht && !vorher.isCheck()) {
    // Drohte schon der eigene Zug davor ein Matt, hat der Gegner es abgewehrt. Jetzt kommt das nächste.
    const noch = !alt ? '' : alt.zug.to === droht.zug.to ? 'wieder ' : 'jetzt '
    return { text: `Droht ${noch}${drohungText(droht)}.`, vorbereitung: true }
  }
  if (zug.captured && vorher.attackers(ende.to, gegner(zug.color)).includes(zug.to)) {
    return { text: `Schlägt ${DEN[zug.captured]}, ${zug.captured === 'q' ? 'die' : 'der'} ${ende.to} gedeckt hat.`, vorbereitung: false }
  }
  const geschlagen = zug.captured ? `Schlägt ${DEN[zug.captured]}` : ''
  if (geschlagen && droht && !alt) return { text: `${geschlagen} und droht ${drohungText(droht)}.`, vorbereitung: true }
  if (zug.san.endsWith('+') && antwort) return { text: schachText(zug, antwort, geschlagen), vorbereitung: false }
  const weiter = droht ? ' Das Matt droht weiter.' : ''
  if (geschlagen) return { text: `${geschlagen}.${weiter}`, vorbereitung: false }
  if (vorher.isCheck()) return { text: `Wehrt das Schach ab.${weiter}`, vorbereitung: false }
  if (vorher.isAttacked(zug.from, gegner(zug.color))) return { text: `Bringt ${DEN[zug.piece]} in Sicherheit.`, vorbereitung: false }
  return { text: `Geht nach ${zug.to}.`, vorbereitung: false }
}

/** Alle eigenen Züge der Lösung mit ihrer Aufgabe. `loesung` beginnt mit dem ersten eigenen Zug. */
export function angriffszuege(loesung: Move[]): Angriffszug[] {
  const ende = loesung.at(-1)
  if (!ende) return []
  return loesung.flatMap((zug, i) => (zug.color === loesung[0].color ? [{ i, zug, ...aufgabe(zug, loesung[i - 2], loesung[i + 1], ende) }] : []))
}
