import { expect, test, type Page } from '@playwright/test'

async function warteAufEngine(seite: Page) {
  await expect(seite.getByRole('status').filter({ hasText: 'Stockfish ist bereit.' })).toBeVisible({
    timeout: 60_000,
  })
}

test('Lernmodus: Frage beantworten und Tipps in drei Stufen', async ({ page }) => {
  await page.goto('/')
  await warteAufEngine(page)

  await page.getByRole('button', { name: 'Lernmodus aus' }).click()
  const karte = page.getByRole('region', { name: 'Lernfrage' })
  await expect(karte).toBeVisible()
  await expect(karte.getByRole('heading', { name: 'Lernfrage vor deinem Zug' })).toBeVisible()

  // Eine Antwort wählen: danach gibt es ein Urteil und eine Erklärung
  await karte.locator('button').filter({ hasText: /^(Weiß|Schwarz|Gleich)$/ }).first().click()
  await expect(karte.getByRole('status')).toHaveText(/Richtig\.|Nicht ganz\./)

  // Tipps in drei Stufen
  await karte.getByRole('button', { name: 'Tipp anzeigen' }).click()
  await karte.getByRole('button', { name: 'Nächster Tipp' }).click()
  await karte.getByRole('button', { name: 'Nächster Tipp' }).click()
  await expect(karte.getByText('Tipp 3:')).toBeVisible()
})

test('Felder-Ansicht: Zentrumskontrolle zuschalten und wieder ausschalten', async ({ page }) => {
  await page.goto('/')
  await warteAufEngine(page)

  await expect(page.locator('[data-markierung="zentrum"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Zentrumskontrolle' }).click()
  await expect(page.getByRole('button', { name: 'Zentrumskontrolle' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-markierung="zentrum"]')).toHaveCount(4)

  await page.getByRole('button', { name: 'Zentrumskontrolle' }).click()
  await expect(page.locator('[data-markierung="zentrum"]')).toHaveCount(0)
})
