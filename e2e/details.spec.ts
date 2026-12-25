// Was sich wie eine App anfühlen soll: Kopf, Tagesziel, Aufstellung, Partieende.
import type { Page } from '@playwright/test'
import { anDerReihe, expect, figurAuf, halte, knopf, oeffne, starte, test, tippe, wechsle } from './hilfe'

const taktik = (vorTagen: number, n = 1) => Array.from({ length: n }, (_, i) => ({ zeit: new Date(Date.now() - vorTagen * 86_400_000 - i * 1000).toISOString(), typ: 'taktik' as const, thema: 'fork', themen: ['fork'], richtig: true, raetselId: `x${i}` }))

test('Beim Rollen löst ein schmaler Kopf die große Überschrift ab', async ({ page }) => {
  await oeffne(page, '/lernen')
  const kopf = page.locator('main > div[aria-hidden="true"]').filter({ hasText: /^Lernen$/ })
  await expect(kopf).toHaveCSS('opacity', '0')
  await page.evaluate(() => window.scrollTo(0, 300))
  await expect(kopf).toHaveCSS('opacity', '1')
  expect((await kopf.boundingBox())!.y).toBe(0)
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(kopf).toHaveCSS('opacity', '0')
})

test('Der Tagesbauer steht dort, wo die Übungen von heute ihn hinbringen', async ({ page }) => {
  // Kurz nach Mitternacht lägen die Übungen sonst schon im Vortag.
  await page.clock.setFixedTime(new Date(new Date().setHours(15, 0, 0, 0)))
  const heute = taktik(0, 5).map((a, i) => ({ ...a, zeit: new Date(new Date().setHours(9, i, 0, 0)).toISOString() }))
  await oeffne(page, '/', { aktivitaeten: heute })
  await expect(page.getByRole('link', { name: 'Tagesziel: Noch eine Übung bis zur Dame' })).toBeVisible()
})

test('Ein erreichtes Ziel stellt eine Figur auf, und eine Meldung sagt es', async ({ page }) => {
  await oeffne(page, '/fortschritt', { einstellungen: { lektionen: ['1:0'] as never } })
  const aufstellung = page.getByRole('region', { name: 'Deine Aufstellung' })
  await expect(aufstellung.getByRole('button')).toHaveCount(16)
  const turm = aufstellung.getByRole('button', { name: /^Turm h1: Erster Sieg/ })
  await expect(turm).toHaveAccessibleName('Turm h1: Erster Sieg, 0 von 1')
  await turm.click()
  await expect(aufstellung.getByRole('link', { name: /Gewinn eine Partie gegen Stockfish/ })).toHaveAttribute('href', '#/partie/neu')

  // Eine Partie zu Ende bringen: Damit kommt der Bauer auf c2 dazu.
  await expect(aufstellung.getByRole('button', { name: /^Bauer c2/ })).toHaveAccessibleName(/0 von 1$/)
  await wechsle(page, '/partie/neu')
  await knopf(page, 'Partie starten').click()
  await anDerReihe(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await knopf(page, 'Menü').click()
  await page.getByRole('button', { name: /^Aufgeben/ }).click()
  await page.getByRole('button', { name: /^Aufgeben.*erneut tippen$/ }).click()
  await expect(page.getByText('Ziel erreicht: Erste Partie')).toBeVisible()
  await expect(page.getByText('Ziel erreicht: Erste Partie')).toHaveCount(0, { timeout: 10_000 })
  await wechsle(page, '/fortschritt')
  await expect(aufstellung.getByRole('button', { name: /^Bauer c2/ })).toHaveAccessibleName(/erreicht$/)
})

test('Am Ende der Partie legt sich der besiegte König hin, und die eigenen Züge sind gezählt', async ({ page, isMobile }) => {
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await expect(page.locator('.brett [data-symbol-feld="e4"]')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-gefallen]')).toHaveCount(0)
  await knopf(page, 'Menü').click()
  await halte(page, page.getByRole('button', { name: /^Aufgeben/ }), isMobile)
  await expect(figurAuf(page, 'e1')).toHaveAttribute('data-gefallen', '')
  await expect(page.locator('[data-gefallen]')).toHaveCount(1)
  const ergebnis = page.getByRole('region', { name: 'Ergebnis' })
  await expect(ergebnis.getByRole('list', { name: 'Deine Züge' }).getByRole('listitem')).toHaveAccessibleName('Theorie: 1')
  // Beim Zurückblättern steht er wieder.
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('[data-gefallen]')).toHaveCount(0)
})

