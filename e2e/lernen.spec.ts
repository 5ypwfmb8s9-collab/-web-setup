import { KAPITEL, LEKTIONEN } from '../src/lektionen/daten'
import { anDerReihe, brett, expect, fen, knopf, oeffne, spieleUci, test, tippe } from './hilfe'

test('Lektion: lesen, falscher Zug, Tipp, Lösung, nächste Aufgabe', async ({ page }) => {
  await oeffne(page, '/lernen')
  await page.getByRole('link', { name: /Mit Lektion 1 beginnen/ }).click()
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Lektion' })).toContainText('Das Brett hat 64 Felder')
  await knopf(page, 'Jetzt üben').click()

  const [erste] = LEKTIONEN[0].aufgaben
  await expect(page.getByRole('heading', { name: erste.anweisung })).toBeVisible()
  await anDerReihe(page)
  const stellung = await fen(page)
  await tippe(page, 'a1', 'a4')
  await expect(page.getByRole('status')).toContainText('Versuch es noch einmal.')
  await expect(page.locator('html')).toHaveAttribute('data-ton', 'falsch')
  await expect(brett(page)).toHaveAttribute('data-fen', stellung)

  await knopf(page, 'Tipp').click()
  await expect(page.getByText(erste.hinweis)).toBeVisible()
  await knopf(page, 'Lösung').click()
  await expect(page.locator(`[data-pfeil="${erste.loesungen[0].slice(0, 4)}"]`)).toBeVisible()
  await anDerReihe(page)
  await spieleUci(page, erste.loesungen[0])
  await expect(page.getByRole('status')).toContainText(`Richtig. ${erste.erklaerung}`)

  // Der Fortschritt bleibt auch nach dem Schließen der App.
  await page.goto('/')
  await page.goto('/#/lernen')
  await expect(page.getByRole('link', { name: /^Das Brett und die Felder/ })).toContainText(LEKTIONEN[0].aufgaben.length === 1 ? 'Geschafft' : `1 von ${LEKTIONEN[0].aufgaben.length} Aufgaben gelöst`)
})

for (const kapitel of KAPITEL) {
  test(`Kapitel „${kapitel}“ lässt sich ganz durchspielen`, async ({ page }) => {
    const lektionen = LEKTIONEN.filter((l) => l.kapitel === kapitel)
    await oeffne(page, `/lernen/${lektionen[0].id}`)
    for (const l of lektionen) {
      await expect(page.getByRole('heading', { level: 1, name: l.titel })).toBeVisible()
      await knopf(page, 'Jetzt üben').click()
      for (const [i, a] of l.aufgaben.entries()) {
        await expect(page.getByRole('heading', { level: 2, name: a.anweisung })).toBeVisible()
        await anDerReihe(page)
        await spieleUci(page, a.loesungen[0])
        await expect(page.getByRole('status')).toContainText(a.erklaerung)
        await knopf(page, i + 1 < l.aufgaben.length ? 'Nächste Aufgabe' : l === LEKTIONEN.at(-1) ? 'Zur Übersicht' : 'Nächste Lektion').click()
      }
    }
    await page.goto('/#/lernen')
    await expect(page.getByRole('main')).toContainText(`${lektionen.length} von ${LEKTIONEN.length} geschafft`)
    await expect(page.getByRole('link', { name: /Geschafft$/ })).toHaveCount(lektionen.length)
  })
}
