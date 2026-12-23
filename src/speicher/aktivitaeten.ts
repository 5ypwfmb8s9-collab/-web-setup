// Alle Übungen im Speicher der App. Jede Ansicht sieht neue Ergebnisse sofort.
import { useSyncExternalStore } from 'react'
import type { Aktivitaet } from '../fortschritt/statistik'
import { alle, speichere } from './db'

let liste: Aktivitaet[] = []
let gesehen: ReadonlySet<string> = new Set()
const hoerer = new Set<() => void>()

function setze(neu: Aktivitaet[]) {
  liste = neu
  gesehen = new Set(neu.flatMap((a) => (a.typ === 'taktik' && a.raetselId ? [a.raetselId] : [])))
  for (const f of hoerer) f()
}

export async function ladeAktivitaeten(): Promise<void> {
  setze(await alle<Aktivitaet>('aktivitaeten').catch(() => []))
}

export function merkeAktivitaet(a: Omit<Aktivitaet, 'zeit' | 'id'>): void {
  const eintrag = { ...a, zeit: new Date().toISOString() }
  setze([...liste, eintrag])
  speichere('aktivitaeten', eintrag).catch(() => undefined)
}

function beobachte(f: () => void) {
  hoerer.add(f)
  return () => hoerer.delete(f)
}

export function useAktivitaeten(): Aktivitaet[] {
  return useSyncExternalStore(beobachte, () => liste)
}

/** Kennungen aller Aufgaben, die schon versucht wurden. */
export function useGesehen(): ReadonlySet<string> {
  return useSyncExternalStore(beobachte, () => gesehen)
}

export function geseheneAufgaben(): ReadonlySet<string> {
  return gesehen
}
