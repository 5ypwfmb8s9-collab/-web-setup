import { expect, test } from '@playwright/test'

test('PWA: Manifest ist verlinkt und abrufbar', async ({ page, request }) => {
  await page.goto('/')
  const link = page.locator('link[rel="manifest"]')
  await expect(link).toHaveCount(1)
  const href = await link.getAttribute('href')
  const antwort = await request.get(new URL(href ?? '', page.url()).toString())
  expect(antwort.ok()).toBe(true)
  const daten = await antwort.json()
  expect(daten.short_name).toBe('Zentrum')
})

test('Mobile: keine seitliche Scroll-Leiste bei 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Zentrum' })).toBeVisible()
  const breite = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(breite).toBeLessThanOrEqual(360)
  for (const name of ['Lektionen', 'Taktik', 'Fortschritt']) {
    await page.getByRole('button', { name, exact: true }).click()
    const b = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(b, `Ansicht ${name} ist breiter als 360 px`).toBeLessThanOrEqual(360)
  }
})
