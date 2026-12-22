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

test('Figuren: alle Figuren werden als Grafik dargestellt', async ({ page }) => {
  await page.goto('/')
  await warteAufEngine(page)
  // Startstellung: 32 Figuren als Bild
  await expect(page.locator('[data-square] img')).toHaveCount(32)
  await expect(page.locator('img[src$="pieces/wk.svg"]')).toHaveCount(1)
  await expect(page.locator('img[src$="pieces/bq.svg"]')).toHaveCount(1)
})

test('Coach: Erklärung, nächste Züge und Plan nach einem Zug', async ({ page }) => {
  await page.goto('/')
  await warteAufEngine(page)
  await zieheFeld(page, 'e2', 'e4')
  await expect(page.getByTestId('zugliste')).toHaveText(/1\. e4\s+\S+/, { timeout: 60_000 })

  const coach = page.locator('section').filter({ hasText: 'Coach' }).first()
  await expect(coach.getByRole('heading', { name: 'Die nächsten Züge (Stockfish)' })).toBeVisible({ timeout: 60_000 })
  await expect(coach.getByRole('heading', { name: 'Dein Plan' })).toBeVisible()
  await expect(coach.getByText(/Du kontrollierst \d von 4 Zentralfeldern/)).toBeVisible()
})
