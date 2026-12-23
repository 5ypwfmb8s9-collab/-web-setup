import type { ReactNode } from 'react'
import { ChevronLeft, GraduationCap, House, Menu, Puzzle, TrendingUp, type LucideIcon } from 'lucide-react'
import { vibriere } from '../haptik/haptik'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { gehe, tabVon, useOrt, zurueck, type Tab } from '../navigation'

const TABS: { tab: Tab; pfad: string; text: string; icon: LucideIcon }[] = [
  { tab: 'start', pfad: '/', text: 'Start', icon: House },
  { tab: 'aufgaben', pfad: '/aufgaben', text: 'Aufgaben', icon: Puzzle },
  { tab: 'lernen', pfad: '/lernen', text: 'Lernen', icon: GraduationCap },
  { tab: 'fortschritt', pfad: '/fortschritt', text: 'Fortschritt', icon: TrendingUp },
  { tab: 'mehr', pfad: '/mehr', text: 'Mehr', icon: Menu },
]

/** Schwebende Leiste unten auf dem Handy, Spalte links auf breiten Bildschirmen. */
export function TabLeiste() {
  const ort = useOrt()
  const aktiv = tabVon(ort)
  return (
    <nav
      aria-label="Hauptmenü"
      className="glas fixed inset-x-[21px] bottom-[max(14px,calc(var(--unten)-6px))] z-30 mx-auto flex h-[61px] max-w-[460px] rounded-full p-[4px] breit:inset-y-0 breit:right-auto breit:left-0 breit:mx-0 breit:h-dvh breit:w-[212px] breit:flex-col breit:gap-1 breit:rounded-none breit:border-r breit:border-linie breit:bg-[#1b1b1b] breit:p-3 breit:pt-6 breit:shadow-none"
    >
      <span className="hidden items-center gap-3 px-3 pb-5 text-[19px] font-semibold breit:flex">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-8 rounded-[7px]" />
        Zentrum
      </span>
      {TABS.map(({ tab, pfad, text, icon: Icon }) => (
        <a
          key={tab}
          href={`#${pfad}`}
          aria-current={aktiv === tab ? 'page' : undefined}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey) return
            e.preventDefault()
            if (ort.pfad === pfad) window.scrollTo({ top: 0, behavior: 'smooth' })
            else gehe(pfad)
          }}
          className={`flex flex-1 flex-col items-center justify-center gap-[3px] rounded-full text-[10.5px] transition-colors breit:min-h-12 breit:flex-none breit:flex-row breit:justify-start breit:gap-3.5 breit:rounded-[11px] breit:px-3 breit:text-[16px] ${aktiv === tab ? 'bg-black/45 font-medium text-white breit:bg-karte' : 'text-[#e8e8e8] breit:text-leise breit:hover:bg-karte/60 breit:hover:text-text'}`}
        >
          <Icon aria-hidden="true" strokeWidth={1.8} className="size-[23px]" fill={aktiv === tab && tab !== 'mehr' && tab !== 'fortschritt' && tab !== 'lernen' ? 'currentColor' : 'none'} />
          {text}
        </a>
      ))}
    </nav>
  )
}

/** Seite mit Tab-Leiste: große Überschrift, Inhalt rollt mit der Seite. */
export function TabSeite({ titel, children, neben }: { titel: string; children: ReactNode; neben?: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-[660px] px-4 pt-[calc(var(--oben)+14px)] pb-[calc(var(--unten)+104px)] breit:pt-9 breit:pb-14">
      <div className="mb-4 flex min-h-9 items-center justify-between gap-3">
        <h1 className="text-[29px] leading-9 font-bold tracking-[-0.01em]">{titel}</h1>
        {neben}
      </div>
      {children}
    </main>
  )
}

