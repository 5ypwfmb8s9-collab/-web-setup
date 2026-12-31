// Erzeugt die Aufgaben „Matt vorbereiten“: Mittelspielstellungen aus echten Partien, in denen sich ein Matt
// erzwingen lässt, aber nur mit einem ruhigen Zug, der den König bedroht. Stockfish rechnet jede Lösung nach.
//
//   zstd -dc lichess_db_standard_rated_2016-03.pgn.zst | node scripts/angriffe.mjs <arbeitsordner>
//
// Die Partien stammen aus der offenen Datenbank von Lichess (CC0). Fertige Runden werden beim nächsten Lauf übersprungen.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'
import { GROSS, LEICHT, ausApp, rechne, runden, src } from './motoren.mjs'
import { SICHER, lerneWertung, lichessAufgaben, motiveVon, zugnummer } from './motive.mjs'
import { nachZuegen, schluss } from './schluss.mjs'

const ORDNER = resolve(process.argv[2] ?? 'angriffe')
/** So viele eigene Züge hat eine Aufgabe. */
const [KURZ, LANG] = [2, 6]
/** Bis zu dieser Gewinnchance gilt eine Stellung als noch nicht entschieden. */
const OFFEN = 80
/** So gut darf der zweitbeste Zug je nach Länge höchstens sein, wo der ruhige gefragt ist. Kurze Matts übt man auch, wenn anderes gewinnt. */
const ZWEITER = { 2: 100, 3: 97 }
/** Diese Mattbilder erkennt die App auch ohne den Namen aus der Datenbank fast immer richtig. */
const MATTBILDER = ['smotheredMate', 'operaMate', 'hookMate']
const WERT = { p: 1, n: 3, b: 3, r: 5, q: 9 }

const { gewinnVon, blickAufKoenig, drohung, istRuhig } = await ausApp(`export { gewinnVon } from ${src('engine/gewinn.ts')}; export * from ${src('taktik/angriff.ts')}`)
const runde = runden(ORDNER)

const kandidaten = await runde('kandidaten', leseKandidaten)
const roh = await runde('loesungen', (melde) => rechne(kandidaten, LEICHT, async (motor, k) => {
  const spiel = new Chess()
  const stellungen = k.san.map((s) => spiel.move(s))
  // Von derselben Mattjagd kommt höchstens eine Aufgabe in den Vorrat, und zwar die längste, die taugt.
  for (const i of k.starts) {
    const patzer = stellungen[i - 1]
    if (!mittelspiel(patzer.after) || new Chess(patzer.after).isCheck()) continue
    const { varianten: [kurz] } = await motor.suche(patzer.after, { tiefe: 30, knoten: 60_000, anzahl: 1 })
    if (!kurz?.matt || kurz.matt < KURZ || kurz.matt > LANG || ruhigerZug(patzer.after, kurz.pv) < 0) continue
    const l = await loesung(motor, patzer.after, 220_000)
    if (l) return melde({ id: k.id, zug: i - 1, fen: patzer.before, uci: [uciVon(patzer), ...l.zuege], zweiter: l.zweiter })
  }
}))

// Das große Netz prüft jeden eigenen Zug noch einmal unabhängig nach.
const geprueft = await runde('geprueft', (melde) => rechne(roh.filter(taugt), GROSS, async (motor, r) => {
  const spiel = new Chess(r.fen)
  const zweiter = []
  for (const [i, uci] of r.uci.entries()) {
    if (i % 2 === 1) {
      const z = await mattzug(motor, spiel.fen(), 260_000)
      if (!z || z.uci !== uci || z.in !== (r.uci.length - i + 1) / 2) return
      zweiter.push(z.zweiter)
    }
    zieh(spiel, uci)
  }
  melde({ ...r, zweiter: r.zweiter.map((a, i) => Math.max(a, zweiter[i])) })
}))

