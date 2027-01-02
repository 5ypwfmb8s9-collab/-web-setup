// Zeichnet die zwölf Schachfiguren (public/pieces). Aufruf: node scripts/figuren.mjs [Ordner]
// Jede Figur besteht aus Teilen, die von unten nach oben übereinanderliegen. Jedes Teil bekommt dasselbe Licht von links
// oben: eine helle Kante links und oben, einen weichen Schatten rechts und unten. Die Maße beziehen sich auf 100 × 100.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ZIEL = process.argv[2] ?? fileURLToPath(new URL('../public/pieces', import.meta.url))
const z = (n) => String(Math.round(n * 100) / 100)
const p = (x, y) => `${z(x)} ${z(y)}`

// ---------- Formen ----------

/** Spiegelt die linke Hälfte eines Umrisses. Sie läuft von der Mitte oben zur Mitte unten: [x, y] gerade, sechs Zahlen als Bogen. */
function halb(start, ...stuecke) {
  const ecken = [start, ...stuecke.map((s) => s.slice(-2))]
  const hin = stuecke.map((s) => (s.length === 2 ? `L${p(...s)}` : `C${p(s[0], s[1])} ${p(s[2], s[3])} ${p(s[4], s[5])}`))
  const her = stuecke.map((s, i) => {
    const [x, y] = ecken[i]
    return s.length === 2 ? `L${p(100 - x, y)}` : `C${p(100 - s[2], s[3])} ${p(100 - s[0], s[1])} ${p(100 - x, y)}`
  }).reverse()
  return `M${p(...start)}${hin.join('')}${her.join('')}Z`
}

/** Ein Vieleck mit runden Ecken: [x, y, Radius]. */
function eckig(...ecken) {
  const teil = ([x, y], [a, b], r) => {
    const weit = Math.hypot(a - x, b - y)
    const t = Math.min(r, weit / 2) / weit
    return p(x + (a - x) * t, y + (b - y) * t)
  }
  return ecken.map((e, i) => {
    const vor = ecken.at(i - 1), nach = ecken[(i + 1) % ecken.length]
    return `${i === 0 ? 'M' : 'L'}${teil(e, vor, e[2] ?? 1.5)}Q${p(e[0], e[1])} ${teil(e, nach, e[2] ?? 1.5)}`
  }).join('') + 'Z'
}
/** Dasselbe, gespiegelt an der Mitte. Angegeben ist die linke Hälfte von oben nach unten. */
const eckigHalb = (...ecken) => eckig(...ecken, ...ecken.filter((e) => e[0] !== 50).map(([x, y, r]) => [100 - x, y, r]).reverse())
const kreis = (x, y, r) => `M${p(x - r, y)}a${z(r)} ${z(r)} 0 1 1 ${z(2 * r)} 0a${z(r)} ${z(r)} 0 1 1 ${z(-2 * r)} 0Z`
/** Eine liegende Platte um die Mitte. */
const platte = (breite, oben, unten, r) => eckig([50 - breite, oben, r], [50 + breite, oben, r], [50 + breite, unten, r], [50 - breite, unten, r])
const fuss = (breite) => [platte(breite, 81.5, 92.8, 4.6)]

// ---------- Figuren ----------
// „linien“ sind feine Innenlinien: [Pfad, Breite, Deckkraft].

