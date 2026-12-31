// Der fertige Build, ausgeliefert wie auf GitHub Pages: installierbar, offline, mit großem Netz und neuen Fassungen.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { VOLL_BYTES } from '../src/engine/netz'
import { GUT, SCHLUESSEL, stelleNach } from './claude'
import { anDerReihe, aufgabeAufDemBrett, coach, expect, halte, knopf, loese, oeffne, planOeffnen, starte, test as basis, tippe, wechsle } from './hilfe'
import { BAU, pages, type Pages } from './pages'

const test = basis.extend<{ server: Pages }>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright verlangt hier ein Objektmuster.
  server: async ({}, gib) => {
    const server = await pages()
    await gib(server)
    await server.aus()
  },
  baseURL: async ({ server }, gib) => gib(server.adresse),
})

const OHNE_NETZ = [/ERR_CONNECTION_REFUSED/, /ERR_INTERNET_DISCONNECTED/, /ERR_CONNECTION_RESET/, /ERR_EMPTY_RESPONSE/, /ERR_FAILED/]

/** Wartet, bis der Service Worker alles gespeichert hat und die Seite bedient. */
const bereitFuerOffline = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
const speicher = (page: Page) => page.evaluate(() => caches.keys())
const vorschlaege = (page: Page) => planOeffnen(page, 40_000)
const laufendeEngines = (page: Page) => page.workers().map((w) => new URL(w.url()).pathname.split('/').pop())
/** Der Coach rechnet mit diesem Netz. Der Gegner benutzt immer das kleine und läuft daneben. */
const rechnetNurMit = (page: Page, datei: string) => expect.poll(() => laufendeEngines(page).sort(), { timeout: 20_000 }).toEqual([datei, 'stockfish.js'].sort())

test('Der Browser hält die App für installierbar', async ({ page }) => {
  await page.goto('./')
  await bereitFuerOffline(page)
  const cdp = await page.context().newCDPSession(page)
  const { errors, data } = await cdp.send('Page.getAppManifest')
  expect(errors).toEqual([])
  expect(JSON.parse(data!)).toMatchObject({ name: 'Zentrum – Schach lernen', display: 'standalone' })
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  // Testfenster sind immer privat. Das ist der einzige erlaubte Hinderungsgrund.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([])
})

test('Die Lizenztexte liegen bei und sind verlinkt', async ({ page }) => {
  await page.goto('./#/mehr/ueber')
  const lies = async (name: string) => {
    const adresse = await page.getByRole('link', { name }).evaluate((a: HTMLAnchorElement) => a.href)
    const antwort = await page.request.get(adresse)
    expect(antwort.headers()['content-type']).toContain('text/plain')
    return antwort.text()
  }
  expect(await lies('von Stockfish')).toContain('GNU GENERAL PUBLIC LICENSE')
  const pakete = await lies('der übrigen Pakete')
  for (const name of ['react', 'react-dom', 'chess.js', 'lucide-react', '@anthropic-ai/sdk']) expect(pakete).toContain(name)
  for (const satz of ['Permission is hereby granted', 'Apache License', 'Redistribution and use', 'ISC']) expect(pakete).toContain(satz)
})

test('Nach dem ersten Besuch läuft alles ohne Internet', async ({ page, server, erlaubteMeldungen }) => {
  erlaubteMeldungen.push(...OHNE_NETZ)
  await oeffne(page, '/')
  await bereitFuerOffline(page)
  // Das große Netz kommt nur auf Wunsch.
  expect(server.anfragen).not.toContain('engine/stockfish-voll.wasm')
  await server.aus()

  await page.goto('about:blank')
  await page.goto('./#/partie/neu')
  await knopf(page, 'Partie starten').click()
  await anDerReihe(page)
  await tippe(page, 'e2', 'e4')
  await expect(coach(page)).toContainText('besetzt das Zentrum', { timeout: 20_000 })
  await anDerReihe(page)
  await vorschlaege(page)

  for (const thema of ['fork', 'matt', 'angriff']) {
    await wechsle(page, `/aufgaben/t/${thema}`)
    await loese(page, await aufgabeAufDemBrett(page))
    await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  }
  await wechsle(page, '/level/1')
  await loese(page, await aufgabeAufDemBrett(page))
  await expect(page.getByRole('heading', { name: 'Gelöst' })).toBeVisible()
  await wechsle(page, '/lernen/3')
  await knopf(page, 'Jetzt üben').click()
  await anDerReihe(page)
  // Jede Figur und jedes Symbol ist da.
  expect(await page.evaluate(() => [...document.images].filter((b) => b.complete && b.naturalWidth === 0).length)).toBe(0)
})

