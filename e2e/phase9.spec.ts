import { expect, test, type Page } from '@playwright/test'

async function warteAufEngine(seite: Page) {
  await expect(seite.getByRole('status').filter({ hasText: 'Stockfish ist bereit.' })).toBeVisible({
    timeout: 60_000,
  })
}

test('Zugsymbole: jeder Zug wird bewertet, Symbol oben rechts am Zielfeld', async ({ page }) => {
  await page.goto('/')
  await warteAufEngine(page)
  await page.locator('[data-square="e2"]').click()
  await page.locator('[data-square="e4"]').click()

  // Dein Zug bekommt ein Symbol am Zielfeld e4
  const symbol = page.locator('[data-square="e4"] [data-zugsymbol]')
  await expect(symbol).toBeVisible({ timeout: 60_000 })

  // Der Zug der Engine bekommt ein Symbol in der Zugliste
  await expect(page.getByTestId('zugliste')).toHaveText(/1\. e4 (!!|!|★|✓|\?!|\?\?|\?)\s+\S+ (!!|!|★|✓|\?!|\?\?|\?)/, {
    timeout: 90_000,
  })
})
