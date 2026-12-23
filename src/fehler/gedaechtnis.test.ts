import { Chess, type Move } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { Zugurteil } from '../coach/einstufung'
import { ABSTAENDE, faellige, gelernt, haeufigkeit, merke, musterVon, nachUebung, type Eigenfehler } from './gedaechtnis'

const urteil = (teil: Partial<Zugurteil>): Zugurteil => ({
  bewertung: 'patzer', gewinnVorher: 50, gewinnNachher: 10, verlust: 40, bestzug: 'b8c6', besteFolge: ['b8c6'], folge: [], mattVorher: null, mattNachher: null, ...teil,
})
const jetzt = new Date('2026-12-23T12:00:00Z')
const spaeter = (tage: number) => new Date(jetzt.getTime() + tage * 86_400_000 + 1000)

/** 1. e4 e5 2. Sf3 d5?, danach fällt der Bauer auf e5. */
function patzer(): { davor: Move; zug: Move; urteil: Zugurteil } {
  const s = new Chess()
  s.move('e4'); s.move('e5')
  const davor = s.move('Nf3')
  return { davor, zug: s.move('a6'), urteil: urteil({ folge: ['f3e5', 'g8f6'] }) }
}

describe('Fehlergedächtnis', () => {
  it('erkennt die Art des Fehlers aus Material und Matt', () => {
    const { zug, urteil: u } = patzer()
    expect(musterVon(zug.before, 'a7a6', u, 'b')).toBe('eingestellt')
    expect(musterVon(zug.before, 'a7a6', urteil({ mattNachher: -2 }), 'b')).toBe('mattZugelassen')
    expect(musterVon(zug.before, 'a7a6', urteil({ mattVorher: 1 }), 'b')).toBe('mattVerpasst')
    expect(musterVon(zug.before, 'a7a6', urteil({}), 'b')).toBe('eroeffnung')
    const frei = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    expect(musterVon(frei, 'a2a3', urteil({ besteFolge: ['e4d5', 'g8f6'], folge: ['g8f6'] }), 'w')).toBe('gewinnVerpasst')
    expect(musterVon('4k3/8/8/8/8/8/4P3/4K3 w - - 0 40', 'e1d1', urteil({ besteFolge: ['e2e4'] }), 'w')).toBe('endspiel')
  })

  it('zählt denselben Fehler je Partie nur einmal und beginnt bei Wiederholung von vorn', () => {
    const p = patzer()
    let l = merke([], { ...p, partie: 'a', jetzt })
    expect(merke(l, { ...p, partie: 'a', jetzt })).toBe(l)
    l = nachUebung(l, l[0].id, true, jetzt)
    l = merke(l, { ...p, partie: 'b', jetzt })
    expect(l).toHaveLength(1)
    expect(l[0]).toMatchObject({ stufe: 0, partien: ['a', 'b'] })
    expect(haeufigkeit(l)).toEqual([{ muster: 'eingestellt', anzahl: 2 }])
  })

  it('merkt sich keine Ungenauigkeiten', () => {
    expect(merke([], { ...patzer(), urteil: urteil({ bewertung: 'ungenau' }), partie: 'a', jetzt })).toEqual([])
  })

  it('legt Gelöstes in wachsenden Abständen wieder vor, bis es gelernt ist', () => {
    let l: Eigenfehler[] = merke([], { ...patzer(), partie: 'a', jetzt })
    const { id } = l[0]
    expect(faellige(l, jetzt)).toHaveLength(1)
    let wann = jetzt
    for (const tage of ABSTAENDE) {
      expect(faellige(l, wann)).toHaveLength(1)
      l = nachUebung(l, id, true, wann)
      expect(faellige(l, wann)).toHaveLength(0)
      wann = new Date(wann.getTime() + tage * 86_400_000 + 1000)
    }
    expect(gelernt(l[0])).toBe(true)
    expect(faellige(l, spaeter(999))).toHaveLength(0)
  })

  it('fängt nach einer falschen Antwort wieder klein an', () => {
    let l = merke([], { ...patzer(), partie: 'a', jetzt })
    l = nachUebung(nachUebung(l, l[0].id, true, jetzt), l[0].id, false, jetzt)
    expect(l[0].stufe).toBe(0)
    expect(faellige(l, jetzt)).toHaveLength(0)
    expect(faellige(l, spaeter(1))).toHaveLength(1)
  })
})
