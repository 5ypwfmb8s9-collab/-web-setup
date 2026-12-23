// Warum dieser Zug? In den Kursen steht der Grund von Hand geschrieben. Für alle anderen Züge der
// Eröffnungen wird er aus der Stellung berechnet.
import { Chess, type Move } from 'chess.js'
import { faktenZumZug } from '../coach/texte'
import { uciVon } from '../game/notation'
import { KURSE, schritte } from './kurse'
import { idAus } from './verzeichnis'

type Farbe = 'w' | 'b'

/** Texte, die den Übenden ansprechen, passen nur, wenn man gerade diese Seite übt. */
const ANREDE = /\b(du|dein\w*|dir|dich)\b/i

let texte: Map<string, Partial<Record<Farbe, string>>> | null = null

/** Alle Gründe aus den Kursen, geordnet nach der Zugfolge bis zu diesem Zug und der Seite, die der Kurs übt. */
function kursTexte() {
  if (texte) return texte
  texte = new Map()
  for (const k of KURSE) {
    k.linien.forEach((_, i) => {
      const sans: string[] = []
      for (const [san, warum] of schritte(k, i)) {
        sans.push(san)
        const id = idAus(sans)
        const bisher = texte!.get(id) ?? {}
        bisher[k.farbe] ??= warum
        texte!.set(id, bisher)
      }
    })
  }
  return texte
}

/** f7 und f2 deckt am Anfang nur der König. Darauf zielt vieles in der Eröffnung. */
function zieltAufF(zug: Move): string | null {
  if (!'bnq'.includes(zug.piece)) return null
  const feld = zug.color === 'w' ? 'f7' : 'f2'
  const spiel = new Chess(zug.after)
  if (!spiel.get(feld) || !spiel.attackers(feld, zug.color).includes(zug.to)) return null
  if (new Chess(zug.before).attackers(feld, zug.color).includes(zug.from)) return null
  const gegner = zug.color === 'w' ? 'b' : 'w'
  const decker = spiel.attackers(feld, gegner)
  return decker.length === 1 && spiel.get(decker[0])?.type === 'k' ? feld : null
}

/** Grund aus der Stellung. Zielt der Zug auf f7 oder f2, steht das statt der beherrschten Felder da. */
export function berechneterGrund(zug: Move, davor: Move | null): string {
  const satz = faktenZumZug(zug.before, uciVon(zug), davor)
  const feld = zieltAufF(zug)
  if (!feld || satz.includes(feld)) return satz
  const ziel = `zielt auf ${feld}, das nur der König deckt.`
  const kurz = satz.replace(/ und kontrolliert [a-h][1-8]( und [a-h][1-8])?\.$/, ` und ${ziel}`)
  return kurz !== satz ? kurz : satz.split(' und ').length === 1 ? satz.replace(/\.$/, ` und ${ziel}`) : satz
}

/**
 * Warum die Seite am Zug den letzten dieser Züge spielt. `farbe` ist die Seite, die man übt.
 * Ohne Angabe kommen nur Texte in Frage, die niemanden ansprechen.
 */
export function grundZu(zuege: Move[], farbe: Farbe | null): string {
  const zug = zuege[zuege.length - 1]
  const aus = kursTexte().get(idAus(zuege.map((z) => z.san))) ?? {}
  if (farbe && aus[farbe]) return aus[farbe]
  for (const f of zug.color === 'w' ? (['w', 'b'] as const) : (['b', 'w'] as const)) {
    const text = aus[f]
    if (text && !ANREDE.test(text)) return text
  }
  return berechneterGrund(zug, zuege[zuege.length - 2] ?? null)
}
