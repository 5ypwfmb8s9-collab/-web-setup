// Was an einer Stellung auffällt, als nachgerechnete Stichpunkte für Claude.
import { type Chess, type Color, type PieceSymbol } from 'chess.js'
import { fesselungen, hatFreibauer } from '../coach/fakten'
import { beute, materialText, mitZugrecht, umgekehrt } from '../coach/material'
import { DEN, NAME, liste, mehrzahl } from '../coach/sprache'
import { sanDeutsch } from '../game/notation'
import { aussenposten, laeuferUrteile } from '../lernen/felder'

const ARTEN: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p']
const START: Record<Color, Record<string, PieceSymbol>> = {
  w: { b1: 'n', g1: 'n', c1: 'b', f1: 'b' },
  b: { b8: 'n', g8: 'n', c8: 'b', f8: 'b' },
}

/** „König e1, Dame d1, Türme a1 und h1, …“ */
export function aufstellung(spiel: Chess, farbe: Color): string {
  const figuren = spiel.board().flat().filter((f) => f?.color === farbe)
  return ARTEN.flatMap((art) => {
    const felder = figuren.filter((f) => f?.type === art).map((f) => f!.square)
    if (felder.length === 0) return []
    return `${felder.length === 1 ? NAME[art] : mehrzahl(art)} ${liste(felder)}`
  }).join(', ')
}

export function material(spiel: Chess, ich: Color): string {
  const zahl = (art: PieceSymbol, farbe: Color) => spiel.findPiece({ type: art, color: farbe }).length
  const er: Color = ich === 'w' ? 'b' : 'w'
  const mehr = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  const wert = { p: 1, n: 3, b: 3, r: 5, q: 9 }
  let summe = 0
  for (const art of ['p', 'n', 'b', 'r', 'q'] as const) {
    mehr[art] = zahl(art, ich) - zahl(art, er)
    summe += mehr[art] * wert[art]
  }
  if (summe > 0) return `Material: Der Spieler hat ${materialText(mehr)} mehr.`
  if (summe < 0) return `Material: Der Gegner hat ${materialText(umgekehrt(mehr))} mehr.`
  return Object.values(mehr).every((n) => n === 0) ? 'Material: gleich.' : 'Material: gleich viel wert, aber verschiedene Figuren.'
}

/** Stichpunkte zur Stellung aus Sicht des Spielers. */
export function merkmale(spiel: Chess, ich: Color): string[] {
  const er: Color = ich === 'w' ? 'b' : 'w'
  const punkte = [material(spiel, ich)]
  const wer = (f: Color) => (f === ich ? 'Spieler' : 'Gegner')
  const figuren = spiel.board().flat().filter((f) => f !== null)

  for (const f of [ich, er]) {
    const zuHolen = beute(spiel, f === 'w' ? 'b' : 'w')
    if (zuHolen.length > 0) punkte.push(`Der ${wer(f === 'w' ? 'b' : 'w')} könnte mit Gewinn schlagen: ${liste(zuHolen.map((b) => `${NAME[b.figur]} ${b.feld}`))}.`)
  }
  const drohung = spiel.turn() === ich ? mitZugrecht(spiel, er)?.moves().find((m) => m.endsWith('#')) : undefined
  if (drohung) punkte.push(`Drohung des Gegners: ${sanDeutsch(drohung)} setzt matt.`)
  for (const f of [ich, er]) {
    for (const x of fesselungen(spiel, f)) {
      punkte.push(`Fesselung: ${NAME[spiel.get(x.fessler)!.type]} ${x.fessler} (${wer(f)}) fesselt ${DEN[x.figur]} ${x.vorn} an ${DEN[x.hinten]}.`)
    }
  }
  if (spiel.isCheck()) punkte.push(`Der ${wer(spiel.turn())} steht im Schach.`)

  for (const f of [ich, er]) {
    const rechte = spiel.getCastlingRights(f)
    const feld = figuren.find((x) => x.type === 'k' && x.color === f)!.square
    const darf = [rechte.k ? 'kurz' : '', rechte.q ? 'lang' : ''].filter(Boolean)
    // Ohne schwere Figuren ist die Königsstellung kein Thema mehr.
    if (figuren.some((x) => x.type === 'q')) punkte.push(`König des ${wer(f)}s: ${feld}${darf.length > 0 ? `, Rochade noch möglich (${darf.join(' und ')})` : ', Rochade nicht mehr möglich oder schon geschehen'}.`)
    const daheim = Object.entries(START[f]).filter(([sq, art]) => figuren.some((x) => x.square === sq && x.type === art && x.color === f))
    if (daheim.length > 0 && spiel.moveNumber() <= 15) punkte.push(`Noch nicht entwickelt beim ${wer(f)}: ${liste(daheim.map(([sq, art]) => `${NAME[art]} ${sq}`))}.`)

    const bauern = figuren.filter((x) => x.type === 'p' && x.color === f)
    const linien = bauern.map((b) => b.square[0])
    const frei = bauern.filter((b) => hatFreibauer(spiel, b.square, f)).map((b) => b.square)
    if (frei.length > 0) punkte.push(`Freibauer des ${wer(f)}s: ${liste(frei)}.`)
    const doppelt = [...new Set(linien.filter((l, i) => linien.indexOf(l) !== i))]
    if (doppelt.length > 0) punkte.push(`Doppelbauer des ${wer(f)}s auf der ${liste(doppelt.map((l) => `${l}-Linie`))}.`)
    const allein = bauern.filter((b) => ![-1, 1].some((d) => linien.includes(String.fromCharCode(b.square.charCodeAt(0) + d)))).map((b) => b.square)
    if (allein.length > 0 && allein.length < 4) punkte.push(`Isolierter Bauer des ${wer(f)}s: ${liste(allein)}.`)
    const laeufer = (x: Color) => figuren.filter((y) => y.type === 'b' && y.color === x).length
    if (laeufer(f) === 2 && laeufer(f === 'w' ? 'b' : 'w') < 2) punkte.push(`Läuferpaar: ${wer(f)}.`)
  }
  for (const a of aussenposten(spiel)) punkte.push(`Außenposten: Springer ${a.feld} (${wer(a.farbe)}).`)
  for (const l of laeuferUrteile(spiel, ich)) if (l.urteil === 'eingeschränkt') punkte.push(l.text)
  const offen = [...'abcdefgh'].filter((l) => !figuren.some((f) => f.type === 'p' && f.square[0] === l))
  if (offen.length > 0 && offen.length < 6) punkte.push(`Offene Linien: ${liste(offen.map((l) => `${l}-Linie`))}.`)
  return punkte
}
