import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { useHaptik } from '../haptik/haptik'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { gleiteStrich, MAGNET, ruhig, ursprungIn } from './bewegung'

export function Knopf({ children, onClick, art = 'normal', disabled, className, type = 'button', ...rest }: {
  children: ReactNode
  onClick?: () => void
  art?: 'haupt' | 'normal' | 'leise'
  disabled?: boolean
  className?: string
  type?: 'button' | 'submit'
  'aria-label'?: string
  'aria-expanded'?: boolean
}) {
  const farbe = {
    // Die Kante unten lässt sich wie eine Taste eindrücken.
    haupt: 'taste bg-text text-tinte font-semibold [--kante:#b5ae9d] hover:bg-white',
    normal: 'taste bg-karte-hoch text-text font-medium [--kante:#222b50] hover:brightness-112',
    leise: 'text-weg font-medium hover:bg-karte active:bg-karte-hoch',
  }[art]
  return (
    <button
      {...rest}
      {...(art === 'haupt' && MAGNET)}
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 text-[16.5px] leading-5 transition disabled:opacity-40 ${farbe} ${className ?? ''}`}
    >
      {children}
      {/* Ein Knopf, der ein Formular absendet, bleibt frei: Der Schalter darüber könnte das Absenden verhindern. */}
      {type === 'button' && !disabled && <Tipphaptik />}
    </button>
  )
}

export function Schalter({ an, onChange, titel, text }: { an: boolean; onChange: (an: boolean) => void; titel: string; text?: string }) {
  const id = useId()
  const haptik = useHaptik()
  /** Gerade umgelegt. Nur dann bewegt sich der Knopf, nicht schon beim Öffnen der Seite. */
  const [bewegt, setBewegt] = useState(false)
  return (
    <label htmlFor={id} className="group flex cursor-pointer items-center">
      <span className="ml-4 flex min-h-[58px] flex-1 items-center gap-4 border-linie py-2.5 pr-4 group-not-first:border-t breit:ml-0">
        <span className="flex-1">
          <span className="block text-[17px] leading-[22px] font-medium">{titel}</span>
          {text && <span className="block text-[14.5px] leading-[19px] text-leise">{text}</span>}
        </span>
        <input id={id} type="checkbox" role="switch" switch={haptik === 'schalter' ? '' : undefined} checked={an} onChange={(e) => { setBewegt(true); onChange(e.target.checked) }} className="peer sr-only" />
        <span aria-hidden="true" data-bewegt={bewegt ? '' : undefined} onAnimationEnd={() => setBewegt(false)} className="schaltfeld peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-weg" />
      </span>
    </label>
  )
}

/** Auswahl aus wenigen Möglichkeiten nebeneinander. */
export function Segmente<T extends string>({ wert, onChange, wahl, name }: {
  wert: T
  onChange: (w: T) => void
  wahl: { wert: T; text: ReactNode; label?: string }[]
  name: string
}) {
  return (
    <div role="radiogroup" aria-label={name} className="relative flex rounded-[10px] bg-karte p-1" style={{ '--n': wahl.findIndex((w) => w.wert === wert), '--zahl': wahl.length } as CSSProperties}>
      {wahl.some((w) => w.wert === wert) && <span aria-hidden="true" className="wahlfeld" />}
      {wahl.map((w) => (
        <button
          key={w.wert}
          type="button"
          role="radio"
          aria-checked={wert === w.wert}
          aria-label={w.label}
          onClick={() => onChange(w.wert)}
          className={`relative flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[7px] px-2 text-[16px] transition-colors ${wert === w.wert ? 'font-semibold text-tinte' : 'text-leise hover:text-text'}`}
        >
          {w.text}
          <Tipphaptik />
        </button>
      ))}
    </div>
  )
}

/** Reiter über wechselndem Inhalt. Der violette Strich zeigt, wo du bist, und gleitet zum nächsten. */
export function Reiter<T extends string>({ wert, onChange, wahl, name }: {
  wert: T
  onChange: (w: T) => void
  wahl: { wert: T; text: string }[]
  name: string
}) {
  const leiste = useRef<HTMLDivElement>(null)
  const zuvor = useRef(wert)
  useLayoutEffect(() => {
    const knopf = (w: T) => leiste.current?.querySelector<HTMLElement>(`[data-reiter="${w}"]`)
    const alt = knopf(zuvor.current)
    const neu = knopf(wert)
    const strich = neu?.querySelector<HTMLElement>('.reiterstrich')
    if (zuvor.current !== wert && alt && neu && strich) gleiteStrich(strich, alt, neu)
    zuvor.current = wert
  }, [wert])
  return (
    <div ref={leiste} role="radiogroup" aria-label={name} className="flex gap-6 border-b border-linie">
      {wahl.map((w) => (
        <button
          key={w.wert}
          type="button"
          role="radio"
          aria-checked={wert === w.wert}
          data-reiter={w.wert}
          onClick={() => onChange(w.wert)}
          className={`relative -mb-px min-h-11 font-titel text-[18px] font-medium transition-colors knapp:min-h-[38px] ${wert === w.wert ? 'text-text' : 'text-leise hover:text-text'}`}
        >
          {w.text}
          {wert === w.wert && <span aria-hidden="true" className="reiterstrich absolute inset-x-0 bottom-0 h-[3px] origin-left bg-weg" />}
          <Tipphaptik />
        </button>
      ))}
    </div>
  )
}

/** Ab dieser Strecke in Pixeln oder diesem Tempo in Pixeln je Millisekunde schließt das Wischen nach unten ein Blatt. */
const WISCH_WEG = 90
const WISCH_TEMPO = 0.5

/**
 * Blatt am unteren Rand. Es wächst aus dem Knopf, der es geöffnet hat, und geht dorthin zurück. Schließt mit Escape,
 * Tippen daneben, dem Kreuz oder, auf dem Handy, durch Wischen nach unten.
 */
export function Blatt({ titel, offen, onZu, children }: { titel: string; offen: boolean; onZu: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current
    if (!d || !offen || d.open) return
    d.showModal()
    // Gemessen wird das ruhende Blatt, ohne die Bewegung, mit der es gleich hereinkommt.
    d.style.animation = 'none'
    const ursprung = ursprungIn(d.getBoundingClientRect())
    d.style.animation = ''
    if (!ursprung) return
    d.style.transformOrigin = ursprung
    d.dataset.ausKnopf = ''
  }, [offen])
  const wisch = useRef<{ y: number; zeit: number } | null>(null)
  /** Der Druck begann neben dem Blatt. Wer im Blatt drückt und erst daneben loslässt, will es nicht schließen. */
  const daneben = useRef(false)
  if (!offen) return null

  /** Geht hinaus und schließt dann: zurück in seinen Knopf, nach dem Wischen und ohne Knopf nach unten. */
  function raus(gewischt = false) {
    const d = ref.current
    if (!d) return onZu()
    // close() gibt den Fokus an den Knopf zurück und löst onZu aus.
    const zu = () => d.close()
    if (ruhig()) return zu()
    try {
      d.animate([{ opacity: 0 }], { duration: 170, fill: 'forwards', pseudoElement: '::backdrop' })
    } catch {
      // Ältere Browser blenden den Hintergrund nicht aus. Das Blatt schließt trotzdem.
    }
    const ende = !gewischt && 'ausKnopf' in d.dataset ? { opacity: 0, transform: 'scale(0.4)' } : { transform: 'translateY(100%)' }
    d.animate([ende], { duration: 170, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).finished.then(zu, zu)
  }
  function wische(e: PointerEvent) {
    const d = ref.current
    if (!d || !wisch.current) return
    const strecke = Math.max(0, e.clientY - wisch.current.y)
    if (e.type === 'pointermove') {
      d.style.transform = `translateY(${strecke}px)`
      return
    }
    const tempo = strecke / Math.max(1, e.timeStamp - wisch.current.zeit)
    wisch.current = null
    if (e.type === 'pointerup' && (strecke > WISCH_WEG || (strecke > 24 && tempo > WISCH_TEMPO))) return raus(true)
    d.style.transform = ''
    if (strecke > 0) d.animate([{ transform: `translateY(${strecke}px)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' })
  }

  return (
    <dialog
      ref={ref}
      aria-label={titel}
      onCancel={(e) => { e.preventDefault(); raus() }}
      onClose={onZu}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        daneben.current = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
      }}
      onClick={(e) => { if (e.target === e.currentTarget && daneben.current) raus() }}
      className="blatt fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[86dvh] w-full max-w-[560px] overflow-y-auto overscroll-contain rounded-t-[14px] bg-grund px-4 pt-3 pb-[calc(var(--unten)+18px)] text-text shadow-[0_-1px_0_var(--color-linie)] backdrop:bg-tief/75 breit:top-1/2 breit:bottom-auto breit:-translate-y-1/2 breit:rounded-[14px] breit:shadow-[0_0_0_1px_var(--color-linie)]"
    >
      <div
        className="-mx-4 -mt-3 mb-3 flex touch-none items-center justify-between px-4 pt-5 breit:touch-auto breit:pt-3"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' || (e.target as Element).closest('button')) return
          e.currentTarget.setPointerCapture(e.pointerId)
          wisch.current = { y: e.clientY, zeit: e.timeStamp }
        }}
        onPointerMove={wische}
        onPointerUp={wische}
        onPointerCancel={wische}
      >
        <span aria-hidden="true" className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-matt/60 breit:hidden" />
        <h2 className="text-[22px] leading-7 font-semibold">{titel}</h2>
        <button type="button" onClick={() => raus()} aria-label="Schließen" className="-mr-2 flex size-11 items-center justify-center rounded-full text-leise transition-colors hover:bg-karte active:bg-karte-hoch">
          <X className="size-6" aria-hidden="true" />
          <Tipphaptik />
        </button>
      </div>
      {children}
    </dialog>
  )
}

