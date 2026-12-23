// Prüft jeden Zug der Eröffnungskurse mit Stockfish (großes Netz) und zeigt, wo ein Zug klar schlechter ist als der beste:
//
//   node scripts/kurse_pruefen.mjs <arbeitsordner> [grenze in Hundertstelbauern, sonst 45]
//
// Gambits und Fallen dürfen auffallen. Alles andere gehört angesehen, bevor es jemand auswendig lernt.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { GROSS, ausApp, rechne, src } from './motoren.mjs'

const [ordner = 'kurse', grenze = 45] = process.argv.slice(2)
const { KURSE, zuegeDer } = await ausApp(`export { KURSE, zuegeDer } from ${src('eroeffnung/kurse.ts')}`)

const linien = KURSE.flatMap((k) => k.linien.map((l, i) => ({ k, l, i, zuege: zuegeDer(k, i) })))
const stellungen = [...new Set(linien.flatMap(({ zuege }) => [zuege[0].before, ...zuege.map((z) => z.after)]))].filter((fen) => !new Chess(fen).isGameOver())
// Schon gerechnete Stellungen bleiben liegen: Nach einer Änderung kommen nur die neuen dazu.
mkdirSync(resolve(ordner), { recursive: true })
const datei = join(resolve(ordner), 'stellungen.jsonl')
const wert = new Map(existsSync(datei) ? readFileSync(datei, 'utf8').split('\n').filter(Boolean).map((z) => JSON.parse(z)).map((s) => [s.fen, s]) : [])
await rechne(stellungen.filter((fen) => !wert.has(fen)), GROSS, async (motor, fen) => {
  const { varianten: [v] } = await motor.suche(fen, { tiefe: 22, knoten: 350_000, anzahl: 1 })
  const satz = { fen, cp: v.matt === undefined ? v.cp : Math.sign(v.matt) * 1000, zug: new Chess(fen).move({ from: v.pv[0].slice(0, 2), to: v.pv[0].slice(2, 4), promotion: v.pv[0][4] }).san }
  wert.set(fen, satz)
  appendFileSync(datei, `${JSON.stringify(satz)}\n`)
})
const matt = (fen) => (new Chess(fen).isCheckmate() ? { cp: -1000 } : { cp: 0 })

let auffaellig = 0
for (const { k, l, i, zuege } of linien) {
  zuege.forEach((z, n) => {
    if (l.ab && n < l.ab) return
    const vorher = wert.get(z.before)
    const nachher = wert.get(z.after) ?? matt(z.after)
    const verlust = vorher.cp + nachher.cp
    if (verlust < grenze) return
    auffaellig++
    const wer = z.color === k.farbe ? 'DU    ' : 'Gegner'
    console.log(`${wer} ${k.id}:${i} ${Math.floor(n / 2) + 1}${z.color === 'w' ? '.' : '…'} ${z.san}  -${verlust}  (besser ${vorher.zug}, danach ${z.color === 'w' ? -nachher.cp : nachher.cp} für Weiß)`)
  })
  const ende = wert.get(zuege.at(-1).after) ?? matt(zuege.at(-1).after)
  const fuerDich = (zuege.at(-1).color === k.farbe ? -1 : 1) * ende.cp
  if (fuerDich < -60) console.log(`ENDE   ${k.id}:${i} „${l.titel}“ steht ${fuerDich} für dich`)
}
console.log(`${linien.length} Linien, ${stellungen.length} Stellungen, ${auffaellig} auffällige Züge`)
process.exit(0)
