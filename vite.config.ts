/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

/** Was die fertige App laden und wohin sie sich verbinden darf. Der Claude-Schlüssel kann so nirgendwo anders hin. */
const REGELN = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: https://api.anthropic.com",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Trägt die fertigen Dateien in den Service Worker ein und schreibt die Regeln in die Startseite. */
function alsApp(): Plugin {
  let ziel = ''
  return {
    name: 'zentrum-app',
    apply: 'build',
    configResolved(c) {
      ziel = resolve(c.root, c.build.outDir)
    },
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: REGELN }, injectTo: 'head-prepend' }],
    closeBundle() {
      const alle = readdirSync(ziel, { recursive: true, withFileTypes: true })
        .filter((d) => d.isFile())
        .map((d) => relative(ziel, join(d.parentPath, d.name)).split(sep).join('/'))
        // Das große Netz kommt nur auf Wunsch. Texte zur Herkunft braucht die App nicht, und die
        // Startbilder holt sich das iPhone selbst, wenn die App auf den Startbildschirm kommt.
        .filter((d) => d !== 'sw.js' && d !== 'engine/stockfish-voll.wasm' && !d.startsWith('startbild/') && !d.endsWith('.txt') && !d.endsWith('.map'))
        .sort()
      const pruefsumme = createHash('sha256')
      for (const d of alle) pruefsumme.update(d).update(readFileSync(join(ziel, d)))
      const datei = join(ziel, 'sw.js')
      const vorlage = readFileSync(datei, 'utf8')
      const fertig = vorlage
        .replace("const FASSUNG = 'entwicklung'", `const FASSUNG = '${pruefsumme.digest('hex').slice(0, 12)}'`)
        .replace('const DATEIEN = []', `const DATEIEN = ${JSON.stringify(alle)}`)
      if (fertig.includes("'entwicklung'") || fertig.includes('DATEIEN = []')) throw new Error('public/sw.js passt nicht zu vite.config.ts')
      writeFileSync(datei, fertig)
    },
  }
}

// Auf GitHub Pages liegt die fertige App unter /-web-setup/, lokal und für die Browsertests unter /.
export default defineConfig(({ command }) => ({
  base: command === 'build' && process.env.GITHUB_ACTIONS ? '/-web-setup/' : '/',
  plugins: [react(), tailwindcss(), alsApp()],
  define: { __GEBAUT__: JSON.stringify(new Date().toISOString()) },
  // Die Lizenzen der eingebauten Pakete verlangen, dass ihre Texte mit ausgeliefert werden.
  build: { license: { fileName: 'lizenzen.txt' } },
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
