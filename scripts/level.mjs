// Sucht für jedes Level passende Aufgaben aus src/taktik/aufgaben.json aus (Lichess, CC0) und schreibt
// src/level/level.json. Aufruf: node scripts/level.mjs
// Die Wahl ist fest: Level 37 ist bei jedem dasselbe und bleibt es, solange sich die Datenbank nicht ändert.
import { readFileSync, writeFileSync } from 'node:fs'
import { ANZAHL, planVon } from '../src/level/welten.ts'

const pfad = (p) => new URL(`../src/${p}`, import.meta.url)
const alle = JSON.parse(readFileSync(pfad('taktik/aufgaben.json'), 'utf8')).aufgaben
  .map(([id, fen, zuege, wertung, gespielt, themen]) => ({ id, fen, zuege, wertung, gespielt, themen: themen.split(' '), laenge: zuege.split(' ').length / 2, farbe: fen.split(' ')[1] }))

const vergeben = new Set()
const level = []
for (let nr = 1; nr <= ANZAHL; nr++) {
  const plan = planVon(nr)
  const laengste = plan.welt < 3 ? 2 : plan.welt < 7 ? 3 : 4
  const wahl = []
  for (const [i, thema] of plan.themen.entries()) {
    const ziel = plan.wertung + i * 15
    const bewerte = (a) => Math.abs(a.wertung - ziel) + (wahl.at(-1)?.farbe === a.farbe ? 25 : 0) - Math.min(40, Math.log2(a.gespielt + 1) * 3)
    const passend = alle.filter((a) => a.themen.includes(thema) && a.laenge <= laengste && !vergeben.has(a.id))
    const beste = passend.reduce((x, y) => (bewerte(y) < bewerte(x) ? y : x))
    vergeben.add(beste.id)
    wahl.push(beste)
  }
  wahl.sort((a, b) => a.wertung - b.wertung)
  level.push(wahl.map((a) => [a.id, a.fen, a.zuege, a.wertung, a.gespielt, a.themen.join(' '), 0]))
}
writeFileSync(pfad('level/level.json'), `[\n${level.map((l) => JSON.stringify(l)).join(',\n')}\n]\n`)

for (let w = 0; w < ANZAHL / 10; w++) {
  const l = level.slice(w * 10, w * 10 + 10)
  console.log(`Welt ${w + 1}:`, l.map((x) => Math.round(x.reduce((s, a) => s + a[3], 0) / x.length)).join(' '))
}
