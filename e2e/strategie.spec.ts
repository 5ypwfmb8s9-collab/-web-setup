import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { ausRoh, planfrageZu, vorzugVon, type Planaufgabe } from '../src/strategie/training'
import { anDerReihe, brett, expect, fen, knopf, oeffne, spieleUci, test, tippe } from './hilfe'

const alle = (JSON.parse(readFileSync(new URL('../src/strategie/stellungen.json', import.meta.url), 'utf8')) as Parameters<typeof ausRoh>[0][]).map(ausRoh)
const nachStellung = new Map(alle.map((a) => [vorzugVon(a).after, a]))
const seite = (page: Page) => page.getByRole('region', { name: 'Strategie', exact: true })

/** Die Aufgabe, die gerade auf dem Brett steht, sobald die Frage zu sehen ist. */
async function aufgabe(page: Page): Promise<Planaufgabe> {
  await expect(page.getByRole('heading', { name: 'Welcher Plan passt hier?' })).toBeVisible()
  // Erst wenn der Seitenwechsel vorbei ist, steht die neue Stellung da. Nur einmal lesen, sonst kann sie sich dazwischen ändern.
  await expect(page.locator('html[data-wechsel]')).toHaveCount(0)
  let gefunden: Planaufgabe | undefined
  await expect.poll(async () => (gefunden = nachStellung.get(await fen(page))) !== undefined).toBe(true)
  return gefunden!
}

