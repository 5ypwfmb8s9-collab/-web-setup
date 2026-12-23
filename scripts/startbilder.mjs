// Erzeugt die Startbilder fürs iPhone aus public/icon.svg und trägt sie in index.html ein (nach einer
// Änderung am Symbol ausführen, das Ergebnis wird eingecheckt). Ohne sie bleibt der Bildschirm beim Öffnen leer.
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const hier = dirname(fileURLToPath(import.meta.url))
const ordner = join(hier, '../public/startbild')
/** Breite, Höhe und Pixeldichte aller iPhones, die aktuelle Fassungen von iOS bekommen, hochkant. */
const GERAETE = [[375, 667, 2], [375, 812, 3], [390, 844, 3], [393, 852, 3], [402, 874, 3], [414, 896, 2], [414, 896, 3], [420, 912, 3], [428, 926, 3], [430, 932, 3], [440, 956, 3]]
const svg = readFileSync(join(hier, '../public/icon.svg'), 'utf8').replace('<svg ', '<svg width="112" height="112" style="display:block" ')
rmSync(ordner, { recursive: true, force: true })
mkdirSync(ordner, { recursive: true })

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] })
const zeilen = []
for (const [b, h, dichte] of GERAETE) {
  const seite = await browser.newPage({ viewport: { width: b, height: h }, deviceScaleFactor: dichte })
  await seite.setContent(`<html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#1c2442">${svg}</body></html>`)
  const name = `${b}x${h}@${dichte}.png`
  writeFileSync(join(ordner, name), await seite.screenshot({ type: 'png' }))
  await seite.close()
  zeilen.push(`    <link rel="apple-touch-startup-image" href="/startbild/${name}" media="(device-width: ${b}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dichte}) and (orientation: portrait)" />`)
}
await browser.close()

const html = join(hier, '../index.html')
const ohne = readFileSync(html, 'utf8').replace(/ {4}<link rel="apple-touch-startup-image".*\n/g, '')
writeFileSync(html, ohne.replace(/( {4}<link rel="manifest")/, `${zeilen.join('\n')}\n$1`))
console.log(`${GERAETE.length} Startbilder erzeugt`)
