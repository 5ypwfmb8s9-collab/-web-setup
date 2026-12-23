// Was Claude gefragt wird: Anweisung, Daten aus Stellung und Stockfish, Antwortform und Prüfung.
import { Chess, DEFAULT_POSITION, type Color, type Move, type PieceSymbol } from 'chess.js'
import { besterZug, type Absicht } from '../coach/bester'
import { SCHLECHT, type Zugurteil } from '../coach/einstufung'
import { zugFakten } from '../coach/fakten'
import { beute, materialbilanz, tauschText, umgekehrt } from '../coach/material'
import { nachteile } from '../coach/nachteile'
import type { Niveau } from '../coach/niveau'
import { aussicht, type Kurs } from '../coach/strategie'
import { KATEGORIEN } from '../coach/kategorien'
import { folgezuege, plan, type Folgezug } from '../coach/folge'
import { gewinnVon } from '../engine/gewinn'
import { sanDeutsch, uciVon } from '../game/notation'
import type { Idee, Ideen } from '../partie/ideen'
import { loeserFarbe, type Raetsel } from '../taktik/aufgaben'
import { THEMEN, motive } from '../taktik/themen'
import type { Anfrage } from './claude'
import { aufstellung, merkmale } from './lage'
import { pruefer, saeubere, type Grundlage } from './pruefung'

export interface Auftrag<T> {
  /** Gleiche Kennung bedeutet gleiche Frage. So wird nichts zweimal bezahlt. */
  id: string
  bau: () => Anfrage & {
    /** Übernimmt aus der Antwort alles, was vollständig ist und die Faktenprüfung besteht. */
    lies: (roh: Record<string, unknown>) => { text: T; verworfen: string[] }
  }
}

/** Erklärung zu einem gespielten Zug und der Antwort darauf. */
export interface ZugText { urteil?: string; besser?: string; gegner?: string; merksatz?: string }
/** Erklärung zu den nächsten Zügen. Die Nummern zählen ab 0. */
export interface PlanText { plan?: string; bester?: string; zuege: Record<number, string>; andere: Record<number, string>; achtung?: string }
/** Erklärung zu einer gelösten Aufgabe. */
export interface AufgabenText { idee?: string; zuege: Record<number, string>; versuch?: string; merksatz?: string }

const GRUND = `Du bist Schachtrainer in einer deutschen Lern-App. Vor dir sitzt jemand, der besser werden will. Wie viel Erfahrung die Person hat, steht am Anfang der Daten. Nach deiner Erklärung soll sie verstehen, welche Idee hinter einem Zug steckt, und beim nächsten Mal selbst darauf kommen.

Die App zeigt deinen Text in einem kleinen Feld unter dem Brett. Deshalb zählt jeder Satz: Nenne den wichtigsten Grund zuerst, konkret mit Figuren und Feldern. Lass weg, was auf jede beliebige Stellung passen würde. Sprich die Person mit „du“ an und schreib kurze, einfache Sätze in normaler Sprache, ohne Aufzählungen und ohne Fettschrift. Brauchst du einen Fachbegriff, erkläre ihn in ein paar Worten mit. Lobe nur, wenn der Zug es verdient, und dann mit dem Grund.

Deine Grundlage sind allein die Daten in der Nachricht. Sie stammen vom Schachprogramm Stockfish und aus einer genauen Berechnung der Stellung. Die App vergleicht jeden deiner Sätze mit der Stellung und zeigt keinen an, der eine falsche Angabe enthält. Daraus folgt:
- Nenne nur Züge, die in den Daten stehen, und schreib sie in derselben deutschen Kurzschrift (K, D, T, L, S).
- Schreibst du, dass eine Figur auf einem Feld steht, muss das zu einer Stellung in den Daten passen. Achte darauf, wem sie gehört: „dein“ ist der Spieler, „gegnerisch“ der Gegner.
- Matt, Gabel, Fesselung, Spieß, Abzug, Opfer, Freibauer und Materialgewinn nennst du nur, wenn die Daten sie nennen.
- Prozentwerte übernimmst du unverändert oder lässt sie weg.
- Nennen die Daten ein berechnetes Ziel, richte deine Erklärung danach aus. Erfinde keinen anderen Plan.
- Reichen die Daten für einen taktischen Grund nicht aus, erkläre den Zug mit dem, was sicher zu sehen ist: Entwicklung, Zentrum, Königssicherheit, gedeckte und angegriffene Figuren, offene Wege.`

