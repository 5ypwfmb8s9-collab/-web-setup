// Lernmodus: eine Frage zur aktuellen Stellung. Frage, Antwort und Begründung werden aus der
// Stellung berechnet. Sie üben die drei Blicke vor jedem Zug: Was ist in Gefahr? Was kann ich
// holen? Welche Schachs gibt es? Ist die Stellung ruhig, geht es um Strategie.
import type { Chess, Color, PieceSymbol, Square } from 'chess.js'
import { beute } from '../coach/material'
import { bauernVon, eigeneReihe, feldAus, linieVon, profil, schwacheBauern, vonBauernAngreifbar } from '../coach/profil'
import { DER, NAME, gross, liste, mehrzahl } from '../coach/sprache'
import { sanDeutsch } from '../game/notation'
import { zentrumsKontrolle } from './felder'

export interface Lernfrage {
  art: 'gefahr' | 'beute' | 'schach' | 'entwicklung' | 'zentrum' | 'figur' | 'schwach' | 'linie' | 'aussenposten' | 'freibauer' | 'plan'
  frage: string
  optionen: string[]
  richtig: number
  erklaerung: string
  /** Warum die jeweilige Antwort nicht passt. Leer bei der richtigen. */
  irrtum?: string[]
  /** Drei Tipps in steigender Deutlichkeit. Der dritte verrät die Antwort. */
  tipps: [string, string, string]
}

/** Diese Fragen nennen in Tipp und Erklärung eigene Züge. Wer sie öffnet, findet den nächsten Zug nicht mehr allein. */
export const NENNT_ZUEGE: ReadonlySet<Lernfrage['art']> = new Set(['plan', 'beute', 'schach'])

