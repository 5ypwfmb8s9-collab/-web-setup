// Führt zwei Stände derselben Einstellung zusammen, ohne dass Fortschritt verloren geht: nach einer
// Störung beim Laden und beim Einspielen einer Sicherung.
import type { EigenerAufbau } from '../aufbau/eigene'
import type { Eigenfehler } from '../fehler/gedaechtnis'
import type { Einstellungen } from './einstellungen'

const beide = (a: string[], b: string[]) => [...new Set([...a, ...b])]

function fehler(a: Eigenfehler[], b: Eigenfehler[]): Eigenfehler[] {
  const nach = new Map(a.map((f) => [f.id, f]))
  for (const f of b) {
    const alt = nach.get(f.id)
    if (!alt || f.stufe > alt.stufe) nach.set(f.id, f)
  }
  return [...nach.values()].sort((x, y) => x.zeit.localeCompare(y.zeit))
}

const aufbauten = (a: EigenerAufbau[], b: EigenerAufbau[]) =>
  [...new Map([...b, ...a].map((e) => [e.id, e])).values()].sort((x, y) => x.zeit.localeCompare(y.zeit))

const REGELN: { [N in keyof Einstellungen]?: (alt: Einstellungen[N], neu: Einstellungen[N]) => Einstellungen[N] } = {
  lektionen: beide,
  eroeffnungen: beide,
  lieblinge: beide,
  eigeneFehler: fehler,
  eigeneAufbauten: aufbauten,
  sturm: (a, b) => (b.rekord > a.rekord ? b : a),
  level: (a, b) => ({ ...a, ...Object.fromEntries(Object.entries(b).map(([nr, sterne]) => [nr, Math.max(sterne, a[Number(nr)] ?? 0)])) }),
  taktikWertung: (a, b) => (b.anzahl > a.anzahl ? b : a),
}

/**
 * Bei Fortschritt zählt das Beste aus beiden, bei allem anderen die neuere Wahl. Sind die geänderten
 * `felder` bekannt, ersetzen nur sie den alten Stand.
 */
export function vereine<N extends keyof Einstellungen>(name: N, alt: Einstellungen[N], neu: Einstellungen[N], felder?: string[]): Einstellungen[N] {
  const regel = REGELN[name]
  if (regel) return regel(alt, neu)
  if (!felder) return neu
  return { ...(alt as object), ...Object.fromEntries(Object.entries(neu as object).filter(([f]) => felder.includes(f))) } as Einstellungen[N]
}
