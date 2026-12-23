// Was ein Zug für das Ziel des Plans tut. Damit beginnt die Begründung nicht mit irgendeiner Wirkung,
// sondern mit der, auf die es gerade ankommt. Auch hier gilt nur, was sich auf dem Brett nachzählen lässt.
import { Chess, type Move, type Square } from 'chess.js'
import type { Fakt, FaktArt } from './fakten'
import { andere, eigeneReihe, feldAus, koenigszone, linieVon, profil, reiheVon } from './profil'
import { DEM, DEN, liste } from './sprache'
import type { Ziel, ZielArt } from './strategie'

/** Wichtiger als alles außer Materialgewinn, Gabel, Opfer und Matt. */
const GEWICHT = 69

interface Lage { zug: Move; vor: Chess; nach: Chess; feld: Square }
interface Bezug { art: FaktArt; text: string; feld?: string; /** Fakten, die dasselbe ungenauer sagen. */ statt?: FaktArt[] }

const abstand = (a: Square, b: Square) => Math.max(Math.abs(linieVon(a) - linieVon(b)), Math.abs(reiheVon(a) - reiheVon(b)))

/** Greift die Figur nach dem Zug ein Feld an, das sie vorher nicht angegriffen hat? */
const zieltNeu = ({ zug, vor, nach }: Lage, feld: Square) => nach.attackers(feld, zug.color).includes(zug.to) && !vor.attackers(feld, zug.color).includes(zug.from)

/** Das Feld vor einem Bauern. */
const davor = (bauer: Square, farbe: 'w' | 'b') => feldAus(linieVon(bauer), reiheVon(bauer) + (farbe === 'w' ? 1 : -1))

const REGELN: Partial<Record<ZielArt, (l: Lage, ziel: Ziel) => Bezug | null>> = {
  angriff: (l) => {
    const { zug, nach, feld: koenig } = l
    if (zug.piece === 'k' || zug.piece === 'p' || nach.isCheck()) return null
    const neu = koenigszone(koenig, andere(zug.color)).filter((f) => f !== koenig && nach.get(f)?.color !== zug.color && zieltNeu(l, f))
    const nah = neu.filter((f) => abstand(f, koenig) === 1)
    const felder = (nah.length > 0 ? nah : neu).slice(0, 2)
    if (felder.length === 0) return null
    return { art: 'koenigsangriff', text: `zielt auf ${liste(felder)} ${nah.length > 0 ? 'neben' : 'nahe'} dem gegnerischen König`, feld: felder.length === 1 ? felder[0] : undefined }
  },
  schwach: (l) => {
    const { zug, feld } = l
    if (zug.to === feld || zug.piece === 'k') return null
    if (zieltNeu(l, feld)) return { art: 'angriff', text: `greift den schwachen Bauern auf ${feld} an`, feld }
    if (zug.to === davor(feld, andere(zug.color)) && !zug.captured) return { art: 'druck', text: `hält den schwachen Bauern auf ${feld} fest`, feld }
    return 'rq'.includes(zug.piece) && zug.to[0] === feld[0] && zug.from[0] !== feld[0] ? { art: 'druck', text: `verstärkt den Druck auf den schwachen Bauern auf ${feld}`, feld } : null
  },
  linie: ({ zug, feld }) => {
    if (zug.piece !== 'r' && zug.piece !== 'q') return null
    const x = feld[0]
    if (zug.piece === 'r' && zug.from[0] === x && zug.to[0] === x && eigeneReihe(zug.to, zug.color) >= 5) return { art: 'linie', text: `dringt mit dem Turm auf der ${x}-Linie vor` }
    return zug.piece === 'q' && zug.to[0] === x && zug.from[0] !== x ? { art: 'linie', text: `stellt die Dame auf die ${x}-Linie` } : null
  },
  aussenposten: ({ zug, feld }) => {
    if (zug.piece !== 'n') return null
    if (zug.to === feld) return { art: 'aussenposten', text: `stellt den Springer auf den Außenposten ${feld}`, statt: ['zentrum'] }
    return { art: 'unterwegs', text: `bringt den Springer auf den Weg nach ${feld}` }
  },
  figur: ({ zug, feld }) => {
    if (zug.from !== feld) return null
    const vorher = profil(zug.before)[zug.color].reichweite.get(zug.from)
    const nachher = profil(zug.after)[zug.color].reichweite.get(zug.to)
    if (vorher === undefined || nachher === undefined || nachher <= vorher) return null
    return { art: 'mobilitaet', text: `gibt ${DEM[zug.piece]} mehr gute Felder (${nachher} statt ${vorher})` }
  },
  oeffnen: (l, ziel) => {
    const { zug, feld } = l
    const hebel = ziel.id.split(':')[1]
    if (zug.piece === 'p') return zieltNeu(l, feld) ? { art: 'angriff', text: `greift den Bauern auf ${feld} an`, feld, statt: ['opfer'] } : null
    return zug.piece === 'r' && zug.to[0] === hebel[0] ? { art: 'vorbereitet', text: `bereitet den Vorstoß nach ${hebel} vor` } : null
  },
  freibauer: (l) => {
    const { zug, feld } = l
    const vorn = davor(feld, zug.color)
    if (zug.piece === 'p') return null
    if (zug.piece === 'r' && zug.to[0] === feld[0] && zug.from[0] !== feld[0]) {
      const dahinter = eigeneReihe(zug.to, zug.color) < eigeneReihe(feld, zug.color)
      return { art: 'freibauer', text: dahinter ? `stellt den Turm hinter den Freibauern auf ${feld}` : `stellt den Turm vor den Freibauern auf ${feld}`, statt: ['linie'] }
    }
    if (zug.piece === 'k') return abstand(zug.to, feld) < abstand(zug.from, feld) ? { art: 'koenig', text: `bringt den König zum Freibauern auf ${feld}` } : null
    return vorn && zieltNeu(l, vorn) ? { art: 'freibauer', text: `kämpft um das Feld ${vorn} vor dem Freibauern`, feld: vorn } : null
  },
  stoppen: (l) => {
    const { zug, feld } = l
    const vorn = davor(feld, andere(zug.color))
    if (zug.to === feld) return null
    if (zug.to === vorn) return { art: 'abwehr', text: `stellt ${DEN[zug.piece]} direkt vor den Freibauern auf ${feld}` }
    if (zug.piece === 'k') return abstand(zug.to, feld) < abstand(zug.from, feld) ? { art: 'koenig', text: `bringt den König näher an den Freibauern auf ${feld}` } : null
    if (zieltNeu(l, feld)) return { art: 'angriff', text: `greift den Freibauern auf ${feld} an`, feld }
    return vorn && zieltNeu(l, vorn) ? { art: 'abwehr', text: `bewacht das Feld ${vorn} vor dem Freibauern`, feld: vorn } : null
  },
  koenigaktiv: ({ zug, nach }) => {
    if (zug.piece !== 'k') return null
    const bauer = nach.board().flat().find((f) => f?.type === 'p' && f.color !== zug.color && abstand(zug.to, f.square) < abstand(zug.from, f.square) && abstand(zug.to, f.square) <= 2)
    return bauer ? { art: 'koenig', text: `bringt den König an den Bauern auf ${bauer.square} heran`, feld: bauer.square } : null
  },
}

