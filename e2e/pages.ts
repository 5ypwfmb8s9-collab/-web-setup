// Liefert den fertigen Build so aus wie GitHub Pages: im Unterordner und ohne Sonderregeln.
// Der Server lässt sich abschalten. So ist „offline“ echt und nicht nur im Browser simuliert.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo, Socket } from 'node:net'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const BASIS = '/-web-setup/'
/** Hierhin baut bau.setup.ts. */
export const BAU = fileURLToPath(new URL('../node_modules/.tmp/pages', import.meta.url))

const ART: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
}

type Antwort = (a: ServerResponse) => void
export interface Pages {
  adresse: string
  /** Alle angefragten Pfade ohne den Unterordner. */
  anfragen: string[]
  /** Antwortet auf einen Pfad anders als der Build. */
  ersetze: (pfad: string, antwort: Antwort) => void
  /** Ab jetzt antwortet niemand mehr. */
  aus: () => Promise<void>
}

export async function pages(wurzel = BAU): Promise<Pages> {
  const offen = new Set<Socket>()
  const anfragen: string[] = []
  const ersatz = new Map<string, Antwort>()
  const server = createServer((q, a) => {
    const voll = decodeURIComponent(new URL(q.url!, 'http://localhost').pathname)
    if (!voll.startsWith(BASIS)) return void a.writeHead(404).end()
    const pfad = voll.slice(BASIS.length) || 'index.html'
    anfragen.push(pfad)
    const eigene = ersatz.get(pfad)
    if (eigene) return eigene(a)
    const datei = join(wurzel, pfad)
    if (!datei.startsWith(wurzel) || !existsSync(datei) || !statSync(datei).isFile()) return void a.writeHead(404).end()
    a.writeHead(200, { 'content-type': ART[extname(datei)] ?? 'application/octet-stream', 'content-length': statSync(datei).size, 'cache-control': 'max-age=600' })
    createReadStream(datei).pipe(a)
  })
  server.on('connection', (c) => {
    offen.add(c)
    c.on('close', () => offen.delete(c))
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  return {
    adresse: `http://127.0.0.1:${(server.address() as AddressInfo).port}${BASIS}`,
    anfragen,
    ersetze: (pfad, antwort) => void ersatz.set(pfad, antwort),
    aus: () => new Promise((ok) => {
      server.close(() => ok())
      for (const c of offen) c.destroy()
    }),
  }
}
