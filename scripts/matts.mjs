// Wählt zusätzliche Matts aus der offenen Puzzle-Datenbank von Lichess (Lizenz CC0) aus und schreibt
// src/taktik/matts.json. Sie gehören nur zu den Matt-Themen. Läuft nach scripts/aufgaben.mjs und dauert ein paar Minuten:
//
//   zstd -dc lichess_db_puzzle.csv.zst | node scripts/matts.mjs
//
// Damit „Matt gemischt“ wirklich bunt ist, zählt jede Aufgabe in mehreren Fächern: wie viele Züge es sind, welches
// Mattbild am Ende steht und welche Figuren zusammen matt setzen. In jedem Fach und Wertungsbereich kommen die
// beliebtesten Aufgaben dazu, bis es voll ist. Was in aufgaben.json schon steht, zählt mit.
//
// Format wie in aufgaben.json, ohne Eröffnung: [id, fen, "züge in UCI", wertung, wie oft gespielt, "themen", 0]
import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { createInterface } from 'node:readline'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { istThema } from '../src/taktik/themen.ts'
import { nachZuegen, schluss } from './schluss.mjs'

const VON = 400
const BEREICH = 200
/** So viele Aufgaben je Fach in den Wertungsbereichen ab 400, 600, 800 … Die meisten dort, wo man anfängt und besser wird. */
const JE_FACH = [90, 130, 130, 130, 130, 110, 90, 70, 50, 40]

if (isMainThread) await waehle()
else parentPort.postMessage(workerData.map(zerlege))

async function waehle() {
  const pfad = (datei) => new URL(`../src/taktik/${datei}`, import.meta.url)
  const lies = (datei) => JSON.parse(readFileSync(pfad(datei), 'utf8')).aufgaben.map(([id, fen, zuege, wertung, gespielt, themen]) => ({ id, fen, zuege, wertung, gespielt, themen: themen.split(' ') }))
  const lichess = lies('aufgaben.json')
  const schon = new Set(lichess.map((r) => r.id))
  /** Was zu lösen ist: die Stellung nach dem ersten Zug des Gegners. Zwei Aufgaben mit derselben wären doppelt. */
  const stellung = (r) => nachZuegen(r.fen, r.zuege.split(' ').slice(0, 1)).split(' ').slice(0, 4).join(' ')
  const stellungen = new Set([...lichess, ...lies('eigene.json')].map(stellung))
  const matt = (themen) => themen.some((t) => t.startsWith('mateIn'))
  const bereich = (r) => Math.floor((r.wertung - VON) / BEREICH)

  const kandidaten = []
  let gelesen = 0
  for await (const zeile of createInterface({ input: process.stdin })) {
    const [id, fen, zuege, w, abweichung, b, g, alle] = zeile.split(',')
    if (id === 'PuzzleId') continue
    gelesen++
    const r = { id, fen, zuege, wertung: Number(w), beliebt: Number(b), gespielt: Number(g), themen: alle.split(' ').filter(istThema) }
    if (!matt(r.themen) || r.beliebt < 88 || r.gespielt < 1000 || Number(abweichung) > 100) continue
    if (schon.has(id) || !(bereich(r) in JE_FACH) || zuege.split(' ').length > 10) continue
    kandidaten.push(r)
  }
  kandidaten.sort((a, b) => b.beliebt - a.beliebt || b.gespielt - a.gespielt || (a.id < b.id ? -1 : 1))

  const voll = new Map()
  const zaehle = (r) => r.faecher.forEach((f) => voll.set(`${f}/${bereich(r)}`, (voll.get(`${f}/${bereich(r)}`) ?? 0) + 1))
  for (const r of await zerlegeAlle(lichess.filter((r) => matt(r.themen)))) zaehle(r)
  const auswahl = []
  for (const r of await zerlegeAlle(kandidaten)) {
    if (!r.faecher.some((f) => (voll.get(`${f}/${bereich(r)}`) ?? 0) < JE_FACH[bereich(r)]) || stellungen.has(stellung(r))) continue
    zaehle(r)
    stellungen.add(stellung(r))
    auswahl.push(r)
  }
  auswahl.sort((a, b) => a.wertung - b.wertung || (a.id < b.id ? -1 : 1))
  const saetze = auswahl.map((r) => JSON.stringify([r.id, r.fen, r.zuege, r.wertung, r.gespielt, r.themen.join(' '), 0]))
  writeFileSync(pfad('matts.json'), `{"eroeffnungen":[],"aufgaben":[\n${saetze.join(',\n')}\n]}\n`)

  const summe = new Map()
  for (const [f, n] of voll) summe.set(f.split('/')[0], (summe.get(f.split('/')[0]) ?? 0) + n)
  console.log(`${gelesen} Zeilen gelesen, ${kandidaten.length} geprüft, ${auswahl.length} Matts geschrieben (${Math.round(saetze.join('').length / 1024)} KB)`)
  console.log('Zusammen mit aufgaben.json:', [...summe].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f}: ${n}`).join(', '))
}

/** Verteilt die Arbeit auf alle Kerne. */
async function zerlegeAlle(aufgaben) {
  const n = availableParallelism()
  const teile = Array.from({ length: n }, (_, i) => aufgaben.slice(Math.floor((i * aufgaben.length) / n), Math.floor(((i + 1) * aufgaben.length) / n)))
  return (await Promise.all(teile.map((teil) => new Promise((ok, schade) => new Worker(new URL(import.meta.url), { workerData: teil }).once('message', ok).once('error', schade))))).flat()
}

/** Länge, Mattbild und beteiligte Figuren. Ab drei Figuren gibt es zu viele Verbindungen, sie teilen sich ein Fach. */
function zerlege(r) {
  const { matt, themen } = schluss(r.fen, r.zuege, r.themen)
  const figuren = matt ? [...matt.geber, ...matt.helfer].map((f) => f.art).sort().join('') : ''
  return { ...r, themen, faecher: matt ? [`in ${r.zuege.split(' ').length / 2}`, figuren.length > 2 ? 'drei und mehr' : figuren, ...themen.filter((t) => t.endsWith('Mate'))] : [] }
}
