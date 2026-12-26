// Abspielen der Klänge. Browser erlauben Ton erst nach einer Berührung oder einem Klick.
// Deshalb wird die Tonausgabe bei der ersten Bedienung freigeschaltet und nach jeder
// Unterbrechung (Anruf, App im Hintergrund) bei der nächsten Bedienung wieder geweckt.
import { Chess, type Color, type Move } from 'chess.js'
import { vibriere } from '../haptik/haptik'
import { einstellung } from '../speicher/einstellungen'
import { figurenDa, istFigur, ladeFiguren, spieleFigur } from './figuren'
import { erzeugeKlang, type Klang } from './klang'
import { ladeSignale, signaleDa, spieleSignal } from './signale'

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

/**
 * „ambient“ mischt die Töne unter alles, was sonst läuft: Musik und Videos, auch Bild in Bild. „playback“ klingt auch bei
 * stummem iPhone, aber dafür hält iOS alle anderen Apps an. Beides zugleich erlaubt Safari nicht.
 */
export function setzeTonSitzung(): void {
  const s = tonSitzung()
  if (!s) return
  try {
    s.type = einstellung('ton').trotzStumm ? 'playback' : 'ambient'
  } catch {
    // Ältere Geräte kennen nur die Voreinstellung.
  }
}

/**
 * Treffen Töne zusammen, können sie zu laut werden. Bis 0,8 bleibt alles unverändert, darüber wird sanft abgerundet.
 * Der Kompressor des Browsers taugt dafür nicht: Er startet zugedrückt, verschluckt den Knack der ersten Töne und
 * verzögert jeden Ton um 6 ms.
 */
export function begrenze(wert: number): number {
  const a = Math.abs(wert)
  return a <= 0.8 ? wert : Math.sign(wert) * (0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18))
}
/** Die Kurve kennt nur Werte von -1 bis 1. Halb so laut hinein passt auch das Doppelte noch darauf. */
const KURVE = Float32Array.from({ length: 4097 }, (_, i) => begrenze((i / 2048 - 1) * 2))

/** Alle Töne laufen hierdurch zum Lautsprecher. */
export function baueAusgang(c: BaseAudioContext): AudioNode {
  const grenze = c.createWaveShaper()
  grenze.curve = KURVE
  const laut = c.createGain()
  laut.gain.value = 0.95 / 2
  laut.connect(grenze).connect(c.destination)
  return laut
}

function hole(): AudioContext | null {
  if (ctx) return ctx
  if (typeof AudioContext === 'undefined') return null
  setzeTonSitzung()
  ctx = new AudioContext({ latencyHint: 'interactive' })
  ausgang = baueAusgang(ctx)
  void ladeFiguren(ctx)
  void ladeSignale(ctx, einstellung('ton').signale)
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
  const figur = istFigur(klang)
  const instrument = einstellung('ton').signale
  const los = () => {
    zuletzt = klang
    document.documentElement.dataset.ton = klang
    const start = c.currentTime + 0.005 + verzoegerungMs / 1000
    if (!figur) return spieleSignal(c, ziel, klang, instrument, Math.max(start, aufgesetzt + 0.07))
    const da = spieleFigur(c, ziel, klang, einstellung('ton').klang, start, gegner)
    if (da === null) erzeugeKlang(c, ziel, klang, start)
    aufgesetzt = da ?? start
  }
  if (c.state === 'running' && figurenDa() && (figur || signaleDa(instrument))) return los()
  // Beim allerersten Ton kurz auf die Aufnahmen warten. Eine Figur soll im Takt bleiben. Ein Signal darf etwas später
  // kommen, aber nie vor der Figur, auf die es folgt.
  const aufnahmen = figur ? ladeFiguren(c) : Promise.all([ladeFiguren(c), ladeSignale(c, instrument)])
  const geladen = Promise.race([aufnahmen, new Promise((weiter) => setTimeout(weiter, figur ? 250 : 1000))])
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
