import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { useHaptik, vibriere } from '../haptik/haptik'
import { Tipphaptik } from '../haptik/Tipphaptik'

export function Knopf({ children, onClick, art = 'normal', disabled, className, type = 'button', ...rest }: {
  children: ReactNode
  onClick?: () => void
  art?: 'haupt' | 'normal' | 'leise' | 'gefahr'
  disabled?: boolean
  className?: string
  type?: 'button' | 'submit'
  'aria-label'?: string
  'aria-expanded'?: boolean
}) {
  const farbe = {
    haupt: 'bg-orange text-auf-orange font-semibold hover:brightness-108 active:brightness-90',
    normal: 'bg-karte text-text hover:bg-karte-hoch active:bg-[#464646]',
    leise: 'text-orange hover:bg-karte active:bg-karte-hoch',
    gefahr: 'bg-karte text-schlecht hover:bg-karte-hoch active:bg-[#464646]',
  }[art]
  return (
    <button
      {...rest}
      type={type}
      onClick={() => {
        if (art === 'haupt') vibriere('tick')
        onClick?.()
      }}
      disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[11px] px-4 text-[16px] transition disabled:opacity-40 ${farbe} ${className ?? ''}`}
    >
      {children}
      {art === 'haupt' && !disabled && <Tipphaptik />}
    </button>
  )
}

export function Schalter({ an, onChange, titel, text }: { an: boolean; onChange: (an: boolean) => void; titel: string; text?: string }) {
  const id = useId()
  const haptik = useHaptik()
  return (
    <label htmlFor={id} className="group flex cursor-pointer items-center">
      <span className="ml-4 flex flex-1 items-center gap-4 border-linie py-2.5 pr-4 group-not-first:border-t-[0.5px]">
        <span className="flex-1">
          <span className="block text-[16.5px] leading-[21px]">{titel}</span>
          {text && <span className="mt-px block text-[13.5px] leading-[18px] text-leise">{text}</span>}
        </span>
        <input id={id} type="checkbox" role="switch" switch={haptik === 'schalter' ? '' : undefined} checked={an} onChange={(e) => { vibriere('tick'); onChange(e.target.checked) }} className="peer sr-only" />
        <span aria-hidden="true" className="relative h-[31px] w-[51px] shrink-0 rounded-full bg-[#4a4a4c] transition-colors peer-checked:bg-orange peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-orange after:absolute after:top-0.5 after:left-0.5 after:size-[27px] after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
      </span>
    </label>
  )
}

/** Auswahl aus wenigen Möglichkeiten nebeneinander. */
export function Segmente<T extends string>({ wert, onChange, wahl, name, klein }: {
  wert: T
  onChange: (w: T) => void
  wahl: { wert: T; text: ReactNode; label?: string }[]
  name: string
  klein?: boolean
}) {
  return (
    <div role="radiogroup" aria-label={name} className="flex rounded-[10px] bg-[#232323] p-[3px]">
      {wahl.map((w) => (
        <button
          key={w.wert}
          type="button"
          role="radio"
          aria-checked={wert === w.wert}
          aria-label={w.label}
          onClick={() => { vibriere('tick'); onChange(w.wert) }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-[8px] px-2 transition-colors ${klein ? 'min-h-9 text-[14px] knapp:min-h-[30px]' : 'min-h-11 text-[15.5px]'} ${wert === w.wert ? 'bg-[#4b4b4d] font-medium text-white' : 'text-leise hover:text-text'}`}
        >
          {w.text}
          <Tipphaptik />
        </button>
      ))}
    </div>
  )
}

/** Blatt, das von unten hereinfährt. Schließt mit Escape, Tippen daneben oder dem Kreuz. */
export function Blatt({ titel, offen, onZu, children }: { titel: string; offen: boolean; onZu: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (offen && !d.open) d.showModal()
    if (!offen && d.open) d.close()
  }, [offen])
  if (!offen) return null
  return (
    <dialog
      ref={ref}
      aria-label={titel}
      onClose={onZu}
      onClick={(e) => { if (e.target === ref.current) onZu() }}
      className="blatt fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[86dvh] w-full max-w-[560px] overflow-y-auto overscroll-contain rounded-t-[20px] bg-[#1f1f1f] px-4 pt-3 pb-[calc(var(--unten)+18px)] text-text backdrop:bg-black/60 breit:bottom-auto breit:top-1/2 breit:-translate-y-1/2 breit:rounded-[20px]"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[18px] font-semibold">{titel}</h2>
        <button type="button" onClick={onZu} aria-label="Schließen" className="-mr-2 flex size-11 items-center justify-center rounded-full text-leise hover:bg-karte">
          <X className="size-6" aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  )
}

/** Auswahl aus mehreren Zeilen, die gewählte trägt einen Haken. */
export function Auswahl<T extends string>({ name, wert, onChange, wahl }: {
  name: string
  wert: T
  onChange: (w: T) => void
  wahl: { wert: T; titel: string; text?: string; rechts?: ReactNode }[]
}) {
  const gruppe = useId()
  return (
    <div role="radiogroup" aria-label={name}>
      {wahl.map((w) => (
        <label key={w.wert} className="group flex cursor-pointer items-stretch transition-colors hover:bg-karte-hoch/60 active:bg-karte-hoch">
          <input type="radio" name={gruppe} checked={wert === w.wert} onChange={() => onChange(w.wert)} className="peer sr-only" />
          <span className="flex min-h-[50px] w-full items-center rounded-[13px] outline-offset-[-3px] peer-focus-visible:outline-3 peer-focus-visible:outline-orange">
            <span className="flex w-[46px] shrink-0 items-center justify-center self-stretch">{wert === w.wert && <Check aria-hidden="true" className="size-[21px] text-orange" strokeWidth={2.6} />}</span>
            <span className="flex flex-1 items-center gap-3 self-stretch border-linie py-2.5 pr-4 group-not-first:border-t-[0.5px]">
              <span className="flex-1">
                <span className="block text-[16.5px] leading-[21px]">{w.titel}</span>
                {w.text && <span className="mt-px block text-[13.5px] leading-[18px] text-leise">{w.text}</span>}
              </span>
              {w.rechts && <span className="shrink-0 text-right text-[14px] leading-[18px] text-leise tabular-nums">{w.rechts}</span>}
            </span>
          </span>
        </label>
      ))}
    </div>
  )
}
