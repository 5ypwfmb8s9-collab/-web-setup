import type { Page } from '@playwright/test'
import { anDerReihe, coach, expect, feld, fen, figurAuf, hoereMit, knopf, oeffne, schalte, starte, test, tippe, ziehe } from './hilfe'

declare global {
  interface Window { vibriert: (number | number[])[]; geklopft: number }
}

const vibriert = (page: Page) => page.evaluate(() => window.vibriert.splice(0))

test.beforeEach(({ isMobile }) => test.skip(!isMobile, 'Am Computer vibriert nichts.'))

test('Android: Nehmen, erlaubte Felder, Züge und Fehler sind zu spüren, Ausschalten wirkt', async ({ page }) => {
  await page.addInitScript(() => {
    window.vibriert = []
    Navigator.prototype.vibrate = (m) => {
      window.vibriert.push(m as number | number[])
      return true
    }
  })
  await starte(page)
  await vibriert(page)
  await ziehe(page, 'e2', 'e4', true)
  // Aufnehmen, über e3, über e4, dann der Zug selbst.
  expect((await vibriert(page)).slice(0, 4)).toEqual([10, 10, 10, 12])
  await anDerReihe(page)
  await vibriert(page)
  await ziehe(page, 'd2', 'd5', true)
  expect((await vibriert(page)).at(-1)).toEqual([18, 45, 18])

  await knopf(page, 'Menü').click()
  await schalte(page, 'Vibration')
  await knopf(page, 'Schließen').click()
  await vibriert(page)
  await ziehe(page, 'd2', 'd4', true)
  await anDerReihe(page)
  expect(await vibriert(page)).toEqual([])
})

// Ob es wirklich klopft, zeigt nur ein echtes iPhone. Geprüft wird hier, dass Brett und Knöpfe mit den
// unsichtbaren Schaltern genauso funktionieren wie ohne.
const alsIphone = (page: Page) => page.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Mobile/15E148 Safari/604.1' })
  Object.defineProperty(HTMLInputElement.prototype, 'switch', { value: true, configurable: true })
  window.geklopft = 0
  document.addEventListener('change', (e) => { if ((e.target as Element).closest('.tipphaptik')) window.geklopft++ }, true)
})

test('iPhone: Zeilen, Menüleiste und Zurück klopfen und führen genau einmal weiter', async ({ page }) => {
  await alsIphone(page)
  await oeffne(page, '/aufgaben')
  const stand = () => page.evaluate(() => [window.geklopft, history.length])
  const [, laenge] = await stand()
  await page.getByRole('link', { name: /^Meine Fehler/ }).tap()
  await expect(page.getByRole('heading', { level: 1, name: 'Meine Fehler' })).toBeVisible()
  expect(await stand()).toEqual([1, laenge + 1])
  await knopf(page, 'Zurück').tap()
  await expect(page.getByRole('heading', { level: 1, name: 'Aufgaben' })).toBeVisible()
  expect((await stand())[0]).toBe(2)
  await page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('link', { name: 'Lernen' }).tap()
  await expect(page.getByRole('heading', { level: 1, name: 'Lernen' })).toBeVisible()
  expect(await stand()).toEqual([3, laenge + 1])
})

test('iPhone: Jeder Klang der Figuren ist mit einem Tippen gewählt und genau einmal zu hören', async ({ page }) => {
  await alsIphone(page)
  const { knistern, vergiss } = await hoereMit(page)
  await oeffne(page, '/mehr')
  await page.getByRole('button', { name: /^Klang der Figuren/ }).tap()
  // Bis die Aufnahmen geladen sind, springt ein berechneter Ton ein.
  await expect.poll(async () => {
    await knopf(page, 'Zug').tap()
    return (await knistern()).length
  }).toBeGreaterThan(0)
  await vergiss()
  const wahl = ['Stark knisternd', 'Stark knisternd', 'Knackig', 'Fein knisternd', 'Fein knisternd']
  for (const [i, name] of wahl.entries()) {
    const wahlfeld = page.getByRole('radio', { name })
    await page.locator('label').filter({ has: wahlfeld }).tap()
    await expect(wahlfeld).toBeChecked()
    await expect.poll(async () => (await knistern()).length).toBe(i + 1)
  }
})

test('iPhone: Das Brett bleibt mit dem Schalter darüber voll bedienbar', async ({ page }) => {
  await alsIphone(page)
  await starte(page)
  const schalter = page.locator('.tastbrett input')
  await expect(schalter).toBeAttached()
  await expect(schalter).not.toBeChecked()
  /** Mit dem Finger auf die Stelle, egal was dort obenauf liegt. */
  const antippen = async (name: string) => {
    const k = (await feld(page, name).boundingBox())!
    await page.touchscreen.tap(k.x + k.width / 2, k.y + k.height / 2)
  }
  // Ein leeres Feld bewirkt nichts und ist nicht zu spüren, eine Figur und ihr Ziel schon.
  await antippen('d5')
  await expect(schalter).not.toBeChecked()
  await antippen('e2')
  await expect(schalter).toBeChecked()
  await antippen('e4')
  await expect(schalter).not.toBeChecked()
  await expect(figurAuf(page, 'e4')).toHaveAttribute('data-art', 'wp')
  await anDerReihe(page)

  await ziehe(page, 'g1', 'f3', true)
  await expect(figurAuf(page, 'f3')).toHaveAttribute('data-art', 'wn')
  await anDerReihe(page)
  // Am linken Rand übernimmt das Brett die Berührung selbst, damit iOS nicht zurückblättert.
  await ziehe(page, 'a2', 'a4', true)
  await expect(figurAuf(page, 'a4')).toHaveAttribute('data-art', 'wp')
  await anDerReihe(page)

  // Knöpfe mit unsichtbarer Beschriftung lösen genau einmal aus.
  await page.getByRole('radio', { name: 'Dein Plan' }).tap()
  await expect(coach(page).getByRole('region', { name: 'Dein Ziel' })).toBeVisible({ timeout: 20_000 })
  const vorher = await fen(page)
  await knopf(page, 'Zug zurück').tap()
  await expect(figurAuf(page, 'a2')).toBeVisible()
  await antippen('a2')
  await antippen('a4')
  await expect(figurAuf(page, 'a4')).toBeVisible()
  await anDerReihe(page)
  expect((await fen(page)).split(' ')[5]).toBe(vorher.split(' ')[5])
  await knopf(page, 'Menü').tap()
  await schalte(page, 'Vibration')
  await expect(page.locator('.tastbrett')).toHaveCount(0)
})

test('iPhone: Töne mischen sich unter Videos und Musik, nur „Auch bei stummem iPhone“ braucht die Ausgabe allein', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'audioSession', { value: { type: 'auto' } }))
  const art = () => page.evaluate(() => (navigator as unknown as { audioSession: { type: string } }).audioSession.type)
  await starte(page)
  await tippe(page, 'e2', 'e4')
  expect(await art()).toBe('ambient')

  await oeffne(page, '/mehr')
  await expect(page.getByText('Hält dafür Videos und Musik aus anderen Apps an')).toBeVisible()
  await schalte(page, /^Auch bei stummem iPhone/)
  expect(await art()).toBe('playback')
  await schalte(page, /^Auch bei stummem iPhone/)
  expect(await art()).toBe('ambient')
})
