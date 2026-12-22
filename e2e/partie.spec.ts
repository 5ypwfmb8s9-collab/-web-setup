import { expect, test, type Page } from '@playwright/test'

async function warteAufEngine(seite: Page) {
  await expect(seite.getByRole('status').filter({ hasText: 'Stockfish ist bereit.' })).toBeVisible({
    timeout: 60_000,
  })
}

async function zieheFeld(seite: Page, von: string, nach: string) {
  await seite.locator(`[data-square="${von}"]`).click()
  await seite.locator(`[data-square="${nach}"]`).click()
}

test('Partie: Zug, KI-Antwort, Coach und Zug zurück', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Zentrum' })).toBeVisible()
  await warteAufEngine(page)

  // Eigener Zug: e2 nach e4 durch Antippen
  await zieheFeld(page, 'e2', 'e4')
  await expect(page.getByTestId('zugliste')).toContainText('1. e4')

  // Antwort von Stockfish: ein zweiter Zug erscheint
  await expect(page.getByTestId('zugliste')).toHaveText(/1\. e4\s+\S+/, { timeout: 60_000 })

  // Coach zeigt ein Urteil aus der echten Analyse
  await expect(page.getByRole('heading', { name: 'Coach' })).toBeVisible()
  await expect(
    page.locator('section').filter({ hasText: 'Coach' }).getByText(/Bester Zug|Guter Zug|Ungenauer Zug|Fehler|Patzer/),
  ).toBeVisible({ timeout: 60_000 })

  // Zug zurück nimmt beide Züge zurück
  await page.getByRole('button', { name: 'Zug zurück' }).click()
  await expect(page.getByTestId('zugliste')).toHaveText('Noch keine Züge.')
  await expect(page.locator('[data-square="e2"] img')).toHaveAttribute('src', /pieces\/wp\.svg$/)
})

test('Illegaler Zug wird abgelehnt und die Figur bleibt stehen', async ({ page }) => {
  await page.goto('/')
  await warteAufEngine(page)

  const vorher = await page.locator('[data-square="d2"]').innerHTML()
  const d2 = await page.locator('[data-square="d2"]').boundingBox()
  const d5 = await page.locator('[data-square="d5"]').boundingBox()
  if (!d2 || !d5) throw new Error('Felder nicht gefunden')

  // Ziehen von d2 nach d5: ein Bauer darf nicht drei Felder ziehen
  await page.mouse.move(d2.x + d2.width / 2, d2.y + d2.height / 2)
  await page.mouse.down()
  await page.mouse.move(d5.x + d5.width / 2, d5.y + d5.height / 2, { steps: 8 })
  await page.mouse.up()

  await expect(page.getByRole('alert')).toHaveText('Dieser Zug ist nicht erlaubt.')
  await expect(page.locator('[data-square="d2"] img')).toHaveAttribute('src', /pieces\/wp\.svg$/)
  await expect(page.locator('[data-square="d2"]').innerHTML()).resolves.toBe(vorher)
  await expect(page.getByTestId('zugliste')).toHaveText('Noch keine Züge.')
})
