// Lernmodus: eine Frage zur aktuellen Stellung. Frage, Antwort und Begründung werden aus der
// Stellung berechnet. Sie üben die drei Blicke vor jedem Zug: Was ist in Gefahr? Was kann ich
// holen? Welche Schachs gibt es?
import type { Chess, Color, PieceSymbol, Square } from 'chess.js'
import { beute } from '../coach/material'
import { DER, NAME, gross, liste, mehrzahl } from '../coach/sprache'
import { sanDeutsch } from '../game/notation'
import { zentrumsKontrolle } from './felder'

export interface Lernfrage {
  art: 'gefahr' | 'beute' | 'schach' | 'entwicklung' | 'zentrum'
  frage: string
  optionen: string[]
  richtig: number
  erklaerung: string
  /** Drei Tipps in steigender Deutlichkeit. Der dritte verrät die Antwort. */
  tipps: [string, string, string]
}

/** Feste, aber abwechslungsreiche Auswahl: dieselbe Stellung ergibt immer dieselbe Frage. */
function streuung(text: string): number {
  let h = 7
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 1_000_003
  return h
}

/** Setzt die richtige Antwort an eine von der Stellung abhängige Position. */
function mische(richtige: string, falsche: string[], fen: string): { optionen: string[]; richtig: number } {
  const richtig = streuung(fen) % (falsche.length + 1)
  const optionen = [...falsche]
  optionen.splice(richtig, 0, richtige)
  return { optionen, richtig }
}

const figurAuf = (typ: PieceSymbol, feld: string) => `${NAME[typ]} ${feld}`
const mitDein = (typ: PieceSymbol) => (typ === 'q' ? 'deine Dame' : `dein ${NAME[typ]}`)

/** „der Springer auf f6 und der Bauer auf d5“ */
function aufzaehlung(spiel: Chess, felder: Square[]): string {
  return liste(felder.map((f) => `${DER[spiel.get(f)?.type ?? 'p']} auf ${f}`))
}

function andereFiguren(spiel: Chess, farbe: Color, ausser: Set<string>): string[] {
  return spiel.board().flat()
    .filter((f) => f !== null && f.color === farbe && f.type !== 'k' && !ausser.has(f.square))
    // Wertvolle Figuren zuerst, damit die falschen Antworten nicht nur Bauern sind.
    .sort((a, b) => 'qrbnp'.indexOf(a!.type) - 'qrbnp'.indexOf(b!.type) || streuung(a!.square + spiel.fen()) - streuung(b!.square + spiel.fen()))
    .slice(0, 2)
    .map((f) => figurAuf(f!.type, f!.square))
}

function gefahr(spiel: Chess, ich: Color, gegner: Color, fen: string): Lernfrage | null {
  const bedroht = beute(spiel, gegner)
  const b = bedroht[0]
  if (!b) return null
  const falsche = andereFiguren(spiel, ich, new Set(bedroht.map((x) => x.feld)))
  if (falsche.length < 2) return null
  const angreifer = spiel.attackers(b.feld, gegner)
  const decker = spiel.attackers(b.feld, ich)
  const schutz = decker.length === 0
    ? `Keine deiner Figuren deckt ${b.figur === 'q' ? 'sie' : 'ihn'}.`
    : `${gross(aufzaehlung(spiel, decker.slice(0, 2)))} ${decker.length === 1 ? 'deckt' : 'decken'} ${b.figur === 'q' ? 'sie' : 'ihn'} zwar, aber beim Abtausch verlierst du trotzdem Material.`
  return {
    art: 'gefahr',
    frage: 'Welche deiner Figuren ist in Gefahr?',
    ...mische(figurAuf(b.figur, b.feld), falsche, fen),
    erklaerung: `Auf ${b.feld} steht ${mitDein(b.figur)}. ${gross(aufzaehlung(spiel, angreifer.slice(0, 2)))} ${angreifer.length === 1 ? 'greift' : 'greifen'} ${b.figur === 'q' ? 'sie' : 'ihn'} an. ${schutz}`,
    tipps: [
      'Geh deine Figuren einzeln durch: Wer greift sie an, wer deckt sie?',
      `Schau, wohin ${aufzaehlung(spiel, angreifer.slice(0, 1))} ziehen kann.`,
      `Es ist ${mitDein(b.figur)} auf ${b.feld}.`,
    ],
  }
}

function gewinn(spiel: Chess, ich: Color, gegner: Color, fen: string): Lernfrage | null {
  const holbar = beute(spiel, ich)
  const b = holbar[0]
  if (!b) return null
  const falsche = andereFiguren(spiel, gegner, new Set(holbar.map((x) => x.feld)))
  if (falsche.length < 2) return null
  const decker = spiel.attackers(b.feld, gegner)
  const schlaeger = spiel.moves({ verbose: true }).filter((z) => z.to === b.feld && z.captured)
    .sort((x, y) => 'pnbrqk'.indexOf(x.piece) - 'pnbrqk'.indexOf(y.piece))[0]
  if (!schlaeger) return null
  return {
    art: 'beute',
    frage: 'Welche Figur des Gegners kannst du gewinnen?',
    ...mische(figurAuf(b.figur, b.feld), falsche, fen),
    erklaerung: `${gross(DER[b.figur])} auf ${b.feld} ist ${decker.length === 0 ? 'nicht gedeckt' : 'nicht ausreichend gedeckt'}. Mit ${sanDeutsch(schlaeger.san)} gewinnst du Material. Prüf trotzdem, ob es einen noch besseren Zug gibt.`,
    tipps: [
      'Prüf alle Schlagzüge: Was kannst du nehmen, und was nimmt der Gegner danach?',
      `Schau, wohin ${mitDein(schlaeger.piece)} auf ${schlaeger.from} schlagen kann.`,
      `Es ist ${DER[b.figur]} auf ${b.feld}.`,
    ],
  }
}

