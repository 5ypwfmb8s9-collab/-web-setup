// Die fünf Fragen vor einem Angriff, immer in derselben Reihenfolge, und ihre Antworten in einer bestimmten Stellung.
// Jede Antwort ist aus dem Brett und den geprüften Zügen gerechnet. Kein Satz hat mehr als zwölf Wörter.
import { Chess, type Color, type Move, type Square } from 'chess.js'
import type { Pfeil } from '../brett/Brett'
import { WERT, tauschgewinn } from '../coach/material'
import { andere, figurenAuf, koenigszone } from '../coach/profil'
import { DEIN, DEINEN, DER, gross, liste } from '../coach/sprache'
import { spieleUci, uciVon, zugInWorten } from '../game/notation'
import { koenigslage } from '../taktik/angriff'
import { drohtNach, gegnerName, rolle, type Loesung } from './aufgabe'
import { abwehrzuege, amZugWaere, kannMatt, mattplaene, type Abwehr, type Abwehrart, type Mattplan } from './bild'
import { planPfeile } from './wirkung'

export const FRAGEN = [
  'Was droht mein Gegner?',
  'Wo könnte ich später mattsetzen?',
  'Welche Figur hilft mir dort schon?',
  'Welche Figur fehlt, und wohin gehört sie?',
  'Was kann mein Gegner dagegen tun?',
] as const

export interface Antwort {
  text: string
  felder: Square[]
  pfeile: Pfeil[]
}

const weg = (von: Square, nach: Square): Pfeil => ({ von, nach, farbe: 'weg' })
const rot = (z: { from: Square; to: Square }): Pfeil => ({ von: z.from, nach: z.to, farbe: 'rot' })

// ---------- 1. Was droht mein Gegner? ----------

export interface Gegnerdrohung extends Antwort {
  /** `ruhig`: Der Zug greift nichts an. Er stellt den Gegner aber viel besser, du kannst also nicht warten. */
  art: 'matt' | 'schlagen' | 'zug' | 'ruhig'
  zug: Move
  /** Dasselbe als kurze Antwort zum Antippen. */
  kurz: string
}

/** Die Drohung in Worten. `droht` ist sein bester Zug, wenn er gleich noch einmal ziehen dürfte. Leer: Es eilt nicht. */
export function gegnerdrohung(fen: string, ich: Color, droht: string[]): Gegnerdrohung | null {
  const spiel = amZugWaere(fen, andere(ich))
  const zug = spiel && droht[0] ? spieleUci(spiel, droht[0]) : null
  if (!zug) return null
  const er = gegnerName(ich)
  const worte = zugInWorten(zug)
  const mit = (art: Gegnerdrohung['art'], kurz: string, text: string, felder: Square[] = [zug.to]): Gegnerdrohung => ({ art, zug, kurz, text, felder, pfeile: [rot(zug)] })
  if (zug.san.endsWith('#')) return mit('matt', `Matt auf ${zug.to}`, `${er} droht matt auf ${zug.to}.`)
  if (zug.captured) return mit('schlagen', `Er schlägt ${DEINEN[zug.captured]} auf ${zug.to}`, `${er} will ${DEINEN[zug.captured]} auf ${zug.to} schlagen.`)
  if (zug.san.endsWith('+')) return mit('zug', `Ein Schach: ${worte}`, `${er} droht ein Schach: ${worte}.`)
  if (kannMatt(zug.after, andere(ich))) return mit('zug', `${worte}, dann Matt`, `${er} will nach ${zug.to} und dann mattsetzen.`)
  // Welche Figur könnte er nach diesem Zug mit Gewinn schlagen, die vorher sicher stand?
  const [vorher, danach] = [new Chess(zug.before), amZugWaere(zug.after, andere(ich))!]
  const opfer = figurenAuf(danach).filter((f) => f.farbe === ich && tauschgewinn(danach, f.feld) > tauschgewinn(vorher, f.feld))
    .sort((a, b) => WERT[b.art] - WERT[a.art])[0]
  if (opfer) return mit('zug', `Er greift ${DEINEN[opfer.art]} auf ${opfer.feld} an`, `${er} will ${DEINEN[opfer.art]} auf ${opfer.feld} angreifen: ${worte}.`, [opfer.feld])
  return mit('ruhig', 'Nichts Direktes', `${er} droht nichts Direktes, plant aber ${worte}.`)
}

