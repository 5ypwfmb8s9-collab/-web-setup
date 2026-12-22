// Erzeugt die PNG-Symbole aus public/icon.svg (einmalig ausführen, Ergebnis wird eingecheckt).
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const hier = dirname(fileURLToPath(import.meta.url))
const svg = readFileSync(join(hier, '../public/icon.svg'), 'utf8')
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] })
for (const groesse of [192, 512]) {
  const seite = await browser.newPage({ viewport: { width: groesse, height: groesse }, deviceScaleFactor: 1 })
  await seite.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${groesse}" height="${groesse}" `)}</body></html>`)
  const bild = await seite.screenshot({ omitBackground: true, type: 'png' })
  writeFileSync(join(hier, `../public/icons/icon-${groesse}.png`), bild)
  await seite.close()
}
await browser.close()
console.log('Symbole erzeugt')
