// Erzeugt die Stellungen für „Matt aufbauen“: echte Partien, in denen man seine Figuren erst zusammenbringen muss,
// bevor ein Matt droht. Dazu Stellungen, in denen sofort ein Matt da ist, und solche, in denen der Angriff scheitert.
// Die gespielte Partie beweist nichts: Stockfish prüft jede Stellung neu, mit der stärksten Antwort des Gegners.
//
//   zstd -dc lichess_db_standard_rated_2016-03.pgn.zst | node scripts/aufbau.mjs <arbeitsordner>
//
// Die Partien stammen aus der offenen Datenbank von Lichess (CC0). Fertige Runden werden beim nächsten Lauf übersprungen.
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'
import { GROSS, LEICHT, ausApp, rechne, runden, src } from './motoren.mjs'

const ORDNER = process.argv[2]
if (!ORDNER) throw new Error('Bitte einen Arbeitsordner angeben.')
const runde = runden(ORDNER)
const { mattplaene, planZu, kannMatt, amZugWaere, beitraege, eiltEs, loesungen, vorhabenVon, schwere, gewinnVon, mattMitSchach, uciVon, PAARE } = await ausApp(`
  export { mattplaene, planZu, kannMatt, amZugWaere, PAARE } from ${src('aufbau/bild.ts')}
  export { beitraege } from ${src('aufbau/entstehung.ts')}
  export { eiltEs, loesungen, vorhabenVon, schwere } from ${src('aufbau/aufgabe.ts')}
  export { gewinnVon } from ${src('engine/gewinn.ts')}
  export { mattMitSchach } from ${src('coach/matt.ts')}
  export { uciVon } from ${src('game/notation.ts')}
`)

/** So viel Gewinnchance (Prozentpunkte) darf ein Aufbauzug kosten. Die erste Runde ist noch großzügiger. */
const GENAU = { netz: GROSS, knoten: 600_000, anzahl: 8, nachpruefen: 300_000, erlaubt: 5 }
const GROB = { netz: LEICHT, knoten: 110_000, anzahl: 7, nachpruefen: 0, erlaubt: 7 }
/** So viele Stellungen je Art und Aufbau kommen in die erste Runde. */
const VORRAT = { zug: 190, reihe: 260, anders: 170, sofort: 50 }
/** So viele davon werden danach genau geprüft. */
const ENDRUNDE = { zug: 75, reihe: 45, anders: 70, sofort: 45 }
/** So viele eigene Züge zurück reicht die Vorgeschichte. */
const RUECKBLICK = 5

const zieh = (spiel, u) => spiel.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
const nachUci = (liste) => {
  const spiel = new Chess()
  return liste.map((u) => zieh(spiel, u))
}
const istRuhig = (z) => !z.captured && !z.promotion && !/[+#]/.test(z.san)
const rang = (r) => createHash('sha1').update(`${r.id}${r.i}`).digest('hex')

// ---------- Partien lesen ----------

/** Gewinnchance einer Seite nach einer Angabe wie „1.35“ oder „#-3“. */
function chance(wert, weiss) {
  const w = wert[0] === '#' ? (wert[1] === '-' ? 0 : 100) : gewinnVon({ cp: Math.round(Number(wert) * 100) })
  return weiss ? w : 100 - w
}

async function lesePartien(melde) {
  let kopf = {}
  for await (const zeile of createInterface({ input: process.stdin })) {
    const feld = /^\[(\w+) "(.*)"\]/.exec(zeile)
    if (feld) kopf[feld[1]] = feld[2]
    if (!zeile.startsWith('1.')) continue
    const k = kopf
    kopf = {}
    if (Number.parseInt(k.TimeControl, 10) < 60) continue
    const satz = { id: k.Site.split('/').at(-1) }
    if (zeile.includes('[%eval')) ausBewertung(zeile, satz, melde)
    // Matts mit dem Turm sind selten. Dafür zählen auch Partien ohne Bewertung, die so geendet haben.
    else if (/R[a-h1-8]?x?[a-h][1-8]#[^#]{0,60}$/.test(zeile)) ausEnde(zeile, satz, melde)
  }
}

const zuegeAus = (zeile) => [...zeile.matchAll(/([KQRBNa-hO][^\s{}]*)(?: \{ (?:\[%eval ([^\]]+)\])?[^}]*\})?/g)].map(([, san, wert]) => [san.replace(/[?!]+$/, ''), wert])

