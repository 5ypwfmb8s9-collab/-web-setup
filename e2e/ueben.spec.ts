// Eigene Fehler als Aufgaben, Eröffnungen von Anfang an und Weiterspielen aus einer früheren Stellung.
import type { Page } from '@playwright/test'
import { anDerReihe, brett, expect, knopf, oeffne, starte, test, tippe, wechsle } from './hilfe'

const amZug = (page: Page, zug: number) => expect(brett(page)).toHaveAttribute('data-fen', new RegExp(` w .* ${zug}$`), { timeout: 20_000 })

test('Ein Fehler gegen Stockfish wird zur eigenen Aufgabe', async ({ page }) => {
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await amZug(page, 2)
  const vorher = await brett(page).getAttribute('data-fen')
  await tippe(page, 'f1', 'a6')
  await expect(page.locator('[data-symbol-feld="a6"], [data-symbol="patzer"]').first()).toBeVisible({ timeout: 20_000 })
  await anDerReihe(page)

  // Zurückblättern und von dort weiterspielen.
  await knopf(page, 'Einen Zug zurückblättern').click()
  await knopf(page, 'Einen Zug zurückblättern').click()
  await expect(brett(page)).toHaveAttribute('data-fen', vorher!)
  await knopf(page, 'Ab hier weiterspielen').click()
  await expect(knopf(page, 'Ab hier weiterspielen')).toHaveCount(0)
  await tippe(page, 'g1', 'f3')
  await amZug(page, 3)

  await wechsle(page, '/aufgaben/meine')
  await expect(page.getByText('Heute eine Stellung')).toBeVisible()
  await expect(page.getByRole('link', { name: /Material verloren/ })).toBeVisible()
  await knopf(page, 'Jetzt üben').click()
  await expect(brett(page)).toHaveAttribute('data-fen', vorher!)
  await tippe(page, 'f1', 'a6')
  await expect(page.getByText('Genau diesen Zug hast du in der Partie gespielt')).toBeVisible()
  await expect(brett(page)).toHaveAttribute('data-fen', vorher!)
  await knopf(page, 'Beenden').click()
  await expect(page.getByText('Für heute fertig')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Für heute fertig')).toBeVisible()
})

test('Eine Eröffnung lernen und aus dem Kopf spielen', async ({ page }) => {
  await oeffne(page, '/lernen/eroeffnungen')
  await expect(page.getByRole('link', { name: /Sizilianische Verteidigung/ })).toBeVisible()
  await page.getByRole('link', { name: /Londoner System/ }).click()
  await wechsle(page, '/lernen/eroeffnung/london/1')
  const seite = page.getByRole('region', { name: 'Eröffnung' })
  const ich = [['d2', 'd4'], ['g1', 'f3'], ['c1', 'f4']]
  await expect(seite).toContainText('Spiel d4.')
  for (const [i, [von, nach]] of ich.entries()) {
    await tippe(page, von, nach)
    if (i < 2) await knopf(page, 'Antwort des Gegners').click()
  }
  await expect(seite).toContainText('So geht die Variante.')
  await knopf(page, 'Aus dem Kopf spielen').click()

  // Ein anderer guter Zug wird mit Namen erkannt, zählt hier aber nicht.
  await tippe(page, 'e2', 'e4')
  await expect(seite).toContainText('wird auch gespielt')
  await knopf(page, 'Mit Pfeilen').click()
  await knopf(page, 'Aus dem Kopf').click()
  for (const [i, [von, nach]] of ich.entries()) {
    await amZug(page, i + 1)
    await tippe(page, von, nach)
  }
  await expect(seite).toContainText('Aus dem Kopf gespielt.')
  await wechsle(page, '/lernen/eroeffnungen')
  await expect(page.getByLabel('1 von 2 Varianten gelernt')).toBeVisible()
})
