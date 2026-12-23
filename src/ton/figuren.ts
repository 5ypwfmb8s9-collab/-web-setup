// Die Töne der Figuren sind echte Aufnahmen: Ein Stein reibt über Stein und wird auf ein Brett gesetzt.
// Am Klang ist nichts verändert, auch nicht Tonhöhe oder Tempo. Quellen und Lizenz stehen in
// NOTICE.md, geschnitten werden sie mit scripts/figurentoene.py.
import datei from './figuren.wav?url'
import { schachglocke, umwandlungsglocken, type Klang } from './klang'

/** Fächer der Datei: erst die Aufsetzer, danach das Reiben. */
const FACH = 0.24
export const AUFSETZER = 5
export const REIBER = 3

/** Nach dieser Zeit ist die gleitende Figur (210 ms, langsam auslaufend) sichtbar angekommen. */
export const ANKUNFT = 0.165

let puffer: AudioBuffer | null = null
let laedt: Promise<void> | null = null

/** Lädt die Aufnahmen einmal. Bis dahin und bei einem Fehler springen die berechneten Töne ein. */
export function ladeFiguren(ctx: BaseAudioContext): Promise<void> {
  laedt ??= fetch(datei)
    .then((antwort) => {
      if (!antwort.ok) throw new Error(`Töne nicht geladen (${antwort.status})`)
      return antwort.arrayBuffer()
    })
    .then((daten) => ctx.decodeAudioData(daten))
    .then((fertig) => void (puffer = fertig))
    .catch(() => {
      laedt = null
    })
  return laedt
}

export function figurenDa(): boolean {
  return puffer !== null
}

let letztes = -1
/** Nie zweimal dieselbe Aufnahme hintereinander, sonst klingt es nach Maschine. */
function wechsle(anzahl: number, ab: number): number {
  let n = ab + Math.floor(Math.random() * anzahl)
  if (n === letztes) n = ab + ((n - ab + 1) % anzahl)
  letztes = n
  return n
}

function setzeAuf(ctx: BaseAudioContext, ziel: AudioNode, t: number, laut = 1): void {
  const quelle = ctx.createBufferSource()
  quelle.buffer = puffer
  const regler = ctx.createGain()
  regler.gain.value = laut * 1.1
  quelle.connect(regler).connect(ziel)
  quelle.start(t, wechsle(AUFSETZER, 0) * FACH, FACH - 0.01)
}

function reibe(ctx: BaseAudioContext, ziel: AudioNode, t: number, dauer: number, laut = 1): void {
  const quelle = ctx.createBufferSource()
  quelle.buffer = puffer
  const regler = ctx.createGain()
  // Schnell in Bewegung, dann bremst der Stein bis zum Aufsetzen ab.
  regler.gain.setValueAtTime(0, t)
  regler.gain.linearRampToValueAtTime(laut, t + dauer * 0.25)
  regler.gain.linearRampToValueAtTime(laut * 0.55, t + dauer * 0.75)
  regler.gain.linearRampToValueAtTime(0, t + dauer)
  quelle.connect(regler).connect(ziel)
  quelle.start(t, (AUFSETZER + Math.floor(Math.random() * REIBER)) * FACH, dauer)
}

/**
 * Spielt den Ton einer Figur und gibt zurück, wann sie aufsetzt. null, wenn der Klang keine Figur
 * ist oder die Aufnahmen noch fehlen. `sofort`: Die Figur kommt aus der Hand und ist schon da.
 */
export function spieleFigur(ctx: BaseAudioContext, ziel: AudioNode, klang: Klang, start: number, sofort = false): number | null {
  if (!puffer) return null
  if (!['zug', 'schlagen', 'rochade', 'schach', 'umwandlung'].includes(klang)) return null
  const da = sofort ? start : start + ANKUNFT
  if (!sofort) reibe(ctx, ziel, start, ANKUNFT)
  if (klang === 'schlagen') {
    // Stein trifft Stein, dann steht der eigene auf dem Feld.
    setzeAuf(ctx, ziel, da, 0.7)
    setzeAuf(ctx, ziel, da + 0.065)
    return da + 0.065
  }
  setzeAuf(ctx, ziel, da, 0.9)
  if (klang === 'rochade') {
    reibe(ctx, ziel, da + 0.03, 0.11, 0.8)
    setzeAuf(ctx, ziel, da + 0.14, 0.85)
    return da + 0.14
  }
  if (klang === 'schach') schachglocke(ctx, ziel, da + 0.04)
  if (klang === 'umwandlung') umwandlungsglocken(ctx, ziel, da + 0.06)
  return da
}
