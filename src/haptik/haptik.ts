// Vibration. Android-Browser können sie direkt auslösen. Safari auf dem iPhone kann das nicht, dort
// klopft aber jeder native Schalter (<input type="checkbox" switch>), den ein Finger umlegt.
// Deshalb liegt auf dem iPhone ein durchsichtiger Schalter über dem Brett und über wichtigen Knöpfen.
import { einstellung, useEinstellung } from '../speicher/einstellungen'
import type { Klang } from '../ton/klang'

export type HaptikArt = 'vibration' | 'schalter'

/** Womit kann dieses Gerät etwas spüren lassen? null: gar nicht, zum Beispiel am Computer. */
export function haptikArt(): HaptikArt | null {
  if (/iPhone/.test(navigator.userAgent)) return 'switch' in HTMLInputElement.prototype ? 'schalter' : null
  return 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches ? 'vibration' : null
}

/** Wie haptikArt, aber null, wenn die Vibration in den Einstellungen aus ist. */
export function useHaptik(): HaptikArt | null {
  return useEinstellung('haptik').an ? haptikArt() : null
}

/** Dauer in Millisekunden, abwechselnd Vibration und Pause. Unter 10 spürt man auf vielen Geräten nichts. */
const MUSTER: Record<Klang, number | number[]> = {
  zug: 12,
  schlagen: 22,
  rochade: [12, 50, 12],
  schach: [14, 55, 26],
  umwandlung: [12, 45, 22],
  unerlaubt: [18, 45, 18],
  start: 14,
  sieg: [18, 60, 18, 60, 50],
  niederlage: 70,
  remis: [20, 80, 20],
  richtig: [12, 55, 18],
  falsch: [30, 55, 30],
  geschafft: [14, 50, 14, 50, 34],
  bonus: [12, 35, 12],
  tick: 10,
}

/** Vibration passend zu einem Klang. Sie kommt auch, wenn der Ton aus ist. */
export function vibriere(klang: Klang, verzoegerungMs = 0): void {
  if (!einstellung('haptik').an || haptikArt() !== 'vibration') return
  // Vor der ersten Bedienung lehnt der Browser das Vibrieren ab.
  if (!navigator.userActivation?.hasBeenActive) return
  if (verzoegerungMs > 0) setTimeout(() => navigator.vibrate(MUSTER[klang]), verzoegerungMs)
  else navigator.vibrate(MUSTER[klang])
}

/** Lässt auf Android jeden Knopf, Link und Schalter beim Antippen kurz spüren. Klänge danach haben ihr eigenes Muster. */
export function tippenSpuerbarMachen(): void {
  document.addEventListener('click', (e) => {
    const ziel = (e.target as Element).closest?.('a, button, input')
    if (ziel && !ziel.matches(':disabled')) vibriere('tick')
  }, { capture: true })
}

// ---------- iPhone ----------

export interface Tastbrett {
  /** Der Finger liegt auf dem Brett und soll jetzt etwas spüren. */
  klopfe: () => void
  /** Das Antippen hat etwas bewirkt und soll beim Loslassen zu spüren sein. */
  bestaetige: () => void
  entferne: () => void
}

/** Früher nach dem Aufsetzen des Fingers nimmt Safari das Umlegen nicht an. */
const ANLAUF_MS = 225

/**
 * Legt einen durchsichtigen Schalter über das Brett, viermal so breit wie das Brett selbst. Beim
 * Antippen legt der Finger ihn um. Beim Ziehen rutscht der Schalter unter dem Finger auf die
 * andere Seite, und Safari klopft. Verfahren und Maße stammen aus ios-haptics, siehe NOTICE.md.
 */
export function legeTastbrett(brett: HTMLElement): Tastbrett {
  const flaeche = document.createElement('div')
  flaeche.className = 'tastbrett'
  flaeche.setAttribute('aria-hidden', 'true')
  const schalter = document.createElement('input')
  schalter.type = 'checkbox'
  schalter.tabIndex = -1
  schalter.setAttribute('switch', '')
  flaeche.append(schalter)
  brett.append(flaeche)

  let beginn = 0
  let aktiv = false
  let zuSpueren = false
  let seite = false
  let warten: ReturnType<typeof setTimeout> | undefined
  const schiebe = (an: boolean) => {
    seite = an
    schalter.style.left = an ? '-286%' : '-14%'
  }
  const beende = () => {
    aktiv = false
    clearTimeout(warten)
    warten = undefined
  }
  const legeUm = () => {
    warten = undefined
    if (!aktiv) return
    schiebe(!seite)
    // Der neue Ort muss vor der nächsten Fingerbewegung feststehen.
    schalter.getBoundingClientRect()
    zuSpueren = true
  }
  const aufgesetzt = (e: TouchEvent) => {
    beende()
    if (e.touches.length !== 1) return
    schalter.removeAttribute('switch')
    schalter.setAttribute('switch', '')
    schiebe(schalter.checked)
    beginn = performance.now()
    zuSpueren = false
    aktiv = true
  }
  const losgelassen = (e: TouchEvent) => {
    if (!aktiv || !zuSpueren || e.type === 'touchcancel' || e.touches.length > 0) {
      if (e.cancelable) e.preventDefault()
      schalter.removeAttribute('switch')
    }
    beende()
    requestAnimationFrame(() => {
      schalter.setAttribute('switch', '')
      schiebe(schalter.checked)
    })
  }
  schiebe(false)
  schalter.addEventListener('touchstart', aufgesetzt, { passive: true })
  schalter.addEventListener('touchend', losgelassen, { passive: false })
  schalter.addEventListener('touchcancel', losgelassen, { passive: false })
  return {
    klopfe: () => {
      if (!aktiv || warten !== undefined) return
      const rest = ANLAUF_MS - (performance.now() - beginn)
      if (rest > 0) warten = setTimeout(legeUm, rest)
      else legeUm()
    },
    bestaetige: () => {
      if (aktiv) zuSpueren = true
    },
    entferne: () => {
      beende()
      flaeche.remove()
    },
  }
}
