import { describe, expect, it } from 'vitest'
import { ortZu } from './schweif'

describe('Weg einer gezogenen Figur', () => {
  const spur = [{ t: 100, x: 0, y: 0 }, { t: 110, x: 20, y: 0 }, { t: 130, x: 20, y: 40 }]
  it('liegt zwischen zwei gemessenen Punkten', () => {
    expect(ortZu(spur, 105)).toEqual({ x: 10, y: 0 })
    expect(ortZu(spur, 120)).toEqual({ x: 20, y: 20 })
  })
  it('bleibt vor dem ersten und nach dem letzten Punkt stehen', () => {
    expect(ortZu(spur, 50)).toEqual({ x: 0, y: 0 })
    expect(ortZu(spur, 500)).toEqual({ x: 20, y: 40 })
  })
})