/** Ruhige Züge, nach denen Matt in einem Zug droht, und Stellungen mit einem Matt in zwei Schachs. */
function ausBewertung(zeile, satz, melde) {
  const zuege = zuegeAus(zeile)
  const spiel = new Chess()
  const uci = []
  let sofort = false
  for (const [i, [san, wert]] of zuege.entries()) {
    let z
    try { z = spiel.move(san) } catch { return }
    const vorige = zuege[i - 1]?.[1]
    if (i >= 10 && !sofort && vorige && /^#-?2$/.test(vorige) && (vorige[1] === '-') === (z.color === 'b') && mattMitSchach(z.before, 2)) {
      sofort = true
      melde({ ...satz, i, uci: [...uci, uciVon(z)].join(' '), art: 'sofort' })
    }
    uci.push(uciVon(z))
    if (i < 10 || !wert || !vorige || !istRuhig(z) || z.piece === 'k') continue
    const [vor, nach] = [chance(vorige, z.color === 'w'), chance(wert, z.color === 'w')]
    if (vor < 25 || vor > 99 || !kannMatt(z.after, z.color)) continue
    const plan = mattplaene(z.after, z.color)[0]
    melde({ ...satz, i, uci: uci.join(' '), paar: plan.paar, vor: Math.round(vor), nach: Math.round(nach), geber: plan.geber.feld, helfer: plan.helfer?.feld ?? null, matt: plan.mattfeld })
  }
}

/** Die Partie endete mit einem seltenen Turmmatt. Seit welchem ruhigen Zug drohte es? */
function ausEnde(zeile, satz, melde) {
  let zuege
  try {
    const spiel = new Chess()
    zuege = zuegeAus(zeile).map(([san]) => spiel.move(san))
  } catch { return }
  const ende = planZu(zuege.at(-1))
  if (ende?.paar !== 'ts' && ende?.paar !== 'tl') return
  for (let i = zuege.length - 3; i >= Math.max(10, zuege.length - 13); i -= 2) {
    const z = zuege[i]
    if (!istRuhig(z) || z.piece === 'k') continue
    const p = mattplaene(z.after, z.color).find((x) => x.paar === ende.paar)
    if (!p || kannMatt(z.before, z.color)) continue
    melde({ ...satz, i, uci: zuege.slice(0, i + 1).map(uciVon).join(' '), paar: ende.paar, vor: null, nach: null, geber: p.geber.feld, helfer: p.helfer.feld, matt: p.mattfeld })
    return
  }
}

// ---------- Auswahl ----------

