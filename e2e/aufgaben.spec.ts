import type { Page } from '@playwright/test'
import { blickAufKoenig, drohung, drohungText, istRuhig } from '../src/taktik/angriff'
import { loeserFarbe, loesungszuege } from '../src/taktik/aufgaben'
import { anDerReihe, aufgabeAufDemBrett, aufgaben, brett, expect, feld, fen, knopf, loese, oeffne, spieleFalsch, spieleUci, sucheOeffnen, test, tippe, ueberbreite } from './hilfe'

const wertung = async (page: Page) => Number((await page.getByText(/^Deine Wertung: \d+$/).innerText()).replace(/\D/g, ''))

test('Die Liste zeigt alle Themen, und Antippen öffnet eine Aufgabe zu genau diesem Thema', async ({ page }) => {
  await oeffne(page, '/aufgaben')
  await expect(page.getByRole('radio', { name: 'Taktik' })).toBeChecked()
  await expect(page.getByRole('link', { name: /Aufgabe des Tages/ })).toContainText(/(Weiß|Schwarz) am Zug/)
  const gabel = page.getByRole('link', { name: /^Gabel/ })
  // Jedes Thema steht nur einmal in der Liste.
  const ziele = await page.locator('a[href*="/aufgaben/t/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href')!.split('/').at(-1)))
  expect(ziele.length).toBeGreaterThan(8)
  expect(new Set(ziele).size).toBe(ziele.length)

  await gabel.click()
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toHaveCount(0)
  const r = await aufgabeAufDemBrett(page)
  // Die Seite am Zug sitzt unten. Den ersten Zug der Aufgabe macht der Gegner.
  const ich = r.fen.split(' ')[1] === 'w' ? 'Schwarz' : 'Weiß'
  await expect(page.getByRole('grid', { name: `Schachbrett, ${ich} unten` })).toBeVisible()
  expect(r.themen).toContain('fork')
  expect(page.url()).toContain(r.id)
})

test('Thema wechseln stellt sofort eine neue Aufgabe aufs Brett', async ({ page }) => {
  await oeffne(page, '/aufgaben/t/fork')
  const gesehen = [await aufgabeAufDemBrett(page)]
  for (const [name, thema] of [['Fesselung', 'pin'], ['Spieß', 'skewer'], ['Abzugsangriff', 'discoveredAttack'], ['Matt in 1', 'mateIn1'], ['Matt in 2', 'mateIn2']] as const) {
    const vorher = await fen(page)
    await page.getByRole('button', { name: /Thema wechseln/ }).click()
    await page.getByRole('dialog', { name: 'Thema wählen' }).getByRole('button', { name, exact: true }).click()
    await expect(brett(page)).not.toHaveAttribute('data-fen', vorher)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name)
    const r = await aufgabeAufDemBrett(page)
    expect(r.themen, name).toContain(thema)
    gesehen.push(r)
  }
  expect(new Set(gesehen.map((r) => r.id)).size).toBe(6)
  // „Andere“ überspringt die Aufgabe und bleibt beim Thema.
  await knopf(page, 'Andere').click()
  await expect(page).not.toHaveURL(new RegExp(gesehen[5].id))
  expect((await aufgabeAufDemBrett(page)).themen).toContain('mateIn2')
})