const stellung = (fen, zuege) => nachZuegen(fen, zuege.split(' ').slice(0, 1)).split(' ').slice(0, 4).join(' ')
const bekannt = new Set(['aufgaben', 'eigene', 'matts'].flatMap((d) => JSON.parse(readFileSync(resolve(import.meta.dirname, `../src/taktik/${d}.json`), 'utf8')).aufgaben).map((r) => stellung(r[1], r[2])))
const schaetze = lerneWertung(lichessAufgaben())
const gut = geprueft.filter(taugt)
zeigeMerkmale(gut)
// Ohne Zielfeld ließe sich an der Stellung nicht erkennen, dass ein Matt möglich ist.
const fertig = gut.filter((r) => vorDemMatt(r)[0].anzahl > 0).flatMap((r) => {
  const start = stellung(r.fen, r.uci.join(' '))
  if (bekannt.has(start)) return []
  bekannt.add(start)
  const themen = motiveVon(r.fen, r.uci, zugnummer(r.fen))
  const wertung = Math.round(Math.max(500, Math.min(2500, schaetze(r.fen, r.uci, themen))) / 10) * 10
  const bild = schluss(r.fen, r.uci.join(' '), MATTBILDER).themen
  const echte = new Set([...themen.filter((t) => SICHER.has(t)), ...bild, 'quietMove', ...(r.uci.length >= 10 ? ['mateIn5'] : [])])
  return [{ r, wertung, themen: [...echte] }]
}).sort((a, b) => a.wertung - b.wertung || (a.r.id < b.r.id ? -1 : 1))
const saetze = fertig.map(({ r, wertung, themen }) => JSON.stringify([`z${r.id}${r.zug}`, r.fen, r.uci.join(' '), wertung, 0, themen.join(' '), 0]))
writeFileSync(resolve(import.meta.dirname, '../src/taktik/angriffe.json'), `{"eroeffnungen":[],"aufgaben":[\n${saetze.join(',\n')}\n]}\n`)
console.log(`${fertig.length} Aufgaben geschrieben (${Math.round(saetze.join('').length / 1024)} KB), Wertungen ${[0.05, 0.25, 0.5, 0.75, 0.95].map((q) => fertig[Math.floor(q * fertig.length)].wertung).join(', ')}`)
process.exit(0)

/** Der ruhige Zug kommt früh, ist wirklich nötig, und der Gegner wirft nicht nur Figuren weg, um das Matt hinauszuzögern. */
function taugt(r) {
  const spiel = new Chess(r.fen)
  const zuege = r.uci.map((u) => zieh(spiel, u))
  const eigene = zuege.filter((_, i) => i % 2 === 1)
  const ruhig = eigene.findIndex((z) => istRuhig(z) && z.piece !== 'k' && drohung(z.after, zuege.at(-1)))
  const wirftWeg = zuege.filter((z, i) => i > 0 && i % 2 === 0 && zuege[i + 1].to === z.to && WERT[z.piece] > WERT[z.captured] || i > 0 && i % 2 === 0 && !z.captured && zuege[i + 1].to === z.to).length
  return ruhig >= 0 && ruhig < 2 && r.zweiter[ruhig] <= (ZWEITER[eigene.length] ?? 90) && wirftWeg <= 1
}

/** Der Blick auf den König, wenn man selbst an der Reihe ist. */
function vorDemMatt(r) {
  const spiel = new Chess(r.fen)
  zieh(spiel, r.uci[0])
  return blickAufKoenig(spiel.fen(), spiel.turn())
}

/** Woran erkennt man solche Angriffe? Vergleich mit derselben Partie zehn Halbzüge früher, mit derselben Seite am Zug. */
function zeigeMerkmale(aufgaben) {
  const partie = new Map(kandidaten.map((k) => [k.id, k.san]))
  const [jetzt, vorher] = [[], []]
  let [neben, imZiel, drohungen] = [0, 0, 0]
  for (const r of aufgaben) {
    const spiel = new Chess(r.fen)
    const zuege = r.uci.map((u) => zieh(spiel, u))
    const ich = zuege[1].color
    jetzt.push(vorDemMatt(r))
    const ruhig = zuege.find((z, i) => i % 2 === 1 && istRuhig(z) && drohung(z.after))
    const d = drohung(ruhig.after, zuege.at(-1))
    const ziele = blickAufKoenig(ruhig.before, ich)[0].felder
    if (d.in === 1) {
      drohungen++
      if (ziele.includes(d.zug.to)) imZiel++
      if (d.zug.piece === 'q') neben++
    }
    const frueher = new Chess()
    for (const san of partie.get(r.id).slice(0, Math.max(0, r.zug - 9))) frueher.move(san)
    if (r.zug > 19 && frueher.turn() === ich) vorher.push(blickAufKoenig(frueher.fen(), ich))
  }
  const anteil = (liste, wie) => `${Math.round((100 * liste.filter((b) => wie(Object.fromEntries(b.map((x) => [x.art, x.anzahl])))).length) / liste.length)} %`
  const zeilen = { 'ein Zielfeld oder mehr': (b) => b.ziel >= 1, 'zwei Zielfelder oder mehr': (b) => b.ziel >= 2, 'höchstens ein Fluchtfeld': (b) => b.flucht <= 1, 'kein Fluchtfeld': (b) => b.flucht === 0, 'zwei Angreifer oder mehr': (b) => b.angreifer >= 2 }
  console.table(Object.fromEntries(Object.entries(zeilen).map(([name, wie]) => [name, { 'vor dem Matt': anteil(jetzt, wie), 'fünf Züge früher': anteil(vorher, wie) }])))
  console.log(`Das gedrohte Matt liegt in ${Math.round((100 * imZiel) / drohungen)} % der Fälle auf einem Zielfeld, in ${Math.round((100 * neben) / drohungen)} % setzt die Dame matt.`)
}

function zieh(spiel, uci) {
  return spiel.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
}

function uciVon(z) {
  return z.from + z.to + (z.promotion ?? '')
}

