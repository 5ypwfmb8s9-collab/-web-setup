// Was auf dem Level-Pfad schon geschafft ist. Gespeichert werden nur die Sterne je Level.
import { ANZAHL, JE_WELT, planVon } from './welten'

export type LevelStand = Record<number, number>
export const STERNE = 3

/** Das nächste Level: eins nach dem höchsten geschafften, am Ende des Pfads das letzte. */
export function aktuellesLevel(stand: LevelStand): number {
  return Math.min(ANZAHL, Math.max(0, ...Object.keys(stand).map(Number)) + 1)
}

/** Prüfungen sind immer offen. Wer schon mehr kann, überspringt damit die Level davor. */
export function istOffen(nr: number, stand: LevelStand): boolean {
  return nr >= 1 && nr <= ANZAHL && Number.isInteger(nr) && (nr <= aktuellesLevel(stand) || planVon(nr).art === 'pruefung')
}

export function sterneInWelt(welt: number, stand: LevelStand): number {
  return Array.from({ length: JE_WELT }, (_, i) => stand[welt * JE_WELT + i + 1] ?? 0).reduce((a, b) => a + b, 0)
}

/** Trägt ein geschafftes Level ein. Ein schlechterer Versuch ändert nichts. */
export function mitSternen(stand: LevelStand, nr: number, sterne: number): LevelStand {
  return { ...stand, [nr]: Math.max(sterne, stand[nr] ?? 0) }
}
