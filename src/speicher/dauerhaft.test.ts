import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** Lädt alle Module neu, als wäre die App gerade frisch gestartet worden. */
async function starteApp() {
  vi.resetModules()
  const db = await import('./db')
  const kopie = await import('./kopie')
  const e = await import('./einstellungen')
  const a = await import('./aktivitaeten')
  const p = await import('./partien')
  const s = await import('./sicherung')
  const d = await import('./dauerhaft')
  return { db, kopie, ...e, ...a, ...p, ...s, ...d }
}
const warte = (ms: number) => new Promise((r) => setTimeout(r, ms))
const uebung = (raetselId: string) => ({ typ: 'taktik' as const, thema: 'fork', richtig: true, raetselId })
const partie = (id: string) => ({ id, datum: '2026-12-22T10:00:00.000Z', stufe: 'Mittel', uci: ['e2e4'], pgn: '1. e4 *' })

/** Merkt sich die letzte offene Verbindung, damit ein Test sie kappen kann. */
let verbindung: IDBDatabase | null = null
const echt = IDBFactory.prototype.open
const stoere = (ersatz: typeof echt) => vi.spyOn(IDBFactory.prototype, 'open').mockImplementation(ersatz)
const wirft = () => { throw new DOMException('Connection to Indexed Database server lost', 'UnknownError') }

beforeEach(async () => {
  localStorage.clear()
  await new Promise((ok) => { indexedDB.deleteDatabase('zentrum').onsuccess = ok })
  stoere(function (this: IDBFactory, ...x) {
    const r = echt.apply(this, x)
    r.addEventListener('success', () => { verbindung = r.result })
    return r
  })
})
afterEach(() => {
  verbindung?.close()
  vi.restoreAllMocks()
})