const ZUG_AUFGABE = `Der Spieler hat gerade gezogen. Erkläre seinen Zug und die Antwort des Gegners. Die App zeigt den Zug und seine Einstufung schon als Überschrift, wiederhole beides nicht.
- urteil: Warum war der Zug gut oder schwach? Bei einem schwachen Zug: Was hat der Spieler übersehen, und was bekommt der Gegner dafür? Zwei bis drei Sätze, zusammen höchstens 45 Wörter.
- besser: Was der bessere Zug erreicht und der gespielte nicht. Ein bis zwei Sätze, höchstens 30 Wörter. null, wenn die Daten keinen besseren Zug nennen.
- gegner: Was der Gegner mit seiner Antwort vorhat. Ein Satz, höchstens 25 Wörter. null, wenn es noch keine Antwort gibt.
- merksatz: Eine Regel, die sich an dieser Stellung zeigt und in anderen Partien hilft. Ein Satz, höchstens 18 Wörter.`

const PLAN_AUFGABE = `Der Spieler ist am Zug und möchte wissen, wie es weitergeht. Erkläre ihm die Idee von Stockfish so, dass er sie nachspielen und verstehen kann.
- plan: Wohin es strategisch geht: das berechnete Ziel, was in dieser Stellung dafür spricht und wie die nächsten Züge dorthin führen. Zwei Sätze, höchstens 40 Wörter.
- bester: Warum der erste Zug der beste ist: was er erreicht und was die anderen Ideen nicht schaffen. Ein bis zwei Sätze, höchstens 35 Wörter.
- zuege: Zu jedem Zug der besten Fortsetzung die Idee dahinter, auch zu den Zügen des Gegners. Genau ein Eintrag je Zug, in derselben Reihenfolge und mit derselben Nummer wie in den Daten. Ein Satz, höchstens 16 Wörter. Der Zug selbst steht schon daneben, wiederhole ihn nicht.
- andere: Zu jeder anderen Idee, was sie vorhat und worin sie sich von der besten unterscheidet. Ein Satz, höchstens 25 Wörter, mit der Nummer aus den Daten. Leer, wenn die Daten keine andere Idee nennen.
- achtung: Worauf der Spieler in dieser Stellung aufpassen muss. Ein Satz, höchstens 20 Wörter. null, wenn die Daten keine Gefahr zeigen.`

const AUFGABE_AUFGABE = `Der Spieler hat eine Taktikaufgabe beendet. Erkläre ihm, warum die Lösung funktioniert.
- idee: Welche Schwäche der Stellung die Lösung ausnutzt und warum der Gegner sich nicht wehren kann. Zwei bis drei Sätze, zusammen höchstens 45 Wörter.
- zuege: Zu jedem Zug der Lösung die Idee dahinter, auch zu den Zügen des Gegners. Genau ein Eintrag je Zug, in derselben Reihenfolge und mit derselben Nummer wie in den Daten. Ein Satz, höchstens 16 Wörter. Der Zug selbst steht schon daneben, wiederhole ihn nicht.
- versuch: Warum der falsche Versuch nicht reicht. Ein Satz, höchstens 25 Wörter. null, wenn die Daten keinen nennen.
- merksatz: Woran man in eigenen Partien erkennt, dass so eine Kombination möglich ist. Ein Satz, höchstens 20 Wörter.`

