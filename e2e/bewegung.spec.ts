// Bewegungen, die auf eine Handlung antworten: Halten, Neigung, Blatt, Suche, Reiter, Schalter, Herz und der Umriss des Plans.
import type { Page } from '@playwright/test'
import { anDerReihe, coach, expect, figurAuf, halte, knopf, oeffne, planOeffnen, schalte, starte, sucheOeffnen, test, tippe, wechsle } from './hilfe'

const aufgeben = (page: Page) => page.getByRole('button', { name: /^Aufgeben/ })
const ergebnis = (page: Page) => page.getByRole('region', { name: 'Ergebnis' })

test('Aufgeben braucht Halten: Kurzes Tippen fragt nur nach, Wegrutschen bricht ab', async ({ page, isMobile }) => {
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await knopf(page, 'Menü').click()
  await halte(page, aufgeben(page), isMobile, 200)
  await expect(aufgeben(page)).toContainText('Halten oder erneut tippen')
  // Jetzt würde ein zweites Tippen genügen, aber kein Halten, das man vorher abbricht.
  await halte(page, aufgeben(page), isMobile, 600)
  await expect(aufgeben(page)).not.toHaveAttribute('data-haelt')
  await expect(ergebnis(page)).toHaveCount(0)

  await aufgeben(page).hover()
  await page.mouse.down()
  await expect(aufgeben(page)).toHaveAttribute('data-haelt', '')
  await page.mouse.move(5, 5)
  await expect(aufgeben(page)).not.toHaveAttribute('data-haelt')
  await page.waitForTimeout(1000)
  await page.mouse.up()
  // Losgelassen wurde neben dem Blatt. Auch das schließt es nicht, und die Partie läuft weiter.
  await page.waitForTimeout(400)
  await expect(page.getByRole('dialog', { name: 'Partie' })).toBeVisible()
  await expect(ergebnis(page)).toHaveCount(0)
  await halte(page, aufgeben(page), isMobile)
  await expect(ergebnis(page)).toContainText('Du hast aufgegeben.')
})

test('Halten geht auch mit der Tastatur', async ({ page }) => {
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await knopf(page, 'Menü').click()
  await aufgeben(page).focus()
  await page.keyboard.down('Enter')
  await expect(ergebnis(page)).toContainText('Du hast aufgegeben.')
  await page.keyboard.up('Enter')
})

test('Eine gezogene Figur neigt sich in ihre Richtung und richtet sich wieder auf', async ({ page }) => {
  await starte(page)
  await page.evaluate(() => {
    const merke = document.documentElement.dataset
    merke.links = merke.rechts = '0'
    new MutationObserver((l) => {
      for (const { target } of l) {
        const n = parseFloat((target as HTMLElement).style.getPropertyValue('--neigung')) || 0
        if (n < Number(merke.links)) merke.links = String(n)
        if (n > Number(merke.rechts)) merke.rechts = String(n)
      }
    }).observe(document.querySelector('.brett')!, { attributeFilter: ['style'], subtree: true })
  })
  const hoechstens = (seite: 'links' | 'rechts') => page.locator('html').getAttribute(`data-${seite}`).then(Number)
  const neigung = () => figurAuf(page, 'b1').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--neigung'))
  const k = (await page.locator('.brett [data-square="b1"]').boundingBox())!
  const [x, y] = [k.x + k.width / 2, k.y + k.height / 2]

  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 4 * k.width, y - 2 * k.height, { steps: 12 })
  await expect.poll(() => hoechstens('rechts')).toBeGreaterThan(1.5)
  await expect.poll(neigung).toBe('0deg')
  await page.mouse.move(x, y - 2 * k.height, { steps: 12 })
  await expect.poll(() => hoechstens('links')).toBeLessThan(-1.5)
  expect(await hoechstens('rechts')).toBeLessThanOrEqual(13)
  // Abgelegt bleibt nichts davon übrig.
  await page.mouse.move(x + k.width, y - 2 * k.height, { steps: 3 })
  await page.mouse.up()
  await expect(figurAuf(page, 'c3')).toBeVisible()
  expect(await figurAuf(page, 'c3').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--neigung'))).toBe('')
})