/** Wischt mit dem Finger auf der Überschrift eines Blatts nach unten. */
async function wische(page: Page, name: string, strecke: number) {
  const k = (await page.getByRole('dialog', { name }).getByRole('heading', { name }).boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  const x = k.x + 10
  const y = k.y + 10
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (const t of [0.3, 0.6, 1]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + strecke * t }] })
    await page.waitForTimeout(60)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

test('Ein Blatt lässt sich nach unten wegwischen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mit der Maus gibt es das Kreuz.')
  await starte(page)
  const blatt = page.getByRole('dialog', { name: 'Partie' })
  await knopf(page, 'Menü').click()
  await expect(blatt).toBeVisible()
  // Ein kurzes Zupfen reicht nicht, dann federt es zurück.
  await wische(page, 'Partie', 20)
  await expect(blatt).toBeVisible()
  await expect(blatt).toHaveCSS('transform', 'none')
  await wische(page, 'Partie', 160)
  await expect(blatt).toHaveCount(0)
})

/** Zählt mit, wie viele unscharfe Kopien höchstens zugleich auf dem Brett waren. */
const zaehleSchweif = (page: Page) => page.evaluate(() => {
  const brett = document.querySelector('.brett')!
  document.documentElement.dataset.schweif = '0'
  new MutationObserver(() => {
    const n = brett.querySelectorAll('.schweif').length
    if (n > Number(document.documentElement.dataset.schweif)) document.documentElement.dataset.schweif = String(n)
  }).observe(brett, { childList: true, subtree: true })
})
const hoechstens = async (page: Page) => Number(await page.locator('html').getAttribute('data-schweif'))

test('Figuren ziehen beim Gleiten und an der Maus eine Unschärfe hinter sich her', async ({ page }) => {
  await starte(page)
  await zaehleSchweif(page)
  await tippe(page, 'e2', 'e4')
  await expect.poll(() => hoechstens(page)).toBeGreaterThan(2)
  await anDerReihe(page)
  // Angekommen ist alles wieder scharf, und keine Kopie bleibt zurück.
  await expect(page.locator('.schweif')).toHaveCount(0)

  const feld = async (name: string) => (await page.locator(`.brett [data-square="${name}"]`).boundingBox())!
  const [von, nach] = [await feld('d2'), await feld('d3')]
  await page.mouse.move(von.x + von.width / 2, von.y + von.height / 2)
  await page.mouse.down()
  await page.mouse.move(nach.x + 5, nach.y - 60, { steps: 6 })
  await expect(page.locator('.schweif')).not.toHaveCount(0)
  await page.mouse.move(nach.x + nach.width / 2, nach.y + nach.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect(figurAuf(page, 'd3')).toBeVisible()
  expect(await figurAuf(page, 'd3').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--unschaerfe'))).toBe('')
  await anDerReihe(page)
  await expect(page.locator('.schweif')).toHaveCount(0)
})

test('Wer weniger Bewegung wünscht, bekommt keine Unschärfe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await starte(page)
  await zaehleSchweif(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  expect(await hoechstens(page)).toBe(0)
})

test('Bleibt die App über Nacht offen, fängt der Tagesbauer neu an', async ({ page }) => {
  await page.clock.install({ time: new Date(new Date().setHours(22, 0, 0, 0)) })
  await oeffne(page, '/', { aktivitaeten: [{ ...taktik(0)[0], zeit: new Date(new Date().setHours(21, 0, 0, 0)).toISOString() }] })
  await expect(page.getByRole('link', { name: /^Tagesziel: Noch 5 Übungen/ })).toBeVisible()
  await page.clock.fastForward('10:00:00')
  await expect(page.getByRole('link', { name: 'Tagesziel: Mit 6 Übungen wird dein Bauer zur Dame' })).toBeVisible()
})
