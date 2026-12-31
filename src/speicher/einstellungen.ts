// Einstellungen: liegen im Speicher der App und werden beim Start einmal aus IndexedDB gelesen.
// Danach sind sie sofort verfügbar, ohne dass eine Ansicht auf die Datenbank warten muss.
import { useSyncExternalStore } from 'react'
import type { EigenerAufbau } from '../aufbau/eigene'
import type { Niveau } from '../coach/niveau'
import type { Netz } from '../engine/netz'
import type { Eigenfehler } from '../fehler/gedaechtnis'
import type { PartieSicherung } from '../partie/steuerung'
import type { Klangart } from '../ton/figuren'
import type { Signalart } from '../ton/signale'
import { alle, speichere } from './db'
import { kopieVon, kopiereStand, meldeSchreiben } from './kopie'
import { vereine } from './vereinen'

export interface Einstellungen {
  /** `klang`: wie stark es knistert, wenn eine Figur aufsetzt. `signale`: welches Instrument „richtig“ oder „gewonnen“ spielt. */
  ton: { an: boolean; trotzStumm: boolean; klang: Klangart; signale: Signalart }
  haptik: { an: boolean }
  /** `zentrum`: Rahmen um die vier Mittelfelder. */
  brett: { koordinaten: boolean; zielfelder: boolean; zentrum: boolean }
  engine: { netz: Netz; gruendlichkeit: 'schnell' | 'normal' | 'gruendlich' }
  ki: { schluessel: string; modell: KiModellId; automatisch: boolean }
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
  /** Verpasste Angriffe aus eigenen Partien, siehe src/aufbau/eigene.ts. */
  eigeneAufbauten: EigenerAufbau[]
  /** Eröffnungen, die ohne Hilfe nachgespielt wurden, als „kennung:linie“. */
  eroeffnungen: string[]
  /** Eröffnungen mit Herz, die neueste zuerst, siehe src/eroeffnung/lieblinge.ts. */
  lieblinge: string[]
  /** Sterne je geschafftem Level, siehe src/level. */
  level: Record<number, number>
  /** Angefangene Level nach Nummer. */
  levelLauf: Record<number, Levellauf>
}

export interface Levellauf {
  /** So viele Aufgaben sind gelöst, so viele Sterne noch da. */
  geloest: number
  sterne: number
  /** Für die nächste Aufgabe ist ein Tipp schon bezahlt. */
  tipp?: boolean
}

export type KiModellId = 'claude-opus-5-6' | 'claude-sonnet-5-6' | 'claude-haiku-5-5'

export const STANDARD: Einstellungen = {
  ton: { an: true, trotzStumm: false, klang: 'fein', signale: 'glas' },
  haptik: { an: true },
  brett: { koordinaten: true, zielfelder: true, zentrum: true },
  engine: { netz: 'lite', gruendlichkeit: 'normal' },
  ki: { schluessel: '', modell: 'claude-opus-5-6', automatisch: true },
  kiVerbrauch: { texte: 0, dollar: 0 },
  spiel: { stufe: 3, farbe: 'w', lernmodus: false },
  coachReiter: 'zug',
  coach: { sprache: 'auto' },
  taktikWertung: { wertung: 1000, anzahl: 0 },
  sturm: { rekord: 0 },
  lektionen: [],
  laufendePartie: null,
  eigeneFehler: [],
  eigeneAufbauten: [],
  eroeffnungen: [],
  lieblinge: [],
  level: {},
  levelLauf: {},
}

type Name = keyof Einstellungen
let stand: Einstellungen = { ...STANDARD }
const hoerer = new Set<() => void>()

function melde() {
  for (const f of hoerer) f()
}

/** Früher gab es drei Stufen statt einer Wertung. */
const ALTE_STUFEN: Record<string, number> = { leicht: 1000, mittel: 1300, schwer: 1600 }

interface Satz {
  name: string
  wert: unknown
  /** Wann gespeichert. Fehlt bei älteren Ständen. */
  zeit?: number
}

/** Erst wenn die Datenbank einmal gelesen ist, darf etwas über ihren Stand geschrieben werden. */
let geladen = false
export const einstellungenGeladen = () => geladen
/** Wann jede Einstellung zuletzt geändert wurde. */
const zeiten = new Map<Name, number>()

