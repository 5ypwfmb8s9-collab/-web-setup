import { expect, type Page } from '@playwright/test'
import { anDerReihe, aufgabeAufDemBrett, knopf, loese, oeffne, spieleFalsch, test, ueberbreite } from './hilfe'

const sterne = (page: Page, n: number) => expect(page.getByRole('img', { name: `${n} von 3 Sternen` })).toBeVisible()
const aufgabe = (page: Page, text: string) => expect(page.getByText(text, { exact: true })).toBeVisible()
async function loeseEine(page: Page, dann: string) {
  await loese(page, await aufgabeAufDemBrett(page))
  await knopf(page, dann).click()
}

test('Ein Level schaffen: ein Fehler kostet einen Stern, danach zieht die Figur weiter', async ({ page }) => {
  await oeffne(page, '/')
  await page.getByRole('link', { name: 'Level', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Mattwiese' })).toBeInViewport()
  expect(await ueberbreite(page)).toBe(0)
  await page.getByRole('button', { name: 'Level 1, hier bist du' }).click()
  await expect(page.getByRole('dialog', { name: 'Level 1' })).toContainText('Matt in 1')
  await knopf(page, 'Los geht’s').click()

  await aufgabe(page, 'Aufgabe 1 von 3')
  await sterne(page, 3)
  await spieleFalsch(page, await aufgabeAufDemBrett(page))
  await sterne(page, 2)
  await loeseEine(page, 'Nächste Aufgabe')
  await aufgabe(page, 'Aufgabe 2 von 3')
  await loeseEine(page, 'Nächste Aufgabe')
  await loeseEine(page, 'Level abschließen')
  await expect(page.getByRole('heading', { name: 'Level 1 geschafft' })).toBeVisible()
  await sterne(page, 2)
  await knopf(page, 'Nächstes Level').click()

  // Die Figur zieht ein Feld weiter, dann stellt sich das nächste Level vor.
  await expect(page.getByRole('dialog', { name: 'Level 2' })).toBeVisible()
  await knopf(page, 'Schließen').click()
  await expect(page.getByRole('button', { name: 'Level 1, 2 von 3 Sternen' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Level 2, hier bist du' })).toBeInViewport()

  // Dasselbe Level noch einmal, ohne Fehler: Jetzt sind es drei Sterne.
  await page.getByRole('button', { name: 'Level 1, 2 von 3 Sternen' }).click()
  await knopf(page, 'Noch einmal spielen').click()
  await loeseEine(page, 'Nächste Aufgabe')
  await loeseEine(page, 'Nächste Aufgabe')
  await loeseEine(page, 'Level abschließen')
  await sterne(page, 3)
  await knopf(page, 'Weiter').click()
  await expect(page.getByRole('button', { name: 'Level 1, 3 von 3 Sternen' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Level 2, hier bist du' })).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Level 1, 3 von 3 Sternen' })).toBeVisible()
  // Zurück führt von der Karte zur Startseite und nicht noch einmal auf die Karte.
  await page.goBack()
  await expect(page.getByRole('link', { name: /^Level 2.*Mattwiese.*Weiter$/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tagesziel: Dein Bauer ist heute zur Dame geworden' })).toBeVisible()
})

test('Sind alle Sterne weg, kommt die Lösung, und das Level beginnt von vorn', async ({ page }) => {
  await oeffne(page, '/level/1')
  const r = await aufgabeAufDemBrett(page)
  for (const rest of [2, 1, 0]) {
    await spieleFalsch(page, r)
    await sterne(page, rest)
  }
  await expect(page.getByRole('heading', { name: 'Das war die Lösung' })).toBeVisible()
  await expect(page.getByText('Alle drei Sterne sind weg.')).toBeVisible()
  await knopf(page, 'Level von vorn').click()
  await sterne(page, 3)
  await aufgabe(page, 'Aufgabe 1 von 3')
  expect((await aufgabeAufDemBrett(page)).id).toBe(r.id)
})

test('Mitten im Level schließen: Es geht mit derselben Aufgabe und denselben Sternen weiter', async ({ page, context }) => {
  await oeffne(page, '/level/1')
  await aufgabeAufDemBrett(page)
  await knopf(page, 'Tipp für einen Stern').click()
  await sterne(page, 2)
  // Bezahlt ist bezahlt, auch nach dem Neuladen.
  await page.reload()
  await anDerReihe(page)
  await knopf(page, 'Tipp').click()
  await expect(page.getByText('Tipp 1 von 3:')).toBeVisible()
  await sterne(page, 2)
  await loese(page, await aufgabeAufDemBrett(page))
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  await page.close()
  const neu = await context.newPage()
  // Ein anderes Level dazwischen ändert daran nichts.
  await neu.goto('./#/level/10')
  await spieleFalsch(neu, await aufgabeAufDemBrett(neu))
  await sterne(neu, 2)
  await neu.goto('./#/level')
  await neu.getByRole('button', { name: 'Level 1, hier bist du' }).click()
  await knopf(neu, 'Weiter bei Aufgabe 2').click()
  await aufgabe(neu, 'Aufgabe 2 von 3')
  await sterne(neu, 2)
})

test('Geschlossene Level bleiben zu, die Prüfung öffnet alles davor', async ({ page }) => {
  await oeffne(page, '/level/47')
  await expect(page).toHaveURL(/#\/level$/)
  await page.getByRole('button', { name: 'Level 5, noch geschlossen' }).click()
  await expect(page.getByRole('dialog')).toContainText('Dieses Level öffnet sich, sobald du Level 4 geschafft hast.')
  // Je nach Scrollstand schwebt hinter dem Blatt noch ein Knopf mit demselben Namen.
  await page.getByRole('dialog').getByRole('button', { name: 'Zu Level 1', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Level 1' })).toBeVisible()
  await knopf(page, 'Schließen').click()
  await page.getByRole('button', { name: 'Level 10, Prüfung, offen' }).click()
  await knopf(page, 'Los geht’s').click()
  for (let i = 1; i < 5; i++) await loeseEine(page, 'Nächste Aufgabe')
  await loeseEine(page, 'Level abschließen')
  await expect(page.getByRole('heading', { name: 'Prüfung bestanden' })).toBeVisible()
  await sterne(page, 3)
  await knopf(page, 'Zur Karte').click()
  await expect(page.getByRole('button', { name: 'Level 5, offen' })).toBeAttached()
  await expect(page.getByRole('button', { name: 'Level 11, hier bist du' })).toBeInViewport()
})
