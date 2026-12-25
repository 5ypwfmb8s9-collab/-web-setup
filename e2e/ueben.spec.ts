// Eigene Fehler als Aufgaben, Eröffnungen von Anfang an und Weiterspielen aus einer früheren Stellung.
import type { Page } from '@playwright/test'
import { anDerReihe, brett, expect, knopf, oeffne, starte, sucheOeffnen, test, tippe, wechsle, ziehe } from './hilfe'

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
  await page.getByRole('radio', { name: 'Mit Schwarz' }).click()
  await expect(page.getByRole('link', { name: /Sizilianische Verteidigung/ })).toBeVisible()
  await page.getByRole('radio', { name: 'Mit Weiß' }).click()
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
  await expect(page.getByRole('link', { name: /^Londoner System.*1 von \d+$/ })).toBeVisible()
  // Beim nächsten Mal schlägt die App vor, sie zu wiederholen.
  await expect(page.getByRole('link', { name: /Wiederholen.*Londoner System/ })).toHaveAttribute('href', '#/lernen/eroeffnung/london/1')
})

test('Eine neue Partie kann mit einer Eröffnung beginnen, auch mit Schwarz', async ({ page }) => {
  await oeffne(page, '/partie/neu')
  await page.getByRole('radio', { name: 'Schwarz' }).click()
  await page.getByRole('link', { name: /Mit einer Eröffnung beginnen/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grundstellung')
  await expect(page.getByRole('grid', { name: 'Schachbrett, Schwarz unten' })).toBeVisible()
  await knopf(page, 'Zurück').click()
  await expect(page.getByRole('radio', { name: 'Schwarz' })).toBeChecked()
})

test('Von der Grundstellung aus erkunden, üben und gegen Stockfish weiterspielen', async ({ page, isMobile }) => {
  await oeffne(page, '/lernen/eroeffnungen')
  await page.getByRole('link', { name: /^Selbst ausprobieren/ }).click()
  const kopf = page.getByRole('heading', { level: 1 })
  const seite = page.getByRole('region', { name: 'Eröffnung' })
  await expect(kopf).toHaveText('Grundstellung')

  // Mit einem Tipp in die Liste und mit einem Zug auf dem Brett.
  await seite.getByRole('button', { name: /Königsbauernspiel/ }).click()
  await expect(kopf).toHaveText('Königsbauernspiel')
  await tippe(page, 'c7', 'c5')
  await expect(kopf).toHaveText('Sizilianische Verteidigung')
  await expect(seite).toContainText('So geht es für Weiß meistens weiter')
  await ziehe(page, 'e4', 'e6', isMobile)
  await expect(page.getByRole('alert')).toBeVisible()

  // Zurückblättern behält die Züge.
  await knopf(page, 'Einen Zug zurückblättern').click()
  await expect(kopf).toHaveText('Königsbauernspiel')
  await knopf(page, 'Einen Zug weiter').click()
  await expect(kopf).toHaveText('Sizilianische Verteidigung')
  const stellung = await brett(page).getAttribute('data-fen')

  // Nach dem Üben geht es genau hier weiter, auch wenn man dazwischen neu lädt.
  await knopf(page, 'Üben').click()
  await expect(seite).toContainText('Deine Idee:')
  await knopf(page, 'Zurück').click()
  await expect(brett(page)).toHaveAttribute('data-fen', stellung!)
  await page.reload()
  await expect(kopf).toHaveText('Sizilianische Verteidigung')

  await knopf(page, 'Spielen').click()
  await page.getByRole('radio', { name: 'Du spielst Schwarz' }).click()
  await knopf(page, 'Partie starten').click()
  const zuege = page.getByRole('group', { name: 'Züge der Partie' })
  await expect(zuege.getByRole('button', { name: /^Zug 1, Schwarz: Bauer nach c5/ })).toBeVisible()
  // Weiß ist am Zug, also fängt Stockfish an.
  await expect(zuege.getByRole('button', { name: /^Zug 2, Weiß/ })).toBeVisible({ timeout: 20_000 })
  await anDerReihe(page)
})

test('Eröffnungen nach Namen und nach Zügen suchen', async ({ page }) => {
  await oeffne(page, '/lernen/eroeffnungen')
  const suche = await sucheOeffnen(page)
  // Auf der Übersicht stehen die Kurse zuerst, auch wenn nur eine ihrer Varianten passt.
  await suche.fill('leningrad')
  await expect(page.getByRole('link', { name: /Holländische Verteidigung/ }).first()).toHaveAttribute('href', /^#\/lernen\/eroeffnung\/hollaendisch\/\d$/)
  await wechsle(page, '/lernen/verzeichnis')
  await sucheOeffnen(page)
  await suche.fill('ruy lopez')
  await expect(page.getByRole('link', { name: /^Spanische Partie/ }).first()).toBeVisible()
  await suche.fill('gibt es nicht')
  await expect(page.getByRole('status')).toContainText('Nichts gefunden')
  await suche.fill('1. e4 e5 2. Sf3 f6')
  await page.getByRole('link', { name: /Damiano/ }).first().click()
  // Damiano ist riskant. Deshalb lernt man, wie Weiß das ausnutzt, und die App sagt es dazu.
  await expect(page.getByText('Damiano-Verteidigung, mit Weiß')).toBeVisible()
  await expect(page.getByText(/Stockfish sieht Schwarz hier etwa \d,\d Bauern im Nachteil/)).toBeVisible()
  // Zurück ist die Suche noch offen, und der Text steht darin.
  await knopf(page, 'Zurück').click()
  await expect(suche).toHaveValue('1. e4 e5 2. Sf3 f6')
  await knopf(page, 'Suche leeren').click()
  await page.getByRole('radio', { name: '1. d4' }).click()
  await page.getByRole('link', { name: /^Holländische Verteidigung/ }).click()
  await expect(page.getByRole('link', { name: /^Staunton-Gambit/ }).first()).toBeVisible()
})