test('Plan erkennen, Zug finden und sehen, wohin es geht', async ({ page }) => {
  await oeffne(page, '/aufgaben')
  await page.getByRole('radio', { name: 'Strategie' }).click()
  await page.getByRole('link', { name: /^Figuren entwickeln/ }).click()
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toHaveCount(0)
  const a = await aufgabe(page)
  expect(a.art).toBe('entwicklung')
  // Vor der Antwort lässt sich noch nicht ziehen.
  await expect(page.locator('.brett[data-aktiv]')).toHaveCount(0)

  const frage = planfrageZu(a)!
  await seite(page).getByRole('button', { name: frage.optionen[frage.richtig], exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-ton', 'richtig')
  await expect(page.getByRole('heading', { name: frage.kurs.ziel!.titel })).toBeVisible()
  await expect(seite(page)).toContainText('Finde jetzt einen Zug, der dazu passt.')
  await anDerReihe(page)
  await spieleUci(page, a.varianten[0].pv[0])
  await expect(page.getByRole('heading', { name: 'Plan und Zug gefunden' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-ton', 'geschafft')

  // Danach zeigt der Coach Ziel, beste Züge mit Grund und die Fortsetzung.
  await expect(page.getByRole('region', { name: 'Dein Ziel' })).toContainText(frage.kurs.ziel!.warum)
  await expect(page.getByRole('region', { name: 'Beste Züge' })).toContainText('Bester Zug:')
  const vorher = await fen(page)
  await knopf(page, 'Diese Züge abspielen').click()
  await expect(brett(page)).not.toHaveAttribute('data-fen', vorher)

  await knopf(page, 'Nächste Stellung').click()
  const zweite = await aufgabe(page)
  expect(zweite.id).not.toBe(a.id)
  expect(zweite.art).toBe('entwicklung')

  await knopf(page, 'Zurück').click()
  await expect(page.getByRole('radio', { name: 'Strategie' })).toBeChecked()
  await expect(page.getByRole('link', { name: /^Figuren entwickeln 1 von \d+ geschafft$/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'König sichern', exact: true })).toBeVisible()
})

test('Ohne Stockfish gilt ein unbekannter Zug nicht als falsch', async ({ page, erlaubteMeldungen }) => {
  erlaubteMeldungen.push(/engine\/stockfish/)
  await page.route('**/engine/stockfish.js', (r) => r.abort())
  const a = alle.find((x) => x.art === 'linie')!
  await oeffne(page, `/aufgaben/plan/linie/${a.id}`)
  await aufgabe(page)
  const frage = planfrageZu(a)!
  await seite(page).getByRole('button', { name: frage.optionen[frage.richtig], exact: true }).click()
  await anDerReihe(page)
  const stellung = await fen(page)
  const bekannt = new Set([...a.varianten.map((v) => v.pv[0])])
  const zug = new Chess(stellung).moves({ verbose: true }).find((z) => !bekannt.has(z.lan) && !z.captured)!
  await tippe(page, zug.from, zug.to)
  await expect(seite(page).getByRole('status')).toContainText('gerade nicht prüfen. Versuch es noch einmal.', { timeout: 20_000 })
  await expect(page.locator('.brett [data-symbol-feld]')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-ton', 'falsch')
  await expect(brett(page)).toHaveAttribute('data-fen', stellung)
  await anDerReihe(page)
  // Danach geht es ohne Abzug weiter.
  await spieleUci(page, a.varianten[0].pv[0])
  await expect(page.getByRole('heading', { name: 'Plan und Zug gefunden' })).toBeVisible()
})

test('Falscher Plan und falscher Zug werden erklärt, Tipps führen zur Lösung', async ({ page }) => {
  const a = alle.find((x) => x.art === 'linie')!
  await oeffne(page, `/aufgaben/plan/linie/${a.id}`)
  expect((await aufgabe(page)).id).toBe(a.id)
  const frage = planfrageZu(a)!
  await knopf(page, 'Tipp').click()
  await expect(seite(page).getByRole('status')).toContainText(frage.blick)

  const falsch = frage.richtig === 0 ? 1 : 0
  await seite(page).getByRole('button', { name: frage.optionen[falsch], exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-ton', 'falsch')
  await expect(page.getByRole('heading', { name: frage.kurs.ziel!.titel })).toBeVisible()
  await expect(seite(page)).toContainText(frage.irrtum![falsch])

  // Ein Zug, den die gespeicherten Varianten nicht kennen: Stockfish prüft ihn auf dem Gerät.
  await anDerReihe(page)
  const stellung = await fen(page)
  const spiel = new Chess(stellung)
  const bekannt = new Set(a.varianten.map((v) => v.pv[0]))
  const patzer = spiel.moves({ verbose: true }).find((z) => {
    if (bekannt.has(z.lan) || !'qr'.includes(z.piece) || z.captured) return false
    return new Chess(z.after).moves({ verbose: true }).some((g) => g.to === z.to && g.captured === z.piece && 'pnb'.includes(g.piece))
  })!
  expect(patzer, 'Die Stellung braucht einen Zug, der eine Schwerfigur einstellt').toBeTruthy()
  await tippe(page, patzer.from, patzer.to)
  await expect(seite(page)).toContainText('hilft nicht.', { timeout: 20_000 })
  await expect(seite(page).getByRole('status')).toContainText(`Dein Plan: ${frage.kurs.ziel!.titel}. Versuch es noch einmal.`)
  await expect(brett(page)).toHaveAttribute('data-fen', stellung)

  for (const n of [1, 2, 3]) {
    await page.getByRole('toolbar', { name: 'Strategie' }).getByRole('button', { name: n === 1 ? 'Tipp' : 'Mehr Tipp', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: `Tipp ${n} von 3` })).toBeVisible()
  }
  const zug = a.varianten[0].pv[0]
  await expect(page.locator(`[data-pfeil="${zug.slice(0, 4)}"]`)).toBeVisible()
  await spieleUci(page, zug)
  await expect(page.getByRole('heading', { name: 'Zug gefunden, Plan verwechselt' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Dein Ziel' })).toBeVisible()
})

test('Lösung zeigen, nochmal versuchen und den Plan wechseln', async ({ page }) => {
  await oeffne(page, '/')
  await page.getByRole('link', { name: /^Strategie/ }).click()
  const a = await aufgabe(page)
  const frage = planfrageZu(a)!
  await seite(page).getByRole('button', { name: frage.optionen[frage.richtig], exact: true }).click()
  await knopf(page, 'Lösung').click()
  await expect(page.getByRole('heading', { name: 'So geht der Plan weiter' })).toBeVisible()
  await knopf(page, 'Noch einmal versuchen').click()
  expect((await aufgabe(page)).id).toBe(a.id)

  await page.getByRole('button', { name: /Plan wechseln/ }).click()
  await page.getByRole('dialog', { name: 'Plan wählen' }).getByRole('button', { name: 'König angreifen' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('König angreifen')
  await expect(page).toHaveURL(/\/plan\/angriff\/./)
  expect((await aufgabe(page)).art).toBe('angriff')
  // „Andere“ überspringt die Stellung.
  const adresse = page.url()
  await knopf(page, 'Andere').click()
  await expect(page).not.toHaveURL(adresse)
  expect((await aufgabe(page)).art).toBe('angriff')
})
