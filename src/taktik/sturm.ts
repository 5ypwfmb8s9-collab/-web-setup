// Aufgaben-Sturm: drei Minuten, steigende Schwierigkeit, Bonus für Serien ohne Fehler.
import type { Raetsel } from './aufgaben'

export const DAUER_MS = 180_000
export const STRAFE_MS = 10_000

/** Zeitbonus, wenn die Serie richtiger Züge genau diese Länge erreicht. Danach alle zehn Züge. */
const BONUS: [number, number][] = [[5, 3], [12, 5], [20, 7], [30, 10]]

export function bonusSekunden(serie: number): number {
  const treffer = BONUS.find(([n]) => n === serie)
  if (treffer) return treffer[1]
  return serie > 30 && serie % 10 === 0 ? 10 : 0
}

/** Länge der Serie, bei der es den nächsten Bonus gibt, und die Schwelle davor (für die Anzeige). */
export function bonusZiel(serie: number): { von: number; bis: number; sekunden: number } {
  let von = 0
  for (const [n, s] of BONUS) {
    if (serie < n) return { von, bis: n, sekunden: s }
    von = n
  }
  const stufe = Math.floor(serie / 10) * 10
  return { von: stufe, bis: stufe + 10, sekunden: 10 }
}

/** Aufgabenfolge: beginnt leicht und wird stetig schwerer. Nur kurze Aufgaben. */
export function sturmFolge(alle: Raetsel[], zufall: () => number = Math.random, anzahl = 60): Raetsel[] {
  const kurz = alle.filter((r) => !r.eigen && r.zuege.length <= 4).sort((a, b) => a.wertung - b.wertung)
  const folge: Raetsel[] = []
  for (let i = 0; i < anzahl && kurz.length > 0; i++) {
    const ziel = 550 + i * 32
    // Aus den Aufgaben, die dem Ziel am nächsten liegen, entscheidet der Zufall.
    let von = kurz.findIndex((r) => r.wertung >= ziel)
    if (von < 0) von = kurz.length
    let bis = von
    while (bis - von < 14 && (von > 0 || bis < kurz.length)) {
      if (bis === kurz.length || (von > 0 && ziel - kurz[von - 1].wertung <= kurz[bis].wertung - ziel)) von--
      else bis++
    }
    folge.push(...kurz.splice(von + Math.floor(zufall() * (bis - von)), 1))
  }
  return folge
}
