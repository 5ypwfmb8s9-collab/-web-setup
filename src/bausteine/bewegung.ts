// Kleine Bewegungen, die auf eine Handlung antworten. Keine davon läuft von selbst weiter.
import type { PointerEvent } from 'react'

/** Auf dem Gerät ist „Bewegung reduzieren“ eingestellt. */
export const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------- Magnet ----------

/** So weit folgt ein großer Knopf dem Zeiger höchstens, in Pixeln. */
const MAGNET_X = 5
const MAGNET_Y = 3

/** Wo zwischen Anfang und Ende etwas liegt: −1 am Anfang, 0 in der Mitte, 1 am Ende. */
const lage = (ort: number, anfang: number, laenge: number) => Math.max(-1, Math.min(1, ((ort - anfang) / laenge) * 2 - 1))

function folge(e: PointerEvent<HTMLElement>): void {
  // Ein Finger zieht nur, solange er drückt.
  if ((e.pointerType !== 'mouse' && e.buttons === 0) || ruhig()) return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  el.dataset.gezogen = ''
  el.style.translate = `${(lage(e.clientX, r.left, r.width) * MAGNET_X).toFixed(1)}px ${(lage(e.clientY, r.top, r.height) * MAGNET_Y).toFixed(1)}px`
}

function lasse(e: PointerEvent<HTMLElement>): void {
  delete e.currentTarget.dataset.gezogen
  e.currentTarget.style.translate = ''
}

/** Große Knöpfe folgen der Maus oder dem drückenden Finger ein kleines Stück und federn dann zurück, siehe `.taste`. */
export const MAGNET = { onPointerDown: folge, onPointerMove: folge, onPointerLeave: lasse, onPointerCancel: lasse }

// ---------- Ursprung ----------

/** Älter darf ein Tippen nicht sein, damit es ein Blatt geöffnet haben kann. */
const FRISCH_MS = 600
let tipp: { x: number; y: number; zeit: number } | null = null

/** Merkt sich bei jedem Klick die Mitte des Knopfs. Daraus wächst dann das Blatt, das er öffnet. */
export function ursprungMerken(): void {
  document.addEventListener('click', (e) => {
    const ziel = e.target as Element
    const r = (ziel.closest('a, button, label') ?? ziel).getBoundingClientRect()
    tipp = { x: r.left + r.width / 2, y: r.top + r.height / 2, zeit: performance.now() }
  }, { capture: true })
}

/** Der Knopf, der ein Blatt gerade geöffnet hat, gemessen von der linken oberen Ecke des Blatts. */
export function ursprungIn(blatt: DOMRect): string | null {
  if (!tipp || performance.now() - tipp.zeit > FRISCH_MS) return null
  return `${Math.round(tipp.x - blatt.left)}px ${Math.round(tipp.y - blatt.top)}px`
}

// ---------- Strich ----------

/**
 * Der Strich unter dem gewählten Reiter gleitet vom alten zum neuen und wird unterwegs so lang, dass er beide
 * berührt. Er gehört zum neuen Reiter, deshalb stimmt seine Lage auch, wenn sich danach die Breite ändert.
 */
export function gleiteStrich(strich: HTMLElement, alt: HTMLElement, neu: HTMLElement): void {
  if (ruhig()) return
  const breite = neu.offsetWidth
  const von = (links: number, rechts: number) => `translateX(${links - neu.offsetLeft}px) scaleX(${(rechts - links) / breite})`
  const altRechts = alt.offsetLeft + alt.offsetWidth
  strich.animate([
    { transform: von(alt.offsetLeft, altRechts), easing: 'cubic-bezier(0.4, 0, 0.7, 1)' },
    { transform: von(Math.min(alt.offsetLeft, neu.offsetLeft), Math.max(altRechts, neu.offsetLeft + breite)), easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
    { transform: 'none' },
  ], { duration: 300 })
}
