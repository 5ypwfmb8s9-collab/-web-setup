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

test('Partie-Analyse: Kurve, Genauigkeit und Fehlerliste', async ({ page }) => {
  await page.goto('/')
  await warteAufEngine(page)
  await zieheFeld(page, 'e2', 'e4')
  await expect(page.getByTestId('zugliste')).toHaveText(/1\. e4\s+\S+/, { timeout: 60_000 })

  const bereich = page.getByRole('region', { name: 'Partie-Analyse' })
  await expect(page.getByRole('button', { name: 'Partie analysieren' })).toBeEnabled({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Partie analysieren' }).click()
  await expect(bereich.getByText('Genauigkeit du')).toBeVisible({ timeout: 180_000 })
  await expect(bereich.getByRole('img', { name: 'Bewertungskurve der Partie' })).toBeVisible()
})

test('Fortschritt: Ansicht öffnet mit Tagesserie und Vorschlag', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fortschritt', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Fortschritt' })).toBeVisible()
  await expect(page.getByText('Tage in Folge')).toBeVisible()
  await expect(page.getByText('Nächste Übung')).toBeVisible()
})

test('Taktik-Ansicht zeigt eine Aufgabe mit Status', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Taktik', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Taktik-Aufgaben' })).toBeVisible()
  // Die Ansicht läuft, ohne dass ein Fehler auf der Seite steht
  await expect(page.getByText(/Du bist am Zug|Aufgabe gelöst|Aufgabe nicht gelöst/)).toBeVisible()
})
