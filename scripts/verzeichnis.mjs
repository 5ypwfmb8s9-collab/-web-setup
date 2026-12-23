// Baut das Verzeichnis aller benannten Eröffnungen, die in der App von der Grundstellung aus geübt werden:
//
//   git clone https://github.com/lichess-org/chess-openings /pfad
//   zstd -dc lichess_db_standard_rated_2016-03.pgn.zst | node scripts/verzeichnis.mjs /pfad <arbeitsordner>
//
// Namen und Zugfolgen: Eröffnungsliste von Lichess (CC0). Wie oft eine Eröffnung gespielt wird und wie sie
// meistens weitergeht, zählt dieses Skript in echten Partien (CC0). Stockfish sortiert schlechte Züge aus.
//
// Ergebnis: verzeichnis.json mit den benannten Eröffnungen und zuege.json mit den häufigsten Zügen je Stellung,
// damit man die Eröffnungen vom ersten Zug an erkunden kann. Danach scripts/eroeffnungen.mjs laufen lassen.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'
import { deutscherName } from './eroeffnungsnamen.mjs'
import { GROSS, LEICHT, ausApp, rechne, runden, src } from './motoren.mjs'

const [quelle, ordner = 'verzeichnis'] = process.argv.slice(2)
if (!quelle) throw new Error('Aufruf: node scripts/verzeichnis.mjs /pfad/zu/chess-openings <arbeitsordner>')
const ZIEL = resolve(import.meta.dirname, '../src/eroeffnung')
const { gewinnVon, kennung } = await ausApp(`export { gewinnVon } from ${src('engine/gewinn.ts')}; export { kennung } from ${src('eroeffnung/kennung.ts')}`)
/** Seltener gespielte Linien helfen beim Lernen nicht weiter. */
const MINDESTENS = 25
/** So viele Halbzüge lang wird jede Linie mindestens geübt, solange es genug Partien gibt. */
const LAENGE = 12
const TIEFE = 24
/** Die Fortsetzung darf höchstens so viel schlechter sein als der beste Zug (in Hundertstelbauern). */
const NACHLASS = 40
/** Beim Erkunden: So oft muss eine Stellung vorkommen, und so oft (in Prozent) ein Zug, der keinen eigenen Namen hat. */
const ERKUNDEN_AB = 40
const ANTEIL_AB = 3
/** Verlust an Gewinnchance in Prozentpunkten, ab dem ein Zug als ungenau, Fehler und Patzer gilt. Wie in src/coach/einstufung.ts. */
const SCHWACH = [8, 10, 20]

/**
 * Hier führt die häufigste Fortsetzung an der Idee der Eröffnung vorbei. Diese Zugfolgen sind von Hand gewählt,
 * und Stockfish prüft unten jeden Zug.
 */
const VON_HAND = {
  'Holländische Verteidigung': 'g3 Nf6 Bg2 e6 Nf3 Be7 O-O O-O c4 d6',
  'Holländische Verteidigung|Klassische Variante': 'g3 Nf6 Bg2 Be7 Nf3 O-O O-O d6 Nc3',
  'Damenindische Verteidigung': 'Nf3 e6 g3 Bb7 Bg2 Be7 O-O O-O',
  'Neo-Grünfeld-Indische Verteidigung': 'g3 Bg7 Bg2 O-O cxd5 Nxd5 O-O',
  'Sizilianische Verteidigung|Geschlossene Variante': 'Nc6 g3 g6 Bg2 Bg7 d3 d6 f4 e6 Nf3 Nge7 O-O O-O',
  'Sizilianische Verteidigung|Grand-Prix-Angriff': 'g6 Nf3 Bg7 Bb5 Nd4 O-O',
  'Königsbauernspiel|Damiano-Verteidigung': 'Nxe5 Qe7 Nf3 Qxe4+ Be2 Nc6 O-O',
  'Königsbauernspiel|Leonardis-Variante': 'Nc6 Nf3 Nf6 g3 d5 exd5 Nxd5 Bg2',
  'Caro-Kann-Verteidigung|Breyer-Variante': 'd5 Nd2 e5 Ngf3 Bd6 g3 Nf6 Bg2 O-O O-O',
}
/** Selten gespielte Linien enden früh. Bis zu dieser Länge gehen sie mit den besten Zügen von Stockfish weiter. */
const MIN_LAENGE = 10
/** So viele Züge kommen auch bei einer langen Eröffnung nach dem Namen noch dazu. */
const MIN_DANACH = 2

