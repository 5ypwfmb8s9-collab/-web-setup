// Service Worker: lädt die App einmal und danach auch ohne Netz.
// Der Pfad richtet sich nach dem Ort dieser Datei (funktioniert auch unter /-web-setup/).
const VERSION = 'zentrum-v1'
const BASIS = self.registration.scope

const VORLADEN = [
  '',
  'index.html',
  'manifest.webmanifest',
  'icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'engine/stockfish.js',
  'engine/stockfish.wasm',
]

// Beim Installieren zusätzlich alle Dateien aus index.html speichern (gehashte Bundles von Vite).
async function vorladeListe() {
  const antwort = await fetch(BASIS + 'index.html', { cache: 'no-cache' })
  const html = await antwort.text()
  const gefunden = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => new URL(m[1], BASIS).href)
  return [...new Set([...VORLADEN.map((p) => BASIS + p), ...gefunden])]
}

self.addEventListener('install', (ereignis) => {
  ereignis.waitUntil(
    vorladeListe().then((liste) => caches.open(VERSION).then((cache) => cache.addAll(liste))),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (ereignis) => {
  ereignis.waitUntil(
    caches.keys().then((namen) =>
      Promise.all(namen.filter((n) => n !== VERSION).map((n) => caches.delete(n))),
    ),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (ereignis) => {
  const anfrage = ereignis.request
  if (anfrage.method !== 'GET' || !anfrage.url.startsWith(self.registration.scope)) return

  // Seiten: zuerst aus dem Netz, bei Fehler die zwischengespeicherte Startseite
  if (anfrage.mode === 'navigate') {
    ereignis.respondWith(
      fetch(anfrage).catch(() => caches.match(BASIS + 'index.html')),
    )
    return
  }

  // Übrige Dateien: aus dem Speicher, sonst aus dem Netz und dann speichern
  ereignis.respondWith(
    caches.match(anfrage, { ignoreVary: true }).then((treffer) => {
      if (treffer) return treffer
      return fetch(anfrage).then((antwort) => {
        if (antwort.ok) {
          const kopie = antwort.clone()
          caches.open(VERSION).then((cache) => cache.put(anfrage, kopie))
        }
        return antwort
      })
    }),
  )
})