/** Die Drohung, um die sich ein Zug gekümmert hat: Danach spielt der Gegner laut Stockfish etwas anderes. */
export function abgewehrt(fen: string, ich: Color, droht: string[], folge: string[] = []): Gegnerdrohung | null {
  const drohung = gegnerdrohung(fen, ich, droht)
  return drohung && drohung.art !== 'ruhig' && folge.length > 0 && folge[0] !== droht[0] ? drohung : null
}

export interface Auswahlfrage {
  frage: string
  optionen: string[]
  richtig: number
  /** Zu jeder falschen Antwort, warum sie nicht stimmt. */
  irrtum: (string | undefined)[]
  antwort: Antwort
}

/** Stellt die richtige Antwort an eine Stelle, die nur von der Stellung abhängt. */
function mische(fen: string, frage: string, richtig: { text: string }, falsch: { text: string; irrtum: string }[], antwort: Antwort): Auswahlfrage {
  const stelle = [...fen].reduce((n, z) => (n * 31 + z.charCodeAt(0)) % 997, 7) % (falsch.length + 1)
  const alle: { text: string; irrtum?: string }[] = [...falsch]
  alle.splice(stelle, 0, richtig)
  return { frage, optionen: alle.map((o) => o.text), richtig: stelle, irrtum: alle.map((o) => o.irrtum), antwort }
}

const NICHTS = 'Nichts Eiliges'

export function drohfrage(fen: string, ich: Color, droht: string[]): Auswahlfrage {
  const er = andere(ich)
  const drohung = gegnerdrohung(fen, ich, droht)
  const spiel = amZugWaere(fen, er)
  const falsch: { text: string; irrtum: string }[] = []
  if (drohung && drohung.art !== 'ruhig') falsch.push({ text: NICHTS, irrtum: drohung.text })
  // Ein Feld an meinem König, auf das er zielt, ohne dass dort ein Matt wäre.
  if (spiel && drohung?.art !== 'matt' && !kannMatt(fen, er)) {
    const koenig = spiel.findPiece({ type: 'k', color: ich })[0]
    const feld = koenigszone(koenig, ich).find((f) => f !== koenig && spiel.get(f)?.color !== er && spiel.attackers(f, er).length > 0)
    if (feld) falsch.push({ text: `Matt auf ${feld}`, irrtum: `Auf ${feld} wäre es noch kein Matt.` })
  }
  // Eine Figur, die er schlagen könnte, ohne etwas zu gewinnen.
  if (spiel) {
    const sicher = spiel.moves({ verbose: true }).filter((z) => z.captured && ![drohung?.zug.to, ...(drohung?.felder ?? [])].includes(z.to) && z.captured !== 'p' && tauschgewinn(spiel, z.to) <= 0)
      .sort((a, b) => WERT[b.captured!] - WERT[a.captured!])[0]
    if (sicher) falsch.push({ text: `Er schlägt ${DEINEN[sicher.captured!]} auf ${sicher.to}`, irrtum: `${gross(DEIN[sicher.captured!])} auf ${sicher.to} ist genug gedeckt.` })
  }
  if (falsch.length === 0) falsch.push({ text: 'Matt im nächsten Zug', irrtum: 'Matt droht dir gerade nicht.' })
  return mische(fen, FRAGEN[0], { text: drohung?.kurz ?? NICHTS }, falsch.slice(0, 2), drohung ?? { text: 'Du hast Zeit.', felder: [], pfeile: [] })
}

// ---------- 2. Wo könnte ich später mattsetzen? ----------

/** Alle Felder, auf denen nach einem richtigen Aufbau Matt droht. */
export function mattfelder(loesungen: Loesung[], ich: Color): Square[] {
  return [...new Set(loesungen.flatMap((l) => [l.plan.mattfeld, ...mattplaene(l.weg.at(-1)!.after, ich).map((p) => p.mattfeld)]))]
}

