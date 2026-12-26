import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { spieleUci } from '../game/notation'
import { aufgabeDesTages, aufgabenStellung, imFach, jeEroeffnung, ladeAufgaben, lichessAdresse, loeserFarbe, naechsteAufgabe, neueWertung, pruefeZug, tagesZahl, type Raetsel } from './aufgaben'
import { baueVerzeichnis } from '../eroeffnung/verzeichnis'
import verzeichnis from '../eroeffnung/verzeichnis.json'
import { bonusSekunden, bonusZiel, sturmFolge } from './sturm'
import { LERNFOLGE, THEMEN, THEMEN_GRUPPEN, motive, type Thema } from './themen'

const alle = await ladeAufgaben()

describe('Aufgabendaten (Lichess, CC0)', () => {
  it('jede Lösung ist Zug für Zug legal, und Matt-Aufgaben enden mit Matt', () => {
    expect(alle.length).toBeGreaterThan(20_000)
    for (const r of alle) {
      const spiel = new Chess(r.fen)
      for (const uci of r.zuege) expect(spieleUci(spiel, uci), `${r.id}: ${uci}`).not.toBeNull()
      expect(r.zuege.length % 2, r.id).toBe(0)
      const matt = r.themen.find((t) => /^mateIn/.test(t))
      if (matt) {
        expect(spiel.isCheckmate(), r.id).toBe(true)
        // „Matt in 5“ steht in der Datenbank auch bei noch längeren.
        if (matt === 'mateIn5') expect(r.zuege.length, r.id).toBeGreaterThanOrEqual(10)
        else expect(r.zuege.length, r.id).toBe(Number(matt.slice(6)) * 2)
      }
    }
  }, 120_000)

  it('jede Aufgabe kommt nur einmal vor und hat nur bekannte Themen', () => {
    expect(new Set(alle.map((r) => r.id)).size).toBe(alle.length)
    for (const r of alle) for (const t of r.themen) expect(THEMEN[t], `${r.id}: ${t}`).toBeDefined()
  })

  it('jedes Thema der Liste hat genug Aufgaben, auch für Anfänger', () => {
    for (const t of THEMEN_GRUPPEN.flatMap((g) => g.themen)) {
      const passend = alle.filter((r) => r.themen.includes(t))
      expect(passend.length, t).toBeGreaterThanOrEqual(60)
    }
  })

  it('zu jeder Eröffnung im Verzeichnis gibt es Aufgaben', () => {
    const { familien } = baueVerzeichnis(verzeichnis as unknown as Parameters<typeof baueVerzeichnis>[0])
    const je = jeEroeffnung(alle)
    for (const f of familien) expect(je.get(f.name)?.length ?? 0, f.name).toBeGreaterThanOrEqual(5)
    expect([...je.keys()].filter((name) => !familien.some((f) => f.name === name))).toEqual([])
  })

  it('Weiß und Schwarz kommen beide häufig dran', () => {
    const schwarz = alle.filter((r) => loeserFarbe(r) === 'b').length / alle.length
    expect(schwarz).toBeGreaterThan(0.35)
    expect(schwarz).toBeLessThan(0.65)
  })
})

describe('Eigene Aufgaben (scripts/eigene_aufgaben.mjs)', () => {
  const eigene = alle.filter((r) => r.eigen)

  it('stehen in ihrer Rubrik und bei ihrer Eröffnung, aber nie im Mix, bei einem Thema, im Sturm oder als Aufgabe des Tages', () => {
    expect(eigene.length).toBeGreaterThan(1000)
    for (const r of eigene) {
      expect(imFach(r, 'eigen')).toBe(true)
      expect(imFach(r, 'mix')).toBe(false)
      expect(r.themen.some((t) => imFach(r, t))).toBe(false)
      expect(r.tag).toBe(false)
    }
    const eine = eigene.find((r) => r.eroeffnung)!
    expect(imFach(eine, { eroeffnung: eine.eroeffnung! })).toBe(true)
    expect(naechsteAufgabe(alle, 'eigen', 1000, new Set())?.eigen).toBe(true)
  })

  it('wiederholen keine Stellung, auch keine von Lichess', () => {
    const stellung = (r: Raetsel) => r.fen.split(' ').slice(0, 4).join(' ')
    const vonLichess = new Set(alle.filter((r) => !r.eigen).map(stellung))
    expect(eigene.filter((r) => vonLichess.has(stellung(r))).map((r) => r.id)).toEqual([])
    expect(new Set(eigene.map(stellung)).size).toBe(eigene.length)
  })

  it('lohnen sich: Wer mit einem Zug fertig ist, setzt matt oder gewinnt eine Figur', () => {
    const einzueger = eigene.filter((r) => r.zuege.length === 2)
    expect(einzueger.length / eigene.length).toBeLessThan(0.45)
    for (const r of einzueger) {
      const spiel = new Chess(r.fen)
      const [davor, loesung] = r.zuege.map((u) => spieleUci(spiel, u)!)
      expect(spiel.isCheckmate() || (loesung.captured && loesung.captured !== 'p' && loesung.to !== (davor.captured && davor.to)), r.id).toBeTruthy()
    }
  })

  it('führen auf Lichess zu dem Zug, mit dem sie beginnen', () => {
    const r = eigene[0]
    const halbzug = (Number(r.fen.split(' ')[5]) - 1) * 2 + (r.fen.split(' ')[1] === 'w' ? 0 : 1)
    expect(lichessAdresse(r)).toBe(`https://lichess.org/${r.id.slice(1, 9)}#${halbzug + 1}`)
  })
})

