// Gemeinsame Speicheraktionen für Aufgaben, Lektionen und Partien.
import { speichere } from './db'
import type { Aktivitaet } from '../fortschritt/statistik'
import type { Fortschritt } from '../taktik/puzzles'

export function aktivitaetMerken(a: Omit<Aktivitaet, 'zeit'>): Promise<unknown> {
  return speichere('aktivitaeten', { ...a, zeit: new Date().toISOString() }).catch(() => undefined)
}

export function taktikFortschrittMerken(f: Fortschritt): Promise<unknown> {
  return speichere('einstellungen', { name: 'taktik', wert: f }).catch(() => undefined)
}

export function lektionenMerken(geloest: string[]): Promise<unknown> {
  return speichere('einstellungen', { name: 'lektionen', wert: geloest }).catch(() => undefined)
}

export interface GespeichertePartie {
  id: string
  datum: string
  stufe: string
  /** Züge in UCI-Schreibweise, eine Partie vollständig. */
  uci: string[]
  pgn: string
  analyse?: {
    kurve: number[]
    genauigkeit: { w: number; b: number }
    fehler: { halbzug: number; fen: string; gespielt: string; bestzug: string | null; verlustCp: number; bewertung: string }[]
  }
}

export function partieMerken(p: GespeichertePartie): Promise<unknown> {
  return speichere('partien', p)
}
