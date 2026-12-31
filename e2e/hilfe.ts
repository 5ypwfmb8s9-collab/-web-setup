// Gemeinsame Handgriffe der Browsertests.
import { readFileSync } from 'node:fs'
import { expect, test as basis, type Locator, type Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { aufgabenStellung, ausDaten, type Aufgabendaten, type Raetsel } from '../src/taktik/aufgaben'
import type { Einstellungen } from '../src/speicher/einstellungen'
import type { Aktivitaet } from '../src/fortschritt/statistik'
import type { GespeichertePartie } from '../src/speicher/partien'

/** Jede Fehlermeldung im Browser lässt den Test scheitern, außer sie gehört zum Test. */
export const test = basis.extend<{ erlaubteMeldungen: RegExp[] }>({
  erlaubteMeldungen: [async ({ page }, use) => {
    const meldungen: string[] = []
    const erlaubt: RegExp[] = []
    page.on('pageerror', (e) => meldungen.push(e.message))
    page.on('console', (m) => {
      // Die Bilddatei, über die oeffne() in die Datenbank schreibt, hat kein eigenes Symbol. Das liegt nicht an der App.
      if (m.location().url.endsWith('/favicon.ico')) return
      if (m.type() === 'error' || m.type() === 'warning') meldungen.push(`${m.text()} ${m.location().url}`)
    })
    await use(erlaubt)
    expect(meldungen.filter((m) => !erlaubt.some((r) => r.test(m))), 'Fehlermeldungen im Browser').toEqual([])
  }, { auto: true }],
})
export { expect }

interface Saat {
  einstellungen?: { [N in keyof Einstellungen]?: Partial<Einstellungen[N]> }
  aktivitaeten?: Omit<Aktivitaet, 'id'>[]
  partien?: GespeichertePartie[]
}

/** Schreibt vor dem Start der App in ihre Datenbank und öffnet dann die Seite. Die zweite Kopie der App wird geleert, sonst gälte sie als der neuere Stand. */
export async function oeffne(page: Page, pfad: string, { einstellungen = {}, aktivitaeten = [], partien = [] }: Saat = {}): Promise<void> {
  await page.goto('./favicon.svg')
  await page.evaluate(async (d) => {
    localStorage.clear()
    const db = await new Promise<IDBDatabase>((ok, schade) => {
      const a = indexedDB.open('zentrum', 1)
      a.onupgradeneeded = () => {
        a.result.createObjectStore('partien', { keyPath: 'id' })
        a.result.createObjectStore('aktivitaeten', { keyPath: 'id', autoIncrement: true })
        a.result.createObjectStore('einstellungen', { keyPath: 'name' })
      }
      a.onsuccess = () => ok(a.result)
      a.onerror = () => schade(a.error)
    })
    const tx = db.transaction(['partien', 'aktivitaeten', 'einstellungen'], 'readwrite')
    for (const [name, wert] of Object.entries(d.einstellungen)) tx.objectStore('einstellungen').put({ name, wert })
    for (const a of d.aktivitaeten) tx.objectStore('aktivitaeten').put(a)
    for (const p of d.partien) tx.objectStore('partien').put(p)
    await new Promise((ok) => (tx.oncomplete = ok))
    db.close()
  }, { einstellungen: { engine: { gruendlichkeit: 'schnell' }, ...einstellungen }, aktivitaeten, partien })
  await page.goto(`./#${pfad}`)
}

/** Wechselt innerhalb der laufenden App die Seite und wartet, bis die neue ganz da ist. */
export async function wechsle(page: Page, pfad: string): Promise<void> {
  await page.evaluate(async (ziel) => {
    if (location.hash === `#${ziel}`) return
    const da = new Promise((ok) => window.addEventListener('hashchange', ok, { once: true }))
    location.hash = ziel
    await da
  }, pfad)
  await expect(page.locator('html[data-wechsel]')).toHaveCount(0)
}

/** Ein gespieltes Stück einer Tondatei: wo es liegt, wie laut es wird und wann es hörbar einsetzt (in Sekunden). */
interface Gehoert { ab: number; signal: boolean; spitze: number; einsatz: number }
declare global {
  interface Window { gehoert: Gehoert[]; berechnet: number }
}

/**
 * Hört mit, welche Stücke der Tondateien erklingen. Bei den Figuren liegt der Schlag beim Ziehen bei 0, das Knistern
 * dahinter. Die Dateien der Signale sind viel länger. Vor dem Öffnen der App aufrufen.
 */
export async function hoereMit(page: Page) {
  await page.addInitScript(() => {
    window.gehoert = []
    window.berechnet = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (wann, ab = 0, dauer) {
      const { duration, sampleRate } = this.buffer!
      const werte = this.buffer!.getChannelData(0).subarray(ab * sampleRate, (ab + (dauer ?? duration)) * sampleRate)
      window.gehoert.push({
        ab,
        signal: duration > 5,
        spitze: werte.reduce((m, w) => Math.max(m, Math.abs(w)), 0),
        einsatz: werte.findIndex((w) => Math.abs(w) > 0.02) / sampleRate,
      })
      start.call(this, wann, ab, dauer)
    }
    const schwinge = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (wann) {
      window.berechnet++
      schwinge.call(this, wann)
    }
  })
  return {
    knistern: () => page.evaluate(() => window.gehoert.filter((g) => !g.signal && g.ab > 0).map((g) => g.ab)),
    signale: () => page.evaluate(() => window.gehoert.filter((g) => g.signal)),
    berechnet: () => page.evaluate(() => window.berechnet),
    vergiss: () => page.evaluate(() => void window.gehoert.splice(0)),
  }
}

/** Knopf mit genau dieser Beschriftung. */
export const knopf = (page: Page, name: string): Locator => page.getByRole('button', { name, exact: true })

// ---------- Brett ----------
export const brett = (page: Page): Locator => page.getByRole('grid')
export const feld = (page: Page, name: string): Locator => page.locator(`[data-square="${name}"]`)
export const figurAuf = (page: Page, name: string): Locator => page.locator(`.brett [data-feld="${name}"]`)
export const fen = async (page: Page): Promise<string> => (await brett(page).getAttribute('data-fen')) ?? ''

/** Zug durch Antippen: erst die Figur, dann das Ziel. */
export async function tippe(page: Page, von: string, nach: string): Promise<void> {
  await feld(page, von).click()
  await feld(page, nach).click()
}

/** Zug durch Ziehen, auf dem Handy mit dem Finger, sonst mit der Maus. */
export async function ziehe(page: Page, von: string, nach: string, finger: boolean): Promise<void> {
  const mitte = async (name: string) => {
    const k = (await feld(page, name).boundingBox())!
    return { x: k.x + k.width / 2, y: k.y + k.height / 2 }
  }
  const a = await mitte(von)
  const b = await mitte(nach)
  const punkte = [0.25, 0.5, 0.75, 1].map((t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }))
  if (!finger) {
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    for (const p of punkte) await page.mouse.move(p.x, p.y)
    await page.mouse.up()
    return
  }
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] })
  for (const p of punkte) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/** Hält einen Knopf `ms` lang gedrückt, auf dem Handy mit dem Finger, sonst mit der Maus. */