test('Matt gemischt: alle Mattbilder durcheinander, danach steht da, welche Figuren matt gesetzt haben', async ({ page }) => {
  await oeffne(page, '/aufgaben')
  await page.getByRole('link', { name: /^Matt gemischt/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Matt gemischt')
  const gesehen = new Set<string>()
  for (let i = 0; i < 3; i++) {
    const r = await aufgabeAufDemBrett(page)
    const laenge = r.zuege.length / 2
    expect(r.themen.some((t) => t.startsWith('mateIn')), r.id).toBe(true)
    await expect(page.getByText(laenge === 1 ? 'Setz mit diesem Zug matt.' : `Setz in ${laenge} Zügen matt.`)).toBeVisible()
    await loese(page, r)
    await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
    const figuren = page.getByRole('region', { name: /[Mm]att (nur )?mit / })
    await expect(figuren.getByRole('listitem').first()).toHaveText(/^Deine? (Dame|Turm|Läufer|Springer|Bauer)( auf [a-h][1-8])? gibt Schach/)
    // Zu jeder Figur gehört ein Bild.
    expect(await figuren.locator('img').count()).toBe(await figuren.getByRole('listitem').count())
    gesehen.add(r.id)
    await knopf(page, 'Nächste Aufgabe').click()
    await expect(page).not.toHaveURL(new RegExp(r.id))
  }
  expect(gesehen.size).toBe(3)
})

test('Matt gemischt: Pfeile zeigen, welche Figur welche Felder nimmt', async ({ page }) => {
  // Kastenmatt: Der Turm gibt Schach, die Dame deckt ihn und nimmt dem König die Felder.
  await oeffne(page, '/aufgaben/t/matt/iyaG2')
  await loese(page, await aufgabeAufDemBrett(page))
  const figuren = page.getByRole('region', { name: 'Kastenmatt mit Dame und Turm' })
  await expect(figuren.getByRole('listitem')).toHaveCount(2)
  await expect(figuren).toContainText('Dein Turm gibt Schach.')
  await expect(figuren).toContainText(/Deine Dame deckt den Turm und nimmt dem König /)
  await expect(page.locator('.pfeile [data-farbe="matt"]').first()).toBeVisible()
  // Die zusätzlichen Matts stehen auch im Verlauf.
  await oeffneVerlauf(page)
  await expect(page.getByRole('link', { name: /, Gelöst,/ })).toHaveCount(1)
})

test('Matt vorbereiten: Drei Zahlen zeigen vor dem Zug und nach der Lösung, was für den Angriff spricht', async ({ page }) => {
  await oeffne(page, '/aufgaben')
  await page.getByRole('link', { name: /^Matt vorbereiten/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Matt vorbereiten')
  await expect(page.getByText('Übung ohne Wertung')).toBeVisible()
  const r = await aufgabeAufDemBrett(page)
  expect(r.angriff).toBe(true)
  await expect(page.getByText(`Setz in ${r.zuege.length / 2} Zügen matt.`)).toBeVisible()

  const start = await fen(page)
  const punkte = page.getByRole('group', { name: 'Blick auf den König' })
  const pruefe = async () => {
    for (const p of blickAufKoenig(start, loeserFarbe(r))) {
      const zahl = punkte.getByRole('button', { name: `${p.anzahl} ${p.name}` })
      await zahl.click()
      await expect(zahl).toHaveAttribute('aria-pressed', 'true')
      await expect(punkte).toContainText(p.text)
      await expect(brett(page)).toHaveAttribute('data-fen', start)
      await expect(page.locator('[data-markierung="grund"]')).toHaveCount(p.felder.length)
      await expect(page.locator('[data-pfeil]')).toHaveCount(p.pfeile.length)
    }
    await punkte.getByRole('button', { pressed: true }).click()
    await expect(page.locator('[data-markierung="grund"], [data-pfeil][data-farbe="weg"]')).toHaveCount(0)
  }
  await pruefe()
  await loese(page, r)
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Daran erkennst du es' })).toBeVisible()
  await pruefe()
  await expect(brett(page)).not.toHaveAttribute('data-fen', start)

  await page.getByRole('link', { name: 'Lektion: Matt vorbereiten' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Matt vorbereiten')
  await expect(page.getByText('Lektion 21 von 21')).toBeVisible()
})

test('Matt vorbereiten: Ein Fehlversuch sagt, was ihm zum Matt fehlt', async ({ page }) => {
  await oeffne(page, '/aufgaben/t/angriff/zu23d5UQ443')
  await anDerReihe(page)
  const start = await fen(page)
  await spieleUci(page, 'd2h6')
  await expect(page.getByText('Dh6 droht Dxg7 matt, aber der Bauer schlägt auf h6.', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expect(brett(page)).toHaveAttribute('data-fen', start)
})

test('Matt vorbereiten: Der Tipp nennt die Drohung, und der ruhige Zug zeigt sie auf dem Brett', async ({ page }) => {
  // Eine Aufgabe, die gleich mit dem ruhigen Zug beginnt.
  const r = [...aufgaben().values()].find((x) => x.angriff && x.zuege.length === 4 && istRuhig(loesungszuege(x)[1]))!
  const [, ruhig, , matt] = loesungszuege(r)
  const droht = drohung(ruhig.after, matt)!
  await oeffne(page, `/aufgaben/t/angriff/${r.id}`)
  await anDerReihe(page)
  await knopf(page, 'Tipp').click()
  await expect(page.getByText(`Hier ist kein Schach gefragt. Such einen ruhigen Zug, der ${drohungText(droht)} droht.`)).toBeVisible()

  await spieleUci(page, r.zuege[1])
  await expect(page.getByText(new RegExp(`droht ${drohungText(droht)}\\.$`))).toBeVisible()
  await expect(page.locator(`[data-pfeil="${droht.zug.from}${droht.zug.to}"]`)).toBeVisible()
  await anDerReihe(page)
  await expect(page.getByText(new RegExp(`drohte ${drohungText(droht)}\\.$`))).toBeVisible()
  await expect(page.locator('[data-pfeil]')).toHaveCount(0)
  await spieleUci(page, r.zuege[3])

  // Beim Nachspielen steht die Drohung am ruhigen Zug.
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  await page.getByRole('region', { name: 'Aufgabe' }).getByRole('button', { name: /^Zug 1, du:.*, hier entsteht die Mattdrohung$/ }).click()
  const [vorbereitung, schluss, ...rest] = await page.getByRole('list', { name: 'So lief der Angriff' }).getByRole('listitem').all()
  expect(rest).toEqual([])
  await expect(vorbereitung).toContainText(`Droht ${drohungText(droht)}.`)
  await expect(vorbereitung.getByLabel('Hier entsteht die Mattdrohung')).toBeVisible()
  await expect(vorbereitung.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  await expect(schluss).toContainText('Matt.')
  await schluss.getByRole('button').click()
  await expect(brett(page)).toHaveAttribute('data-fen', matt.after)
  // Der Verlauf nennt sie beim Namen.
  await oeffneVerlauf(page)
  await expect(page.getByRole('link', { name: /^Matt vorbereiten, Mit Tipp gelöst/ })).toHaveCount(1)
})

test('Taktik nach Eröffnung: suchen, lösen, und die gelernte Eröffnung steht oben', async ({ page }) => {
  await oeffne(page, '/aufgaben', { einstellungen: { eroeffnungen: ['italienisch:0'] as never } })
  await page.getByRole('link', { name: /^Taktik nach Eröffnung/ }).click()
  await expect(page.getByRole('heading', { name: 'Deine Eröffnungen' })).toBeVisible()
  await expect(page.locator('a[href*="/aufgaben/e/"]').first()).toContainText('Italienische Partie')

  await (await sucheOeffnen(page)).fill('wiener')
  await page.getByRole('link', { name: /^Wiener Partie/ }).click()
  const erste = await aufgabeAufDemBrett(page)
  expect(erste.eroeffnung).toBe('Wiener Partie')
  await loese(page, erste)
  await expect(page.getByRole('link', { name: 'So begann die Partie: Wiener Partie' })).toHaveAttribute('href', '#/lernen/verzeichnis/wiener-partie')
  // Danach geht es mit derselben Eröffnung weiter.
  await knopf(page, 'Nächste Aufgabe').click()
  await expect(page).not.toHaveURL(new RegExp(erste.id))
  expect((await aufgabeAufDemBrett(page)).eroeffnung).toBe('Wiener Partie')
})

test('Schwarz am Zug: gedrehtes Brett, falscher Zug wird erklärt, danach geht es weiter', async ({ page }) => {
  await oeffne(page, '/aufgaben/id/q3oXU')
  await expect(page.getByRole('grid', { name: 'Schachbrett, Schwarz unten' })).toBeVisible()
  await anDerReihe(page)
  await expect(page.getByRole('heading', { name: 'Du bist am Zug' })).toBeVisible()
  await expect(page.getByText('Finde den besten Zug für Schwarz.')).toBeVisible()
  const stellung = await fen(page)

  await tippe(page, 'c6', 'd4')
  await expect(page.getByRole('heading', { name: 'Das ist nicht der Zug' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-ton', 'falsch')
  // Der Zug wird zurückgenommen, und Stockfish sagt, warum er nicht reicht.
  await expect(brett(page)).toHaveAttribute('data-fen', stellung)
  await expect(page.getByText('Stockfish prüft, warum')).toHaveCount(0, { timeout: 20_000 })
  await expect(page.getByRole('region', { name: 'Aufgabe' }).locator('[aria-live] p').first()).toHaveText(/\S{3,}.*\./)

  await tippe(page, 'f6', 'f2')
  await expect(page.getByRole('heading', { name: 'Am Ende gefunden' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-ton', 'geschafft')
  await expect(page.locator('.brett [data-symbol-feld="f2"]')).toBeVisible()
})

test('Gelöst: Die Wertung steigt, und die nächste Aufgabe ist eine andere', async ({ page }) => {
  await oeffne(page, '/aufgaben/t/mix')
  const erste = await aufgabeAufDemBrett(page)
  const vorher = await wertung(page)
  await loese(page, erste)
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  await expect(page.getByLabel(/^Wertung plus \d+$/)).toBeVisible()
  expect(await wertung(page)).toBeGreaterThan(vorher)

  await knopf(page, 'Nächste Aufgabe').click()
  await expect(page).not.toHaveURL(new RegExp(erste.id))
  const zweite = await aufgabeAufDemBrett(page)
  expect(zweite.id).not.toBe(erste.id)

  // Ein Fehlversuch senkt die Wertung und landet im Verlauf.
  const dazwischen = await wertung(page)
  await spieleFalsch(page, zweite)
  await expect(page.getByRole('heading', { name: 'Das ist nicht der Zug' })).toBeVisible()
  expect(await wertung(page)).toBeLessThan(dazwischen)
  await oeffneVerlauf(page)
  await expect(page.getByRole('link', { name: /Nicht gelöst/ })).toHaveCount(1)
  await expect(page.getByRole('link', { name: /, Gelöst,/ })).toHaveCount(1)

  await page.getByRole('link', { name: /^Fehler wiederholen/ }).click()
  const nochmal = await aufgabeAufDemBrett(page)
  expect(nochmal.id).toBe(zweite.id)
  await loese(page, nochmal)
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  await knopf(page, 'Nächste Aufgabe').click()
  await expect(page.getByRole('heading', { name: 'Aufgabenverlauf' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Fehler wiederholen/ })).toHaveCount(0)
})

async function oeffneVerlauf(page: Page) {
  await knopf(page, 'Zurück').click()
  await page.getByRole('link', { name: /^Wertung/ }).click()
  await page.getByRole('link', { name: /^Aufgabenverlauf/ }).click()
  await expect(page.getByRole('heading', { name: 'Aufgabenverlauf' })).toBeVisible()
}

test('Nach der Lösung steht da, warum die Taktik möglich war und woran man sie erkennt', async ({ page }) => {
  await oeffne(page, '/aufgaben/id/FN2Pm')
  await loese(page, await aufgabeAufDemBrett(page))
  const warum = page.getByRole('region', { name: 'Warum war das möglich?' })
  await expect(warum).toContainText(/auf [a-h][1-8]/)
  await expect(page.getByText(/^Beim nächsten Mal: \S/)).toBeVisible()
  // Der Grund lässt sich auf dem Brett zeigen, in der Stellung vor der Lösung.
  const ende = await fen(page)
  await warum.getByRole('button', { name: 'Zeigen' }).first().click()
  await expect(page.locator('[data-markierung="grund"]').first()).toBeVisible()
  await expect(brett(page)).not.toHaveAttribute('data-fen', ende)
  await warum.getByRole('button', { name: 'Ausblenden' }).click()
  await expect(page.locator('[data-markierung="grund"]')).toHaveCount(0)
})

test('Drei Tipps, dann die Lösung Zug für Zug', async ({ page }) => {
  await oeffne(page, '/aufgaben/t/mateIn2')
  const r = await aufgabeAufDemBrett(page)
  await expect(page.getByText('Setz in 2 Zügen matt.')).toBeVisible()
  const texte = new Set<string>()
  for (const n of [1, 2, 3]) {
    await page.getByRole('toolbar', { name: 'Aufgabe' }).getByRole('button', { name: n === 1 ? 'Tipp' : 'Mehr Tipp', exact: true }).click()
    texte.add(await page.getByRole('status').filter({ hasText: `Tipp ${n} von 3` }).innerText())
  }
  expect(texte.size).toBe(3)
  await expect(page.locator(`[data-pfeil="${r.zuege[1].slice(0, 4)}"]`)).toBeVisible()

  await knopf(page, 'Lösung').click()
  await expect(page.getByRole('heading', { name: 'So geht es' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Das war die Lösung' })).toBeVisible({ timeout: 15_000 })
  // Alle Züge der Lösung stehen da und lassen sich noch einmal ansehen.
  const zuege = page.getByRole('region', { name: 'Aufgabe' }).getByRole('group').getByRole('button')
  await expect(zuege).toHaveCount(r.zuege.length - 1)
  const ende = await fen(page)
  await zuege.first().click()
  await expect(brett(page)).not.toHaveAttribute('data-fen', ende)

  await page.getByRole('button', { name: 'Noch einmal lösen' }).click()
  await loese(page, await aufgabeAufDemBrett(page))
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
})

test('Aufgabe des Tages', async ({ page }) => {
  await oeffne(page, '/')
  await page.getByRole('link', { name: /Aufgabe des Tages/ }).click()
  await expect(page.getByRole('heading', { name: 'Aufgabe des Tages' })).toBeVisible()
  const r = await aufgabeAufDemBrett(page)
  expect(r.tag).toBe(true)
  await loese(page, r)
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  await expect(knopf(page, 'Weiter üben')).toBeInViewport()
})

test('Auch auf kleinen Handys ist nach der Lösung alles zu erreichen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Gilt nur für das Handy')
  await page.setViewportSize({ width: 360, height: 640 })
  await oeffne(page, '/aufgaben/t/matt')
  await loese(page, await aufgabeAufDemBrett(page))
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeInViewport({ ratio: 1 })
  await expect(knopf(page, 'Nächste Aufgabe')).toBeInViewport({ ratio: 1 })
  expect(await ueberbreite(page)).toBe(0)
})

test('Aufgaben-Sturm: Punkte, Strafe, Zeitende und Rekord', async ({ page }) => {
  await page.clock.install()
  await oeffne(page, '/aufgaben/sturm')
  await knopf(page, 'Los geht’s').click()
  await expect(page.getByRole('timer')).toHaveAccessibleName(/^Noch 1(80|7\d) Sekunden$/)
  for (let i = 0; i < 3; i++) await loese(page, await aufgabeAufDemBrett(page))
  await expect(page.getByRole('list', { name: 'Bisherige Aufgaben' }).getByLabel('Gelöst')).toHaveCount(3)

  await spieleFalsch(page, await aufgabeAufDemBrett(page))
  await expect(page.getByText('−10 s')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Bisherige Aufgaben' }).getByLabel('Falsch')).toHaveCount(1)
  // Die nächste Aufgabe steht schon da.
  await aufgabeAufDemBrett(page)

  await page.clock.fastForward(185_000)
  const ergebnis = page.getByRole('status', { name: 'Ergebnis' })
  await expect(ergebnis).toContainText('3')
  await expect(ergebnis).toContainText('neuer Rekord')
  await expect(ergebnis).toContainText('1 Fehler bei 4 Aufgaben')
  await expect(page.getByRole('heading', { name: 'Das ging daneben' })).toBeVisible()
  await knopf(page, 'Zurück').click()
  await expect(page.getByRole('link', { name: /^Aufgaben-Sturm/ })).toContainText('3')
})

test('Ein unerlaubter Zug zählt nicht als Fehler', async ({ page }) => {
  await oeffne(page, '/aufgaben/id/q3oXU')
  await anDerReihe(page)
  // Der König ist nicht im Schach, der Läufer auf c5 darf aber nicht geradeaus.
  await feld(page, 'c5').click()
  await feld(page, 'c4').click()
  await expect(page.locator('[data-auswahl]')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Du bist am Zug' })).toBeVisible()
  await spieleUci(page, 'f6f2')
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
})