/** Warum das angetippte Feld (noch) nicht passt. */
export function warumNichtDort(fen: string, feld: Square, ich: Color): string {
  const spiel = new Chess(fen)
  const er = andere(ich)
  const koenig = spiel.findPiece({ type: 'k', color: er })[0]
  if (feld === koenig) return 'Dort steht der König. Such ein Feld daneben.'
  if (!koenigszone(koenig, er).includes(feld)) return 'Such ein Feld näher am König.'
  const decker = spiel.attackers(feld, er).filter((f) => f !== koenig)
  if (decker.length > 0) return `${gross(DER[spiel.get(decker[0])!.type])} auf ${decker[0]} deckt ${feld} noch.`
  const meine = koenigslage(fen, ich).am.find((f) => f.feld === feld)?.meine ?? []
  return meine.length === 0 ? `Auf ${feld} zielt noch keine deiner Figuren.` : `Auf ${feld} bekommst du hier keine Hilfe. Such weiter.`
}

// ---------- 3. Welche Figur hilft mir dort schon? ----------

/** Figuren im Mattbild, die schon richtig stehen und schon auf das Mattfeld zielen oder dem König ein Feld nehmen. */
export function helferDa(fen: string, l: Loesung): Square[] {
  const ich = l.zug.color
  const lage = koenigslage(fen, ich)
  const bewegt = new Set(l.weg.filter((z) => z.color === ich).map((z) => z.from))
  const zielen = lage.am.find((f) => f.feld === l.plan.mattfeld)?.meine ?? new Chess(fen).attackers(l.plan.mattfeld, ich)
  const beteiligt = [l.plan.geber, ...(l.plan.helfer ? [l.plan.helfer] : []), ...l.plan.weitere].map((f) => f.feld)
  const wirkt = (f: Square) => zielen.includes(f) || lage.am.some((x) => x.nah && x.meine.includes(f))
  return [...new Set([...beteiligt, ...zielen])].filter((f) => !bewegt.has(f) && wirkt(f) && new Chess(fen).get(f)?.type !== 'k')
}

// ---------- 5. Was kann mein Gegner dagegen tun? ----------

const ABWEHR: Record<Abwehrart, string> = {
  schach: 'Dir zuerst Schach geben',
  schlagen: 'Eine Angriffsfigur schlagen',
  sperren: 'Den Weg versperren',
  decken: 'Das Mattfeld verteidigen',
  ausweg: 'Dem König einen Ausweg schaffen',
}
const KEINE = 'Nichts mehr'

/** Die stärkste Abwehr laut Stockfish, sonst irgendeine, die das Matt verhindert. */
export function staerksteAbwehr(fen: string, plan: Mattplan, antwort?: string): Abwehr | null {
  const alle = abwehrzuege(fen, plan)
  return alle.find((a) => uciVon(a.zug) === antwort) ?? alle[0] ?? null
}

/** Der Satz zu einer Abwehr. */
export function abwehrText(a: Abwehr | null, ich: Color): string {
  if (!a) return 'Dagegen hilft nichts mehr. Das Matt ist erzwungen.'
  const zug = zugInWorten(a.zug)
  const wozu = { schach: 'gibt zuerst Schach', schlagen: 'schlägt eine Angriffsfigur', sperren: 'sperrt den Weg', decken: 'verteidigt das Mattfeld', ausweg: 'schafft einen Ausweg' }[a.art]
  return `${gegnerName(ich)} ${wozu}: ${zug}.`
}

export function abwehrfrage(fen: string, plan: Mattplan, ich: Color, antwort?: string): Auswahlfrage {
  const alle = abwehrzuege(fen, plan)
  const beste = staerksteAbwehr(fen, plan, antwort)
  const gibt = new Set(alle.map((a) => a.art))
  const fehlt = (Object.keys(ABWEHR) as Abwehrart[]).filter((a) => !gibt.has(a))
  const falsch = fehlt.map((a) => ({ text: ABWEHR[a], irrtum: 'Das geht hier nicht.' }))
  if (beste) falsch.push({ text: KEINE, irrtum: 'Doch, das Matt lässt sich noch verhindern.' })
  const auswahl = [...falsch.filter((f) => f.text === KEINE).slice(0, 1), ...falsch.filter((f) => f.text !== KEINE)].slice(0, 2)
  return mische(fen, FRAGEN[4], { text: beste ? ABWEHR[beste.art] : KEINE }, auswahl, { text: abwehrText(beste, ich), felder: beste ? [beste.zug.to] : [plan.mattfeld], pfeile: beste ? [rot(beste.zug)] : planPfeile(plan) })
}

// ---------- Was fehlt noch zum Matt? ----------

