// Signale wie „richtig“ oder „gewonnen“ sind mit echten Instrumenten gespielt, welches davon, steht in den
// Einstellungen zur Wahl. Wann welcher Ton erklingt, steht in scripts/signaltoene.py, das auch die Dateien baut.
// Quelle und Lizenz stehen in NOTICE.md.
import type { Signal } from './klang'
import glas from './signale-glas.mp3?url'
import harfe from './signale-harfe.mp3?url'
import klavier from './signale-klavier.mp3?url'
import marimba from './signale-marimba.mp3?url'

export const SIGNALARTEN = { glas: 'Glas', marimba: 'Marimba', klavier: 'Klavier', harfe: 'Harfe' } as const
export type Signalart = keyof typeof SIGNALARTEN
const DATEIEN: Record<Signalart, string> = { glas, marimba, klavier, harfe }

/** Wo jedes Signal liegt und wie lange es dauert, in Sekunden. In allen Dateien gleich. */
export const STELLEN: Record<Signal, readonly [ab: number, dauer: number]> = {
  richtig: [0.12, 1.1],
  falsch: [1.28, 0.8],
  geschafft: [2.14, 1.5],
  bonus: [3.7, 1],
  start: [4.76, 1.2],
  sieg: [6.02, 2.4],
  niederlage: [8.48, 2.1],
  remis: [10.64, 1.2],
  unerlaubt: [11.9, 0.3],
  tick: [12.26, 0.15],
}

/** Hier sitzt in jeder Datei ein kurzer Knack, den man nie hört. */
const MARKE = 0.04

/** MP3 schiebt alles um einige Millisekunden, je nach Gerät verschieden weit. Der Knack vorn in der Datei verrät, wie weit. */
export function versatz(werte: Float32Array, rate: number): number {
  let lautester = 0
  for (let i = 1; i < STELLEN.richtig[0] * rate; i++) if (Math.abs(werte[i]) > Math.abs(werte[lautester])) lautester = i
  return lautester / rate - MARKE
}

const fertig = new Map<Signalart, { puffer: AudioBuffer; versatz: number }>()
const laedt = new Map<Signalart, Promise<void>>()

/** Lädt die Signale eines Instruments einmal. Nach einem Fehler gelingt es vielleicht beim nächsten Mal. */
export function ladeSignale(ctx: BaseAudioContext, art: Signalart): Promise<void> {
  const schon = laedt.get(art)
  if (schon) return schon
  const neu = fetch(DATEIEN[art])
    .then((antwort) => {
      if (!antwort.ok) throw new Error(`Signale nicht geladen (${antwort.status})`)
      return antwort.arrayBuffer()
    })
    .then((daten) => ctx.decodeAudioData(daten))
    .then((puffer) => void fertig.set(art, { puffer, versatz: versatz(puffer.getChannelData(0), puffer.sampleRate) }))
    .catch(() => void laedt.delete(art))
  laedt.set(art, neu)
  return neu
}

export function signaleDa(art: Signalart): boolean {
  return fertig.has(art)
}

let vorher: GainNode | null = null

/** Spielt ein Signal. Fehlen die Aufnahmen noch, bleibt es still. */
export function spieleSignal(ctx: BaseAudioContext, ziel: AudioNode, signal: Signal, art: Signalart, start: number): void {
  const satz = fertig.get(art)
  if (!satz) return
  const [ab, dauer] = STELLEN[signal]
  const quelle = ctx.createBufferSource()
  quelle.buffer = satz.puffer
  const regler = ctx.createGain()
  quelle.connect(regler).connect(ziel)
  // Ein neues Signal löst das vorige ab, damit sich nichts überlagert. Nur der Sekundentakt lässt es ausklingen.
  if (signal !== 'tick') {
    vorher?.gain.setTargetAtTime(0, start, 0.03)
    vorher = regler
  }
  quelle.start(start, ab + satz.versatz, dauer)
}
