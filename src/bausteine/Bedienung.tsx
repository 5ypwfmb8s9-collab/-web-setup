import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Check, Search, X } from 'lucide-react'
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
    haupt: 'bg-text text-tinte font-semibold hover:bg-white active:brightness-90',
    normal: 'bg-karte-hoch text-text font-medium hover:brightness-112 active:brightness-90',
    leise: 'text-weg font-medium hover:bg-karte active:bg-karte-hoch',
    gefahr: 'bg-karte-hoch text-schlecht font-medium hover:brightness-112 active:brightness-90',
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
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 text-[16.5px] leading-5 transition disabled:opacity-40 ${farbe} ${className ?? ''}`}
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
      <span className="ml-4 flex min-h-[58px] flex-1 items-center gap-4 border-linie py-2.5 pr-4 group-not-first:border-t">
        <span className="flex-1">
          <span className="block text-[17px] leading-[22px] font-medium">{titel}</span>
          {text && <span className="block text-[14.5px] leading-[19px] text-leise">{text}</span>}
        </span>
        <input id={id} type="checkbox" role="switch" switch={haptik === 'schalter' ? '' : undefined} checked={an} onChange={(e) => { vibriere('tick'); onChange(e.target.checked) }} className="peer sr-only" />
        <span aria-hidden="true" className="relative h-[30px] w-[54px] shrink-0 rounded-[8px] bg-karte-hoch transition-colors peer-checked:bg-weg peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-weg after:absolute after:top-[3px] after:left-[3px] after:size-6 after:rounded-[6px] after:bg-leise after:transition-[transform,background-color] peer-checked:after:translate-x-6 peer-checked:after:bg-tinte" />
      </span>
    </label>
  )
}

/** Suchfeld über einer Liste. */
export function Suchfeld({ wert, onChange, name, platzhalter }: { wert: string; onChange: (w: string) => void; name: string; platzhalter: string }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div role="search" className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-leise" strokeWidth={2.1} />
      <input
        ref={ref}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label={name}
        placeholder={platzhalter}
        value={wert}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') ref.current?.blur() }}
        className="h-12 w-full rounded-[10px] bg-karte pr-12 pl-11 text-[17px] placeholder:text-leise [&::-webkit-search-cancel-button]:hidden"
      />
      {wert && (
        <button type="button" aria-label="Suche leeren" onClick={() => { onChange(''); ref.current?.focus() }} className="absolute top-0.5 right-0.5 flex size-11 items-center justify-center rounded-full text-leise hover:text-text">
          <X aria-hidden="true" className="size-5" />
        </button>
      )}
    </div>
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
    <div role="radiogroup" aria-label={name} className="flex rounded-[10px] bg-karte p-1">
      {wahl.map((w) => (
        <button
          key={w.wert}
          type="button"
          role="radio"
          aria-checked={wert === w.wert}
          aria-label={w.label}
          onClick={() => { vibriere('tick'); onChange(w.wert) }}
          className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[7px] px-2 text-[16px] transition-colors ${wert === w.wert ? 'bg-text font-semibold text-tinte' : 'text-leise hover:text-text'}`}
        >
          {w.text}
          <Tipphaptik />
        </button>
      ))}
    </div>
  )
}

/** Reiter über wechselndem Inhalt. Der violette Strich zeigt, wo du bist. */
export function Reiter<T extends string>({ wert, onChange, wahl, name }: {
  wert: T
  onChange: (w: T) => void
  wahl: { wert: T; text: string }[]
  name: string
}) {
  return (
    <div role="radiogroup" aria-label={name} className="flex gap-6 border-b border-linie">
      {wahl.map((w) => (
        <button
          key={w.wert}
          type="button"
          role="radio"
          aria-checked={wert === w.wert}
          onClick={() => { vibriere('tick'); onChange(w.wert) }}
          className={`-mb-px min-h-11 border-b-[3px] pt-[3px] font-titel text-[18px] font-medium transition-colors knapp:min-h-[38px] ${wert === w.wert ? 'border-weg text-text' : 'border-transparent text-leise hover:text-text'}`}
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
      className="blatt fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[86dvh] w-full max-w-[560px] overflow-y-auto overscroll-contain rounded-t-[14px] bg-grund px-4 pt-3 pb-[calc(var(--unten)+18px)] text-text shadow-[0_-1px_0_var(--color-linie)] backdrop:bg-tief/75 breit:top-1/2 breit:bottom-auto breit:-translate-y-1/2 breit:rounded-[14px] breit:shadow-[0_0_0_1px_var(--color-linie)]"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[22px] leading-7 font-semibold">{titel}</h2>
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
        <label key={w.wert} className="group flex cursor-pointer items-stretch transition-colors hover:bg-karte/60 active:bg-karte">
          <input type="radio" name={gruppe} checked={wert === w.wert} onChange={() => onChange(w.wert)} className="peer sr-only" />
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
        </label>
      ))}
    </div>
  )
}
