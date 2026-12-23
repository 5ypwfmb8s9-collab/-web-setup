import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { besterZug, stellungFuerDrohung } from '../coach/bester'
import { ziele } from '../coach/strategie'
import { gewinnVon } from '../engine/gewinn'
import type { Aktivitaet } from '../fortschritt/statistik'
import { spieleUci } from '../game/notation'
import { LEKTIONEN } from '../lektionen/daten'
import { PLAENE, PLAN_ARTEN } from './plaene'
import { SPIELRAUM, bekannterZug, dientZiel, ladePlanaufgaben, naechstePlanaufgabe, naechsterPlan, planStand, planfrageZu, vorzugVon, zugtipps } from './training'

const alle = await ladePlanaufgaben()

describe('Stellungen des Strategie-Trainings', () => {
  it('gibt zu jedem Plan genug Stellungen', () => {
    expect(new Set(alle.map((a) => a.id)).size).toBe(alle.length)
    for (const art of PLAN_ARTEN) expect(alle.filter((a) => a.art === art).length, art).toBeGreaterThanOrEqual(5)
    for (const a of alle) expect(PLAN_ARTEN, a.id).toContain(a.art)
  })

  it('hat nur legale Züge und eine Bewertung zu jeder Variante', () => {
    for (const a of alle) {
      const fen = vorzugVon(a).after
      expect(a.varianten.length, a.id).toBeGreaterThanOrEqual(3)
      expect(new Set(a.varianten.map((v) => v.pv[0])).size, `${a.id}: jeder Zug nur einmal`).toBe(a.varianten.length)
      expect(gewinnVon(a.varianten[0]), `${a.id}: lohnt sich`).toBeGreaterThanOrEqual(a.art === 'stoppen' ? 25 : 38)
      for (const v of a.varianten) {
        const spiel = new Chess(fen)
        for (const zug of v.pv) expect(spieleUci(spiel, zug), `${a.id} ${zug}`).not.toBeNull()
        expect(v.cp, a.id).toBeTypeOf('number')
      }
      if (!a.drohung) continue
      const gegner = stellungFuerDrohung(new Chess(fen))
      expect(gegner && spieleUci(new Chess(gegner), a.drohung.pv[0]), `${a.id} Drohung`).not.toBeNull()
    }
  })

  // Je Plan ein eigener Test: Alle Stellungen zusammen dauern auf langsamen Rechnern zu lange.
  it.each(PLAN_ARTEN)('fragt genau nach dem Plan, den der Coach aus den Varianten berechnet: %s', (art) => {
    for (const a of alle.filter((x) => x.art === art)) {
      const f = planfrageZu(a)
      expect(f, a.id).not.toBeNull()
      expect(f!.kurs.ziel!.art, a.id).toBe(a.art)
      expect(f!.kurs.zuerst, a.id).toBeNull()
      expect(new Set(f!.optionen).size, a.id).toBe(3)
      expect(f!.optionen[f!.richtig], a.id).toBe(f!.kurs.ziel!.titel)
      expect(f!.irrtum!.filter(Boolean), a.id).toHaveLength(2)
    }
  })

  it.each(PLAN_ARTEN)('bietet als falsche Antwort nie einen Plan an, den die beste Variante verfolgt: %s', (art) => {
    for (const a of alle.filter((x) => x.art === art)) {
      const fen = vorzugVon(a).after
      const f = planfrageZu(a)!
      for (const z of ziele(fen, a.varianten)) {
        const i = f.optionen.indexOf(z.ziel.titel)
        if (i >= 0 && i !== f.richtig) expect(z.stuetze, `${a.id} ${z.ziel.titel}`).toBeLessThanOrEqual(0.1)
      }
    }
  })

  it.each(PLAN_ARTEN)('kennt den besten Zug als Lösung, und er dient dem Plan: %s', (art) => {
    for (const a of alle.filter((x) => x.art === art)) {
      const fen = vorzugVon(a).after
      const k = planfrageZu(a)!.kurs
      expect(bekannterZug(a, fen, k.ziel!.id, a.varianten[0].pv[0]), a.id).toEqual({ gut: true, bester: true, passt: true })
      const b = besterZug(fen, a.varianten, vorzugVon(a), k)!
      expect(b.wirkung, a.id).toMatch(/\.$/)
      expect(b.dientZiel, `${a.id}: ${b.wirkung}`).toBe(true)
      const tipps = zugtipps(a, fen, k)
      expect(tipps, a.id).toHaveLength(3)
      expect(tipps[2].pfeil!.von + tipps[2].pfeil!.nach, a.id).toBe(a.varianten[0].pv[0].slice(0, 4))
    }
  })

  it('nennt nur Lektionen, die es gibt', () => {
    for (const art of PLAN_ARTEN) if (PLAENE[art].lektion) expect(LEKTIONEN.some((l) => l.id === PLAENE[art].lektion), art).toBe(true)
  })
})

