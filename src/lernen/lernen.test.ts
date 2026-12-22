import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { aussenposten, laeuferUrteile, offeneDiagonalen, schwacheFelder, zentrumsKontrolle } from './felder'
import { erzeugeLernfrage } from './frage'

describe('Felder-Ansicht', () => {
  it('erkennt in der Startstellung keine Außenposten und keine schwachen Felder', () => {
    const spiel = new Chess()
    expect(aussenposten(spiel)).toEqual([])
    expect(schwacheFelder(spiel, 'b', true)).toEqual([])
  })

  it('erkennt einen Springer auf e5, den d4 stützt und kein schwarzer Bauer angreift', () => {
    const spiel = new Chess('4k3/8/8/4N3/3P4/8/PPP2PPP/4K3 w - - 0 1')
    expect(aussenposten(spiel)).toEqual([{ feld: 'e5', farbe: 'w' }])
  })

  it('findet offene Diagonalen eines Läufers', () => {
    const spiel = new Chess('4k3/8/8/8/8/8/8/2B1K3 w - - 0 1')
    const felder = offeneDiagonalen(spiel)
    expect(felder).toContain('d2')
    expect(felder).toContain('h6')
  })

  it('schreibt Läufern ein Urteil mit Begründung zu', () => {
    const spiel = new Chess('4k3/8/8/8/8/8/PPPPPPPP/2B1K3 w - - 0 1')
    const urteil = laeuferUrteile(spiel)
    expect(urteil[0].feld).toBe('c1')
    expect(urteil[0].text).toContain('c1')
  })

  it('zählt die Zentrumskontrolle beider Seiten', () => {
    const spiel = new Chess('4k3/8/8/8/8/8/8/4K2R w - - 0 1')
    const e5 = zentrumsKontrolle(spiel).find((z) => z.feld === 'e5')
    expect(e5?.weiss).toBe(0)
  })
})

describe('Lernfrage', () => {
  it('liefert eine Frage mit drei Antworten und einer richtigen Position', () => {
    const frage = erzeugeLernfrage(new Chess())
    expect(frage).not.toBeNull()
    expect(frage?.optionen).toHaveLength(3)
    expect(frage?.richtig).toBeGreaterThanOrEqual(0)
    expect(frage?.richtig).toBeLessThan(3)
    expect(frage?.tipps).toHaveLength(3)
  })

  it('findet eine ungedeckte Figur und nennt sie korrekt', () => {
    // Schwarzer Turm auf e8 greift den weißen Turm auf e1 an, e1 ist nicht gedeckt
    const spiel = new Chess('4r2k/8/8/8/8/8/8/4R2K w - - 0 1')
    const frage = erzeugeLernfrage(spiel)
    expect(frage?.art).toBe('ungedeckt')
    expect(frage?.optionen[frage.richtig]).toBe('e1')
    expect(frage?.erklaerung).toContain('e1')
  })

  it('kennt die richtige Antwort bei der Zentrumsfrage', () => {
    const spiel = new Chess('4k3/8/8/8/8/8/8/4K2R w - - 0 1')
    const frage = erzeugeLernfrage(spiel)
    expect(frage).not.toBeNull()
    expect(frage?.optionen[frage.richtig]).toBeTruthy()
  })
})
