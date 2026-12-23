// Einstellungen: liegen im Speicher der App und werden beim Start einmal aus IndexedDB gelesen.
// Danach sind sie sofort verfügbar, ohne dass eine Ansicht auf die Datenbank warten muss.
import { useSyncExternalStore } from 'react'
import type { Niveau } from '../coach/niveau'
import type { Netz } from '../engine/netz'
import type { Eigenfehler } from '../fehler/gedaechtnis'
import type { PartieSicherung } from '../partie/steuerung'
import { lese, speichere } from './db'

export interface Einstellungen {
  ton: { an: boolean; trotzStumm: boolean }
  haptik: { an: boolean }
  /** `zentrum`: Rahmen um die vier Mittelfelder. */
  brett: { koordinaten: boolean; zielfelder: boolean; zentrum: boolean }
  engine: { netz: Netz; gruendlichkeit: 'schnell' | 'normal' | 'gruendlich' }
  ki: { schluessel: string; modell: KiModellId; automatisch: boolean; hinweisWeg: boolean }
  /** Fertige Texte und ihre Kosten in US-Dollar, aus den Zahlen der API zusammengezählt. */
  kiVerbrauch: { texte: number; dollar: number }
  spiel: { stufe: number; farbe: 'w' | 'b' | 'zufall'; lernmodus: boolean }
  coachReiter: 'zug' | 'naechste'
  /** Wie der Coach spricht. „auto“ richtet sich nach der Stufe des Gegners. */
  coach: { sprache: 'auto' | Niveau }
  taktikWertung: { wertung: number; anzahl: number }
  sturm: { rekord: number }
  lektionen: string[]
  laufendePartie: PartieSicherung | null
  /** Fehler aus eigenen Partien, siehe src/fehler. */
  eigeneFehler: Eigenfehler[]
  /** Eröffnungen, die ohne Hilfe nachgespielt wurden, als „kennung:linie“. */
  eroeffnungen: string[]
}

export type KiModellId = 'claude-opus-5-6' | 'claude-sonnet-5-6' | 'claude-haiku-5-5'

export const STANDARD: Einstellungen = {
  ton: { an: true, trotzStumm: false },
  haptik: { an: true },
  brett: { koordinaten: true, zielfelder: true, zentrum: true },
  engine: { netz: 'lite', gruendlichkeit: 'normal' },
  ki: { schluessel: '', modell: 'claude-opus-5-6', automatisch: true, hinweisWeg: false },
  kiVerbrauch: { texte: 0, dollar: 0 },
  spiel: { stufe: 3, farbe: 'w', lernmodus: false },
  coachReiter: 'zug',
  coach: { sprache: 'auto' },
  taktikWertung: { wertung: 1000, anzahl: 0 },
  sturm: { rekord: 0 },
  lektionen: [],
  laufendePartie: null,
  eigeneFehler: [],
  eroeffnungen: [],
}

type Name = keyof Einstellungen
let stand: Einstellungen = { ...STANDARD }
const hoerer = new Set<() => void>()

function melde() {
  for (const f of hoerer) f()
}

/** Früher gab es drei Stufen statt einer Wertung. */
const ALTE_STUFEN: Record<string, number> = { leicht: 1000, mittel: 1300, schwer: 1600 }

/** Liest alle Einstellungen. Fehlt die Datenbank (z. B. privates Fenster), gelten die Standardwerte. */
export async function ladeEinstellungen(): Promise<void> {
  const neu: Record<string, unknown> = { ...STANDARD }
  try {
    for (const name of Object.keys(STANDARD) as Name[]) {
      const satz = await lese<{ wert: unknown }>('einstellungen', name)
      if (satz === undefined || satz.wert === undefined) continue
      const vorgabe = STANDARD[name]
      const istObjekt = vorgabe !== null && typeof vorgabe === 'object' && !Array.isArray(vorgabe)
      // Neue Felder bekommen ihren Standardwert, auch wenn ein älterer Stand gespeichert ist.
      neu[name] = istObjekt && satz.wert && typeof satz.wert === 'object' ? { ...vorgabe, ...satz.wert } : satz.wert
    }
    const alt = await lese<{ wert?: { stufe?: string } }>('einstellungen', 'taktik')
    const wertung = neu.taktikWertung as Einstellungen['taktikWertung']
    if (wertung.anzahl === 0 && alt?.wert?.stufe && ALTE_STUFEN[alt.wert.stufe]) {
      neu.taktikWertung = { wertung: ALTE_STUFEN[alt.wert.stufe], anzahl: 0 }
    }
  } catch {
    // Ohne Datenbank läuft die App weiter, merkt sich aber nichts.
  }
  stand = neu as unknown as Einstellungen
  melde()
}

export function einstellung<N extends Name>(name: N): Einstellungen[N] {
  return stand[name]
}

export function setzeEinstellung<N extends Name>(name: N, wert: Einstellungen[N]): void {
  stand = { ...stand, [name]: wert }
  melde()
  speichere('einstellungen', { name, wert }).catch(() => undefined)
}

/** Ändert einzelne Felder einer Einstellung. */
export function aendere<N extends Name>(name: N, teil: Partial<Einstellungen[N]>): void {
  setzeEinstellung(name, { ...(stand[name] as object), ...(teil as object) } as Einstellungen[N])
}

function beobachte(f: () => void) {
  hoerer.add(f)
  return () => hoerer.delete(f)
}

export function useEinstellung<N extends Name>(name: N): Einstellungen[N] {
  return useSyncExternalStore(beobachte, () => stand[name])
}
