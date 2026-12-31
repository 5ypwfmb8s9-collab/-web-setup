import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { analysierePartie } from '../src/analyse/partie'
import { ausRoh, loesungen, uciIn, type Aufbauaufgabe, type RohAufbau } from '../src/aufbau/aufgabe'
import { EINHEIT, fenVon } from '../src/aufbau/auswahl'
import { mattplaene } from '../src/aufbau/bild'
import { FRAGEN, abwehrfrage, drohfrage, helferDa, luecke } from '../src/aufbau/denkfolge'
import type { EigenerAufbau } from '../src/aufbau/eigene'
import { VORHABEN, ablauf, mattfolge, passt, vorhabenNr, vorhabenOptionen, type Schritt, type Stufe, type Uebungsart } from '../src/aufbau/uebung'
import { spieleUci as ausUci } from '../src/game/notation'
import { anDerReihe, brett, expect, feld, fen, knopf, oeffne, spieleUci, test, ueberbreite } from './hilfe'

const ALLE = (JSON.parse(readFileSync(new URL('../src/aufbau/aufgaben.json', import.meta.url), 'utf8')) as RohAufbau[]).map(ausRoh)
const finde = (art: Uebungsart, wo: (a: Aufbauaufgabe) => boolean = () => true) => ALLE.find((a) => passt(a, art, fenVon(a)) && wo(a))!
const seite = (page: Page) => page.getByRole('region', { name: 'Matt aufbauen' })
const waehle = (page: Page, text: string) => seite(page).getByRole('button', { name: text, exact: true }).click()
const andere = (c: string) => (c === 'w' ? 'b' : 'w')

/** Löst die Schritte einer Stellung richtig, so wie die App sie berechnet hat. */
async function loese(page: Page, a: Aufbauaufgabe, schritte: Schritt[]): Promise<void> {
  const start = fenVon(a)
  const ich = new Chess(start).turn()
  const l = loesungen(start, a.zuege)[0]
  await expect(brett(page)).toHaveAttribute('data-fen', start, { timeout: 15_000 })
  for (const s of schritte) {
    if (s === 'zug') {
      const weg = l ? l.weg.filter((z) => z.color === ich) : a.art === 'sofort' ? mattfolge(start).slice(0, 1) : [ausUci(new Chess(start), a.zuege[0].uci)!]
      for (const z of weg) {
        // Erst wenn der Gegner geantwortet hat, steht die nächste Stellung da.
        await expect(brett(page)).toHaveAttribute('data-fen', z.before, { timeout: 15_000 })
        await anDerReihe(page)
        // Wer die Figur gerade gefunden hat, muss sie nicht noch einmal antippen.
        const gefunden = z === weg[0] && schritte.some((x) => x === 'fehlt' || x === 'zuerst')
        if (gefunden) await expect(feld(page, z.from)).toHaveAttribute('aria-selected', 'true')
        else await feld(page, z.from).click()
        await feld(page, z.to).click()
        await expect(brett(page)).not.toHaveAttribute('data-fen', z.before)
      }
    } else if (s === 'matt') {
      await waehle(page, 'Ja')
      await feld(page, mattplaene(await fen(page), ich)[0].mattfeld).click()
    } else if (s === 'mattfeld') await feld(page, l.plan.mattfeld).click()
    else if (s === 'hilft') await feld(page, helferDa(start, l)[0]).click()
    else if (s === 'fehlt' || s === 'zuerst') await feld(page, l.zug.from).click()
    else {
      if (s === 'abwehr') await expect(seite(page)).toContainText(FRAGEN[4], { timeout: 10_000 })
      const jetzt = await fen(page)
      const f = s === 'droht' ? drohfrage(start, ich, a.droht) : s === 'abwehr' ? abwehrfrage(jetzt, mattplaene(jetzt, ich)[0], ich, l.wert.folge[0]) : { optionen: vorhabenOptionen, richtig: vorhabenNr(a) }
      await waehle(page, f.optionen[f.richtig])
      await knopf(page, 'Weiter').click()
    }
  }
}

