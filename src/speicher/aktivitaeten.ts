// Alle Übungen im Speicher der App. Jede Ansicht sieht neue Ergebnisse sofort.
import { useSyncExternalStore } from 'react'
import type { Aktivitaet } from '../fortschritt/statistik'
import { bitteUmDauer, speichereAlle } from './db'
import { alleMitOffenen, offene, sichere } from './kopie'

let liste: Aktivitaet[] = []
let gesehen: ReadonlySet<string> = new Set()
const hoerer = new Set<() => void>()

function setze(neu: Aktivitaet[]) {
  liste = neu
  gesehen = new Set(neu.flatMap((a) => (a.typ === 'taktik' && a.raetselId ? [a.raetselId] : [])))
  for (const f of hoerer) f()
}

let geladen = false
export const aktivitaetenGeladen = () => geladen

type Eintrag = Aktivitaet & { id: number }

/** Liest alle Übungen. Bis die Datenbank antwortet, steht hier, was die Kopie kennt. */
export async function ladeAktivitaeten(): Promise<void> {
  if (!geladen) ergaenze(offene<Eintrag>('aktivitaeten'))
  const gelesen = await alleMitOffenen<Eintrag>('aktivitaeten').catch(() => null)
  if (!gelesen) return
  geladen = true
  ergaenze(gelesen)
}

function ergaenze(dazu: Eintrag[]) {
  const nach = new Map([...dazu, ...(liste as Eintrag[])].map((a) => [a.id, a]))
  setze([...nach.values()].sort((a, b) => a.zeit.localeCompare(b.zeit) || a.id - b.id))
}

let letzteNummer = 0
/** Eindeutige, steigende Nummer. Damit legt ein zweiter Schreibversuch denselben Eintrag nicht doppelt an. */
export function naechsteNummer(): number {
  letzteNummer = Math.max(letzteNummer + 1, Date.now() * 1000)
  return letzteNummer
}

export function merkeAktivitaet(a: Omit<Aktivitaet, 'zeit' | 'id'>): void {
  const eintrag = { ...a, id: naechsteNummer(), zeit: new Date().toISOString() }
  setze([...liste, eintrag])
  void sichere('aktivitaeten', eintrag).then(bitteUmDauer)
}

export const aktivitaeten = (): readonly Aktivitaet[] => liste

/** Nimmt Übungen aus einer Sicherung dazu. Was zur selben Zeit schon da ist, zählt nicht doppelt. Ergibt die Zahl der neuen. */
export function ergaenzeAktivitaeten(dazu: Omit<Aktivitaet, 'id'>[]): number {
  const schluessel = (a: Omit<Aktivitaet, 'id'>) => `${a.zeit} ${a.typ} ${a.raetselId ?? ''}`
  const da = new Set(liste.map(schluessel))
  const neu: Eintrag[] = []
  for (const a of dazu) {
    if (da.has(schluessel(a))) continue
    da.add(schluessel(a))
    neu.push({ ...a, id: naechsteNummer() })
  }
  setze([...liste, ...neu].sort((a, b) => a.zeit.localeCompare(b.zeit)))
  // Klappt es nicht in einem Zug, kommt jeder Eintrag einzeln in die Kopie und wird später nachgeholt.
  speichereAlle('aktivitaeten', neu).catch(() => {
    for (const a of neu) void sichere('aktivitaeten', a)
  })
  return neu.length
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
