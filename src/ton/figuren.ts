// Die Töne der Figuren sind echte Aufnahmen: Eine Spielfigur wird auf ein Brett gesetzt, kurz, hell
// und trocken und genau in dem Moment, in dem der Zug geschieht. Quellen und Lizenz stehen in NOTICE.md,
// geschnitten werden sie mit scripts/figurentoene.py.
import datei from './figuren.wav?url'
import type { Klang } from './klang'

/** Reihenfolge der Töne in der Datei, jeder in einem gleich langen Fach. */
export const FAECHER = ['zug', 'schlag', 'hell', 'leise'] as const
export const FACH = 0.16

/** Welcher Schlag wann (in Sekunden) und wie laut erklingt. */
type Schlag = [fach: (typeof FAECHER)[number], ab: number, laut: number]
const SCHLAEGE: Partial<Record<Klang, Schlag[]>> = {
  zug: [['zug', 0, 0.85]],
  // Figur trifft Figur, dann steht die eigene.
  schlagen: [['zug', 0, 0.5], ['schlag', 0.014, 0.85]],
  // Erst rückt der König, dann der Turm.
  rochade: [['leise', 0, 0.35], ['zug', 0.09, 0.9]],
  schach: [['hell', 0, 0.8]],
  umwandlung: [['leise', 0, 0.3], ['zug', 0.06, 0.9]],
}
/** Der Gegner setzt seine Figuren etwas leiser. */
const GEGNER = 0.65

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

/**
 * Spielt den Ton einer Figur und gibt zurück, wann ihr letzter Schlag fällt. null, wenn der Klang
 * keine Figur ist oder die Aufnahmen noch fehlen.
 */
export function spieleFigur(ctx: BaseAudioContext, ziel: AudioNode, klang: Klang, start: number, gegner = false): number | null {
  const schlaege = SCHLAEGE[klang]
  if (!puffer || !schlaege) return null
  for (const [fach, ab, laut] of schlaege) {
    const quelle = ctx.createBufferSource()
    quelle.buffer = puffer
    const regler = ctx.createGain()
    regler.gain.value = laut * (gegner ? GEGNER : 1)
    quelle.connect(regler).connect(ziel)
    quelle.start(start + ab, FAECHER.indexOf(fach) * FACH, FACH - 0.005)
  }
  return start + schlaege[schlaege.length - 1][1]
}