test('Das Menü wächst aus seinem Knopf und schließt mit Escape', async ({ page }) => {
  await starte(page)
  const k = (await knopf(page, 'Menü').boundingBox())!
  await knopf(page, 'Menü').click()
  const blatt = page.getByRole('dialog', { name: 'Partie' })
  await expect(blatt).toHaveAttribute('data-aus-knopf', '')
  const ursprung = await blatt.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished))
    const [x, y] = getComputedStyle(el).transformOrigin.split(' ').map(parseFloat)
    const r = el.getBoundingClientRect()
    return { x: x + r.left, y: y + r.top }
  })
  expect(Math.abs(ursprung.x - (k.x + k.width / 2))).toBeLessThan(3)
  expect(Math.abs(ursprung.y - (k.y + k.height / 2))).toBeLessThan(3)
  await page.keyboard.press('Escape')
  await expect(blatt).toHaveCount(0)
  await expect(knopf(page, 'Menü')).toBeFocused()
})

test('Die Suche klappt aus der Lupe auf und leer wieder zu', async ({ page }) => {
  await oeffne(page, '/lernen/eroeffnungen')
  const suchfeld = page.locator('.suchfeld')
  await expect(suchfeld).not.toHaveAttribute('data-offen')
  const suche = await sucheOeffnen(page)
  await expect(suche).toBeFocused()
  await page.keyboard.type('sizil')
  await expect(page.getByRole('link', { name: /^Sizilianische Verteidigung/ }).first()).toBeVisible()
  // Mit Text bleibt das Feld offen, auch wenn man daneben tippt.
  await page.getByRole('status').click()
  await expect(suchfeld).toHaveAttribute('data-offen', '')
  await suche.focus()
  await page.keyboard.press('Escape')
  await expect(suche).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(suchfeld).not.toHaveAttribute('data-offen')
  await expect(knopf(page, 'Eröffnung suchen')).toBeFocused()

  await sucheOeffnen(page)
  await page.getByRole('heading', { name: 'Zug für Zug erklärt' }).click()
  await expect(suchfeld).not.toHaveAttribute('data-offen')
  await sucheOeffnen(page)
  await knopf(page, 'Suche schließen').click()
  await expect(suchfeld).not.toHaveAttribute('data-offen')
  await expect(page.getByRole('heading', { name: 'Eröffnungen', exact: true })).toBeVisible()
})

test('Der Strich liegt nach dem Gleiten genau unter dem gewählten Reiter', async ({ page }) => {
  await starte(page)
  const strich = page.locator('.reiterstrich')
  for (const name of ['Dein Plan', 'Dein Zug']) {
    const reiter = page.getByRole('radio', { name })
    await reiter.click()
    await expect(strich).toHaveCount(1)
    await expect.poll(async () => {
      const [s, r] = [(await strich.boundingBox())!, (await reiter.boundingBox())!]
      return Math.abs(s.x - r.x) + Math.abs(s.width - r.width) + Math.abs(s.y + s.height - r.y - r.height)
    }).toBeLessThan(1.5)
  }
})

test('Ein Schalter federt beim Umlegen und steht danach an seinem Platz', async ({ page }) => {
  await oeffne(page, '/mehr')
  const name = 'Buchstaben und Zahlen am Rand'
  const schalter = page.locator('label').filter({ has: page.getByRole('switch', { name }) }).locator('.schaltfeld')
  const lage = () => schalter.evaluate((el) => getComputedStyle(el, '::after').translate)
  expect(await lage()).toBe('24px')
  await schalte(page, name)
  await expect(schalter).not.toHaveAttribute('data-bewegt')
  await expect.poll(lage).toBe('none')
  await schalte(page, name)
  await expect(schalter).not.toHaveAttribute('data-bewegt')
  await expect.poll(lage).toBe('24px')
})

