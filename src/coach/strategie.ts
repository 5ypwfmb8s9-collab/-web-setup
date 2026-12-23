// Der Strategie-Coach: Wohin gehst du gerade, und warum? Aus der Stellung ergeben sich mögliche Ziele
// (König sichern, schwachen Bauern angreifen, Turm auf die offene Linie …). Genannt wird das Ziel,
// das die besten Varianten von Stockfish tatsächlich verfolgen. So passen Plan und Züge zusammen.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { gewinnVon } from '../engine/gewinn'
import type { Analysezeile } from '../engine/uci'
import { sanDeutsch, zugInWorten } from '../game/notation'
import { folgezuege } from './folge'
import { WERT, beute, materialText, materialbilanz, tauschText, tauschgewinn, umgekehrt, vorsprung } from './material'
import {
  ZENTRUM, andere, bauernVon, eigeneReihe, feldAus, koenigszone, linieVon, profil, reiheVon, schwacheBauern, verbundeneTuerme, vonBauernAngreifbar,
  type Profil, type Seite,
} from './profil'
import { DEN, DER, NAME, gross, liste } from './sprache'

export type ZielArt =
  | 'matt' | 'material' | 'abwehr' | 'entwicklung' | 'koenig' | 'angriff' | 'schwach' | 'freibauer' | 'stoppen' | 'linie'
  | 'aussenposten' | 'figur' | 'tauschen' | 'abtausch' | 'koenigaktiv' | 'zentrum' | 'oeffnen' | 'raum' | 'halten' | 'ruhig'

export interface Schritt {
  text: string
  erledigt: boolean
}

export interface Weg {
  von: Square
  nach: Square
}

export interface Ziel {
  /** Kennung wie „linie:e“. Daran erkennt der Coach im nächsten Zug denselben Plan wieder. */
  id: string
  art: ZielArt
  titel: string
  /** Was in der Stellung für dieses Ziel spricht. */
  warum: string
  schritte: Schritt[]
  /** Die Regel dahinter, die auch in anderen Partien gilt. */
  merke: string
  /** Felder, um die es geht, zum Hervorheben auf dem Brett. */
  felder: Square[]
}

export interface Kurs {
  /** Was sofort drängt, bevor der Plan weitergeht: Materialgewinn oder eine Gefahr. */
  zuerst: Ziel | null
  /** Das Ziel, auf das die besten Züge von Stockfish zusteuern. */
  ziel: Ziel | null
  /** Womit es weitergeht, wenn dieses Ziel erreicht ist. */
  danach: string | null
  /** Spätere eigene Züge der besten Variante, die dem Ziel dienen. */
  wege: Weg[]
}

/** Ein eigener Zug aus einer der besten Varianten. */
interface Spur {
  zug: Move
  /** Wievielter eigener Zug der Variante, ab 0. */
  nr: number
  variante: number
  gewicht: number
  /** Schlägt nur zurück. Das versteht sich von selbst und verfolgt keinen Plan. */
  zurueck: boolean
  vor: Chess
  nach: Chess
}

interface Lage {
  spiel: Chess
  ich: Color
  gegner: Color
  p: Profil
  s: Seite
  g: Seite
  spuren: Spur[]
  /** Eigene Züge der besten Variante. */
  haupt: Spur[]
  beste: Analysezeile
  vorzug: Move | null
  /** Beide Seiten haben noch eine Dame. */
  mitDamen: boolean
}

/** Ein mögliches Ziel. */
interface Anlass {
  art: ZielArt
  /** Unterscheidet gleiche Ziele an verschiedenen Orten, z. B. die Linie oder das Feld. */
  ort?: string
  /** Wie sehr die Stellung danach verlangt, unabhängig von Stockfish. */
  bedarf: number
  titel: string
  warum: string
  merke: string
  /** Wie sehr ein Zug diesem Ziel dient: 0 gar nicht, 1 ganz. */
  dient: (z: Spur) => number
  schritte: (dienliche: Spur[]) => Schritt[]
  felder?: Square[]
}

const ZUG_GEWICHT = [1, 0.8, 0.6, 0.45, 0.35]
const VARIANTE_GEWICHT = [1, 0.45, 0.3]
/** So viel Gewinnchance darf eine Variante kosten, um noch als Beleg zu zählen. */
const ABSTAND = 6
/** So viel Unterstützung braucht ein Ziel mindestens aus der besten Variante. */
const MINDESTENS = 0.4
/** Ein Ziel bleibt lieber bestehen, als mit jedem Zug zu wechseln. */
const TREUE = 1.2