const satz = { type: 'string' }
const satzOderNichts = { anyOf: [{ type: 'string' }, { type: 'null' }] }
const objekt = (felder: Record<string, unknown>) => ({ type: 'object', properties: felder, required: Object.keys(felder), additionalProperties: false })
const nummeriert = { type: 'array', items: objekt({ nr: { type: 'integer' }, text: satz }) }

const ZUG_SCHEMA = objekt({ urteil: satz, besser: satzOderNichts, gegner: satzOderNichts, merksatz: satz })
const PLAN_SCHEMA = objekt({ plan: satz, bester: satz, zuege: nummeriert, andere: nummeriert, achtung: satzOderNichts })
const AUFGABE_SCHEMA = objekt({ idee: satz, zuege: nummeriert, versuch: satzOderNichts, merksatz: satz })

// ---------- Daten ----------

/** Sammelt beim Schreiben der Daten alles, was die Prüfung später erlaubt. */
class Akte {
  zeilen: string[] = []
  private stellungen: string[] = []
  private zuege: Move[] = []
  private matt = new Set<number>()
  private prozente = new Set<number>()
  private beute = new Set<PieceSymbol>()
  private ich: Color

  constructor(ich: Color) {
    this.ich = ich
  }

  schreibe(...zeilen: (string | null | undefined | false)[]) {
    for (const z of zeilen) if (z || z === '') this.zeilen.push(z)
  }

  prozent(wert: number): string {
    const n = Math.round(wert)
    this.prozente.add(n)
    this.prozente.add(100 - n)
    return `${n} Prozent`
  }

  mattIn(n: number): number {
    this.matt.add(n)
    return n
  }

  /** Schreibt fertige Sätze des eigenen Coachs. Ihre Prozentwerte darf Claude übernehmen. */
  saetze(titel: string, ...texte: (string | null | undefined | false)[]) {
    const da = texte.filter((t): t is string => Boolean(t))
    if (da.length === 0) return
    for (const [, a, b] of da.join(' ').matchAll(/(\d+)(?: statt (\d+))? Prozent/g)) for (const n of [a, b]) if (n) this.prozente.add(Number(n))
    this.schreibe(`${titel}: ${da.join(' ')}`)
  }

  /** Ein Zug, der nicht gespielt wurde, aber genannt werden darf. */
  erlaube(zug: Move) {
    this.zuege.push(zug)
    this.stellungen.push(zug.before, zug.after)
  }

  stellung(fen: string, titel: string) {
    this.stellungen.push(fen)
    const spiel = new Chess(fen)
    this.schreibe('', `${titel}:`, `Weiß: ${aufstellung(spiel, 'w')}`, `Schwarz: ${aufstellung(spiel, 'b')}`, ...merkmale(spiel, this.ich).map((m) => `- ${m}`))
    for (const f of ['w', 'b'] as const) for (const b of beute(spiel, f)) this.beute.add(b.figur)
    if (spiel.isCheckmate()) this.matt.add(1)
  }

  /** Was ein Zug bewirkt, als Stichpunkte. */
  wirkung(zug: Move, davor: Move | null | undefined, anzahl: number): string {
    this.zuege.push(zug)
    this.stellungen.push(zug.before, zug.after)
    if (zug.san.endsWith('#')) this.matt.add(1)
    return zugFakten(new Chess(zug.before), zug, davor).slice(0, anzahl).map((f) => f.text).join('; ')
  }