const FIGUREN = {
  p: {
    teile: [
      halb([50, 47], [43.5, 47], [43.5, 62, 37, 73, 29.5, 84], [29.5, 90], [50, 90]),
      ...fuss(25.5),
      platte(15.5, 45, 52, 3.5),
      kreis(50, 32.5, 14.8),
    ],
  },
  r: {
    teile: [
      halb([50, 34], [35.5, 34], [35.5, 56, 33.5, 71, 28, 84], [28, 90], [50, 90]),
      ...fuss(31),
      eckigHalb([56.5, 13.5, 1.6], [43.5, 13.5, 1.6], [43.5, 20.5, 1], [37.5, 20.5, 1], [37.5, 13.5, 1.6], [25, 13.5, 2], [25, 29.5, 3.4], [33.5, 39.5, 2.4]),
    ],
  },
  n: {
    teile: [
      'M42.5 7C46 9.5 48.2 12.6 49.2 16C66 17.5 80.5 33 79.5 62C79.2 70.5 78 77.5 76 84L76 90L27.5 90L27.5 84C27 73 33.5 66.5 40.5 60.5C45.5 56.2 48.3 52.3 48.6 47.2C44.6 51.4 39.2 53.3 34.4 54.2C31.4 55.6 29.8 60.6 26 63.6C21.6 66.6 15.6 64.4 13 60C11 56.4 11.6 52.6 13.8 49.4C18 43.2 20.4 37.6 22.6 31.8C24.8 26 29.6 21 35.6 18C36 13.8 38.4 9.8 42.5 7Z',
      ...fuss(31),
    ],
    linien: [['M52.5 21C66 26 71.5 41 70 60C69.3 68.5 68 75.5 66 81', 3, 0.3], ['M40 19.5C41.6 17.6 42.8 15.4 43.2 12.8', 2.4, 0.45], ['M21.6 60.6C24 60 25.8 58 27 55.6', 2.2, 0.55]],
    auge: [[33.2, 32.2, 2.9], [17.8, 54, 1.7]],
  },
  b: {
    teile: [
      halb([50, 57], [42.5, 57], [42, 69, 37.5, 77, 30, 84], [30, 90], [50, 90]),
      ...fuss(29.5),
      platte(17, 54.5, 61.5, 3.5),
      halb([50, 17.5], [43, 23, 31.5, 32.5, 31.5, 44], [31.5, 50.5, 36.5, 55, 41.5, 57], [50, 57]),
      kreis(50, 13.8, 5.6),
    ],
    linien: [['M62.5 27.5L52 42.5', 3.4, 1]],
  },
  q: {
    teile: [
      halb([50, 61], [37.5, 61], [37.5, 70, 34.5, 78, 28, 84], [28, 90], [50, 90]),
      ...fuss(31.5),
      eckigHalb([50, 15, 1], [42.5, 41.5, 1.6], [31, 18, 1], [29, 44.5, 1.6], [13.5, 28, 1], [32, 65, 3]),
      [[13.5, 25.5], [30.8, 16.5], [50, 12.6], [69.2, 16.5], [86.5, 25.5]].map(([x, y]) => kreis(x, y, 5.1)).join(''),
      platte(20.5, 60.5, 67.5, 3.5),
    ],
    linien: [['M31.5 56.5C38 53.6 62 53.6 68.5 56.5', 2.4, 0.3]],
  },
  k: {
    teile: [
      halb([50, 61], [37.5, 61], [37.5, 70, 34.5, 78, 28, 84], [28, 90], [50, 90]),
      ...fuss(31.5),
      eckigHalb([46.6, 4.5, 1.4], [46.6, 10, 0.8], [40.2, 10, 1.4], [40.2, 16.8, 1.4], [46.6, 16.8, 0.8], [46.6, 28, 1]),
      halb([50, 40], [45, 29.5, 33.5, 25, 24, 30], [13, 36, 15.5, 49, 24.5, 57.5], [31.5, 65], [50, 65]),
      halb([50, 21], [45.5, 25.5, 41.6, 31, 41.6, 37], [41.6, 43.5, 46, 48.5, 50, 52.5]),
      platte(20.5, 60.5, 67.5, 3.5),
    ],
    linien: [['M28.5 57.2C36 54.2 64 54.2 71.5 57.2', 2.4, 0.3]],
  },
}

// ---------- Licht und Farbe ----------

