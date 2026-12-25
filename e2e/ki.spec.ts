// Die Erklärungen von Claude, geprüft mit der nachgestellten Schnittstelle aus claude.ts:
// Was sendet die App, und wie geht sie mit guten, falschen und ausbleibenden Antworten um?
import type { Page } from '@playwright/test'
import { GUT, SCHLUESSEL, stelleNach } from './claude'
import { aufgabeAufDemBrett, anDerReihe, coach, expect, halte, knopf, loese, oeffne, schalte, starte, test, tippe, wechsle } from './hilfe'

const eingerichtet = (automatisch = true) => ({ einstellungen: { ki: { schluessel: SCHLUESSEL, automatisch } } })
const stand = (page: Page) => coach(page).locator('[data-ki]')

test('Ohne Schlüssel: volle Erklärung vom eigenen Coach und keine Anfrage an Claude', async ({ page }) => {
  const claude = await stelleNach(page)
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await expect(coach(page)).toContainText('besetzt das Zentrum')
  // Der eigene Coach reicht aus. Der kostenpflichtige Zusatz drängt sich nicht auf, ist aber in den Einstellungen zu finden.
  await expect(page.getByText(/Claude/)).toHaveCount(0)
  await wechsle(page, '/mehr')
  await page.getByRole('link', { name: /Erklärungen von Claude/ }).click()
  await expect(page.getByRole('heading', { name: 'Erklärungen von Claude' })).toBeVisible()
  expect(claude.anfragen).toHaveLength(0)
})

test('Schlüssel eingeben: Tippfehler bleiben auf dem Gerät, falsche werden abgelehnt, richtige gespeichert', async ({ page, isMobile, erlaubteMeldungen }) => {
  erlaubteMeldungen.push(/status of 401/)
  const claude = await stelleNach(page, '401')
  await oeffne(page, '/mehr/ki')
  const eingabe = page.getByLabel('API-Schlüssel')
  await eingabe.fill('mein-passwort')
  await knopf(page, 'Schlüssel prüfen und speichern').click()
  await expect(page.getByRole('alert')).toContainText('Er beginnt mit „sk-ant-“.')
  expect(claude.anfragen).toHaveLength(0)

  await eingabe.fill(SCHLUESSEL)
  await knopf(page, 'Schlüssel prüfen und speichern').click()
  await expect(page.getByRole('alert')).toContainText('Anthropic kennt diesen Schlüssel nicht.')

  claude.art = 'gut'
  await knopf(page, 'Schlüssel prüfen und speichern').click()
  await expect(page.getByText('Eingerichtet')).toBeVisible()
  await expect(page.getByText(`Schlüssel endet auf ${SCHLUESSEL.slice(-4)}`)).toBeVisible()
  await expect(page.locator('body')).not.toContainText(SCHLUESSEL)
  // Beide Prüfungen fragen nur das Modell ab. Das kostet nichts.
  expect(claude.anfragen.map((a) => `${a.method()} ${new URL(a.url()).pathname}`)).toEqual(Array(2).fill('GET /v1/models/claude-opus-5-6'))
  expect((await claude.anfragen[1].allHeaders()).authorization).toBe(`Bearer ${SCHLUESSEL}`)

  await page.reload()
  await expect(page.getByText('Eingerichtet')).toBeVisible()
  // Ein Tippen allein entfernt nichts.
  await knopf(page, 'Entfernen').click()
  await expect(page.getByText('Halten oder erneut tippen')).toBeVisible()
  await halte(page, knopf(page, 'Entfernen'), isMobile)
  await expect(eingabe).toBeVisible()
})

test('Claude erklärt den Zug und den Plan, gesendet werden nur Schachdaten', async ({ page }) => {
  const claude = await stelleNach(page)
  await starte(page, {}, eingerichtet())
  await tippe(page, 'e2', 'e4')
  await expect(coach(page)).toContainText(GUT, { timeout: 20_000 })
  await expect(coach(page)).toContainText('Der Gegner will dir die Mitte nicht überlassen.', { timeout: 20_000 })
  await expect(stand(page)).toHaveText('Erklärt von Claude, berechnet von Stockfish')

  await page.getByRole('radio', { name: 'Dein Plan' }).click()
  await expect(coach(page)).toContainText('Bring deine Leichtfiguren ins Spiel und rochiere bald.', { timeout: 20_000 })

  const koerper = JSON.parse(claude.anfragen[0].postData()!)
  expect(koerper).toMatchObject({ model: 'claude-opus-5-6', stream: true, fallbacks: 'default', output_config: { effort: 'low', format: { type: 'json_schema' } } })
  expect(koerper).not.toHaveProperty('metadata')
  expect(koerper.messages).toHaveLength(1)
  expect(koerper.messages[0].content).toContain('Gespielter Zug: e4')
  expect(typeof koerper.messages[0].content).toBe('string')

  // Die Kosten kommen aus den Zahlen der API: je Text 1000 Tokens hinein und 500 heraus.
  await page.goto('/#/mehr/ki')
  await expect(page.getByText(/^Bisher \d+ Texte für etwa 0,0\d \$\./)).toBeVisible()
})