describe('Beurteilung eines Zugs', () => {
  const a = alle[0]
  const fen = vorzugVon(a).after

  it('lässt fast gleich gute Züge gelten und lehnt schwächere ab', () => {
    const probe = { ...a, varianten: [{ ...a.varianten[0], cp: 60 }, { ...a.varianten[1], cp: 45 }, { ...a.varianten[2], cp: -60 }] }
    expect(bekannterZug(probe, fen, 'x', probe.varianten[1].pv[0])).toMatchObject({ gut: true, bester: false })
    expect(bekannterZug(probe, fen, 'x', probe.varianten[2].pv[0])).toMatchObject({ gut: false, bester: false })
    expect(SPIELRAUM).toBeLessThan(5)
  })

  it('kennt nur Züge aus den Varianten', () => {
    const bekannt = new Set(a.varianten.map((v) => v.pv[0]))
    const fremd = new Chess(fen).moves({ verbose: true }).find((z) => !bekannt.has(z.lan))!
    expect(bekannterZug(a, fen, 'x', fremd.lan)).toBeNull()
  })

  it('erkennt am ersten Zug, ob er zum Plan passt', () => {
    const k = planfrageZu(a)!.kurs
    expect(dientZiel(fen, a.varianten[0], k.ziel!.id)).toBe(true)
    expect(dientZiel(fen, a.varianten[0], 'gibt-es-nicht')).toBe(false)
  })
})

describe('Auswahl und Fortschritt', () => {
  let uhr = 0
  const versuch = (id: string, richtig: boolean): Aktivitaet => ({
    typ: 'strategie', raetselId: id, thema: alle.find((a) => a.id === id)!.art, richtig, zeit: new Date(Date.UTC(2026, 11, 1) + uhr++ * 60_000).toISOString(),
  })

  it('zählt je Plan Versuche und auf Anhieb geschaffte Stellungen', () => {
    const [a, b] = alle.filter((x) => x.art === 'entwicklung')
    const s = planStand([versuch(a.id, false), versuch(a.id, true), versuch(a.id, true), versuch(b.id, false)]).get('entwicklung')!
    expect(s.versuche).toBe(4)
    expect(s.richtig).toBe(2)
    expect([...s.geschafft]).toEqual([a.id])
  })

  it('beginnt mit der Eröffnung und wechselt dann durch alle Pläne', () => {
    const verlauf: Aktivitaet[] = []
    const arten: string[] = []
    for (let i = 0; i < PLAN_ARTEN.length; i++) {
      const n = naechstePlanaufgabe(alle, 'mix', verlauf)!
      arten.push(n.art)
      verlauf.push(versuch(n.id, true))
    }
    expect(arten).toEqual(PLAN_ARTEN)
  })

  it('bringt Pläne öfter, die danebengingen', () => {
    const verlauf = PLAN_ARTEN.map((art) => versuch(alle.find((a) => a.art === art)!.id, art !== 'schwach'))
    expect(naechsterPlan(verlauf)).toBe('schwach')
  })

  it('zeigt erst alle neuen Stellungen und danach die verfehlten', () => {
    const vorrat = alle.filter((a) => a.art === 'linie')
    const verlauf: Aktivitaet[] = []
    const reihe: string[] = []
    for (let i = 0; i < vorrat.length; i++) {
      const n = naechstePlanaufgabe(alle, 'linie', verlauf, reihe.at(-1))!
      reihe.push(n.id)
      verlauf.push(versuch(n.id, i !== 1))
    }
    expect(new Set(reihe).size).toBe(vorrat.length)
    expect(naechstePlanaufgabe(alle, 'linie', verlauf, reihe.at(-1))!.id).toBe(reihe[1])
  })

  it('wiederholt nie sofort dieselbe Stellung', () => {
    const [a] = alle
    expect(naechstePlanaufgabe(alle, a.art, [], a.id)!.id).not.toBe(a.id)
  })
})