describe('Fortschritt übersteht Störungen', () => {
  it('öffnet eine neue Verbindung, wenn die alte im Hintergrund abgerissen ist', async () => {
    let app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    verbindung!.close()
    app.merkeAktivitaet(uebung('a'))
    app.setzeEinstellung('lektionen', ['1:0'])
    await app.partieMerken(partie('p1'))
    await warte(400)
    // Ohne die zweite Kopie: Es steht wirklich in der Datenbank.
    localStorage.clear()
    app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    expect(app.einstellung('lektionen')).toEqual(['1:0'])
    expect(app.aktivitaeten().map((x) => x.raetselId)).toEqual(['a'])
    expect((await app.partienLesen()).map((x) => x.id)).toEqual(['p1'])
  })

  it('behält alles in der Kopie, solange die Datenbank streikt, und trägt es später ohne Dopplung nach', async () => {
    let app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    app.merkeAktivitaet(uebung('vorher'))
    await warte(50)
    verbindung!.close()
    const streik = stoere(wirft)
    app.merkeAktivitaet(uebung('a'))
    app.merkeAktivitaet(uebung('b'))
    app.setzeEinstellung('lektionen', ['1:0', '1:1'])
    await app.partieMerken(partie('p1'))
    expect(app.kopie.speicherVerloren()).toBe(false)

    // Neustart, und die Datenbank streikt immer noch: Zu sehen ist trotzdem alles, was die Kopie kennt.
    app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    expect(app.einstellungenGeladen()).toBe(false)
    expect(app.einstellung('lektionen')).toEqual(['1:0', '1:1'])
    expect(app.aktivitaeten().map((x) => x.raetselId)).toEqual(['a', 'b'])
    expect((await app.partienLesen()).map((x) => x.id)).toEqual(['p1'])

    streik.mockImplementation(echt)
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    await app.kopie.holeNach()
    await app.kopie.holeNach()
    expect(app.kopie.offene('aktivitaeten')).toEqual([])
    expect(app.aktivitaeten().map((x) => x.raetselId)).toEqual(['vorher', 'a', 'b'])
    expect((await app.db.alle('aktivitaeten')).length).toBe(3)
  }, 20_000)

  it('überschreibt einen unbekannten Stand nie mit leeren Werten', async () => {
    let app = await starteApp()
    // So lag es vor dieser Fassung in der Datenbank, noch ohne Zeit und ohne Kopie.
    await app.db.speichere('einstellungen', { name: 'lektionen', wert: ['1:0', '2:0', '3:0'] })
    await app.db.speichere('einstellungen', { name: 'sturm', wert: { rekord: 17 } })
    verbindung!.close()
    const streik = stoere(wirft)
    app = await starteApp()
    await app.ladeEinstellungen()
    app.setzeEinstellung('lektionen', [...app.einstellung('lektionen'), '4:0'])
    app.setzeEinstellung('sturm', { rekord: 5 })
    streik.mockImplementation(echt)
    app = await starteApp()
    await app.ladeEinstellungen()
    expect(app.einstellung('lektionen')).toEqual(['1:0', '2:0', '3:0', '4:0'])
    expect(app.einstellung('sturm')).toEqual({ rekord: 17 })
    await warte(50)
    expect(await app.db.lese('einstellungen', 'lektionen')).toMatchObject({ wert: ['1:0', '2:0', '3:0', '4:0'] })
  }, 20_000)

  it('ändert ohne Kenntnis des gespeicherten Stands nur die Felder, die wirklich geändert wurden', async () => {
    let app = await starteApp()
    await app.db.speichere('einstellungen', { name: 'ki', wert: { schluessel: 'geheim-123', modell: 'claude-haiku-5-5', automatisch: true } })
    await app.db.speichere('einstellungen', { name: 'brett', wert: { koordinaten: false, zielfelder: false, zentrum: true } })
    verbindung!.close()
    const streik = stoere(wirft)
    app = await starteApp()
    await app.ladeEinstellungen()
    app.aendere('ki', { automatisch: false })
    app.aendere('brett', { zentrum: false })
    app.setzeEinstellung('brett', { ...app.einstellung('brett'), zielfelder: false })
    streik.mockImplementation(echt)
    await app.ladeEinstellungen()
    expect(app.einstellung('ki')).toEqual({ schluessel: 'geheim-123', modell: 'claude-haiku-5-5', automatisch: false })
    expect(app.einstellung('brett')).toEqual({ koordinaten: false, zielfelder: false, zentrum: false })
  }, 20_000)

  it('holt eine beendete Partie nicht zurück', async () => {
    let app = await starteApp()
    await app.db.speichere('einstellungen', { name: 'laufendePartie', wert: { id: 'alt' } })
    verbindung!.close()
    const streik = stoere(wirft)
    app = await starteApp()
    await app.ladeEinstellungen()
    app.setzeEinstellung('laufendePartie', null)
    streik.mockImplementation(echt)
    await app.ladeEinstellungen()
    expect(app.einstellung('laufendePartie')).toBeNull()
  }, 20_000)

  it('beginnt nach einer Sekunde mit der Kopie und ergänzt den Rest, sobald die Datenbank antwortet', async () => {
    let app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    app.setzeEinstellung('lektionen', ['1:0'])
    app.merkeAktivitaet(uebung('a'))
    await warte(50)
    verbindung!.close()
    const haengt = stoere(() => new EventTarget() as unknown as IDBOpenDBRequest)
    app = await starteApp()
    const start = Date.now()
    await app.speicherStarten()
    expect(Date.now() - start).toBeLessThan(1500)
    expect(app.einstellung('lektionen')).toEqual(['1:0'])
    app.merkeAktivitaet(uebung('b'))
    let fertig = false
    app.wennGeladen(() => (fertig = true))
    expect(fertig).toBe(false)
    haengt.mockImplementation(echt)
    expect(await app.stelleSicher()).toBe(true)
    expect(fertig).toBe(true)
    expect(app.aktivitaeten().map((x) => x.raetselId)).toEqual(['a', 'b'])
  }, 20_000)

  it('startet auch, wenn die Datenbank beim Öffnen hängt', async () => {
    localStorage.setItem('zentrum:stand:lektionen', JSON.stringify({ wert: ['1:0'], zeit: 5 }))
    stoere(() => new EventTarget() as unknown as IDBOpenDBRequest)
    const app = await starteApp()
    await app.ladeEinstellungen()
    expect(app.einstellung('lektionen')).toEqual(['1:0'])
  }, 20_000)

  it('meldet, wenn weder Datenbank noch Kopie etwas annehmen', async () => {
    const app = await starteApp()
    await app.ladeEinstellungen()
    verbindung!.close()
    const streik = stoere(wirft)
    const voll = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('voll', 'QuotaExceededError') })
    app.setzeEinstellung('lektionen', ['1:0'])
    await vi.waitFor(() => expect(app.kopie.speicherVerloren()).toBe(true), 4000)
    streik.mockImplementation(echt)
    voll.mockRestore()
    app.setzeEinstellung('lektionen', ['1:0', '1:1'])
    await vi.waitFor(() => expect(app.kopie.speicherVerloren()).toBe(false))
  }, 20_000)

  it('schreibt den Claude-Schlüssel nicht in die Kopie', async () => {
    const app = await starteApp()
    await app.ladeEinstellungen()
    app.aendere('ki', { schluessel: 'geheim-123' })
    app.setzeEinstellung('lektionen', ['1:0'])
    await warte(30)
    expect(JSON.stringify({ ...localStorage })).toContain('1:0')
    expect(JSON.stringify({ ...localStorage })).not.toContain('geheim-123')
    expect(await app.db.lese('einstellungen', 'ki')).toMatchObject({ wert: { schluessel: 'geheim-123' } })
  })
})

