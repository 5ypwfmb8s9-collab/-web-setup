// Navigation über den Teil hinter dem # der Adresse. Das funktioniert auf GitHub Pages ohne
// Server-Regeln, und die Zurück-Geste des Handys tut genau das, was man erwartet.
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Tab = 'start' | 'level' | 'aufgaben' | 'lernen' | 'profil'

export interface Ort {
  pfad: string
  /** Teile des Pfads, z. B. ['aufgaben', 't', 'fork']. */
  teile: string[]
}

function deute(pfad: string): Ort {
  return { pfad, teile: pfad.split('/').filter(Boolean) }
}

function lies(): Ort {
  try {
    return deute(decodeURI(location.hash.replace(/^#/, '')) || '/')
  } catch {
    return deute('/')
  }
}

type Wechsel = 'vor' | 'zurueck' | 'gleich'

/** Die Seite, die zu sehen ist. */
let ort = typeof location === 'undefined' ? deute('/') : lies()
/** Wohin es geht. `ort` folgt erst, wenn der Browser das alte Bild für den Übergang aufgenommen hat. */
let ziel = ort
/** So viele Seiten der App liegen im Verlauf hinter dieser. Die Zahl steht auch im Eintrag des Verlaufs und stimmt deshalb nach einer Zurück-Geste und nach dem Neuladen. */
let tiefe = 0
let laufend: ViewTransition | null = null
let letztesZurueck = -Infinity
const hoerer = new Set<() => void>()
/** Rollposition je Seite, damit man nach „Zurück“ dort weiterliest, wo man war. */
const rollstand = new Map<string, number>()
/** Seiten, die nicht oben beginnen: Der Level-Pfad öffnet sich beim aktuellen Level. */
const anfang = new Map<string, number>()

const TABS = ['level', 'aufgaben', 'lernen', 'fortschritt']
const istTabSeite = (o: Ort) => o.teile.length === 0 || (o.teile.length === 1 && TABS.includes(o.teile[0]))

function wechselArt(alt: Ort, neu: Ort, rueckwaerts: boolean): Wechsel {
  if (istTabSeite(alt) && istTabSeite(neu)) return 'gleich'
  return rueckwaerts || istTabSeite(neu) ? 'zurueck' : 'vor'
}

/** `schonGezeigt`: Das System hat den Wechsel schon animiert, etwa beim Wischen vom Rand. */
function uebergang(neu: Ort, art: Wechsel, schonGezeigt = false): void {
  if (neu.pfad === ziel.pfad) return
  if (neu.pfad === ort.pfad) {
    // Umgekehrt, bevor die andere Seite überhaupt zu sehen war. Der neue Ort sagt der Seite, dass sie wieder dran ist.
    ziel = ort = neu
    laufend?.skipTransition()
    for (const f of hoerer) f()
    return
  }
  ziel = neu
  rollstand.set(ort.pfad, window.scrollY)
  const wende = () => {
    // Inzwischen geht es woandershin.
    if (ziel !== neu) return
    flushSync(() => {
      ort = neu
      for (const f of hoerer) f()
    })
    window.scrollTo(0, anfang.get(neu.pfad) ?? (art === 'vor' ? 0 : (rollstand.get(neu.pfad) ?? 0)))
  }
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || schonGezeigt || ruhig || document.visibilityState !== 'visible') {
    // Eine Seite kann schon beim Anzeigen weiterleiten. Mitten im Zeichnen darf React nicht noch einmal zeichnen.
    queueMicrotask(wende)
    return
  }
  document.documentElement.dataset.wechsel = art
  const v = document.startViewTransition(wende)
  laufend = v
  // Ein übersprungener Übergang (schnelles Tippen) ist kein Fehler.
  v.ready.catch(() => undefined)
  void v.finished.catch(() => undefined).then(() => {
    // Läuft schon der nächste Übergang, gehört die Markierung ihm.
    if (laufend !== v) return
    laufend = null
    delete document.documentElement.dataset.wechsel
  })
}

/** Legt fest, wo diese Seite beim Öffnen steht, und rollt gleich dorthin. */
export function setzeAnfang(pfad: string, y: number): void {
  anfang.set(pfad, y)
  window.scrollTo(0, y)
}

export function rolleZumAnfang(): void {
  window.scrollTo({ top: anfang.get(ort.pfad) ?? 0, behavior: 'smooth' })
}

const gemerkteTiefe = () => (history.state as { tiefe?: number } | null)?.tiefe

/** Zurück-Geste, einfacher Link oder eingetippte Adresse. */
function folge(e: Event): void {
  const vorher = tiefe
  const gemerkt = gemerkteTiefe()
  const neu = lies()
  // Ein Link auf die Seite, die schon zu sehen ist, ersetzt nur ihren Eintrag im Verlauf.
  tiefe = gemerkt ?? (neu.pfad === ziel.pfad ? vorher : vorher + 1)
  if (gemerkt === undefined) history.replaceState({ tiefe }, '')
  uebergang(neu, wechselArt(ziel, neu, tiefe < vorher), (e as PopStateEvent).hasUAVisualTransition)
}

export function navigationStarten(): void {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  tiefe = gemerkteTiefe() ?? 0
  history.replaceState({ tiefe }, '')
  window.addEventListener('popstate', folge)
  window.addEventListener('hashchange', folge)
}

/** Öffnet eine Seite. `ersetzen` legt keinen Eintrag für „Zurück“ an. */
export function gehe(pfad: string, { ersetzen = false, art }: { ersetzen?: boolean; art?: Wechsel } = {}): void {
  const neu = deute(pfad)
  if (neu.pfad === ziel.pfad) return
  if (ersetzen) history.replaceState({ tiefe }, '', `#${pfad}`)
  else history.pushState({ tiefe: ++tiefe }, '', `#${pfad}`)
  uebergang(neu, art ?? wechselArt(ziel, neu, false))
}

/**
 * Eine Seite leitet von selbst weiter, zum Beispiel zur nächsten Aufgabe, sobald die Daten da sind. `von` ist der Ort,
 * für den sie gezeichnet wurde: Ist der Nutzer inzwischen woandershin unterwegs, holt ihn das nicht zurück.
 */
export function leiteWeiter(von: Ort, pfad: string): void {
  if (ziel === von) gehe(pfad, { ersetzen: true, art: 'gleich' })
}

/** Schreibt den Stand einer Seite in die Adresse, ohne sie zu wechseln. So ist er nach „Zurück“ und nach dem Neuladen noch da. */
export function merkeStand(pfad: string): void {
  // Geht es schon woandershin, gehört die Adresse nicht mehr dieser Seite.
  if (ziel !== ort || pfad === ort.pfad) return
  history.replaceState({ tiefe }, '', `#${pfad}`)
  ort = ziel = deute(pfad)
  for (const f of hoerer) f()
}

/** Eine Seite zurück. Kam man direkt hierher (Link, neue Sitzung), geht es zur übergeordneten Seite. */
export function zurueck(oben: string): void {
  if (tiefe === 0) return gehe(oben, { ersetzen: true, art: 'zurueck' })
  // Ein doppeltes Antippen soll nicht zwei Seiten zurückführen.
  if (performance.now() - letztesZurueck < 400) return
  letztesZurueck = performance.now()
  history.back()
}

export function useOrt(): Ort {
  return useSyncExternalStore(
    (f) => {
      hoerer.add(f)
      return () => hoerer.delete(f)
    },
    () => ort,
  )
}

/** Der Bereich der Menüleiste, zu dem eine Seite gehört. Die Einstellungen liegen im Profil. */
export function tabVon(o: Ort): Tab {
  const erster = o.teile[0]
  if (erster === 'level' || erster === 'aufgaben' || erster === 'lernen') return erster
  return erster === 'fortschritt' || erster === 'mehr' ? 'profil' : 'start'
}

/** Seiten, die den ganzen Bildschirm brauchen: Partie, Aufgabe, Lektion, Eröffnung, Analyse. */
export function istVollbild(o: Ort): boolean {
  const [a, b, c] = o.teile
  if (a === 'partie' && b === undefined) return true
  if (a === 'analyse' || (a === 'level' && b !== undefined)) return true
  if (a === 'aufgaben') return b === 't' || b === 'e' || b === 'plan' || (b === 'aufbau' && c !== 'ende') || b === 'tag' || b === 'id' || b === 'sturm' || b === 'fehler' || (b === 'meine' && c === 'ueben')
  return a === 'lernen' && b !== undefined && b !== 'eroeffnungen' && b !== 'verzeichnis'
}
