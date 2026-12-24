// Die Töne der Figuren sind echte Aufnahmen: Eine Spielfigur wird auf ein Brett gesetzt, kurz, hell
// und trocken und genau in dem Moment, in dem der Zug geschieht. Darüber liegt ein Knistern, das jeden
// Schlag knackig macht. Wie stark es knistert, steht in den Einstellungen zur Wahl. Quellen und Lizenz
// stehen in NOTICE.md, geschnitten werden die Töne mit scripts/figurentoene.py.
import datei from './figuren.wav?url'
import type { Figurenklang, Klang } from './klang'

/** Reihenfolge der Töne in der Datei, jeder in einem gleich langen Fach. */
export const FAECHER = [
  'zug', 'schlag', 'hell', 'leise',
  'knackig1', 'knackig2', 'knackig3', 'fein1', 'fein2', 'fein3', 'stark1', 'stark2', 'stark3',
] as const
export const FACH = 0.16
type Fach = (typeof FAECHER)[number]

/** Die Klänge zur Wahl. Der Schlag ist immer derselbe, nur das Knistern danach ist verschieden stark. */
export const KLANGARTEN = { knackig: 'Knackig', fein: 'Fein knisternd', stark: 'Stark knisternd' } as const
export type Klangart = keyof typeof KLANGARTEN

/** Welcher Schlag wann (in Sekunden) und wie laut erklingt, und wie laut es dabei knistert. */
type Schlag = [fach: Fach, ab: number, laut: number, knistern: number]
const SCHLAEGE: Record<Figurenklang, Schlag[]> = {
  zug: [['zug', 0, 0.85, 0.5]],
  // Figur trifft Figur, dann steht die eigene.
  schlagen: [['zug', 0, 0.5, 0.3], ['schlag', 0.014, 0.85, 0.65]],
  // Erst rückt der König, dann der Turm.
  rochade: [['leise', 0, 0.35, 0.15], ['zug', 0.09, 0.9, 0.5]],
  schach: [['hell', 0, 0.8, 0.3]],
  umwandlung: [['leise', 0, 0.3, 0.15], ['zug', 0.06, 0.9, 0.55]],
}
export const istFigur = (klang: Klang): klang is Figurenklang => klang in SCHLAEGE
/** So viele Muster hat jeder Klang. */
const MUSTER = 3
let zuletzt = 0

/** Keine Figur setzt zweimal gleich auf: jedes Mal ein anderes Knistern, nie dasselbe zweimal hintereinander. */
export function naechstesKnistern(art: Klangart, zufall = Math.random()): Fach {
  zuletzt = (zuletzt + 1 + Math.floor(zufall * (MUSTER - 1))) % MUSTER
  return `${art}${(zuletzt + 1) as 1 | 2 | 3}`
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

/** Spielt den Ton einer Figur und gibt zurück, wann ihr letzter Schlag fällt. null, wenn die Aufnahmen noch fehlen. */
export function spieleFigur(ctx: BaseAudioContext, ziel: AudioNode, klang: Figurenklang, art: Klangart, start: number, gegner = false): number | null {
  if (!puffer) return null
  const schlaege = SCHLAEGE[klang]
  const spieleFach = (fach: Fach, ab: number, laut: number) => {
    const quelle = ctx.createBufferSource()
    quelle.buffer = puffer
    const regler = ctx.createGain()
    regler.gain.value = laut * (gegner ? GEGNER : 1)
    quelle.connect(regler).connect(ziel)
    quelle.start(start + ab, FAECHER.indexOf(fach) * FACH, FACH - 0.005)
  }
  for (const [fach, ab, laut, knistern] of schlaege) {
    spieleFach(fach, ab, laut)
    spieleFach(naechstesKnistern(art), ab, knistern)
  }
  return start + schlaege[schlaege.length - 1][1]
}
