// Wählt Taktikaufgaben aus der offenen Puzzle-Datenbank von Lichess (Lizenz CC0) aus:
//
//   git clone https://github.com/lichess-org/chess-openings /pfad
//   zstd -dc lichess_db_puzzle.csv.zst | node scripts/aufgaben.mjs /pfad
//
// Für jedes Thema und jeden Wertungsbereich (Schritte von 200) kommen die beliebtesten Aufgaben dazu. So findet
// die App für jede Spielstärke etwas Passendes. Dasselbe gilt für die Eröffnungen: Zu jeder Familie aus
// src/eroeffnung/verzeichnis.json gibt es Aufgaben aus Partien, die so begonnen haben. Dazu kommt ein Vorrat
// für die „Aufgabe des Tages“. Die Datenbank liegt nicht im Repo, nur die ausgewählten Aufgaben.
//
// Format: [id, fen, "züge in UCI", wertung, wie oft gespielt, "themen", 1 = Tagesaufgabe, Nummer der Eröffnung]
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { istThema } from '../src/taktik/themen.ts'
import { deutscherName } from './eroeffnungsnamen.mjs'
import { schluss } from './schluss.mjs'

const [eroeffnungen] = process.argv.slice(2)
if (!eroeffnungen) throw new Error('Aufruf: zstd -dc lichess_db_puzzle.csv.zst | node scripts/aufgaben.mjs /pfad/zu/chess-openings')
const ZIEL = resolve(import.meta.dirname, '../src/taktik/aufgaben.json')

/** So viele Aufgaben je Wertungsbereich: von den Themen, die jeder braucht, mehr als von den besonderen. */
const JE_THEMA = new Map([
  ...[
    'opening', 'middlegame', 'endgame', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'hangingPiece', 'trappedPiece',
    'deflection', 'attraction', 'capturingDefender', 'sacrifice', 'quietMove', 'intermezzo', 'defensiveMove',
    'mateIn1', 'mateIn2', 'mateIn3', 'backRankMate', 'smotheredMate', 'promotion', 'advancedPawn', 'enPassant',
  ].map((t) => [t, 80]),
  ...[
    'attackingF2F7', 'kingsideAttack', 'exposedKing', 'discoveredCheck', 'xRayAttack', 'interference', 'clearance', 'zugzwang', 'mateIn4',
    'operaMate', 'anastasiaMate', 'arabianMate', 'epauletteMate', 'bodenMate', 'pillsburysMate',
    'pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame',
  ].map((t) => [t, 40]),
])
const JE_EROEFFNUNG = 10
const BEREICH = 200
const [VON, BIS] = [400, 2400]
const TAGESAUFGABEN = 400

const familie = familien()
const namen = [...new Set(familie.values())].sort((a, b) => a.localeCompare(b, 'de'))
/** Je Thema oder Eröffnung und Bereich die besten Aufgaben, die beste zuerst. */
const beste = new Map()
const tag = []
let gelesen = 0

for await (const zeile of createInterface({ input: process.stdin })) {
  // In den Spalten, die hier zählen, kommt kein Komma vor.
  const [id, fen, zuege, w, abweichung, b, g, alle, , oeffnung] = zeile.split(',')
  if (id === 'PuzzleId') continue
  gelesen++
  const [wertung, beliebt, gespielt] = [Number(w), Number(b), Number(g)]
  if (wertung < VON || wertung >= BIS || beliebt < 85 || gespielt < 300 || Number(abweichung) > 100) continue
  // Seltene Mattbilder wie das Hakenmatt stehen dabei, entscheiden aber nicht über die Auswahl.
  const themen = alle.split(' ').filter(istThema)
  if (!themen.some((t) => JE_THEMA.has(t))) continue
  const r = { id, fen, zuege, wertung, beliebt, gespielt, themen, eroeffnung: familie.get(oeffnung?.split(' ')[0]) }
  if (beliebt >= 88 && gespielt >= 1500 && Number(abweichung) <= 90) {
    for (const t of themen) if (JE_THEMA.has(t)) nimm(t, r, JE_THEMA.get(t))
    if (beliebt >= 94 && gespielt >= 10_000 && wertung >= 1000 && wertung < 1800) {
      // Feste, aber gut gemischte Reihenfolge über einen Hash der Kennung
      tag.push([createHash('sha1').update(id).digest('hex'), r])
    }
  }
  // Aus seltenen Eröffnungen gibt es weniger Aufgaben, deshalb gelten hier die weiteren Grenzen.
  if (r.eroeffnung && wertung < 2200) nimm(r.eroeffnung, r, JE_EROEFFNUNG)
}

