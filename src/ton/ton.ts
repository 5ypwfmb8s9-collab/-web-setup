// Abspielen der Klänge. Browser erlauben Ton erst nach einer Berührung oder einem Klick.
// Deshalb wird die Tonausgabe bei der ersten Bedienung freigeschaltet und nach jeder
// Unterbrechung (Anruf, App im Hintergrund) bei der nächsten Bedienung wieder geweckt.
import { Chess, type Color, type Move } from 'chess.js'
import { vibriere } from '../haptik/haptik'
import { einstellung } from '../speicher/einstellungen'
import { figurenDa, ladeFiguren, spieleFigur } from './figuren'
import { erzeugeKlang, type Klang } from './klang'

interface TonSitzung {
  type: string
}

let ctx: AudioContext | null = null
let ausgang: AudioNode | null = null

function tonSitzung(): TonSitzung | null {
  return (navigator as Navigator & { audioSession?: TonSitzung }).audioSession ?? null
}

/** Auf dem iPhone schweigt die App bei gesetztem Stummschalter, außer man wünscht es anders. */
export function kannTrotzStumm(): boolean {
  return tonSitzung() !== null
}

export function setzeTonSitzung(): void {
  const s = tonSitzung()
  if (!s) return
  try {
    s.type = einstellung('ton').trotzStumm ? 'playback' : 'ambient'
  } catch {
    // Ältere Geräte kennen nur die Voreinstellung.
  }
}

function hole(): AudioContext | null {
  if (ctx) return ctx
  if (typeof AudioContext === 'undefined') return null
  setzeTonSitzung()
  ctx = new AudioContext({ latencyHint: 'interactive' })
  const grenze = ctx.createDynamicsCompressor()
  grenze.threshold.value = -9
  grenze.ratio.value = 8
  grenze.attack.value = 0.002
  grenze.release.value = 0.08
  const laut = ctx.createGain()
  laut.gain.value = 0.95
  laut.connect(grenze).connect(ctx.destination)
  ausgang = laut
  void ladeFiguren(ctx)
  return ctx
}

/** Vor der ersten Bedienung darf kein Ton starten, sonst sperrt der Browser die Ausgabe. */
let bedient = false

function wecken(): void {
  bedient = true
  if (!einstellung('ton').an) return
  const c = hole()
  if (c && c.state !== 'running') void c.resume().catch(() => undefined)
}

/** Einmal beim Start aufrufen. */
export function tonFreischalten(): void {
  for (const art of ['pointerup', 'touchend', 'click', 'keydown'] as const) {
    window.addEventListener(art, wecken, { capture: true, passive: true })
  }
}

let zuletzt: Klang | null = null
/** Nur für Tests und Fehlersuche: der zuletzt abgespielte Klang. */
export function letzterKlang(): Klang | null {
  return zuletzt
}

/** Wann die letzte Figur aufsetzt. Ein Signal wie „richtig“ wartet darauf. */
let aufgesetzt = 0

/** Spielt den Klang und lässt ihn auf dem Handy auch spüren. */
export function spiele(klang: Klang, verzoegerungMs = 0, gegner = false): void {
  vibriere(klang, verzoegerungMs)
  if (!bedient || !einstellung('ton').an) return
  const c = hole()
  if (!c || !ausgang) return
  const ziel = ausgang
  const los = () => {
    zuletzt = klang
    document.documentElement.dataset.ton = klang
    const start = c.currentTime + 0.005 + verzoegerungMs / 1000
    const da = spieleFigur(c, ziel, klang, start, gegner)
    if (da !== null) aufgesetzt = da
    else erzeugeKlang(c, ziel, klang, Math.max(start, aufgesetzt + 0.07))
  }
  if (c.state === 'running' && figurenDa()) return los()
  // Beim allerersten Ton nach dem Öffnen kurz auf die Aufnahmen warten, aber nie lange.
  const geladen = Promise.race([ladeFiguren(c), new Promise((weiter) => setTimeout(weiter, 250))])
  void Promise.all([c.state === 'running' ? null : c.resume(), geladen]).then(los).catch(() => undefined)
}

/** Passender Klang zu einem ausgeführten Zug. */
export function klangZuZug(zug: Pick<Move, 'san' | 'captured' | 'promotion' | 'after'>): Klang {
  if (zug.san.endsWith('#')) return 'schlagen'
  if (new Chess(zug.after).isCheck()) return 'schach'
  if (zug.promotion) return 'umwandlung'
  if (zug.captured) return 'schlagen'
  return zug.san.startsWith('O-O') ? 'rochade' : 'zug'
}

/** Klang zum Zug. Mit `ich` klingen die Züge der anderen Farbe leiser. */
export function spieleZug(zug: Pick<Move, 'san' | 'captured' | 'promotion' | 'after' | 'color'>, ich?: Color): void {
  spiele(klangZuZug(zug), 0, ich !== undefined && zug.color !== ich)
}