const ausFeldern = (name: Name) => STANDARD[name] !== null && typeof STANDARD[name] === 'object' && !Array.isArray(STANDARD[name])

/** Neue Felder bekommen ihren Standardwert, auch wenn ein älterer Stand gespeichert ist. */
function ergaenze<N extends Name>(name: N, wert: unknown): Einstellungen[N] {
  const vorgabe = STANDARD[name] as object
  return (ausFeldern(name) && wert && typeof wert === 'object' ? { ...vorgabe, ...wert } : wert) as Einstellungen[N]
}

function schreibe(name: Name, inKopie: boolean): void {
  speichere<Satz>('einstellungen', () => ({ name, wert: stand[name], zeit: zeiten.get(name) }))
    .then(() => meldeSchreiben(true, inKopie), () => meldeSchreiben(false, inKopie))
}

/**
 * Liest alle Einstellungen aus der Datenbank und aus der Kopie im localStorage. Der neuere Stand gilt.
 * Die Kopie gilt sofort und so lange, bis die Datenbank antwortet.
 */
export async function ladeEinstellungen(): Promise<void> {
  if (!geladen) uebernimm(null)
  const saetze = await alle<Satz>('einstellungen').catch(() => null)
  if (saetze) uebernimm(saetze)
}

function uebernimm(saetze: Satz[] | null): void {
  const nach = new Map(saetze?.map((s) => [s.name, s]))
  const neu: Record<string, unknown> = { ...STANDARD }
  const nachtragen: Name[] = []
  for (const name of Object.keys(STANDARD) as Name[]) {
    const satz = nach.get(name)
    const kopie = kopieVon(name)
    const ausDatenbank = satz?.wert === undefined ? undefined : ergaenze(name, satz.wert)
    if (kopie && (kopie.blind || !satz || kopie.zeit > (satz.zeit ?? 0))) {
      const ausKopie = ergaenze(name, kopie.wert)
      neu[name] = kopie.blind && ausDatenbank !== undefined ? vereine(name, ausDatenbank, ausKopie, kopie.felder) : ausKopie
      zeiten.set(name, kopie.zeit)
      if (saetze) nachtragen.push(name)
    } else if (ausDatenbank !== undefined) {
      neu[name] = ausDatenbank
      zeiten.set(name, satz?.zeit ?? 0)
    }
  }
  const alt = nach.get('taktik') as { wert?: { stufe?: string } } | undefined
  const wertung = neu.taktikWertung as Einstellungen['taktikWertung']
  if (wertung.anzahl === 0 && alt?.wert?.stufe && ALTE_STUFEN[alt.wert.stufe]) {
    neu.taktikWertung = { wertung: ALTE_STUFEN[alt.wert.stufe], anzahl: 0 }
  }
  stand = neu as unknown as Einstellungen
  if (saetze) geladen = true
  for (const name of nachtragen) schreibe(name, kopiereStand(name, { wert: stand[name], zeit: zeiten.get(name)! }))
  melde()
}

export function einstellung<N extends Name>(name: N): Einstellungen[N] {
  return stand[name]
}

export function setzeEinstellung<N extends Name>(name: N, wert: Einstellungen[N]): void {
  const alt = stand[name]
  stand = { ...stand, [name]: wert }
  const zeit = Math.max(Date.now(), (zeiten.get(name) ?? 0) + 1)
  zeiten.set(name, zeit)
  // Ist der gespeicherte Stand noch unbekannt, darf dieser hier ihn später nicht einfach ersetzen.
  const vorige = geladen ? null : kopieVon(name)
  const blind = !geladen && (vorige === null || vorige.blind === true)
  const felder = blind && ausFeldern(name)
    ? [...new Set([...(vorige?.felder ?? []), ...Object.keys(wert as object).filter((f) => (wert as Record<string, unknown>)[f] !== (alt as Record<string, unknown>)[f])])]
    : undefined
  const inKopie = kopiereStand(name, blind ? { wert, zeit, blind, felder } : { wert, zeit })
  melde()
  if (geladen) schreibe(name, inKopie)
  else meldeSchreiben(false, inKopie)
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
