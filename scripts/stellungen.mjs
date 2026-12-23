// Sucht die Stellungen für das Strategie-Training: ruhige Stellungen aus echten Partien, in denen der
// Coach (src/coach/strategie.ts) ein klares Ziel findet und Stockfish mit dem großen Netz es bestätigt.
//
//   zstd -dc lichess_db_standard_rated_2016-03.pgn.zst | node scripts/stellungen.mjs <arbeitsordner>
//
// Jede Runde legt ihr Ergebnis im Arbeitsordner ab und wird beim nächsten Lauf übersprungen.
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'
import { GROSS, LEICHT, ausApp, rechne, runden, src } from './motoren.mjs'

const ORDNER = resolve(process.argv[2] ?? 'stellungen')
const ZIEL = resolve(import.meta.dirname, '../src/strategie/stellungen.json')
/** Höchstens so viele Stellungen gehen je Plan in die zweite Runde und kommen am Ende in die App. */
const JE_ZIEL = 44
const JE_PLAN = 14

const runde = runden(ORDNER)
const { stellungFuerDrohung, ruhig, planVon, planfrageZu, ausRoh, istPlanArt } = await ladeCoach()

const partien = await runde('partien', lesePartien)
const runde1 = await runde('runde1', async (melde) => {
  const kandidaten = partien.flatMap(ruhigeStellungen)
  const gefunden = []
  await rechne(kandidaten, LEICHT, async (motor, k) => {
    const { varianten } = await motor.suche(k.fen, { tiefe: 12, knoten: 250_000, anzahl: 4 })
    const plan = planVon(k.fen, varianten)
    if (plan && istPlanArt(plan.art)) gefunden.push({ ...k, ...plan })
  })
  klarste(gefunden, JE_ZIEL).forEach(melde)
})
const runde2 = await runde('runde2', (melde) => rechne(runde1, GROSS, async (motor, k) => {
  const { varianten } = await motor.suche(k.fen, { tiefe: 21, knoten: 800_000, anzahl: 5 })
  if (varianten.length > 0) melde({ fen: k.fen, id: k.id, zug: k.zug, varianten })
}))
const klare = runde2.filter((k) => istPlanArt(planVon(k.fen, k.varianten)?.art))
const runde3 = await runde('runde3', (melde) => rechne(klare, GROSS, async (motor, k) => {
  const partie = partien.find((p) => p.id === k.id)
  const spiel = new Chess()
  for (const [san] of partie.zuege.slice(0, k.zug - 1)) spiel.move(san)
  const fenVorher = spiel.fen()
  const letzter = spiel.move(partie.zuege[k.zug - 1][0])
  if (spiel.fen() !== k.fen) throw new Error(`Partie ${k.id} passt nicht zur Stellung`)
  const { varianten, tiefe } = await motor.suche(k.fen, { tiefe: 24, knoten: 1_200_000, anzahl: 5 })
  const gegner = stellungFuerDrohung(spiel)
  const drohung = gegner ? (await motor.suche(gegner, { tiefe: 18, knoten: 300_000, anzahl: 1 })).varianten[0] : null
  const plan = planVon(k.fen, varianten)
  if (!istPlanArt(plan?.art)) return
  const zeile = (v) => [v.cp ?? null, v.pv.slice(0, 10).join(' '), ...(v.matt === undefined ? [] : [v.matt])]
  const uci = letzter.from + letzter.to + (letzter.promotion ?? '')
  melde({ fen: k.fen, roh: [k.id, plan.art, fenVorher, uci, Math.round((partie.elo[0] + partie.elo[1]) / 2), tiefe, varianten.map(zeile), drohung ? zeile(drohung) : null] })
}))
// Zum Schluss dieselbe Berechnung wie in der App, mit dem letzten Zug des Gegners.
const fertig = runde3.flatMap(({ fen, roh }) => {
  const aufgabe = ausRoh(roh)
  const plan = planVon(fen, aufgabe.varianten)
  const frage = plan && planfrageZu(aufgabe)
  return frage?.kurs.ziel.id === plan?.ziel && plan?.art === roh[1] && !frage.kurs.zuerst ? [{ roh, vorsprung: plan.vorsprung }] : []
})

// Die klarsten Stellungen je Plan, aus jeder Partie höchstens zwei. Die klarsten kommen zuerst dran.
const auswahl = []
const [jePlan, jePartie] = [new Map(), new Map()]
for (const { roh } of fertig.sort((a, b) => b.vorsprung - a.vorsprung)) {
  const [id, art] = roh
  if ((jePlan.get(art) ?? 0) >= JE_PLAN || (jePartie.get(id) ?? 0) >= 2) continue
  jePlan.set(art, (jePlan.get(art) ?? 0) + 1)
  jePartie.set(id, (jePartie.get(id) ?? 0) + 1)
  // Zwei Stellungen aus einer Partie brauchen verschiedene Kennungen.
  auswahl.push(jePartie.get(id) === 1 ? roh : [`${id}b`, ...roh.slice(1)])
}
writeFileSync(ZIEL, `[\n${auswahl.map((a) => JSON.stringify(a)).join(',\n')}\n]\n`)
console.log(`${auswahl.length} Stellungen:`, Object.fromEntries(jePlan))
process.exit(0)

