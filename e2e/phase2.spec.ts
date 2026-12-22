import { expect, test, type Page } from '@playwright/test'

async function warteAufEngine(seite: Page) {
  await expect(seite.getByRole('status').filter({ hasText: 'Stockfish ist bereit.' })).toBeVisible({
    timeout: 60_000,
  })
}

test('Stufe wählen, Partie spielen, PGN prüfen und Neustart', async ({ page }) => {
  await page.goto('/')
  await warteAufEngine(page)

  // Neue Partie mit Stufe 1
  await page.getByRole('button', { name: 'Neues Spiel' }).click()
  await page.getByRole('button', { name: /Stufe 1/ }).click()
  await expect(page.getByRole('heading', { name: 'Zentrum' })).toBeVisible()
  await expect(page.getByText('Stufe 1 Sehr leicht')).toBeVisible()
  await warteAufEngine(page)

  // Ein Zug und die Antwort der Engine
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()
  await expect(page.getByTestId('zugliste')).toHaveText(/1\. e4\s+\S+/, { timeout: 60_000 })

  // PGN anzeigen: die Partie steht darin
  await page.getByRole('button', { name: 'PGN anzeigen' }).click()
  const pgn = page.getByTestId('pgn')
  await expect(pgn).toContainText('[White "Du"]')
  await expect(pgn).toContainText('1. e4')
  await expect(pgn).toContainText('[Result "*"]')

  // PGN speichern löst einen Download aus
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PGN speichern' }).click()
  expect((await download).suggestedFilename()).toBe('zentrum-partie.pgn')

  // Neustart setzt die Partie zurück, die Stufe bleibt
  await page.getByRole('button', { name: 'Neustart' }).click()
  await expect(page.getByTestId('zugliste')).toHaveText('Noch keine Züge.')
  await expect(page.getByText('Stufe 1 Sehr leicht')).toBeVisible()
})