const runde = runden(resolve(ordner))
const epd = (fen) => fen.split(' ').slice(0, 4).join(' ')
/** Stellung nach diesen Zügen ab der Grundstellung. */
const nach = (zuege) => {
  const spiel = new Chess()
  zuege.forEach((z) => spiel.move(z))
  return spiel.fen()
}

/** Alle Stellungen der ersten Züge: wie oft, mit welchem Ergebnis für Weiß und wie es weiterging. */
const baum = new Map((await runde('baum', zaehle)).map((k) => [k.epd, k]))
const gesamt = baum.get(epd(new Chess().fen())).n

const linien = benannte()
console.log(`${linien.length} Eröffnungen mit eigenem deutschen Namen, ${gesamt} Partien`)
if (process.argv[4] === '--nur-zaehlen') process.exit(0)

const fertig = await runde('linien', (melde) => {
  const gemerkt = new Map()
  return rechne(linien, LEICHT, async (motor, l) => {
    const spiel = new Chess()
    l.zuege.forEach((z) => spiel.move(z))
    const weiter = []
    while (l.zuege.length + weiter.length < LAENGE) {
      const san = await naechster(motor, spiel, gemerkt)
      if (!san) break
      weiter.push(spiel.move(san).san)
    }
    melde({ ...l, weiter })
  })
})
const lang = await runde('lang', (melde) => rechne(fertig, GROSS, async (motor, l) => {
  const spiel = new Chess()
  l.zuege.forEach((z) => spiel.move(z))
  if (VON_HAND[l.name]) {
    const weiter = VON_HAND[l.name].split(' ')
    for (const [i, z] of weiter.entries()) {
      const vorher = gewinnVon((await motor.suche(spiel.fen(), { tiefe: 24, knoten: 250_000, anzahl: 1 })).varianten[0])
      weiter[i] = spiel.move(z).san
      const danach = 100 - gewinnVon((await motor.suche(spiel.fen(), { tiefe: 24, knoten: 250_000, anzahl: 1 })).varianten[0])
      if (vorher - danach > 6) console.log(`Prüfen: ${l.name}, ${z} verliert ${(vorher - danach).toFixed(1)} Punkte`)
    }
    return melde({ name: l.name, weiter })
  }
  const weiter = [...l.weiter]
  weiter.forEach((z) => spiel.move(z))
  while ((l.zuege.length + weiter.length < MIN_LAENGE || weiter.length < MIN_DANACH) && !spiel.isGameOver()) {
    const { varianten: [v] } = await motor.suche(spiel.fen(), { tiefe: 24, knoten: 250_000, anzahl: 1 })
    const [von, nach, um] = [v.pv[0].slice(0, 2), v.pv[0].slice(2, 4), v.pv[0][4]]
    weiter.push(spiel.move({ from: von, to: nach, promotion: um }).san)
  }
  melde({ name: l.name, weiter })
}))
const weiterZu = new Map(lang.map((l) => [l.name, l.weiter]))
const bewertet = await runde('bewertet', (melde) => rechne(fertig, GROSS, async (motor, l) => {
  const spiel = new Chess()
  l.zuege.forEach((z) => spiel.move(z))
  const { varianten: [v] } = await motor.suche(spiel.fen(), { tiefe: 24, knoten: 500_000, anzahl: 1 })
  // Aus Sicht von Weiß, ein Matt zählt wie zehn Bauern.
  const cp = v.matt === undefined ? v.cp : Math.sign(v.matt) * 1000
  melde({ ...l, cp: spiel.turn() === 'w' ? cp : -cp })
}))