const offen = (text: string): Schritt => ({ text, erledigt: false })
const zugSchritt = (z: Spur): Schritt => offen(zugInWorten(z.zug))
const SEIN: Record<PieceSymbol, string> = { p: 'Er', n: 'Er', b: 'Er', r: 'Er', q: 'Sie', k: 'Er' }
const IHN = (art: PieceSymbol) => (art === 'q' ? 'sie' : 'ihn')
const ZAHL = ['keine', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs']
const mitArtikel = (spiel: Chess, felder: Square[]) => liste(felder.map((f) => `${DER[spiel.get(f)?.type ?? 'p']} auf ${f}`))
const vorFeld = (feld: Square, farbe: Color) => feldAus(linieVon(feld), reiheVon(feld) + (farbe === 'w' ? 1 : -1))
/** Greift die Figur nach dem Zug etwas an, das sie vorher nicht angegriffen hat? */
const zieltNeu = (z: Spur, feld: Square, ich: Color) => z.nach.attackers(feld, ich).includes(z.zug.to) && !z.vor.attackers(feld, ich).includes(z.zug.from)
const istRochade = (z: Move) => z.isKingsideCastle() || z.isQueensideCastle()
/** Schlägt der Zug nur zurück, was der Gegner gerade genommen hat? */
const holtZurueck = (vorzug: Move | null, zug: Move) => Boolean(vorzug?.captured && zug.captured && zug.to === vorzug.to)
const mitteAbstand = (f: Square) => Math.max(Math.abs(linieVon(f) - 3.5), Math.abs(reiheVon(f) - 4.5))

function spurenAus(fen: string, varianten: Analysezeile[], ich: Color, vorzug: Move | null): Spur[] {
  const grenze = varianten[0] ? gewinnVon(varianten[0]) - ABSTAND : 0
  return varianten.slice(0, 3).filter((v) => gewinnVon(v) >= grenze).flatMap((v, variante) => {
    const folge = folgezuege(fen, v.pv, variante === 0 ? 10 : 6)
    return folge.filter((f) => f.farbe === ich).map(({ zug }, nr) => {
      const zurueck = holtZurueck(nr === 0 ? vorzug : folge[nr * 2 - 1].zug, zug)
      return { zug, nr, variante, zurueck, gewicht: ZUG_GEWICHT[nr] * VARIANTE_GEWICHT[variante] * (zurueck ? 0.25 : 1), vor: new Chess(zug.before), nach: new Chess(zug.after) }
    })
  })
}

// ---------- Eröffnung ----------

/** Die vier Aufgaben jeder Eröffnung, mit dem, was schon geschafft ist. */
export function aufbau({ s, spiel }: { s: Seite; spiel: Chess }, zuege: Spur[] = []): Schritt[] {
  const mitte = s.bauern.some((b) => 'de'.includes(b[0]) && eigeneReihe(b, s.farbe) >= 4)
  const wohin = s.daheim.flatMap((f) => {
    const z = zuege.find((x) => x.zug.from === f.feld)
    return z ? [`${NAME[f.art]} nach ${z.zug.to}`] : []
  })
  const n = s.daheim.length
  return [
    { text: mitte ? 'Bauer im Zentrum' : 'Einen Bauern ins Zentrum stellen', erledigt: mitte },
    { text: n === 0 ? 'Springer und Läufer im Spiel' : wohin.length > 0 ? `Entwickeln: ${liste(wohin.slice(0, 2))}` : `Noch ${n === 1 ? `${DEN[s.daheim[0].art]} auf ${s.daheim[0].feld}` : `${ZAHL[n]} Springer und Läufer`} entwickeln`, erledigt: n === 0 },
    ...(s.koenigSicher || s.darfRochieren ? [{ text: s.koenigSicher ? 'König in Sicherheit' : 'Rochieren', erledigt: s.koenigSicher }] : []),
    { text: verbundeneTuerme(spiel, s.farbe) ? 'Türme verbunden' : 'Türme verbinden', erledigt: verbundeneTuerme(spiel, s.farbe) },
  ]
}

function entwicklung(l: Lage): Anlass | null {
  const [n, m] = [l.s.daheim.length, l.g.daheim.length]
  if (n === 0 || l.p.phase === 'endspiel' || l.spiel.moveNumber() > 16) return null
  const stehen = n > 2 ? `${n === 4 ? 'Alle vier' : 'Drei deiner'} Springer und Läufer stehen` : `${gross(mitArtikel(l.spiel, l.s.daheim.map((f) => f.feld)))} ${n === 1 ? 'steht' : 'stehen'}`
  const startNaehe = new Set(l.s.daheim.filter((f) => f.art === 'b').flatMap((f) => [-1, 1].map((d) => feldAus(linieVon(f.feld) + d, l.ich === 'w' ? 2 : 7))))
  return {
    art: 'entwicklung',
    bedarf: Math.min(2.2, 0.7 + n * 0.35 + (n > m ? 0.4 : 0)),
    titel: n === 1 ? `${gross(DEN[l.s.daheim[0].art])} auf ${l.s.daheim[0].feld} ins Spiel bringen` : 'Alle Figuren ins Spiel bringen',
    warum: n > m ? `${stehen} noch zu Hause, beim Gegner ${m === 0 ? 'keine Figur mehr' : m === 1 ? 'nur eine Figur' : `nur ${ZAHL[m]}`}. Diesen Rückstand solltest du aufholen.`
      : n < m ? `${stehen} noch zu Hause, beim Gegner sind es ${ZAHL[m]}. Bau deinen Vorsprung aus, bevor er aufholt.`
        : `${stehen} noch zu Hause. Erst im Spiel ${n === 1 ? 'hilft er' : 'helfen sie'} dir bei Angriff und Verteidigung.`,
    merke: 'Wer zuerst alle Figuren im Spiel hat, kann zuerst angreifen.',
    dient: ({ zug }) => {
      if (l.s.daheim.some((f) => f.feld === zug.from)) return eigeneReihe(zug.to, l.ich) === 1 ? 0.2 : 1
      if (istRochade(zug)) return 0.7
      return zug.piece === 'p' && startNaehe.has(zug.from) ? 0.5 : 0
    },
    schritte: () => aufbau(l, l.haupt),
    felder: l.s.daheim.map((f) => f.feld),
  }
}

function koenigSichern(l: Lage): Anlass | null {
  if (l.s.koenigSicher || !l.s.darfRochieren || l.p.phase === 'endspiel' || !l.p.figuren.some((f) => f.art === 'q' && f.farbe === l.gegner)) return null
  const linie = ['e', 'd'].find((x) => l.s.offenAmKoenig.includes(x))
  const reihe = l.ich === 'w' ? 1 : 8
  const imWeg = ['b', 'c', 'd', 'f', 'g'].map((x) => `${x}${reihe}`)
  return {
    art: 'koenig',
    bedarf: 0.7 + (l.s.daheim.length === 0 ? 1 : 0) + (linie ? 0.6 : 0) + Math.min(1, l.s.angreifer.length * 0.3),
    titel: 'Den König in Sicherheit bringen',
    warum: `Dein König steht noch in der Mitte.${linie ? ` Vor ihm fehlt auf der ${linie}-Linie schon ein eigener Bauer.` : l.s.angreifer.length >= 2 ? ` ${gross(ZAHL[l.s.angreifer.length] ?? 'Mehrere')} gegnerische Figuren zielen auf Felder neben ihm.` : ' Öffnet sich dort eine Linie, wird er zum Ziel.'}`,
    merke: 'Rochiere, bevor sich die Mitte öffnet. Danach kannst du in Ruhe angreifen.',
    dient: ({ zug }) => (istRochade(zug) ? 1.4 : imWeg.includes(zug.from) && zug.piece !== 'p' ? 0.4 : 0),
    schritte: () => aufbau(l, l.haupt),
    felder: [l.s.koenig],
  }
}

function zentrum(l: Lage): Anlass | null {
  if (l.p.phase === 'endspiel' || l.spiel.moveNumber() > 18) return null
  const meine = l.s.bauern.filter((b) => ZENTRUM.includes(b))
  const seine = l.g.bauern.filter((b) => ZENTRUM.includes(b))
  const mehr = l.g.zentrum - l.s.zentrum
  return {
    art: 'zentrum',
    bedarf: 0.3 + (l.spiel.moveNumber() <= 10 ? 0.7 : 0) + Math.max(0, Math.min(0.8, mehr * 0.1)),
    titel: meine.length === 0 && seine.length === 0 ? 'Das Zentrum besetzen' : seine.length > 0 && meine.length <= seine.length ? 'Um das Zentrum kämpfen' : 'Das Zentrum ausbauen',
    warum: `${mehr >= 3 ? 'Der Gegner hat in der Mitte mehr Einfluss als du.' : mehr <= -3 ? 'In der Mitte hast du mehr Einfluss als der Gegner. Das ist ein Vorteil, den du nutzen kannst.' : 'Die Mitte ist umkämpft, keine Seite hat dort die Oberhand.'} Von dort erreichen Figuren beide Flügel am schnellsten.`,
    merke: 'Die Felder d4, e4, d5 und e5 sind die wichtigsten auf dem Brett. Kämpf zuerst um sie.',
    dient: (z) => {
      if (z.zug.piece === 'p') {
        if (ZENTRUM.includes(z.zug.to)) return z.zug.captured ? 0.5 : 1
        const greift = seine.find((b) => zieltNeu(z, b, l.ich))
        return greift ? 0.9 : ZENTRUM.some((f) => zieltNeu(z, f, l.ich)) ? 0.4 : 0
      }
      return z.zug.piece !== 'k' && seine.some((b) => zieltNeu(z, b, l.ich)) ? 0.35 : 0
    },
    schritte: (d) => d.map(zugSchritt),
    felder: ZENTRUM,
  }
}

// ---------- Mittelspiel ----------

function angriff(l: Lage): Anlass | null {
  if (l.p.phase === 'endspiel' || gewinnVon(l.beste) < 30 || !l.p.figuren.some((f) => f.art === 'q' && f.farbe === l.ich)) return null
  const mitte = !l.g.koenigSicher && l.spiel.moveNumber() >= 8 && l.mitDamen
  const offeneLinie = l.g.koenigSicher ? l.g.offenAmKoenig : []
  const da = l.g.angreifer
  const entgegen = l.s.koenigSicher && l.g.koenigSicher && Math.abs(linieVon(l.s.koenig) - linieVon(l.g.koenig)) >= 4
  if (!mitte && offeneLinie.length === 0 && da.length < 2 && !entgegen) return null
  const zone = koenigszone(l.g.koenig, l.gegner)
  const wer = da.length > 0 ? gross(mitArtikel(l.spiel, da.slice(0, 3))) : ''
  const ziel = `${da.length === 1 ? 'zielt' : 'zielen'} schon auf Felder am gegnerischen König.`
  return {
    art: 'angriff',
    bedarf: Math.min(2.4, (mitte ? 1 : 0) + offeneLinie.length * 0.5 + (entgegen ? 0.5 : 0) + da.length * 0.3 + (l.g.koenigSicher ? (3 - l.g.schild) * 0.15 : 0)),
    titel: 'Den König angreifen',
    warum: mitte ? `Der gegnerische König steht noch in der Mitte${l.g.darfRochieren ? '' : ' und darf nicht mehr rochieren'}.${da.length > 0 ? ` ${wer} ${ziel}` : ''}`
      : offeneLinie.length > 0 ? `Vor dem gegnerischen König fehlt der Bauer auf der ${offeneLinie[0]}-Linie.${da.length > 0 ? ` ${wer} ${ziel}` : ''}`
        : da.length >= 2 ? `${wer} ${ziel}` : 'Ihr habt auf verschiedene Seiten rochiert. Deine Bauern können gegen seinen König stürmen, ohne deinen eigenen zu entblößen.',
    merke: 'Ein Angriff gelingt, wenn mehr Figuren angreifen als verteidigen. Hol zuerst Verstärkung.',
    dient: (z) => {
      if (z.zug.piece === 'k') return 0
      const amKoenig = zone.includes(z.zug.to)
      if (z.nach.isCheck()) return z.zug.captured ? 0.3 : 0.6
      if (z.zug.captured && amKoenig) return 0.9
      if (z.zug.piece === 'p') return Math.abs(linieVon(z.zug.to) - linieVon(l.g.koenig)) <= 1 && eigeneReihe(z.zug.to, l.ich) >= 4 ? 0.7 : 0
      return zone.some((f) => zieltNeu(z, f, l.ich)) ? 1 : 0
    },
    schritte: (d) => [
      ...(da.length > 0 ? [{ text: da.length === 1 ? `${gross(DER[l.spiel.get(da[0])!.type])} auf ${da[0]} zielt auf den König` : `${gross(ZAHL[da.length] ?? `${da.length}`)} deiner Figuren zielen auf den König`, erledigt: true }] : []),
      ...d.filter((z) => !z.nach.isCheck()).slice(0, 2).map(zugSchritt),
      offen('Dann jedes Schach und jedes Opfer am König prüfen'),
    ],
    felder: [l.g.koenig],
  }
}

function schwacherBauer(l: Lage): Anlass[] {
  return schwacheBauern(l.g).map((b): Anlass => {
    const vorn = vorFeld(b, l.gegner)
    const halboffen = !l.s.bauern.some((x) => x[0] === b[0])
    const allein = l.g.isoliert.includes(b)
    const gesperrt = vorn !== null && l.spiel.get(vorn)?.color === l.ich
    return {
      art: 'schwach', ort: b,
      bedarf: (halboffen ? 0.9 : 0.3) + Math.min(0.9, l.spiel.attackers(b, l.ich).length * 0.3),
      titel: `Den schwachen Bauern auf ${b} angreifen`,
      warum: allein
        ? `Der Bauer auf ${b} ist vereinzelt: Kein Nachbarbauer kann ihn decken. Der Gegner muss ihn mit Figuren bewachen.`
        : `Der Bauer auf ${b} ist zurückgeblieben: Kein anderer Bauer kann ihn noch decken. Der Gegner muss ihn mit Figuren bewachen.`,
      merke: 'Ein Bauer, den kein Bauer decken kann, ist ein festes Ziel. Greif ihn mit mehreren Figuren an.',
      dient: (z) => {
        if (z.zug.to === b) return 1.1
        if (z.zug.piece !== 'k' && zieltNeu(z, b, l.ich)) return 1
        // Ein zweiter Turm hinter dem ersten verstärkt den Druck, auch wenn er den Bauern noch nicht direkt sieht.
        if ('rq'.includes(z.zug.piece) && z.zug.to[0] === b[0] && z.zug.from[0] !== b[0]) return 0.9
        return z.zug.to === vorn && !z.zug.captured ? 0.8 : 0
      },
      schritte: (d) => [
        ...(gesperrt ? [{ text: `Das Feld ${vorn} vor ihm ist besetzt, er kommt nicht vorbei`, erledigt: true }] : []),
        ...d.slice(0, 2).map(zugSchritt),
        offen('Druck erhöhen, bis er fällt oder seine Verteidiger festhängen'),
      ],
      felder: [b],
    }
  })
}

function linie(l: Lage): Anlass[] {
  const tief = l.ich === 'w' ? 'siebte' : 'zweite'
  if (!l.p.figuren.some((f) => f.art === 'r' && f.farbe === l.ich)) return []
  return [...'abcdefgh'].filter((x) => !l.s.bauern.some((b) => b[0] === x)).map((x): Anlass => {
    const ganz = l.p.offeneLinien.includes(x)
    const schonDa = l.s.aktiveTuerme.filter((f) => f[0] === x)
    const seinTurm = l.p.figuren.some((f) => f.farbe === l.gegner && 'rq'.includes(f.art) && f.feld[0] === x)
    return {
      art: 'linie', ort: x,
      bedarf: (ganz ? 0.9 : 0.45) + (seinTurm && ganz ? 0.3 : 0),
      titel: schonDa.length > 0 ? `Auf der ${x}-Linie eindringen` : ganz ? `Die offene ${x}-Linie besetzen` : `Auf der ${x}-Linie Druck machen`,
      warum: `${ganz ? `Auf der ${x}-Linie steht kein Bauer mehr.` : `Auf der ${x}-Linie steht nur noch ein Bauer des Gegners.`} ${schonDa.length > 0 ? 'Dein Turm steht schon dort und kann ins gegnerische Lager vordringen.' : seinTurm && ganz ? 'Der Gegner ist schon da. Überlass sie ihm nicht.' : ganz ? 'Ein Turm wirkt dort bis ins gegnerische Lager.' : 'Ein Turm greift ihn dort dauerhaft an.'}`,
      merke: 'Türme gehören auf offene Linien. Nur dort kommen sie ins gegnerische Lager.',
      dient: ({ zug }) => {
        if (zug.piece !== 'r' && zug.piece !== 'q') return 0
        if (zug.to[0] === x && zug.from[0] !== x) return zug.piece === 'r' ? 1 : 0.5
        if (zug.piece !== 'r' || zug.from[0] !== x || eigeneReihe(zug.to, l.ich) <= eigeneReihe(zug.from, l.ich)) return 0
        // Eindringen heißt: in die Hälfte des Gegners. Ein Schritt nach vorn macht höchstens Platz für den zweiten Turm.
        return eigeneReihe(zug.to, l.ich) >= 5 ? 0.9 : 0.3
      },
      schritte: (d) => [
        ...(schonDa.length > 0 ? [{ text: `Turm auf der ${x}-Linie`, erledigt: true }] : []),
        ...d.slice(0, 2).map(zugSchritt),
        ...(d.some((z) => eigeneReihe(z.zug.to, l.ich) >= 7) ? [] : [offen(l.p.figuren.filter((f) => f.art === 'r' && f.farbe === l.ich).length > 1 && schonDa.length < 2 ? `Den zweiten Turm dahinterstellen oder auf die ${tief} Reihe eindringen` : `Auf die ${tief} Reihe eindringen`)]),
      ],
      felder: [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${x}${r}` as Square),
    }
  })
}

function aussenposten(l: Lage): Anlass[] {
  // Das letzte Feld, auf dem ein Springer der besten Variante landet.
  const wege = new Map<Square, { felder: Square[]; nach: Chess }>()
  const steht = new Map<Square, Square>()
  for (const z of l.haupt) {
    if (z.zug.piece !== 'n' || z.zug.captured) continue
    const start = steht.get(z.zug.from) ?? z.zug.from
    steht.set(z.zug.to, start)
    wege.set(start, { felder: [...(wege.get(start)?.felder ?? []), z.zug.to], nach: z.nach })
  }
  return [...wege].flatMap(([start, { felder, nach }]): Anlass[] => {
    const ziel = felder[felder.length - 1]
    const r = eigeneReihe(ziel, l.ich)
    const deckung = nach.attackers(ziel, l.ich).find((f) => nach.get(f)?.type === 'p')
    if (r < 4 || r > 6 || !deckung || vonBauernAngreifbar(ziel, l.ich, bauernVon(nach, l.gegner)) || tauschgewinn(nach, ziel) > 0) return []
    return [{
      art: 'aussenposten', ort: ziel,
      bedarf: 1.1 + (r - 4) * 0.2,
      titel: `Den Springer nach ${ziel} bringen`,
      warum: `Auf ${ziel} kann ihn kein Bauer vertreiben, und dein Bauer auf ${deckung} deckt ihn. So ein Feld heißt Außenposten.`,
      merke: 'Such für deine Springer Felder im gegnerischen Lager, von denen kein Bauer sie vertreibt.',
      dient: ({ zug }) => (zug.piece === 'n' && (zug.from === start || felder.includes(zug.from)) && felder.includes(zug.to) ? 1 : 0),
      schritte: () => [
        ...felder.map((f, i) => offen(`Springer ${i === 0 ? `von ${start} ` : ''}nach ${f}`)),
        offen('Von dort König, Dame und schwache Bauern belästigen'),
      ],
      felder: [ziel],
    }]
  })
}

/** Die untätigste Figur, oder eine, die durch die besten Züge deutlich mehr Felder bekommt. */
/** Wie viele gute Felder die Figur auf ihrem Weg durch die beste Variante höchstens bekommt. */
function reichweiteUnterwegs(l: Lage, von: Square): number {
  let feld: Square = von
  let beste = 0
  for (const { zug } of l.haupt) {
    if (zug.from !== feld) continue
    feld = zug.to
    beste = Math.max(beste, profil(zug.after)[l.ich].reichweite.get(feld) ?? 0)
  }
  return beste
}

function figur(l: Lage): Anlass | null {
  if (l.p.phase === 'eroeffnung') return null
  const nachFeldern = [...l.s.reichweite].map(([feld, n]) => ({ feld, n, art: l.spiel.get(feld)!.type }))
  const wenigste = nachFeldern.filter((x) => x.n === Math.min(...nachFeldern.map((y) => y.n)))
  // Ein Springer in der Mitte wirkt, auch wenn Bauern ihm die Felder ringsum nehmen.
  const wirkt = (x: { feld: Square; art: PieceSymbol }) => x.art === 'n' && 'cdef'.includes(x.feld[0]) && eigeneReihe(x.feld, l.ich) >= 4
  const f = wenigste.find((x) => x.art !== 'q' && !wirkt(x) && l.haupt.some((z) => z.zug.from === x.feld) && reichweiteUnterwegs(l, x.feld) > x.n)
  const merke = 'Weißt du nicht weiter, such deine schlechteste Figur und stell sie besser.'
  if (f && f.n <= 3) {
    return {
      art: 'figur', ort: f.feld,
      bedarf: 0.8 + (3 - f.n) * 0.15,
      titel: `${gross(DEN[f.art])} auf ${f.feld} besser stellen`,
      warum: `${f.n === 0 ? `${gross(DER[f.art])} auf ${f.feld} hat kein einziges gutes Feld` : `${gross(DER[f.art])} auf ${f.feld} hat nur ${f.n === 1 ? 'ein gutes Feld' : `${ZAHL[f.n]} gute Felder`}`} und ist damit ${wenigste.length === 1 ? 'deine untätigste Figur' : 'eine deiner untätigsten Figuren'}.`,
      merke, dient: ({ zug }) => (zug.from === f.feld ? 1 : 0), schritte: (d) => d.map(zugSchritt), felder: [f.feld],
    }
  }
  for (const { zug } of l.haupt.slice(0, 3)) {
    if ('pk'.includes(zug.piece) || zug.captured) continue
    const vorher = l.s.reichweite.get(zug.from)
    const nachher = profil(zug.after)[l.ich].reichweite.get(zug.to)
    if (vorher === undefined || nachher === undefined || nachher < vorher + 2) continue
    return {
      art: 'figur', ort: zug.from,
      bedarf: 0.4 + Math.min(0.5, (nachher - vorher) * 0.08),
      titel: `${gross(DEN[zug.piece])} besser stellen`,
      warum: `Auf ${zug.from} hat ${DER[zug.piece]} ${vorher === 0 ? 'kein gutes Feld' : vorher === 1 ? 'nur ein gutes Feld' : `${vorher} gute Felder`}, auf ${zug.to} sind es ${nachher}.`,
      merke, dient: (z) => (z.zug.from === zug.from || (z.zug.from === zug.to && z.zug.piece === zug.piece) ? 0.9 : 0), schritte: (d) => d.map(zugSchritt), felder: [zug.from],
    }
  }
  return null
}

function oeffnen(l: Lage): Anlass | null {
  const hebel = l.haupt.flatMap((z) => {
    if (z.zug.piece !== 'p' || z.zug.captured) return []
    const ziel = l.g.bauern.find((b) => zieltNeu(z, b, l.ich) && z.nach.get(b)?.type === 'p')
    return ziel ? [{ z, ziel }] : []
  })[0]
  if (!hebel || l.p.phase === 'endspiel') return null
  const { z, ziel } = hebel
  const wirdFrei = !l.s.bauern.some((b) => b[0] === z.zug.to[0] && b !== z.zug.from)
  return {
    art: 'oeffnen', ort: z.zug.to,
    bedarf: 0.6 + (l.s.aktivitaet > l.g.aktivitaet + 5 ? 0.4 : 0),
    titel: `Die Stellung mit ${sanDeutsch(z.zug.san)} öffnen`,
    warum: `Der Bauer greift den Bauern auf ${ziel} an. ${wirdFrei ? `Tauscht ihr die Bauern, wird die ${z.zug.to[0]}-Linie frei für deine Türme.` : 'Tauscht ihr die Bauern, bekommen deine Figuren mehr Platz.'}`,
    merke: 'Bauernzüge, die einen gegnerischen Bauern angreifen, öffnen Linien. Bereite sie vor, dann wirken alle Figuren mit.',
    dient: ({ zug }) => (zug.lan === z.zug.lan ? 1 : zug.piece === 'p' && zug.from === z.zug.to && zug.captured ? 0.8 : zug.piece === 'r' && zug.to[0] === z.zug.to[0] ? 0.6 : 0),
    schritte: (d) => [...d.slice(0, 2).map(zugSchritt), offen(wirdFrei ? `Nach dem Tausch einen Turm auf die ${z.zug.to[0]}-Linie stellen` : 'Nach dem Tausch die frei gewordenen Felder besetzen')],
    felder: [ziel],
  }
}

function raum(l: Lage): Anlass | null {
  if (l.p.phase === 'endspiel') return null
  // Greift der Bauer eine Figur an, geht es um die Drohung und nicht um Raum.
  const droht = (z: Spur) => [-1, 1].some((d) => {
    const f = feldAus(linieVon(z.zug.to) + d, reiheVon(z.zug.to) + (l.ich === 'w' ? 1 : -1))
    const figur_ = f && z.nach.get(f)
    return Boolean(figur_ && figur_.color === l.gegner && figur_.type !== 'p')
  })
  const istStoss = (z: Spur) => z.zug.piece === 'p' && !z.zug.captured && 'abcfgh'.includes(z.zug.to[0]) && [4, 5].includes(eigeneReihe(z.zug.to, l.ich)) && !droht(z)
  const stoss = l.haupt.filter(istStoss)
  if (!stoss[0]) return null
  const dame = 'abc'.includes(stoss[0].zug.to[0])
  return {
    art: 'raum', ort: dame ? 'dame' : 'koenig',
    bedarf: 0.3,
    titel: `Raum am ${dame ? 'Damenflügel' : 'Königsflügel'} gewinnen`,
    warum: `Dort kannst du mit ${liste(stoss.filter((z) => 'abc'.includes(z.zug.to[0]) === dame).slice(0, 2).map((z) => sanDeutsch(z.zug.san)))} vorrücken. Das gibt deinen Figuren Platz und nimmt dem Gegner Felder.`,
    merke: 'Wer mehr Raum hat, kann seine Figuren schneller umstellen. Tausch dann möglichst wenig ab.',
    dient: (z) => (istStoss(z) && 'abc'.includes(z.zug.to[0]) === dame ? 0.8 : 0),
    schritte: (d) => d.map(zugSchritt),
    felder: [],
  }
}

function tauschen(l: Lage): Anlass | null {
  const mehr = vorsprung(l.spiel.fen(), l.ich)
  if (mehr.wert < 2) return null
  const arten = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  const hinten = vorsprung(l.spiel.fen(), l.gegner)
  for (const f of mehr.figuren) arten[f as 'p']++
  for (const f of hinten.figuren) arten[f as 'p']--
  return {
    art: 'tauschen',
    bedarf: Math.min(1.7, 0.7 + mehr.wert * 0.15),
    titel: 'Figuren tauschen und den Vorsprung nutzen',
    warum: `Du hast ${materialText(arten)} mehr. Je weniger Figuren auf dem Brett stehen, desto schwerer wiegt dieser Vorsprung.`,
    merke: 'Mit mehr Material: Figuren tauschen, Bauern behalten.',
    dient: (z) => (z.zug.captured && z.zug.captured !== 'p' && z.zug.piece !== 'p' && WERT[z.zug.captured] === WERT[z.zug.piece] && tauschgewinn(new Chess(z.zug.after), z.zug.to) > 0 ? 1 : 0),
    schritte: (d) => [...d.slice(0, 2).map((z) => offen(`${gross(zugInWorten(z.zug))} und tauschen`)), offen('Danach mit König und Bauern vorrücken')],
  }
}

const MEHRZAHL: Record<string, string> = { n: 'Springer', b: 'Läufer', r: 'Türme', q: 'Damen' }

/** Ein Tausch gleichwertiger Figuren, wenn der Gegner dabei die bessere verliert oder ein Angreifer verschwindet. */
function abtausch(l: Lage): Anlass | null {
  const folge = folgezuege(l.spiel.fen(), l.beste.pv, 10)
  for (const i of [0, 2]) {
    const [a, b, c] = [folge[i]?.zug, folge[i + 1]?.zug, folge[i + 2]?.zug]
    if (!a || !b || 'pk'.includes(a.piece)) continue
    const selbst = a.captured && WERT[a.captured] === WERT[a.piece] && b.to === a.to ? { art: a.captured, feld: a.to } : null
    const angeboten = c && b.captured && b.to === a.to && c.to === a.to && WERT[b.piece] === WERT[a.piece] ? { art: b.piece, feld: b.from } : null
    const seine = selbst ?? angeboten
    if (!seine) continue
    const [mein, sein] = [l.s.reichweite.get(a.from), l.g.reichweite.get(seine.feld)]
    if (mein === undefined || sein === undefined) continue
    const gefahr = l.s.angreifer.includes(seine.feld)
    if (sein < mein + 2 && !gefahr) continue
    return {
      art: 'abtausch', ort: seine.feld,
      bedarf: 0.7 + (gefahr ? 0.3 : 0),
      titel: a.piece === seine.art ? `Die ${MEHRZAHL[a.piece]} tauschen` : `${NAME[a.piece]} gegen ${NAME[seine.art]} tauschen`,
      warum: sein >= mein + 2
        ? `${gross(DER[seine.art])} des Gegners auf ${seine.feld} hat ${sein} gute Felder, ${a.piece === 'q' ? 'deine' : 'dein'} ${NAME[a.piece]} auf ${a.from} ${mein === 0 ? 'keins' : `nur ${ZAHL[mein] ?? mein}`}. Nach dem Tausch fehlt ihm die bessere Figur.`
        : `${gross(DER[seine.art])} des Gegners auf ${seine.feld} zielt auf Felder an deinem König. Nach dem Tausch ist ein Angreifer weniger da.`,
      merke: 'Tausch deine schlechten Figuren gegen gute des Gegners, nie umgekehrt.',
      dient: ({ zug, variante }) => (variante === 0 && (zug.lan === a.lan || (angeboten && zug.lan === c.lan)) ? 0.9 : 0),
      schritte: (d) => d.map(zugSchritt),
      felder: [seine.feld],
    }
  }
  return null
}

// ---------- Endspiel ----------

function freibauer(l: Lage): Anlass[] {
  const endspiel = l.p.phase === 'endspiel'
  return l.s.frei.filter((b) => eigeneReihe(b, l.ich) >= (endspiel ? 3 : 4)).map((b): Anlass => {
    const reihe = eigeneReihe(b, l.ich)
    const rest = 8 - reihe
    const vorn = vorFeld(b, l.ich)
    const steht = vorn ? l.spiel.get(vorn) : undefined
    return {
      art: 'freibauer', ort: b[0],
      bedarf: 0.4 + (reihe - 3) * 0.35 + (endspiel ? 0.7 : 0),
      titel: `Den Freibauern auf ${b} nach vorn bringen`,
      warum: `Kein gegnerischer Bauer kann ihn mehr aufhalten, und ${rest === 1 ? 'nur ein Feld trennt' : `noch ${ZAHL[rest] ?? rest} Felder trennen`} ihn von der Umwandlung.${steht && steht.color === l.gegner ? ` Davor steht ${DER[steht.type]} des Gegners.` : ''}`,
      merke: 'Freibauern müssen laufen. Am besten steht ein Turm hinter ihnen.',
      dient: (z) => {
        if (z.zug.piece === 'p') return z.zug.from[0] === b[0] ? 1 : 0
        if (z.zug.piece === 'r' && z.zug.to[0] === b[0] && z.zug.from[0] !== b[0]) return 0.8
        if (vorn && z.zug.piece !== 'k' && zieltNeu(z, vorn, l.ich)) return 0.5
        return z.zug.piece === 'k' && endspiel && abstand(z.zug.to, b) < abstand(z.zug.from, b) ? 0.6 : 0
      },
      schritte: (d) => [...d.slice(0, 3).map(zugSchritt), offen('Bis zur letzten Reihe laufen und umwandeln')],
      felder: [b],
    }
  })
}

const abstand = (a: Square, b: Square) => Math.max(Math.abs(linieVon(a) - linieVon(b)), Math.abs(reiheVon(a) - reiheVon(b)))

function stoppen(l: Lage): Anlass[] {
  const endspiel = l.p.phase === 'endspiel'
  return l.g.frei.filter((b) => eigeneReihe(b, l.gegner) >= 4).map((b): Anlass => {
    const reihe = eigeneReihe(b, l.gegner)
    const vorn = vorFeld(b, l.gegner)
    const blockiert = vorn !== null && l.spiel.get(vorn)?.color === l.ich
    return {
      art: 'stoppen', ort: b[0],
      bedarf: 0.4 + (reihe - 4) * 0.5 + (endspiel ? 0.4 : 0) - (blockiert ? 0.4 : 0),
      titel: `Den Freibauern auf ${b} aufhalten`,
      warum: `Keiner deiner Bauern kann ihn mehr stoppen, und bis zur Umwandlung ${8 - reihe === 1 ? 'fehlt ihm nur noch ein Feld' : `fehlen ihm noch ${ZAHL[8 - reihe]} Felder`}.`,
      merke: 'Stell eine Figur direkt vor den Freibauern. Am besten eignet sich ein Springer.',
      dient: (z) => (z.zug.to === b ? 1.2 : z.zug.to === vorn ? 1 : z.zug.piece !== 'k' && (zieltNeu(z, b, l.ich) || (vorn !== null && zieltNeu(z, vorn, l.ich))) ? 0.7 : z.zug.piece === 'k' && endspiel && abstand(z.zug.to, b) < abstand(z.zug.from, b) ? 0.7 : 0),
      schritte: (d) => [
        ...(blockiert ? [{ text: `Das Feld ${vorn} vor ihm ist besetzt`, erledigt: true }] : []),
        ...d.slice(0, 2).map(zugSchritt),
        offen('Ihn blockieren oder schlagen'),
      ],
      felder: [b],
    }
  })
}

function koenigAktiv(l: Lage): Anlass | null {
  if (l.p.phase !== 'endspiel' || l.p.figuren.some((f) => f.art === 'q' && f.farbe === l.gegner)) return null
  const weit = mitteAbstand(l.s.koenig)
  const ziele = l.g.bauern
  const nah = (f: Square) => Math.min(mitteAbstand(f), ...ziele.map((b) => abstand(f, b)))
  return {
    art: 'koenigaktiv',
    bedarf: 0.7 + (weit > 2 ? 0.7 : 0),
    titel: 'Den König nach vorn bringen',
    warum: `Ohne die gegnerische Dame droht deinem König kaum noch Matt.${weit > 2 ? ` Auf ${l.s.koenig} steht er zu weit weg vom Geschehen.` : ' Er kann jetzt Bauern angreifen und eigene decken.'}`,
    merke: 'Im Endspiel ist der König eine starke Figur. Bring ihn in die Mitte.',
    dient: ({ zug }) => (zug.piece === 'k' && !istRochade(zug) && nah(zug.to) < nah(zug.from) ? 1 : 0),
    schritte: (d) => [...d.slice(0, 2).map(zugSchritt), offen('Gegnerische Bauern angreifen oder eigene begleiten')],
    felder: [l.s.koenig],
  }
}

// ---------- Was sofort drängt ----------

function matt(l: Lage): Anlass | null {
  const n = l.beste.matt
  if (n === undefined || n <= 0) return null
  const san = sanDeutsch(l.haupt[0].zug.san)
  return {
    art: 'matt', bedarf: 100, titel: n === 1 ? 'Matt setzen' : `In ${n} Zügen matt setzen`,
    warum: n === 1 ? `${san} beendet die Partie sofort.` : `Stockfish sieht ein Matt, das der Gegner nicht mehr verhindern kann. Es beginnt mit ${san}.`,
    merke: 'Prüf zuerst jedes Schach. Matt geht vor Materialgewinn.',
    dient: () => 1, schritte: (d) => d.slice(0, 4).map(zugSchritt), felder: [l.g.koenig],
  }
}

function dringendes(l: Lage): Anlass | null {
  const erster = l.haupt[0]
  const sofort = { dient: (z: Spur) => (z.nr === 0 && z.variante === 0 ? 1 : 0), schritte: () => [zugSchritt(erster)] }
  const zurueck = holtZurueck(l.vorzug, erster.zug)
  if (zurueck) {
    return {
      ...sofort, art: 'abwehr', bedarf: 3, titel: 'Das Material zurückholen',
      warum: `Der Gegner hat gerade auf ${l.vorzug!.to} geschlagen. Schlag zurück, damit das Material wieder stimmt.`,
      merke: 'Schlägt der Gegner etwas, prüf zuerst, ob du zurückschlagen kannst.', felder: [l.vorzug!.to],
    }
  }
  const gewinn = materialbilanz(l.spiel.fen(), l.beste.pv, l.ich)
  const haengt = gewinn.wert >= 1 ? beute(l.spiel, l.ich).find((b) => b.feld === erster.zug.to) : undefined
  if (haengt) {
    const ungedeckt = l.spiel.attackers(haengt.feld, l.gegner).length === 0
    return {
      ...sofort, art: 'material', bedarf: 3, titel: `${gross(DEN[haengt.figur])} auf ${haengt.feld} schlagen`,
      warum: `${SEIN[haengt.figur]} ist ${ungedeckt ? 'nicht gedeckt' : 'nicht genug gedeckt'}. Damit gewinnst du ${tauschText(gewinn.arten)}.`,
      merke: 'Schau vor jedem Zug, welche Figuren des Gegners ungedeckt sind.', felder: [haengt.feld],
    }
  }
  if (erster.zug.promotion) {
    return {
      ...sofort, art: 'material', bedarf: 3, titel: `Den Bauern auf ${erster.zug.from} umwandeln`,
      warum: `Auf ${erster.zug.to} wird aus ihm ${erster.zug.promotion === 'q' ? 'eine Dame, die stärkste Figur' : `ein ${NAME[erster.zug.promotion]}`}.`,
      merke: 'Ein Bauer auf der letzten Reihe wird fast immer zur Dame.', felder: [erster.zug.to],
    }
  }
  // Ein Bauer am Ende einer langen Variante ist noch kein Grund, alles andere stehen zu lassen.
  if (gewinn.wert >= 2) {
    return {
      ...sofort, art: 'material', bedarf: 3, titel: `${gross(tauschText(gewinn.arten))} gewinnen`,
      warum: `Mit ${sanDeutsch(erster.zug.san)} beginnt eine Folge, an deren Ende du ${materialText(gewinn.arten)} mehr hast.`,
      merke: 'Rechne Schachs, Schlagzüge und Drohungen bis zum Ende durch.', felder: [], schritte: () => l.haupt.slice(0, 3).map(zugSchritt),
    }
  }
  if (l.spiel.isCheck()) {
    return {
      ...sofort, art: 'abwehr', bedarf: 4, titel: 'Das Schach abwehren', warum: 'Dein König steht im Schach. Darauf musst du sofort reagieren.',
      merke: 'Gegen Schach gibt es drei Wege: wegziehen, dazwischenstellen, schlagen.', felder: [l.s.koenig],
    }
  }
  const b = beute(l.spiel, l.gegner)[0]
  if (b && !beute(erster.nach, l.gegner).some((x) => x.gewinn >= b.gewinn)) {
    const von = l.spiel.attackers(b.feld, l.gegner)
    return {
      ...sofort, art: 'abwehr', bedarf: 2.4 + b.gewinn * 0.15, titel: `${gross(DEN[b.figur])} auf ${b.feld} retten`,
      warum: `${gross(mitArtikel(l.spiel, von.slice(0, 2)))} ${von.length === 1 ? 'greift' : 'greifen'} ${IHN(b.figur)} an, und ${SEIN[b.figur].toLowerCase()} ist ${l.spiel.attackers(b.feld, l.ich).length === 0 ? 'nicht gedeckt' : 'nicht genug gedeckt'}.`,
      merke: 'Frag dich nach jedem Zug des Gegners: Was greift er jetzt an?', felder: [b.feld],
    }
  }
  return null
}

function notfalls(l: Lage): Anlass {
  const weniger = vorsprung(l.spiel.fen(), l.gegner)
  const grund = { dient: () => 1, schritte: () => l.haupt.slice(0, 3).map(zugSchritt) }
  if (gewinnVon(l.beste) < 25) {
    const arten = { p: 0, n: 0, b: 0, r: 0, q: 0 }
    for (const f of weniger.figuren) arten[f as 'p']--
    for (const f of vorsprung(l.spiel.fen(), l.ich).figuren) arten[f as 'p']++
    return {
      ...grund, art: 'halten', bedarf: 0, titel: 'Dagegenhalten und Chancen suchen',
      warum: weniger.wert >= 1 ? `Du hast ${materialText(umgekehrt(arten))} weniger. Halte deine Figuren gedeckt und mach dem Gegner das Leben schwer.` : 'Stockfish sieht den Gegner klar im Vorteil. Halte den König sicher und deine Figuren gedeckt.',
      merke: 'Mit weniger Material: Bauern tauschen, Figuren behalten und Drohungen suchen.',
    }
  }
  return {
    ...grund, art: 'ruhig', bedarf: 0, titel: 'Die Stellung Schritt für Schritt verbessern',
    warum: 'Es gibt gerade kein einzelnes großes Ziel. Dann helfen kleine Verbesserungen.',
    merke: 'Weißt du nicht weiter, such deine schlechteste Figur und stell sie besser.',
  }
}

/** Die nächsten eigenen Züge nach dem ersten, die dem Ziel dienen. */
function wegeAus(l: Lage, a: Anlass): Weg[] {
  return l.haupt.filter((z) => z.nr > 0 && !z.zurueck && a.dient(z) >= 0.5).slice(0, 3).map(({ zug }) => ({ von: zug.from, nach: zug.to }))
}

function lageAus(fen: string, varianten: Analysezeile[], vorzug: Move | null): Lage | null {
  if (!varianten[0]) return null
  const spiel = new Chess(fen)
  const ich = spiel.turn()
  const gegner = andere(ich)
  const p = profil(fen)
  const spuren = spurenAus(fen, varianten, ich, vorzug)
  if (spuren.length === 0) return null
  return {
    spiel, ich, gegner, p, s: p[ich], g: p[gegner], spuren, haupt: spuren.filter((x) => x.variante === 0), beste: varianten[0], vorzug,
    mitDamen: ['w', 'b'].every((f) => p.figuren.some((x) => x.art === 'q' && x.farbe === f)),
  }
}

interface Gewertet { anlass: Anlass; id: string; punkte: number; stuetze: number }

const kennung = (a: Anlass) => (a.ort ? `${a.art}:${a.ort}` : a.art)

function bewerte(l: Lage, bisher: string | null): Gewertet[] {
  const alle = [
    entwicklung(l), koenigSichern(l), zentrum(l), angriff(l), figur(l), oeffnen(l), raum(l), tauschen(l), abtausch(l), koenigAktiv(l),
    ...schwacherBauer(l), ...linie(l), ...aussenposten(l), ...freibauer(l), ...stoppen(l),
  ].filter((a) => a !== null)
  return alle.map((anlass) => {
    const id = kennung(anlass)
    const stuetze = l.spuren.reduce((s, z) => s + z.gewicht * anlass.dient(z), 0)
    const kern = l.haupt.reduce((s, z) => s + z.gewicht * anlass.dient(z), 0)
    return { anlass, id, stuetze: kern, punkte: anlass.bedarf + 1.6 * stuetze + (id === bisher ? TREUE : 0) }
  }).sort((a, b) => b.punkte - a.punkte)
}

function zielAus(l: Lage, a: Anlass): Ziel {
  return {
    id: kennung(a), art: a.art, titel: a.titel, warum: a.warum, merke: a.merke, felder: a.felder ?? [],
    schritte: a.schritte(l.haupt.filter((z) => a.dient(z) > 0)),
  }
}

/**
 * Der Kurs in einer Stellung, in der die lesende Person am Zug ist. `bisher` ist die Kennung des
 * Ziels vor dem letzten Zug: Es bleibt, solange Stockfish es weiter verfolgt.
 */
export function kurs(fen: string, varianten: Analysezeile[], vorzug: Move | null = null, bisher: string | null = null): Kurs | null {
  const l = lageAus(fen, varianten, vorzug)
  if (!l) return null
  const mattziel = matt(l)
  if (mattziel) return { zuerst: null, ziel: zielAus(l, mattziel), danach: null, wege: wegeAus(l, mattziel) }
  const eilig = dringendes(l)
  const ziele = bewerte(l, bisher)
  const verfolgt = ziele.filter((z) => z.stuetze >= MINDESTENS)
  // Drängt gerade etwas anderes, bleibt der alte Plan in Kraft, auch wenn die Variante ihn kaum zeigt.
  const wahl = verfolgt[0]?.anlass ?? (eilig ? ziele.find((z) => z.id === bisher)?.anlass : notfalls(l))
  const naechstes = wahl && verfolgt.find((z) => z.anlass.art !== wahl.art && z.punkte > 1.6 && !(wahl.art === 'entwicklung' && z.anlass.art === 'koenig'))
  return { zuerst: eilig && zielAus(l, eilig), ziel: wahl ? zielAus(l, wahl) : null, danach: naechstes ? naechstes.anlass.titel : null, wege: wahl ? wegeAus(l, wahl) : [] }
}

// ---------- Wohin das führt ----------

/**
 * Was sich in der eigenen Stellung verändert, wenn beide Seiten der Variante folgen. Höchstens drei
 * Punkte. `vorzug` ist der letzte Zug des Gegners: Was er gerade geschlagen hat, zählt nicht als Gewinn.
 */
export function aussicht(fen: string, pv: string[], ich: Color, vorzug: Move | null = null): string[] {
  const folge = folgezuege(fen, pv, 10)
  if (folge.length < 3) return []
  const spiel = new Chess(folge[folge.length - 1].nachher)
  const gegner = andere(ich)
  const [vor, nach] = [profil(fen), profil(spiel.fen())]
  const [s, t] = [vor[ich], nach[ich]]
  const punkte: { gewicht: number; text: string }[] = []
  const dazu = (gewicht: number, text: string) => punkte.push({ gewicht, text })
  if (spiel.isCheckmate()) return [spiel.turn() === ich ? 'Du bist matt' : 'Der Gegner ist matt']

  // Von vor dem letzten Zug aus gezählt: Zurückschlagen gleicht nur aus.
  const zurueck = holtZurueck(vorzug, folge[0].zug)
  const bilanz = zurueck ? materialbilanz(vorzug!.before, [vorzug!.lan, ...pv], ich, folge.length + 1) : materialbilanz(fen, pv, ich, folge.length)
  if (bilanz.wert >= 1) dazu(10, `Du hast ${tauschText(bilanz.arten)} gewonnen`)
  else if (bilanz.wert <= -1) dazu(9, `Du hast ${tauschText(umgekehrt(bilanz.arten))} verloren`)
  if (!s.koenigSicher && t.koenigSicher) dazu(8, 'Dein König steht sicher')
  if (s.daheim.length > 0 && t.daheim.length === 0) dazu(7, 'Alle deine Springer und Läufer sind im Spiel')
  else if (s.daheim.length > t.daheim.length) dazu(6, `${gross(ZAHL[s.daheim.length - t.daheim.length])} ${s.daheim.length - t.daheim.length === 1 ? 'Figur' : 'Figuren'} mehr von dir ${s.daheim.length - t.daheim.length === 1 ? 'ist' : 'sind'} im Spiel`)
  const frei = t.frei.filter((b) => !s.frei.some((x) => x[0] === b[0]) && eigeneReihe(b, ich) >= 4)
  if (frei[0]) dazu(6.5, `Du hast einen Freibauern auf ${frei[0]}`)
  const vorgerueckt = t.frei.find((b) => s.frei.some((x) => x[0] === b[0] && eigeneReihe(b, ich) - eigeneReihe(x, ich) >= 2))
  if (vorgerueckt) dazu(6.4, `Dein Freibauer steht auf ${vorgerueckt}`)
  const schwach = schwacheBauern(nach[gegner]).filter((b) => !schwacheBauern(vor[gegner]).includes(b))
  if (schwach[0]) dazu(5, `Der Gegner hat einen schwachen Bauern auf ${schwach[0]}`)
  const turm = t.aktiveTuerme.find((f) => nach.offeneLinien.includes(f[0]) && !s.aktiveTuerme.some((x) => x[0] === f[0]))
  if (turm) dazu(4.8, `Dein Turm beherrscht die offene ${turm[0]}-Linie`)
  const damen = (p: Profil) => p.figuren.filter((f) => f.art === 'q').length
  if (damen(vor) === 2 && damen(nach) === 0) dazu(4.5, 'Die Damen sind getauscht')
  const jetzt = nach[gegner].angreifer.length
  if (nach.phase !== 'endspiel' && jetzt >= 3 && jetzt > vor[gegner].angreifer.length) dazu(5.5, `${gross(ZAHL[jetzt] ?? `${jetzt}`)} deiner Figuren zielen auf den gegnerischen König`)
  const einfluss = (t.zentrum - nach[gegner].zentrum) - (s.zentrum - vor[gegner].zentrum)
  if (nach.phase !== 'endspiel' && einfluss >= 4) dazu(4, 'Du beherrschst das Zentrum stärker')
  const platz = t.aktivitaet - s.aktivitaet
  if (platz >= 6 && t.reichweite.size >= s.reichweite.size) dazu(3, `Deine Figuren haben ${platz} Felder mehr zur Auswahl`)
  return punkte.sort((a, b) => b.gewicht - a.gewicht).slice(0, 3).map((x) => x.text)
}

// ---------- Für Lernfragen und Strategie-Training ----------

export interface Zielwert {
  ziel: Ziel
  punkte: number
  /** Wie sehr die beste Variante diesem Ziel dient. Unter 0,1 verfolgt Stockfish es nicht. */
  stuetze: number
  /** Dient schon der erste Zug dem Ziel? */
  gleich: boolean
}

/** Alle Ziele der Stellung mit ihrer Unterstützung durch Stockfish, das wichtigste zuerst. */
export function ziele(fen: string, varianten: Analysezeile[]): Zielwert[] {
  const l = lageAus(fen, varianten, null)
  return l ? bewerte(l, null).map((z) => ({ ziel: zielAus(l, z.anlass), punkte: z.punkte, stuetze: z.stuetze, gleich: z.anlass.dient(l.haupt[0]) >= 0.4 })) : []
}
