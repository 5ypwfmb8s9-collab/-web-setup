import { Chess, type Move } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { ZugAnalyse } from '../analyse/partie'
import { spieleNach } from './aufgabe'
import { alsAufgabe, fenZu, fundText, nimmDazu, pruefeDrohungen, pruefeNach, rueckschau, sucheAufbauten, type Drohung, type EigenerAufbau } from './eigene'
import { alleFragen } from './uebung'

// Drei echte Partien aus der Lichess-Datenbank. Die Zahlen an den genannten Zügen hat Stockfish berechnet.
const LAEUFER = 'e2e4 e7e5 g1f3 d7d6 d2d4 f7f6 b1c3 c7c6 f1c4 b7b5 c4d3 b5b4 c3e2 a7a5 b2b3 c8g4 e2g3 g4f3 d1f3 b8d7 d4e5 f6e5 c1b2 g8f6 a1c1 f8e7'.split(' ')
const TURM = 'e2e4 d7d5 e4e5 b8c6 f2f4 f7f6 e5f6 g8f6 d2d3 e7e6 f4f5 f8d6 f5e6 c8e6 c1g5 e8g8 b1d2 h7h6 g5f6 d8f6 g1f3 e6g4 d1e2 c6d4 e2f2 d4c2 e1d1 c2a1 h2h3 f6b2 h3g4 d6f4 f2c5'.split(' ')
const SPRINGER = 'e2e4 f7f6 g1f3 e8f7 f1c4 e7e6 e1g1 c7c6 d2d4 d7d6 e4e5 g8e7 c2c3 d6d5 c4b3 e7f5 e5f6 d8f6 f3e5 f7e7 b3c2'.split(' ')

/** Eine Auswertung, in der jeder Zug der beste war, bis auf die genannten Stellen. */
function werte(ucis: string[], stellen: Record<number, Partial<ZugAnalyse>> = {}): { zuege: ZugAnalyse[]; gespielt: Move[] } {
  const gespielt = spieleNach(new Chess().fen(), ucis)
  return {
    gespielt,
    zuege: gespielt.map((z, i): ZugAnalyse => {
      const x = { gewinnVorher: 60, gewinnNachher: 60, ...stellen[i] }
      return {
        halbzug: i, fen: z.before, farbe: z.color, uci: ucis[i], san: z.san, bewertung: 'gut', verlust: x.gewinnVorher - x.gewinnNachher,
        bestzug: ucis[i], besteFolge: [ucis[i]], folge: ucis.slice(i + 1, i + 4), mattVorher: null, mattNachher: null, ...x,
      }
    }),
  }
}
/** Überall geprüft, dass der Gegner nichts Eiliges droht, wenn nichts anderes dabeisteht. */
const suche = (ucis: string[], ich: 'w' | 'b', stellen: Record<number, Partial<ZugAnalyse>>, drohungen: Drohung[] = [], gegner: Record<number, string[]> = Object.fromEntries(ucis.map((_, i) => [i, []]))) => {
  const { zuege, gespielt } = werte(ucis, stellen)
  return sucheAufbauten({ zuege, nachpruefung: { drohungen, gegner } }, gespielt, ich, 'probe', 0, new Date('2026-12-31T12:00:00Z'))
}
const BESSER = { gewinnVorher: 71.6, gewinnNachher: 61.8, bestzug: 'd3c4', besteFolge: ['d3c4', 'g8f6', 'h2h4', 'd8c7'] }

