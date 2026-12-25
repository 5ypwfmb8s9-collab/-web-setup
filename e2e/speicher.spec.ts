// Fortschritt muss das Schließen der App überstehen, auch wenn die Datenbank des Browsers streikt.
import { readFileSync } from 'node:fs'
import { expect, figurAuf, knopf, loese, aufgabeAufDemBrett, anDerReihe, oeffne, starte, test, tippe, wechsle } from './hilfe'

test('Nach dem Schließen und Öffnen sind Übung, Wertung und laufende Partie noch da', async ({ page, context }) => {
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await wechsle(page, '/aufgaben/t/fork')
  await loese(page, await aufgabeAufDemBrett(page))
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  // Sofort zu, ohne der App Zeit zum Aufräumen zu geben.
  await page.close()
  const neu = await context.newPage()
  await neu.goto('./')
  await expect(neu.getByRole('link', { name: 'Tagesziel: Noch 5 Übungen bis zur Dame' })).toBeVisible()
  await expect(neu.getByRole('link', { name: /Partie gegen Stufe 1/ })).toBeVisible()
  await neu.goto('./#/partie')
  await expect(figurAuf(neu, 'e4')).toBeVisible()
})

test('Reißt die Verbindung zur Datenbank im Hintergrund ab, geht trotzdem nichts verloren', async ({ page }) => {
  await page.addInitScript(() => {
    const oeffnen = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (...a) {
      const r = oeffnen.apply(this, a)
      r.addEventListener('success', () => ((window as unknown as { verbindung: IDBDatabase }).verbindung = r.result))
      return r
    }
  })
  await oeffne(page, '/aufgaben/t/fork')
  await anDerReihe(page)
  await page.evaluate(() => (window as unknown as { verbindung: IDBDatabase }).verbindung.close())
  await loese(page, await aufgabeAufDemBrett(page))
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  // Die Kopie wird geleert. Was jetzt noch da ist, steht wirklich in der Datenbank.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('zentrum:offen:')).length)).toBe(0)
  await page.evaluate(() => localStorage.clear())
  await page.goto('about:blank')
  await page.goto('./')
  await expect(page.getByRole('link', { name: 'Tagesziel: Noch 5 Übungen bis zur Dame' })).toBeVisible()
})

test('Fortschritt lässt sich als Datei speichern und woanders einspielen', async ({ page, browser, baseURL }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined }) })
  await oeffne(page, '/mehr', {
    einstellungen: { lektionen: ['1:0', '2:0'] as never, lieblinge: ['k:italienisch'] },
    aktivitaeten: [{ zeit: new Date().toISOString(), typ: 'taktik', thema: 'fork', richtig: true, raetselId: 'x1' }],
  })
  await page.getByRole('link', { name: /^Fortschritt mitnehmen/ }).click()
  const [datei] = await Promise.all([page.waitForEvent('download'), knopf(page, 'Datei speichern').click()])
  expect(datei.suggestedFilename()).toMatch(/^zentrum-sicherung-\d{4}-\d\d-\d\d\.json$/)
  await expect(page.getByRole('status')).toHaveText('Die Datei ist gespeichert.')
  const inhalt = readFileSync(await datei.path())

  const anderes = await browser.newContext({ baseURL })
  const dort = await anderes.newPage()
  await dort.goto('./#/mehr/sicherung')
  const wahl = dort.getByLabel('Datei mit deinem Fortschritt')
  await wahl.setInputFiles({ name: 'urlaub.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') })
  await expect(dort.getByRole('status')).toContainText('Diese Datei stammt nicht von Zentrum.')
  await wahl.setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: inhalt })
  await expect(dort.getByRole('status')).toHaveText('Eingespielt. Neu dazugekommen: 1 Übung, 2 Lektionsaufgaben.')
  await dort.goto('./#/')
  await expect(dort.getByRole('link', { name: 'Tagesziel: Noch 5 Übungen bis zur Dame' })).toBeVisible()
  await dort.goto('./#/lernen/eroeffnungen')
  await expect(dort.getByRole('region', { name: 'Deine Lieblinge' }).getByRole('link', { name: /^Italienische Partie/ })).toBeVisible()
  await anderes.close()
})

test('Hängt die Datenbank beim Start, geht es mit der Kopie los und der Rest kommt nach', async ({ page }) => {
  await oeffne(page, '/', {
    aktivitaeten: [{ zeit: new Date().toISOString(), typ: 'taktik', thema: 'fork', richtig: true, raetselId: 'x1' }],
  })
  await expect(page.getByRole('link', { name: 'Tagesziel: Noch 5 Übungen bis zur Dame' })).toBeVisible()
  await page.addInitScript(() => {
    const oeffnen = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (...a) {
      return (window as unknown as { wach?: boolean }).wach ? oeffnen.apply(this, a) : (new EventTarget() as IDBOpenDBRequest)
    }
  })
  await page.reload()
  const hinweis = page.getByRole('status').filter({ hasText: 'Dein gespeicherter Fortschritt wird noch geladen' })
  await expect(hinweis).toBeVisible()
  await page.evaluate(() => ((window as unknown as { wach: boolean }).wach = true))
  await expect(page.getByRole('link', { name: 'Tagesziel: Noch 5 Übungen bis zur Dame' })).toBeVisible({ timeout: 15_000 })
  await expect(hinweis).toBeHidden()
})
