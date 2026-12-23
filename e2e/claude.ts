// Die Claude-API, NACHGESTELLT für Browsertests. Sie antwortet mit festen Sätzen im echten Format.
// Damit lässt sich prüfen, wie die App sich verhält. Über die Güte echter Texte sagt das nichts.
import type { Page, Request } from '@playwright/test'

/** Kein echter Schlüssel. */
export const SCHLUESSEL = 'sk-ant-nur-fuer-browsertests'
export const GUT = 'Du kämpfst sofort um die Mitte und machst Platz für Läufer und Dame.'
export const FALSCH = 'Damit gewinnst du die Dame auf h9 und setzt matt.'

type Art = 'gut' | 'falsch' | '401' | '529' | 'offline'
export interface Schnittstelle { art: Art; anfragen: Request[] }

function antwort(anfrage: string, art: Art): string {
  const { model, system, messages } = JSON.parse(anfrage) as { model: string; system: { text: string }[]; messages: { content: string }[] }
  const nummern = [...messages[0].content.matchAll(/^(\d+)\. (?:Spieler|Gegner): /gm)].map((m) => Number(m[1]))
  const folge = nummern.slice(0, nummern.indexOf(1, 1) > 0 ? nummern.indexOf(1, 1) : undefined)
  const text = system[0].text.includes('- urteil:')
    ? { urteil: art === 'falsch' ? FALSCH : GUT, besser: null, gegner: 'Der Gegner will dir die Mitte nicht überlassen.', merksatz: 'Wer die Mitte beherrscht, hat für alle Figuren mehr Platz.' }
    : system[0].text.includes('- plan:')
      ? { plan: 'Bring deine Leichtfiguren ins Spiel und rochiere bald.', zuege: folge.map((nr) => ({ nr, text: `Das ist die Idee zu Zug Nummer ${nr}.` })), andere: [], achtung: null }
      : { idee: 'Der König hat keine freien Felder mehr.', zuege: folge.map((nr) => ({ nr, text: 'Der Angriff geht weiter.' })), versuch: null, merksatz: 'Prüf zuerst alle Schachgebote.' }
  const ereignisse = [
    { type: 'message_start', message: { id: 'msg_test', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ...JSON.stringify(text).match(/[\s\S]{1,40}/g)!.map((t) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } })),
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ]
  return ereignisse.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('')
}

export async function stelleNach(page: Page, art: Art = 'gut'): Promise<Schnittstelle> {
  const s: Schnittstelle = { art, anfragen: [] }
  const kopf = { 'access-control-allow-origin': '*', 'x-should-retry': 'false' }
  await page.route('https://api.anthropic.com/**', async (route) => {
    const anfrage = route.request()
    s.anfragen.push(anfrage)
    const fehler = (status: number, type: string) => route.fulfill({ status, headers: kopf, json: { type: 'error', error: { type, message: type } } })
    if (s.art === 'offline') return route.abort('internetdisconnected')
    if (s.art === '401') return fehler(401, 'authentication_error')
    if (s.art === '529') return fehler(529, 'overloaded_error')
    if (anfrage.method() === 'GET') return route.fulfill({ headers: kopf, json: { id: 'claude-opus-5-6', type: 'model', display_name: 'Opus', created_at: '2026-01-01T00:00:00Z' } })
    return route.fulfill({ headers: { ...kopf, 'content-type': 'text/event-stream' }, body: antwort(anfrage.postData()!, s.art) })
  })
  return s
}
