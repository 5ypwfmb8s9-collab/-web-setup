// Bewegungsunschärfe: Hinter einer Figur, die sich bewegt, laufen verblassende, unscharfe Kopien her.
// Sie folgen demselben Weg mit etwas Abstand in der Zeit. So zeigt der Schweif immer genau in die
// Gegenrichtung, auch beim Springer, wird mit dem Tempo länger und ist weg, sobald die Figur ruht.
// An Maus oder Finger neigt sich die Figur außerdem in die Richtung, in die sie gezogen wird.

/** Dauer und Verlauf, mit denen Figuren gleiten. Gilt auch für `.figur` in index.css. */
export const GLEIT_MS = 210
const GLEIT_KURVE = 'cubic-bezier(0.3, 0.1, 0.25, 1)'

/** So weit hängt das Ende des Schweifs der Figur nach, beim Gleiten und beim Ziehen von Hand. */
const LAENGE_GLEITEN = 72
const LAENGE_ZIEHEN = 92
const KOPIEN_ZIEHEN = 11
/** Über diese Zeit wird gemessen, wie schnell die Figur an Maus oder Finger ist. */
const TEMPO_MS = 45
/** Je weiter der Zug, desto mehr Kopien. Zu wenige sähen aus wie einzelne Geisterfiguren statt wie Unschärfe. */
const kopienFuer = (felder: number) => Math.min(16, 4 + Math.ceil(felder * 1.9))
/** Kopie `i` von `n`: vorn dichter und schärfer, hinten blasser und weicher. */
const deckkraft = (i: number, n: number) => 0.35 * (1 - i / n) + 0.04
const unschaerfe = (i: number, n: number) => 0.45 + (i / n) * 1.1

export interface Punkt {
  t: number
  x: number
  y: number
}

/** So schräg liegt eine gezogene Figur höchstens, in Grad, und ab diesem Tempo in Feldern je Millisekunde. */
const NEIGUNG_MAX = 13
const NEIGUNG_TEMPO = 0.016
/** So lange braucht sie, um ihrem Tempo zu folgen und sich wieder aufzurichten. */
const NEIGUNG_TRAEGE = 75

/** Eine schnell gezogene Figur legt sich in die Bewegung, wie etwas, das man oben festhält. `tempo` nach rechts ist positiv. */
export function neigungNach(neigung: number, tempo: number, ms: number): number {
  const ziel = Math.max(-1, Math.min(1, tempo / NEIGUNG_TEMPO)) * NEIGUNG_MAX
  return ziel + (neigung - ziel) * Math.exp(-ms / NEIGUNG_TRAEGE)
}

/** Wo die Figur zur Zeit `t` war, aus den gemessenen Punkten dazwischen berechnet. */
export function ortZu(spur: Punkt[], t: number): { x: number; y: number } {
  let i = spur.length - 1
  while (i > 0 && spur[i].t > t) i--
  const a = spur[i]
  const b = spur[i + 1]
  if (!b || t <= a.t) return { x: a.x, y: a.y }
  const teil = (t - a.t) / (b.t - a.t)
  return { x: a.x + (b.x - a.x) * teil, y: a.y + (b.y - a.y) * teil }
}

const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function kopien(ebene: HTMLElement, bild: string, anzahl: number): HTMLImageElement[] {
  return Array.from({ length: anzahl }, (_, i) => {
    const el = document.createElement('img')
    el.src = bild
    el.alt = ''
    el.className = 'schweif'
    el.style.setProperty('--unschaerfe', `${unschaerfe(i, anzahl).toFixed(2)}cqw`)
    // Die blassesten Kopien liegen zuunterst.
    ebene.prepend(el)
    return el
  })
}

/** Schweif für eine Figur, die von selbst gleitet. `von` und `nach` sind ihre Lagen als transform, `felder` die Weite des Zugs. */
export function gleitSchweif(ebene: HTMLElement, figur: HTMLImageElement, von: string, nach: string, felder: number): void {
  if (ruhig()) return
  const n = kopienFuer(felder)
  kopien(ebene, figur.src, n).forEach((el, i) => {
    const zeit = { duration: GLEIT_MS, delay: ((i + 1) / n) * LAENGE_GLEITEN, fill: 'both' as const }
    el.animate({ transform: [von, nach] }, { ...zeit, easing: GLEIT_KURVE })
    const weg = () => el.remove()
    el.animate({ opacity: [0, deckkraft(i, n), deckkraft(i, n), 0], offset: [0, 0.12, 0.6, 1] }, zeit).finished.then(weg, weg)
  })
  figur.animate({ filter: ['blur(0)', 'blur(0.48cqw)', 'blur(0)'], offset: [0, 0.3, 0.85] }, { duration: GLEIT_MS })
}

export interface Ziehschweif {
  bewege: (x: number, y: number) => void
  ende: () => void
}

/** Schweif für eine Figur an Maus oder Finger. `feld` ist die Breite eines Felds in Pixeln, `groesse` ihre Vergrößerung. */
export function ziehSchweif(ebene: HTMLElement, figur: HTMLImageElement, feld: number, groesse: number): Ziehschweif | null {
  if (ruhig()) return null
  const n = KOPIEN_ZIEHEN
  const alle = kopien(ebene, figur.src, n)
  for (const el of alle) el.dataset.hand = ''
  let spur: Punkt[] = []
  let bild = 0
  let neigung = 0
  let zuletzt = 0
  const zeichne = () => {
    const jetzt = performance.now()
    const kopf = spur[spur.length - 1]
    const tempo = (kopf.x - ortZu(spur, jetzt - TEMPO_MS).x) / feld / TEMPO_MS
    // Nach einer Pause zählt nur ein Bild, sonst kippt die Figur mit einem Ruck.
    neigung = neigungNach(neigung, tempo, Math.min(34, jetzt - zuletzt))
    zuletzt = jetzt
    let weg = 0
    alle.forEach((el, i) => {
      const p = ortZu(spur, jetzt - ((i + 1) / n) * LAENGE_ZIEHEN)
      weg = Math.hypot(p.x - kopf.x, p.y - kopf.y)
      el.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${neigung.toFixed(2)}deg) scale(${groesse})`
      // Liegt die Kopie noch unter der Figur, ist von ihr nichts zu sehen.
      el.style.opacity = String(Math.min(1, weg / (feld * 0.4)) * deckkraft(i, n))
    })
    const steht = weg < 0.5 && Math.abs(neigung) < 0.2
    figur.style.setProperty('--unschaerfe', `${Math.min(feld * 0.05, weg * 0.022).toFixed(2)}px`)
    figur.style.setProperty('--neigung', steht ? '0deg' : `${neigung.toFixed(2)}deg`)
    // Alles, was älter ist als der Schweif, wird nicht mehr gebraucht.
    const grenze = jetzt - LAENGE_ZIEHEN
    while (spur.length > 1 && spur[1].t < grenze) spur = spur.slice(1)
    bild = steht ? 0 : requestAnimationFrame(zeichne)
  }
  return {
    bewege(x, y) {
      spur.push({ t: performance.now(), x, y })
      if (!bild) bild = requestAnimationFrame(zeichne)
    },
    ende() {
      cancelAnimationFrame(bild)
      figur.style.removeProperty('--unschaerfe')
      figur.style.removeProperty('--neigung')
      for (const el of alle) el.remove()
    },
  }
}
