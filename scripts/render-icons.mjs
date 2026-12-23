// Erzeugt die PNG-Symbole aus public/icon.svg (nach einer Änderung ausführen, das Ergebnis wird eingecheckt).
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const hier = dirname(fileURLToPath(import.meta.url))
const rund = readFileSync(join(hier, '../public/icon.svg'), 'utf8')
// iPhone und Android runden selbst ab, dafür braucht es ein Bild bis in die Ecken.
const eckig = rund.replace('rx="112"', 'rx="0"')
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] })
for (const [name, groesse, svg] of [
  ['icon-192', 192, rund],
  ['icon-512', 512, rund],
  ['icon-maskable-512', 512, eckig],
  ['apple-touch-icon', 180, eckig],
]) {
  const seite = await browser.newPage({ viewport: { width: groesse, height: groesse }, deviceScaleFactor: 1 })
  await seite.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${groesse}" height="${groesse}" style="display:block" `)}</body></html>`)
  writeFileSync(join(hier, `../public/icons/${name}.png`), await seite.screenshot({ omitBackground: true, type: 'png' }))
  await seite.close()
}
await browser.close()
console.log('Symbole erzeugt')