test('Große Fassung von Stockfish: laden, ohne Internet damit rechnen, wieder löschen', async ({ page, server, erlaubteMeldungen }) => {
  erlaubteMeldungen.push(...OHNE_NETZ)
  await oeffne(page, '/mehr/stockfish')
  await bereitFuerOffline(page)
  await knopf(page, 'Große Fassung laden (95 MB)').click()
  // Der volle Balken endet mit einem Haken, erst danach steht dort das Löschen.
  await expect(page.getByText('Der Coach rechnet ab jetzt damit.')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Liegt auf deinem Gerät.')).toBeVisible()
  await expect(knopf(page, 'Große Fassung löschen')).toBeVisible()
  await expect(page.getByRole('radio', { name: /^Große Fassung/ })).toBeChecked()
  expect(server.anfragen.filter((a) => a === 'engine/stockfish-voll.wasm')).toHaveLength(1)
  await server.aus()

  await page.goto('about:blank')
  await page.goto('./#/partie/neu')
  await knopf(page, 'Partie starten').click()
  await anDerReihe(page)
  await vorschlaege(page)
  await rechnetNurMit(page, 'stockfish-gross.js')

  await wechsle(page, '/mehr/stockfish')
  await halte(page, knopf(page, 'Große Fassung löschen'), true)
  await expect(knopf(page, 'Große Fassung laden (95 MB)')).toBeVisible()
  expect((await speicher(page)).filter((n) => n.startsWith('zentrum-netz'))).toEqual([])
  await wechsle(page, '/partie')
  await tippe(page, 'e2', 'e4')
  await anDerReihe(page)
  await expect(coach(page).getByRole('region', { name: 'Dein Ziel' })).toBeVisible({ timeout: 40_000 })
  await rechnetNurMit(page, 'stockfish.js')
})

test('Große Fassung von Stockfish: Abbrechen und ein abgerissener Download', async ({ page, server, erlaubteMeldungen }) => {
  erlaubteMeldungen.push(...OHNE_NETZ, /ERR_CONTENT_LENGTH_MISMATCH/, /ERR_INCOMPLETE_CHUNKED_ENCODING/)
  let trenne = () => {}
  server.ersetze('engine/stockfish-voll.wasm', (a) => {
    a.writeHead(200, { 'content-type': 'application/wasm', 'content-length': VOLL_BYTES })
    a.write(Buffer.alloc(VOLL_BYTES / 4))
    trenne = () => a.destroy()
  })
  await oeffne(page, '/mehr/stockfish')
  const laden = knopf(page, 'Große Fassung laden (95 MB)')
  const balken = page.getByRole('progressbar', { name: 'Große Fassung wird geladen' })
  await laden.click()
  await expect(balken).toHaveAttribute('aria-valuenow', '25')
  // Der Download läuft weiter, während man woanders ist.
  await wechsle(page, '/lernen')
  await wechsle(page, '/mehr/stockfish')
  await expect(balken).toHaveAttribute('aria-valuenow', '25')
  await knopf(page, 'Abbrechen').click()
  await expect(laden).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)

  await laden.click()
  await expect(balken).toHaveAttribute('aria-valuenow', '25')
  trenne()
  await expect(page.getByRole('alert')).toContainText('Prüf deine Internetverbindung und lade noch einmal.')
  await expect(laden).toBeVisible()
  await expect(page.getByRole('radio', { name: /^Kleine Fassung/ })).toBeChecked()
})

test('Startet das große Netz nicht, rechnet der Coach ohne Pause mit dem kleinen weiter', async ({ page, server, erlaubteMeldungen }) => {
  erlaubteMeldungen.push(/WebAssembly/)
  // Richtige Länge, aber kein Netz: Die Engine kann damit nicht starten.
  server.ersetze('engine/stockfish-voll.wasm', (a) => a.writeHead(200, { 'content-type': 'application/wasm', 'content-length': VOLL_BYTES }).end(Buffer.alloc(VOLL_BYTES)))
  await page.clock.install()
  await oeffne(page, '/mehr/stockfish')
  await bereitFuerOffline(page)
  await knopf(page, 'Große Fassung laden (95 MB)').click()
  await expect(page.getByText('Liegt auf deinem Gerät.')).toBeVisible({ timeout: 30_000 })
  await wechsle(page, '/partie/neu')
  await knopf(page, 'Partie starten').click()
  await anDerReihe(page)
  const beginn = Date.now()
  await vorschlaege(page)
  expect(Date.now() - beginn).toBeLessThan(8_000)
  expect(laufendeEngines(page)).toContain('stockfish.js')

  // Nach einer halben Minute gibt die App auf, stellt die Wahl zurück und erklärt, warum.
  await wechsle(page, '/mehr/stockfish')
  await page.clock.fastForward(31_000)
  await expect(page.getByRole('alert')).toContainText('Die große Fassung startet auf diesem Gerät nicht')
  await expect(page.getByRole('radio', { name: /^Kleine Fassung/ })).toBeChecked()
  expect(laufendeEngines(page)).not.toContain('stockfish-gross.js')
})

