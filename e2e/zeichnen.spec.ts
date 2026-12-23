import type { Page } from '@playwright/test'
import { anDerReihe, brett, expect, feld, fen, figurAuf, knopf, oeffne, setzeFort, starte, test, tippe, ziehe } from './hilfe'

const strich = (page: Page, felder: string) => page.locator(`.brett [data-strich="${felder}"]`)
const gemalt = (page: Page, name: string) => feld(page, name).locator('[data-gezeichnet]')

async function rechtsZiehen(page: Page, von: string, nach: string): Promise<void> {
  await feld(page, von).hover()
  await page.mouse.down({ button: 'right' })
  await feld(page, nach).hover()
  await page.mouse.up({ button: 'right' })
}

test('Zeichnen mit der Maus: rechte Taste, Farben mit Umschalt, Alt und Strg, Linksklick räumt auf', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Am Handy gibt es keine rechte Maustaste.')
  await starte(page)
  await rechtsZiehen(page, 'e2', 'e4')
  await expect(strich(page, 'e2e4')).toHaveAttribute('data-farbe', 'orange')
  await rechtsZiehen(page, 'g1', 'f3')
  await expect(page.locator('.brett [data-strich]')).toHaveCount(2)
  // Derselbe Pfeil noch einmal nimmt ihn weg.
  await rechtsZiehen(page, 'e2', 'e4')
  await expect(strich(page, 'e2e4')).toHaveCount(0)

  await feld(page, 'd5').click({ button: 'right' })
  await expect(gemalt(page, 'd5')).toHaveAttribute('data-gezeichnet', 'rot')
  for (const [taste, pfeil, flaeche] of [['Shift', 'gruen', 'gruen'], ['Alt', 'blau', 'blau'], ['Control', 'rot', 'orange']]) {
    await page.keyboard.down(taste)
    await rechtsZiehen(page, 'a1', 'a5')
    await expect(strich(page, 'a1a5')).toHaveAttribute('data-farbe', pfeil)
    await feld(page, 'h5').click({ button: 'right' })
    await expect(gemalt(page, 'h5')).toHaveAttribute('data-gezeichnet', flaeche)
    await page.keyboard.up(taste)
  }

  // Ein Linksklick löscht alles, auch auf einem leeren Feld.
  await feld(page, 'e5').click()
  await expect(page.locator('.brett [data-strich], .brett [data-gezeichnet]')).toHaveCount(0)

  // Die rechte Taste bricht einen angefangenen Zug ab.
  const vorher = await fen(page)
  await feld(page, 'e2').hover()
  await page.mouse.down()
  await feld(page, 'e4').hover()
  await page.mouse.down({ button: 'right' })
  await page.mouse.up({ button: 'right' })
  await page.mouse.up()
  expect(await fen(page)).toBe(vorher)
  await expect(figurAuf(page, 'e2')).toBeVisible()

  // Mit dem nächsten Zug ist die Zeichnung weg.
  await rechtsZiehen(page, 'd2', 'd4')
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await expect(page.locator('.brett [data-strich]')).toHaveCount(0)
})

test('Zeichnen mit dem Stift: Wischen, Tippen, Farbe, zurücknehmen und löschen', async ({ page, isMobile }) => {
  await starte(page)
  const vorher = await fen(page)
  await knopf(page, 'Zeichnen').click()
  const leiste = page.getByRole('toolbar', { name: 'Zeichnen' })
  await expect(leiste).toBeInViewport({ ratio: 1 })
  // Über einer Figur begonnen entsteht trotzdem ein Pfeil und kein Zug.
  await ziehe(page, 'e2', 'e4', isMobile)
  await expect(strich(page, 'e2e4')).toHaveAttribute('data-farbe', 'orange')
  expect(await fen(page)).toBe(vorher)
  await leiste.getByRole('radio', { name: 'Blau' }).click()
  await feld(page, 'f7').click()
  await expect(gemalt(page, 'f7')).toHaveAttribute('data-gezeichnet', 'blau')
  await ziehe(page, 'b1', 'c3', isMobile)
  await expect(strich(page, 'b1c3')).toHaveAttribute('data-farbe', 'blau')

  await knopf(page, 'Letzten Strich zurücknehmen').click()
  await expect(strich(page, 'b1c3')).toHaveCount(0)
  await expect(gemalt(page, 'f7')).toHaveCount(1)
  await knopf(page, 'Zeichnung löschen').click()
  await expect(page.locator('.brett [data-strich], .brett [data-gezeichnet]')).toHaveCount(0)
  await knopf(page, 'Letzten Strich zurücknehmen').click()
  await expect(strich(page, 'e2e4')).toBeVisible()

  // Nach „Fertig“ bleibt die Zeichnung stehen, bis man wieder zieht.
  await knopf(page, 'Fertig').click()
  await expect(page.getByRole('toolbar', { name: 'Partie' })).toBeVisible()
  await expect(strich(page, 'e2e4')).toBeVisible()
  await ziehe(page, 'e2', 'e4', isMobile)
  await expect(figurAuf(page, 'e4')).toHaveAttribute('data-art', 'wp')
  await expect(page.locator('.brett [data-strich]')).toHaveCount(0)
})

test('Gezeichnet wird auch in alten Stellungen, ohne dass die Ansicht springt', async ({ page, isMobile }) => {
  await setzeFort(page, 'e2e4 e7e5 g1f3 b8c6')
  await knopf(page, 'Einen Zug zurückblättern').click()
  const alt = await fen(page)
  await knopf(page, 'Zeichnen').click()
  await ziehe(page, 'f3', 'e5', isMobile)
  await expect(strich(page, 'f3e5')).toBeVisible()
  await expect(brett(page)).toHaveAttribute('data-fen', alt)
  await knopf(page, 'Fertig').click()
  // Gewöhnliches Antippen führt weiter zurück zur Partie.
  await feld(page, 'e4').click()
  await expect(figurAuf(page, 'c6')).toBeVisible()
})

test('Stift auch bei Aufgaben, Lektionen und in der Analyse', async ({ page, isMobile }) => {
  await oeffne(page, '/aufgaben/tag')
  await anDerReihe(page)
  await knopf(page, 'Zeichnen').click()
  await ziehe(page, 'a4', 'h4', isMobile)
  await expect(page.locator('.brett [data-strich]')).toHaveCount(1)

  await oeffne(page, '/lernen/1')
  await knopf(page, 'Jetzt üben').click()
  await knopf(page, 'Zeichnen').click()
  await ziehe(page, 'a4', 'h4', isMobile)
  await expect(page.locator('.brett [data-strich]')).toHaveCount(1)

  const partie = { id: 'kurz', datum: '2026-12-20T18:00:00.000Z', stufe: 'Leicht', farbe: 'w' as const, ergebnis: 'niederlage' as const, text: 'Du hast aufgegeben.', uci: ['e2e4', 'e7e5'], pgn: '1. e4 e5 0-1' }
  await oeffne(page, '/analyse/kurz', { partien: [partie] })
  await knopf(page, 'Zeichnen').click()
  await ziehe(page, 'a4', 'h4', isMobile)
  await expect(page.locator('.brett [data-strich]')).toHaveCount(1)
  await knopf(page, 'Fertig').click()
  await knopf(page, 'Drehen').click()
  await expect(page.getByRole('grid', { name: 'Schachbrett, Schwarz unten' })).toBeVisible()
})
