// Lernmodus: Eine Frage zur aktuellen Stellung, die sich aus echten Stellungsdaten beantwortet.
import { Chess, type Square } from 'chess.js'
import { FIGURNAMEN } from '../game/rules'
import { ZENTRUM, zentrumsKontrolle } from './felder'

export interface Lernfrage {
  art: 'ungedeckt' | 'zentrum'
  frage: string
  optionen: string[]
  richtig: number
  erklaerung: string
  /** Drei Tipps in steigender Deutlichkeit. Der dritte verrät die Antwort. */
  tipps: [string, string, string]
}

/** Stabile Auswahl der Position der richtigen Antwort, damit sie nicht immer gleich ist. */
function position(fen: string, anzahl: number): number {
  let summe = 0
  for (let i = 0; i < fen.length; i++) summe = (summe + fen.charCodeAt(i)) % 9973
  return summe % anzahl
}

export function erzeugeLernfrage(spiel: Chess): Lernfrage | null {
  const am_zug = spiel.turn()
  const gegner = am_zug === 'w' ? 'b' : 'w'
  const fen = spiel.fen()

  // Art 1: eigene Figur, die angegriffen und nicht gedeckt ist.
  for (const zeile of spiel.board()) {
    for (const f of zeile) {
      if (!f || f.color !== am_zug || f.type === 'k') continue
      const angreifer = spiel.attackers(f.square, gegner)
      const decker = spiel.attackers(f.square, am_zug)
      if (angreifer.length === 0 || decker.length > 0) continue

      const andere: Square[] = []
      for (const z2 of spiel.board()) {
        for (const g of z2) {
          if (g && g.color === am_zug && g.type !== 'k' && g.square !== f.square && andere.length < 2) {
            andere.push(g.square)
          }
        }
      }
      const ablage = [...andere]
      while (ablage.length < 2) ablage.push(`${'abcdefgh'[ablage.length]}${am_zug === 'w' ? 4 : 5}` as Square)
      const optionen = [f.square, ablage[0], ablage[1]]
      const richtig = position(fen, 3)
      const reihenfolge = [optionen[0], optionen[1], optionen[2]]
      // Richtige Antwort an die gewählte Position tauschen.
      ;[reihenfolge[0], reihenfolge[richtig]] = [reihenfolge[richtig], reihenfolge[0]]

      const name = FIGURNAMEN[f.type]
      const angreiferText = angreifer.join(', ')
      return {
        art: 'ungedeckt',
        frage: 'Welche deiner Figuren ist angegriffen und nicht gedeckt?',
        optionen: reihenfolge,
        richtig,
        erklaerung: `Auf ${f.square} steht dein ${name}. Er wird von ${angreiferText} angegriffen, und keine deiner Figuren deckt ihn.`,
        tipps: [
          'Geh deine Figuren einzeln durch: Wer greift sie an, wer deckt sie?',
          `Die Figur steht in der ${f.square[1]}. Reihe, und der Gegner hat eine Figur, die sie angreift.`,
          `Die Figur ist ${f.square}. Sie wird angegriffen, hat aber keine Deckung.`,
        ],
      }
    }
  }

  // Art 2: Wer kontrolliert ein Zentrumsfeld stärker?
  const kontrolle = zentrumsKontrolle(spiel)
  const ziel = kontrolle.find((k) => k.weiss !== k.schwarz) ?? kontrolle[0]
  const wer = ziel.weiss > ziel.schwarz ? 'Weiß' : ziel.schwarz > ziel.weiss ? 'Schwarz' : 'Gleich'
  const optionen = ['Weiß', 'Schwarz', 'Gleich']
  const angreifer = (farbe: 'w' | 'b') =>
    spiel.attackers(ziel.feld, farbe).join(', ') || 'keine Figur'
  const verschoben = [...optionen]
  const pos = position(fen, 3)
  ;[verschoben[0], verschoben[pos]] = [verschoben[pos], verschoben[0]]
  return {
    art: 'zentrum',
    frage: `Wer kontrolliert das Feld ${ziel.feld} stärker?`,
    optionen: verschoben,
    richtig: verschoben.indexOf(wer),
    erklaerung: `Auf ${ziel.feld} greifen ${ziel.weiss} weiße Figuren an (${angreifer('w')}) und ${ziel.schwarz} schwarze (${angreifer('b')}). ${wer === 'Gleich' ? 'Beide Seiten kontrollieren das Feld gleich stark.' : `${wer} kontrolliert das Feld.`}`,
    tipps: [
      `Die vier Zentrumsfelder sind ${ZENTRUM.join(', ')}. Zähle für ein Feld, welche Figuren es angreifen.`,
      `Schau auf ${ziel.feld}: Weiß und Schwarz haben dort unterschiedlich viele Angreifer.`,
      `Auf ${ziel.feld} greifen ${ziel.weiss} weiße und ${ziel.schwarz} schwarze Figuren. Die Antwort ist ${wer}.`,
    ],
  }
}
