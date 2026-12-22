import { describe, expect, it } from 'vitest'
import { analysierePartie, genauigkeitAusVerlust, type Auswerter } from './partie'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const NACH_H4 = 'rnbqkbnr/pppppppp/8/8/7P/8/PPPPPPP1/RNBQKBNR b'

describe('Partie-Analyse', () => {
  it('erkennt einen Patzer, wenn Weiß nach h4 eine Figur verliert', async () => {
    // Stellung vor h4: Weiß kann e4 spielen (0). Nach h4 steht Schwarz am Zug +3 Bauern.
    const auswerter: Auswerter = async (fen) => {
      if (fen.split(' ')[0] === START.split(' ')[0]) return { bestzug: 'e2e4', info: { tiefe: 10, cp: 0, pv: [] } }
      if (fen.startsWith(NACH_H4)) return { bestzug: 'd7d5', info: { tiefe: 10, cp: 300, pv: [] } }
      return { bestzug: null, info: { tiefe: 10, cp: 0, pv: [] } }
    }
    const analyse = await analysierePartie(['h2h4', 'a7a6'], auswerter)
    expect(analyse.zuege[0].bewertung).toBe('patzer')
    expect(analyse.zuege[0].verlustCp).toBe(300)
    expect(analyse.fehler[0]).toMatchObject({ gespielt: 'h2h4', farbe: 'w' })
  })

  it('liefert eine Kurve mit einem Wert je Halbzug plus Startstellung', async () => {
    const auswerter: Auswerter = async () => ({ bestzug: null, info: { tiefe: 5, cp: 0, pv: [] } })
    const analyse = await analysierePartie(['e2e4', 'e7e5'], auswerter)
    expect(analyse.kurve).toHaveLength(3)
  })

  it('gibt bei besten Zügen die volle Genauigkeit', async () => {
    const auswerter: Auswerter = async (fen) => ({
      bestzug: fen === START ? 'e2e4' : null,
      info: { tiefe: 5, cp: 0, pv: [] },
    })
    const analyse = await analysierePartie(['e2e4'], auswerter)
    expect(analyse.zuege[0].bewertung).toBe('bester')
    expect(analyse.genauigkeit.w).toBe(100)
  })

  it('rechnet die Genauigkeit vereinfacht aus dem Verlust', () => {
    expect(genauigkeitAusVerlust(0)).toBe(100)
    expect(genauigkeitAusVerlust(200)).toBeLessThan(genauigkeitAusVerlust(50))
  })
})
