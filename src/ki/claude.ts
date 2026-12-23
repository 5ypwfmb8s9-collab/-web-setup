// Verbindung zur Claude-API, direkt aus dem Browser mit dem eigenen Schlüssel des Nutzers.
// Das SDK wird erst geladen, wenn es gebraucht wird.
import { aendere, einstellung } from '../speicher/einstellungen'
import { kosten, modellZu, type Tokens } from './modelle'

export type KiFehler =
  | 'schluessel' | 'guthaben' | 'zugriff' | 'aufbewahrung' | 'zu-viele' | 'ueberlastet' | 'offline' | 'abgelehnt' | 'unbrauchbar' | 'unbekannt'

/** Was los ist und was hilft. */
export const FEHLER_TEXT: Record<KiFehler, string> = {
  schluessel: 'Claude nimmt den API-Schlüssel nicht an. Trag ihn neu ein.',
  guthaben: 'Auf deinem API-Konto ist kein Guthaben mehr. Lade es in der Claude Console auf.',
  zugriff: 'Dein Schlüssel darf dieses Modell nicht benutzen. Wähle ein anderes.',
  aufbewahrung: 'Dieses Modell braucht ein Konto mit 30 Tagen Datenspeicherung. Wähle ein anderes.',
  'zu-viele': 'Gerade waren es zu viele Anfragen, oder dein Ausgabenlimit ist erreicht. Versuch es gleich noch einmal.',
  ueberlastet: 'Claude ist gerade überlastet. Versuch es gleich noch einmal.',
  offline: 'Claude ist nicht erreichbar. Prüf deine Internetverbindung.',
  abgelehnt: 'Claude hat zu dieser Stellung keinen Text geschrieben.',
  unbrauchbar: 'Die Antwort von Claude war unvollständig.',
  unbekannt: 'Bei der Anfrage an Claude ist etwas schiefgegangen.',
}

/** Diese Fehler verschwinden nicht von selbst, sondern erst mit anderen Einstellungen. */
export const BRAUCHT_EINSTELLUNG: ReadonlySet<KiFehler> = new Set(['schluessel', 'guthaben', 'zugriff', 'aufbewahrung'])

type Sdk = typeof import('@anthropic-ai/sdk')
let geladen: Promise<Sdk> | null = null

function ladeSdk(): Promise<Sdk> {
  geladen ??= import('@anthropic-ai/sdk').catch((e: unknown) => {
    geladen = null
    throw e
  })
  return geladen
}

/** Wartezeiten: Kommt so lange gar nichts, bricht die App ab und zeigt ihren eigenen Text. */
const ZEITLIMIT_MS = 60_000
const STILLE_MS = 35_000

function verbinde({ default: Anthropic }: Sdk, schluessel: string) {
  return new Anthropic({
    apiKey: schluessel,
    // Der Schlüssel gehört dem Nutzer selbst und liegt nur auf seinem Gerät.
    dangerouslyAllowBrowser: true,
    maxRetries: 1,
    timeout: ZEITLIMIT_MS,
    streamIdleTimeout: STILLE_MS,
    logLevel: 'off',
  })
}

function deute(sdk: Sdk | null, e: unknown): KiFehler {
  if (!sdk) return 'offline'
  const { APIError, APIConnectionError, AuthenticationError, PaymentRequiredError, PermissionDeniedError, NotFoundError, RateLimitError, InternalServerError } = sdk
  if (e instanceof APIConnectionError) return 'offline'
  if (e instanceof AuthenticationError) return 'schluessel'
  if (e instanceof PaymentRequiredError) return 'guthaben'
  if (e instanceof PermissionDeniedError || e instanceof NotFoundError) return 'zugriff'
  if (e instanceof RateLimitError) return 'zu-viele'
  if (e instanceof InternalServerError) return 'ueberlastet'
  if (e instanceof APIError) {
    if (/credit balance/i.test(e.message)) return 'guthaben'
    if (/data retention/i.test(e.message)) return 'aufbewahrung'
  }
  return 'unbekannt'
}

/** Prüft Schlüssel und Modell, ohne dass es etwas kostet. null heißt: alles in Ordnung. */
export async function pruefeSchluessel(schluessel: string, modell: string): Promise<KiFehler | null> {
  let sdk: Sdk | null = null
  try {
    sdk = await ladeSdk()
    await verbinde(sdk, schluessel).models.retrieve(modell)
    return null
  } catch (e) {
    return deute(sdk, e)
  }
}

export interface Anfrage {
  /** Bleibt bei jeder Anfrage gleich und wird deshalb zwischengespeichert. */
  system: string
  daten: string
  schema: Record<string, unknown>
}

/** Platz für das Nachdenken und den Text. Bezahlt wird nur, was wirklich geschrieben wird. */
const MAX_TOKENS = 6000

function verbuche(modell: string, t: Tokens | undefined, fertig: boolean) {
  if (!t) return
  const alt = einstellung('kiVerbrauch')
  aendere('kiVerbrauch', { texte: alt.texte + (fertig ? 1 : 0), dollar: alt.dollar + kosten(modellZu(modell), t) })
}

/** Stellt eine Frage. `beiText` bekommt den bisherigen Text, sobald neuer ankommt. */
export async function frageClaude(
  a: Anfrage, ki: { schluessel: string; modell: string }, signal: AbortSignal, beiText: (bisher: string) => void,
): Promise<{ text: string } | { fehler: KiFehler | 'abgebrochen' }> {
  let sdk: Sdk | null = null
  try {
    sdk = await ladeSdk()
    if (signal.aborted) return { fehler: 'abgebrochen' }
    const { ersatz } = modellZu(ki.modell)
    const strom = verbinde(sdk, ki.schluessel).beta.messages.stream({
      model: ki.modell,
      max_tokens: MAX_TOKENS,
      ...(ersatz ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      system: [{ type: 'text', text: a.system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: a.daten }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: a.schema } },
    })
    const halt = () => strom.abort()
    signal.addEventListener('abort', halt)
    try {
      strom.on('text', (_neu, bisher) => beiText(bisher))
      const antwort = await strom.finalMessage()
      verbuche(antwort.model, antwort.usage, antwort.stop_reason === 'end_turn')
      if (antwort.stop_reason === 'refusal') return { fehler: 'abgelehnt' }
      const text = antwort.content.findLast((b) => b.type === 'text')?.text
      return antwort.stop_reason === 'end_turn' && text ? { text } : { fehler: 'unbrauchbar' }
    } catch (e) {
      // Auch ein abgebrochener Aufruf kostet, was bis dahin verarbeitet war.
      verbuche(ki.modell, strom.currentMessage?.usage, false)
      throw e
    } finally {
      signal.removeEventListener('abort', halt)
    }
  } catch (e) {
    return { fehler: signal.aborted ? 'abgebrochen' : deute(sdk, e) }
  }
}
