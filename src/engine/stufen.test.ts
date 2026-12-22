import { describe, expect, it } from 'vitest'
import { STUFEN, stufeZu } from './stufen'

describe('Spielstärken', () => {
  it('hat acht aufsteigende Stufen', () => {
    expect(STUFEN).toHaveLength(8)
    for (let i = 1; i < STUFEN.length; i++) {
      expect(STUFEN[i].skill).toBeGreaterThan(STUFEN[i - 1].skill)
      expect(STUFEN[i].bedenkzeitMs).toBeGreaterThanOrEqual(STUFEN[i - 1].bedenkzeitMs)
    }
  })

  it('liegt im gültigen Bereich der Engine', () => {
    for (const s of STUFEN) {
      expect(s.skill).toBeGreaterThanOrEqual(0)
      expect(s.skill).toBeLessThanOrEqual(20)
    }
  })

  it('findet eine Stufe per Nummer', () => {
    expect(stufeZu(8).name).toBe('Stark')
    expect(stufeZu(99).nummer).toBe(3)
  })
})
