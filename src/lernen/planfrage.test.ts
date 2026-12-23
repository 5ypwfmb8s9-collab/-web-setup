import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { folgezuege } from '../coach/folge'
import { kurs, ziele } from '../coach/strategie'
import { leseAnalyse } from '../coach/testhilfe'
import partien from '../coach/testpartien.json'
import type { Analysezeile } from '../engine/uci'
import { spieleUci } from '../game/notation'
import { erzeugePlanfrage } from './planfrage'

const zeile = (cp: number, pv: string): Analysezeile => ({ tiefe: 18, cp, pv: pv.split(' ') })

/** Alle Stellungen der Testpartien mit den Varianten, die Stockfish dort berechnet hat. */
const stellungen = partien.flatMap(({ name, zuege, werte }) => {
  const spiel = new Chess()
  return zuege.split(' ').map((uci, i) => {
    const fen = spiel.fen()
    const varianten = leseAnalyse(werte[i])?.varianten ?? []
    spieleUci(spiel, uci)
    return { wo: `${name} ${i}`, fen, varianten }
  })
})

/** Ohne den Umweg über das Profil gezählt: Fehlt den angebotenen Plänen wirklich die Grundlage? */
function pruefeGrundlose(fen: string, falsche: string[], wo: string) {
  const spiel = new Chess(fen)
  const ich = spiel.turn()
  const figuren = spiel.board().flat().flatMap((x) => (x ? [x] : []))
  const bauern = (farbe: string) => figuren.filter((x) => x.type === 'p' && x.color === farbe).map((x) => ({ linie: x.square.charCodeAt(0), reihe: Number(x.square[1]) }))
  const frei = (farbe: 'w' | 'b') => bauern(farbe).filter((b) => !bauern(farbe === 'w' ? 'b' : 'w').some((g) => Math.abs(g.linie - b.linie) <= 1 && (farbe === 'w' ? g.reihe > b.reihe : g.reihe < b.reihe)))
  const gegner = ich === 'w' ? 'b' : 'w'
  const daheim = figuren.filter((x) => x.color === ich && (ich === 'w' ? ['b1n', 'g1n', 'c1b', 'f1b'] : ['b8n', 'g8n', 'c8b', 'f8b']).includes(x.square + x.type))
  const koenig = figuren.find((x) => x.color === ich && x.type === 'k')!.square
  const damen = figuren.filter((x) => x.type === 'q').length
  const pruefung: Record<string, boolean> = {
    'Einen Freibauern nach vorn bringen': frei(ich).length === 0,
    'Einen Freibauern des Gegners aufhalten': frei(gegner).length === 0,
    'Einen schwachen Bauern angreifen': bauern(gegner).every((b) => bauern(gegner).some((x) => Math.abs(x.linie - b.linie) === 1)),
    'Alle Figuren ins Spiel bringen': daheim.length === 0,
    'Den König in Sicherheit bringen': !'def'.includes(koenig[0]) || damen === 0,
    'Einen Turm auf eine offene Linie stellen': new Set([...bauern('w'), ...bauern('b')].map((b) => b.linie)).size === 8,
  }
  for (const text of falsche) if (text in pruefung) expect(pruefung[text], `${wo}: ${text}`).toBe(true)
}

describe('Frage nach dem Plan', () => {
  it('fragt nach dem Ziel, auf das Stockfish zusteuert', () => {
    const fen = '3r1rk1/pp3ppp/2n2n2/3p4/8/2N2N2/PP2PPPP/2R2RK1 w - - 0 16'
    const f = erzeugePlanfrage(fen, [zeile(70, 'f1d1 h7h6 c1c2 a7a6 c2d2 b7b5')])!
    expect(f.optionen[f.richtig]).toBe('Den schwachen Bauern auf d5 angreifen')
    expect(f.erklaerung).toContain('Der Bauer auf d5 ist vereinzelt')
    expect(f.erklaerung).toContain('Der beste Zug dafür: Turm nach d1.')
    expect(f.tipps[2]).toBe('Es ist: Den schwachen Bauern auf d5 angreifen.')
  })

  it('fragt nicht, solange etwas anderes drängt', () => {
    // Der Springer auf f6 greift den ungedeckten Bauern auf e4 an.
    const spiel = new Chess()
    for (const z of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']) spiel.move(z)
    const varianten = [zeile(20, 'd2d3 f8c5 c2c3 a7a6 e1g1 d7d6')]
    expect(kurs(spiel.fen(), varianten)?.zuerst).not.toBeNull()
    expect(erzeugePlanfrage(spiel.fen(), varianten)).toBeNull()
  })

  it('fragt nicht, wenn der beste Zug das Ziel noch gar nicht erkennen lässt', () => {
    const fen = '3r1rk1/pp3ppp/2n2n2/3p4/8/2N2N2/PP2PPPP/3R1RK1 w - - 0 16'
    const varianten = [zeile(70, 'h2h3 h7h6 d1d2 a7a6 f1d1 b7b5')]
    expect(kurs(fen, varianten)?.ziel?.art).toBe('schwach')
    expect(erzeugePlanfrage(fen, varianten)).toBeNull()
  })

  it('gibt in echten Partien drei klare Antworten: eine richtige und zwei nachweislich falsche', () => {
    let gestellt = 0
    for (const { wo, fen, varianten } of stellungen) {
      const f = erzeugePlanfrage(fen, varianten)
      if (!f) continue
      gestellt++
      const [erster] = varianten[0].pv
      const zug = spieleUci(new Chess(fen), erster)!
      expect(new Set(f.optionen).size, wo).toBe(3)
      expect(f.optionen[f.richtig], wo).toBe(kurs(fen, varianten)?.ziel?.titel)
      const alle = ziele(fen, varianten)
      f.optionen.forEach((text, i) => {
        if (i === f.richtig) return expect(f.irrtum?.[i], wo).toBe('')
        // Jede falsche Antwort bekommt eine Begründung, und kein bester Zug dient ihr.
        expect(f.irrtum?.[i], `${wo}: ${text}`).toMatch(/^[A-ZÄÖÜ].+\.$/)
        expect(alle.find((z) => z.ziel.titel === text)?.stuetze ?? 0, `${wo}: ${text}`).toBeLessThanOrEqual(0.1)
        if (text === 'Zuerst die Randbauern vorziehen') expect(zug.piece === 'p' && 'ah'.includes(zug.from[0]), wo).toBe(false)
        if (text === 'Einen Springer an den Rand stellen') expect(zug.piece === 'n' && 'ah'.includes(zug.to[0]), wo).toBe(false)
        if (text === 'Die Damen tauschen') expect(varianten.flatMap((v) => folgezuege(fen, v.pv, 10)).some((x) => x.zug.captured === 'q'), wo).toBe(false)
        if (text === 'Den König auf der Grundreihe lassen') expect(zug.piece, wo).not.toBe('k')
        if (text === 'Den König nach vorn bringen') expect(new Chess(fen).board().flat().filter((x) => x?.type === 'q').length, wo).toBeGreaterThanOrEqual(2)
      })
      // Mögliche, aber nicht verfolgte Pläne dürfen denselben Namen tragen. Sie sind oben schon geprüft.
      pruefeGrundlose(fen, f.optionen.filter((text, i) => i !== f.richtig && !alle.some((z) => z.ziel.titel === text)), wo)
      expect([f.erklaerung, ...f.tipps, ...f.optionen].join(' '), wo).not.toMatch(/undefined|null| {2}|\.\./)
    }
    expect(gestellt).toBeGreaterThan(30)
  })
})
