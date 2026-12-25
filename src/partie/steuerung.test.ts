import { beforeEach, describe, expect, it } from 'vitest'
import { Chess, type Square } from 'chess.js'
import type { Ergebnis, SuchAuftrag } from '../engine/EngineClient'
import { uciVon } from '../game/notation'
import { ideenAus } from './ideen'
import { FOLGE_TIEFE, PartieSteuerung, eigeneWertungen, stammVon, type Dienste, type PartieSicherung, type PartieZustand } from './steuerung'

/** Engine-Ersatz: Der Test entscheidet, wann welche Antwort kommt. Mit eigener Uhr entscheidet er auch, wie viel Zeit vergeht. */
function aufbau(antworten: string[] = [], { mitUhr = false, mitFolge = false } = {}) {
  type Offen = { zuege: string[]; fen?: string; varianten?: number; tiefe?: number; ms?: number; stand?: SuchAuftrag['beiStand']; fertig: (e: Ergebnis | null) => void; gestoppt: boolean; verworfen: boolean }
  const suchen: Offen[] = []
  /** Suchen nach der Absicht des Gegners. Sie rechnen an einer Stellung statt an einer Zugfolge. */
  const drohsuchen: Offen[] = []
  /** Suchen, die eine zu kurze Folge ergänzen. Ohne `mitFolge` bleibt sie so kurz, wie der Test sie nennt. */
  const folgesuchen: Offen[] = []
  const gesichert: (PartieSicherung | null)[] = []
  const beendet: PartieZustand[] = []
  const beurteilt: string[] = []
  const wecker: { um: number; los: () => void }[] = []
  let zeit = 0
  let gegnerAufrufe = 0
  const dienste: Dienste = {
    analyse: (a: SuchAuftrag) => {
      let fertig!: (e: Ergebnis | null) => void
      const ergebnis = new Promise<Ergebnis | null>((r) => (fertig = r))
      const s = { zuege: a.zuege ?? [], fen: a.fen, varianten: a.optionen?.MultiPV, tiefe: a.tiefe, ms: a.bedenkzeitMs, stand: a.beiStand, fertig, gestoppt: false, verworfen: false }
      const istFolge = a.tiefe === FOLGE_TIEFE
      ;(istFolge ? folgesuchen : a.fen ? drohsuchen : suchen).push(s)
      if (istFolge && !mitFolge) fertig(null)
      return { ergebnis, stoppen: () => { s.gestoppt = true }, verwerfen: () => { s.verworfen = true; fertig(null) } }
    },
    gegnerZug: () => {
      gegnerAufrufe++
      return Promise.resolve(antworten.shift() ?? null)
    },
    grenzen: () => ({ zeigeTiefe: 15, zeigeMs: 1000, tiefe: 16, ms: 2500 }),
    warte: (ms) => (mitUhr ? new Promise((los) => wecker.push({ um: zeit + ms, los })) : Promise.resolve()),
    theorie: () => null,
    beurteilt: (zug) => beurteilt.push(zug.san),
    sichere: (p) => gesichert.push(p),
    beendet: (p) => beendet.push(p),
  }
  const p = new PartieSteuerung(dienste)
  /** Beantwortet die offene Suche zu einer Zugfolge mit einem legalen besten Zug. */
  const antworte = (zuege: string[], cp = 20, best?: string) => {
    const spiel = new Chess()
    for (const z of zuege) spiel.move({ from: z.slice(0, 2), to: z.slice(2, 4), promotion: z[4] })
    const zug = best ?? uciVon(spiel.moves({ verbose: true })[0])
    suchen.findLast((s) => s.zuege.join() === zuege.join())!.fertig({ bestzug: zug, tiefe: 16, varianten: [{ tiefe: 16, cp, pv: [zug] }] })
  }
  const vergehe = async (ms: number) => {
    const ziel = zeit + ms
    for (;;) {
      await ruhe()
      const [naechster] = wecker.filter((w) => w.um <= ziel).sort((x, y) => x.um - y.um)
      if (!naechster) break
      wecker.splice(wecker.indexOf(naechster), 1)
      zeit = naechster.um
      naechster.los()
    }
    zeit = ziel
  }
  /** Die kurze Suche nur für das Urteil über den letzten Zug dieser Zugfolge. */
  const urteilssuche = (...zuege: string[]) => suchen.findLast((s) => s.varianten === 1 && s.zuege.join() === zuege.join())
  return { p, suchen, drohsuchen, folgesuchen, gesichert, beendet, beurteilt, antworte, vergehe, urteilssuche, aufrufe: () => gegnerAufrufe }
}
const ruhe = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }

describe('Partie gegen Stockfish', () => {
  let a: ReturnType<typeof aufbau>
  beforeEach(() => { a = aufbau(['e7e5', 'b8c6', 'g8f6']) })

  it('beantwortet den eigenen Zug und beurteilt jeden Zug beider Seiten', async () => {
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.antworte([], 30, 'e2e4')
    await ruhe()
    expect(a.p.zustand()?.analyse?.bestzug).toBe('e2e4')
    expect(a.p.ziehe('e2', 'e4')?.san).toBe('e4')
    expect(a.p.zustand()).toMatchObject({ gegnerDenkt: true, analyse: null })
    await ruhe()
    expect(a.p.zustand()?.zuege.map((z) => z.san)).toEqual(['e4', 'e5'])
    a.antworte(['e2e4'], -30, 'e7e5')
    a.antworte(['e2e4', 'e7e5'], 30, 'g1f3')
    await ruhe()
    expect(a.p.zustand()?.urteile.map((u) => u?.bewertung)).toEqual(['bester', 'bester'])
  })

  describe('zeigt Vorschläge', () => {
    /** Zwischenstand mit zwei Zügen, der beste zuerst. */
    const stand = (tiefe: number, zug: string, cp: number, anderer = 'd2d4', andererCp = 0): Ergebnis => (
      { bestzug: zug, tiefe, varianten: [{ tiefe, cp, pv: [zug] }, { tiefe, cp: andererCp, pv: [anderer] }] }
    )
    const gezeigt = () => a.p.zustand()!.analyse?.varianten[0].pv[0] ?? null
    beforeEach(() => {
      a = aufbau(['e7e5', 'b8c6'], { mitUhr: true })
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    })

    it('sobald der beste Zug feststeht, und lässt sie dann stehen', async () => {
      const [suche] = a.suchen
      for (const t of [12, 13, 14]) suche.stand!(stand(t, 'e2e4', 30))
      expect(a.p.zustand()).toMatchObject({ rechnet: true, analyse: null })
      suche.stand!(stand(15, 'e2e4', 30))
      expect(gezeigt()).toBe('e2e4')
      const vorschlag = a.p.zustand()!.analyse
      // Jetzt liegt ein gleich guter Zug knapp vorne. Das ist kein Grund, etwas anderes zu zeigen.
      suche.stand!(stand(16, 'd2d4', 35, 'e2e4', 28))
      expect(a.p.zustand()!.analyse).toBe(vorschlag)
      suche.fertig(stand(17, 'd2d4', 35, 'e2e4', 28))
      await ruhe()
      expect(a.p.zustand()!.rechnet).toBe(false)
      expect(a.p.zustand()!.analyse).toBe(vorschlag)
      // Fürs Urteil gelten die neuesten Zahlen, der gezeigte Zug bleibt der beste.
      expect(a.p.analyseNach(0)).toMatchObject({ bestzug: 'e2e4', tiefe: 17 })
    })

    it('spätestens nach einer Sekunde, aber nie aus einer zu flachen Suche', async () => {
      const [suche] = a.suchen
      suche.stand!(stand(6, 'a2a3', 0))
      await a.vergehe(1000)
      expect(gezeigt()).toBeNull()
      suche.stand!(stand(12, 'e2e4', 30))
      expect(gezeigt()).toBe('e2e4')

      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      a.suchen.at(-1)!.stand!(stand(13, 'g1f3', 30))
      await a.vergehe(999)
      expect(gezeigt()).toBeNull()
      await a.vergehe(1)
      expect(gezeigt()).toBe('g1f3')
    })

    it('und rechnet nicht weiter, wenn sich nichts mehr ändert', () => {
      const [suche] = a.suchen
      expect(suche.ms).toBe(2500)
      for (const t of [12, 13, 14, 15]) suche.stand!(stand(t, 'e2e4', 30))
      expect(suche.gestoppt).toBe(false)
      suche.stand!(stand(16, 'e2e4', 30))
      expect(suche.gestoppt).toBe(true)
    })

    it('und ersetzt sie am Ende nur, wenn ein anderer Zug klar besser ist', async () => {
      const [suche] = a.suchen
      for (const t of [13, 14, 15]) suche.stand!(stand(t, 'e2e4', 30))
      suche.stand!(stand(16, 'd2d4', 150, 'e2e4', 20))
      expect(gezeigt()).toBe('e2e4')
      suche.fertig(stand(17, 'd2d4', 150, 'e2e4', 20))
      await ruhe()
      expect(gezeigt()).toBe('d2d4')
    })

    it('und bewertet den gezeigten Zug als besten, auch wenn am Ende ein gleich guter knapp vorne liegt', async () => {
      const [suche] = a.suchen
      for (const t of [13, 14, 15]) suche.stand!(stand(t, 'e2e4', 30))
      suche.stand!(stand(16, 'd2d4', 35, 'e2e4', 28))
      a.p.ziehe('e2', 'e4')
      expect(a.p.zustand()!.urteile[0]?.bewertung).toBe('bester')
    })

    it.each([['e7e5', 'g1f3'], ['c7c5', 'b1c3']])('und bleibt beim angekündigten Zug, solange der Gegner mitspielt: nach %s ist es %s', async (antwort, erwartet) => {
      a = aufbau([antwort], { mitUhr: true })
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      const pv = ['e2e4', 'e7e5', 'g1f3']
      a.suchen[0].fertig({ bestzug: 'e2e4', tiefe: 16, varianten: [{ tiefe: 16, cp: 30, pv }] })
      await ruhe()
      a.p.ziehe('e2', 'e4')
      await a.vergehe(2000)
      expect(a.p.zustand()!.zuege).toHaveLength(2)
      a.suchen.at(-1)!.fertig(stand(16, 'b1c3', 40, 'g1f3', 34))
      await ruhe()
      expect(gezeigt()).toBe(erwartet)
    })

    it('und erkennt eine gezeigte Idee, die sich noch als Fehler herausstellt', async () => {
      const [suche] = a.suchen
      for (const t of [13, 14, 15]) suche.stand!(stand(t, 'e2e4', 30, 'd2d4', 20))
      const ideen = () => ideenAus(new Chess().fen(), a.p.zustand()!.analyse!).ideen.map((i) => i.zeile.pv[0])
      expect(ideen()).toEqual(['e2e4', 'd2d4'])
      suche.fertig(stand(16, 'e2e4', 30, 'd2d4', -250))
      await ruhe()
      expect(ideen()).toEqual(['e2e4'])
      a.p.ziehe('d2', 'd4')
      expect(a.p.zustand()!.urteile[0]?.bewertung).toBe('patzer')
    })

    it('und lässt sie stehen, wenn man die Partie verlässt und zurückkommt', async () => {
      for (const t of [13, 14, 15]) a.suchen[0].stand!(stand(t, 'e2e4', 30))
      const vorschlag = a.p.zustand()!.analyse
      a.p.pausiere()
      // Endgültig ist der Vorschlag noch nicht, darauf warten Tipp und Erklärung.
      expect(a.p.zustand()).toMatchObject({ rechnet: true, analyse: vorschlag })
      a.p.setzeFort()
      expect(a.suchen).toHaveLength(2)
      for (const t of [12, 13, 14, 15]) a.suchen[1].stand!(stand(t, 'd2d4', 35, 'e2e4', 30))
      expect(a.p.zustand()!.analyse).toBe(vorschlag)
      a.suchen[1].fertig(stand(16, 'd2d4', 35, 'e2e4', 30))
      await ruhe()
      expect(a.p.zustand()).toMatchObject({ rechnet: false, analyse: vorschlag })
    })

    describe('mit einer zu kurzen Folge', () => {
      const zeile = (zug: string, cp: number, ...weiter: string[]) => ({ tiefe: 16, cp, pv: [zug, ...weiter] })
      const beste = ['e2e4', 'e7e5', 'g1f3', 'b8c6']
      const rest = ['f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7']
      const zweite = zeile('d2d4', 25, 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c4d5', 'e6d5', 'c1g5', 'f8e7')
      const schwach = zeile('g2g4', -120, 'd7d5')
      const plan = () => a.p.zustand()!.analyse!.varianten.map((v) => v.pv)
      beforeEach(async () => {
        a = aufbau([], { mitFolge: true })
        a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
        a.suchen[0].fertig({ bestzug: 'e2e4', tiefe: 16, varianten: [zeile('e2e4', 30, ...beste.slice(1)), zweite, schwach] })
        await ruhe()
      })

      it('und ergänzt sie, ohne etwas zu ändern, das schon zu sehen ist', async () => {
        // Endgültig ist der Vorschlag erst mit der ganzen Folge, darauf warten Tipp und Erklärung.
        expect(a.p.zustand()!.rechnet).toBe(true)
        expect(plan()).toEqual([beste, zweite.pv, schwach.pv])
        // Lange Folgen brauchen nichts, und schwache Züge sind keine Idee.
        expect(a.folgesuchen.map((s) => s.zuege)).toEqual([beste])
        a.folgesuchen[0].fertig({ bestzug: 'f1b5', tiefe: 12, varianten: [{ tiefe: 12, cp: 28, pv: rest }] })
        await ruhe()
        expect(a.p.zustand()!.rechnet).toBe(false)
        expect(plan()).toEqual([[...beste, ...rest], zweite.pv, schwach.pv])
      })

      it('und zeigt sie so, wie sie ist, wenn die Ergänzung ausfällt', async () => {
        a.folgesuchen[0].fertig(null)
        await ruhe()
        expect(a.p.zustand()!.rechnet).toBe(false)
        expect(plan()[0]).toEqual(beste)
      })

      it('und rechnet nicht daran weiter, sobald man zieht', async () => {
        a.p.ziehe('e2', 'e4')
        expect(a.folgesuchen[0].verworfen).toBe(true)
        await ruhe()
        expect(a.p.zustand()!.analyse).toBeNull()
      })

      it('und holt die Ergänzung nach, wenn man die Partie verlässt und zurückkommt', async () => {
        a.p.pausiere()
        expect(a.folgesuchen[0].verworfen).toBe(true)
        a.p.setzeFort()
        expect(a.suchen).toHaveLength(1)
        a.folgesuchen[1].fertig({ bestzug: 'f1b5', tiefe: 12, varianten: [{ tiefe: 12, cp: 28, pv: rest }] })
        await ruhe()
        expect(a.p.zustand()!.rechnet).toBe(false)
        expect(plan()[0]).toEqual([...beste, ...rest])
      })

      it('und behält die ganze Folge, wenn man später zurückkommt oder den Zug zurücknimmt', async () => {
        a.folgesuchen[0].fertig({ bestzug: 'f1b5', tiefe: 12, varianten: [{ tiefe: 12, cp: 28, pv: rest }] })
        await ruhe()
        const vorschlag = a.p.zustand()!.analyse
        a.p.pausiere()
        a.p.setzeFort()
        expect(a.p.zustand()).toMatchObject({ rechnet: false, analyse: vorschlag })
        a.p.ziehe('a2', 'a3')
        a.p.zurueck()
        expect(a.p.zustand()!.zuege).toHaveLength(0)
        expect(a.p.zustand()!.analyse).toBe(vorschlag)
        expect(a.folgesuchen).toHaveLength(1)
      })

      it('und ergänzt nichts, wenn die Partie danach zu Ende ist', async () => {
        a = aufbau([], { mitFolge: true })
        a.p.neu({ farbe: 'b', stufe: 3, lernmodus: false, uci: ['f2f3', 'e7e5', 'g2g4'] })
        a.suchen[0].fertig({ bestzug: 'd8h4', tiefe: 16, varianten: [{ tiefe: 16, matt: 1, pv: ['d8h4'] }] })
        await ruhe()
        expect(a.folgesuchen).toHaveLength(0)
        expect(a.p.zustand()!.rechnet).toBe(false)
      })
    })

    it('nicht mehr zu einer Stellung, die man schon verlassen hat', async () => {
      const [suche] = a.suchen
      suche.stand!(stand(13, 'e2e4', 30))
      a.p.ziehe('d2', 'd4')
      await a.vergehe(1000)
      for (const t of [14, 15, 16]) suche.stand!(stand(t, 'e2e4', 30))
      expect(a.p.zustand()!.analyse).toBeNull()
    })
  })

  it('rechnet nach dem eigenen Zug nur so viel, wie das Urteil über die Antwort braucht', async () => {
    a = aufbau(['e7e5'], { mitUhr: true })
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.antworte([], 30, 'e2e4')
    await ruhe()
    a.p.ziehe('e2', 'e4')
    expect(a.suchen.at(-1)).toMatchObject({ zuege: ['e2e4'], varianten: 3, tiefe: 15, ms: 900 })
  })

  it('fragt Stockfish in eigener Suche, was der Gegner vorhat, und merkt es sich', async () => {
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    // Dieselbe Stellung, aber Schwarz am Zug.
    expect(a.drohsuchen[0].fen).toMatch(/ b KQkq /)
    a.drohsuchen[0].fertig({ bestzug: 'd7d5', tiefe: 14, varianten: [{ tiefe: 14, cp: 40, pv: ['d7d5'] }] })
    a.antworte([], 30, 'e2e4')
    await ruhe()
    expect(a.p.zustand()?.drohung?.pv).toEqual(['d7d5'])
    a.p.ziehe('e2', 'e4')
    expect(a.p.zustand()?.drohung).toBeNull()
    await ruhe()
    const vorher = a.drohsuchen.length
    a.p.zurueck()
    expect(a.p.zustand()?.drohung?.pv).toEqual(['d7d5'])
    expect(a.drohsuchen).toHaveLength(vorher)
    expect(a.p.drohungNach(0)?.pv).toEqual(['d7d5'])
  })

  it('verwirft die Suche nach der Absicht des Gegners, sobald man zieht', async () => {
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.p.ziehe('e2', 'e4')
    expect(a.drohsuchen[0].verworfen).toBe(true)
    await ruhe()
    expect(a.p.drohungNach(0)).toBeNull()
    expect(a.p.zustand()?.stoerung).toBe(false)
  })

  it('beurteilt den Gegnerzug, sobald die laufende Suche tief genug ist', async () => {
    a = aufbau(['e2e4'])
    a.p.neu({ farbe: 'b', stufe: 3, lernmodus: false })
    a.antworte([], 30, 'e2e4')
    await ruhe()
    const melde = a.suchen.at(-1)!.stand!
    melde({ bestzug: 'e7e5', tiefe: 16, varianten: [{ tiefe: 16, cp: -30, pv: ['e7e5'] }] })
    expect(a.p.zustand()?.urteile[0]?.bewertung).toBe('bester')
    expect(a.p.zustand()?.rechnet).toBe(true)
  })

  describe('zeigt jedes Urteil bei seinem Zug', () => {
    const stand = (tiefe: number, cp: number, zug = 'e7e5'): Ergebnis => ({ bestzug: zug, tiefe, varianten: [{ tiefe, cp, pv: [zug] }] })
    const zuege = () => a.p.zustand()!.zuege.map((z) => z.san)
    const urteile = () => a.p.zustand()!.urteile.map((u) => u?.bewertung ?? null)
    beforeEach(() => {
      a = aufbau(['e7e5', 'b8c6'], { mitUhr: true })
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    })

    it('sofort, wenn er zu den berechneten Varianten gehört, auch aus einer Suche, die noch läuft', () => {
      a.suchen[0].stand!(stand(13, 30, 'e2e4'))
      a.p.ziehe('e2', 'e4')
      expect(urteile()).toEqual(['bester'])
      expect(a.urteilssuche('e2e4')).toBeUndefined()
    })

    it('nicht aus einer Suche, die noch zu flach ist', async () => {
      a.suchen[0].stand!(stand(8, 30, 'e2e4'))
      a.p.ziehe('e2', 'e4')
      expect(urteile()).toEqual([null])
      a.antworte([], 30, 'e2e4')
      await ruhe()
      expect(urteile()).toEqual(['bester'])
      // Damit ist die kurze Suche überflüssig und hält den Gegner nicht mehr auf.
      expect(a.urteilssuche('e2e4')?.verworfen).toBe(true)
    })

    it('bevor der Gegner antwortet, auch wenn dafür noch gerechnet werden muss', async () => {
      a.antworte([], 30, 'e2e4')
      await ruhe()
      a.p.ziehe('a2', 'a3')
      await a.vergehe(1500)
      expect(zuege()).toEqual(['a3'])
      a.urteilssuche('a2a3')!.fertig(stand(15, 0))
      await a.vergehe(500)
      // Das Zeichen steht und ist eine Weile zu sehen. Erst danach zieht der Gegner.
      expect(zuege()).toEqual(['a3'])
      expect(urteile()).toEqual(['gut'])
      await a.vergehe(150)
      expect(zuege()).toEqual(['a3', 'e5'])
    })

    it('und lässt den Gegner nicht endlos warten, wenn keines kommt', async () => {
      a.antworte([], 30, 'e2e4')
      await ruhe()
      a.p.ziehe('a2', 'a3')
      await a.vergehe(2900)
      expect(zuege()).toEqual(['a3'])
      await a.vergehe(200)
      expect(zuege()).toEqual(['a3', 'e5'])
      // Die kurze Suche ist damit überholt. Ihr Urteil liefert die Suche der Stellung nach dem Zug, und es gehört weiter zu ihm.
      expect(a.urteilssuche('a2a3')!.verworfen).toBe(true)
      a.antworte(['a2a3'], 0, 'g8f6')
      await ruhe()
      expect(urteile()).toEqual(['gut', null])
    })

    it('ohne Wartezeit nach einer Eröffnung, deren Züge kein Urteil bekommen', async () => {
      a = aufbau(['e7e5'], { mitUhr: true })
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false, uci: ['e2e4'] })
      expect(a.urteilssuche('e2e4')).toBeUndefined()
      await a.vergehe(560)
      expect(zuege()).toEqual(['e4', 'e5'])
    })

    it('sobald es sich über drei Tiefen nicht mehr ändert', async () => {
      a.antworte([], 30, 'e2e4')
      await ruhe()
      a.p.ziehe('a2', 'a3')
      const suche = a.urteilssuche('a2a3')!
      // Erst sieht der Zug nach einem Patzer aus, dann beruhigt sich die Bewertung.
      for (const [tiefe, cp] of [[11, 400], [12, 0], [13, 0]] as const) suche.stand!(stand(tiefe, cp))
      expect(urteile()).toEqual([null])
      suche.stand!(stand(14, 0))
      expect(urteile()).toEqual(['gut'])
      expect(suche.verworfen).toBe(true)
    })

    it('und nie bei einem anderen, wenn man zurücknimmt und neu zieht', async () => {
      a.antworte([], 30, 'e2e4')
      await ruhe()
      a.p.ziehe('a2', 'a3')
      const alt = a.urteilssuche('a2a3')!
      a.p.zurueck()
      a.p.ziehe('h2', 'h4')
      for (const tiefe of [11, 12, 13, 14]) alt.stand!(stand(tiefe, 0))
      await ruhe()
      expect(urteile()).toEqual([null])
    })

    it('auch wenn man weiterzieht, bevor der Zug des Gegners beurteilt ist', async () => {
      a.antworte([], 30, 'e2e4')
      await ruhe()
      a.p.ziehe('e2', 'e4')
      await ruhe()
      a.antworte(['e2e4'], -30, 'c7c5')
      await a.vergehe(700)
      expect(zuege()).toEqual(['e4', 'e5'])
      const kurz = a.urteilssuche('e2e4', 'e7e5')!
      a.p.ziehe('g1', 'f3')
      // Die Suche zur alten Stellung beurteilt jetzt beide Züge auf einmal.
      expect(kurz.verworfen).toBe(true)
      a.antworte(['e2e4', 'e7e5'], 40, 'g1f3')
      await ruhe()
      expect(urteile()).toEqual(['bester', 'ausgezeichnet', 'bester'])
    })
  })

  it('nimmt keine illegalen Züge an und nur, wenn man am Zug ist', () => {
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    expect(a.p.ziehe('e2', 'e5')).toBeNull()
    expect(a.p.ziehe('e7', 'e5')).toBeNull()
    a.p.ziehe('e2', 'e4')
    expect(a.p.ziehe('d2', 'd4')).toBeNull()
  })

  it('Zurücknehmen verwirft alte Antworten des Gegners', async () => {
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.p.ziehe('e2', 'e4')
    a.p.zurueck()
    await ruhe()
    expect(a.p.zustand()?.zuege).toHaveLength(0)
    expect(a.p.zustand()?.gegnerDenkt).toBe(false)
    expect(a.suchen.filter((s) => s.verworfen).length).toBeGreaterThan(0)
  })

  it('Zurücknehmen entfernt Zug und Antwort zusammen und nutzt die bekannte Analyse wieder', async () => {
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.antworte([], 30, 'e2e4')
    await ruhe()
    a.p.ziehe('d2', 'd4')
    await ruhe()
    expect(a.p.zustand()?.zuege).toHaveLength(2)
    const vorher = a.suchen.length
    a.p.zurueck()
    expect(a.p.zustand()?.zuege).toHaveLength(0)
    expect(a.p.zustand()?.analyse?.bestzug).toBe('e2e4')
    expect(a.suchen).toHaveLength(vorher)
  })

  it('geht zu einer früheren Stellung zurück und spielt von dort weiter', async () => {
    a = aufbau(['e7e5', 'b8c6'])
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.p.ziehe('e2', 'e4')
    await ruhe()
    a.p.ziehe('g1', 'f3')
    await ruhe()
    expect(a.p.zustand()?.zuege).toHaveLength(4)
    a.p.weiterAb(2)
    expect(a.p.zustand()?.zuege.map((z) => z.san)).toEqual(['e4', 'e5'])
    expect(a.p.spielerAmZug).toBe(true)
    expect(a.p.ziehe('f1', 'c4')?.san).toBe('Bc4')
  })

  it('lässt eine beendete Partie unverändert, wenn man danach weiterspielt', async () => {
    a = aufbau(['e7e5', 'b8c6', 'g8f6'])
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    for (const [von, nach] of [['e2', 'e4'], ['f1', 'c4'], ['d1', 'h5'], ['h5', 'f7']] as const) {
      a.p.ziehe(von, nach)
      await ruhe()
    }
    const fertig = a.p.zustand()!
    expect(fertig.ende?.ergebnis).toBe('sieg')
    a.p.weiterAb(2)
    const weiter = a.p.zustand()!
    expect(weiter.ende).toBeNull()
    expect(weiter.id).not.toBe(fertig.id)
    expect(stammVon(weiter.id)).toBe(fertig.id)
    // Während die Partie läuft, bleibt sie dieselbe.
    a.p.ziehe('g1', 'f3')
    a.p.zurueck()
    expect(a.p.zustand()?.id).toBe(weiter.id)
  })

  it('als Schwarz zieht zuerst der Gegner, und sein erster Zug bleibt stehen', async () => {
    a = aufbau(['e2e4', 'g1f3'])
    a.p.neu({ farbe: 'b', stufe: 1, lernmodus: false })
    expect(a.p.zustand()?.gegnerDenkt).toBe(true)
    await ruhe()
    expect(a.p.zustand()?.zuege.map((z) => z.san)).toEqual(['e4'])
    expect(a.p.kannZurueck).toBe(false)
    a.p.ziehe('e7', 'e5')
    await ruhe()
    a.p.zurueck()
    expect(a.p.zustand()?.zuege.map((z) => z.san)).toEqual(['e4'])
  })

  it('meldet das Ende aus Sicht des Spielers und räumt die Sicherung weg', async () => {
    a = aufbau(['e7e5', 'd8h4'])
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.p.ziehe('f2', 'f3')
    await ruhe()
    a.p.ziehe('g2', 'g4')
    await ruhe()
    expect(a.p.zustand()?.ende).toEqual({ ergebnis: 'niederlage', text: 'Schachmatt, Schwarz gewinnt.' })
    expect(a.beendet).toHaveLength(1)
    expect(a.gesichert.at(-1)).toBeNull()
    expect(a.p.zustand()?.gegnerDenkt).toBe(false)
  })

  it('meldet das Ende noch einmal, wenn das Urteil über den letzten Zug nachkommt', async () => {
    a = aufbau(['f7f6', 'g7g5'])
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.antworte([], 30, 'e2e4')
    a.p.ziehe('e2', 'e4')
    await ruhe()
    a.p.ziehe('d2', 'd4')
    await ruhe()
    a.p.ziehe('d1', 'h5')
    expect(a.beendet.map((z) => z.urteile.at(-1))).toEqual([null])
    expect(a.p.bewertetNoch).toBe(true)
    a.suchen.findLast((s) => s.zuege.length === 4)!.fertig({ bestzug: 'd1h5', tiefe: 16, varianten: [{ tiefe: 16, matt: 1, pv: ['d1h5'] }] })
    await ruhe()
    expect(a.beendet.at(-1)?.urteile.at(-1)?.bewertung).toBe('bester')
    expect(a.beendet.at(-1)?.id).toBe(a.beendet[0].id)
    // Die beendete Partie darf dabei nicht wieder als laufende gesichert werden.
    expect(a.gesichert.at(-1)).toBeNull()
  })

  describe('merkt sich für die Elo', () => {
    /** Ein eigener Zug, die Antwort und beide Urteile. */
    async function zug(uci: string, davor: string[], antwort: string, cp: number) {
      a.antworte(davor, 30)
      await ruhe()
      a.p.ziehe(uci.slice(0, 2) as Square, uci.slice(2) as Square)
      await ruhe()
      a.antworte([...davor, uci], -cp)
      a.antworte([...davor, uci, antwort], cp)
      await ruhe()
    }
    const gezaehlt = () => eigeneWertungen(a.p.zustand()!, 0, true).length

    it('Züge, zu denen der Coach etwas gezeigt hatte, auch über das Schließen der App hinweg', async () => {
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      await zug('e2e4', [], 'e7e5', 30)
      a.p.merkeHilfe()
      // Der Tipp ist gesehen, der Zug noch nicht gespielt. So geht es nach dem nächsten Öffnen weiter.
      const b = aufbau(['b8c6'])
      b.p.lade(JSON.parse(JSON.stringify(a.gesichert.at(-1))))
      expect(b.p.zustand()?.hilfen).toEqual([2])
      await zug('g1f3', ['e2e4', 'e7e5'], 'b8c6', 30)
      expect(eigeneWertungen(a.p.zustand()!, 0, false)).toHaveLength(2)
      expect(gezaehlt()).toBe(1)
    })

    it('beim Zurücknehmen den ersten Versuch, aber nicht den zweiten', async () => {
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      await zug('g2g4', [], 'e7e5', -150)
      const erster = a.p.zustand()!.urteile[0]!
      a.p.zurueck()
      expect(a.p.zustand()?.verworfen).toEqual([{ gewinnVorher: erster.gewinnVorher, verlust: erster.verlust }])
      a.p.ziehe('e2', 'e4')
      await ruhe()
      a.antworte(['e2e4'], -30)
      await ruhe()
      expect(gezaehlt()).toBe(0)
      // Auch wer es ein drittes Mal versucht, wird nur nach dem ersten Mal beurteilt.
      a.p.zurueck()
      expect(a.p.zustand()?.verworfen).toHaveLength(1)
      const b = aufbau()
      b.p.lade(JSON.parse(JSON.stringify(a.gesichert.at(-1))))
      b.p.ziehe('d2', 'd4')
      expect(b.p.zustand()?.hilfen).toEqual([0])
    })

    it('jede Stellung nur einmal, wenn man weit zurückgeht und dasselbe noch einmal spielt', async () => {
      a = aufbau(['e7e5', 'b8c6', 'e7e5', 'g8f6'])
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      await zug('e2e4', [], 'e7e5', 30)
      await zug('g1f3', ['e2e4', 'e7e5'], 'b8c6', 30)
      a.p.weiterAb(0)
      expect(a.p.zustand()?.verworfen).toHaveLength(2)
      a.p.ziehe('e2', 'e4')
      await ruhe()
      a.p.ziehe('g1', 'f3')
      await ruhe()
      // Beide Züge sind Wiederholungen und stehen schon bei den zurückgenommenen.
      expect(a.p.zustand()?.hilfen).toEqual([0, 2])
      // Stockfish hat diesmal anders geantwortet. Ab hier ist alles neu.
      a.p.ziehe('f1', 'c4')
      expect(a.p.zustand()?.hilfen).toEqual([0, 2])
    })

    it('nach einem Vertipper, den man sofort zurücknimmt, den nächsten Zug', async () => {
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      a.antworte([], 30)
      await ruhe()
      a.p.ziehe('g2', 'g4')
      a.p.zurueck()
      a.p.ziehe('e2', 'e4')
      expect(a.p.zustand()).toMatchObject({ hilfen: [], verworfen: [] })
    })

    it('den zweiten Versuch, wenn der erste noch kein Urteil hatte, als Stockfish schon geantwortet hat', async () => {
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      a.antworte([], 30)
      await ruhe()
      a.p.ziehe('g2', 'g4')
      await ruhe()
      expect(a.p.zustand()).toMatchObject({ zuege: [{ san: 'g4' }, { san: 'e5' }], urteile: [null, null] })
      a.p.zurueck()
      a.p.ziehe('e2', 'e4')
      expect(a.p.zustand()).toMatchObject({ hilfen: [], verworfen: [] })
    })

    it('einen gesehenen Tipp auch dann, wenn man den Zug danach sofort zurücknimmt', async () => {
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      a.antworte([], 30)
      await ruhe()
      a.p.merkeHilfe()
      a.p.ziehe('g2', 'g4')
      a.p.zurueck()
      expect(a.p.zustand()?.hilfen).toEqual([0])
      a.p.ziehe('e2', 'e4')
      expect(a.p.zustand()?.hilfen).toEqual([0])
    })

    it('einen gesehenen Tipp auch dann, wenn man weiter zurückgeht und dieselben Züge wiederholt', async () => {
      a = aufbau(['e7e5', 'e7e5'])
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      await zug('e2e4', [], 'e7e5', 30)
      a.p.merkeHilfe()
      a.p.zurueck()
      a.p.ziehe('e2', 'e4')
      await ruhe()
      a.p.ziehe('g1', 'f3')
      expect(a.p.zustand()?.hilfen).toEqual([0, 2])
    })

    it('keinen Zug, den die Eröffnung schon gezeigt hat, auch wenn man bis dorthin zurückgeht', () => {
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false, uci: ['e2e4', 'e7e5'] })
      a.p.zurueck()
      a.p.ziehe('d2', 'd4')
      expect(a.p.zustand()?.hilfen).toEqual([0])
    })

    it('nichts aus der alten Partie, wenn man nach dem Ende weiterspielt', async () => {
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      await zug('g2g4', [], 'e7e5', -150)
      a.p.aufgeben()
      a.p.weiterAb(0)
      expect(a.p.zustand()).toMatchObject({ verworfen: [], verbraucht: [] })
    })

    it('auch den letzten Zug vor dem Aufgeben, selbst wenn man die Seite gleich verlässt', async () => {
      a = aufbau([])
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
      a.antworte([], 30, 'e2e4')
      await ruhe()
      a.p.ziehe('g2', 'g4')
      a.p.aufgeben()
      a.p.pausiere()
      expect(a.beendet.map((z) => z.urteile[0])).toEqual([null])
      await ruhe()
      a.antworte(['g2g4'], 150)
      await ruhe()
      expect(a.beendet).toHaveLength(2)
      expect(a.beendet[1].urteile[0]).not.toBeNull()
      expect(a.beendet[1].id).toBe(a.beendet[0].id)
    })
  })

  it('fällt die Engine zweimal aus, gibt es eine Störung und einen neuen Versuch', async () => {
    a = aufbau([])
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.p.ziehe('e2', 'e4')
    await ruhe()
    expect(a.aufrufe()).toBe(2)
    expect(a.p.zustand()).toMatchObject({ stoerung: true, gegnerDenkt: false })
    a.p.erneut()
    expect(a.p.zustand()).toMatchObject({ stoerung: false, gegnerDenkt: true })
  })

  it('pausiert, wenn man die Seite verlässt, und rechnet danach weiter', async () => {
    a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false })
    a.p.ziehe('e2', 'e4')
    a.p.pausiere()
    await ruhe()
    expect(a.p.zustand()?.zuege).toHaveLength(1)
    expect(a.suchen.every((s) => s.verworfen)).toBe(true)
    a.p.setzeFort()
    await ruhe()
    // Die erste Antwort (e5) gehörte zum angehaltenen Lauf und zählt nicht mehr.
    expect(a.p.zustand()?.zuege).toHaveLength(2)
  })

  it('setzt eine gesicherte Partie mit allen Urteilen fort', async () => {
    a.p.neu({ farbe: 'w', stufe: 5, lernmodus: true })
    a.antworte([], 30, 'e2e4')
    await ruhe()
    a.p.ziehe('e2', 'e4')
    await ruhe()
    a.antworte(['e2e4'], -30, 'e7e5')
    a.antworte(['e2e4', 'e7e5'], 30, 'g1f3')
    await ruhe()
    const stand = a.gesichert.at(-1)!
    const b = aufbau()
    b.p.lade(JSON.parse(JSON.stringify(stand)))
    expect(b.p.zustand()).toMatchObject({ stufe: 5, lernmodus: true, farbe: 'w' })
    expect(b.p.zustand()?.zuege.map((z) => z.san)).toEqual(['e4', 'e5'])
    expect(b.p.zustand()?.urteile[0]?.bewertung).toBe('bester')
  })

  describe('nach einer Eröffnung', () => {
    const SIZILIANISCH = ['e2e4', 'c7c5']

    it('beginnt mit der Stellung der Eröffnung und merkt sich deren Züge nicht als eigene Fehler', async () => {
      a = aufbau(['d7d6'])
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false, uci: SIZILIANISCH })
      expect(a.p.zustand()).toMatchObject({ vorgabe: 2, gegnerDenkt: false })
      expect(a.p.spielerAmZug).toBe(true)
      a.antworte(SIZILIANISCH, 30, 'g1f3')
      await ruhe()
      a.p.ziehe('g1', 'f3')
      await ruhe()
      expect(a.p.zustand()?.zuege.map((z) => z.san)).toEqual(['e4', 'c5', 'Nf3', 'd6'])
      a.antworte([...SIZILIANISCH, 'g1f3'], -30, 'd7d6')
      await ruhe()
      // Nur der selbst gewählte Zug zählt. e4 stand schon fest.
      expect(a.beurteilt).toEqual(['Nf3'])
    })

    it('lässt Stockfish anfangen, wenn es nach der Eröffnung am Zug ist', async () => {
      a = aufbau(['g1f3'])
      a.p.neu({ farbe: 'b', stufe: 3, lernmodus: false, uci: SIZILIANISCH })
      expect(a.p.zustand()?.gegnerDenkt).toBe(true)
      await ruhe()
      expect(a.p.zustand()?.zuege.map((z) => z.san)).toEqual(['e4', 'c5', 'Nf3'])
    })

    it('kommt beim Neustart wieder dorthin zurück, auch nach dem Fortsetzen', async () => {
      a = aufbau(['d7d6'])
      a.p.neu({ farbe: 'w', stufe: 3, lernmodus: false, uci: SIZILIANISCH })
      a.p.ziehe('g1', 'f3')
      await ruhe()
      const b = aufbau()
      b.p.lade(JSON.parse(JSON.stringify(a.gesichert.at(-1)!)))
      expect(b.p.zustand()?.zuege).toHaveLength(4)
      b.p.neustart()
      expect(b.p.zustand()).toMatchObject({ vorgabe: 2 })
      expect(b.p.zustand()?.zuege.map((z) => z.san)).toEqual(['e4', 'c5'])
    })

    it('zählt nach dem Zurücknehmen eines Eröffnungszugs alles Neue als eigene Züge und kehrt beim Neustart trotzdem zur ganzen Eröffnung zurück', async () => {
      const SPANISCH = ['e2e4', 'e7e5', 'g1f3', 'b8c6']
      a = aufbau(['f1c4', 'f1b5'])
      a.p.neu({ farbe: 'b', stufe: 3, lernmodus: false, uci: SPANISCH })
      await ruhe()
      a.p.zurueck()
      expect(a.p.zustand()).toMatchObject({ vorgabe: 3 })
      expect(a.p.zustand()?.zuege.map((z) => z.san)).toEqual(['e4', 'e5', 'Nf3'])
      a.antworte(SPANISCH.slice(0, 3), 30, 'b8c6')
      await ruhe()
      a.p.ziehe('d7', 'd6')
      a.antworte([...SPANISCH.slice(0, 3), 'd7d6'], 60, 'd2d4')
      await ruhe()
      expect(a.beurteilt).toEqual(['d6'])
      a.p.neustart()
      expect(a.p.zustand()).toMatchObject({ vorgabe: 4 })
      expect(a.p.zustand()?.zuege.map((z) => z.san).slice(0, 4)).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    })
  })
})