export async function halte(page: Page, ziel: Locator, finger: boolean, ms = 1000): Promise<void> {
  // hover() wartet, bis der Knopf ruht, zum Beispiel nach dem Öffnen eines Menüs.
  await ziel.hover()
  if (!finger) {
    await page.mouse.down()
    await page.waitForTimeout(ms)
    await page.mouse.up()
    return
  }
  const k = (await ziel.boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: k.x + k.width / 2, y: k.y + k.height / 2 }] })
  await page.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/** Klappt die Suche im Kopf der Seite auf und gibt ihr Feld zurück. */
export async function sucheOeffnen(page: Page): Promise<Locator> {
  await knopf(page, 'Eröffnung suchen').click()
  return page.getByRole('searchbox', { name: 'Eröffnung suchen' })
}

/** Wartet, bis du am Zug bist und die neue Seite fertig hereingeglitten ist. */
export async function anDerReihe(page: Page): Promise<void> {
  await expect(page.locator('html[data-wechsel]')).toHaveCount(0)
  await expect(page.locator('.brett[data-aktiv]')).toBeVisible({ timeout: 30_000 })
}

/** Schalter werden wie von Hand über ihre Beschriftung umgelegt. */
export async function schalte(page: Page, name: string | RegExp): Promise<void> {
  await page.locator('label').filter({ has: page.getByRole('switch', { name }) }).click()
}