const auswahl = new Map([...beste.values()].flat().map((r) => [r.id, r]))
for (const [, r] of tag.sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, TAGESAUFGABEN)) auswahl.set(r.id, { ...r, tag: true })
const aufgaben = [...auswahl.values()].sort((a, b) => a.wertung - b.wertung || (a.id < b.id ? -1 : 1))
for (const r of aufgaben) if (r.themen.some((t) => t.endsWith('Mate'))) r.themen = schluss(r.fen, r.zuege, r.themen).themen
const saetze = aufgaben.map((r) => JSON.stringify([r.id, r.fen, r.zuege, r.wertung, r.gespielt, r.themen.join(' '), r.tag ? 1 : 0, ...(r.eroeffnung ? [namen.indexOf(r.eroeffnung)] : [])]))
writeFileSync(ZIEL, `{"eroeffnungen":${JSON.stringify(namen)},"aufgaben":[\n${saetze.join(',\n')}\n]}\n`)

const zaehle = (von) => Object.fromEntries(von.map((x) => [x, aufgaben.filter((r) => r.eroeffnung === x || r.themen.includes(x)).length]).sort((a, b) => b[1] - a[1]))
console.log(`${gelesen} Zeilen gelesen, ${aufgaben.length} Aufgaben geschrieben (${Math.round(saetze.join('').length / 1024)} KB)`)
console.log(zaehle([...JE_THEMA.keys()]))
console.log(zaehle(namen))

/** Merkt sich eine Aufgabe, wenn sie zu den besten ihres Fachs gehört. */
function nimm(art, r, platz) {
  const fach = `${art}/${Math.floor(r.wertung / BEREICH)}`
  if (!beste.has(fach)) beste.set(fach, [])
  const liste = beste.get(fach)
  const besser = (a, b) => a.beliebt - b.beliebt || a.gespielt - b.gespielt || (a.id < b.id ? -1 : 1)
  if (liste.length >= platz && besser(r, liste.at(-1)) < 0) return
  const stelle = liste.findIndex((x) => besser(r, x) > 0)
  liste.splice(stelle < 0 ? liste.length : stelle, 0, r)
  if (liste.length > platz) liste.pop()
}

/** Kennzeichen der Eröffnungen in der Datenbank („Sicilian_Defense“) und die deutsche Familie im Verzeichnis. */
function familien() {
  const verzeichnis = JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/eroeffnung/verzeichnis.json'), 'utf8'))
  const bekannt = new Set(verzeichnis.linien.map(([name]) => name.split('|')[0]))
  const karte = new Map([['Russian_Game', 'Russische Verteidigung'], ['Englund_Gambit_Complex', 'Englund-Gambit'], ['Englund_Gambit_Complex_Declined', 'Englund-Gambit'], ['Giuoco_Piano', 'Italienische Partie']])
  for (const band of 'abcde') {
    for (const zeile of readFileSync(join(eroeffnungen, `${band}.tsv`), 'utf8').trim().split('\n').slice(1)) {
      const englisch = zeile.split('\t')[1].split(':')[0]
      const deutsch = deutscherName(englisch, true)?.split('|')[0]
      if (bekannt.has(deutsch)) karte.set(englisch.normalize('NFD').replace(/[\u0300-\u036f'.,]/g, '').replaceAll(' ', '_'), deutsch)
    }
  }
  return karte
}
