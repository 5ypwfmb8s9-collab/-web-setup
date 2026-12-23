// Welches Stockfish-Netz läuft? „lite“ (1,8 MB) ist immer dabei. „voll“ ist das große
// Turniernetz (rund 95 MB). Es wird nur auf Wunsch geladen und bleibt danach auf dem Gerät.

export type Netz = 'lite' | 'voll'
export const STANDARD_NETZ: Netz = 'lite'

/** Name enthält die Version, damit ein neues Netz nie mit einem alten verwechselt wird. */
export const NETZ_SPEICHER = 'zentrum-netz-19'
export const VOLL_BYTES = 99_169_054

const ordner = () => `${import.meta.env.BASE_URL}engine/`
const voll = (datei: string) => new URL(ordner() + datei, location.href).href
/** Von hier wird geladen, und nur, wenn der Nutzer es verlangt. */
const quelle = () => voll('stockfish-voll.wasm')
/**
 * Unter diesem Namen liegt das Netz auf dem Gerät, und hier sucht es auch stockfish-gross.js.
 * Auf dem Server gibt es diese Datei nicht. Fehlt das Netz auf dem Gerät, scheitert der Start also,
 * statt dass unbemerkt jedes Mal 95 MB aus dem Internet kommen.
 */
const gespeichert = () => voll('stockfish-gross.wasm')

function cacheVorhanden(): boolean {
  return typeof caches !== 'undefined'
}

export async function vollGeladen(): Promise<boolean> {
  if (!cacheVorhanden()) return false
  try {
    const cache = await caches.open(NETZ_SPEICHER)
    return (await cache.match(gespeichert())) !== undefined
  } catch {
    return false
  }
}

/** Adresse des Workers mit dem kleinen Netz. */
export const kleinesNetz = () => `${ordner()}stockfish.js`

/**
 * Adresse des Workers mit dem großen Netz oder null, wenn es nicht auf dem Gerät liegt.
 * `freigeben` gehört aufgerufen, sobald die Engine läuft, sonst bleiben 95 MB belegt.
 */
export async function grossesNetz(): Promise<{ adresse: string; freigeben: () => void } | null> {
  if (!cacheVorhanden()) return null
  try {
    const treffer = await (await caches.open(NETZ_SPEICHER)).match(gespeichert())
    if (!treffer) return null
    // Im Alltag liefert der Service Worker die Datei direkt aus dem Speicher.
    if (navigator.serviceWorker?.controller) return { adresse: `${ordner()}stockfish-gross.js`, freigeben: () => undefined }
    const blob = URL.createObjectURL(await treffer.blob())
    // Ohne Service Worker liest die Engine die Adresse ihrer Datei aus dem Teil hinter dem #.
    return { adresse: `${ordner()}stockfish-gross.js#${encodeURIComponent(blob)}`, freigeben: () => URL.revokeObjectURL(blob) }
  } catch {
    // Speicher nicht lesbar: dann läuft das kleine Netz.
    return null
  }
}

/** Lädt das große Netz mit Fortschritt und legt es dauerhaft ab. */
export async function ladeVoll(fortschritt: (anteil: number) => void, signal: AbortSignal): Promise<void> {
  const antwort = await fetch(quelle(), { signal, cache: 'no-store' })
  if (!antwort.ok || !antwort.body) throw new Error('Der Server hat die Datei nicht geliefert.')
  const leser = antwort.body.getReader()
  const teile: Uint8Array<ArrayBuffer>[] = []
  let geladen = 0
  for (;;) {
    const { done, value } = await leser.read()
    if (done) break
    teile.push(value as Uint8Array<ArrayBuffer>)
    geladen += value.length
    fortschritt(Math.min(1, geladen / VOLL_BYTES))
  }
  if (geladen !== VOLL_BYTES) throw new Error('Der Download ist unvollständig.')
  const cache = await caches.open(NETZ_SPEICHER)
  await cache.put(gespeichert(), new Response(new Blob(teile, { type: 'application/wasm' }), { headers: { 'Content-Type': 'application/wasm' } }))
}

export async function loescheVoll(): Promise<void> {
  if (cacheVorhanden()) await caches.delete(NETZ_SPEICHER)
}
