import { expect, test } from '@playwright/test'

test('Taktik: Brett, Themenfilter und Schwierigkeitsanzeige', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Taktik', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Taktik-Aufgaben' })).toBeVisible()
  await expect(page.getByText(/Stufe leicht · Serie 0 von 3/)).toBeVisible()
  await expect(page.locator('[data-square]')).toHaveCount(64)

  // Themenfilter umschalten
  await page.getByRole('button', { name: 'Gabel' }).click()
  await expect(page.getByRole('button', { name: 'Gabel' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Alle Themen' })).toHaveAttribute('aria-pressed', 'false')

  // Quellenangabe ist sichtbar
  await expect(page.getByText(/Lichess-Puzzle-Datenbank, Lizenz CC0/)).toBeVisible()
})