const UEBUNGEN: [Uebungsart, Stufe, string][] = [['feld', 1, 'Eine Figur, ein Zug'], ['figur', 1, 'Welche Figur fehlt?'], ['figur', 2, 'mit eigenem Mattfeld'], ['reihenfolge', 1, 'Was kommt zuerst?'], ['drohung', 2, 'Droht jetzt Matt?'], ['lohnt', 2, 'Lohnt sich der Aufbau?']]
for (const [art, stufe, name] of UEBUNGEN) {
  test(`Matt aufbauen: ${name} lässt sich ganz durchspielen`, async ({ page }) => {
    const a = finde(art, (x) => art !== 'lohnt' || x.art === 'anders')
    await oeffne(page, `/aufgaben/aufbau/${a.id}/${art}/${stufe}`)
    await loese(page, a, ablauf(art, stufe, false))
    await expect(knopf(page, 'Nächste Stellung')).toBeInViewport({ ratio: 1, timeout: 10_000 })
    expect(await ueberbreite(page)).toBe(0)
    await page.reload()
    await expect(page.getByRole('img', { name: `Stellung 2 von ${EINHEIT}` })).toBeVisible()
  })
}

test('Matt aufbauen: Ein Antippen genügt, danach zeigen Vorher und Nachher, was der Zug verändert hat', async ({ page }) => {
  await oeffne(page, '/aufgaben')
  await page.getByRole('link', { name: /^Matt aufbauen/ }).click()
  await expect(page).toHaveURL(/#\/aufgaben\/aufbau\/a\w+\/feld\/1$/, { timeout: 15_000 })
  const a = ALLE.find((x) => page.url().includes(`/${x.id}/`))!
  // Die erste Stellung ist die leichteste: Mattfeld markiert, ein Zug genügt.
  const l = loesungen(fenVon(a), a.zuege)[0]
  await expect(feld(page, l.plan.mattfeld).locator('[data-markierung]')).toBeAttached({ timeout: 10_000 })
  await expect(seite(page)).toContainText(`Auf ${l.plan.mattfeld} willst du mattsetzen.`)
  await loese(page, a, ['zug'])
  const wahl = page.getByRole('radiogroup', { name: 'Vergleich' })
  await expect(wahl).toBeVisible({ timeout: 10_000 })
  const nachher = await fen(page)
  await wahl.getByRole('radio', { name: 'Vorher' }).click()
  await expect(brett(page)).not.toHaveAttribute('data-fen', nachher)
  await wahl.getByRole('radio', { name: 'Nachher' }).click()
  await expect(brett(page)).toHaveAttribute('data-fen', nachher)

  // Der Weg dorthin, Zug für Zug, und die fünf Fragen mit ihren Antworten.
  await knopf(page, 'So entstand der Angriff').click()
  await expect(seite(page)).toContainText(/Zug 1 von \d/)
  await knopf(page, 'Die fünf Fragen').click()
  const letzte = seite(page).getByRole('button', { name: /^Was kann mein Gegner dagegen tun\?/ })
  await letzte.click()
  await expect(letzte).toHaveAttribute('aria-pressed', 'true')
  await knopf(page, 'Nächste Stellung').click()
  await expect(page).not.toHaveURL(new RegExp(a.id))
})

test('Matt aufbauen: Ein falscher Zug wird erklärt, danach geht es sofort weiter, auch mit Tipps', async ({ page }) => {
  const a = finde('feld')
  const start = fenVon(a)
  const ich = new Chess(start).turn()
  await oeffne(page, `/aufgaben/aufbau/${a.id}/feld/2`)
  await expect(brett(page)).toHaveAttribute('data-fen', start, { timeout: 15_000 })
  // Ein Zug, den Stockfish deutlich schlechter findet: Die Dame lässt sich einfach schlagen.
  const falsch = new Chess(start).moves({ verbose: true }).filter((z) => z.piece === 'q' && !uciIn(a.zuege, z))
    .find((z) => new Chess(z.after).moves({ verbose: true }).some((g) => g.captured === 'q' && !new Chess(g.after).isAttacked(g.to, ich)))!
  for (const nr of [1, 2]) {
    await anDerReihe(page)
    await spieleUci(page, falsch.lan)
    await expect(seite(page).getByRole('status').filter({ hasText: /./ })).toBeVisible({ timeout: 20_000 })
    await expect(brett(page)).toHaveAttribute('data-fen', start, { timeout: 20_000 })
    if (nr === 2) await expect(seite(page).getByRole('button', { name: 'Erst eine einfachere Stellung' })).toBeVisible()
  }
  for (const nr of [1, 2, 3]) {
    await page.getByRole('button', { name: nr === 1 ? 'Tipp' : 'Mehr Tipp', exact: true }).click()
    await expect(seite(page)).toContainText(`Tipp ${nr} von 3`)
  }
  const l = loesungen(start, a.zuege)[0]
  await expect(page.locator(`[data-pfeil="${l.zug.from}${l.zug.to}"]`)).toBeVisible()
  await loese(page, a, ['zug', 'abwehr'])
  await expect(knopf(page, 'Nächste Stellung')).toBeVisible({ timeout: 15_000 })
})

test('Matt aufbauen: Nach sechs Stellungen steht da, was ohne Hilfe gelang', async ({ page }) => {
  const a = finde('feld')
  const aktivitaeten = ALLE.filter((x) => x.id !== a.id).slice(0, EINHEIT - 1).map((x, i) => ({ zeit: `2026-12-22T10:0${i}:00.000Z`, typ: 'aufbau' as const, thema: x.paar ?? x.art, richtig: i !== 1, raetselId: x.id, zielfeld: i !== 1 }))
  await oeffne(page, `/aufgaben/aufbau/${a.id}/feld/p`, { aktivitaeten })
  await loese(page, a, ['zug'])
  await expect(knopf(page, 'Nächste Stellung')).toHaveCount(0)
  await knopf(page, 'Ergebnis ansehen').click()
  await expect(page.getByRole('heading', { name: `5 von ${EINHEIT} ohne Hilfe` })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Was du ohne Hilfe erkennst' })).toContainText('Richtiges Feld')
  await knopf(page, 'Weiter üben').click()
  await expect(brett(page)).toBeVisible()
})

/** Echte Partie: Im zwölften Zug hätte der Läufer von c4 aus Matt auf f7 gedroht. */
const UCI = 'e2e4 e7e5 g1f3 d7d6 d2d4 f7f6 b1c3 c7c6 f1c4 b7b5 c4d3 b5b4 c3e2 a7a5 b2b3 c8g4 e2g3 g4f3 d1f3 b8d7 d4e5 f6e5 c1b2 g8f6 a1c1 f8e7'.split(' ')
const partie = { id: 'angriff-test', datum: '2026-12-20T18:00:00.000Z', stufe: 'Leicht', farbe: 'w' as const, ergebnis: 'niederlage' as const, text: 'Du hast aufgegeben.', uci: UCI, pgn: '*' }
/** Die Werte an der wichtigen Stelle stammen von Stockfish, sonst ist jeder gespielte Zug der beste. */
const auswertung = async () => ({ ...(await analysierePartie(UCI, async (n) => {
  const besser = n === 22 ? ['d3c4', 'g8f6', 'h2h4', 'd8c7'] : n === UCI.length ? ['e1g1'] : UCI.slice(n, n + 4)
  return { bestzug: besser[0], tiefe: 16, varianten: [{ tiefe: 16, cp: n === 22 ? 250 : n % 2 === 0 ? 130 : -130, pv: besser }] }
}, { farbe: 'w' }))!, nachpruefung: { drohungen: [], gegner: { 22: [] } } })

test('Eigene Partien: Die Analyse findet den verpassten Angriff und geht ihn mit den fünf Fragen durch', async ({ page }) => {
  await oeffne(page, '/analyse/angriff-test', { partien: [{ ...partie, auswertung: await auswertung() }] })
  await page.getByRole('radio', { name: 'Fehler üben' }).click()
  const liste = page.getByRole('region', { name: 'Dein Königsangriff' })
  await liste.getByRole('button', { name: /Zug 12/ }).click()
  await expect(page).toHaveURL(/\/aufgaben\/aufbau\/eangriff-test-22-\w+\/figur\/a$/)
  // Vor der Entscheidung verrät die Seite den Zug aus der Partie nicht.
  await expect(brett(page)).toHaveAttribute('data-fen', /^r2qkbnr\/3n2pp/, { timeout: 15_000 })
  await expect(seite(page)).not.toContainText('Aus deiner eigenen Partie')
  const start = await fen(page)
  await waehle(page, (() => { const f = drohfrage(start, 'w', []); return f.optionen[f.richtig] })())
  await knopf(page, 'Weiter').click()
  await feld(page, 'f7').click()
  await feld(page, 'f3').click()
  await feld(page, 'd3').click()
  // Die gefundene Figur ist schon ausgewählt: Ein Tipp auf das Ziel genügt.
  await expect(feld(page, 'd3')).toHaveAttribute('aria-selected', 'true')
  await feld(page, 'd3').click()
  await expect(feld(page, 'd3')).toHaveAttribute('aria-selected', 'true')
  await feld(page, 'c4').click()
  await expect(seite(page)).toContainText(FRAGEN[4], { timeout: 10_000 })
  const danach = await fen(page)
  const f = abwehrfrage(danach, mattplaene(danach, 'w')[0], 'w', 'g8f6')
  await waehle(page, f.optionen[f.richtig])
  await knopf(page, 'Weiter').click()
  await expect(seite(page)).toContainText('Aus deiner eigenen Partie')
  await expect(seite(page)).toContainText('Läufer nach c4 hätte Matt auf f7 gedroht.')
  await knopf(page, 'Deinen Zug von damals zeigen').click()
  await expect(seite(page)).toContainText('Du hast Läufer nach b2 gespielt.')
  await knopf(page, 'Zurück zur Partie').click()
  await expect(page).toHaveURL(/#\/analyse\/angriff-test/)
})

test('Eigene Partien: Im Training steht erst nach der Entscheidung, dass die Stellung von dir ist', async ({ page }) => {
  const eigene: EigenerAufbau = {
    id: 'eangriff-test-22', start: 'r2qkbnr/3n2pp/2pp1p2/p3P3/1p2P3/1P1B1QN1/P1P2PPP/R1B1K2R b KQkq - 0 11', davor: 'f6e5', partie: partie.id, halbzug: 22, zeit: '2026-12-21T10:00:00.000Z', fund: 'drohung', paar: 'dl', klar: true, droht: [],
    zuege: [{ uci: 'd3c4', gewinn: 71.6, folge: ['g8f6', 'h2h4', 'd8c7'] }, { uci: 'c1b2', gewinn: 61.8, folge: ['g8f6', 'h2h4'] }],
  }
  const davor = ALLE.slice(0, 9).map((x, i) => ({ zeit: `2026-12-22T10:0${i}:00.000Z`, typ: 'aufbau' as const, thema: x.paar ?? x.art, richtig: true, raetselId: x.id }))
  await oeffne(page, '/aufgaben/aufbau', { einstellungen: { eigeneAufbauten: [eigene] }, aktivitaeten: davor })
  await expect(page).toHaveURL(/\/eangriff-test-22\/lohnt\/p$/, { timeout: 15_000 })
  await expect(seite(page)).not.toContainText('eigenen Partie')
  await anDerReihe(page)
  await spieleUci(page, 'd3c4')
  await expect(seite(page)).toContainText('Aus deiner eigenen Partie', { timeout: 15_000 })
})

test('Matt aufbauen: Wer beim Laden schon weitergeht, wird nicht zurückgeholt', async ({ page }) => {
  let frei = () => {}
  const warte = new Promise<void>((r) => { frei = r })
  await page.route('**/aufbau/aufgaben.json*', async (r) => { await warte; await r.continue() })
  // So lange braucht ein langsames Handy, bis es das alte Bild für den Übergang aufgenommen hat.
  await page.addInitScript(() => {
    const beginne = document.startViewTransition.bind(document)
    document.startViewTransition = ((wende: () => void) => beginne(async () => { await new Promise((r) => setTimeout(r, 500)); wende() })) as typeof document.startViewTransition
  })
  await oeffne(page, '/aufgaben/aufbau')
  await expect(page.getByText('Stellung wird geladen')).toBeVisible()
  await page.evaluate(() => { location.hash = '#/lernen' })
  const geladen = page.waitForResponse('**/aufbau/aufgaben.json*')
  frei()
  await geladen
  await expect(page.getByRole('main')).toContainText(/von \d+ geschafft/)
  await page.waitForTimeout(1200)
  await expect(page).toHaveURL(/#\/lernen$/)
  await expect(page.getByRole('main')).toContainText(/von \d+ geschafft/)
})

test('Matt aufbauen: Alle drei Vorhaben kommen vor, und kein Text ist zu lang für kleine Handys', () => {
  expect(new Set(ALLE.map(vorhabenNr)).size).toBe(Object.keys(VORHABEN).length)
  for (const a of ALLE.filter((x) => x.art === 'zug').slice(0, 40)) {
    const start = fenVon(a)
    const l = loesungen(start, a.zuege)[0]
    const danach = ausUci(new Chess(start), l.wert.uci)!.after
    expect(mattplaene(danach, l.zug.color).length, a.id).toBeGreaterThan(0)
    expect(andere(l.zug.color)).toBe(new Chess(danach).turn())
  }
  // Nach „Nein, es droht noch kein Matt“ geht es um den nächsten Aufbauzug. Den gibt es nur bei zwei Zügen.
  for (const a of ALLE.filter((x) => x.art === 'reihe')) {
    const l = loesungen(fenVon(a), a.zuege).find((x) => x.weg.length > 1)!
    expect(luecke(l.zug.after, l.zug.color, l.plan, l.weg.slice(2, 3)).frage.length, a.id).toBeLessThan(60)
  }
})