const FARBEN = {
  w: { koerper: ['#ffffff', '#fbfaf8', '#d5d1cc'], rand: ['#6e6965', '#3f3b39'], licht: 1, schatten: 0.07, wurf: 0.15, linie: '#45413e' },
  b: { koerper: ['#7d7875', '#5b5754', '#3b3735'], rand: ['#2b2826', '#141211'], licht: 0.3, schatten: 0.16, wurf: 0.3, linie: '#151312', auge: '#f4f2ef' },
}

/** Die äußeren Maße eines Umrisses, grob aus seinen Stützpunkten. Kreise stehen spiegelgleich zur Mitte. */
function kasten(d) {
  const n = d.match(/-?[\d.]+/g).map(Number)
  if (d.includes('a')) return [n[0], 0, 100 - n[0], n[1] + n[2]]
  const xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
function ueberdeckt(oben, unten) {
  const [a, b, c, d] = kasten(oben), [w, x, y, h] = kasten(unten)
  return a < y && c > w && b < h && d + 3 > x
}
/** Derselbe Umriss, ein Stück verschoben. Die Bögen der Kreise sind relativ, dort wandert nur der Anfang. */
const verschoben = (d, x, y) => d.replace(d.includes('a') ? /M(-?[\d.]+) (-?[\d.]+)/g : /(-?[\d.]+) (-?[\d.]+)/g, (t, a, b) => (t[0] === 'M' ? 'M' : '') + p(Number(a) + x, Number(b) + y))

function svg({ teile, linien = [], auge = [] }, f) {
  const nutze = (i, mehr = '') => `<use href="#t${i}"${mehr}/>`
  // Alles außerhalb des verschobenen Umrisses. Im Teil selbst bleibt davon nur eine Sichel am Rand übrig.
  const sichel = (d, farbe, staerke, x, y) => `<path fill="${farbe}" fill-opacity="${staerke}" fill-rule="evenodd" d="M0 0H100V100H0Z${verschoben(d, x, y)}"/>`
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>',
    ...teile.map((d, i) => `<path id="t${i}" d="${d}"/><clipPath id="c${i}">${nutze(i)}</clipPath>`),
    `<linearGradient id="k" x1="0" x2="1" y1="0" y2=".2"><stop offset=".1" stop-color="${f.koerper[0]}"/><stop offset=".5" stop-color="${f.koerper[1]}"/><stop offset="1" stop-color="${f.koerper[2]}"/></linearGradient>`,
    `<linearGradient id="r" gradientUnits="userSpaceOnUse" x1="20" y1="10" x2="80" y2="90"><stop stop-color="${f.rand[0]}"/><stop offset="1" stop-color="${f.rand[1]}"/></linearGradient>`,
    `</defs><path fill="none" stroke="url(#r)" stroke-width="5" stroke-linejoin="round" d="${teile.join('')}"/>`,
    ...teile.map((d, i) => [
      `<g clip-path="url(#c${i})">${nutze(i, ' fill="url(#k)"')}`,
      sichel(d, '#000', f.schatten, -3.4, -2.4),
      // Was weiter oben liegt, wirft einen kleinen Schatten auf das Teil darunter.
      ...teile.map((oben, j) => (j > i && ueberdeckt(oben, d) ? nutze(j, ` fill-opacity="${f.wurf}" transform="translate(.8 2.8)"`) : '')),
      `${sichel(d, '#fff', f.licht, 1.5, 1.5)}</g>`,
    ].join('')),
    ...linien.map(([d, breite, staerke]) => `<path d="${d}" fill="none" stroke="${f.linie}" stroke-opacity="${staerke}" stroke-width="${breite}" stroke-linecap="round"/>`),
    ...auge.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f.auge ?? f.linie}"/>`),
    '</svg>\n',
  ].join('')
}

mkdirSync(ZIEL, { recursive: true })
for (const [farbe, f] of Object.entries(FARBEN)) for (const [art, figur] of Object.entries(FIGUREN)) writeFileSync(`${ZIEL}/${farbe}${art}.svg`, svg(figur, f))
