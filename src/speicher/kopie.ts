// Zweite Kopie im localStorage, für den Fall, dass die Datenbank gerade streikt oder die App mitten im
// Schreiben geschlossen wird. localStorage schreibt sofort, noch bevor die nächste Zeile läuft.
//
// Zwei Dinge liegen hier: der letzte Stand jeder Einstellung und alles, was die Datenbank noch nicht
// bestätigt hat. Der Claude-Schlüssel gehört nicht dazu, er bleibt nur in der Datenbank.
import { alle, speichere, type Speicher } from './db'

const STAND = 'zentrum:stand:'
const OFFEN = 'zentrum:offen:'

export interface Kopie {
  wert: unknown
  zeit: number
  /** Entstanden, ohne den gespeicherten Stand zu kennen. Beim nächsten Laden wird beides zusammengeführt. */
  blind?: boolean
  /** Bei blinden Ständen aus mehreren Feldern: nur diese wurden wirklich geändert. */
  felder?: string[]
}

/** Was localStorage nicht annimmt, bleibt wenigstens bis zum Schließen der App. */
const imKopf = new Map<string, string>()

function lege(schluessel: string, wert: unknown): boolean {
  const text = JSON.stringify(wert)
  imKopf.set(schluessel, text)
  try {
    localStorage.setItem(schluessel, text)
    return true
  } catch {
    return false
  }
}

function hole<T>(schluessel: string): T | null {
  let text = imKopf.get(schluessel) ?? null
  try {
    text ??= localStorage.getItem(schluessel)
    return text === null ? null : (JSON.parse(text) as T)
  } catch {
    return null
  }
}

function entferne(schluessel: string) {
  imKopf.delete(schluessel)
  try {
    localStorage.removeItem(schluessel)
  } catch {
    // Dann lag dort auch nichts.
  }
}

const NICHT_KOPIEREN = new Set(['ki'])

export function kopiereStand(name: string, kopie: Kopie): boolean {
  if (!NICHT_KOPIEREN.has(name)) return lege(STAND + name, kopie)
  imKopf.set(STAND + name, JSON.stringify(kopie))
  return false
}

export function kopieVon(name: string): Kopie | null {
  const k = hole<Kopie>(STAND + name)
  return k && typeof k.zeit === 'number' && 'wert' in k ? k : null
}

type Satz = { id: number | string }
const offenName = (store: Speicher, id: Satz['id']) => `${OFFEN}${store}:${id}`

let verloren = false
const hoerer = new Set<() => void>()
function melde(neu: boolean) {
  if (neu === verloren) return
  verloren = neu
  for (const f of hoerer) f()
}
/** Weder Datenbank noch Kopie haben die letzte Änderung angenommen. */
export const speicherVerloren = () => verloren
export const beobachteSpeicher = (f: () => void) => {
  hoerer.add(f)
  return () => hoerer.delete(f)
}
/** Nach jedem Schreiben: Hat es die Datenbank, oder wenigstens die Kopie? */
export const meldeSchreiben = (inDatenbank: boolean, inKopie: boolean) => melde(!inDatenbank && !inKopie)

/** Schreibt einen Datensatz erst in die Kopie, dann in die Datenbank. Bestätigt sie ihn, wird die Kopie nicht mehr gebraucht. */
export async function sichere<T extends Satz>(store: Speicher, satz: T): Promise<boolean> {
  const schluessel = offenName(store, satz.id)
  const inKopie = lege(schluessel, satz)
  const text = imKopf.get(schluessel)
  try {
    await speichere(store, satz)
    // Kam inzwischen eine neuere Fassung desselben Datensatzes, wartet die noch auf ihre eigene Bestätigung.
    if (imKopf.get(schluessel) === text) entferne(schluessel)
    meldeSchreiben(true, inKopie)
    return true
  } catch {
    meldeSchreiben(false, inKopie)
    return false
  }
}

/** Datensätze, die noch nicht in der Datenbank bestätigt sind. */
export function offene<T extends Satz>(store: Speicher): T[] {
  const anfang = offenName(store, '')
  const namen = new Set([...imKopf.keys()].filter((k) => k.startsWith(anfang)))
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith(anfang)) namen.add(k)
    }
  } catch {
    // Ohne localStorage zählt nur, was im Kopf ist.
  }
  return [...namen].flatMap((k) => hole<T>(k) ?? [])
}

/** Bringt Liegengebliebenes in die Datenbank. */
export async function holeNach(): Promise<void> {
  for (const store of ['aktivitaeten', 'partien'] as const) {
    for (const satz of offene(store)) if (!(await sichere(store, satz))) return
  }
}

/** Alles aus der Datenbank, ergänzt um das, was sie noch nicht bestätigt hat. */
export async function alleMitOffenen<T extends Satz>(store: Speicher): Promise<T[]> {
  const nach = new Map((await alle<T>(store)).map((s) => [s.id, s]))
  for (const s of offene<T>(store)) nach.set(s.id, s)
  return [...nach.values()]
}
