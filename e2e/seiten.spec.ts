import { LEKTIONEN } from '../src/lektionen/daten'
import { anDerReihe, brett, expect, feld, knopf, oeffne, schalte, test, tippe, ueberbreite, wechsle } from './hilfe'

const SEITEN = [
  '/', '/partie/neu', '/partie', '/aufgaben', '/aufgaben/t/mix', '/aufgaben/t/matt', '/aufgaben/t/angriff', '/aufgaben/tag', '/aufgaben/sturm', '/aufgaben/uebersicht', '/aufgaben/verlauf', '/aufgaben/strategie', '/aufgaben/plan/mix',
  '/aufgaben/eroeffnungen', '/aufgaben/e/sizilianische-verteidigung',
  '/lernen', '/lernen/1', '/lernen/21', '/fortschritt', '/fortschritt/partien', '/analyse/seiten-test',
  '/lernen/eroeffnungen', '/lernen/eroeffnung/italienisch', '/lernen/verzeichnis', '/lernen/verzeichnis/sizilianische-verteidigung', '/lernen/linie/e4_c5', '/lernen/erkunden', '/lernen/erkunden/e4_e5_Nf3_Nc6_Bc4_Nf6_Ng5',
  '/aufgaben/meine', '/mehr', '/mehr/ki', '/mehr/stockfish', '/mehr/installieren', '/mehr/ueber',
]
const HANDY = [[360, 640], [375, 667], [440, 956], [844, 390]]
const RECHNER = [[768, 1024], [1280, 800], [1920, 1080]]
const JETZT = Date.now()
const zeit = (vorTagen: number) => new Date(JETZT - vorTagen * 86_400_000).toISOString()
const GEFUELLT = {
  aktivitaeten: [
    ...[true, false, true, true, true].map((richtig, i) => ({ zeit: zeit(4 - i), typ: 'taktik' as const, thema: 'fork', themen: ['fork', 'middlegame'], richtig, raetselId: 'q3oXU', aufgabenWertung: 1000, wertung: 1000 + i * 12 })),
    ...[true, false, false, false].map((richtig, i) => ({ zeit: zeit(0.5 - i / 10), typ: 'taktik' as const, thema: 'pin', themen: ['pin'], richtig, raetselId: 'q3oXU', aufgabenWertung: 1000, wertung: 1050 - i * 12 })),
  ],
  partien: [{ id: 'seiten-test', datum: zeit(1), stufe: 'Mittel', farbe: 'w' as const, ergebnis: 'sieg' as const, text: 'Schachmatt', uci: 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'.split(' '), pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0' }],
}

for (const gefuellt of [false, true]) {
  test(`Alle Seiten passen in jede Bildschirmgröße, ${gefuellt ? 'mit Fortschritt' : 'beim ersten Start'}`, async ({ page, isMobile }) => {
    // Ohne Übergänge steht jede Seite sofort.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await oeffne(page, '/', gefuellt ? GEFUELLT : {})
    for (const [width, height] of isMobile ? HANDY : RECHNER) {
      await page.setViewportSize({ width, height })
      for (const seite of SEITEN) {
        await wechsle(page, seite)
        const wo = `${seite} bei ${width}×${height}`
        await expect(page.getByRole('heading', { level: 1 }), wo).toHaveCount(1)
        expect(await ueberbreite(page), wo).toBe(0)
        // Auf Seiten mit Brett ist das ganze Brett zu sehen, ohne zu rollen.
        if (await brett(page).count()) await expect(brett(page), wo).toBeInViewport({ ratio: 0.99 })
      }
    }
  })
}