describe('Königsangriffe in eigenen Partien', () => {
  it('findet die verpasste Mattdrohung und fragt danach alle fünf Fragen ab', () => {
    const [e, ...rest] = suche(LAEUFER, 'w', { 22: BESSER })
    expect(rest).toEqual([])
    expect(e).toMatchObject({ fund: 'drohung', paar: 'dl', halbzug: 22, droht: [], klar: true })
    expect(e.id).toMatch(/^eprobe-22-\w+$/)
    expect(e.zuege.map((z) => z.uci)).toEqual(['d3c4', 'c1b2'])
    expect(fundText(e)).toBe('Läufer nach c4 hätte Matt auf f7 gedroht.')
    expect(alleFragen(alsAufgabe(e), fenZu(e))).toEqual(['droht', 'mattfeld', 'hilft', 'fehlt', 'zug', 'abwehr'])
    expect(rueckschau(e)).toBe(`/aufgaben/aufbau/${e.id}/figur/a`)
  })

  it('erkennt die falsche Reihenfolge, wenn der gute Zug erst einen Zug später kam', () => {
    const [e] = suche(LAEUFER, 'w', { 22: BESSER, 24: { uci: 'd3c4' } })
    expect(e.fund).toBe('reihenfolge')
    expect(fundText(e)).toBe('Läufer nach c4 kam einen Zug zu spät.')
  })

  it('meldet nichts, wenn du selbst gedroht hast oder der bessere Zug nichts mit dem König zu tun hat', () => {
    expect(suche(LAEUFER, 'w', {})).toEqual([])
    expect(suche(LAEUFER, 'w', { 22: { ...BESSER, gewinnNachher: 71 } })).toEqual([])
    expect(suche(LAEUFER, 'w', { 22: { ...BESSER, bestzug: 'a2a3', besteFolge: ['a2a3', 'b4a3'] } })).toEqual([])
    // Für die andere Seite gilt derselbe Zug nicht als verpasst.
    expect(suche(LAEUFER, 'b', { 22: BESSER })).toEqual([])
  })

  it('nennt einen Angriff nur dann verfrüht, wenn er wirklich ein Angriff war und nichts zu schlagen übersehen wurde', () => {
    const frueh = { gewinnVorher: 95.9, gewinnNachher: 71.6, bestzug: 'c1g5', besteFolge: ['c1g5', 'f5d4', 'c3d4'] }
    const [e] = suche(SPRINGER, 'w', { 18: frueh })
    expect(e).toMatchObject({ fund: 'verfrueht', paar: null, klar: true })
    expect(fundText(e)).toBe('Dein Angriff mit Springer nach e5 kam zu früh.')
    expect(alleFragen(alsAufgabe(e), fenZu(e))).toEqual(['droht', 'lohnt', 'zug'])
    expect(rueckschau(e)).toBe(`/aufgaben/aufbau/${e.id}/lohnt/a`)
    // Ein fast gleich guter anderer Plan: Dann gibt es auf „angreifen oder warten?“ keine klare Antwort.
    const [unklar] = suche(SPRINGER, 'w', { 18: { ...frueh, zweiter: { uci: 'f3e5', gewinn: 95 } } })
    expect(alleFragen(alsAufgabe(unklar), fenZu(unklar))).toEqual(['droht', 'zug'])
    // Hätte Schlagen gewonnen, lag es nicht am Zeitpunkt.
    expect(suche(LAEUFER, 'w', { 10: { gewinnVorher: 60, gewinnNachher: 30, bestzug: 'd4e5', besteFolge: ['d4e5'] } })).toEqual([])
  })

  it('lässt mögliche Drohungen nachrechnen und nimmt nur die, die Stockfish gut findet', async () => {
    const { zuege } = werte(TURM, { 31: { gewinnVorher: 97.5, gewinnNachher: 94.5, bestzug: 'a8e8' } })
    const gefragt: string[] = []
    const pruefe = (cp: number) => async (halbzug: number, uci: string) => {
      gefragt.push(`${halbzug}:${uci}`)
      return { bestzug: null, tiefe: 17, varianten: [{ tiefe: 17, cp, pv: ['d2b3', 'b2f2', 'b3a1'] }] }
    }
    const gut = await pruefeDrohungen({ zuege }, 'b', 0, pruefe(-1000))
    expect(gefragt).toContain('31:f8e8')
    // Stockfishs eigener bester Zug braucht keine zweite Prüfung.
    expect(gefragt).not.toContain('31:a8e8')
    expect(gut.map((d) => d.halbzug)).toContain(31)
    expect(await pruefeDrohungen({ zuege }, 'b', 0, pruefe(300))).toEqual([])
    expect(await pruefeDrohungen({ zuege }, 'b', 0, async () => null)).toEqual([])
    expect(await pruefeDrohungen({ zuege }, 'b', 0, pruefe(-1000), () => true)).toEqual([])

    const [e] = suche(TURM, 'b', { 31: { gewinnVorher: 97.5, gewinnNachher: 94.5, bestzug: 'a8e8', besteFolge: ['a8e8', 'd2b3'] } }, gut.filter((d) => d.halbzug === 31))
    expect(e).toMatchObject({ fund: 'drohung', paar: 'ds', klar: false })
    expect(e.zuege.at(-1)!.uci).toBe('d6f4')
    expect(alleFragen(alsAufgabe(e), fenZu(e))).not.toContain('lohnt')
  })

  it('lässt Stockfish prüfen, ob es eilte, und behauptet ohne diese Prüfung nichts', async () => {
    const { zuege, gespielt } = werte(LAEUFER, { 22: BESSER })
    const ergebnis = (cp: number, pv: string[]) => ({ bestzug: pv[0], tiefe: 17, varianten: [{ tiefe: 17, cp, pv }] })
    const gefragt: string[] = []
    const rechner = (cp: number) => ({
      zug: async () => ergebnis(1000, ['a7a6']),
      stellung: async (fen: string) => { gefragt.push(fen); return ergebnis(cp, ['g8f6', 'd3c4', 'f6g4', 'c4f7']) },
    })
    const pruefe = (cp: number, abbruch = () => false) => pruefeNach({ zuege }, gespielt, 'w', 0, rechner(cp), abbruch)
    // Mit einem geschenkten Zug stünde Schwarz viel besser: Dann droht er etwas.
    const eilig = (await pruefe(300))!
    expect(gefragt).toHaveLength(1)
    expect(gefragt[0].split(' ')[1]).toBe('b')
    expect(eilig.gegner).toEqual({ 22: ['g8f6', 'd3c4', 'f6g4'] })
    const [e] = sucheAufbauten({ zuege, nachpruefung: eilig }, gespielt, 'w', 'probe')
    expect(alsAufgabe(e).droht).toEqual(['g8f6', 'd3c4', 'f6g4'])
    expect((await pruefe(-120))!.gegner).toEqual({ 22: [] })
    // Ohne Ergebnis oder nach dem Verlassen der Seite bleibt die Stellung ungeprüft und wird nicht gemeldet.
    expect(await pruefe(300, () => true)).toBeNull()
    expect(await pruefeNach({ zuege }, gespielt, 'w', 0, { ...rechner(300), stellung: async () => null })).toBeNull()
    expect(sucheAufbauten({ zuege }, gespielt, 'w', 'probe')).toEqual([])
    expect(suche(LAEUFER, 'w', { 22: BESSER }, [], {})).toEqual([])
  })

  it('meldet nichts, wenn du gerade im Schach standst', () => {
    // Nach Dh4+ zählt der eigene König. Ein ruhiger Zug, der dazwischenzieht, ist kein Angriff.
    const imSchach = 'e2e4 e7e5 f2f4 d8h4 g2g3 h4e7'.split(' ')
    const { zuege } = werte(imSchach)
    expect(new Chess(zuege[4].fen).isCheck()).toBe(true)
    expect(suche(imSchach, 'w', { 4: { gewinnVorher: 80, gewinnNachher: 40, bestzug: 'g2g3', besteFolge: ['g2g3'], uci: 'e1e2' } })).toEqual([])
  })

  it('unterscheidet zwei Stellungen, wenn nach dem Zurücknehmen anders weitergespielt wurde', () => {
    const [e] = suche(LAEUFER, 'w', { 22: BESSER })
    const anders = [...LAEUFER.slice(0, 14), 'h2h3', ...LAEUFER.slice(15, 22), 'c1d2', ...LAEUFER.slice(23)]
    const [f] = suche(anders, 'w', { 22: BESSER })
    expect(f.halbzug).toBe(e.halbzug)
    expect(f.id).not.toBe(e.id)
    expect(nimmDazu([e], [f])).toHaveLength(2)
    // Bis zur selben Stelle dieselben Züge: Das ist dieselbe Stellung.
    expect(suche([...LAEUFER.slice(0, 23), 'd8c7'], 'w', { 22: BESSER })[0].id).toBe(e.id)
  })

  it('merkt sich jede Stellung nur einmal und höchstens sechzig', () => {
    const [e] = suche(LAEUFER, 'w', { 22: BESSER })
    const nr = (i: number): EigenerAufbau => ({ ...e, id: `e${i}` })
    expect(nimmDazu([e], [e])).toHaveLength(1)
    const voll = nimmDazu(Array.from({ length: 60 }, (_, i) => nr(i)), [nr(99)])
    expect(voll).toHaveLength(60)
    expect(voll.some((x) => x.id === 'e99')).toBe(true)
  })
})
