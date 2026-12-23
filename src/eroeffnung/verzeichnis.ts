// Alle benannten Eröffnungen von der Grundstellung aus, mit Häufigkeit und Bewertung, und dazu die
// üblichen Züge je Stellung zum Erkunden. Daten: Eröffnungsnamen und Partien aus den offenen
// Lichess-Datenbanken (CC0), bewertet mit Stockfish, aufbereitet mit scripts/verzeichnis.mjs.
import { useEffect, useSyncExternalStore } from 'react'
import type { Move } from 'chess.js'
import { kennung, KENNUNG_LAENGE } from './kennung'
import { KURSE, schritte, type Kurs } from './kurse'

export interface Eintrag {
  /** Die Züge ohne Schachzeichen, mit „_“ verbunden, z. B. „e4_c5_Nf3“. */
  id: string
  familie: string
  /** Name ohne die Familie, leer beim Haupteintrag der Familie. */
  variante: string
  /** Voller Name wie im Eröffnungsbuch, z. B. „Sizilianische Verteidigung, Najdorf-Variante“. */
  name: string
  /** Züge in englischer Kurzschreibweise, über den Namen hinaus mit den besten üblichen Zügen fortgesetzt. */
  zuege: string[]
  /** So viele Halbzüge führen zu der Stellung, die den Namen trägt. */
  laenge: number
  partien: number
  /** So viele Punkte holt Weiß im Schnitt, in Prozent. */
  weiss: number
  /** Bewertung der Stellung in Hundertstel Bauern aus Sicht von Weiß. */
  cp: number
}

export interface Familie {
  name: string
  /** Für die Adresse, z. B. „sizilianische-verteidigung“. */
  kurz: string
  /** Der Haupteintrag oder, wenn es keinen gibt, die häufigste Variante. */
  haupt: Eintrag
  /** Alle Einträge, die häufigsten zuerst. */
  eintraege: Eintrag[]
}

export interface Verzeichnis {
  /** So viele Partien wurden ausgewertet. */
  partien: number
  eintraege: Eintrag[]
  familien: Familie[]
  nachId: Map<string, Eintrag>
  /** Der Eintrag zur Kennung der Stellung. So stimmt der Name auch, wenn die Züge in anderer Reihenfolge kamen. */
  nachStellung: Map<string, Eintrag>
}

export type Zeichen = '' | '?!' | '?' | '??'

/** Ein üblicher nächster Zug mit seinem Anteil in Prozent und dem Zeichen, wenn er schwach ist. */
export interface Fortsetzung {
  san: string
  anteil: number
  zeichen: Zeichen
}

type Roh = { partien: number; linien: [name: string, zuege: string, laenge: number, partien: number, weiss: number, cp: number, stellung: string][] }