function zahlen(richtige: number, fen: string): { optionen: string[]; richtig: number } {
  const unten = Math.max(0, richtige - (streuung(fen) % 3))
  const optionen = [unten, unten + 1, unten + 2]
  return { optionen: optionen.map(String), richtig: optionen.indexOf(richtige) }
}

function schachs(spiel: Chess, fen: string): Lernfrage | null {
  const zuege = [...new Set(spiel.moves({ verbose: true }).filter((z) => /[+#]$/.test(z.san)).map((z) => sanDeutsch(z.san)))]
  if (zuege.length > 6) return null
  const n = zuege.length
  const loesung = n === 0 ? 'Kein Zug gibt Schach.' : `Schach ${n === 1 ? 'gibt' : 'geben'} ${liste(zuege)}.`
  return {
    art: 'schach',
    frage: 'Wie viele deiner Züge geben Schach?',
    ...zahlen(n, fen),
    erklaerung: `${loesung} Starke Spieler prüfen Schachgebote zuerst, weil der Gegner darauf antworten muss.`,
    tipps: [
      'Such den gegnerischen König. Welche deiner Figuren könnten ihn in einem Zug angreifen?',
      n === 0 ? 'Prüf Dame, Türme, Läufer und Springer. Vielleicht erreicht ihn keine.' : `Schau auf ${liste([...new Set(spiel.moves({ verbose: true }).filter((z) => /[+#]$/.test(z.san)).map((z) => z.piece))].map((t) => (t === 'q' ? 'deine Dame' : `deine ${mehrzahl(t)}`)))}.`,
      loesung,
    ],
  }
}

function entwicklung(spiel: Chess, ich: Color, fen: string): Lernfrage | null {
  if (spiel.moveNumber() < 3 || spiel.moveNumber() > 12) return null
  const grund = ich === 'w' ? '1' : '8'
  const daheim = spiel.board().flat().filter((f) => f && f.color === ich && (f.type === 'n' || f.type === 'b') && f.square[1] === grund)
  if (daheim.length === 0) return null
  const felder = daheim.map((f) => `${DER[f!.type]} auf ${f!.square}`)
  return {
    art: 'entwicklung',
    frage: 'Wie viele deiner Springer und Läufer stehen noch auf der Grundreihe?',
    ...zahlen(daheim.length, fen),
    erklaerung: `Es ${daheim.length === 1 ? 'ist' : 'sind'} ${liste(felder)}. Bring in der Eröffnung alle Leichtfiguren ins Spiel, bevor du angreifst.`,
    tipps: [
      'Die Grundreihe ist die Reihe, auf der deine Figuren zu Beginn stehen.',
      `Schau auf die ${grund}. Reihe und zähl nur Springer und Läufer.`,
      `Es ${daheim.length === 1 ? 'ist' : 'sind'} ${liste(felder)}.`,
    ],
  }
}

function zentrum(spiel: Chess, fen: string): Lernfrage {
  const kontrolle = zentrumsKontrolle(spiel)
  const ungleich = kontrolle.filter((k) => k.weiss !== k.schwarz)
  const auswahl = ungleich.length > 0 ? ungleich : kontrolle
  const ziel = auswahl[streuung(fen) % auswahl.length]
  const wer = ziel.weiss > ziel.schwarz ? 'Weiß' : ziel.schwarz > ziel.weiss ? 'Schwarz' : 'Gleich'
  const beteiligt = (farbe: Color) => {
    const felder = spiel.attackers(ziel.feld, farbe)
    return felder.length === 0 ? 'keine Figur' : liste(felder.map((f) => `${DER[spiel.get(f)?.type ?? 'p']} auf ${f}`))
  }
  const optionen = ['Weiß', 'Schwarz', 'Gleich']
  return {
    art: 'zentrum',
    frage: `Wer kontrolliert das Feld ${ziel.feld} stärker?`,
    optionen,
    richtig: optionen.indexOf(wer),
    erklaerung: `Für Weiß wirkt dort ${beteiligt('w')}, für Schwarz ${beteiligt('b')}. ${wer === 'Gleich' ? 'Beide Seiten sind gleich stark.' : `${wer} ist dort stärker.`}`,
    tipps: [
      `Welche Figuren könnten auf ${ziel.feld} schlagen, wenn dort etwas stünde?`,
      `Zähl erst alle weißen, dann alle schwarzen Figuren, die auf ${ziel.feld} zielen. Bauern zählen schräg.`,
      `Weiß hat dort ${ziel.weiss}, Schwarz ${ziel.schwarz}.`,
    ],
  }
}

export function erzeugeLernfrage(spiel: Chess): Lernfrage | null {
  if (spiel.isGameOver()) return null
  const ich = spiel.turn()
  const gegner: Color = ich === 'w' ? 'b' : 'w'
  const fen = spiel.fen()
  const taktisch = [gefahr(spiel, ich, gegner, fen), gewinn(spiel, ich, gegner, fen)].filter((f) => f !== null)
  if (taktisch.length > 0) return taktisch[streuung(fen) % taktisch.length]
  const ruhig = [schachs(spiel, fen), entwicklung(spiel, ich, fen), zentrum(spiel, fen)].filter((f) => f !== null)
  return ruhig[streuung(fen) % ruhig.length]
}