  /** Nummerierte Zugfolge mit Wirkung und Materialbilanz. */
  folge(folge: Folgezug[], davor: Move | null | undefined, anzahl = 10) {
    const teil = folge.slice(0, anzahl)
    teil.forEach((f, i) => {
      this.schreibe(`${i + 1}. ${f.farbe === this.ich ? 'Spieler' : 'Gegner'}: ${sanDeutsch(f.san)} (${this.wirkung(f.zug, i > 0 ? teil[i - 1].zug : davor, 3)})`)
    })
    if (teil.length === 0) return
    const bilanz = materialbilanz(teil[0].vorher, teil.map((f) => f.uci), this.ich)
    if (bilanz.wert === 0) this.schreibe('Material am Ende dieser Folge: unverändert.')
    else {
      const gewinnt = bilanz.wert > 0
      this.schreibe(`Material am Ende dieser Folge: Der ${gewinnt ? 'Spieler' : 'Gegner'} gewinnt ${tauschText(gewinnt ? bilanz.arten : umgekehrt(bilanz.arten))}.`)
      for (const [art, n] of Object.entries(bilanz.arten)) if (n !== 0) this.beute.add(art as PieceSymbol)
      for (const f of teil) if (f.zug.captured) this.beute.add(f.zug.captured)
    }
  }

  get daten(): string {
    return this.zeilen.join('\n').trim()
  }

  get grundlage(): Grundlage {
    return {
      daten: this.daten, ich: this.ich, stellungen: [...new Set(this.stellungen)], zuege: this.zuege,
      matt: [...this.matt], prozente: [...this.prozente], beute: [...this.beute],
    }
  }
}

/** Für wen der Text ist. */
const LESER: Record<Niveau, string> = {
  einfach: 'Erfahrung des Spielers: steht am Anfang. Vermeide Fachwörter oder erkläre sie in ein paar Worten mit.',
  mittel: 'Erfahrung des Spielers: kennt Fachwörter wie Gabel, Fesselung und Freibauer, übersieht aber noch oft etwas.',
  stark: 'Erfahrung des Spielers: spielt regelmäßig und kennt die Fachwörter. Nenne den genauen Grund ohne Grundlagen.',
}

function kopfzeile(ich: Color, niveau: Niveau): string {
  return `${LESER[niveau]}\nDer Spieler hat ${ich === 'w' ? 'Weiß' : 'Schwarz'}, der Gegner ${ich === 'w' ? 'Schwarz' : 'Weiß'}.`
}

/** Das Ziel, das der eigene Coach aus den Varianten von Stockfish berechnet hat. */
function zielZeilen(akte: Akte, titel: string, kurs: Kurs | null | undefined) {
  if (!kurs) return
  akte.saetze(`${titel}, zuerst`, kurs.zuerst && `${kurs.zuerst.titel}. ${kurs.zuerst.warum}`)
  akte.saetze(titel, kurs.ziel && `${kurs.ziel.titel}. ${kurs.ziel.warum}`)
  for (const s of kurs.ziel?.schritte ?? []) akte.schreibe(`- Schritt${s.erledigt ? ' (schon geschafft)' : ''}: ${s.text}`)
  akte.saetze('Danach', kurs.danach)
}

/** Die letzten Züge der Partie. Beginnt die Liste nicht am Anfang, stammt die Stellung aus dem Training. */
function verlauf(zuege: Move[], anzahl = 16): string {
  if (zuege.length > 0 && zuege[0].before !== DEFAULT_POSITION) return 'Die Stellung stammt aus einer fremden Partie und dient zum Üben.'
  const ab = Math.max(0, zuege.length - anzahl)
  const teile = zuege.slice(ab).map((z, i) => {
    const n = ab + i
    const nummer = n % 2 === 0 ? `${n / 2 + 1}. ` : i === 0 ? `${(n - 1) / 2 + 1}… ` : ''
    return nummer + sanDeutsch(z.san)
  })
  return `${ab > 0 ? 'Letzte Züge' : 'Züge bisher'}: ${teile.join(' ')}`
}

function mattSatz(akte: Akte, matt: number | null, wann: string): string | null {
  if (matt === null || matt === 0) return null
  return `${wann} kann der ${matt > 0 ? 'Spieler' : 'Gegner'} in ${akte.mattIn(Math.abs(matt))} Zügen matt setzen.`
}

