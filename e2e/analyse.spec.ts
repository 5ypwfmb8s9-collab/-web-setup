import { anDerReihe, brett, expect, fen, figurAuf, knopf, oeffne, test, tippe } from './hilfe'

/** Weiß übersieht im vierten Zug das Matt auf f7 und verliert die Dame. */
const PARTIE = {
  id: 'analyse-test', datum: '2026-12-20T18:00:00.000Z', stufe: 'Leicht', farbe: 'w' as const, ergebnis: 'niederlage' as const, text: 'Du hast aufgegeben.',
  uci: 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 a2a3 f6h5'.split(' '), pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. a3 Nxh5 0-1',
}

test('Analyse: Überblick, Zug für Zug und der wichtigste Fehler als Übung', async ({ page }) => {
  await oeffne(page, '/fortschritt', { partien: [PARTIE] })
  await page.getByRole('link', { name: /^Verloren gegen Stockfish/ }).click()
  await expect(page.getByRole('row', { name: /Genauigkeit/ })).toContainText('%', { timeout: 40_000 })
  await expect(page.getByRole('row', { name: /Patzer/ })).toBeVisible()

  // Zug für Zug, auch mit den Pfeiltasten.
  await page.getByRole('radio', { name: 'Zug für Zug' }).click()
  const zuege = page.getByRole('group', { name: 'Züge der Partie' })
  await zuege.getByRole('button', { name: /^Zug 4, Weiß/ }).click()
  await expect(page.locator('.brett [data-symbol-feld="a3"]')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Auswertung' })).toContainText('matt')
  await page.keyboard.press('ArrowRight')
  await expect(figurAuf(page, 'h5')).toHaveAttribute('data-art', 'bn')
  await page.keyboard.press('ArrowLeft')
  await expect(figurAuf(page, 'h5')).toHaveAttribute('data-art', 'wq')

  await page.getByRole('radio', { name: 'Fehler üben' }).click()
  await page.getByRole('button', { name: /^Zug 4: / }).click()
  const uebung = page.getByRole('region', { name: 'Übung' })
  await expect(uebung).toContainText('In der Partie kam hier a3. Das war ein Patzer.')
  await anDerReihe(page)
  const stellung = await fen(page)

  // Derselbe Fehler zählt nicht, ein guter Zug schon.
  await tippe(page, 'a2', 'a3')
  await expect(uebung.getByRole('status')).toContainText('Genau diesen Zug hast du in der Partie gespielt.')
  await expect(brett(page)).toHaveAttribute('data-fen', stellung)
  await anDerReihe(page)
  await knopf(page, 'Tipp').click()
  await expect(uebung).toContainText('Tipp 1 von 3')
  await tippe(page, 'h5', 'f7')
  await expect(uebung.getByRole('status')).toContainText('Das ist der beste Zug.')
  await expect(uebung).toContainText('Warum Dxf7# besser ist:')
  await expect(uebung).toContainText('Was an a3 falsch war:')
  await expect(page.getByRole('button', { name: /^(Nächster Fehler|Zur Auswertung)$/ })).toBeInViewport({ ratio: 1 })

  // Beim zweiten Öffnen ist die Auswertung sofort da und die Partie nicht doppelt gespeichert.
  await page.goto('/#/fortschritt')
  await expect(page.getByRole('link', { name: /^Verloren gegen Stockfish/ })).toHaveCount(1)
  await page.reload()
  await page.getByRole('link', { name: /^Verloren gegen Stockfish/ }).click()
  await expect(page.getByRole('row', { name: /Genauigkeit/ })).toBeVisible({ timeout: 2000 })
})

test('Eine Partie, die es nicht gibt, führt zurück zum Start', async ({ page }) => {
  await oeffne(page, '/analyse/gibt-es-nicht')
  await expect(page.getByText('Diese Partie ist auf diesem Gerät nicht gespeichert.')).toBeVisible()
  await knopf(page, 'Zur Startseite').click()
  await expect(page.getByRole('heading', { name: 'Zentrum', level: 1 })).toBeVisible()
})
