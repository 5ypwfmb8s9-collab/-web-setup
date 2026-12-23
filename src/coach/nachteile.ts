// Was an einem Zug auszusetzen ist: bekannte Anfängerfehler, jeweils an der Stellung nachgeprüft.
// Der Coach nennt sie nur, wenn Stockfish den Zug auch wirklich schwach findet.
import { Chess, type Color, type Move, type Square } from 'chess.js'
import { sanDeutsch } from '../game/notation'
import { WERT, beute, mitZugrecht, tauschgewinn } from './material'
import { DEN, DER, gross } from './sprache'

export interface Nachteil {
  art: 'uebersehen' | 'dame-frueh' | 'rochade-verloren' | 'koenigsschutz' | 'zweimal' | 'verstellt'
  text: string
  /** Bei „uebersehen“: das Feld der angegriffenen Figur. */
  feld?: Square
  /** Bei „dame-frueh“: der Angriff, den der Text nennt, und der Text ohne ihn. */
  angriff?: { lan: string; ohne: string }
}

const ZAHL = ['', 'eine Leichtfigur steht', 'zwei Leichtfiguren stehen', 'drei Leichtfiguren stehen', 'vier Leichtfiguren stehen']
const GRUND: Record<Color, string> = { w: '1', b: '8' }
const START: Record<Color, Partial<Record<string, string[]>>> = {
  w: { n: ['b1', 'g1'], b: ['c1', 'f1'] },
  b: { n: ['b8', 'g8'], b: ['c8', 'f8'] },
}

function zuhause(spiel: Chess, farbe: Color): number {
  return spiel.board().flat().filter((f) => f && f.color === farbe && (f.type === 'n' || f.type === 'b') && f.square[1] === GRUND[farbe]).length
}

/** Ein Zug des Gegners, der die Figur auf `feld` mit einer billigeren Figur angreift, ohne selbst verloren zu gehen. */
export function angriffAuf(spiel: Chess, feld: Square, gegner: Color, nur?: string[]): Move | null {
  const brett = mitZugrecht(spiel, gegner)
  const ziel = spiel.get(feld)
  if (!brett || !ziel) return null
  for (const zug of brett.moves({ verbose: true })) {
    if (zug.captured || zug.piece === 'k' || WERT[zug.piece] >= WERT[ziel.type] || (nur && !nur.includes(zug.piece))) continue
    const danach = new Chess(zug.after)
    if (!danach.attackers(feld, gegner).includes(zug.to)) continue
    if (tauschgewinn(danach, zug.to) === 0) return zug
  }
  return null
}

export function nachteile(vorher: Chess, zug: Move): Nachteil[] {
  const liste: Nachteil[] = []
  const farbe = zug.color
  const gegner: Color = farbe === 'w' ? 'b' : 'w'
  const nachher = new Chess(zug.after)
  const eroeffnung = vorher.moveNumber() <= 9
  const dazu = (art: Nachteil['art'], text: string, mehr?: Pick<Nachteil, 'feld' | 'angriff'>) => liste.push({ art, text, ...mehr })

  // Schon vorher angegriffen und immer noch zu haben.
  if (!vorher.isCheck() && !nachher.isCheck()) {
    const danach = beute(nachher, gegner)
    const vergessen = beute(vorher, gegner).filter((b) => b.feld !== zug.from && danach.some((d) => d.feld === b.feld && d.gewinn >= b.gewinn))
    for (const v of vergessen.slice(0, 2)) dazu('uebersehen', `${gross(DER[v.figur])} auf ${v.feld} war schon vorher angegriffen und bleibt es.`, { feld: v.feld })
  }

  const daheim = zuhause(nachher, farbe)
  // Ein Schach abzuwehren oder den Damentausch anzubieten ist kein verfrühter Ausflug.
  const mussOderTauscht = vorher.isCheck() || nachher.attackers(zug.to, gegner).some((f) => nachher.get(f)?.type === 'q')
  if (eroeffnung && zug.piece === 'q' && !zug.captured && !mussOderTauscht && daheim >= 3 && zug.to[1] !== GRUND[farbe]) {
    const angriff = angriffAuf(nachher, zug.to as Square, gegner, ['n', 'b', 'p'])
    const ohne = `Die Dame kommt früh heraus, und ${ZAHL[daheim]} noch auf der Grundreihe.`
    if (angriff) dazu('dame-frueh', `${ohne} Der Gegner kann sie mit ${sanDeutsch(angriff.san)} angreifen.`, { angriff: { lan: angriff.lan, ohne } })
    else dazu('dame-frueh', ohne)
  }

  const rechte = vorher.getCastlingRights(farbe)
  const danachRechte = nachher.getCastlingRights(farbe)
  if (!zug.isKingsideCastle() && !zug.isQueensideCastle() && (rechte.k || rechte.q) && !danachRechte.k && !danachRechte.q) {
    dazu('rochade-verloren', 'Danach darfst du nicht mehr rochieren.')
  }

  const koenig = vorher.board().flat().find((f) => f?.type === 'k' && f.color === farbe)?.square
  if (zug.piece === 'p' && !zug.captured && koenig && koenig[1] === GRUND[farbe] && zug.from[1] === (farbe === 'w' ? '2' : '7')) {
    if (['g', 'h'].includes(koenig[0]) && ['f', 'g', 'h'].includes(zug.from[0])) dazu('koenigsschutz', 'Der Zug öffnet die Bauernmauer vor deinem König.')
    else if (['a', 'b', 'c'].includes(koenig[0]) && ['a', 'b', 'c'].includes(zug.from[0])) dazu('koenigsschutz', 'Der Zug öffnet die Bauernmauer vor deinem König.')
    else if (koenig[0] === 'e' && zug.from[0] === 'f') dazu('koenigsschutz', 'Der Zug öffnet die Diagonale zu deinem König.')
  }

  if (eroeffnung && (zug.piece === 'n' || zug.piece === 'b') && !zug.captured && !START[farbe][zug.piece]?.includes(zug.from) && daheim >= 2
    && !beute(vorher, gegner).some((b) => b.feld === zug.from)) {
    dazu('zweimal', `Du ziehst ${DEN[zug.piece]} noch einmal, und ${ZAHL[daheim]} noch auf der Grundreihe.`)
  }

  // Eine Figur direkt vor dem d- oder e-Bauern sperrt auch den Läufer dahinter ein.
  if (eroeffnung && zug.piece !== 'p' && ['d', 'e'].includes(zug.to[0]) && zug.to[1] === (farbe === 'w' ? '3' : '6')) {
    const bauer = `${zug.to[0]}${farbe === 'w' ? 2 : 7}` as Square
    const b = nachher.get(bauer)
    if (b?.type === 'p' && b.color === farbe) dazu('verstellt', `${gross(DER[zug.piece])} verstellt dem Bauern auf ${bauer} den Weg.`)
  }
  return liste
}