// ---------- Antwort lesen ----------

function leser(g: Grundlage, roh: Record<string, unknown>) {
  const pruefe = pruefer(g)
  const verworfen: string[] = []
  const nimm = (wert: unknown, wo: string): string | undefined => {
    if (typeof wert !== 'string') return undefined
    const text = saeubere(wert)
    if (!text) return undefined
    const fehler = pruefe(text)
    if (!fehler) return text
    verworfen.push(`${wo}: ${fehler}`)
    return undefined
  }
  const nummern = (wert: unknown, wo: string, erste: number): Record<number, string> => {
    const ergebnis: Record<number, string> = {}
    for (const e of Array.isArray(wert) ? (wert as { nr?: unknown; text?: unknown }[]) : []) {
      const text = typeof e?.nr === 'number' ? nimm(e.text, `${wo} ${e.nr}`) : undefined
      if (text) ergebnis[(e.nr as number) - erste] = text
    }
    return ergebnis
  }
  return { verworfen, satz: (name: string) => nimm(roh[name], name), nummern: (name: string, erste: number) => nummern(roh[name], name, erste) }
}

// ---------- Die drei Aufträge ----------

/** Erklärt den Zug mit der Nummer `index` und, falls schon gespielt, die Antwort darauf. */
export function zugAuftrag({ zuege, urteile, index, ich, niveau, kurs }: {
  zuege: Move[]
  urteile: (Zugurteil | null)[]
  index: number
  ich: Color
  niveau: Niveau
  /** Der Plan in der Stellung vor dem Zug, wenn er bekannt ist. */
  kurs?: Kurs | null
}): Auftrag<ZugText> | null {
  const zug = zuege[index]
  const urteil = urteile[index]
  if (!zug || !urteil || zug.color !== ich) return null
  const antwort = zuege[index + 1]
  return {
    id: `zug:${niveau}:${zuege.slice(0, index + 2).map(uciVon).join(' ')}`,
    bau: () => {
      const davor = zuege[index - 1]
      const uci = uciVon(zug)
      const akte = new Akte(ich)
      const schwach = SCHLECHT.includes(urteil.bewertung)
      akte.schreibe(kopfzeile(ich, niveau), verlauf(zuege.slice(0, index + 1)))
      akte.stellung(zug.before, 'Stellung vor dem Zug des Spielers')
      zielZeilen(akte, 'Berechnetes Ziel vor dem Zug', kurs)
      akte.schreibe('', `Gespielter Zug: ${sanDeutsch(zug.san)} (${akte.wirkung(zug, davor, 5)})`)
      akte.schreibe(`Einstufung: ${KATEGORIEN[urteil.bewertung].name}. Gewinnchance des Spielers bei bestem Spiel vorher ${akte.prozent(urteil.gewinnVorher)}, nach dem Zug ${akte.prozent(urteil.gewinnNachher)}.`)
      if (urteil.verlust >= 1) akte.schreibe(`Der Zug kostet ${akte.prozent(urteil.verlust)}punkte Gewinnchance.`)
      if (schwach) for (const n of nachteile(new Chess(zug.before), zug)) akte.schreibe(`Auffällig: ${n.text}`)
      akte.schreibe(mattSatz(akte, urteil.mattVorher, 'Vor dem Zug'), mattSatz(akte, urteil.mattNachher, 'Nach dem Zug'))
      if (urteil.mattNachher && urteil.mattNachher > 1) akte.mattIn(urteil.mattNachher - 1)
      const danach = folgezuege(zug.after, urteil.folge, 6)
      if (danach.length > 0) {
        akte.schreibe('', 'Stärkste Fortsetzung nach dem gespielten Zug:')
        akte.folge(danach, zug, 6)
      }
      const besser = urteil.bestzug && urteil.bestzug !== uci && (schwach || urteil.verlust > 2) ? folgezuege(zug.before, urteil.besteFolge, 7) : []
      if (besser.length > 0) {
        akte.schreibe('', `Besserer Zug: ${sanDeutsch(besser[0].san)}. Fortsetzung:`)
        akte.folge(besser, davor, 7)
      } else akte.schreibe('', 'Einen nennenswert besseren Zug gab es nicht.')
      if (antwort) {
        const u = urteile[index + 1]
        akte.schreibe('', `Antwort des Gegners: ${sanDeutsch(antwort.san)} (${akte.wirkung(antwort, zug, 5)})`)
        if (u) {
          akte.schreibe(`Einstufung der Antwort: ${KATEGORIEN[u.bewertung].name}. Gewinnchance des Spielers danach ${akte.prozent(100 - u.gewinnNachher)}.`)
          if (SCHLECHT.includes(u.bewertung)) {
            akte.schreibe('Der Gegner hat damit einen Fehler gemacht. So kann der Spieler ihn ausnutzen:')
            akte.folge(folgezuege(antwort.after, u.folge, 3), antwort, 3)
          }
        }
        akte.stellung(antwort.after, 'Stellung nach der Antwort')
      } else akte.stellung(zug.after, 'Stellung nach dem Zug')
      return {
        system: `${GRUND}\n\n${ZUG_AUFGABE}`,
        daten: akte.daten,
        schema: ZUG_SCHEMA,
        lies: (roh) => {
          const l = leser(akte.grundlage, roh)
          const text: ZugText = { urteil: l.satz('urteil'), besser: besser.length > 0 ? l.satz('besser') : undefined, gegner: antwort ? l.satz('gegner') : undefined, merksatz: l.satz('merksatz') }
          return { text, verworfen: l.verworfen }
        },
      }
    },
  }
}