test('Eröffnungen mit Herz stehen gesammelt oben und überstehen das Schließen der App', async ({ page }) => {
  await oeffne(page, '/lernen/eroeffnung/spanisch/1')
  const herz = knopf(page, 'Lieblingseröffnung')
  await expect(herz).toHaveAttribute('aria-pressed', 'false')
  await herz.click()
  await expect(herz).toHaveAttribute('aria-pressed', 'true')
  await wechsle(page, '/lernen/linie/e4_c5')
  await expect(page.getByRole('heading', { name: 'Sizilianische Verteidigung' })).toBeVisible()
  await expect(herz).toHaveAttribute('aria-pressed', 'false')
  await herz.click()

  await page.goto('about:blank')
  await page.goto('./#/lernen/eroeffnungen')
  const lieblinge = page.getByRole('region', { name: 'Deine Lieblinge' })
  await expect(lieblinge.getByRole('link')).toHaveText([/Sizilianische Verteidigung/, /Spanische Partie/])
  // Auch die Taktik zu ihnen steht oben.
  await wechsle(page, '/aufgaben/eroeffnungen')
  await expect(page.locator('a[href*="/aufgaben/e/"]').filter({ hasText: /Sizilianische Verteidigung|Spanische Partie/ })).toHaveCount(2)
  await expect(page.locator('a[href*="/aufgaben/e/"]').first()).toContainText(/Sizilianische Verteidigung|Spanische Partie/)

  await wechsle(page, '/lernen/eroeffnungen')
  await lieblinge.getByRole('link', { name: /^Sizilianische/ }).click()
  await expect(herz).toHaveAttribute('aria-pressed', 'true')
  await herz.click()
  await knopf(page, 'Zurück').click()
  await expect(lieblinge.getByRole('link')).toHaveText([/Spanische Partie/])
})

test('Bis der Plan da ist, steht sein Umriss an derselben Stelle', async ({ page }) => {
  await starte(page)
  await planOeffnen(page)
  const ziel = coach(page).getByRole('region', { name: 'Dein Ziel' })
  const oben = (await ziel.boundingBox())!.y
  await tippe(page, 'e2', 'e4')
  const umriss = page.locator('.umriss')
  await expect(umriss).toBeVisible()
  expect(Math.abs((await umriss.boundingBox())!.y - oben)).toBeLessThan(2)
  await expect(ziel).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.umriss, .uebergabe-raus')).toHaveCount(0)
})

test('Mit „Bewegung reduzieren“ bleibt es ruhig, und alles geht trotzdem', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Schreibt vom Start an alles mit, was sich bewegt. Farben dürfen weich wechseln, nur wandern, wachsen oder endlos pulsieren soll nichts.
  await page.addInitScript(() => {
    const gesehen = new Set<Animation>()
    const bewegt: string[] = []
    const erlaubt = /color|opacity|fill|stroke|filter|offset|easing|composite/i
    const sieh = () => {
      for (const a of document.getAnimations().filter((x) => !gesehen.has(x))) {
        gesehen.add(a)
        const werte = (a.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k)).filter((k) => !erlaubt.test(k))
        const endlos = a.effect!.getComputedTiming().iterations === Infinity
        if (werte.length > 0 || endlos) bewegt.push(a instanceof CSSTransition ? a.transitionProperty : a instanceof CSSAnimation ? a.animationName : 'Skript')
      }
      return bewegt
    }
    for (const art of ['animationstart', 'transitionrun']) document.addEventListener(art, sieh, true)
    Object.assign(window, { sieh })
  })
  const bewegt = () => page.evaluate(() => (window as unknown as { sieh: () => string[] }).sieh())
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await expect(page.locator('.denkpunkt').first()).toBeVisible()
  await anDerReihe(page)
  await knopf(page, 'Menü').click()
  expect(await bewegt()).toEqual([])
  await schalte(page, 'Lernmodus')
  expect(await bewegt()).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const k = (await page.locator('.brett [data-square="b1"]').boundingBox())!
  await page.mouse.move(k.x + k.width / 2, k.y + k.height / 2)
  await page.mouse.down()
  await page.mouse.move(k.x + 4 * k.width, k.y - k.height, { steps: 8 })
  expect(await figurAuf(page, 'b1').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--neigung'))).toBe('')
  await page.mouse.up()

  await wechsle(page, '/lernen/eroeffnung/italienisch')
  await knopf(page, 'Lieblingseröffnung').click()
  await expect(knopf(page, 'Lieblingseröffnung')).toHaveAttribute('aria-pressed', 'true')
  expect(await bewegt()).toEqual([])
  await expect(page.locator('.herz-pegel')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0.5)')
})
