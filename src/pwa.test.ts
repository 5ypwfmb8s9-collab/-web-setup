import { describe, expect, it } from 'vitest'
import manifestText from '../public/manifest.webmanifest?raw'
import swText from '../public/sw.js?raw'

const vorhandeneDateien = Object.keys(import.meta.glob('../public/**/*', { eager: false }))

describe('PWA: Manifest und Symbole', () => {
  const manifest = JSON.parse(manifestText)

  it('hat Name, Kurzname, Anzeige und Startpfad', () => {
    expect(manifest.name).toBe('Zentrum – Schach lernen')
    expect(manifest.short_name).toBe('Zentrum')
    expect(manifest.display).toBe('standalone')
    expect(manifest.start_url).toBe('./')
    expect(manifest.lang).toBe('de')
  })

  it('verweist nur auf Symbole, die es gibt', () => {
    for (const icon of manifest.icons) {
      expect(vorhandeneDateien, `${icon.src} fehlt`).toContain(`../public/${icon.src}`)
    }
    const groessen = manifest.icons.map((i: { sizes: string }) => i.sizes)
    expect(groessen).toContain('192x192')
    expect(groessen).toContain('512x512')
  })

  it('hat einen Service Worker mit Vorladeliste für den Offline-Betrieb', () => {
    expect(swText).toContain("addEventListener('install'")
    expect(swText).toContain('engine/stockfish.wasm')
    expect(swText).toContain('index.html')
  })
})