const eine = (...arten: FaktArt[]) => (f: Fakt) => arten.includes(f.art)

/** Fakten, die den Bezug zum Ziel schon von sich aus nennen. */
const NENNT: Partial<Record<ZielArt, (f: Fakt, ziel: Ziel) => boolean>> = {
  entwicklung: eine('entwicklung', 'rochade', 'oeffnet', 'fianchetto'),
  koenig: eine('rochade', 'rochadeweg'),
  zentrum: eine('zentrum'),
  angriff: eine('schach', 'mattdrohung', 'sturm', 'koenigsangriff'),
  schwach: (f, z) => ['gewinnt', 'tausch', 'zurueck', 'angriff', 'zentrum'].includes(f.art) && f.text.includes(` ${z.felder[0]}`),
  linie: (f, z) => f.art === 'linie' && (f.text.includes(`${z.felder[0][0]}-Linie`) || f.text.endsWith('Reihe ein')),
  aussenposten: eine('aussenposten'),
  figur: eine('unterwegs', 'mobilitaet'),
  oeffnen: (f, z) => ['tausch', 'angriff', 'zentrum'].includes(f.art) && f.text.includes(` ${z.felder[0]}`),
  raum: eine('raum'),
  freibauer: eine('freibauer', 'umwandlung'),
  stoppen: (f, z) => ['gewinnt', 'tausch', 'zurueck', 'opfer'].includes(f.art) && f.text.includes(` ${z.felder[0]}`),
  koenigaktiv: eine('koenig'),
  tauschen: eine('tausch'),
  abtausch: eine('tausch'),
}

/**
 * Stellt nach vorn, was der Zug für das Ziel tut. `genannt` ist falsch, wenn er etwas anderes
 * erledigt: Dann gehört der Hinweis dazu, womit der Plan weitergeht.
 */
export function mitZiel(fakten: Fakt[], zug: Move, ziel: Ziel): { fakten: Fakt[]; genannt: boolean } {
  const lage: Lage = { zug, vor: new Chess(zug.before), nach: new Chess(zug.after), feld: ziel.felder[0] }
  const eigener = lage.feld ? REGELN[ziel.art]?.(lage, ziel) : null
  const nennt = NENNT[ziel.art]
  if (!eigener && !(nennt && fakten.some((f) => nennt(f, ziel)))) return { fakten, genannt: false }
  const rest = fakten.filter((f) => f.art !== 'ruhig' && !(eigener && (f.art === eigener.art || eigener.statt?.includes(f.art) || (eigener.feld && f.feld === eigener.feld))))
  const vorn = eigener ? [{ art: eigener.art, gewicht: GEWICHT, text: eigener.text, ...(eigener.feld ? { feld: eigener.feld } : {}) }] : []
  const gehoben = rest.map((f) => (!eigener && nennt?.(f, ziel) ? { ...f, gewicht: Math.max(f.gewicht, GEWICHT) } : f))
  return { fakten: [...vorn, ...gehoben].sort((a, b) => b.gewicht - a.gewicht), genannt: true }
}