describe('Sicherung', () => {
  const leistung = { verlust: 61.4, gewicht: 9.8, zuege: 12, alle: { verlust: 70.2, gewicht: 14.5, zuege: 20 } }
  async function gefuellt() {
    const app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    app.merkeAktivitaet(uebung('a'))
    app.merkeAktivitaet({ typ: 'sturm', thema: 'mix', richtig: true, punkte: 12 })
    app.setzeEinstellung('lektionen', ['1:0', '2:0'])
    app.setzeEinstellung('lieblinge', ['k:italienisch', 'v:e4_c5'])
    app.setzeEinstellung('sturm', { rekord: 12 })
    app.setzeEinstellung('level', { 1: 3, 2: 2 })
    app.aendere('ki', { schluessel: 'geheim-123' })
    await app.partieMerken({ ...partie('p1'), leistung })
    return (await app.erstelleSicherung())!
  }

  it('zieht auf ein anderes Gerät um und ersetzt dort nichts', async () => {
    const text = await gefuellt()
    expect(text).not.toContain('geheim-123')
    await new Promise((ok) => { verbindung!.close(); indexedDB.deleteDatabase('zentrum').onsuccess = ok })
    localStorage.clear()
    const app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    app.setzeEinstellung('lektionen', ['5:0'])
    app.setzeEinstellung('lieblinge', ['v:d4', 'v:e4_c5'])
    app.setzeEinstellung('sturm', { rekord: 20 })
    app.setzeEinstellung('level', { 1: 1 })
    app.merkeAktivitaet(uebung('neu'))
    expect(await app.spieleEin(text)).toEqual({ uebungen: 2, partien: 1, lektionsaufgaben: 2, sterne: 4, geaendert: true })
    expect(app.einstellung('level')).toEqual({ 1: 3, 2: 2 })
    expect(app.einstellung('lektionen')).toEqual(['5:0', '1:0', '2:0'])
    expect(app.einstellung('lieblinge')).toEqual(['v:d4', 'v:e4_c5', 'k:italienisch'])
    expect(app.einstellung('sturm')).toEqual({ rekord: 20 })
    expect(app.aktivitaeten()).toHaveLength(3)
    // Ohne diese Zahlen wäre die Elo weg oder zählte Züge mit, bei denen der Coach geholfen hat.
    expect(await app.allePartien()).toEqual([{ ...partie('p1'), leistung }])
    // Nur ein besserer Rekord: Auch das ist eine Änderung.
    const d = JSON.parse(text)
    d.einstellungen.sturm.rekord = 21
    expect(await app.spieleEin(JSON.stringify(d))).toMatchObject({ uebungen: 0, sterne: 0, geaendert: true })
    // Ein zweites Mal ändert nichts mehr.
    expect(await app.spieleEin(text)).toEqual({ uebungen: 0, partien: 0, lektionsaufgaben: 0, sterne: 0, geaendert: false })
    expect(app.aktivitaeten()).toHaveLength(3)
  })

  it('sichert die Stellungen aus eigenen Partien für „Matt aufbauen“ und prüft sie beim Einspielen', async () => {
    const start = 'r2qkbnr/3n2pp/2pp1p2/p3P3/1p2P3/1P1B1QN1/P1P2PPP/R1B1K2R b KQkq - 0 11'
    const eigene = (id: string, zeit: string) => ({
      id, start, davor: 'f6e5', partie: 'p1', halbzug: 22, zeit, fund: 'drohung' as const, paar: 'dl' as const, klar: true, droht: ['g8f6', 'd3c4'],
      zuege: [{ uci: 'd3c4', gewinn: 71.6, folge: ['g8f6', 'h2h4'] }, { uci: 'c1b2', gewinn: 61.8, folge: ['g8f6'] }],
    })
    let app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    app.setzeEinstellung('eigeneAufbauten', [eigene('ep1-22', '2026-12-30T10:00:00.000Z')])
    app.merkeAktivitaet({ typ: 'aufbau', thema: 'dl', richtig: true, raetselId: 'ep1-22', figur: true, zielfeld: false })
    const text = (await app.erstelleSicherung())!

    // Auf einem neuen Gerät mit einer anderen eigenen Stellung bleiben beide.
    localStorage.clear()
    verbindung?.close()
    await new Promise((ok) => { indexedDB.deleteDatabase('zentrum').onsuccess = ok })
    app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    app.setzeEinstellung('eigeneAufbauten', [eigene('ep2-22', '2026-12-31T10:00:00.000Z')])
    expect(await app.spieleEin(text)).toMatchObject({ uebungen: 1, geaendert: true })
    expect(app.einstellung('eigeneAufbauten').map((e) => e.id)).toEqual(['ep1-22', 'ep2-22'])
    expect(app.aktivitaeten()).toMatchObject([{ typ: 'aufbau', figur: true, zielfeld: false }])
    expect(await app.spieleEin(text)).toMatchObject({ uebungen: 0, geaendert: false })

    // Unmögliche Züge, fremde Kennungen und fehlende Angaben kommen nicht hinein.
    const d = JSON.parse(text)
    const gut = d.einstellungen.eigeneAufbauten[0]
    d.einstellungen.eigeneAufbauten = [
      { ...gut, id: 'ex1', davor: 'a1a8' }, { ...gut, id: 'ex2', zuege: [] }, { ...gut, id: 'ex3', zuege: [{ uci: 'd3h8', gewinn: 1, folge: [] }] },
      { ...gut, id: 'ex4', zuege: [{ ...gut.zuege[0], folge: ['a1a8'] }] }, { ...gut, id: 'ex5', fund: 'toString' }, { ...gut, id: 'ex6', paar: 'xx' },
      { ...gut, id: 'ex7', klar: 'ja' }, { ...gut, id: 'fremd' }, { ...gut, id: 'ex8', zeit: 'gestern' }, null,
      { ...gut, id: 'ex9', droht: undefined }, { ...gut, id: 'ex10', droht: ['g8g4'] }, { ...gut, id: 'ex11', droht: 'g8f6' },
    ]
    await app.spieleEin(JSON.stringify(d))
    expect(app.einstellung('eigeneAufbauten').map((e) => e.id)).toEqual(['ep1-22', 'ep2-22'])
  })

  it('sichert und übernimmt nichts, solange die Datenbank nicht antwortet', async () => {
    const text = await gefuellt()
    verbindung!.close()
    const streik = stoere(wirft)
    const app = await starteApp()
    expect(await app.erstelleSicherung()).toBeNull()
    expect(await app.spieleEin(text)).toBe('gestoert')
    streik.mockImplementation(echt)
    expect(await app.spieleEin(text)).toEqual({ uebungen: 0, partien: 0, lektionsaufgaben: 0, sterne: 0, geaendert: false })
    expect(app.aktivitaeten()).toHaveLength(2)
  }, 20_000)

  it('lehnt fremde Dateien ab und lässt Unsinn in einer echten weg', async () => {
    const app = await starteApp()
    await app.ladeEinstellungen()
    await app.ladeAktivitaeten()
    expect(await app.spieleEin('kein JSON')).toBe('fremd')
    expect(await app.spieleEin('{"art":"etwas anderes"}')).toBe('fremd')
    expect(await app.spieleEin('{"art":"zentrum-sicherung","fassung":99}')).toBe('fremd')
    const ANFANGSFEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const fehlerMit = (fen: string, uci: string) => ({
      id: 'y', fen: ANFANGSFEN, uci: 'e2e4', san: 'e4', farbe: 'w', zeit: '2026-12-01T10:00:00Z', faellig: '2026-12-01T10:00:00Z', stufe: 0, muster: 'toString', partien: [], davor: { fen, uci },
      urteil: { bewertung: 'toString', gewinnVorher: 1, gewinnNachher: 1, verlust: 0, bestzug: null, besteFolge: [], folge: [], mattVorher: null, mattNachher: null },
    })
    const kaputt = {
      art: 'zentrum-sicherung', fassung: 1,
      einstellungen: { lektionen: ['1:0', 7, null], sturm: { rekord: 'viel' }, eigeneFehler: [{ id: 'x', fen: 'quatsch' }, fehlerMit('8/8 w - - 0 1', 'e2e4'), fehlerMit(ANFANGSFEN, 'e2e5')], taktikWertung: 3, level: { 1: 9, 0: 3, 101: 3, x: 1, 4: 2 } },
      aktivitaeten: [{ zeit: 'gestern', typ: 'taktik', thema: 'fork', richtig: true }, null, { zeit: '2026-12-01T10:00:00Z', typ: 'taktik', thema: 'fork', richtig: true }],
      partien: [{ ...partie('p2'), uci: ['e9e4'] }, { ...partie('p3'), leistung: { ...leistung, gewicht: 900 } }],
    }
    expect(await app.spieleEin(JSON.stringify(kaputt))).toEqual({ uebungen: 1, partien: 1, lektionsaufgaben: 1, sterne: 2, geaendert: true })
    expect(app.einstellung('eigeneFehler')).toEqual([])
    expect(app.einstellung('sturm')).toEqual({ rekord: 0 })
    expect(await app.allePartien()).toEqual([partie('p3')])
  })
})
