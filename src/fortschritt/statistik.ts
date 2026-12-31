// Fortschritt aus den gespeicherten Aktivitäten. Reine Funktionen, ohne Speicherzugriff.

export interface Aktivitaet {
  id?: number
  /** ISO-Zeitstempel. */
  zeit: string
  typ: 'taktik' | 'strategie' | 'lektion' | 'analyse' | 'sturm' | 'aufbau'
  /** Bei Aufgaben das wichtigste Motiv, bei der Strategie der Plan, bei Lektionen das Kapitel, bei „Matt aufbauen“ das Figurenpaar. */
  thema: string
  richtig: boolean
  /** Nur Aufgaben: alle Motive, Kennung, Wertung der Aufgabe und eigene Wertung danach. */
  themen?: string[]
  raetselId?: string
  aufgabenWertung?: number
  wertung?: number
  /** Mit Tipp gelöst oder schon früher versucht: zählt als Übung, sagt aber nichts über Stärken und Schwächen. */
  hilfe?: boolean
  wiederholt?: boolean
  /** Nur Strategie: Der Plan war gleich beim ersten Mal richtig. */
  plan?: boolean
  /** Nur „Matt aufbauen“: was ohne Hilfe erkannt wurde. Fehlt, wenn es nicht gefragt war oder schon markiert. */
  figur?: boolean
  zielfeld?: boolean
  folge?: boolean
  zeitpunkt?: boolean
  /** Nur Sturm: gelöste Aufgaben. */
  punkte?: number
}

/** Kalendertag nach Ortszeit, z. B. „2026-12-22“. */
export function tagVon(zeit: string | Date): string {
  const d = new Date(zeit)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Tagesserie: Anzahl aufeinanderfolgender Tage mit mindestens einer Aktivität.
 * Der heutige Tag zählt, wenn er bereits eine Aktivität hat; sonst zählt die Serie bis gestern.
 */
export function tagesSerie(aktivitaeten: Aktivitaet[], heute: Date): number {
  const tage = new Set(aktivitaeten.map((a) => tagVon(a.zeit)))
  const tag = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate(), 12)
  if (!tage.has(tagVon(tag))) tag.setDate(tag.getDate() - 1)
  let serie = 0
  while (tage.has(tagVon(tag))) {
    serie++
    tag.setDate(tag.getDate() - 1)
  }
  return serie
}

/** Übungen je Tag für die letzten `tage` Tage, der älteste zuerst. */
export function uebungenProTag(aktivitaeten: Aktivitaet[], heute: Date, tage = 7): { tag: string; datum: Date; anzahl: number }[] {
  const zaehler = new Map<string, number>()
  for (const a of aktivitaeten) {
    const t = tagVon(a.zeit)
    zaehler.set(t, (zaehler.get(t) ?? 0) + (a.punkte ?? 1))
  }
  return Array.from({ length: tage }, (_, i) => {
    const datum = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - (tage - 1 - i), 12)
    return { tag: tagVon(datum), datum, anzahl: zaehler.get(tagVon(datum)) ?? 0 }
  })
}

export interface ThemaStand {
  thema: string
  richtig: number
  gesamt: number
  quote: number
}

/** Ergebnisse je Thema der Aufgaben, das schwächste zuerst. */
export function themenStand(aktivitaeten: Aktivitaet[]): ThemaStand[] {
  const karte = new Map<string, { richtig: number; gesamt: number }>()
  for (const a of aktivitaeten) {
    if (a.typ !== 'taktik' || a.hilfe || a.wiederholt) continue
    for (const thema of a.themen ?? [a.thema]) {
      const e = karte.get(thema) ?? { richtig: 0, gesamt: 0 }
      e.gesamt++
      if (a.richtig) e.richtig++
      karte.set(thema, e)
    }
  }
  return [...karte.entries()]
    .map(([thema, e]) => ({ thema, ...e, quote: e.richtig / e.gesamt }))
    .sort((a, b) => a.quote - b.quote || b.gesamt - a.gesamt)
}

/** Kennungen der Aufgaben, die zuletzt danebengingen, die älteste zuerst. Einmal gelöst, fallen sie heraus. */
export function offeneFehler(aktivitaeten: Aktivitaet[]): string[] {
  const offen = new Set<string>()
  for (const a of aktivitaeten) {
    if (a.typ !== 'taktik' || !a.raetselId) continue
    if (!a.richtig) offen.add(a.raetselId)
    else if (!a.hilfe) offen.delete(a.raetselId)
  }
  return [...offen]
}

/** Unter dieser Zahl von Versuchen sagt eine Quote noch nichts aus. */
export const MINDEST_VERSUCHE = 3

/** Stärken (hohe Quote) und Schwächen (niedrige Quote), jeweils die deutlichsten zuerst. */
export function staerkenUndSchwaechen(stand: ThemaStand[]): { staerken: ThemaStand[]; schwaechen: ThemaStand[] } {
  const erfasst = stand.filter((s) => s.gesamt >= MINDEST_VERSUCHE)
  return {
    schwaechen: erfasst.filter((s) => s.quote < 0.6),
    staerken: erfasst.filter((s) => s.quote >= 0.75).reverse(),
  }
}

export interface Uebung {
  thema: string
  grund: 'schwach' | 'neu' | 'mix'
  stand?: ThemaStand
}

/** Vorschlag für die nächste Übung: das schwächste Thema, sonst das erste, das noch fehlt. */
export function naechsteUebung(stand: ThemaStand[], alleThemen: string[]): Uebung {
  const schwach = staerkenUndSchwaechen(stand).schwaechen[0]
  if (schwach) return { thema: schwach.thema, grund: 'schwach', stand: schwach }
  const neu = alleThemen.find((t) => !stand.some((s) => s.thema === t))
  return neu ? { thema: neu, grund: 'neu' } : { thema: 'mix', grund: 'mix' }
}

export type Schritt = { art: 'fehler'; anzahl: number } | { art: 'lektion'; id: number } | { art: 'uebung'; uebung: Uebung }

/**
 * Was jetzt am meisten bringt: erst die eigenen Fehler, dann ein erkennbar schwaches Thema, dann die
 * nächste Lektion. So beginnt, wer neu ist, bei Lektion 1. Erst danach kommen neue Themen.
 */
export function naechsterSchritt(eigeneFehler: number, uebung: Uebung, lektion: number | null): Schritt {
  if (eigeneFehler > 0) return { art: 'fehler', anzahl: eigeneFehler }
  if (uebung.grund !== 'schwach' && lektion !== null) return { art: 'lektion', id: lektion }
  return { art: 'uebung', uebung }
}

/** Längste Tagesserie, die es je gab. */
export function besteSerie(aktivitaeten: Aktivitaet[]): number {
  const tage = [...new Set(aktivitaeten.map((a) => tagVon(a.zeit)))].sort()
  let beste = 0
  let serie = 0
  let davor: string | null = null
  for (const t of tage) {
    const [j, m, d] = t.split('-').map(Number)
    serie = davor === tagVon(new Date(j, m - 1, d - 1, 12)) ? serie + 1 : 1
    beste = Math.max(beste, serie)
    davor = t
  }
  return beste
}

/** So viele Übungen bringen den Tagesbauer von der zweiten auf die achte Reihe. */
export const TAGESZIEL = 6

/** Auf welcher Reihe der Tagesbauer steht: Er beginnt auf der zweiten und geht mit jeder Übung ein Feld weiter. */
export const bauernReihe = (uebungen: number) => 2 + Math.min(TAGESZIEL, uebungen)
