import { describe, expect, it } from 'vitest'
import manifestText from '../public/manifest.webmanifest?raw'
import swText from '../public/sw.js?raw'
import { NETZ_SPEICHER } from './engine/netz'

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

  it('hat im Service Worker die Stellen, die der Build ausfüllt', () => {
    // Fehlt eine davon, bricht der Build ab. Was er einträgt, prüft e2e/fertig.spec.ts am fertigen Ergebnis.
    expect(swText).toContain("const FASSUNG = 'entwicklung'")
    expect(swText).toContain('const DATEIEN = []')
  })

  it('behält das große Netz unter dem Namen, unter dem die App es ablegt', () => {
    const muster = /const NETZ_SPEICHER = \/(.+)\/\n/.exec(swText)![1]
    expect(NETZ_SPEICHER).toMatch(new RegExp(muster))
    expect('zentrum-app-abc').not.toMatch(new RegExp(muster))
  })
})
