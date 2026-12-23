// Erzeugt eigene Taktikaufgaben: Sucht in echten Partien die Stellungen, in denen ein Zug des Gegners
// gerade etwas verschenkt hat, und lässt Stockfish prüfen, dass genau ein Weg gewinnt.
//
//   zstd -dc lichess_db_standard_rated_2016-03.pgn.zst | node scripts/eigene_aufgaben.mjs <arbeitsordner> [anzahl]
//
// Die Partien stammen aus der offenen Datenbank von Lichess (CC0). Lösung, Motive und geschätzte
// Schwierigkeit rechnet dieses Skript selbst aus. Fertige Runden werden beim nächsten Lauf übersprungen.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'
import { GROSS, LEICHT, ausApp, rechne, runden, src } from './motoren.mjs'
import { SICHER, lerneWertung, lichessAufgaben, motiveVon, zugnummer } from './motive.mjs'

const ORDNER = resolve(process.argv[2] ?? 'aufgaben')
const ANZAHL = Number(process.argv[3] ?? 3000)
const ZIEL = resolve(import.meta.dirname, '../src/taktik/eigene.json')
/** So viele Prozentpunkte Gewinnchance muss die Lösung vor jedem anderen Zug liegen. */
const ABSTAND = 32
const MINDEST = 74
const LAENGE = 5
/** Höchstens so viele Aufgaben, die mit einem einzigen Zug gelöst sind. */
const ANTEIL_EINZUEGER = 0.35
const WERT = { p: 1, n: 3, b: 3, r: 5, q: 9 }

const { gewinnVon, kennung } = await ausApp(`export { gewinnVon } from ${src('engine/gewinn.ts')}; export { kennung } from ${src('eroeffnung/kennung.ts')}`)
const runde = runden(ORDNER)

const kandidaten = await runde('kandidaten', leseKandidaten)
let gefunden = 0
const roh = await runde('loesungen', (melde) => rechne(kandidaten, LEICHT, async (motor, k) => {
  const a = stelleNach(k)
  if (!a) return
  const erste = await klarerZug(motor, a.stellung, 90_000)
  if (!erste) return
  const zuege = await loesung(motor, a.stellung)
  if (!zuege || lohntNicht(a, zuege)) return
  gefunden++
  melde({ id: k.id, zug: k.i, fen: a.fen, uci: [a.patzer, ...zuege] })
}, () => gefunden >= ANZAHL * 1.35))

// Das große Netz prüft jeden eigenen Zug noch einmal unabhängig nach. Aufgaben mit nur einem Zug gibt es reichlich,
// davon braucht es höchstens drei auf vier längere.
const laenger = roh.filter((r) => r.uci.length > 2)
const auswahl = [...laenger, ...roh.filter((r) => r.uci.length === 2).slice(0, Math.round(laenger.length * 0.75))]
const geprueft = await runde('geprueft', (melde) => rechne(auswahl, GROSS, async (motor, r) => {
  const spiel = new Chess(r.fen)
  for (const [i, uci] of r.uci.entries()) {
    if (i % 2 === 1 && (await klarerZug(motor, spiel.fen(), 180_000)) !== uci) return
    zieh(spiel, uci)
  }
  melde(r)
}))

