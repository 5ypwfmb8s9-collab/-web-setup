import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EnginePlatz } from './engines'
import { grossesNetz } from './netz'

vi.mock('./netz', () => ({ STANDARD_NETZ: 'lite', kleinesNetz: () => 'klein', grossesNetz: vi.fn() }))

/** Nachgebaute Engine: Das kleine Netz meldet sich sofort, das große erst auf Zuruf. */
class TestWorker {
  static alle: TestWorker[] = []
  onmessage: ((e: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  beendet = false
  gesucht = 0
  adresse: string
  constructor(adresse: string) {
    this.adresse = adresse
    TestWorker.alle.push(this)
  }
  postMessage(b: string) {
    if (b === 'isready' && this.adresse === 'klein') queueMicrotask(() => this.sag('readyok'))
    if (b.startsWith('go')) this.gesucht++
    if (b === 'stop') this.sag('bestmove e2e4')
  }
  terminate() {
    this.beendet = true
  }
  sag(zeile: string) {
    if (!this.beendet) this.onmessage?.({ data: zeile })
  }
}
const engine = (adresse: string) => TestWorker.alle.filter((w) => w.adresse === adresse && !w.beendet)
const ruhe = () => vi.advanceTimersByTimeAsync(0)

describe('EnginePlatz', () => {
  const freigeben = vi.fn()
  beforeEach(() => {
    vi.useFakeTimers()
    TestWorker.alle = []
    freigeben.mockClear()
    vi.stubGlobal('Worker', TestWorker)
    vi.mocked(grossesNetz).mockResolvedValue({ adresse: 'gross', freigeben })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('startet ohne Wunsch nur das kleine Netz', async () => {
    const platz = new EnginePlatz(16)
    await platz.bereit()
    await ruhe()
    expect(platz.status).toBe('bereit')
    expect(TestWorker.alle.map((w) => w.adresse)).toEqual(['klein'])
  })

  it('rechnet mit dem kleinen Netz los, bis das große bereit ist', async () => {
    const platz = new EnginePlatz(16)
    platz.setzeNetz('voll')
    const erste = platz.suche({ tiefe: 10 })
    await ruhe()
    expect(engine('klein')[0].gesucht).toBe(1)
    expect(engine('gross')).toHaveLength(1)

    // Das große ist da, aber die laufende Suche darf zu Ende rechnen.
    engine('gross')[0].sag('readyok')
    await ruhe()
    expect(freigeben).toHaveBeenCalledOnce()
    expect(engine('klein')).toHaveLength(1)
    engine('klein')[0].sag('bestmove d2d4')
    expect((await erste.ergebnis)?.bestzug).toBe('d2d4')
    // Danach ist nur noch das große im Speicher und übernimmt.
    expect(engine('klein')).toHaveLength(0)
    void platz.suche({ tiefe: 10 })
    await ruhe()
    expect(engine('gross')[0].gesucht).toBe(1)
  })

  it('löst das kleine Netz sofort ab, wenn es nichts zu tun hat', async () => {
    const platz = new EnginePlatz(16)
    platz.setzeNetz('voll')
    await platz.bereit()
    await ruhe()
    engine('gross')[0].sag('readyok')
    await ruhe()
    expect(engine('klein')).toHaveLength(0)
    expect(platz.status).toBe('bereit')
  })

  it('bleibt beim kleinen Netz, wenn sich das große nicht meldet', async () => {
    const platz = new EnginePlatz(16)
    const meldung = vi.fn()
    platz.setzeNetz('voll')
    await platz.bereit()
    await ruhe()
    platz.beobachte(meldung)
    await vi.advanceTimersByTimeAsync(31_000)
    expect(platz.zuGross).toBe(true)
    expect(meldung).toHaveBeenCalled()
    expect(engine('gross')).toHaveLength(0)
    void platz.suche({ tiefe: 10 })
    await ruhe()
    expect(engine('klein')[0].gesucht).toBe(1)
    // Kein zweiter Versuch, bis der Nutzer es wieder verlangt.
    expect(TestWorker.alle.filter((w) => w.adresse === 'gross')).toHaveLength(1)
  })

  it('bleibt beim kleinen Netz, wenn das große nicht auf dem Gerät liegt', async () => {
    vi.mocked(grossesNetz).mockResolvedValue(null)
    const platz = new EnginePlatz(16)
    platz.setzeNetz('voll')
    await platz.bereit()
    await ruhe()
    expect(TestWorker.alle.map((w) => w.adresse)).toEqual(['klein'])
    expect(platz.zuGross).toBe(false)
  })

  it('wechselt im Betrieb hin und zurück', async () => {
    const platz = new EnginePlatz(16)
    await platz.bereit()
    platz.setzeNetz('voll')
    await ruhe()
    engine('gross')[0].sag('readyok')
    await ruhe()
    expect(engine('klein')).toHaveLength(0)
    platz.setzeNetz('lite')
    void platz.suche({ tiefe: 10 })
    await ruhe()
    expect(engine('gross')).toHaveLength(0)
    expect(engine('klein')[0].gesucht).toBe(1)
  })

  it('bricht den Start des großen Netzes ab, wenn man es sich anders überlegt', async () => {
    const platz = new EnginePlatz(16)
    platz.setzeNetz('voll')
    await platz.bereit()
    await ruhe()
    platz.setzeNetz('lite')
    expect(engine('gross')).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(31_000)
    expect(platz.zuGross).toBe(false)
    expect(platz.status).toBe('bereit')
  })

  it('startet nach einem Ausfall neu', async () => {
    const platz = new EnginePlatz(16)
    await platz.bereit()
    engine('klein')[0].onerror?.()
    expect(platz.status).toBe('fehler')
    void platz.suche({ tiefe: 10 })
    await ruhe()
    expect(platz.status).toBe('bereit')
    expect(engine('klein').at(-1)?.gesucht).toBe(1)
  })
})