/** Wie bei Lichess: Bis sechs Figuren außer Königen und Bauern ist es ein Endspiel. */
function mittelspiel(fen) {
  return fen.split(' ')[0].replace(/[^qrbn]/gi, '').length > 6
}

/** An welcher Stelle der eigenen Züge der erste ruhige steht: kein Schach, kein Schlagen, und er droht Matt. Sonst -1. */
function ruhigerZug(fen, uci) {
  const spiel = new Chess(fen)
  for (const [i, u] of uci.slice(0, 3).entries()) {
    const z = zieh(spiel, u)
    if (i % 2 === 0 && !z.captured && !z.promotion && z.piece !== 'k' && !/[+#]/.test(z.san) && drohung(z.after)) return i / 2
  }
  return -1
}

/** Stellungen mit erzwungenem Matt laut der Analyse auf Lichess, nach Angriffen zusammengefasst. */
async function leseKandidaten(melde) {
  const liste = []
  let kopf = {}
  for await (const zeile of createInterface({ input: process.stdin })) {
    const feld = /^\[(\w+) "(.*)"\]/.exec(zeile)
    if (feld) kopf[feld[1]] = feld[2]
    if (!zeile.startsWith('1.')) continue
    if (zeile.includes('[%eval #') && Number.parseInt(kopf.TimeControl, 10) >= 60) {
      const zuege = [...zeile.matchAll(/(?:\d+\.+ )?([KQRBNa-hO][^\s{}]*) \{ \[%eval ([^\]]+)\]/g)].map(([, san, wert]) => [san.replace(/[?!]+$/, ''), wert])
      const id = kopf.Site.split('/').at(-1)
      let gruppe = null
      for (let i = 12; i <= zuege.length; i++) {
        const wert = zuege[i - 1][1]
        // Matt für die Seite am Zug
        const n = wert[0] === '#' && (wert[1] === '-') === (i % 2 === 1) ? Number(wert.replace(/\D/g, '')) : 0
        if (n < KURZ || n > LANG + 1) continue
        if (gruppe && i - gruppe.starts.at(-1) === 2) gruppe.starts.push(i)
        else liste.push((gruppe = { id, starts: [i], davor: Math.round(chance(zuege[i - 2][1], i % 2 === 0)) }))
        gruppe.san = zuege.slice(0, i).map(([s]) => s)
      }
    }
    kopf = {}
  }
  // Stand der Angreifer vor dem Fehler des Gegners noch nicht auf Gewinn, gewinnt danach meist nur das Matt.
  // Diese Stellungen kommen zuerst. Sonst gut gemischt, aber bei jedem Lauf gleich.
  const rang = (k) => createHash('sha1').update(`${k.id}${k.starts[0]}`).digest('hex')
  liste.map((k) => [k.davor <= OFFEN ? 0 : k.davor, rang(k), k]).sort(([a, x], [b, y]) => a - b || (x < y ? -1 : 1)).forEach(([, , k]) => melde(k))
}

/** Gewinnchance einer Seite nach einer Angabe wie „1.35“ oder „#-3“. */
function chance(wert, weiss) {
  const w = wert[0] === '#' ? (wert[1] === '-' ? 0 : 100) : gewinnVon({ cp: Math.round(Number(wert) * 100) })
  return weiss ? w : 100 - w
}

/** Der einzige Zug, der so schnell matt setzt, und wie gut der zweitbeste ist. */
async function mattzug(motor, fen, knoten) {
  const { varianten: [a, b] } = await motor.suche(fen, { tiefe: 40, knoten, anzahl: 2 })
  if (!(a?.matt > 0)) return null
  // Beim Matt in einem Zug zählt in der App jedes Matt.
  if (a.matt === 1) return { uci: a.pv[0], in: 1, zweiter: 0 }
  if (b?.matt > 0 && b.matt <= a.matt) return null
  return { uci: a.pv[0], in: a.matt, zweiter: b ? Math.round(gewinnVon(b)) : 0 }
}

/** Die Lösung bis zum Matt. Der Gegner wehrt sich so lange wie möglich. */
async function loesung(motor, fen, knoten) {
  const spiel = new Chess(fen)
  const zuege = []
  const zweiter = []
  for (let rest = 0; ; rest--) {
    const z = await mattzug(motor, spiel.fen(), knoten)
    if (!z || z.in > LANG || (rest !== 0 && z.in !== rest)) return null
    rest = z.in
    zieh(spiel, z.uci)
    zuege.push(z.uci)
    zweiter.push(z.zweiter)
    if (spiel.isCheckmate()) break
    if (rest <= 1) return null
    const { varianten: [antwort] } = await motor.suche(spiel.fen(), { tiefe: 40, knoten, anzahl: 1 })
    zieh(spiel, antwort.pv[0])
    zuege.push(antwort.pv[0])
  }
  return zuege.length > 1 && ruhigerZug(fen, zuege) >= 0 ? { zuege, zweiter } : null
}