export const ohneSchach = (san: string) => san.replace(/[+#]/g, '')
export const idAus = (sans: string[]) => sans.map(ohneSchach).join('_')

/** Kleinbuchstaben ohne Umlaute, Akzente und Satzzeichen. So findet die Suche auch „Reti“ und „koenigsindisch“. */
export function einfach(text: string): string {
  return text.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

/** Name einer Familie für die Adresse, z. B. „sizilianische-verteidigung“. */
export const kurzVon = (familie: string) => einfach(familie).replaceAll(' ', '-')

export function baueVerzeichnis({ partien, linien }: Roh): Verzeichnis {
  const eintraege = linien.map(([name, text, laenge, anzahl, weiss, cp]): Eintrag => {
    const zuege = text.split(' ')
    const [familie, ...rest] = name.split('|')
    return { id: idAus(zuege.slice(0, laenge)), familie, variante: rest.join(', '), name: [familie, ...rest].join(', '), zuege, laenge, partien: anzahl, weiss, cp }
  })
  const gruppen = new Map<string, Eintrag[]>()
  for (const e of eintraege) gruppen.set(e.familie, [...(gruppen.get(e.familie) ?? []), e])
  const familien = [...gruppen].map(([name, liste]): Familie => {
    const sortiert = liste.toSorted((a, b) => b.partien - a.partien)
    return { name, kurz: kurzVon(name), haupt: sortiert.find((e) => !e.variante) ?? sortiert[0], eintraege: sortiert }
  }).sort((a, b) => b.eintraege[0].partien - a.eintraege[0].partien)
  return {
    partien, eintraege, familien,
    nachId: new Map(eintraege.map((e) => [e.id, e])),
    nachStellung: new Map(eintraege.map((e, i) => [linien[i][6], e])),
  }
}

interface Stand {
  verzeichnis: Verzeichnis | null
  /** Kennung der Stellung und ihre üblichen Züge als Text. */
  zuege: Map<string, string> | null
  gestoert: boolean
}

let stand: Stand = { verzeichnis: null, zuege: null, gestoert: false }
let laedt: Promise<void> | null = null
const hoerer = new Set<() => void>()

function melde(neu: Stand) {
  stand = neu
  for (const f of hoerer) f()
}

/** Lädt beides nach, damit die App schnell startet. Nach einem Fehler darf der nächste Aufruf es wieder versuchen. */
export function ladeVerzeichnis(): Promise<void> {
  laedt ??= Promise.all([import('./verzeichnis.json'), import('./zuege.json')]).then(([v, z]) => {
    melde({
      verzeichnis: baueVerzeichnis(v.default as unknown as Roh),
      zuege: new Map((z.default as string[]).map((x) => [x.slice(0, KENNUNG_LAENGE), x.slice(KENNUNG_LAENGE)])),
      gestoert: false,
    })
  }).catch(() => {
    laedt = null
    melde({ ...stand, gestoert: true })
  })
  return laedt
}

export function useVerzeichnis(): Stand {
  useEffect(() => { void ladeVerzeichnis() }, [])
  return useSyncExternalStore((f) => { hoerer.add(f); return () => hoerer.delete(f) }, () => stand)
}

/** Die üblichen Züge in dieser Stellung, die häufigsten zuerst. Leer, wenn zu wenige Partien sie erreicht haben. */
export function fortsetzungen(fen: string): Fortsetzung[] {
  const text = stand.zuege?.get(kennung(fen))
  if (!text) return []
  return text.split('|').map((x) => {
    const [san, anteil, zeichen = ''] = x.split(' ')
    return { san, anteil: Number(anteil), zeichen: zeichen as Zeichen }
  })
}

/** Der eine gute Zug, wenn alle anderen üblichen Züge schwach sind. Sonst gibt es mehrere gute, und keiner ragt heraus. */
export function einzigGuter(zuege: Fortsetzung[]): string | null {
  const gut = zuege.filter((z) => z.zeichen === '')
  return gut.length === 1 && zuege.length > 1 ? gut[0].san : null
}

/** Die Seite, die sich für diese Eröffnung entscheidet: Sie spielt den letzten Zug, der zum Namen gehört. */
export const seiteVon = (e: Eintrag): 'w' | 'b' => (e.laenge % 2 === 1 ? 'w' : 'b')

/** Ab so vielen Hundertstelbauern Nachteil gehört zu einer Eröffnung ein ehrlicher Hinweis. */
const RISKANT = 130
const nachteil = (e: Eintrag) => (seiteVon(e) === 'w' ? -e.cp : e.cp)
export const istRiskant = (e: Eintrag) => nachteil(e) >= RISKANT

/** Von dieser Seite lohnt sich das Lernen: bei einer riskanten Eröffnung von der, die sie widerlegt. */
export const lernSeite = (e: Eintrag): 'w' | 'b' => (istRiskant(e) === (seiteVon(e) === 'w') ? 'b' : 'w')

/** Was zu einer riskanten Eröffnung zu sagen ist, wenn man sie mit dieser Farbe übt. */
export function risiko(e: Eintrag, farbe: 'w' | 'b'): string | null {
  if (!istRiskant(e)) return null
  const bauern = (nachteil(e) / 100).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return `Stockfish sieht ${seiteVon(e) === 'w' ? 'Weiß' : 'Schwarz'} hier etwa ${bauern} Bauern im Nachteil. ${farbe === seiteVon(e) ? 'Als Überraschung geht das, als feste Wahl ist es zu riskant.' : 'Hier lernst du, wie du das ausnutzt.'}`
}

/** Die genaueste Eröffnung, durch die diese Züge gegangen sind, und nach wie vielen Halbzügen sie erreicht war. */
export function eintragDer(v: Verzeichnis, zuege: Move[]): { e: Eintrag; nach: number } | null {
  for (let n = zuege.length; n > 0; n--) {
    const e = v.nachStellung.get(kennung(zuege[n - 1].after))
    if (e) return { e, nach: n }
  }
  return null
}

/** Die Kursvariante, die diese Züge am weitesten mitgeht. Weicht sie vorher ab, gehört sie nicht dazu. */
export function kursZu(e: Eintrag): { kurs: Kurs; linie: number } | null {
  const ziel = e.zuege.slice(0, e.laenge).map(ohneSchach)
  // Ein Name nach ein oder zwei Zügen passt auf viele Kurse. Da hilft der Verweis nicht.
  if (ziel.length < 3) return null
  for (const kurs of KURSE) {
    for (let linie = 0; linie < kurs.linien.length; linie++) {
      const sans = schritte(kurs, linie)
      if (sans.length >= ziel.length && ziel.every((z, i) => ohneSchach(sans[i][0]) === z)) return { kurs, linie }
    }
  }
  return null
}

/** Englische Namen, unter denen viele die Eröffnungen von anderen Seiten kennen. */
const ENGLISCH: Record<string, string> = {
  'ruy lopez': 'spanische partie', 'spanish': 'spanische partie', 'italian': 'italienische partie', 'fried liver': 'fegatello', 'two knights': 'zweispringer',
  'four knights': 'vierspringer', 'three knights': 'dreispringer', 'scotch': 'schottische', 'vienna': 'wiener', 'petrov': 'russische', 'petroff': 'russische',
  'bishops opening': 'laeuferspiel', 'kings gambit': 'koenigsgambit', 'queens gambit': 'damengambit', 'danish': 'nordisches', 'center game': 'mittelgambit',
  'sicilian': 'sizilianische', 'dragon': 'drachen', 'smith morra': 'morra', 'french': 'franzoesische', 'exchange': 'abtausch', 'advance': 'vorstoss',
  'scandinavian': 'skandinavische', 'alekhine': 'aljechin', 'modern defense': 'moderne verteidigung', 'kings indian': 'koenigsindische', 'queens indian': 'damenindische',
  'nimzo indian': 'nimzowitsch indische', 'nimzo': 'nimzowitsch', 'bogo indian': 'bogoljubow', 'catalan': 'katalanische', 'dutch': 'hollaendische', 'english': 'englische',
  'semi slav': 'halbslawische', 'slav': 'slawische', 'benko': 'wolga', 'budapest': 'budapester', 'london system': 'londoner system', 'grunfeld': 'gruenfeld',
  'polish': 'orang utan', 'hungarian': 'ungarische', 'old indian': 'altindische', 'hippo': 'nilpferd', 'accelerated': 'beschleunigt', 'gambit accepted': 'angenommenes', 'gambit declined': 'abgelehntes',
}

const FIGUR: Record<string, string> = { s: 'N', l: 'B', t: 'R', d: 'Q', n: 'N', r: 'R', q: 'Q', k: 'K' }

/** Eine eingetippte Zugfolge wie „1. e4 c5 2. Sf3“ in englischer Kurzschreibweise, sonst null. */
export function alsZugfolge(text: string): string[] | null {
  const teile = text.replace(/\d+\s*\.+/g, ' ').replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O').split(/\s+/).filter(Boolean)
  const zuege = teile.map((t) => {
    const z = ohneSchach(t)
    if (/^o-o(-o)?$/i.test(z)) return z.toUpperCase()
    if (/^[a-h][1-8]$/i.test(z)) return z.toLowerCase()
    // „dxe5“ schlägt mit dem Bauern, „Dxe5“ mit der Dame.
    if (/^[a-h]x[a-h][1-8]$/.test(z)) return z
    const m = z.match(/^([SLTDKNRQ])([a-h]?[1-8]?x?[a-h][1-8])$/i) ?? z.match(/^(B)([a-h]?[1-8]?x[a-h][1-8]|[a-h][1-8])$/)
    return m ? (m[1] === 'B' ? 'B' : FIGUR[m[1].toLowerCase()]) + m[2].toLowerCase() : null
  })
  return zuege.length > 0 && zuege.every((z) => z !== null) ? zuege : null
}

/** Suchtext ohne Umlaute und mit deutschen statt englischen Namen. */
export function suchtext(text: string): string {
  let gesucht = einfach(text)
  for (const [en, de] of Object.entries(ENGLISCH)) {
    if (new RegExp(`(^| )${en}( |$)`).test(gesucht)) gesucht = gesucht.replace(en, de)
  }
  return gesucht
}

/** Findet Eröffnungen nach Namen oder nach den ersten Zügen, die passendsten zuerst. */
export function suche(v: Verzeichnis, text: string): Eintrag[] {
  const zuege = alsZugfolge(text)
  if (zuege) {
    const anfang = idAus(zuege)
    return v.eintraege.filter((e) => e.id === anfang || e.id.startsWith(`${anfang}_`)).sort((a, b) => a.laenge - b.laenge || b.partien - a.partien)
  }
  const gesucht = suchtext(text)
  if (!gesucht) return []
  const worte = gesucht.split(' ')
  const rang = (e: Eintrag) => {
    const name = einfach(e.name)
    if (!worte.every((w) => name.includes(w))) return 0
    if (einfach(e.familie).startsWith(gesucht)) return e.variante ? 3 : 4
    return einfach(e.variante).startsWith(gesucht) || ` ${name}`.includes(` ${gesucht}`) ? 2 : 1
  }
  return v.eintraege.map((e) => ({ e, r: rang(e) })).filter((x) => x.r > 0).sort((a, b) => b.r - a.r || b.e.partien - a.e.partien).map((x) => x.e)
}
