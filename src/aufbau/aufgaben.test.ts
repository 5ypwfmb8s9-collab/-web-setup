import { describe, expect, it } from 'vitest'
import { ladeAufbauten, type Aufbauaufgabe } from './aufgabe'
import { kurz } from './aufgaben.pruefen'
import { fenVon } from './auswahl'
import { PAARE } from './bild'
import { AUFBAUTEN, LERNZIEL, MERKSAETZE, UEBUNGEN, VORHABEN, passt } from './uebung'

const alle = await ladeAufbauten()
const anzahl = (f: (a: Aufbauaufgabe) => boolean) => alle.filter(f).length

// Jede einzelne Stellung prüfen die Dateien aufgaben.teil1 bis teil4.
describe('Der Bestand von „Matt aufbauen“ (scripts/aufbau.mjs)', () => {
  it('enthält jede Stellung nur einmal, nach Schwierigkeit geordnet', () => {
    expect(new Set(alle.map((a) => a.id)).size).toBe(alle.length)
    expect(new Set(alle.map((a) => fenVon(a).split(' ').slice(0, 4).join(' '))).size).toBe(alle.length)
    expect(alle.map((a) => a.schwere)).toEqual([...alle.map((a) => a.schwere)].sort((x, y) => x - y))
  })

  it('reicht für jeden der sechs Aufbauten', () => {
    for (const paar of PAARE) {
      expect(anzahl((a) => a.paar === paar && a.art === 'zug'), `${paar}: ein Zug`).toBeGreaterThanOrEqual(60)
      // Turm und Springer über zwei Züge ist auch in echten Partien selten (siehe README).
      expect(anzahl((a) => a.paar === paar && a.art === 'reihe'), `${paar}: mehrere Züge`).toBeGreaterThanOrEqual(paar === 'ts' ? 5 : 14)
    }
    expect(anzahl((a) => a.art === 'anders')).toBeGreaterThanOrEqual(35)
    expect(anzahl((a) => a.art === 'sofort')).toBeGreaterThanOrEqual(45)
  })

  it('hat für jede Übungsart viele passende Stellungen', () => {
    for (const art of UEBUNGEN) expect(anzahl((a) => passt(a, art, fenVon(a))), art).toBeGreaterThanOrEqual(100)
  }, 60_000)

  it('kommt mit kurzen festen Sätzen aus', () => {
    for (const satz of [...MERKSAETZE, ...Object.values(LERNZIEL), ...Object.values(AUFBAUTEN).flatMap((x) => [x.idee, x.merke])]) kurz(satz, 'fest')
    for (const v of Object.values(VORHABEN)) expect(v.split(' ').length).toBeLessThanOrEqual(4)
  })
})