const schaetze = lerneWertung(lichessAufgaben())
const stellung = (fen) => fen.split(' ').slice(0, 4).join(' ')
const bekannt = new Set(lichessAufgaben().map((r) => stellung(r[1])))
const partie = new Map(kandidaten.map((k) => [`${k.id}${k.i}`, k.san]))
const familie = new Map(JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/eroeffnung/verzeichnis.json'), 'utf8')).linien.map((l) => [l[6], l[0].split('|')[0]]))
// Dieselbe Falle kommt in vielen Partien vor. Einmal reicht.
const neu = geprueft.filter((r) => !bekannt.has(stellung(r.fen)) && bekannt.add(stellung(r.fen)))
const lange = neu.filter((r) => r.uci.length > 2)
const kurze = neu.filter((r) => r.uci.length === 2).slice(0, Math.round((lange.length * ANTEIL_EINZUEGER) / (1 - ANTEIL_EINZUEGER)))
const fertig = [...lange, ...kurze].slice(0, ANZAHL).map((r) => {
  const themen = motiveVon(r.fen, r.uci, zugnummer(r.fen))
  const wertung = Math.round(Math.max(500, Math.min(2300, schaetze(r.fen, r.uci, themen))) / 10) * 10
  return { r, wertung, themen: themen.filter((t) => SICHER.has(t)), eroeffnung: eroeffnungVon(partie.get(`${r.id}${r.zug}`)) }
}).sort((a, b) => a.wertung - b.wertung || (a.r.id < b.r.id ? -1 : 1))
const namen = [...new Set(fertig.flatMap((a) => a.eroeffnung ?? []))].sort((a, b) => a.localeCompare(b, 'de'))
const saetze = fertig.map(({ r, wertung, themen, eroeffnung }) => JSON.stringify([`z${r.id}${r.zug}`, r.fen, r.uci.join(' '), wertung, 0, themen.join(' '), 0, ...(eroeffnung ? [namen.indexOf(eroeffnung)] : [])]))
writeFileSync(ZIEL, `{"eroeffnungen":${JSON.stringify(namen)},"aufgaben":[\n${saetze.join(',\n')}\n]}\n`)
const zahl = {}
for (const t of fertig.flatMap((a) => a.themen)) zahl[t] = (zahl[t] ?? 0) + 1
console.log(`${fertig.length} eigene Aufgaben, davon ${kurze.length} mit einem Zug, ${fertig.filter((a) => a.eroeffnung).length} mit Eröffnung`, zahl)
process.exit(0)

/** Die letzte Familie aus dem Verzeichnis, durch die die Partie gegangen ist. Spät in der Partie sagt sie nichts mehr. */
function eroeffnungVon(san) {
  if (san.length > 40) return null
  const spiel = new Chess()
  let name = null
  for (const z of san.slice(0, 24)) {
    spiel.move(z)
    name = familie.get(kennung(spiel.fen())) ?? name
  }
  return name
}

/** Gewinnchance aus Sicht von Weiß nach einer Angabe wie „1.35“ oder „#-3“. */
function chance(wert) {
  return wert.startsWith('#') ? (wert[1] === '-' ? 0 : 100) : gewinnVon({ cp: Math.round(Number(wert) * 100) })
}

/** Züge, nach denen die Gewinnchance der anderen Seite auf einen Schlag steigt. */
async function leseKandidaten(melde) {
  const liste = []
  let kopf = {}
  for await (const zeile of createInterface({ input: process.stdin })) {
    const feld = /^\[(\w+) "(.*)"\]/.exec(zeile)
    if (feld) kopf[feld[1]] = feld[2]
    if (!zeile.startsWith('1.')) continue
    if (zeile.includes('%eval') && Number.parseInt(kopf.TimeControl, 10) >= 120) {
      const zuege = [...zeile.matchAll(/(?:\d+\.+ )?([KQRBNa-hO][^\s{}]*) \{ \[%eval ([^\]]+)\]/g)].map(([, san, wert]) => [san.replace(/[?!]+$/, ''), chance(wert)])
      const id = kopf.Site.split('/').at(-1)
      let letzter = -20
      for (let i = 3; i < zuege.length; i++) {
        const sicht = (w) => (i % 2 === 0 ? 100 - w : w)
        const [davor, danach] = [sicht(zuege[i - 1][1]), sicht(zuege[i][1])]
        if (danach < MINDEST - 4 || danach - davor < ABSTAND - 6 || i - letzter < 12) continue
        letzter = i
        liste.push({ id, i, san: zuege.slice(0, i + 1).map(([s]) => s) })
      }
    }
    kopf = {}
  }
  // Gut gemischt, aber bei jedem Lauf gleich
  const rang = (k) => createHash('sha1').update(`${k.id}${k.i}`).digest('hex')
  liste.map((k) => [rang(k), k]).sort(([a], [b]) => (a < b ? -1 : 1)).forEach(([, k]) => melde(k))
}

function zieh(spiel, uci) {
  return spiel.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
}

function stelleNach({ san }) {
  const spiel = new Chess()
  try {
    for (const s of san.slice(0, -1)) spiel.move(s)
    const fen = spiel.fen()
    const patzer = spiel.move(san.at(-1))
    if (spiel.moves().length < 4) return null
    return { fen, patzer: patzer.from + patzer.to + (patzer.promotion ?? ''), schlug: patzer.captured ? patzer.to : null, stellung: spiel.fen() }
  } catch {
    return null
  }
}

/** Der beste Zug, wenn er gewinnt und kein anderer auch nur annähernd so gut ist. */
async function klarerZug(motor, fen, knoten) {
  const { varianten: [a, b] } = await motor.suche(fen, { tiefe: 26, knoten, anzahl: 2 })
  if (!a || gewinnVon(a) < MINDEST) return null
  // Beim Matt in einem Zug zählt in der App jedes Matt.
  if (a.matt === 1 && (!b || b.matt === 1)) return a.pv[0]
  return !b || gewinnVon(a) - gewinnVon(b) >= ABSTAND ? a.pv[0] : null
}

/** Die Lösung Zug für Zug, solange es genau einen richtigen gibt. */
async function loesung(motor, fen) {
  const spiel = new Chess(fen)
  const zuege = []
  for (let n = 0; n < LAENGE; n++) {
    const mein = await klarerZug(motor, spiel.fen(), 220_000)
    if (!mein) break
    zieh(spiel, mein)
    zuege.push(mein)
    if (spiel.isGameOver()) return spiel.isCheckmate() ? zuege : null
    const { varianten: [antwort] } = await motor.suche(spiel.fen(), { tiefe: 26, knoten: 160_000, anzahl: 1 })
    zieh(spiel, antwort.pv[0])
    zuege.push(antwort.pv[0])
  }
  // Die Aufgabe endet immer mit einem eigenen Zug.
  return zuege.length > 0 ? zuege.slice(0, zuege.length % 2 === 0 ? -1 : undefined) : null
}

/** Ein einzelner Zug lohnt sich nur, wenn er matt setzt oder eine Figur holt, die nicht gerade getauscht wurde. */
function lohntNicht(a, zuege) {
  if (zuege.length > 1) return false
  const zug = zieh(new Chess(a.stellung), zuege[0])
  if (zug.san.endsWith('#')) return false
  return !zug.captured || zug.captured === 'p' || a.schlug === zug.to || WERT[zug.captured] < WERT[zug.piece]
}
