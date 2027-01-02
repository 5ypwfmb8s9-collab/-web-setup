import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { anDerReihe, brett, coach, expect, feld, fen, figurAuf, hoereMit, ideen, knopf, oeffne, planOeffnen, schalte, setzeFort, starte, test, tippe, wechsle, ziehe } from './hilfe'

const ANFANG = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

test('Partie öffnet im Vollbild auf eigener Seite, mit dem Coach im selben Bild', async ({ page, isMobile }) => {
  await oeffne(page, '/')
  await page.getByRole('link', { name: /^Spielen/ }).click()
  await page.getByRole('radio', { name: /^Stufe 1,/ }).click()
  await knopf(page, 'Partie starten').click()

  await expect(page).toHaveURL(/#\/partie$/)
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toHaveCount(0)
  await expect(coach(page)).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole('toolbar', { name: 'Partie' })).toBeInViewport({ ratio: 0.99 })
  const kasten = (await brett(page).boundingBox())!
  const fenster = page.viewportSize()!
  // Auf dem Handy liegt das Brett randlos von Kante zu Kante.
  if (isMobile) expect([kasten.x, kasten.width]).toEqual([0, fenster.width])
  else expect(kasten.height).toBeGreaterThan(fenster.height * 0.7)
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)

  await knopf(page, 'Zurück').click()
  await expect(page.getByRole('heading', { name: 'Zentrum', level: 1 })).toBeVisible()
})