/** Erklärt die besten Fortsetzungen, wenn der Spieler am Zug ist. */
export function planAuftrag({ fen, zuege, ich, ideen: { ideen, hinweis }, tiefe, kurs, absicht, niveau }: {
  fen: string
  zuege: Move[]
  ich: Color
  ideen: Ideen
  tiefe: number
  kurs: Kurs | null
  absicht: Absicht | null
  niveau: Niveau
}): Auftrag<PlanText> | null {
  if (ideen.length === 0) return null
  const [beste, ...weitere] = ideen
  return {
    id: `plan:${niveau}:${fen}:${ideen.map((i) => i.folge.map((f) => f.uci).join(' ')).join('|')}`,
    bau: () => {
      const davor = zuege.at(-1)
      const akte = new Akte(ich)
      akte.schreibe(`${kopfzeile(ich, niveau)} Der Spieler ist am Zug.`, zuege.length > 0 ? verlauf(zuege) : 'Die Partie beginnt gerade.')
      akte.stellung(fen, 'Stellung')
      if (davor) akte.schreibe('', `Letzter Zug des Gegners: ${sanDeutsch(davor.san)} (${akte.wirkung(davor, zuege.at(-2), 3)})`)
      const wert = (i: Idee) => gewinnVon(i.zeile)
      akte.schreibe(`Gewinnchance des Spielers bei bestem Spiel: ${akte.prozent(wert(beste))}.`, mattSatz(akte, beste.zeile.matt ?? null, 'Bei bestem Spiel'))
      akte.schreibe('')
      zielZeilen(akte, 'Berechnetes Ziel', kurs)
      if (absicht) akte.erlaube(absicht.zug)
      akte.saetze(absicht?.droht ? 'Drohung des Gegners' : 'Absicht des Gegners', absicht?.text)
      akte.schreibe('', `Beste Fortsetzung laut Stockfish (Suchtiefe ${tiefe}):`)
      akte.folge(beste.folge, davor)
      const warum = besterZug(fen, ideen.map((i) => i.zeile), davor ?? null, kurs)
      akte.saetze('Warum der erste Zug der beste ist', warum?.wirkung, warum?.weiter, warum?.vergleich)
      akte.saetze('Was die Fortsetzung erreicht', plan(beste.folge, beste.zeile, ich, davor), ...aussicht(fen, beste.zeile.pv, ich, davor ?? null), hinweis)
      weitere.forEach((idee, i) => {
        const weniger = wert(beste) - wert(idee)
        akte.schreibe('', `Andere Idee Nummer ${i + 2}, ${weniger < 1 ? 'fast genauso gut' : `${akte.prozent(weniger)}punkte weniger Gewinnchance`}:`)
        akte.folge(idee.folge, davor, 5)
      })
      return {
        system: `${GRUND}\n\n${PLAN_AUFGABE}`,
        daten: akte.daten,
        schema: PLAN_SCHEMA,
        lies: (roh) => {
          const l = leser(akte.grundlage, roh)
          return { text: { plan: l.satz('plan'), bester: l.satz('bester'), zuege: l.nummern('zuege', 1), andere: l.nummern('andere', 1), achtung: l.satz('achtung') }, verworfen: l.verworfen }
        },
      }
    },
  }
}