/** Auswahl aus mehreren Zeilen, die gewählte trägt einen Haken. Mit `immer` zählt auch ein Tippen auf die schon gewählte Zeile. */
export function Auswahl<T extends string>({ name, wert, onChange, wahl, immer = false }: {
  name: string
  wert: T
  onChange: (w: T) => void
  wahl: { wert: T; titel: string; text?: string; rechts?: ReactNode }[]
  immer?: boolean
}) {
  const gruppe = useId()
  return (
    <div role="radiogroup" aria-label={name}>
      {wahl.map((w) => (
        // Auf dem iPhone trifft der Finger den Schalter für die Vibration statt des Auswahlfelds. Dann wählt die Zeile selbst.
        <label key={w.wert} onClick={(e) => { if ((e.target as Element).closest('.tipphaptik')) onChange(w.wert) }} className="group flex cursor-pointer items-stretch transition-colors hover:bg-karte/60 active:bg-karte">
          <input type="radio" name={gruppe} checked={wert === w.wert} onChange={() => onChange(w.wert)} onClick={() => { if (immer && wert === w.wert) onChange(w.wert) }} className="peer sr-only" />
          <span className="flex min-h-[58px] w-full items-center outline-offset-[-3px] peer-focus-visible:outline-3 peer-focus-visible:outline-weg">
            <span className="flex w-[58px] shrink-0 items-center justify-center self-stretch">
              <span className={`flex size-6 items-center justify-center rounded-[6px] ${wert === w.wert ? 'bg-weg text-tinte' : 'shadow-[inset_0_0_0_1.5px_var(--color-matt)]'}`}>{wert === w.wert && <Check aria-hidden="true" className="size-[18px]" strokeWidth={3} />}</span>
            </span>
            <span className="flex flex-1 items-center gap-3 self-stretch border-linie py-2.5 pr-4 group-not-first:border-t">
              <span className="flex-1">
                <span className="block text-[17px] leading-[22px] font-medium">{w.titel}</span>
                {w.text && <span className="block text-[14.5px] leading-[19px] text-leise">{w.text}</span>}
              </span>
              {w.rechts && <span className="shrink-0 text-right text-[15px] leading-[19px] text-leise tabular-nums">{w.rechts}</span>}
            </span>
          </span>
          <Tipphaptik />
        </label>
      ))}
    </div>
  )
}
