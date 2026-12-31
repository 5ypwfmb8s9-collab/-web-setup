// Lohnt sich ein Angriff? Fünf Merkmale in dieser Reihenfolge: Habe ich Zeit? Wie eng steht der König? Gibt es ein
// gemeinsames Ziel? Wie schnell kommen die Helfer? Wie leicht wehrt sich der Gegner? Gezeigt wird immer nur das wichtigste.
import { Chess, type Color, type Square } from 'chess.js'
import { DEIN, gross, liste } from '../coach/sprache'
import type { Pfeil } from '../brett/Brett'
import { spieleUci } from '../game/notation'
import { koenigslage } from '../taktik/angriff'
import { gegnerName, loesungen, type Zugwert } from './aufgabe'
import { abwehrzuege, kannMatt } from './bild'
import { gegnerdrohung } from './denkfolge'
import { mattfolge } from './uebung'
import { warumScheitert } from './wirkung'

export type Merkmal = 'zeit' | 'koenig' | 'ziel' | 'tempo' | 'abwehr'

export interface Befund {
  merkmal: Merkmal
  /** Spricht es für den Aufbau? null: weder noch. */
  dafuer: boolean | null
  text: string
  felder: Square[]
  pfeile: Pfeil[]
}

/** Ein verlockender Zug, der scheitert: ein Schach oder eine Mattdrohung, die viel Gewinnchance kostet. */
export function verlockend(fen: string, zuege: Zugwert[], abstand = 10): { zug: ReturnType<typeof spieleUci> & object; wert: Zugwert } | null {
  for (const wert of zuege) {
    if (zuege[0].gewinn - wert.gewinn < abstand) continue
    const zug = spieleUci(new Chess(fen), wert.uci)
    if (zug && (/\+/.test(zug.san) || kannMatt(zug.after, zug.color))) return { zug, wert }
  }
  return null
}

/** Alle fünf Merkmale zu einer Stellung mit ihren geprüften Zügen. `droht` ist der stärkste Zug des Gegners, falls es eilt. */
export function merkmale(fen: string, ich: Color, zuege: Zugwert[], droht: string[]): Befund[] {
  const gegner = gegnerName(ich)
  const spiel = new Chess(fen)
  const lage = koenigslage(fen, ich)
  const l = loesungen(fen, zuege)[0]
  const lockt = verlockend(fen, zuege)
  const befund = (merkmal: Merkmal, dafuer: boolean | null, text: string, felder: Square[] = [], pfeile: Pfeil[] = []): Befund => ({ merkmal, dafuer, text, felder, pfeile })

  const drohung = gegnerdrohung(fen, ich, droht)
  const zeit = drohung ? befund('zeit', l || drohung.art === 'ruhig' ? null : false, drohung.text, drohung.felder, drohung.pfeile) : befund('zeit', true, `${gegner} droht gerade nichts. Du hast Zeit.`)

  const { flucht } = lage
  const koenig = flucht.length === 0 ? befund('koenig', true, 'Der König kann schon nirgends mehr hin.', [lage.koenig])
    : flucht.length === 1 ? befund('koenig', true, `Der König hat nur noch das Feld ${flucht[0]}.`, flucht)
      : befund('koenig', flucht.length >= 3 ? false : null, `Der König hat noch ${flucht.length} Fluchtfelder.`, flucht)

  // Ein Matt mit lauter Schachs braucht keinen Aufbau. Der Gegner kommt zu nichts Eigenem.
  const schachs = zuege[0].gewinn === 100 ? mattfolge(fen) : []
  if (schachs.length > 0) {
    return [
      befund('zeit', true, `${gegner} muss jedes Schach beantworten. Du hast Zeit.`),
      koenig,
      befund('ziel', true, 'Nach jeder Antwort kannst du mattsetzen.', [lage.koenig]),
      befund('tempo', true, `${schachs.length === 1 ? 'Ein Schach genügt' : 'Zwei Schachs genügen'}, dann ist es matt.`, [schachs[0].from]),
      befund('abwehr', true, 'Dagegen hilft nichts mehr.', [schachs[0].to]),
    ]
  }

  // Das Ziel, das die Figuren vor dem Zug schon gemeinsam haben, sonst eins, das der Aufbau schafft.
  const gemeinsam = lage.am.filter((f) => f.nah && new Set(f.meine).size >= 2)[0]
  const arten = gemeinsam ? [...new Set(gemeinsam.meine.map((f) => DEIN[spiel.get(f)!.type]))].slice(0, 2) : []
  const ziel = arten.length === 2 ? befund('ziel', true, `${gross(liste(arten))} zielen beide auf ${gemeinsam.feld}.`, [gemeinsam.feld], gemeinsam.meine.slice(0, 2).map((von) => ({ von, nach: gemeinsam.feld, farbe: 'weg' })))
    : l ? befund('ziel', true, `Auf ${l.plan.mattfeld} können deine Figuren zusammenarbeiten.`, [l.plan.mattfeld])
      : befund('ziel', false, 'Deine Figuren haben noch kein gemeinsames Ziel.')

  const tempo = !l ? befund('tempo', false, 'Deine Helfer kommen zu spät.')
    : l.weg.length === 1 ? befund('tempo', true, 'Ein Zug genügt, dann droht Matt.', [l.zug.from]) : befund('tempo', true, 'Zwei Züge genügen, dann droht Matt.', [l.zug.from])

  if (l) {
    const letzter = l.weg.at(-1)!
    const zahl = abwehrzuege(letzter.after, l.plan).length
    return [zeit, koenig, ziel, tempo, befund('abwehr', zahl <= 3 ? true : null, zahl === 0 ? 'Dagegen hilft nichts mehr.' : zahl === 1 ? `${gegner} hat dann nur eine Abwehr.` : `${gegner} hat dann ${zahl} Abwehrzüge.`, [l.plan.mattfeld])]
  }
  if (!lockt) return [zeit, koenig, ziel, tempo]
  const grund = warumScheitert(lockt.zug, lockt.wert.folge, gegner)
  return [zeit, koenig, ziel, tempo, { merkmal: 'abwehr', dafuer: false, ...grund }]
}

/**
 * Das eine Merkmal, das den Ausschlag gibt. Gegen den Aufbau zählt zuerst die eigene Not, dann die Widerlegung, denn
 * beides steht konkret auf dem Brett. Dafür spricht am meisten ein enger König, dann ein gemeinsames Ziel.
 */
export function hauptgrund(alle: Befund[], lohnt: boolean): Befund {
  const reihe: Merkmal[] = lohnt ? ['koenig', 'ziel', 'tempo', 'zeit', 'abwehr'] : ['zeit', 'abwehr', 'koenig', 'ziel', 'tempo']
  for (const m of reihe) {
    const b = alle.find((x) => x.merkmal === m && x.dafuer === lohnt)
    if (b) return b
  }
  return alle[0]
}