// ---------- Partie ----------
interface PartieWahl { farbe?: 'w' | 'b'; stufe?: number; lernmodus?: boolean }

export async function starte(page: Page, { farbe = 'w', stufe = 1, lernmodus = false }: PartieWahl = {}, saat: Saat = {}): Promise<void> {
  await oeffne(page, '/partie/neu', { ...saat, einstellungen: { spiel: { farbe, stufe, lernmodus }, ...saat.einstellungen } })
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await expect(page).toHaveURL(/#\/partie$/)
  await anDerReihe(page)
}

/** Setzt eine angefangene Partie fort. */
export async function setzeFort(page: Page, uci: string, saat: Saat = {}): Promise<void> {
  const laufendePartie = { id: 'partie-test', beginn: '2026-12-22T10:00:00.000Z', farbe: 'w' as const, stufe: 1, lernmodus: false, uci: uci.split(' '), urteile: [] }
  await oeffne(page, '/partie', { ...saat, einstellungen: { laufendePartie, ...saat.einstellungen } })
  await anDerReihe(page)
}

export const coach = (page: Page): Locator => page.getByRole('region', { name: 'Coach' })
export const ideen = (page: Page): Locator => page.getByRole('group', { name: 'Die nächsten Züge' })
/** Öffnet den Reiter „Dein Plan“ und wartet, bis Stockfish ein Ziel und die besten Züge gefunden hat. */
export async function planOeffnen(page: Page, timeout = 20_000): Promise<void> {
  await page.getByRole('radio', { name: 'Dein Plan' }).click()
  await expect(coach(page).getByRole('region', { name: 'Dein Ziel' })).toBeVisible({ timeout })
}

// ---------- Aufgaben ----------
let vorrat: Map<string, Raetsel> | null = null

/** Alle Aufgaben, auffindbar über die Stellung, die auf dem Brett zu lösen ist. */
export function aufgaben(): Map<string, Raetsel> {
  if (vorrat) return vorrat
  const lies = (datei: string) => JSON.parse(readFileSync(new URL(`../src/taktik/${datei}`, import.meta.url), 'utf8')) as Aufgabendaten
  vorrat = new Map([...ausDaten(lies('aufgaben.json')), ...ausDaten(lies('eigene.json'), 'eigen'), ...ausDaten(lies('matts.json'), 'zusatz'), ...ausDaten(lies('angriffe.json'), 'angriff')].map((r) => [aufgabenStellung(r).fen, r]))
  return vorrat
}

/** Die Aufgabe, die gerade auf dem Brett steht und auf die Lösung wartet. */
export async function aufgabeAufDemBrett(page: Page): Promise<Raetsel> {
  await anDerReihe(page)
  const r = aufgaben().get(await fen(page))
  if (!r) throw new Error('Diese Stellung gehört zu keiner Aufgabe.')
  return r
}

export async function spieleUci(page: Page, uci: string): Promise<void> {
  await tippe(page, uci.slice(0, 2), uci.slice(2, 4))
  if (uci[4]) await page.getByRole('dialog', { name: 'Umwandlung' }).getByRole('button', { name: { q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer' }[uci[4]]! }).click()
}

/** Spielt alle eigenen Züge der Lösung und wartet dazwischen auf den Gegner. */
export async function loese(page: Page, r: Raetsel): Promise<void> {
  for (let i = 1; i < r.zuege.length; i += 2) {
    await anDerReihe(page)
    const vorher = await fen(page)
    await spieleUci(page, r.zuege[i])
    await expect(brett(page)).not.toHaveAttribute('data-fen', vorher)
  }
}

/** Ein erlaubter Zug, der die Aufgabe nicht löst. */
export async function spieleFalsch(page: Page, r: Raetsel): Promise<void> {
  await anDerReihe(page)
  const spiel = new Chess(await fen(page))
  const falsch = spiel.moves({ verbose: true }).find((z) => !z.promotion && !z.san.endsWith('#') && z.lan !== r.zuege[1])!
  await tippe(page, falsch.from, falsch.to)
}

/** Ragt etwas seitlich über den Bildschirm hinaus? */
export const ueberbreite = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
