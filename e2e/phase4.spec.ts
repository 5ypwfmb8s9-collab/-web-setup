import { expect, test, type Page } from '@playwright/test'

async function zuLektionen(seite: Page) {
  await seite.goto('/')
  await seite.getByRole('button', { name: 'Lektionen' }).click()
}

test('Lektion lösen: richtiger Zug, Fehlzug und Abschluss', async ({ page }) => {
  await zuLektionen(page)
  await page.getByRole('button', { name: /Das Brett und die Felder/ }).click()

  // Fehlzug auf Lektion 1 ist nur ein erlaubter Zug ohne Lösung
  await page.locator('[data-square="a1"]').click()
  await page.locator('[data-square="a2"]').click()
  await expect(page.getByRole('status')).toContainText('nicht die Lösung')

  // Richtige Lösung
  await page.locator('[data-square="a1"]').click()
  await page.locator('[data-square="a5"]').click()
  await expect(page.getByRole('status').filter({ hasText: 'Richtig!' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Lektion abgeschlossen' })).toBeVisible()

  // Zurück zur Liste zeigt den Haken
  await page.getByRole('button', { name: '← Alle Lektionen' }).click()
  await expect(page.getByRole('button', { name: /Das Brett und die Felder/ })).toContainText('✓')
})

test('Lektion 2: Bauer schlägt nicht geradeaus', async ({ page }) => {
  await zuLektionen(page)
  await page.getByRole('button', { name: /Der Bauer/ }).click()
  await page.locator('[data-square="e4"]').click()
  await page.locator('[data-square="e5"]').click()
  await expect(page.getByRole('status')).toContainText('Bauern schlagen nicht geradeaus')
})

test('Lektion 10: Umwandlung mit Auswahl der Dame', async ({ page }) => {
  await zuLektionen(page)
  await page.getByRole('button', { name: /Umwandlung des Bauern/ }).click()
  await page.locator('[data-square="a7"]').click()
  await page.locator('[data-square="a8"]').click()
  await page.getByRole('button', { name: 'Dame', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Richtig!' })).toBeVisible()
})
