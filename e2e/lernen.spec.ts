import { spieleNach } from '../src/aufbau/aufgabe'
import { FRAGEN } from '../src/aufbau/denkfolge'
import { KAPITEL, LEKTIONEN, type Lektion } from '../src/lektionen/daten'
import { anDerReihe, brett, expect, fen, knopf, oeffne, spieleUci, test, tippe } from './hilfe'

/** So oft geht es weiter, bis die Aufgaben kommen. Eine Lektion mit echter Partie liest man Seite für Seite. */
const blaettern = (l: Lektion) => (l.weg ? l.weg.schritte.length + 2 : 0)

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
      for (let s = 0; s < blaettern(l); s++) await knopf(page, 'Weiter').click()
      await knopf(page, 'Jetzt üben').click()
      for (const [i, a] of l.aufgaben.entries()) {
        await expect(page.getByRole('heading', { level: 2, name: a.anweisung })).toBeVisible()
        await anDerReihe(page)
        await spieleUci(page, a.loesungen[0])
        await expect(page.getByRole('status')).toContainText(a.erklaerung)
        await knopf(page, i + 1 < l.aufgaben.length ? 'Nächste Aufgabe' : l.danach?.text ?? (l === LEKTIONEN.at(-1) ? 'Zur Übersicht' : 'Nächste Lektion')).click()
      }
    }
    await page.goto('/#/lernen')
    await expect(page.getByRole('main')).toContainText(`${lektionen.length} von ${LEKTIONEN.length} geschafft`)
    await expect(page.getByRole('link', { name: /Geschafft$/ })).toHaveCount(lektionen.length)
  })
}

test('Lektion 21 zeigt an einer echten Partie, wie der Angriff entsteht, und führt zu „Matt aufbauen“', async ({ page }) => {
  const l = LEKTIONEN[20]
  const weg = l.weg!
  await oeffne(page, '/lernen/21')
  const text = page.getByRole('region', { name: 'Lektion' })
  await expect(text).toContainText(weg.text)
  await expect(brett(page)).toHaveAttribute('data-fen', weg.fen)
  let stand = weg.fen
  for (const s of weg.schritte) {
    await knopf(page, 'Weiter').click()
    await expect(text.getByRole('heading', { name: s.titel })).toBeVisible()
    await expect(text).toContainText(s.text)
    stand = spieleNach(stand, s.zuege).at(-1)!.after
    await expect(brett(page)).toHaveAttribute('data-fen', stand)
    await expect(page.locator('[data-pfeil]')).toHaveCount(s.pfeile?.length ?? 0)
  }

  // Die fünf Fragen stehen in der Stellung vor dem letzten Zug, und jede zeigt ihre Felder.
  await knopf(page, 'Weiter').click()
  await expect(brett(page)).toHaveAttribute('data-fen', spieleNach(weg.fen, weg.schritte.flatMap((s) => s.zuege)).at(-1)!.before)
  for (const frage of FRAGEN) {
    const zeile = text.getByRole('button', { name: frage })
    await zeile.click()
    await expect(zeile).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(page.locator(`[data-pfeil="${weg.antwort}"]`)).toBeVisible()
  await knopf(page, 'Vorige Seite').click()
  await expect(text).toContainText(weg.schritte.at(-1)!.text)

  await knopf(page, 'Weiter').click()
  await knopf(page, 'Weiter').click()
  await expect(text).toContainText('Auf dem Brett:')
  await knopf(page, 'Jetzt üben').click()
  for (const [i, a] of l.aufgaben.entries()) {
    await expect(page.getByRole('heading', { level: 2, name: a.anweisung })).toBeVisible()
    await anDerReihe(page)
    await spieleUci(page, a.loesungen[0])
    await expect(page.getByRole('status')).toContainText(a.erklaerung)
    if (i === 0) {
      // Wer mittendrin aufhört, landet beim nächsten Mal gleich auf der letzten Seite.
      await page.reload()
      await expect(text).toContainText('Auf dem Brett:')
      await knopf(page, 'Weiter üben').click()
    } else if (i + 1 < l.aufgaben.length) await knopf(page, 'Nächste Aufgabe').click()
  }
  await knopf(page, l.danach!.text).click()
  await expect(page).toHaveURL(/#\/aufgaben\/aufbau\/a\w+\/feld\/1$/, { timeout: 15_000 })
})
