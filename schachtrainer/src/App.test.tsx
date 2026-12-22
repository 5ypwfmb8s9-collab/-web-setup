import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('zeigt den Namen der App', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Zentrum' })).toBeTruthy()
  })
})
