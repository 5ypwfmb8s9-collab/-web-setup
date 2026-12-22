// Fortschritt aus den gespeicherten Aktivitäten. Reine Funktionen, ohne Speicherzugriff.

export interface Aktivitaet {
  id?: number
  /** ISO-Zeitstempel. */
  zeit: string
  typ: 'taktik' | 'lektion' | 'analyse'
  thema: string
  richtig: boolean
}

function tagVon(zeit: string): string {
  return zeit.slice(0, 10)
}

function tagesText(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/**
 * Tagesserie: Anzahl aufeinanderfolgender Tage mit mindestens einer Aktivität.
 * Der heutige Tag zählt, wenn er bereits eine Aktivität hat; sonst zählt die Serie bis gestern.
 */
export function tagesSerie(aktivitaeten: Aktivitaet[], heute: Date): number {
  const tage = new Set(aktivitaeten.map((a) => tagVon(a.zeit)))
  const tag = new Date(heute)
  if (!tage.has(tagesText(tag))) tag.setUTCDate(tag.getUTCDate() - 1)
  let serie = 0
  while (tage.has(tagesText(tag))) {
    serie++
    tag.setUTCDate(tag.getUTCDate() - 1)
  }
  return serie
}

export interface ThemaStand {
  thema: string
  richtig: number
  gesamt: number
  quote: number
}

/** Ergebnisse je Thema, sortiert nach Quote (schwächste zuerst). */
export function themenStand(aktivitaeten: Aktivitaet[]): ThemaStand[] {
  const karte = new Map<string, { richtig: number; gesamt: number }>()
  for (const a of aktivitaeten) {
    const e = karte.get(a.thema) ?? { richtig: 0, gesamt: 0 }
    e.gesamt++
    if (a.richtig) e.richtig++
    karte.set(a.thema, e)
  }
  return [...karte.entries()]
    .map(([thema, e]) => ({ thema, ...e, quote: e.gesamt ? e.richtig / e.gesamt : 0 }))
    .sort((a, b) => a.quote - b.quote || b.gesamt - a.gesamt)
}

/** Stärken (hohe Quote, mindestens zwei Versuche) und Schwächen (niedrige Quote). */
export function staerkenUndSchwaechen(stand: ThemaStand[]): { staerken: ThemaStand[]; schwaechen: ThemaStand[] } {
  const erfasst = stand.filter((s) => s.gesamt >= 2)
  return {
    schwaechen: erfasst.filter((s) => s.quote < 0.7),
    staerken: erfasst.filter((s) => s.quote >= 0.8),
  }
}

/** Vorschlag für die nächste Übung: das schwächste Thema, sonst ein neues Thema. */
export function naechsteUebung(stand: ThemaStand[], alleThemen: string[]): string {
  const schwach = stand.find((s) => s.gesamt >= 2 && s.quote < 0.7)
  if (schwach) {
    return `Übe als Nächstes ${schwach.thema}: bisher ${schwach.richtig} von ${schwach.gesamt} richtig.`
  }
  const ungeuebt = alleThemen.find((t) => !stand.some((s) => s.thema === t))
  if (ungeuebt) return `Probiere ein neues Thema: ${ungeuebt}.`
  return 'Gut gemacht. Löse weiter Aufgaben, um deine Stärken zu festigen.'
}
