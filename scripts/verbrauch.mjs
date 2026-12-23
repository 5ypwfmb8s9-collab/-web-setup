// Zählt den Claude-Verbrauch der Sitzungen, deren Protokolle auf diesem Rechner liegen. Gibt nur Summen aus, keine Inhalte.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const ordner = join(homedir(), '.claude', 'projects', process.cwd().replace(/[^A-Za-z0-9]/g, '-'))
if (!existsSync(ordner)) {
  console.log('Auf diesem Rechner liegen keine Protokolle zu diesem Projekt.')
  process.exit()
}
// Eine Antwort steht oft in mehreren Zeilen. Es zählt je Kennung die letzte.
const antworten = new Map()
for (const datei of readdirSync(ordner, { recursive: true }).filter((d) => d.endsWith('.jsonl'))) {
  for (const zeile of readFileSync(join(ordner, datei), 'utf8').split('\n')) {
    if (!zeile.includes('"usage"')) continue
    try {
      const { type, message } = JSON.parse(zeile)
      if (type === 'assistant' && message.usage && message.model !== '<synthetic>') antworten.set(message.id, { ...message, agent: datei.includes('subagents') })
    } catch { /* Die letzte Zeile kann noch unvollständig sein. */ }
  }
}
const summen = {}
for (const { model, usage: u, agent } of antworten.values()) {
  const s = (summen[`${model}${agent ? ' (Agent)' : ''}`] ??= { Antworten: 0, 'Eingabe neu': 0, 'aus Zwischenspeicher': 0, Ausgabe: 0 })
  s.Antworten++
  s['Eingabe neu'] += u.input_tokens + (u.cache_creation_input_tokens ?? 0)
  s['aus Zwischenspeicher'] += u.cache_read_input_tokens ?? 0
  s.Ausgabe += u.output_tokens
}
console.log('Verbrauch in Tokens. Was davon auf das Guthaben zählt, steht in Claude unter „Nutzung“.')
console.table(summen)