describe('Lösen', () => {
  it('die Aufgabe beginnt nach dem Zug des Gegners', () => {
    const r = alle.find((x) => x.id === 'q3oXU')!
    const s = aufgabenStellung(r)
    expect(s.letzter).toEqual({ from: 'b3', to: 'd5' })
    expect(s.fen.split(' ')[1]).toBe(loeserFarbe(r))
    expect(pruefeZug(r, s.fen, 1, 'f6f2')).toBe('matt')
    expect(pruefeZug(r, s.fen, 1, 'f6f3')).toBe('falsch')
    expect(pruefeZug(r, s.fen, 1, 'a1a8')).toBe('falsch')
  })

  it('jedes andere Matt zählt auch', () => {
    // Zwei Türme: Matt geht auf a8 und auf b8, in der Lösung steht nur eines davon.
    const r = { id: 'test', fen: '7k/6pp/8/8/8/8/8/RR4K1 b - - 0 1', zuege: ['h7h6', 'a1a8'], wertung: 600, gespielt: 1, themen: ['mateIn1' as Thema], tag: false }
    const fen = '6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1'
    expect(pruefeZug(r, fen, 1, 'b1b8')).toBe('matt')
  })
})

describe('Auswahl', () => {
  it('liefert je Thema eine andere Aufgabe und bleibt stabil, bis sie gesehen wurde', () => {
    const gabel = naechsteAufgabe(alle, 'fork', 1000, new Set())!
    const fessel = naechsteAufgabe(alle, 'pin', 1000, new Set())!
    expect(gabel.themen).toContain('fork')
    expect(fessel.themen).toContain('pin')
    expect(gabel.id).not.toBe(fessel.id)
    expect(naechsteAufgabe(alle, 'fork', 1000, new Set())!.id).toBe(gabel.id)
    expect(naechsteAufgabe(alle, 'fork', 1000, new Set([gabel.id]))!.id).not.toBe(gabel.id)
  })
  it('passt sich der Wertung an', () => {
    const leicht = naechsteAufgabe(alle, 'mix', 700, new Set())!
    const schwer = naechsteAufgabe(alle, 'mix', 2000, new Set())!
    expect(Math.abs(leicht.wertung - 700)).toBeLessThan(200)
    expect(Math.abs(schwer.wertung - 2000)).toBeLessThan(200)
  })
  it('sind alle gesehen, geht es von vorn los', () => {
    const alleIds = new Set(alle.map((r) => r.id))
    expect(naechsteAufgabe(alle, 'pin', 1000, alleIds)).not.toBeNull()
  })
  it('die Aufgabe des Tages wechselt täglich und ist für alle Uhrzeiten gleich', () => {
    const morgens = aufgabeDesTages(alle, new Date(2026, 11, 22, 0, 5))
    const abends = aufgabeDesTages(alle, new Date(2026, 11, 22, 23, 55))
    const morgen = aufgabeDesTages(alle, new Date(2026, 11, 23, 0, 5))
    expect(morgens?.id).toBe(abends?.id)
    expect(morgen?.id).not.toBe(morgens?.id)
    expect(tagesZahl(new Date(2026, 0, 2)) - tagesZahl(new Date(2026, 0, 1))).toBe(1)
  })
  it('das Motiv steht vor der Spielphase', () => {
    expect(motive(['endgame', 'fork'])).toEqual(['fork'])
    expect(motive(['endgame'])).toEqual(['endgame'])
  })
})

describe('Wertung', () => {
  it('steigt bei schweren Aufgaben stärker und sinkt bei leichten stärker', () => {
    const alt = { wertung: 1200, anzahl: 40 }
    const schwer = neueWertung(alt, 1500, true).wertung - 1200
    const leicht = neueWertung(alt, 900, true).wertung - 1200
    expect(schwer).toBeGreaterThan(leicht)
    expect(leicht).toBeGreaterThan(0)
    expect(neueWertung(alt, 900, false).wertung).toBeLessThan(neueWertung(alt, 1500, false).wertung)
    expect(neueWertung({ wertung: 1200, anzahl: 0 }, 1200, true).wertung).toBe(1230)
  })
})

describe('Sturm', () => {
  it('wird stetig schwerer und wiederholt keine Aufgabe', () => {
    let s = 1
    const folge = sturmFolge(alle, () => (s = (s * 16807) % 2147483647) / 2147483647)
    expect(folge).toHaveLength(60)
    expect(new Set(folge.map((r) => r.id)).size).toBe(60)
    const mittel = (a: typeof folge) => a.reduce((x, r) => x + r.wertung, 0) / a.length
    expect(mittel(folge.slice(0, 10))).toBeLessThan(900)
    expect(mittel(folge.slice(40, 50))).toBeGreaterThan(1700)
  })
  it('vergibt den Bonus an den richtigen Stellen', () => {
    expect([4, 5, 12, 20, 30, 35, 40, 50].map(bonusSekunden)).toEqual([0, 3, 5, 7, 10, 0, 10, 10])
    expect(bonusZiel(0)).toEqual({ von: 0, bis: 5, sekunden: 3 })
    expect(bonusZiel(13)).toEqual({ von: 12, bis: 20, sekunden: 7 })
    expect(bonusZiel(34)).toEqual({ von: 30, bis: 40, sekunden: 10 })
  })
})

it('die Lernfolge enthält jedes Thema genau einmal und beginnt leicht', () => {
  expect([...LERNFOLGE].sort()).toEqual(THEMEN_GRUPPEN.flatMap((g) => g.themen).sort())
  expect(LERNFOLGE[0]).toBe('mateIn1')
})