/** Kopfzeile von Unterseiten mit Zurück-Knopf. */
export function Kopf({ titel, unter, ziel, neben, onZurueck }: { titel: ReactNode; unter?: ReactNode; ziel: string; neben?: ReactNode; onZurueck?: () => void }) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-1 px-1.5 knapp:h-[42px]">
      <button type="button" aria-label="Zurück" onClick={() => (onZurueck ? onZurueck() : zurueck(ziel))} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-karte active:bg-karte-hoch">
        <ChevronLeft aria-hidden="true" className="size-7" strokeWidth={2.1} />
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[17px] leading-[21px] font-semibold">{titel}</h1>
        {unter && <div className="truncate text-[13px] leading-[17px] text-leise">{unter}</div>}
      </div>
      {neben}
    </header>
  )
}

/** Unterseite, die normal rollt (Einstellungen, Verlauf). */
export function Unterseite({ titel, ziel, children, neben }: { titel: string; ziel: string; children: ReactNode; neben?: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <div className="sticky top-0 z-20 bg-grund/90 pt-[var(--oben)] backdrop-blur-lg">
        <div className="mx-auto max-w-[672px]">
          <Kopf titel={titel} ziel={ziel} neben={neben} />
        </div>
      </div>
      <main className="mx-auto w-full max-w-[660px] px-4 pt-2 pb-[calc(var(--unten)+104px)] breit:pb-14">{children}</main>
    </div>
  )
}

/**
 * Vollbild mit Brett: Auf dem Handy liegt das Brett randlos über die ganze Breite, darunter
 * rollt nur der Text. Auf breiten Bildschirmen steht der Text neben dem Brett.
 */
export function BrettSeite({ kopf, brett, unter, seite, leiste }: {
  kopf: ReactNode
  brett: ReactNode
  /** Schmale Zeilen direkt unter dem Brett. */
  unter?: ReactNode
  seite: ReactNode
  leiste?: ReactNode
}) {
  return (
    <main className="fixed inset-0 flex flex-col bg-grund pt-[var(--oben)] pr-[var(--rechts)] pl-[var(--links)] [--brett:min(calc(100dvh-var(--oben)-122px),calc(100vw-500px))]">
      <div className="breit:mx-auto breit:w-[calc(var(--brett)+468px)] breit:max-w-full">{kopf}</div>
      <div className="flex min-h-0 flex-1 flex-col breit:grid breit:grid-cols-[auto_minmax(340px,440px)] breit:justify-center breit:gap-7 breit:px-7 breit:pb-6">
        <div className="mx-auto w-full max-w-[min(100%,calc((100dvh-var(--oben)-var(--unten)-48px)*0.62))] shrink-0 breit:mx-0 breit:w-[var(--brett)] breit:max-w-none">
          {brett}
          {unter}
        </div>
        <div className="flex min-h-0 flex-1 flex-col breit:overflow-hidden breit:rounded-[16px] breit:bg-[#1c1c1c]">
          {seite}
          {leiste}
        </div>
      </div>
    </main>
  )
}

/** Knopf der Werkzeugleiste unter dem Brett. */
export function Werkzeug({ icon: Icon, text, onClick, disabled, aktiv }: { icon: LucideIcon; text: string; onClick: () => void; disabled?: boolean; aktiv?: boolean }) {
  return (
    <button type="button" onClick={() => { vibriere('tick'); onClick() }} disabled={disabled} aria-pressed={aktiv} className={`flex h-[52px] flex-col items-center justify-center gap-[3px] text-[11.5px] transition-colors hover:bg-karte active:bg-karte-hoch disabled:opacity-35 knapp:h-[42px] knapp:flex-row knapp:gap-1.5 ${aktiv ? 'text-orange' : 'text-[#d8d8d8]'}`}>
      <Icon aria-hidden="true" className="size-[22px] knapp:size-[18px]" strokeWidth={1.9} />
      {text}
      {!disabled && <Tipphaptik />}
    </button>
  )
}

export function Werkzeugleiste({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div role="toolbar" aria-label={name} className="grid shrink-0 auto-cols-fr grid-flow-col border-t-[0.5px] border-linie bg-[#1c1c1c] pb-[calc(var(--unten)*0.75)]">
      {children}
    </div>
  )
}