bewertet.sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1))
const zeilen = bewertet.map((l) => JSON.stringify([l.name, [...l.zuege, ...weiterZu.get(l.name)].join(' '), l.zuege.length, l.n, l.weiss, l.cp, kennung(nach(l.zuege))]))
writeFileSync(join(ZIEL, 'verzeichnis.json'), `{"partien":${gesamt},"linien":[\n${zeilen.join(',\n')}\n]}\n`)
console.log(`${zeilen.length} Eröffnungen, ${Math.round(zeilen.join('').length / 1024)} KB`)
if (process.argv[4] === '--ohne-zuege') process.exit(0)

const stellungen = wichtigste()
const alle = [...new Set(stellungen.flatMap((s) => [s.fen, ...s.zuege.map((z) => z.nach)]))].filter((fen) => !new Chess(fen).isGameOver())
const gewinn = async (motor, fen, knoten) => gewinnVon((await motor.suche(fen, { tiefe: 24, knoten, anzahl: 1 })).varianten[0])
const grob = new Map((await runde('grob', (melde) => rechne(alle, LEICHT, async (motor, fen) => melde([fen, await gewinn(motor, fen, 100_000)])))))
const verlust = (werte, s, z) => (werte.get(s.fen) ?? 50) - (100 - (werte.get(z.nach) ?? (new Chess(z.nach).isCheckmate() ? 0 : 50)))
// Ob ein Zug noch in Ordnung ist, entscheidet bei knappem Ausgang das große Netz.
const knapp = [...new Set(stellungen.flatMap((s) => s.zuege.filter((z) => verlust(grob, s, z) > 5 && verlust(grob, s, z) < 13).flatMap((z) => [s.fen, z.nach])))].filter((fen) => grob.has(fen))
const genau = new Map([...grob, ...(await runde('genau', (melde) => rechne(knapp, GROSS, async (motor, fen) => melde([fen, await gewinn(motor, fen, 150_000)]))))])