/** Die eindeutigsten Stellungen, höchstens `anzahl` je Ziel. */
function klarste(stellungen, anzahl) {
  const zahl = new Map()
  return stellungen.filter((k) => istPlanArt(k.art)).sort((a, b) => b.vorsprung - a.vorsprung).filter((k) => {
    zahl.set(k.art, (zahl.get(k.art) ?? 0) + 1)
    return zahl.get(k.art) <= anzahl
  })
}

/** Partien starker Spieler mit Bewertungen von Lichess. */
async function lesePartien(melde) {
  let kopf = {}
  for await (const zeile of createInterface({ input: process.stdin })) {
    const feld = /^\[(\w+) "(.*)"\]/.exec(zeile)
    if (feld) kopf[feld[1]] = feld[2]
    if (!zeile.startsWith('1.')) continue
    const elo = [Number(kopf.WhiteElo), Number(kopf.BlackElo)]
    if (Math.min(...elo) >= 2000 && Number.parseInt(kopf.TimeControl, 10) >= 180 && zeile.includes('%eval') && kopf.Termination === 'Normal') {
      const zuege = [...zeile.matchAll(/(?:\d+\.+ )?([KQRBNa-hO][^\s{}]*) \{ \[%eval ([^\]]+)\]/g)].map(([, san, wert]) => [san.replace(/[?!]+$/, ''), wert])
      if (zuege.length >= 60) melde({ id: kopf.Site.split('/').at(-1), elo, zuege })
    }
    kopf = {}
  }
}

/** Stellungen, in denen gerade nichts hängt und die Bewertung stillsteht. */
function ruhigeStellungen({ id, zuege }) {
  const spiel = new Chess()
  const wert = (i) => (i < 0 ? 0.2 : zuege[i][1].startsWith('#') ? 99 : Number(zuege[i][1]))
  const liste = []
  let letzte = -99
  for (const [i, [san]] of zuege.entries()) {
    const vor = wert(i - 1)
    const still = Math.abs(vor - wert(i)) < 0.45 && Math.abs(vor - wert(i - 2)) < 0.6 && Math.abs(vor) <= (i > 60 ? 2.2 : 1.4)
    if (i >= 14 && i <= 110 && i - letzte >= 11 && still && ruhig(spiel)) {
      liste.push({ fen: spiel.fen(), id, zug: i })
      letzte = i
    }
    spiel.move(san)
  }
  return liste
}

/** Baut aus dem Quelltext der App die Teile, die hier gebraucht werden. */
async function ladeCoach() {
  const eingang = `
    import { beute } from ${src('coach/material.ts')}
    import { profil } from ${src('coach/profil.ts')}
    import { kurs, ziele } from ${src('coach/strategie.ts')}
    import { gewinnVon } from ${src('engine/gewinn.ts')}
    import { spieleUci } from ${src('game/notation.ts')}
    import { antworten } from ${src('lernen/planfrage.ts')}
    import { Chess } from 'chess.js'
    import { besterZug } from ${src('coach/bester.ts')}
    export { stellungFuerDrohung } from ${src('coach/bester.ts')}
    export { planfrageZu, ausRoh } from ${src('strategie/training.ts')}
    export { istPlanArt } from ${src('strategie/plaene.ts')}

    export function ruhig(spiel) {
      return !spiel.isCheck() && !beute(spiel, 'w')[0] && !beute(spiel, 'b')[0] && profil(spiel.fen())[spiel.turn()].bauern.length > 1
    }

    // Als Beispiel taugt ein Zug, dem man den Plan ansieht und dessen Figur nicht gleich wieder zurückgeht.
    function beispielhaft(fen, varianten, k) {
      const b = besterZug(fen, varianten, null, k)
      if (!b?.dientZiel || (k.ziel.art === 'angriff' && b.wirkung.includes(' nahe dem '))) return false
      const eigene = varianten[0].pv.filter((_, i) => i % 2 === 0).slice(0, 3)
      return !eigene.some((x, i) => i > 0 && x.slice(0, 2) === eigene[i - 1].slice(2, 4) && x.slice(2, 4) === eigene[i - 1].slice(0, 2))
    }

    // Das Ziel der Stellung, wenn es klar vorn liegt und schon der beste Zug ihm dient.
    export function planVon(fen, varianten) {
      if (varianten.length < 3 || varianten.some((v) => v.matt !== undefined)) return null
      const k = kurs(fen, varianten)
      const zug = spieleUci(new Chess(fen), varianten[0].pv[0])
      if (!k?.ziel || k.zuerst || !zug || zug.captured || zug.san.includes('+')) return null
      const [a, b] = ziele(fen, varianten)
      if (!a || a.ziel.id !== k.ziel.id || !a.gleich || a.stuetze < 0.95 || (b && a.punkte - b.punkte < 0.35)) return null
      if (!antworten(fen, varianten, k.ziel)) return null
      if (!beispielhaft(fen, varianten, k)) return null
      // Ein Plan soll sich lohnen. Nur beim Aufhalten darf die eigene Stellung schlechter sein.
      if (gewinnVon(varianten[0]) < (k.ziel.art === 'stoppen' ? 25 : 38)) return null
      return { ziel: k.ziel.id, art: k.ziel.art, vorsprung: b ? a.punkte - b.punkte : 9, abstand: gewinnVon(varianten[0]) - gewinnVon(varianten[1]) }
    }`
  return ausApp(eingang)
}