test('Zug, Antwort von Stockfish, Zugsymbole und Coach-Text', async ({ page }) => {
  await starte(page)
  await feld(page, 'e2').click()
  await expect(feld(page, 'e3')).toHaveAttribute('data-ziel', 'frei')
  await expect(feld(page, 'e4')).toHaveAttribute('data-ziel', 'frei')
  await expect(feld(page, 'e5')).not.toHaveAttribute('data-ziel', /./)
  await feld(page, 'e4').click()
  await expect(figurAuf(page, 'e4')).toHaveAttribute('data-art', 'wp')

  await anDerReihe(page)
  const zuege = page.getByRole('group', { name: 'Züge der Partie' }).getByRole('button', { name: /^Zug/ })
  await expect(zuege).toHaveCount(2)
  // Der letzte Zug ist auf dem Brett markiert, beide Züge sind bewertet.
  await expect(page.locator('[data-letzter]')).toHaveCount(2)
  await expect(page.locator('.brett [data-symbol-feld="e4"]')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.brett [data-symbol-feld]')).toHaveCount(2, { timeout: 20_000 })
  // Bewertung mit Namen und Symbol, Begründung aus der Stellung und ein Lernhinweis.
  const deinZug = coach(page).getByRole('region', { name: 'Dein Zug' })
  await expect(deinZug.getByRole('heading', { level: 2 })).toHaveText('Theorie')
  await expect(deinZug).toContainText('Die Eröffnung heißt Königsbauernspiel.')
  await expect(deinZug).toContainText('besetzt das Zentrum')
  await expect(deinZug).toContainText('Lernhinweis:')
  await expect(coach(page).getByRole('heading', { name: 'Antwort von Stockfish' })).toBeVisible()
})

/** Schreibt mit, welche Zeichen bei welcher Stellung auf dem Brett stehen. */
async function schreibeMit(page: Page) {
  type Stand = { fen: string; zeichen: string[] }
  await brett(page).evaluate((el) => {
    const verlauf: Stand[] = []
    const merke = () => verlauf.push({
      fen: el.dataset.fen!,
      zeichen: [...el.querySelectorAll<HTMLElement>('[data-symbol-feld]')].map((s) => `${s.dataset.symbolFeld} ${s.querySelector<SVGElement>('[data-zugsymbol]')?.dataset.zugsymbol}`),
    })
    new MutationObserver(merke).observe(el, { attributes: true, attributeFilter: ['data-fen'], childList: true, subtree: true })
    Object.assign(window, { verlauf })
  })
  /** Was zuletzt zu sehen war, solange Schwarz am Zug war. */
  return () => page.evaluate(() => (window as unknown as { verlauf: Stand[] }).verlauf.findLast((s) => s.fen.includes(' b '))?.zeichen ?? [])
}

test('Das Zeichen steht am eigenen Zug, bevor Stockfish antwortet', async ({ page }) => {
  await starte(page)
  const vorDerAntwort = await schreibeMit(page)
  // Der erste Zug gehört zu den besten, die beiden anderen muss Stockfish eigens prüfen.
  for (const [von, nach] of [['e2', 'e4'], ['a2', 'a3'], ['h2', 'h4']] as const) {
    await tippe(page, von, nach)
    await expect(figurAuf(page, nach)).toHaveAttribute('data-art', 'wp')
    await anDerReihe(page)
    expect((await vorDerAntwort()).map((z) => z.slice(0, 2))).toContain(nach)
  }
})

test('Auch eine Figur, die sofort geschlagen wird, zeigt vorher ihr Zeichen', async ({ page }) => {
  // Nach Dxf7+ kann der König nur noch die Dame schlagen.
  await setzeFort(page, 'e2e4 e7e5 d1h5 b8c6')
  await expect(page.locator('.brett [data-symbol-feld="c6"]')).toBeVisible({ timeout: 20_000 })
  const vorDerAntwort = await schreibeMit(page)
  await tippe(page, 'h5', 'f7')
  await expect(figurAuf(page, 'f7')).toHaveAttribute('data-art', 'bk', { timeout: 20_000 })
  expect(await vorDerAntwort()).toContain('f7 patzer')
})

test('Wird ein Bauer im Vorbeigehen geschlagen, verschwindet auch sein Zeichen', async ({ page }) => {
  await setzeFort(page, 'e2e4 a7a6 e4e5 d7d5')
  const zeichen = page.locator('.brett [data-symbol-feld="d5"]')
  await expect(zeichen).toBeVisible({ timeout: 20_000 })
  const vorDerAntwort = await schreibeMit(page)
  await tippe(page, 'e5', 'd6')
  await expect(figurAuf(page, 'd5')).toHaveCount(0)
  await expect(zeichen).toHaveCount(0)
  await anDerReihe(page)
  expect((await vorDerAntwort()).map((z) => z.slice(0, 2))).toEqual(['d6'])
})

test('Wer eine bewertete Figur anhebt, lässt ihr Zeichen nicht auf dem leeren Feld zurück', async ({ page }) => {
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  const zeichen = page.locator('.brett [data-symbol-feld="e4"]')
  await expect(zeichen).toBeVisible()
  const k = (await feld(page, 'e4').boundingBox())!
  const [x, y] = [k.x + k.width / 2, k.y + k.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 90, y - 20, { steps: 3 })
  await expect(zeichen).toBeHidden()
  await page.mouse.move(x, y, { steps: 3 })
  await page.mouse.up()
  await expect(zeichen).toBeVisible()
})

test('Schwacher Zug: Bewertung, bessere Alternative zum Nachspielen und Erklärung der Zeichen', async ({ page }) => {
  await setzeFort(page, 'e2e4 e7e5 f1c4 b8c6')
  await tippe(page, 'c4', 'a6')
  await anDerReihe(page)
  const deinZug = coach(page).getByRole('region', { name: 'Dein Zug' })
  await expect(deinZug.getByRole('heading', { level: 2 })).toHaveText(/^(Ungenauigkeit|Fehler|Patzer|Chance verpasst)$/, { timeout: 20_000 })
  await expect(deinZug).toContainText('Lernhinweis:')
  const vorher = await fen(page)
  await deinZug.getByRole('button', { name: /^Bessere Alternative/ }).click()
  await expect(page.getByText(/^Vorschau, Zug 1 von/)).toBeVisible()
  expect(await fen(page)).not.toBe(vorher)
  await knopf(page, 'Zur Partie').click()
  await expect(brett(page)).toHaveAttribute('data-fen', vorher)

  await knopf(page, 'Was bedeuten die Zeichen?').click()
  const erklaerung = page.getByRole('dialog', { name: 'Was bedeuten die Zeichen?' })
  for (const name of ['Brillant', 'Großartig', 'Bester Zug', 'Ausgezeichnet', 'Gut', 'Theorie', 'Ungenauigkeit', 'Fehler', 'Chance verpasst', 'Patzer', 'Erzwungen']) {
    await expect(erklaerung.getByRole('term').filter({ hasText: new RegExp(`^${name}`) }).first()).toBeAttached()
  }
})

test('Ein korrektes Damenopfer bekommt das Zeichen für brillant', async ({ page }) => {
  // Seekadettenmatt: Schlägt Schwarz die Dame, folgt Lxf7+ und Sd5 matt.
  await setzeFort(page, 'e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 g7g6')
  await tippe(page, 'f3', 'e5')
  await expect(coach(page).getByRole('region', { name: 'Dein Zug' }).getByRole('heading', { level: 2 })).toHaveText('Brillant', { timeout: 25_000 })
  await expect(page.locator('.brett [data-symbol-feld="e5"]')).toBeVisible()
})

test('Figuren klingen nach den echten Aufnahmen', async ({ page }) => {
  const aufnahmen = page.waitForResponse((r) => /figuren.*\.wav/.test(r.url()))
  await starte(page)
  await tippe(page, 'e2', 'e4')
  expect((await aufnahmen).ok()).toBe(true)
  await expect(page.locator('html')).toHaveAttribute('data-ton', 'zug')
})

test('Figuren gleiten zum Ziel, statt zu springen', async ({ page }) => {
  await starte(page)
  const id = await figurAuf(page, 'e2').getAttribute('data-figur')
  const weg = page.evaluate((nr) => new Promise<number[]>((fertig) => {
    const el = document.querySelector(`.brett [data-figur="${nr}"]`)!
    const hoehen: number[] = []
    const beginn = performance.now()
    const takt = () => {
      hoehen.push(el.getBoundingClientRect().top)
      if (performance.now() - beginn < 2000) requestAnimationFrame(takt)
      else fertig(hoehen)
    }
    takt()
  }), id)
  await tippe(page, 'e2', 'e4')
  const hoehen = await weg
  const [start, ziel] = [hoehen[0], hoehen.at(-1)!]
  expect(start - ziel).toBeGreaterThan(60)
  expect(hoehen.filter((h) => h < start - 2 && h > ziel + 2).length, 'Bilder zwischen Start und Ziel').toBeGreaterThan(2)
  // Es ist noch dieselbe Figur, kein neu gezeichnetes Bild.
  await expect(figurAuf(page, 'e4')).toHaveAttribute('data-figur', id!)
})

test('Töne: Zug, Schlagen und unerlaubter Zug klingen verschieden, Ausschalten wirkt', async ({ page, isMobile }) => {
  await setzeFort(page, 'e2e4 d7d5')
  const ton = page.locator('html')
  await expect(ton).not.toHaveAttribute('data-ton', /./)
  await ziehe(page, 'e4', 'e6', isMobile)
  await expect(ton).toHaveAttribute('data-ton', 'unerlaubt')
  await tippe(page, 'e4', 'd5')
  await expect(ton).toHaveAttribute('data-ton', 'schlagen')
  await anDerReihe(page)

  await knopf(page, 'Menü').click()
  await schalte(page, 'Töne')
  await knopf(page, 'Schließen').click()
  await page.evaluate(() => delete document.documentElement.dataset.ton)
  await knopf(page, 'Zug zurück').click()
  await expect(figurAuf(page, 'e4')).toBeVisible()
  await expect(ton).not.toHaveAttribute('data-ton', /./)
})

test('Klang der Signale: jedes Instrument setzt sofort ein, nichts ist berechnet, die Wahl bleibt', async ({ page }) => {
  const { signale, berechnet, vergiss } = await hoereMit(page)
  const zeile = page.getByRole('button', { name: /^Klang der Signale/ })
  const blatt = page.getByRole('dialog', { name: 'Klang der Signale' })

  await oeffne(page, '/mehr')
  await expect(zeile).toContainText('Glas')
  await zeile.click()
  const proben = ['Richtig', 'Falsch', 'Gelöst', 'Gewonnen', 'Verloren', 'Remis']
  const instrumente = new Set<string>()
  for (const name of ['Glas', 'Marimba', 'Klavier', 'Harfe']) {
    await vergiss()
    await blatt.getByText(name, { exact: true }).click()
    await expect.poll(async () => (await signale()).length).toBe(1)
    await expect(blatt.getByRole('radio', { name })).toBeChecked()
    for (const [i, probe] of proben.entries()) {
      await knopf(page, probe).click()
      await expect.poll(async () => (await signale()).length).toBe(i + 2)
    }
    const gehoert = await signale()
    for (const { spitze, einsatz } of gehoert) {
      expect(spitze).toBeGreaterThan(0.1)
      expect(einsatz).toBeGreaterThanOrEqual(0)
      expect(einsatz).toBeLessThan(0.025)
    }
    expect(new Set(gehoert.map((g) => g.ab)).size, 'sechs verschiedene Signale').toBe(proben.length)
    instrumente.add(gehoert.map((g) => g.spitze).join())
  }
  expect(instrumente.size, 'vier verschiedene Instrumente').toBe(4)
  expect(await berechnet()).toBe(0)

  await page.goto('about:blank')
  const geladen: string[] = []
  page.on('request', (r) => { if (r.url().includes('signale-')) geladen.push(r.url()) })
  await page.goto('/#/mehr')
  await expect(zeile).toContainText('Harfe')
  await wechsle(page, '/partie/neu')
  await knopf(page, 'Partie starten').click()
  await expect.poll(async () => (await signale()).length).toBeGreaterThan(0)
  // Geladen wird nur das gewählte Instrument.
  expect(new Set(geladen.filter((adresse) => !adresse.includes('import')).map((adresse) => /signale-(\w+)/.exec(adresse)?.[1]))).toEqual(new Set(['harfe']))
})

test('Klang der Figuren: jede Wahl ist sofort zu hören, gilt in der Partie und bleibt nach dem Schließen', async ({ page }) => {
  const { knistern, vergiss } = await hoereMit(page)
  const zeile = page.getByRole('button', { name: /^Klang der Figuren/ })
  const blatt = page.getByRole('dialog', { name: 'Klang der Figuren' })

  await oeffne(page, '/mehr')
  await expect(zeile).toContainText('Fein knisternd')
  await zeile.click()
  // Bis die Aufnahmen geladen sind, springt ein berechneter Ton ein.
  await expect.poll(async () => {
    await knopf(page, 'Zug').click()
    return (await knistern()).length
  }).toBeGreaterThan(0)

  // Mit diesem „Zufall“ kommen die drei Muster eines Klangs der Reihe nach.
  await page.evaluate(() => { Math.random = () => 0 })
  const muster: Record<string, number[]> = {}
  for (const name of ['Knackig', 'Fein knisternd', 'Stark knisternd']) {
    await vergiss()
    // Auch ein zweites Tippen auf den gewählten Klang spielt ihn noch einmal.
    for (let i = 1; i <= 3; i++) {
      await blatt.getByText(name, { exact: true }).click()
      await expect.poll(async () => (await knistern()).length).toBe(i)
    }
    await expect(blatt.getByRole('radio', { name })).toBeChecked()
    muster[name] = await knistern()
  }
  expect(new Set(Object.values(muster).flat()).size, 'drei Klänge mit je drei eigenen Mustern').toBe(9)

  await page.goto('about:blank')
  await page.goto('/#/mehr')
  await expect(zeile).toContainText('Stark knisternd')
  await wechsle(page, '/partie/neu')
  await knopf(page, 'Partie starten').click()
  await anDerReihe(page)
  await vergiss()
  await tippe(page, 'e2', 'e4')
  await expect.poll(async () => (await knistern()).length).toBeGreaterThan(0)
  expect(muster['Stark knisternd']).toContain((await knistern())[0])
})

test('Ziehen mit Maus oder Finger, und ein unerlaubter Zug wird erklärt', async ({ page, isMobile }) => {
  await starte(page)
  await ziehe(page, 'e2', 'e5', isMobile)
  await expect(page.getByRole('alert')).toHaveText('Ein Bauer zieht geradeaus nach vorn und schlägt schräg.')
  expect(await fen(page)).toBe(ANFANG)
  await expect(figurAuf(page, 'e2')).toBeVisible()

  await ziehe(page, 'g1', 'f3', isMobile)
  await expect(figurAuf(page, 'f3')).toHaveAttribute('data-art', 'wn')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('Zug zurück und Neustart', async ({ page }) => {
  await starte(page)
  await expect(knopf(page, 'Zug zurück')).toBeDisabled()
  await tippe(page, 'd2', 'd4')
  await anDerReihe(page)
  await knopf(page, 'Zug zurück').click()
  await expect(brett(page)).toHaveAttribute('data-fen', ANFANG)
  await expect(page.locator('.brett [data-symbol-feld]')).toHaveCount(0)

  // Zurücknehmen, während Stockfish noch überlegt: Die alte Antwort darf nicht mehr kommen.
  await tippe(page, 'e2', 'e4')
  await knopf(page, 'Zug zurück').click()
  await page.waitForTimeout(1500)
  expect(await fen(page)).toBe(ANFANG)

  await tippe(page, 'c2', 'c4')
  await anDerReihe(page)
  await knopf(page, 'Menü').click()
  await page.getByRole('button', { name: /^Neustart/ }).click()
  await page.getByRole('button', { name: /^Neustart.*erneut tippen$/ }).click()
  await expect(brett(page)).toHaveAttribute('data-fen', ANFANG)
  await expect(page.locator('html')).toHaveAttribute('data-ton', 'start')
})

test('Dein Plan: Ziel, beste Züge und Vorschau auf dem Brett', async ({ page }) => {
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await planOeffnen(page)
  await expect(coach(page).getByRole('region', { name: 'Beste Züge' })).toContainText('Bester Zug: ')
  await expect(page.getByRole('radiogroup', { name: 'Idee wählen' }).getByRole('radio')).toHaveCount(3)
  await expect(ideen(page).getByRole('button')).toHaveCount(10)
  await expect(page.locator('[data-pfeil][data-farbe="gruen"]')).toHaveCount(1)

  const vorher = await fen(page)
  await ideen(page).getByRole('button').nth(1).click()
  await expect(page.getByText('Vorschau, Zug 3 von 10')).toBeVisible()
  expect(await fen(page)).not.toBe(vorher)
  await knopf(page, 'Zur Partie').click()
  await expect(brett(page)).toHaveAttribute('data-fen', vorher)
})

test('Dein Plan bleibt stehen, sobald er da ist, und Stockfish hört bald auf zu rechnen', async ({ page }) => {
  // Zählt die Suchen, auf deren Antwort die App noch wartet. Oft beginnt die nächste schon, während die App den letzten
  // „bestmove“ liest. Deshalb wird gezählt und nicht nur gemerkt, ob Stockfish gerade rechnet.
  await page.addInitScript(() => {
    const suchen = { offen: 0 }
    Object.assign(window, { suchen })
    const bekannt = new WeakSet<Worker>()
    const sende = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (this: Worker, ...a: unknown[]) {
      if (!bekannt.has(this)) this.addEventListener('message', (e) => { if (String(e.data).startsWith('bestmove')) suchen.offen-- })
      bekannt.add(this)
      if (String(a[0]).startsWith('go ')) suchen.offen++
      return Reflect.apply(sende, this, a) as void
    }
  })
  await setzeFort(page, 'e2e4 e7e5', { einstellungen: { engine: { gruendlichkeit: 'normal' } } })
  await planOeffnen(page)
  // Die Texte und die Züge der Folge getrennt: Nennt Stockfish zu wenige Züge, kommen die fehlenden gleich darauf dazu.
  const plan = () => coach(page).getByRole('region', { name: /^(Dein Ziel|Beste Züge)$/ }).evaluateAll((teile) => {
    const folge = '[aria-label="Die nächsten Züge"]'
    const ohneFolge = (teil: Element) => {
      const kopie = teil.cloneNode(true) as Element
      kopie.querySelector(folge)?.remove()
      return kopie.textContent
    }
    return { texte: teile.map(ohneFolge), zuege: teile.flatMap((t) => [...t.querySelectorAll(`${folge} button`)].map((z) => z.getAttribute('aria-label'))) }
  })
  const zuerst = await plan()
  expect(zuerst.texte).toHaveLength(2)
  expect(zuerst.zuege.length).toBeGreaterThan(0)

  const rechnet = () => page.evaluate(() => (window as unknown as { suchen: { offen: number } }).suchen.offen)
  await expect.poll(rechnet, { timeout: 8000 }).toBe(0)
  await page.waitForTimeout(1500)
  expect(await rechnet()).toBe(0)
  const danach = await plan()
  expect(danach.texte).toEqual(zuerst.texte)
  // Jeder Zug steht mit Nummer und Seite da. Was schon zu sehen war, steht also noch an derselben Stelle.
  expect(danach.zuege).toEqual(expect.arrayContaining(zuerst.zuege))
  expect(danach.zuege).toHaveLength(10)
})

test('Tipp in drei Stufen, jede verrät mehr', async ({ page }) => {
  await starte(page)
  await knopf(page, 'Tipp').click()
  const tipp = page.getByRole('region', { name: 'Tipp' })
  const texte = new Set<string>()
  for (const stufe of [1, 2, 3]) {
    await expect(tipp.getByRole('heading')).toHaveText(`Tipp ${stufe} von 3`)
    await expect(tipp.getByRole('status')).not.toContainText('rechnet noch', { timeout: 20_000 })
    texte.add(await tipp.getByRole('status').innerText())
    if (stufe < 3) await tipp.getByRole('button', { name: 'Mehr verraten' }).click()
  }
  expect(texte.size).toBe(3)
  await expect(page.locator('[data-pfeil]')).toHaveCount(1)
})

test('Lernmodus: Frage mit drei Tipps vor dem Zug', async ({ page }) => {
  await starte(page, { lernmodus: true })
  const frage = page.getByRole('region', { name: 'Lernfrage' })
  await expect(frage.getByRole('heading')).toContainText('?')
  await frage.getByRole('button', { name: 'Tipp', exact: true }).click()
  await frage.getByRole('button', { name: 'Nächster Tipp' }).click()
  await frage.getByRole('button', { name: 'Nächster Tipp' }).click()
  await expect(frage.getByRole('listitem')).toHaveCount(3)
  await frage.getByRole('button').first().click()
  await expect(frage.getByRole('status')).toContainText(/^(Richtig|Nicht ganz)\./)
  await frage.getByRole('button', { name: 'Weiter' }).click()
  await expect(frage).toHaveCount(0)

  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await knopf(page, 'Frage zur neuen Stellung').click()
  await expect(frage).toBeVisible()
})

test('Mit Schwarz: Das Brett ist gedreht, und Stockfish beginnt', async ({ page }) => {
  await starte(page, { farbe: 'b' })
  await expect(page.getByRole('grid', { name: 'Schachbrett, Schwarz unten' })).toBeVisible()
  expect((await feld(page, 'h1').boundingBox())!.y).toBeLessThan((await feld(page, 'h8').boundingBox())!.y)
  const zuege = page.getByRole('group', { name: 'Züge der Partie' }).getByRole('button', { name: /^Zug/ })
  await expect(zuege).toHaveCount(1)
  // Der erste Zug gehört Stockfish und lässt sich nicht zurücknehmen.
  await expect(knopf(page, 'Zug zurück')).toBeDisabled()
  await tippe(page, 'g8', 'f6')
  await anDerReihe(page)
  await expect(zuege).toHaveCount(3)
})

test('Umwandlung: Figur wählen, danach stimmt der Vorsprung', async ({ page }) => {
  await setzeFort(page, 'a2a4 b7b5 a4b5 a7a6 b5a6 g8f6 a6a7 f6g8')
  await tippe(page, 'a7', 'b8')
  const wahl = page.getByRole('dialog', { name: 'Umwandlung' })
  await expect(wahl.getByRole('button', { name: /^(Dame|Springer|Turm|Läufer)$/ })).toHaveCount(4)
  await wahl.getByRole('button', { name: 'Umwandlung abbrechen' }).click({ position: { x: 5, y: 200 } })
  await expect(figurAuf(page, 'a7')).toHaveAttribute('data-art', 'wp')
  await tippe(page, 'a7', 'b8')
  await wahl.getByRole('button', { name: 'Springer' }).click()
  await expect(figurAuf(page, 'b8')).toHaveAttribute('data-art', 'wn')
  await expect(page.getByRole('img', { name: /^Du hast .* mehr$/ })).toBeVisible()
})

test('Matt beendet die Partie und führt zur Analyse', async ({ page }) => {
  await setzeFort(page, 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6')
  await tippe(page, 'h5', 'f7')
  const ergebnis = page.getByRole('region', { name: 'Ergebnis' })
  await expect(ergebnis.getByRole('heading', { name: 'Du hast gewonnen' })).toBeVisible()
  await expect(ergebnis).toContainText('Schachmatt')
  await expect(page.locator('html')).toHaveAttribute('data-ton', 'sieg')
  await expect(feld(page, 'e8')).toHaveAttribute('data-schach', '')
  // Für eine Elo waren das zu wenige eigene Züge.
  await expect(ergebnis).toContainText('Für eine Elo war die Partie zu kurz')
  await knopf(page, 'Analysieren').click()
  await expect(page).toHaveURL(/#\/analyse\/partie-test$/)
  await expect(page.getByRole('row', { name: /Genauigkeit/ })).toBeVisible({ timeout: 40_000 })
})

/** Sieben eigene Züge sind beurteilt. Der Mattzug ist der achte, erst damit reicht es für eine Elo. */
function vorDemMatt(coachReiter: 'zug' | 'naechste') {
  const uci = 'a2a3 a7a6 b2b3 h7h6 c2c3 a6a5 h2h3 b7b6 e2e4 e7e5 f1c4 b8c6 d1h5 g8f6'.split(' ')
  const urteil = { bewertung: 'gut' as const, gewinnVorher: 50, gewinnNachher: 45, verlust: 5, bestzug: null, besteFolge: [], folge: [], mattVorher: null, mattNachher: null }
  return { einstellungen: { coachReiter, laufendePartie: { id: 'partie-test', beginn: new Date().toISOString(), farbe: 'w' as const, stufe: 2, lernmodus: false, uci, urteile: uci.map(() => urteil) } } }
}

test('Nach der Partie steht deine Elo da, in Analyse und Fortschritt dieselbe', async ({ page }) => {
  await oeffne(page, '/partie', vorDemMatt('zug'))
  await tippe(page, 'h5', 'f7')
  const tafel = page.getByRole('region', { name: 'Ergebnis' }).getByRole('button', { name: /Deine Elo in dieser Partie/ })
  await expect(tafel).toContainText('Geschätzt aus deinen Zügen', { timeout: 20_000 })
  const zahl = Number((await tafel.textContent())!.match(/Etwa (\d+)/)![1])
  expect(zahl).toBeGreaterThan(800)
  expect(zahl).toBeLessThan(1400)
  await tafel.click()
  await expect(page.getByRole('dialog', { name: 'Deine Elo' })).toContainText('Es zählen nur Züge, die du allein findest.')
  await knopf(page, 'Schließen').click()

  await knopf(page, 'Analysieren').click()
  await expect(page.getByRole('row', { name: `Elo ${zahl} Stufe 2` })).toBeVisible({ timeout: 40_000 })
  await wechsle(page, '/fortschritt')
  await expect(page.getByRole('link', { name: new RegExp(`^Gewonnen .*Elo ${zahl}$`) })).toBeVisible()
})

test('Zeigt der Coach die Züge vorher, zählt die Partie als eine mit Hilfe', async ({ page }) => {
  await oeffne(page, '/partie', vorDemMatt('naechste'))
  await expect(ideen(page).first()).toBeVisible({ timeout: 20_000 })
  await tippe(page, 'h5', 'f7')
  const tafel = page.getByRole('region', { name: 'Ergebnis' }).getByRole('button', { name: /Deine Elo in dieser Partie/ })
  await expect(tafel).toContainText('Mit Hilfe gespielt', { timeout: 20_000 })
  await tafel.click()
  await expect(page.getByRole('dialog', { name: 'Deine Elo' })).toContainText('Deshalb zählt die Partie nicht zu deinem Schnitt.')
  await knopf(page, 'Schließen').click()
  await wechsle(page, '/fortschritt')
  await expect(page.getByRole('link', { name: /^Gewonnen .*, mit Hilfe/ })).toBeVisible()
  await expect(page.getByText(/^Deine Elo/)).toHaveCount(0)
})

test('Aufgeben und neue Partie', async ({ page }) => {
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await knopf(page, 'Menü').click()
  await page.getByRole('button', { name: /^Aufgeben/ }).click()
  await page.getByRole('button', { name: /^Aufgeben.*erneut tippen$/ }).click()
  const ergebnis = page.getByRole('region', { name: 'Ergebnis' })
  await expect(ergebnis).toContainText('Du hast aufgegeben.')
  await knopf(page, 'Neue Partie').click()
  await expect(brett(page)).toHaveAttribute('data-fen', ANFANG)
  await anDerReihe(page)
})

test('Nach dem Neuladen geht die Partie weiter', async ({ page }) => {
  await starte(page)
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  const stand = await fen(page)
  await page.goto('/')
  await page.getByRole('link', { name: /Fortsetzen/ }).click()
  await expect(brett(page)).toHaveAttribute('data-fen', stand)
  await anDerReihe(page)
})

test('Züge durchblättern und als PGN speichern', async ({ page }) => {
  await setzeFort(page, 'e2e4 e7e5 g1f3 b8c6')
  await knopf(page, 'Einen Zug zurückblättern').click()
  await expect(figurAuf(page, 'c6')).toHaveCount(0)
  await page.getByRole('button', { name: 'Zug 1, Weiß: Bauer nach e4' }).click()
  await expect(brett(page)).toHaveAttribute('data-fen', /^rnbqkbnr\/pppppppp\/8\/8\/4P3/)
  await knopf(page, 'Zur Partie').click()
  await expect(figurAuf(page, 'c6')).toHaveCount(1)

  await knopf(page, 'Menü').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /^Partie (teilen|als Datei speichern)$/ }).click()
  const datei = await download
  expect(datei.suggestedFilename()).toBe('zentrum-partie.pgn')
  expect(readFileSync(await datei.path(), 'utf8')).toContain('1. e4 e5 2. Nf3 Nc6')
})

test('Felder-Ansicht färbt das Brett aus der echten Stellung', async ({ page }) => {
  await setzeFort(page, 'e2e4 e7e5')
  await knopf(page, 'Felder').click()
  await schalte(page, /^Zentrumskontrolle/)
  await expect(page.getByRole('switch', { name: /d4: du/ })).toBeChecked()
  await knopf(page, 'Schließen').click()
  await expect(page.locator('.brett [data-markierung="zentrum"]').first()).toBeVisible()
})