/** Feste, aber abwechslungsreiche Auswahl: dieselbe Stellung ergibt immer dieselbe Frage. */
export function streuung(text: string): number {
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

// ---------- Strategie ----------

/** Zwei falsche Antworten aus einer Liste, abhängig von der Stellung. */
const zwei = <T extends string>(auswahl: T[], fen: string): T[] => [...auswahl].sort((a, b) => streuung(a + fen) - streuung(b + fen)).slice(0, 2)

/** Nur mit Abstand die untätigste Figur taugt als Frage. */
function untaetig(spiel: Chess, ich: Color, fen: string): Lernfrage | null {
  const p = profil(fen)
  if (p.phase === 'eroeffnung') return null
  const figuren = [...p[ich].reichweite].map(([feld, n]) => ({ feld, n, art: spiel.get(feld)!.type })).sort((a, b) => a.n - b.n)
  const [schlecht, naechste] = figuren
  if (figuren.length < 3 || schlecht.n > 3 || naechste.n < schlecht.n + 2) return null
  const falsche = figuren.slice(-2).map((f) => figurAuf(f.art, f.feld))
  const felder = schlecht.n === 0 ? 'kein einziges gutes Feld' : schlecht.n === 1 ? 'nur ein gutes Feld' : `nur ${schlecht.n} gute Felder`
  return {
    art: 'figur',
    frage: 'Welche deiner Figuren steht am schlechtesten?',
    ...mische(figurAuf(schlecht.art, schlecht.feld), falsche, fen),
    erklaerung: `${gross(DER[schlecht.art])} auf ${schlecht.feld} hat ${felder}. Weißt du nicht weiter, such deine schlechteste Figur und stell sie besser.`,
    tipps: [
      'Zähl für jede Figur die Felder, auf die sie ziehen kann, ohne dass ein Bauer sie schlägt.',
      `${gross(DER[figuren.at(-1)!.art])} auf ${figuren.at(-1)!.feld} hat ${figuren.at(-1)!.n} gute Felder. Welche Figur hat die wenigsten?`,
      `Es ist ${mitDein(schlecht.art)} auf ${schlecht.feld}.`,
    ],
  }
}

function schwaeche(ich: Color, gegner: Color, fen: string): Lernfrage | null {
  const g = profil(fen)[gegner]
  const schwach = schwacheBauern(g)
  const falsche = zwei(g.bauern.filter((b) => !schwach.includes(b) && !g.frei.includes(b)), fen)
  if (schwach.length === 0 || falsche.length < 2) return null
  const b = zwei(schwach, fen)[0]
  const allein = g.isoliert.includes(b)
  const frei = !profil(fen)[ich].bauern.some((x) => x[0] === b[0])
  return {
    art: 'schwach',
    frage: 'Welcher Bauer des Gegners ist eine Schwäche?',
    ...mische(`Bauer ${b}`, falsche.map((x) => `Bauer ${x}`), fen),
    erklaerung: `Der Bauer auf ${b} ist ${allein ? 'vereinzelt: Auf den Linien neben ihm steht kein Bauer, der ihn decken könnte' : 'zurückgeblieben: Seine Nachbarn sind schon vorbeigezogen und können ihn nicht mehr decken'}. ${frei ? `Auf der ${b[0]}-Linie kannst du ihn mit Türmen und Dame angreifen.` : 'Greif ihn mit mehreren Figuren an, bis er fällt.'}`,
    tipps: [
      'Ein Bauer ist schwach, wenn ihn kein anderer Bauer mehr decken kann.',
      'Schau bei jedem Bauern auf die Linien links und rechts: Steht dort ein Bauer hinter oder neben ihm?',
      `Es ist der Bauer auf ${b}.`,
    ],
  }
}

function offeneLinie(spiel: Chess, ich: Color, fen: string): Lernfrage | null {
  const p = profil(fen)
  const tuerme = p.figuren.filter((f) => f.farbe === ich && f.art === 'r').map((f) => f.feld)
  const frei = p.offeneLinien.filter((l) => !tuerme.some((t) => t[0] === l))
  const zu = [...'abcdefgh'].filter((l) => p[ich].bauern.some((b) => b[0] === l))
  // Steht ein Turm schon auf einer offenen Linie, wäre die Frage nicht eindeutig.
  if (tuerme.length === 0 || frei.length === 0 || frei.length < p.offeneLinien.length || zu.length < 2) return null
  const l = zwei(frei, fen)[0]
  const felder = [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${l}${r}` as Square)
  const schonDa = felder.some((f) => ['r', 'q'].includes(spiel.get(f)?.type ?? '') && spiel.get(f)?.color !== ich)
  return {
    art: 'linie',
    frage: 'Auf welche Linie gehört ein Turm von dir?',
    ...mische(`${l}-Linie`, zwei(zu, fen).map((x) => `${x}-Linie`), fen),
    erklaerung: `Auf der ${l}-Linie steht kein Bauer mehr. Dort wirkt ein Turm bis ins gegnerische Lager.${schonDa ? ' Der Gegner ist schon da. Überlass sie ihm nicht.' : ''} Auf den anderen Linien steht ihm dein eigener Bauer im Weg.`,
    tipps: [
      'Türme brauchen freie Bahn. Was steht ihnen meistens im Weg?',
      'Such eine Linie, auf der gar kein Bauer mehr steht.',
      `Es ist die ${l}-Linie.`,
    ],
  }
}

function vorposten(spiel: Chess, ich: Color, gegner: Color, fen: string): Lernfrage | null {
  if (!spiel.board().flat().some((f) => f?.type === 'n' && f.color === ich)) return null
  const [meine, seine] = [bauernVon(spiel, ich), bauernVon(spiel, gegner)]
  const alle = 'cdef'.split('').flatMap((l) => [4, 5, 6].map((r) => feldAus(linieVon(l), ich === 'w' ? r : 9 - r)!))
  const deckt = (f: Square) => meine.find((b) => Math.abs(linieVon(b) - linieVon(f)) === 1 && eigeneReihe(b, ich) === eigeneReihe(f, ich) - 1)
  const gut = alle.filter((f) => !spiel.get(f) && eigeneReihe(f, ich) >= 5 && deckt(f) && !vonBauernAngreifbar(f, ich, seine))
  const falsche = zwei(alle.filter((f) => !spiel.get(f) && vonBauernAngreifbar(f, ich, seine)), fen)
  if (gut.length === 0 || falsche.length < 2) return null
  const f = zwei(gut, fen)[0]
  return {
    art: 'aussenposten',
    frage: 'Wo steht ein Springer von dir sicher vor allen Bauern?',
    ...mische(f, falsche, fen),
    erklaerung: `Auf ${f} kann ihn kein gegnerischer Bauer angreifen, und dein Bauer auf ${deckt(f)} deckt ihn. So ein Feld heißt Außenposten. Von dort stört er den Gegner die ganze Partie.`,
    tipps: [
      'Bauern greifen schräg nach vorn an. Von welchem Feld kann kein Bauer den Springer vertreiben?',
      'Das Feld wird außerdem von einem deiner Bauern gedeckt.',
      `Es ist ${f}.`,
    ],
  }
}

function freierBauer(ich: Color, fen: string): Lernfrage | null {
  const s = profil(fen)[ich]
  const falsche = zwei(s.bauern.filter((b) => !s.frei.includes(b)), fen)
  if (s.frei.length === 0 || falsche.length < 2) return null
  const b = [...s.frei].sort((x, y) => eigeneReihe(y, ich) - eigeneReihe(x, ich))[0]
  return {
    art: 'freibauer',
    frage: 'Welcher deiner Bauern ist ein Freibauer?',
    ...mische(`Bauer ${b}`, falsche.map((x) => `Bauer ${x}`), fen),
    erklaerung: `Vor dem Bauern auf ${b} steht weder auf seiner Linie noch auf den Linien daneben ein gegnerischer Bauer. Kein Bauer kann ihn mehr aufhalten. Je weniger Figuren auf dem Brett sind, desto gefährlicher wird er.`,
    tipps: [
      'Ein Freibauer hat freie Bahn: Kein gegnerischer Bauer kann ihn stoppen oder schlagen.',
      'Prüf für jeden Bauern drei Linien: seine eigene und die beiden daneben.',
      `Es ist der Bauer auf ${b}.`,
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
  // Der Reihe nach, damit zwei ruhige Züge hintereinander nicht dieselbe Frage stellen.
  const nr = spiel.moveNumber()
  const strategie = [untaetig(spiel, ich, fen), schwaeche(ich, gegner, fen), offeneLinie(spiel, ich, fen), vorposten(spiel, ich, gegner, fen), freierBauer(ich, fen)].filter((f) => f !== null)
  if (strategie.length > 0 && nr % 3 !== 0) return strategie[nr % strategie.length]
  const ruhig = [schachs(spiel, fen), entwicklung(spiel, ich, fen), zentrum(spiel, fen)].filter((f) => f !== null)
  return ruhig[nr % ruhig.length]
}

