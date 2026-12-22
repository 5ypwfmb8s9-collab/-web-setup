import { describe, expect, it } from 'vitest'
import { ZUG_SYMBOLE } from './symbole'

describe('Zugsymbole', () => {
  it('nutzt die Zeichen wie bei chess.com', () => {
    expect(ZUG_SYMBOLE.brillant.text).toBe('!!')
    expect(ZUG_SYMBOLE.stark.text).toBe('!')
    expect(ZUG_SYMBOLE.bester.text).toBe('★')
    expect(ZUG_SYMBOLE.ungenau.text).toBe('?!')
    expect(ZUG_SYMBOLE.fehler.text).toBe('?')
    expect(ZUG_SYMBOLE.patzer.text).toBe('??')
  })

  it('hat für jede Bewertung ein eigenes Symbol', () => {
    const texte = Object.values(ZUG_SYMBOLE).map((s) => s.text)
    expect(new Set(texte).size).toBe(texte.length)
  })
})