test('Eine falsche Behauptung von Claude erscheint nie, der eigene Text bleibt stehen', async ({ page }) => {
  await stelleNach(page, 'falsch')
  await starte(page, {}, eingerichtet())
  // Hält fest, ob der falsche Satz auch nur kurz zu sehen war.
  await page.evaluate(() => {
    const w = window as unknown as { gesehen: boolean }
    w.gesehen = false
    new MutationObserver(() => { if (document.body.innerText.includes('h9')) w.gesehen = true }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await tippe(page, 'e2', 'e4')
  await expect(stand(page)).toHaveText('Erklärt von Claude. Was nicht zur Stellung passte, wurde ersetzt.', { timeout: 20_000 })
  await expect(coach(page)).toContainText('besetzt das Zentrum')
  expect(await page.evaluate(() => (window as unknown as { gesehen: boolean }).gesehen)).toBe(false)
})

test('Automatik aus: Claude schreibt erst auf Knopfdruck', async ({ page }) => {
  const claude = await stelleNach(page)
  await starte(page, {}, eingerichtet())
  await page.goto('/#/mehr/ki')
  await schalte(page, 'Automatisch erklären')
  await page.goto('/#/partie')
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await expect(knopf(page, 'Von Claude erklären lassen')).toBeVisible()
  await page.waitForTimeout(1500)
  expect(claude.anfragen).toHaveLength(0)
  await knopf(page, 'Von Claude erklären lassen').click()
  await expect(coach(page)).toContainText(GUT)
  expect(claude.anfragen).toHaveLength(1)
})

test('Fällt Claude aus, geht die Partie mit dem eigenen Coach weiter', async ({ page, erlaubteMeldungen }) => {
  erlaubteMeldungen.push(/status of (401|529)/, /ERR_INTERNET_DISCONNECTED/)
  const claude = await stelleNach(page, '529')
  await starte(page, {}, eingerichtet())
  await tippe(page, 'e2', 'e4')
  await expect(stand(page)).toContainText('Claude ist gerade überlastet.', { timeout: 20_000 })
  await expect(coach(page)).toContainText('besetzt das Zentrum')

  claude.art = 'gut'
  await knopf(page, 'Erneut').click()
  await expect(coach(page)).toContainText(GUT)

  await anDerReihe(page)
  claude.art = 'offline'
  await tippe(page, 'g1', 'f3')
  await expect(stand(page)).toContainText('Claude ist nicht erreichbar.', { timeout: 20_000 })
  await anDerReihe(page)

  // Ein abgelehnter Schlüssel wird nicht bei jedem Zug neu probiert.
  claude.art = '401'
  await tippe(page, 'd2', 'd3')
  await expect(stand(page)).toContainText('Claude nimmt den API-Schlüssel nicht an.', { timeout: 20_000 })
  await anDerReihe(page)
  const bisher = claude.anfragen.length
  await tippe(page, 'a2', 'a3')
  await anDerReihe(page)
  await expect(stand(page)).toContainText('Claude nimmt den API-Schlüssel nicht an.')
  await page.waitForTimeout(1200)
  expect(claude.anfragen).toHaveLength(bisher)
  await expect(coach(page).getByRole('link', { name: 'Einstellungen' })).toBeVisible()
})

test('Nach einer Aufgabe erklärt Claude, warum die Lösung funktioniert', async ({ page }) => {
  const claude = await stelleNach(page)
  await oeffne(page, '/aufgaben/t/mateIn1', eingerichtet())
  const r = await aufgabeAufDemBrett(page)
  // Vor der Lösung geht nichts an Claude, sonst könnte der Text sie verraten.
  await page.waitForTimeout(900)
  expect(claude.anfragen).toHaveLength(0)
  await loese(page, r)
  await expect(page.getByRole('region', { name: 'Aufgabe' })).toContainText('Der König hat keine freien Felder mehr.')
  await expect(page.getByRole('region', { name: 'Aufgabe' })).toContainText('Prüf zuerst alle Schachgebote.')
})