test('Eine neue Fassung kommt beim nächsten Öffnen an, Fortschritt und großes Netz bleiben', async ({ page, server, erlaubteMeldungen }) => {
  erlaubteMeldungen.push(...OHNE_NETZ, /status of 404/)
  await oeffne(page, '/mehr', {
    einstellungen: { taktikWertung: { wertung: 1234, anzahl: 5 } },
    aktivitaeten: [{ zeit: new Date().toISOString(), typ: 'taktik', thema: 'fork', themen: ['fork'], richtig: true, raetselId: 'q3oXU', wertung: 1234 }],
  })
  await bereitFuerOffline(page)
  const [alt] = (await speicher(page)).filter((n) => n.startsWith('zentrum-app-'))
  await page.evaluate(() => caches.open('zentrum-netz-19').then((c) => c.put('probe', new Response('95 MB'))))

  // Neue Namen für alle Dateien, wie nach jeder Änderung am Code. Die alten gibt es nicht mehr.
  const namen = readdirSync(join(BAU, 'assets'))
  const neu = (text: string) => namen.reduce((t, n) => t.replaceAll(n, `neu-${n}`), text)
  const lies = (pfad: string) => readFileSync(join(BAU, pfad), 'utf8')
  for (const n of namen) {
    server.ersetze(`assets/${n}`, (a) => a.writeHead(404).end())
    // Schriften sind keine Texte und gehen unverändert hinaus.
    const schrift = n.endsWith('.woff2')
    const art = schrift ? 'font/woff2' : n.endsWith('.css') ? 'text/css' : 'text/javascript'
    server.ersetze(`assets/neu-${n}`, (a) => a.writeHead(200, { 'content-type': art }).end(schrift ? readFileSync(join(BAU, 'assets', n)) : neu(lies(`assets/${n}`))))
  }
  server.ersetze('index.html', (a) => a.writeHead(200, { 'content-type': 'text/html' }).end(neu(lies('index.html')).replace(/<title>.*?<\/title>/, '<title>Neue Fassung</title>')))
  server.ersetze('sw.js', (a) => a.writeHead(200, { 'content-type': 'text/javascript' }).end(neu(lies('sw.js')).replace(/const FASSUNG = '.*?'/, "const FASSUNG = 'neu'")))

  // Die alte Fassung ist noch offen, während im Hintergrund die neue eintrifft.
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r!.update()))
  await expect.poll(() => speicher(page)).toEqual(expect.arrayContaining(['zentrum-app-neu', 'zentrum-netz-19']))
  await expect.poll(() => speicher(page)).not.toContain(alt)
  // Was die alte noch nachladen müsste, gibt es nicht mehr. Sie startet dann von selbst neu.
  // Der Browser selbst merkt sich Dateien von GitHub Pages noch zehn Minuten, die sind hier vorbei.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.clearBrowserCache')
  await page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('link', { name: 'Aufgaben' }).click()
  await expect(page).toHaveTitle('Neue Fassung')
  await wechsle(page, '/aufgaben/t/fork')
  await aufgabeAufDemBrett(page)

  await server.aus()
  await page.goto('about:blank')
  await page.goto('./#/aufgaben/uebersicht')
  await expect(page).toHaveTitle('Neue Fassung')
  await expect(page.getByText('1234', { exact: true })).toBeVisible()
})

test('Der Schlüssel für Claude kann nur zu Anthropic, und die Erklärung kommt auch im fertigen Build', async ({ page, erlaubteMeldungen }) => {
  erlaubteMeldungen.push(/Content Security Policy|violates the following/)
  const claude = await stelleNach(page)
  await starte(page, {}, { einstellungen: { ki: { schluessel: SCHLUESSEL } } })
  await tippe(page, 'e2', 'e4')
  await expect(coach(page)).toContainText(GUT, { timeout: 20_000 })
  expect(claude.anfragen.length).toBeGreaterThan(0)
  const gesperrt = await page.evaluate(() => new Promise((ok) => {
    document.addEventListener('securitypolicyviolation', (e) => ok(`${e.effectiveDirective} ${e.blockedURI}`))
    fetch('https://example.com/').catch(() => undefined)
  }))
  expect(gesperrt).toBe('connect-src https://example.com/')
})

test.describe('Ohne Service Worker, etwa beim allerersten Besuch', () => {
  test.use({ serviceWorkers: 'block' })
  test('läuft auch das große Netz', async ({ page, erlaubteMeldungen }) => {
    erlaubteMeldungen.push(/Service Worker registration blocked/)
    await oeffne(page, '/mehr/stockfish')
    await knopf(page, 'Große Fassung laden (95 MB)').click()
    await expect(page.getByText('Liegt auf deinem Gerät.')).toBeVisible({ timeout: 30_000 })
    await wechsle(page, '/partie/neu')
    await knopf(page, 'Partie starten').click()
    await anDerReihe(page)
    await vorschlaege(page)
    await rechnetNurMit(page, 'stockfish-gross.js')
  })
})
