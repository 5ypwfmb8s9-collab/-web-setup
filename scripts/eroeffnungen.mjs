// Baut das Eröffnungsbuch der App aus den Eröffnungsnamen von Lichess (gemeinfrei, CC0):
//   git clone https://github.com/lichess-org/chess-openings /pfad
//   node scripts/eroeffnungen.mjs /pfad
// Ergebnis: src/eroeffnung/buch.json mit allen Stellungen der Theorie und ihren deutschen Namen. Dazu gehören auch
// die Kurse (kurse.ts) und das Verzeichnis (verzeichnis.json): Nach jeder Änderung daran das Buch neu bauen.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { basis64, kennung } from '../src/eroeffnung/kennung.ts'
import { deutscherName } from './eroeffnungsnamen.mjs'
import { ausApp, src } from './motoren.mjs'

const quelle = process.argv[2]
if (!quelle) throw new Error('Aufruf: node scripts/eroeffnungen.mjs /pfad/zu/chess-openings')

const linien = ['a', 'b', 'c', 'd', 'e'].flatMap((band) =>
  readFileSync(join(quelle, `${band}.tsv`), 'utf8').trim().split('\n').slice(1).map((zeile) => {
    const [, name, pgn] = zeile.split('\t')
    return { name, zuege: pgn.split(/\s+/).filter((z) => !/^\d+\.+$/.test(z)) }
  }))
// Kurze Linien zuerst: So erbt jede Stellung den Namen der längsten benannten Linie davor.
linien.sort((a, b) => a.zuege.length - b.zuege.length)

const { KURSE, schritte } = await ausApp(`export { KURSE, schritte } from ${src('eroeffnung/kurse.ts')}`)
const verzeichnis = JSON.parse(readFileSync(new URL('../src/eroeffnung/verzeichnis.json', import.meta.url), 'utf8')).linien
// Ohne eigenen Namen: Sie erben den der letzten benannten Stellung auf ihrem Weg.
const weitere = [
  ...KURSE.flatMap((k) => k.linien.map((_, i) => ({ zuege: schritte(k, i).map(([san]) => san) }))),
  ...verzeichnis.map(([, zuege]) => ({ zuege: zuege.split(' ') })),
]

/** Kennung → { fen, name, genau } */
const stellungen = new Map()
for (const { name, zuege } of [...linien, ...weitere]) {
  const spiel = new Chess()
  let bisher = null
  zuege.forEach((san, i) => {
    spiel.move(san)
    const fen = spiel.fen()
    const k = kennung(fen)
    const epd = fen.split(' ').slice(0, 4).join(' ')
    const alt = stellungen.get(k)
    if (alt && alt.epd !== epd) throw new Error(`Zwei Stellungen mit derselben Kennung: ${alt.epd} und ${epd}`)
    const genau = name !== undefined && i === zuege.length - 1
    if (!alt) stellungen.set(k, { epd, name: genau ? name : bisher, genau })
    else if (genau && !alt.genau) Object.assign(alt, { name, genau })
    bisher = stellungen.get(k).name ?? bisher
  })
}

const namen = []
const nummer = new Map()
const nr = (text) => {
  if (!nummer.has(text)) {
    nummer.set(text, namen.length)
    namen.push(text)
  }
  return nummer.get(text)
}
nr('')
const buch = [...stellungen].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, s]) => k + basis64(nr(s.name ? deutscherName(s.name) : ''), 2)).join('')
writeFileSync(new URL('../src/eroeffnung/buch.json', import.meta.url), JSON.stringify({ namen, buch }) + '\n')
console.log(`${linien.length} benannte und ${weitere.length} weitere Linien, ${stellungen.size} Stellungen, ${namen.length} Namen, ${Math.round(buch.length / 1024)} KB`)
if (process.argv[3] === '--namen') console.log(namen.join('\n'))
