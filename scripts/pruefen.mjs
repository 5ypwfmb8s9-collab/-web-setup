// Lint, Unit-Tests und Build zugleich. Zeigt nur, was schiefging, damit die Ausgabe kurz bleibt.
import { spawn, spawnSync } from 'node:child_process'

spawnSync('node', ['scripts/copy-engine.mjs'], { stdio: 'ignore' })

const lauf = (name, befehl) => new Promise((fertig) => {
  const beginn = Date.now()
  let text = ''
  const p = spawn(befehl, { shell: true, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: undefined } })
  p.stdout.on('data', (d) => { text += d })
  p.stderr.on('data', (d) => { text += d })
  p.on('close', (code) => fertig({ name, gut: code === 0, text, dauer: Math.round((Date.now() - beginn) / 1000) }))
})

const ergebnisse = await Promise.all([
  lauf('Lint', 'npx oxlint'),
  lauf('Unit-Tests', 'npx vitest run'),
  lauf('Build', 'npx tsc -b && npx vite build'),
])
for (const e of ergebnisse) {
  console.log(`${e.gut ? 'grün' : 'ROT '}  ${e.name} (${e.dauer} s)`)
  if (e.gut) continue
  const zeilen = e.text.split('\n')
  const erste = Math.max(0, zeilen.findIndex((z) => /FAIL|error|Error/.test(z)))
  console.log(zeilen.slice(erste, erste + 60).join('\n'))
}
process.exitCode = ergebnisse.every((e) => e.gut) ? 0 : 1
