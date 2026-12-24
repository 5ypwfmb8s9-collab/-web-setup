// Eicht die Elo-Einschätzung (src/analyse/elo.ts) an echten Partien von Lichess. Aufruf:
//
//   curl -s -r 0-90000000 https://database.lichess.org/standard/lichess_db_standard_rated_2026-11.pgn.zst | zstd -dc | node scripts/elo.mjs
//
// Gelesen wird PGN über die Standardeingabe. Es zählen Rapid- und klassische Partien, die Lichess mit
// Stockfish bewertet hat. Ausgabe: der Verlust an Gewinnchance je Zug bei jeder Wertung, daraus die Kurve
// für die App, und wie genau die Einschätzung nach einer und nach zehn Partien ist.
import { createInterface } from 'node:readline'

/** Gewinnchance von Weiß in der Grundstellung. */
const START = 51.4
const VORWISSEN = 30
const FRUEHERE = 10

const gewinn = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp)))) - 1)

// ---------- Partien lesen ----------
/** Je Spieler und Partie: Wertung, gewichteter Verlust, Summe der Gewichte. */
const leistungen = []
let kopf = {}
for await (const zeile of createInterface({ input: process.stdin })) {
  if (zeile[0] === '[') {
    const i = zeile.indexOf(' ')
    kopf[zeile.slice(1, i)] = zeile.slice(i + 2, -2)
    continue
  }
  if (zeile[0] !== '1') continue
  const k = kopf
  kopf = {}
  if (!/Rapid|Classical/.test(k.Event ?? '') || !zeile.includes('[%eval') || k.WhiteTitle || k.BlackTitle) continue
  const werte = [...zeile.matchAll(/\[%eval (#?)(-?[\d.]+)/g)].map(([, matt, wert]) => (matt ? (wert[0] === '-' ? 0 : 100) : Math.round(gewinn(wert * 100) * 10) / 10))
  if (werte.length < 20) continue
  const kurve = [START, ...werte]
  if (zeile.replace(/\{[^}]*\}/g, '').includes('#') && ![0, 100].includes(kurve.at(-1))) kurve.push(k.Result === '1-0' ? 100 : 0)
  for (const seite of [0, 1]) {
    const aus = (i) => (seite === 0 ? kurve[i] : 100 - kurve[i])
    let [verlust, gewicht, zuege] = [0, 0, 0]
    for (let i = seite; i < kurve.length - 1; i += 2) {
      const offen = (aus(i) * (100 - aus(i))) / 2500
      verlust += offen * Math.max(0, aus(i) - aus(i + 1))
      gewicht += offen
      zuege++
    }
    if (zuege >= 8) leistungen.push({ elo: Number(seite === 0 ? k.WhiteElo : k.BlackElo), verlust, gewicht })
  }
}
console.log(`${leistungen.length} Spielerpartien`)

// ---------- Kurve: Logarithmus des Verlusts als Parabel der Wertung ----------
const summe = (liste, was) => liste.reduce((s, x) => s + x[was], 0)
const punkte = []
for (let mitte = 500; mitte < 2500; mitte += 200) {
  const band = leistungen.filter((l) => Math.abs(l.elo - mitte) < 100)
  if (band.length < 40) continue
  const punkt = { elo: summe(band, 'elo') / band.length, verlust: summe(band, 'verlust') / summe(band, 'gewicht'), zahl: band.length }
  punkte.push(punkt)
  console.log(`${mitte}: ${punkt.verlust.toFixed(2)} Prozentpunkte je Zug (${band.length} Spielerpartien)`)
}
if (punkte.length < 3) throw new Error('Zu wenige Partien für eine Kurve.')
/** Gewichtete kleinste Quadrate für a + b·x + c·x², gelöst mit dem Gauß-Verfahren. */
function parabel(xy) {
  const m = [0, 1, 2].map((z) => [0, 1, 2, 3].map((s) => xy.reduce((t, { x, y, w }) => t + w * x ** z * (s < 3 ? x ** s : y), 0)))
  for (let p = 0; p < 3; p++) for (let z = 0; z < 3; z++) if (z !== p) {
    const f = m[z][p] / m[p][p]
    for (let s = p; s < 4; s++) m[z][s] -= f * m[p][s]
  }
  return m.map((z, i) => z[3] / z[i])
}
const [a, b, c] = parabel(punkte.map((p) => ({ x: p.elo / 1000, y: Math.log(p.verlust), w: p.zahl })))
const verlustBei = (elo) => Math.exp(a + (b * elo) / 1000 + c * (elo / 1000) ** 2)
console.log('KURVE', JSON.stringify(Array.from({ length: 13 }, (_, i) => [400 + i * 200, Number(verlustBei(400 + i * 200).toFixed(2))])))

// ---------- Gegenprobe: Spieler mit je 20 zufälligen Partien ihrer Wertung ----------
const eloZu = (verlust) => {
  let elo = 400
  while (elo < 2800 && verlustBei(elo) > verlust) elo += 5
  return elo
}
const anteil = (werte, q) => [...werte].sort((x, y) => x - y)[Math.floor(q * (werte.length - 1))]
let saat = 5
const zufall = () => (saat = (saat * 48271) % 2147483647) / 2147483647
for (const echt of [600, 800, 1000, 1200, 1500, 1800, 2100]) {
  const band = leistungen.filter((l) => Math.abs(l.elo - echt) < 100)
  if (band.length < 40) continue
  const [einzeln, schnitt] = [[], []]
  for (let spieler = 0; spieler < 1500; spieler++) {
    const partien = Array.from({ length: 20 }, () => band[Math.floor(zufall() * band.length)])
    const elos = partien.map((l, n) => {
      const alt = partien.slice(Math.max(0, n - FRUEHERE), n)
      const bisher = (VORWISSEN * verlustBei(1000) + summe(alt, 'verlust')) / (VORWISSEN + summe(alt, 'gewicht'))
      return eloZu((l.verlust + VORWISSEN * bisher) / (l.gewicht + VORWISSEN))
    })
    einzeln.push(elos.at(-1))
    schnitt.push(elos.slice(-10).reduce((s, e) => s + e, 0) / 10)
  }
  const zeige = (w) => [0.1, 0.5, 0.9].map((q) => Math.round(anteil(w, q) / 10) * 10).join(' / ')
  console.log(`Wertung ${echt}: eine Partie ${zeige(einzeln)}, Schnitt aus zehn ${zeige(schnitt)}   (10 % / Mitte / 90 %)`)
}
