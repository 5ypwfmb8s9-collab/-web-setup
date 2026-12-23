// Service Worker: Nach dem ersten Besuch läuft die ganze App auch ohne Internet.
// Beim Build trägt vite.config.ts hier alle Dateien und eine Fassung ein, die sich mit dem Inhalt ändert.
const FASSUNG = 'entwicklung'
const DATEIEN = []

const APP_SPEICHER = `zentrum-app-${FASSUNG}`
/** Das große Stockfish-Netz (95 MB) speichert die App selbst, siehe src/engine/netz.ts. Es überlebt jede neue Fassung. */
const NETZ_SPEICHER = /^zentrum-netz-/
const NETZ_DOWNLOAD = 'engine/stockfish-voll.wasm'
const BASIS = self.registration.scope
/** Bei langsamem Netz startet die App nach dieser Zeit mit der gespeicherten Fassung. */
const NETZ_FRIST_MS = 2500

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(APP_SPEICHER)
      // „reload“ umgeht den Zwischenspeicher des Browsers, sonst landen alte Dateien in der neuen Fassung.
      .then((speicher) => speicher.addAll(DATEIEN.map((d) => new Request(new URL(d, BASIS), { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

/** Löscht die Dateien älterer Fassungen. */
async function raeumeAuf() {
  const alt = (await caches.keys()).filter((n) => n.startsWith('zentrum-') && n !== APP_SPEICHER && !NETZ_SPEICHER.test(n))
  await Promise.all(alt.map((n) => caches.delete(n)))
}

/** Sucht nur in dieser Fassung und im großen Netz, nie in Resten einer älteren. */
async function gespeichert(anfrage) {
  const netze = (await caches.keys()).filter((n) => NETZ_SPEICHER.test(n))
  for (const cacheName of [APP_SPEICHER, ...netze]) {
    const treffer = await caches.match(anfrage, { cacheName, ignoreVary: true })
    if (treffer) return treffer
  }
}

self.addEventListener('activate', (e) => {
  e.waitUntil(raeumeAuf().then(() => self.clients.claim()))
})

/** Startseite: frisch aus dem Netz, damit neue Fassungen sofort ankommen. Ohne oder mit langsamem Netz aus dem Speicher. */
async function startseite() {
  const adresse = new URL('index.html', BASIS).href
  const frisch = fetch(adresse, { cache: 'no-cache' })
  frisch.catch(() => undefined)
  const frist = new Promise((r) => setTimeout(r, NETZ_FRIST_MS))
  try {
    const antwort = await Promise.race([frisch, frist])
    if (antwort?.ok) return antwort
  } catch {
    // Kein Netz.
  }
  return (await gespeichert(adresse)) ?? frisch
}

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || !request.url.startsWith(BASIS)) return
  if (new URL(request.url).pathname.endsWith(NETZ_DOWNLOAD)) return
  if (request.mode === 'navigate') {
    // Nur die Startadresse ist die App. Andere Dateien wie die Lizenztexte zeigt der Browser selbst.
    const start = new URL(BASIS).pathname
    if (![start, `${start}index.html`].includes(new URL(request.url).pathname)) return
    e.respondWith(startseite())
    // Der Vorgänger kann beim Wechsel noch etwas gespeichert haben.
    e.waitUntil(raeumeAuf())
    return
  }
  e.respondWith(gespeichert(request).then((treffer) => treffer ?? fetch(request)))
})
