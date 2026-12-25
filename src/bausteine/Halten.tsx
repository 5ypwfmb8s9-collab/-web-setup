import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { vibriere } from '../haptik/haptik'
import { Zeileninhalt } from './Liste'

/** So lange hält man zum Bestätigen. */
export const HALTE_MS = 800
/** Kürzer ist es ein Tippen. Wer länger drückt und vor dem Ende loslässt, hat es sich anders überlegt. */
const TIPP_MS = 400
/** So lange genügt nach einem kurzen Tippen ein zweites. */
const FRAGE_MS = 5000
/** So weit darf der Finger beim Halten über den Rand rutschen, in Pixeln. */
const RAND = 14

const KURZ_GETIPPT = 'Halten oder erneut tippen'

/**
 * Was sich nicht zurückholen lässt, bestätigt man durch Halten. Ein kurzes Tippen fragt nur nach, danach genügt auch
 * ein zweites. So geht es ebenso mit Bildschirmleser und ohne ruhige Hand.
 */
function useHalten(onFertig: () => void) {
  const [haelt, setHaelt] = useState(false)
  const [gefragt, setGefragt] = useState(false)
  const uhr = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** Wann der laufende Druck begann. null: Gerade drückt niemand. */
  const seit = useRef<number | null>(null)
  /** Was der letzte Druck war. Danach richtet sich, was der Klick bedeutet, der auf ihn folgt. */
  const druck = useRef<'getippt' | 'abgebrochen' | 'bestaetigt'>('getippt')
  const fertig = useRef(onFertig)
  useEffect(() => { fertig.current = onFertig })
  useEffect(() => () => clearTimeout(uhr.current), [])
  useEffect(() => {
    if (!gefragt) return
    const t = setTimeout(() => setGefragt(false), FRAGE_MS)
    return () => clearTimeout(t)
  }, [gefragt])

  function beginne() {
    druck.current = 'getippt'
    seit.current = performance.now()
    setHaelt(true)
    clearTimeout(uhr.current)
    uhr.current = setTimeout(() => {
      druck.current = 'bestaetigt'
      seit.current = null
      setGefragt(false)
      vibriere('schlagen')
      fertig.current()
    }, HALTE_MS)
  }
  function lasse(gestoert: boolean) {
    if (seit.current !== null && (gestoert || performance.now() - seit.current > TIPP_MS)) druck.current = 'abgebrochen'
    seit.current = null
    clearTimeout(uhr.current)
    setHaelt(false)
  }
  const brichAb = () => lasse(true)
  function tippe() {
    const war = druck.current
    // Bildschirmleser klicken, ohne vorher zu drücken. Das ist immer ein Tippen.
    druck.current = 'getippt'
    if (war === 'bestaetigt') return
    if (!gefragt || war === 'abgebrochen') return setGefragt(true)
    setGefragt(false)
    fertig.current()
  }
  const istTaste = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' '

  return {
    gefragt,
    griffe: {
      'data-haelt': haelt ? '' : undefined,
      style: { '--halten': `${HALTE_MS}ms` } as CSSProperties,
      onPointerDown: (e: PointerEvent) => { if (e.button === 0) beginne() },
      onPointerMove: (e: PointerEvent) => {
        if (!haelt) return
        const r = e.currentTarget.getBoundingClientRect()
        if (e.clientX < r.left - RAND || e.clientX > r.right + RAND || e.clientY < r.top - RAND || e.clientY > r.bottom + RAND) brichAb()
      },
      onPointerUp: () => lasse(false),
      onPointerLeave: brichAb,
      onPointerCancel: brichAb,
      onBlur: brichAb,
      // Langes Drücken öffnet sonst auf manchen Geräten ein Menü.
      onContextMenu: (e: MouseEvent) => e.preventDefault(),
      // Ein schneller Doppelklick ist ein Versehen und bestätigt nichts.
      onClick: (e: MouseEvent) => { if (!gefragt || e.detail < 2) tippe() },
      // Eine gehaltene Eingabetaste löst sonst lauter Klicks aus.
      onKeyDown: (e: KeyboardEvent) => {
        // Escape schließt das Blatt darum. Bis es draußen ist, darf nichts mehr auslösen.
        if (e.key === 'Escape') brichAb()
        if (!istTaste(e)) return
        e.preventDefault()
        if (!e.repeat) beginne()
      },
      onKeyUp: (e: KeyboardEvent) => {
        if (!istTaste(e)) return
        e.preventDefault()
        const drueckte = seit.current !== null
        lasse(false)
        if (drueckte) tippe()
      },
    },
  }
}

/** Zeile einer Liste, die man zum Bestätigen hält. Dabei läuft sie von links voll. */
export function Haltezeile({ icon, titel, text = 'Gedrückt halten', onFertig }: { icon: LucideIcon; titel: string; text?: string; onFertig: () => void }) {
  const { gefragt, griffe } = useHalten(onFertig)
  const inhalt = <Zeileninhalt icon={icon} titel={titel} text={gefragt ? KURZ_GETIPPT : text} pfeil={false} />
  return (
    <button type="button" {...griffe} className="group relative flex min-h-[58px] w-full items-stretch overflow-hidden text-left transition-colors hover:bg-karte/60">
      {inhalt}
      <span aria-hidden="true" className="haltefuellung items-stretch">{inhalt}</span>
      <Tipphaptik />
    </button>
  )
}

/** Knopf, den man zum Bestätigen hält. Mit `onFrage` steht der Hinweis nach einem kurzen Tippen anderswo, sonst im Knopf. */
export function Halteknopf({ children, onFertig, onFrage, className }: { children: ReactNode; onFertig: () => void; onFrage?: (an: boolean) => void; className?: string }) {
  const { gefragt, griffe } = useHalten(onFertig)
  useEffect(() => { onFrage?.(gefragt) }, [gefragt, onFrage])
  const inhalt = gefragt && !onFrage ? KURZ_GETIPPT : children
  return (
    <button type="button" {...griffe} className={`taste relative inline-flex min-h-11 items-center justify-center gap-2 overflow-hidden rounded-[10px] bg-karte-hoch px-4 text-[16.5px] leading-5 font-medium text-schlecht [--kante:#222b50] hover:brightness-112 ${className ?? ''}`}>
      {inhalt}
      <span aria-hidden="true" className="haltefuellung items-center justify-center gap-2 px-4">{inhalt}</span>
      <Tipphaptik />
    </button>
  )
}