/** Wo eine Aufgabe beginnen kann: vor dem Zug mit der Drohung oder einen beteiligten Zug früher. */
function kandidaten(funde, melde) {
  const gesehen = new Set()
  const zahl = {}
  const nimm = (art, paar, hoechstens, satz) => {
    const name = `${art} ${paar}`
    if ((zahl[name] ?? 0) >= hoechstens) return
    zahl[name] = (zahl[name] ?? 0) + 1
    melde({ ...satz, art, paar })
  }
  for (const r of [...funde].sort((a, b) => (rang(a) < rang(b) ? -1 : 1))) {
    if (r.art !== 'sofort' && !r.paar) continue
    const verlust = r.vor === null ? 0 : r.vor - r.nach
    const art = r.art ?? (verlust <= 6 && (r.nach === null || (r.nach >= 45 && r.nach <= 97)) ? 'gut' : verlust >= 18 && r.vor >= 40 ? 'anders' : null)
    // Aus jeder Partie höchstens eine Aufgabe.
    if (!art || gesehen.has(r.id)) continue
    const zuege = nachUci(r.uci.split(' '))
    const teile = r.art === 'sofort' ? [] : beitraege(zuege, r.i, { mattfeld: r.matt, figuren: [r.geber, r.helfer].filter(Boolean) }).filter((j) => j >= r.i - 2 * RUECKBLICK)
    const frueher = teile.filter((j) => j < r.i)
    const ab = (j) => ({ id: r.id, zug: j, fen: zuege[j].before, start: Math.min(j - 1, ...teile.filter((t) => t < j)), uci: r.uci })
    if (art === 'sofort') nimm('sofort', 'alle', VORRAT.sofort, ab(r.i))
    else if (art === 'anders') nimm('anders', 'alle', VORRAT.anders, ab(r.i))
    else if (frueher.length > 0 && (zahl[`reihe ${r.paar}`] ?? 0) <= (zahl[`zug ${r.paar}`] ?? 0)) nimm('reihe', r.paar, VORRAT.reihe, ab(frueher[0]))
    else nimm('zug', r.paar, VORRAT.zug, ab(r.i))
    gesehen.add(r.id)
  }
}

// ---------- Stockfish ----------

const rund = (n) => Math.round(n * 10) / 10

/** Der Wert eines Zuges, gerechnet aus der Stellung danach. */
async function einzeln(motor, z, knoten) {
  if (z.san.endsWith('#')) return { u: uciVon(z), g: 100, m: 1, f: [] }
  const { varianten: [v] } = await motor.suche(z.after, { tiefe: 40, knoten, anzahl: 1 })
  // Patt: Danach gibt es nichts mehr zu rechnen.
  if (!v) return { u: uciVon(z), g: 50, f: [] }
  return { u: uciVon(z), g: rund(100 - gewinnVon(v)), ...(v.matt !== undefined && { m: v.matt < 0 ? 1 - v.matt : -v.matt }), f: v.pv.slice(0, 7) }
}