test('Hauptmenü und Zurück', async ({ page, isMobile }) => {
  await oeffne(page, '/')
  const menue = page.getByRole('navigation', { name: 'Hauptmenü' })
  for (const [name, titel] of [['Level', 'Level'], ['Aufgaben', 'Aufgaben'], ['Lernen', 'Lernen'], ['Profil', 'Profil'], ['Start', 'Zentrum']]) {
    await menue.getByRole('link', { name }).click()
    await expect(page.getByRole('heading', { level: 1, name: titel })).toBeVisible()
    await expect(menue.getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
  }
  // Die Einstellungen gehören zum Profil: am Handy hinter dem Zahnrad, am Computer unten in der Spalte.
  await menue.getByRole('link', { name: 'Profil' }).click()
  await page.getByRole('link', { name: 'Einstellungen' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Einstellungen' })).toBeVisible()
  await expect(menue.getByRole('link', { name: 'Profil' })).toHaveAttribute('aria-current', 'true')
  // Hell hinterlegt ist immer nur ein Eintrag. Am Computer ist es jetzt die Zeile „Einstellungen“.
  await expect(menue.locator('.tabfeld')).toBeVisible({ visible: isMobile })
  await knopf(page, 'Zurück').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Profil' })).toBeVisible()
  // „Zurück“ führt dorthin, wo man herkam, an dieselbe Stelle der Liste.
  await menue.getByRole('link', { name: 'Lernen' }).click()
  const lektion = page.getByRole('link', { name: new RegExp(`^${LEKTIONEN[11].titel}`) })
  // „trial“ rollt schon so weit, wie es zum Antippen nötig ist.
  await lektion.click({ trial: true })
  const stelle = await page.evaluate(() => scrollY)
  expect(stelle).toBeGreaterThan(300)
  await lektion.click()
  await expect(menue).toHaveCount(0)
  await knopf(page, 'Zurück').click()
  await expect(lektion).toBeInViewport()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(stelle)
})

test('Zurück-Geste, schnelles Tippen, Links und Neuladen führen nie auf eine falsche Seite', async ({ page }) => {
  await oeffne(page, '/lernen')
  const titel = (name: string) => page.getByRole('heading', { level: 1, name })
  const lektion = page.getByRole('link', { name: new RegExp(`^${LEKTIONEN[11].titel}`) })
  await lektion.click()
  await expect(titel(LEKTIONEN[11].titel)).toBeVisible()
  await page.goBack()
  await expect(titel('Lernen')).toBeVisible()

  // Zurück, noch bevor die neue Seite zu sehen war.
  await page.evaluate(() => {
    document.querySelector<HTMLAnchorElement>('a[href="#/lernen/12"]')!.click()
    history.back()
  })
  await expect(page).toHaveURL(/#\/lernen$/)
  await expect(page.locator('html[data-wechsel]')).toHaveCount(0)
  await expect(titel('Lernen')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toBeVisible()

  // Doppelt auf „Zurück“ getippt geht es nur eine Seite zurück.
  await page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('link', { name: 'Profil' }).click()
  await page.getByRole('link', { name: 'Einstellungen' }).click()
  await page.getByRole('link', { name: /^Stockfish/ }).click()
  await expect(titel('Stockfish')).toBeVisible()
  await knopf(page, 'Zurück').dblclick()
  await expect(titel('Einstellungen')).toBeVisible()

  // Nach dem Neuladen weiß die App noch, woher man kam.
  await wechsle(page, '/aufgaben/verlauf')
  await page.reload()
  await knopf(page, 'Zurück').click()
  await expect(titel('Einstellungen')).toBeVisible()

  // Direkt geöffnet gibt es kein Davor: Zurück führt zur übergeordneten Seite.
  await page.goto('about:blank')
  await page.goto('/#/lernen/3')
  await knopf(page, 'Zurück').click()
  await expect(titel('Lernen')).toBeVisible()
  // Eine kaputte Adresse führt zum Start.
  await page.goto('about:blank')
  await page.goto('/#/%E0%A4%A')
  await expect(titel('Zentrum')).toBeVisible()
})

test('Einstellungen wirken auf dem Brett und bleiben nach dem Neuladen', async ({ page }) => {
  await oeffne(page, '/mehr')
  await schalte(page, /^Mögliche Züge zeigen/)
  await schalte(page, /^Buchstaben und Zahlen am Rand/)
  await schalte(page, /^Töne/)
  await page.goto('/#/aufgaben/id/q3oXU')
  await page.reload()
  await anDerReihe(page)
  await expect(page.locator('.brett [data-koordinaten], .brett .koordinate')).toHaveCount(0)
  await feld(page, 'f6').click()
  await expect(page.locator('[data-ziel]')).toHaveCount(0)
  await feld(page, 'f2').click()
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-ton', /./)
})

test('Neue Partie: Stufe, Farbe und Lernmodus sind beim nächsten Mal vorgewählt', async ({ page }) => {
  await oeffne(page, '/partie/neu')
  await expect(page.getByRole('radiogroup', { name: 'Spielstärke' }).getByRole('radio')).toHaveCount(8)
  await page.getByRole('radio', { name: /^Stufe 2,/ }).click()
  await page.getByRole('radio', { name: 'Schwarz' }).click()
  await schalte(page, /^Lernmodus/)
  await knopf(page, 'Partie starten').click()
  await anDerReihe(page)
  await expect(page.getByRole('grid', { name: 'Schachbrett, Schwarz unten' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Lernfrage' })).toBeVisible()
  await page.goto('/#/partie/neu')
  await page.reload()
  await expect(page.getByRole('radio', { name: /^Stufe 2,/ })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Schwarz' })).toBeChecked()
  await expect(page.getByRole('switch', { name: /^Lernmodus/ })).toBeChecked()
})

test('Nur mit der Tastatur: Figur wählen, ziehen und durch die Partie blättern', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Gilt für Geräte mit Tastatur')
  await oeffne(page, '/aufgaben/id/q3oXU')
  await anDerReihe(page)
  await feld(page, 'f6').focus()
  await page.keyboard.press('Enter')
  await expect(feld(page, 'f6')).toHaveAttribute('data-auswahl', '')
  // Schwarz sitzt unten: Nach oben geht es Richtung Reihe 1.
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
  await expect(feld(page, 'f2')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
})

test('Weniger Bewegung: Mit dieser Einstellung des Geräts wechselt die Figur ohne Gleiten', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await oeffne(page, '/aufgaben/id/q3oXU')
  await anDerReihe(page)
  const dauer = await page.locator('.brett [data-figur]').first().evaluate((el) => getComputedStyle(el).transitionDuration)
  expect(dauer.split(',').every((d) => parseFloat(d) <= 0.01)).toBe(true)
  await tippe(page, 'f6', 'f2')
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
})