// Sind alle üblichen Züge schwach, kommt der beste dazu. Sonst wüsste man nur, was man nicht spielen soll.
const schwach = (s, z) => verlust(genau, s, z) > SCHWACH[0]
const ratlos = stellungen.filter((s) => s.zuege.every((z) => schwach(s, z)))
const beste = new Map(await runde('beste', (melde) => rechne(ratlos, GROSS, async (motor, s) => {
  const { varianten: [v] } = await motor.suche(s.fen, { tiefe: 24, knoten: 250_000, anzahl: 1 })
  melde([s.fen, new Chess(s.fen).move({ from: v.pv[0].slice(0, 2), to: v.pv[0].slice(2, 4), promotion: v.pv[0][4] }).san.replace(/[+#]/, '')])
})))
const saetze = stellungen.map((s) => {
  const zuege = s.zuege.map((z) => `${z.san} ${Math.round((100 * z.n) / s.n)}${['', ' ?!', ' ?', ' ??'][SCHWACH.filter((g) => verlust(genau, s, z) > g).length]}`)
  const bester = beste.get(s.fen)
  if (bester) {
    // Steht der beste Zug schon mit einem Zeichen da, war nur die Rechnung knapp: Dann ist er in Ordnung.
    const stelle = s.zuege.findIndex((z) => z.san === bester)
    if (stelle >= 0) zuege[stelle] = zuege[stelle].replace(/ [?!]+$/, '')
    else zuege.push(`${bester} 0`)
  }
  return kennung(s.fen) + zuege.join('|')
}).sort()
writeFileSync(join(ZIEL, 'zuege.json'), `${JSON.stringify(saetze)}\n`)
console.log(`${saetze.length} Stellungen zum Erkunden, ${stellungen.reduce((n, s) => n + s.zuege.length, 0)} Züge, ${Math.round(saetze.join('').length / 1024)} KB`)
process.exit(0)

/** Alle Stellungen, die oft genug vorkommen, mit ihren wichtigsten Zügen. Benannte Eröffnungen fehlen auch dann nicht, wenn sie selten sind. */
function wichtigste() {
  const benannt = new Set(bewertet.map((l) => epd(nach(l.zuege))))
  return [...baum.values()].filter((k) => k.n >= ERKUNDEN_AB).map((k) => {
    const fen = `${k.epd} 0 1`
    const zuege = k.zuege.map(([san, n]) => ({ san, n, nach: new Chess(fen).move(san).after })).filter((z) => (100 * z.n) / k.n >= ANTEIL_AB || benannt.has(epd(z.nach)))
    return { fen, n: k.n, zuege: zuege.map((z) => ({ ...z, nach: `${epd(z.nach)} 0 1` })) }
  }).filter((s) => s.zuege.length > 0)
}

async function zaehle(melde) {
  const knoten = new Map()
  const zu = (fen) => {
    const e = epd(fen)
    if (!knoten.has(e)) knoten.set(e, { epd: e, fen, n: 0, w: 0, zuege: new Map() })
    return knoten.get(e)
  }
  const start = zu(new Chess().fen())
  let ergebnis = null
  for await (const zeile of createInterface({ input: process.stdin })) {
    if (zeile.startsWith('[Result ')) ergebnis = { '1-0': 1, '0-1': 0, '1/2-1/2': 0.5 }[zeile.slice(9, -2)]
    if (!zeile.startsWith('1.') || ergebnis === undefined) continue
    const zuege = zeile.slice(0, 1600).replace(/\{[^}]*\}?/g, ' ').match(/O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?/g) ?? []
    let k = start
    for (const san of zuege.slice(0, TIEFE)) {
      k.n++
      k.w += ergebnis
      let z = k.zuege.get(san)
      if (!z) k.zuege.set(san, (z = { n: 0, ziel: null }))
      z.n++
      if (!z.ziel) {
        // Was fast nie vorkommt, wird gar nicht erst nachgespielt.
        if (z.n < 4) break
        const spiel = new Chess(k.fen)
        z.ziel = zu(spiel.move(san).after)
      }
      k = z.ziel
    }
  }
  for (const k of knoten.values()) {
    if (k.n >= 8) melde({ epd: k.epd, n: k.n, w: k.w, zuege: [...k.zuege].map(([san, z]) => [san, z.n]).filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]) })
  }
}

/** Je deutschem Namen die bekannteste Zugfolge. */
function benannte() {
  const jeName = new Map()
  for (const band of ['a', 'b', 'c', 'd', 'e']) {
    for (const zeile of readFileSync(join(quelle, `${band}.tsv`), 'utf8').trim().split('\n').slice(1)) {
      const [, englisch, pgn] = zeile.split('\t')
      const name = deutscherName(englisch, true)
      if (!name) continue
      const spiel = new Chess()
      const zuege = pgn.split(/\s+/).filter((z) => !/^\d+\.+$/.test(z)).map((z) => spiel.move(z).san)
      const k = baum.get(epd(spiel.fen()))
      if (!k || k.n < MINDESTENS) continue
      const alt = jeName.get(name)
      // Steht derselbe Name für mehrere Zugfolgen, zählt die kürzeste. Sie ist der Kern der Eröffnung.
      if (!alt || zuege.length < alt.zuege.length || (zuege.length === alt.zuege.length && k.n > alt.n)) jeName.set(name, { name, zuege, n: k.n, weiss: Math.round((100 * k.w) / k.n) })
    }
  }
  return [...jeName.values()].sort((a, b) => b.n - a.n)
}

/** Der meistgespielte Zug, den auch Stockfish gut findet. */
async function naechster(motor, spiel, gemerkt) {
  const e = epd(spiel.fen())
  const k = baum.get(e)
  if (!k || k.n < MINDESTENS) return null
  if (!gemerkt.has(e)) {
    gemerkt.set(e, (async () => {
      const { varianten } = await motor.suche(spiel.fen(), { tiefe: 20, knoten: 220_000, anzahl: 5 })
      const gut = varianten.filter((v) => v.cp !== undefined && varianten[0].cp - v.cp <= NACHLASS).map((v) => {
        const [von, nach, um] = [v.pv[0].slice(0, 2), v.pv[0].slice(2, 4), v.pv[0][4]]
        return new Chess(spiel.fen()).move({ from: von, to: nach, promotion: um }).san
      })
      return k.zuege.find(([san, n]) => n >= 5 && gut.some((g) => g.replace(/[+#]/, '') === san))?.[0] ?? null
    })())
  }
  return gemerkt.get(e)
}