/** Die besten Züge einer Stellung, dazu jedes Schach und jeder Zug, der Matt droht. Der beste zuerst. */
async function tafel(motor, fen, { knoten, anzahl }) {
  const { varianten } = await motor.suche(fen, { tiefe: 40, knoten, anzahl })
  const liste = varianten.map((v) => ({ u: v.pv[0], g: rund(gewinnVon(v)), ...(v.matt !== undefined && { m: v.matt }), f: v.pv.slice(1, 8) }))
  const da = new Set(liste.map((z) => z.u))
  for (const z of new Chess(fen).moves({ verbose: true })) {
    if (da.has(uciVon(z)) || (!/[+#]/.test(z.san) && !kannMatt(z.after, z.color))) continue
    liste.push(await einzeln(motor, z, Math.round(knoten / 6)))
  }
  return liste.sort((a, b) => b.g - a.g)
}

const nach = (fen, u) => zieh(new Chess(fen), u)
const droht = (z) => !/[+#]/.test(z.san) && kannMatt(z.after, z.color)

/** Rechnet den besten Zug und die Züge, auf die es ankommt, noch einmal einzeln und länger. */
async function pruefeNach(motor, fen, liste, wichtig, knoten) {
  if (!knoten) return liste
  for (const [i, z] of liste.entries()) {
    if (i > 0 && !wichtig(z)) continue
    liste[i] = await einzeln(motor, nach(fen, z.u), knoten)
  }
  return liste.sort((a, b) => b.g - a.g)
}

/** Steht die Figur des ersten Zugs noch am alten Platz, droht der zweite dann auch? Wenn ja, hat der erste nichts beigetragen. */
function hilft(erster, stellung, zweiter) {
  const brett = new Chess(stellung)
  const figur = brett.get(erster.to)
  if (!figur || brett.get(erster.from)) return true
  brett.remove(erster.to)
  brett.put(figur, erster.from)
  try {
    const z = zieh(brett, zweiter)
    return !droht(z)
  } catch {
    return true
  }
}

/** Prüft eine Stellung. null, wenn sie für ihre Art nichts taugt. */
async function pruefe(motor, k, wie) {
  const spiel = new Chess(k.fen)
  if (spiel.isCheck() || kannMatt(k.fen, spiel.turn())) return null
  const er = spiel.turn() === 'w' ? 'b' : 'w'
  const alle = await tafel(motor, k.fen, wie)
  const beste = () => alle[0].g
  if (k.art !== 'sofort' && (beste() < 40 || alle[0].m > 0 && alle[0].m < 3)) return null
  const mitDrohung = () => alle.filter((z) => droht(nach(k.fen, z.u)))
  if (k.art === 'anders') {
    const angriffe = alle.filter((z) => /\+/.test(nach(k.fen, z.u).san) || droht(nach(k.fen, z.u)))
    if (angriffe.some((z) => beste() - z.g < 10) || !mitDrohung().some((z) => beste() - z.g >= 15)) return null
  }
  if (k.art === 'zug' || k.art === 'reihe') await pruefeNach(motor, k.fen, alle, (z) => beste() - z.g <= wie.erlaubt + 3 && (k.art === 'reihe' || droht(nach(k.fen, z.u))), wie.nachpruefen)
  const gute = mitDrohung().filter((z) => beste() - z.g <= wie.erlaubt)
  // Droht schon mit einem Zug ein Matt, ist es eine Aufgabe mit einem Zug.
  const art = k.art === 'reihe' && gute.length > 0 ? 'zug' : k.art
  if (art === 'zug' && gute.length === 0) return null
  if (art === 'reihe') {
    let geht = false
    for (const z of alle.filter((x) => beste() - x.g <= wie.erlaubt)) {
      const m1 = nach(k.fen, z.u)
      if (!istRuhig(m1) || !z.f[0]) continue
      const antwort = nach(m1.after, z.f[0])
      // Der Gegner hat abgewehrt oder gibt Schach: Dann geht der Aufbau so nicht weiter.
      const naechste = new Chess(antwort.after)
      if (naechste.isGameOver() || naechste.isCheck() || !naechste.moves({ verbose: true }).some((x) => droht(x) && hilft(m1, antwort.after, uciVon(x)))) continue
      const dann = await tafel(motor, antwort.after, { ...wie, anzahl: 5 })
      await pruefeNach(motor, antwort.after, dann, (x) => dann[0].g - x.g <= wie.erlaubt + 3 && droht(nach(antwort.after, x.u)), wie.nachpruefen)
      const weiter = dann.filter((x) => dann[0].g - x.g <= wie.erlaubt && droht(nach(antwort.after, x.u)) && hilft(m1, antwort.after, x.u))
      if (weiter.length === 0) continue
      z.d = dann
      geht = true
    }
    if (!geht) return null
  }
  const still = amZugWaere(k.fen, er)
  const { varianten: [v] } = await motor.suche(still.fen(), { tiefe: 40, knoten: Math.round(wie.knoten / 3), anzahl: 1 })
  return { ...k, art, zuege: alle, still: { u: v.pv[0], g: rund(gewinnVon(v)), ...(v.matt !== undefined && { m: v.matt }), f: v.pv.slice(1, 5) } }
}

async function pruefeAlle(liste, wie, melde) {
  let fertig = 0
  await rechne(liste, wie.netz, async (motor, k) => {
    const r = await pruefe(motor, k, wie)
    if (r) melde(r)
    if (++fertig % 200 === 0) console.log(`  ${fertig} von ${liste.length}`)
  })
}

const funde = await runde('partien', lesePartien)
const vorrat = await runde('kandidaten', (melde) => kandidaten(funde, melde))
const grob = await runde('grob', (melde) => pruefeAlle(vorrat, GROB, melde))
const zahlen = {}
const auswahl = grob.filter((k) => (zahlen[`${k.art} ${k.paar}`] = (zahlen[`${k.art} ${k.paar}`] ?? 0) + 1) <= ENDRUNDE[k.art])
const genau = await runde('genau', (melde) => pruefeAlle(auswahl, GENAU, melde))

// ---------- Aufschreiben ----------

/** Ab diesem Abstand (Prozentpunkte) ist ein Vorhaben klar besser als die anderen. */
const KLAR = 8

const alsZugwert = (z) => ({ uci: z.u, gewinn: z.g, folge: z.f, ...(z.d && { danach: z.d.map(alsZugwert) }) })

/** Nur die Züge, über die die App etwas sagen kann: der beste, alle guten Aufbauzüge, andere gute und die verlockenden, die scheitern. */
function wichtigeZuege(fen, zuege) {
  const gut = zuege.filter((z) => zuege[0].g - z.g <= GENAU.erlaubt)
  const baut = gut.filter((z) => z.d || droht(nach(fen, z.u)))
  const sonst = gut.filter((z) => !baut.includes(z)).slice(0, 4)
  const schlecht = zuege.filter((z) => !gut.includes(z))
  const verlockend = [...schlecht.filter((z) => droht(nach(fen, z.u))), ...schlecht.filter((z) => /\+/.test(nach(fen, z.u).san))].slice(0, 4)
  return [...new Set([zuege[0], ...baut, ...sonst, ...verlockend])].map((z) => [z.u, z.g, z.f.slice(0, gut.includes(z) ? 1 : 4).join(' '), ...(z.d && baut.includes(z) ? [wichtigeZuege(nach(nach(fen, z.u).after, z.f[0]).after, z.d)] : [])])
}

function alsAufgabe(r) {
  const beste = r.zuege[0].g
  const wahl = wichtigeZuege(r.fen, r.zuege)
  const roh = r.zuege.map(alsZugwert)
  const eilt = eiltEs(r.still.g, beste)
  let [paar, klar] = [null, true]
  if (r.art === 'zug' || r.art === 'reihe') {
    const alle = loesungen(r.fen, roh)
    paar = alle[0]?.plan.paar
    if (!paar) return null
    const richtig = new Set(alle.map((l) => l.wert.uci))
    klar = !r.zuege.some((z) => beste - z.g < KLAR && !richtig.has(z.u))
  } else if (r.art === 'anders') {
    paar = r.zuege.filter((z) => droht(nach(r.fen, z.u))).map((z) => mattplaene(nach(r.fen, z.u).after, nach(r.fen, z.u).color)[0].paar).find(Boolean) ?? null
    klar = !r.zuege.some((z) => beste - z.g <= GENAU.erlaubt && vorhabenVon(nach(r.fen, z.u)) !== 'anders')
  } else {
    // Nur Matts, bei denen jede Antwort durchgerechnet ist.
    if (!mattMitSchach(r.fen, 2)) return null
  }
  if ((r.art === 'anders' || r.art === 'sofort') && !klar) return null
  const spiel = nachUci(r.uci.split(' '))
  return [
    `a${r.id}${r.zug}`, r.art, paar ?? '', schwere(r.fen, r.art, roh, eilt), klar ? 1 : 0, spiel[r.start].before,
    r.uci.split(' ').slice(r.start, r.zug).join(' '), eilt ? [r.still.u, ...r.still.f.slice(0, 2)].join(' ') : '', wahl,
  ]
}

const aufgaben = genau.map(alsAufgabe).filter(Boolean).sort((a, b) => a[3] - b[3] || (a[0] < b[0] ? -1 : 1))
writeFileSync(resolve(import.meta.dirname, '../src/aufbau/aufgaben.json'), `[\n${aufgaben.map((a) => JSON.stringify(a)).join(',\n')}\n]\n`)
const zahl = (wie) => aufgaben.filter(wie).length
console.table(Object.fromEntries([...PAARE, ''].map((p) => [p || 'ohne', Object.fromEntries(['zug', 'reihe', 'sofort', 'anders'].map((art) => [art, zahl((a) => a[1] === art && a[2] === p)]))])))
console.log(`${aufgaben.length} Stellungen geschrieben.`)
