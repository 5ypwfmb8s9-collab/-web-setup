import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Fehlergrenze, SeiteKaputt } from './Fehlergrenze'

function Wackelig({ kaputt }: { kaputt: boolean }) {
  if (kaputt) throw new Error('Absicht')
  return <p>läuft</p>
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Fehlergrenze', () => {
  it('zeigt statt einer weißen Seite den Ersatz und versucht es beim nächsten Anlass neu', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const zeige = (kaputt: boolean, neuBei: string) => <Fehlergrenze neuBei={neuBei} ersatz={<SeiteKaputt />}><Wackelig kaputt={kaputt} /></Fehlergrenze>
    const { rerender } = render(zeige(true, '/partie'))
    expect(screen.getByRole('alert').textContent).toContain('Deine Partien und dein Fortschritt sind gespeichert.')
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['App neu laden', 'Zur Startseite'])
    // Auf derselben Seite bleibt der Ersatz stehen, auf der nächsten geht es normal weiter.
    rerender(zeige(false, '/partie'))
    expect(screen.queryByText('läuft')).toBeNull()
    rerender(zeige(false, '/'))
    expect(screen.getByText('läuft')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
