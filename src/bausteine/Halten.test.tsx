import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Flag } from 'lucide-react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HALTE_MS, Halteknopf, Haltezeile } from './Halten'

const warte = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const knopf = () => screen.getByRole('button')
/** Kurzes Tippen mit Finger oder Maus. `mal` zählt schnelle Klicks hintereinander, wie der Browser es meldet. */
function tippe(mal = 1) {
  fireEvent.pointerDown(knopf(), { button: 0 })
  warte(80)
  fireEvent.pointerUp(knopf())
  fireEvent.click(knopf(), { detail: mal })
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Halten zum Bestätigen', () => {
  function zeige() {
    const fertig = vi.fn()
    render(<Haltezeile icon={Flag} titel="Aufgeben" onFertig={fertig} />)
    return fertig
  }

  it('bestätigt genau einmal, sobald lang genug gehalten ist', () => {
    const fertig = zeige()
    fireEvent.pointerDown(knopf(), { button: 0 })
    expect(knopf().hasAttribute('data-haelt')).toBe(true)
    warte(HALTE_MS - 1)
    expect(fertig).not.toHaveBeenCalled()
    warte(1)
    expect(fertig).toHaveBeenCalledTimes(1)
    // Das Loslassen danach ist kein Tippen.
    fireEvent.pointerUp(knopf())
    fireEvent.click(knopf(), { detail: 1 })
    warte(3000)
    expect(fertig).toHaveBeenCalledTimes(1)
    expect(knopf().textContent).toContain('Gedrückt halten')
  })

  it('bricht ab, wenn der Finger loslässt oder das Fenster den Zeiger verliert', () => {
    const fertig = zeige()
    for (const ende of [fireEvent.pointerUp, fireEvent.pointerCancel, fireEvent.pointerLeave, fireEvent.blur]) {
      fireEvent.pointerDown(knopf(), { button: 0 })
      warte(HALTE_MS / 2)
      ende(knopf())
      expect(knopf().hasAttribute('data-haelt')).toBe(false)
      warte(HALTE_MS)
    }
    expect(fertig).not.toHaveBeenCalled()
  })

  it('fragt nach einem kurzen Tippen nach, und ein zweites bestätigt', () => {
    const fertig = zeige()
    tippe()
    expect(fertig).not.toHaveBeenCalled()
    expect(knopf().textContent).toContain('Halten oder erneut tippen')
    warte(1000)
    tippe()
    expect(fertig).toHaveBeenCalledTimes(1)
  })

  it('ein schneller Doppelklick bestätigt nicht, und die Nachfrage verfällt', () => {
    const fertig = zeige()
    tippe()
    tippe(2)
    expect(fertig).not.toHaveBeenCalled()
    warte(5000)
    expect(knopf().textContent).toContain('Gedrückt halten')
    tippe()
    expect(fertig).not.toHaveBeenCalled()
  })

  it('wer es sich beim Halten anders überlegt, bestätigt nichts, auch nicht nach einem kurzen Tippen', () => {
    const fertig = zeige()
    tippe()
    // Zu früh losgelassen.
    fireEvent.pointerDown(knopf(), { button: 0 })
    warte(600)
    fireEvent.pointerUp(knopf())
    fireEvent.click(knopf(), { detail: 1 })
    // Mit der Maus hinausgefahren, zurückgekommen und dann erst losgelassen.
    fireEvent.pointerDown(knopf(), { button: 0 })
    warte(50)
    fireEvent.pointerLeave(knopf())
    fireEvent.pointerUp(knopf())
    fireEvent.click(knopf(), { detail: 1 })
    // Dasselbe mit der Taste.
    fireEvent.keyDown(knopf(), { key: 'Enter' })
    warte(600)
    fireEvent.keyUp(knopf(), { key: 'Enter' })
    expect(fertig).not.toHaveBeenCalled()
    expect(knopf().textContent).toContain('erneut tippen')
    tippe()
    expect(fertig).toHaveBeenCalledTimes(1)
  })

  it('Escape bricht ab, auch wenn das Blatt darum noch hinausgeht', () => {
    const fertig = zeige()
    fireEvent.keyDown(knopf(), { key: 'Enter' })
    warte(HALTE_MS - 50)
    fireEvent.keyDown(knopf(), { key: 'Escape' })
    warte(HALTE_MS)
    fireEvent.keyUp(knopf(), { key: 'Enter' })
    expect(fertig).not.toHaveBeenCalled()
  })

  it('geht mit der Tastatur genauso, auch wenn die Taste von selbst wiederholt', () => {
    const fertig = zeige()
    fireEvent.keyDown(knopf(), { key: 'Enter' })
    for (let i = 0; i < 5; i++) {
      warte(60)
      fireEvent.keyDown(knopf(), { key: 'Enter', repeat: true })
    }
    fireEvent.keyUp(knopf(), { key: 'Enter' })
    expect(fertig).not.toHaveBeenCalled()
    expect(knopf().textContent).toContain('erneut tippen')
    fireEvent.keyDown(knopf(), { key: ' ' })
    warte(HALTE_MS)
    fireEvent.keyUp(knopf(), { key: ' ' })
    expect(fertig).toHaveBeenCalledTimes(1)
  })

  it('Bildschirmleser klicken ohne Zeiger: Der zweite Klick bestätigt', () => {
    const fertig = zeige()
    fireEvent.click(knopf(), { detail: 0 })
    fireEvent.click(knopf(), { detail: 0 })
    expect(fertig).toHaveBeenCalledTimes(1)
  })

  it('sagt auf Wunsch anderswo Bescheid und behält dann seine Aufschrift', () => {
    const frage = vi.fn()
    render(<Halteknopf onFrage={frage} onFertig={vi.fn()}>Entfernen</Halteknopf>)
    tippe()
    expect(frage).toHaveBeenLastCalledWith(true)
    expect(screen.getByRole('button', { name: 'Entfernen' })).toBeTruthy()
    warte(5000)
    expect(frage).toHaveBeenLastCalledWith(false)
  })
})
