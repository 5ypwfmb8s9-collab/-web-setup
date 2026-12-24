import { describe, expect, it } from 'vitest'
import type { GespeichertePartie } from '../speicher/partien'
import { FASSUNG, type ZugAnalyse } from './partie'
import { einschaetzungen, eloAus, eloSchnitt, leistungAus, MINDEST_ZUEGE, type Leistung } from './elo'

/** Partie, deren Züge in offener Stellung im Schnitt so viel Gewinnchance kosten. */
const leistung = (schnitt: number, zuege = 25): Leistung => ({ verlust: schnitt * zuege, gewicht: zuege, zuege })
const partie = (tag: number, l?: Leistung, rest: Partial<GespeichertePartie> = {}): GespeichertePartie => ({
  id: `p${tag}`, datum: `2026-12-${String(tag).padStart(2, '0')}T10:00:00.000Z`, stufe: 'Leicht', uci: [], pgn: '', farbe: 'w', leistung: l, ...rest,
})

describe('Elo-Einschätzung', () => {
  it('zählt einen Fehler in offener Stellung voll und in entschiedener kaum', () => {
    const offen = leistungAus([{ gewinnVorher: 50, verlust: 20 }, { gewinnVorher: 50, verlust: 0 }])
    const entschieden = leistungAus([{ gewinnVorher: 97, verlust: 20 }, { gewinnVorher: 50, verlust: 0 }])
    expect(offen.gewicht).toBe(2)
    expect(entschieden.verlust).toBeLessThan(offen.verlust / 5)
  })

  it('steigt, je weniger die Züge kosten, und bleibt zwischen 400 und 2800', () => {
    const werte = [40, 12, 9, 6, 4, 2, 0].map((v) => eloAus(leistung(v), []))
    expect(werte).toEqual([...werte].sort((a, b) => a - b))
    expect(new Set(werte).size).toBeGreaterThan(5)
    expect(eloAus(leistung(60, 200), [])).toBe(400)
    const stark = leistung(0, 60)
    expect(eloAus(stark, Array.from({ length: 10 }, () => stark))).toBe(2800)
    for (const w of werte) expect(w % 50).toBe(0)
  })

  it('trifft auf Dauer die Wertung, an der sie geeicht ist', () => {
    for (const [elo, verlust] of [[600, 8.58], [1000, 6.55], [1400, 5.05], [2000, 3.47]]) {
      const immerGleich = Array.from({ length: 10 }, () => leistung(verlust, 40))
      expect(Math.abs(eloAus(leistung(verlust, 40), immerGleich) - elo)).toBeLessThanOrEqual(100)
    }
  })

  it('urteilt nach einer kurzen Partie vorsichtiger als nach einer langen', () => {
    expect(eloAus(leistung(12, 8), [])).toBeGreaterThan(eloAus(leistung(12, 40), []))
    expect(eloAus(leistung(1, 8), [])).toBeLessThan(eloAus(leistung(1, 40), []))
  })

  it('braucht genug eigene Züge', () => {
    const e = einschaetzungen([partie(1, leistung(5, MINDEST_ZUEGE - 1)), partie(2, leistung(5, MINDEST_ZUEGE)), partie(3)])
    expect([...e.keys()]).toEqual(['p2'])
  })

  it('rechnet nur mit den Zügen ohne Hilfe, solange genug davon übrig sind', () => {
    const allein = einschaetzungen([partie(1, leistung(9, 20))])
    expect(einschaetzungen([partie(1, { ...leistung(9, 20), alle: leistung(6, 30) })])).toEqual(allein)
    expect(allein.get('p1')?.mitHilfe).toBe(false)
  })

  it('zeigt eine Partie fast nur mit Hilfe, nimmt sie aber weder in den Schnitt noch als Vorgeschichte', () => {
    const geholfen: Leistung = { ...leistung(9, 3), alle: leistung(1, 25) }
    const ohne = einschaetzungen([partie(1, leistung(9)), partie(3, leistung(6))])
    const mit = einschaetzungen([partie(1, leistung(9)), partie(2, geholfen), partie(3, leistung(6))])
    expect(mit.get('p2')).toMatchObject({ mitHilfe: true })
    expect(mit.get('p2')!.elo).toBeGreaterThan(mit.get('p1')!.elo)
    expect(mit.get('p3')).toEqual(ohne.get('p3'))
    expect(eloSchnitt(mit)).toBe(eloSchnitt(ohne))
  })

  it('zählt eine Partie, die nach dem Ende von früher aus weiterging, als Partie mit Hilfe', () => {
    expect(einschaetzungen([partie(1, leistung(6), { id: 'partie-1~2' })]).get('partie-1~2')?.mitHilfe).toBe(true)
  })

  it('rechnet ältere Partien aus ihrer Auswertung nach, ohne die vorgegebenen Züge', () => {
    const zuege = Array.from({ length: 40 }, (_, halbzug) => ({ halbzug, farbe: halbzug % 2 === 0 ? 'w' : 'b', gewinnVorher: 50, verlust: halbzug < 6 ? 50 : 5 }) as ZugAnalyse)
    const auswertung = { fassung: FASSUNG, kurve: [], zuege, genauigkeit: { w: 0, b: 0 }, fehler: [] }
    const alt = einschaetzungen([partie(1, undefined, { auswertung, vorgabe: 6 })]).get('p1')
    expect(alt?.elo).toBe(eloAus(leistungAus(zuege.filter((z) => z.farbe === 'w' && z.halbzug >= 6)), []))
    expect(einschaetzungen([partie(1, undefined, { auswertung: { ...auswertung, fassung: 1 } })]).size).toBe(0)
  })

  it('hat ohne Partie keinen Schnitt', () => expect(eloSchnitt(new Map())).toBeNull())
})