export interface Luecke extends Antwort {
  art: 'helfer' | 'verteidiger' | 'flucht'
  frage: string
}

/**
 * Noch droht kein Matt. Woran liegt es? Gerechnet wird mit dem Matt, auf das der Aufbau hinausläuft: Ginge es jetzt
 * schon, was könnte der Gegner darauf antworten? `weiter` sind die geprüften nächsten Aufbauzüge.
 */
export function luecke(fen: string, ich: Color, plan: Mattplan, weiter: Move[]): Luecke {
  const naechste = [...new Set(weiter.map((z) => z.from))]
  const figur = new Chess(fen).get(naechste[0])!.type
  const helfer: Luecke = {
    art: 'helfer', frage: 'Welche Figur muss noch helfen?', felder: naechste, pfeile: [weg(weiter[0].from, weiter[0].to)],
    text: `${gross(DEIN[figur])} fehlt noch. ${figur === 'q' ? 'Sie' : 'Er'} gehört nach ${weiter[0].to}.`,
  }
  // Steht die Figur, die mattsetzt, noch woanders, fehlt sie selbst.
  const vorher = weiter.find((z) => z.to === plan.geber.feld)?.from ?? plan.geber.feld
  const spiel = amZugWaere(fen, ich)
  const matt = spiel?.moves({ verbose: true, square: vorher }).find((z) => z.to === plan.mattfeld)
  if (!matt) return helfer
  const danach = new Chess(matt.after)
  if (!danach.isCheck()) return helfer
  const antworten = danach.moves({ verbose: true })
  const verteidiger = antworten.filter((z) => z.piece !== 'k')
  if (verteidiger.length > 0) {
    const felder = [...new Set(verteidiger.map((z) => z.from))]
    return { art: 'verteidiger', frage: `Wer verhindert das Matt auf ${plan.mattfeld}?`, felder, pfeile: [rot(verteidiger[0])], text: `${gross(DER[verteidiger[0].piece])} auf ${felder[0]} verhindert es noch.` }
  }
  if (antworten.some((z) => z.to === plan.mattfeld)) return { ...helfer, text: `Auf ${plan.mattfeld} schlägt der König noch. Es fehlt die Deckung.` }
  const flucht = antworten.map((z) => z.to)
  return { art: 'flucht', frage: 'Wohin kann der König noch fliehen?', felder: flucht, pfeile: [], text: `Der König entkommt noch nach ${liste(flucht.slice(0, 2)).replace(' und ', ' oder ')}.` }
}

// ---------- Alle fünf Antworten ----------

/** Die ganze Denkfolge zu einer Stellung mit einem geprüften Aufbau. `antwort` ist der stärkste Zug des Gegners danach. */
export function denkfolge(fen: string, l: Loesung, droht: string[], antwort?: string): Antwort[] {
  const ich = l.zug.color
  const spiel = new Chess(fen)
  const da = helferDa(fen, l)
  const letzter = l.weg.at(-1)!
  const abwehr = drohtNach(letzter.before, uciVon(letzter)) ? staerksteAbwehr(letzter.after, l.plan, antwort) : null
  return [
    gegnerdrohung(fen, ich, droht) ?? { text: 'Nichts Eiliges. Du hast Zeit für deinen Aufbau.', felder: [], pfeile: [] },
    { text: `Auf ${l.plan.mattfeld}, am König auf ${l.plan.koenig}.`, felder: [l.plan.mattfeld], pfeile: [] },
    da.length === 0 ? { text: 'Noch keine. Du musst sie erst holen.', felder: [], pfeile: [] }
      : { text: `${gross(DEIN[spiel.get(da[0])!.type])} auf ${da[0]}.`, felder: [da[0]], pfeile: [weg(da[0], l.plan.mattfeld)] },
    { text: `${gross(DEIN[l.zug.piece])}${rolle(l) === 'weg' ? ' steht im Weg' : ''}. ${l.zug.piece === 'q' ? 'Sie' : 'Er'} gehört nach ${l.zug.to}.`, felder: [l.zug.to], pfeile: [weg(l.zug.from, l.zug.to)] },
    { text: abwehrText(abwehr, ich), felder: abwehr ? [abwehr.zug.to] : [], pfeile: abwehr ? [rot(abwehr.zug)] : [] },
  ]
}
