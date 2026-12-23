// Gemeinsames für die Skripte, die mit Stockfish viele Stellungen durchrechnen: mehrere Prozesse
// nebeneinander, Runden, die sich nach einem Abbruch fortsetzen lassen, und Teile der App als Modul.
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { rolldown } from 'rolldown'

export const LEICHT = 'stockfish-19-lite-single.js'
export const GROSS = 'stockfish-19-single.js'
const MOTOREN = Math.max(1, Math.min(3, availableParallelism() - 1))

/** Pfad einer Datei der App als Text für einen Import. */
export const src = (pfad) => JSON.stringify(resolve(import.meta.dirname, '../src', pfad))

/** Baut aus dem Quelltext der App ein Modul mit den Teilen, die ein Skript braucht. */
export async function ausApp(eingang) {
  const bau = await rolldown({
    input: 'eingang',
    platform: 'node',
    logLevel: 'silent',
    plugins: [{ name: 'eingang', resolveId: (id) => (id === 'eingang' ? id : null), load: (id) => (id === 'eingang' ? eingang : null) }],
  })
  const ordner = mkdtempSync(join(tmpdir(), 'zentrum-'))
  const { output } = await bau.write({ dir: ordner, format: 'esm', entryFileNames: 'app.mjs' })
  return import(pathToFileURL(join(ordner, output[0].fileName)).href)
}

const { Variantensammler } = await ausApp(`export { Variantensammler } from ${src('engine/uci.ts')}`)

const lies = (datei) => readFileSync(datei, 'utf8').split('\n').filter(Boolean).map((z) => JSON.parse(z))

/** Runden legen ihr Ergebnis im Ordner ab. Fertige Runden werden beim nächsten Lauf nur gelesen. */
export function runden(ordner) {
  mkdirSync(ordner, { recursive: true })
  return async function runde(name, arbeite) {
    const datei = join(ordner, `${name}.jsonl`)
    if (!existsSync(datei)) {
      const halb = `${datei}.halb`
      writeFileSync(halb, '')
      await arbeite((satz) => appendFileSync(halb, `${JSON.stringify(satz)}\n`))
      renameSync(halb, datei)
    }
    const saetze = lies(datei)
    console.log(`${name}: ${saetze.length}`)
    return saetze
  }
}

/** Verteilt die Arbeit auf mehrere Prozesse von Stockfish. `genug` beendet sie vorzeitig. */
export async function rechne(stellungen, datei, arbeite, genug = () => false) {
  let naechste = 0
  await Promise.all(Array.from({ length: MOTOREN }, async () => {
    const motor = await neuerMotor(datei)
    while (naechste < stellungen.length && !genug()) await arbeite(motor, stellungen[naechste++])
    motor.ende()
  }))
}

async function neuerMotor(datei) {
  const p = spawn(process.execPath, [resolve(import.meta.dirname, '../node_modules/stockfish/bin', datei)], { stdio: ['pipe', 'pipe', 'ignore'] })
  const zeilen = createInterface({ input: p.stdout })[Symbol.asyncIterator]()
  const sende = (text) => p.stdin.write(`${text}\n`)
  const bis = async (anfang, lies) => {
    for (;;) {
      const { value, done } = await zeilen.next()
      if (done) throw new Error('Stockfish hat sich beendet')
      lies?.(value)
      if (value.startsWith(anfang)) return
    }
  }
  sende('uci')
  await bis('uciok')
  return {
    ende: () => p.kill(),
    // Begrenzt nach Knoten statt nach Zeit: So kommt auf jedem Rechner dasselbe heraus.
    async suche(fen, { tiefe, knoten, anzahl }) {
      sende(`setoption name MultiPV value ${anzahl}`)
      sende(`position fen ${fen}`)
      const sammler = new Variantensammler(anzahl)
      sende(`go depth ${tiefe} nodes ${knoten}`)
      await bis('bestmove', (z) => sammler.lies(z))
      const varianten = sammler.varianten()
      return { varianten, tiefe: varianten[0]?.tiefe ?? 0 }
    },
  }
}