/** Erklärt eine beendete Taktikaufgabe. `zuege` beginnt mit dem Zug des Gegners, der sie eröffnet. */
export function aufgabenAuftrag({ r, zuege, versuch, gruende, ursachen, aufgedeckt, niveau }: {
  r: Raetsel
  zuege: Move[]
  versuch: Move | null
  /** Warum der Versuch nicht reicht. */
  gruende: string[]
  /** Warum die Kombination möglich war. */
  ursachen: string[]
  aufgedeckt: boolean
  niveau: Niveau
}): Auftrag<AufgabenText> | null {
  const [davor, ...loesung] = zuege
  if (!davor || loesung.length === 0) return null
  const ich = loeserFarbe(r)
  return {
    id: `aufgabe:${niveau}:${r.id}:${versuch?.lan ?? ''}`,
    bau: () => {
      const akte = new Akte(ich)
      akte.schreibe(`${kopfzeile(ich, niveau)} Die Aufgabe stammt aus einer echten Partie.`, aufgedeckt ? 'Der Spieler hat sich die Lösung zeigen lassen.' : 'Der Spieler hat die Lösung gefunden.')
      const motivnamen = motive(r.themen).map((t) => THEMEN[t].name)
      if (motivnamen.length > 0) akte.schreibe(`${r.eigen ? 'Motive' : 'Motive laut Lichess'}: ${motivnamen.join(', ')}.`)
      akte.stellung(davor.after, 'Stellung der Aufgabe')
      akte.schreibe('', `Letzter Zug des Gegners: ${sanDeutsch(davor.san)} (${akte.wirkung(davor, null, 3)})`)
      akte.schreibe('', 'Lösung:')
      akte.folge(folgezuege(davor.after, loesung.map(uciVon)), davor)
      if (loesung.at(-1)?.san.endsWith('#')) akte.schreibe(`Die Lösung setzt in ${akte.mattIn(Math.ceil(loesung.length / 2))} Zügen matt.`)
      akte.saetze('Warum die Kombination möglich war', ...ursachen)
      if (versuch) akte.schreibe('', `Falscher Versuch des Spielers: ${sanDeutsch(versuch.san)} (${akte.wirkung(versuch, davor, 3)})`, gruende.length > 0 && `Warum er nicht reicht: ${gruende.join(' ')}`)
      return {
        system: `${GRUND}\n\n${AUFGABE_AUFGABE}`,
        daten: akte.daten,
        schema: AUFGABE_SCHEMA,
        lies: (roh) => {
          const l = leser(akte.grundlage, roh)
          return { text: { idee: l.satz('idee'), zuege: l.nummern('zuege', 1), versuch: versuch ? l.satz('versuch') : undefined, merksatz: l.satz('merksatz') }, verworfen: l.verworfen }
        },
      }
    },
  }
}
