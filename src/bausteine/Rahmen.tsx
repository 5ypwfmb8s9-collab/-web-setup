import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, GraduationCap, House, Puzzle, Route, Settings, UserRound, type LucideIcon } from 'lucide-react'
import { useHeute } from '../fortschritt/heute'
import { faellige } from '../fehler/gedaechtnis'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { gehe, rolleZumAnfang, tabVon, useOrt, zurueck, type Tab } from '../navigation'
import { useEinstellung } from '../speicher/einstellungen'
import { Suche, type Suchangaben } from './Suche'
import { Verweis } from './Verweis'

const TABS: { tab: Tab; pfad: string; text: string; icon: LucideIcon }[] = [
  { tab: 'start', pfad: '/', text: 'Start', icon: House },
  { tab: 'level', pfad: '/level', text: 'Level', icon: Route },
  { tab: 'aufgaben', pfad: '/aufgaben', text: 'Aufgaben', icon: Puzzle },
  { tab: 'lernen', pfad: '/lernen', text: 'Lernen', icon: GraduationCap },
  { tab: 'profil', pfad: '/fortschritt', text: 'Profil', icon: UserRound },
]

/** Bündige Leiste unten auf dem Handy, Spalte links auf breiten Bildschirmen. Ein helles Feld gleitet zum gewählten Bereich. */
export function TabLeiste() {
  const ort = useOrt()
  const aktiv = tabVon(ort)
  const einstellungen = ort.teile[0] === 'mehr'
  const heute = useHeute()
  /** Eigene Fehler, die heute zum Üben anstehen. */
  const offen = faellige(useEinstellung('eigeneFehler'), heute).length
  // Die Einstellungen gehören zum Profil. Am Computer haben sie eine eigene Zeile, dann ist nur die hervorgehoben.
  const nurHandy = 'breit:font-normal breit:text-leise breit:hover:text-text'
  return (
    <nav
      aria-label="Hauptmenü"
      className="tableiste fixed inset-x-0 bottom-0 z-30 border-t border-linie bg-grund/93 pb-[max(4px,calc(var(--unten)-8px))] backdrop-blur-lg breit:inset-y-0 breit:right-auto breit:w-[212px] breit:border-t-0 breit:border-r breit:pb-0 breit:pl-[var(--links)]"
    >
      <div className="mx-auto max-w-[520px] breit:mx-0 breit:flex breit:h-full breit:flex-col breit:p-3 breit:pt-7">
        <span className="hidden items-center gap-3 px-2 pb-7 font-titel text-[24px] font-semibold breit:flex">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-9 rounded-[9px]" />
          Zentrum
        </span>
        <div className="relative flex breit:flex-col" style={{ '--n': TABS.findIndex((t) => t.tab === aktiv), '--zahl': TABS.length } as CSSProperties}>
          <span aria-hidden="true" className={`tabfeld ${einstellungen ? 'breit:hidden!' : ''}`}><span /></span>
          {TABS.map(({ tab, pfad, text, icon: Icon }) => (
            <Verweis
              key={tab}
              zu={pfad}
              // Wie in anderen Apps: Ein zweites Antippen führt an den Anfang des Bereichs, ein anderer Bereich ist einfach da.
              onGehe={() => (ort.pfad === pfad ? rolleZumAnfang() : gehe(pfad, { art: aktiv === tab ? 'zurueck' : 'gleich' }))}
              aria-current={aktiv === tab ? (ort.pfad === pfad ? 'page' : 'true') : undefined}
              className={`group flex min-w-0 flex-1 flex-col items-center gap-[3px] pt-[7px] pb-1 text-[12px] leading-4 transition-colors breit:min-h-[52px] breit:flex-none breit:flex-row breit:gap-3 breit:p-2 breit:text-[17px] ${aktiv === tab ? `font-medium text-text ${einstellungen ? nurHandy : ''}` : 'text-leise hover:text-text'}`}
            >
              <span className={`relative flex h-[30px] w-[46px] items-center justify-center transition-[color,transform] duration-200 group-active:scale-88 motion-reduce:transition-none breit:size-9 ${aktiv === tab ? `text-tinte ${einstellungen ? 'breit:text-inherit' : ''}` : ''}`}>
                <Icon aria-hidden="true" strokeWidth={1.9} className="size-[22px]" />
                {tab === 'aufgaben' && offen > 0 && (
                  <span aria-hidden="true" className="absolute -top-1 right-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] bg-weg px-1 text-[12px] leading-none font-semibold text-tinte tabular-nums shadow-[0_0_0_2px_var(--color-grund)] breit:-top-1.5 breit:-right-2">{Math.min(offen, 99)}</span>
                )}
              </span>
              {text}
              {tab === 'aufgaben' && offen > 0 && <span className="sr-only">, {offen === 1 ? 'ein Fehler steht' : `${offen} Fehler stehen`} zum Üben an</span>}
            </Verweis>
          ))}
        </div>
        <Verweis zu="/mehr" aria-current={einstellungen ? 'page' : undefined} className={`mt-auto hidden min-h-[52px] items-center gap-3 p-2 text-[17px] transition-colors breit:flex ${einstellungen ? 'font-medium text-text' : 'text-leise hover:text-text'}`}>
          <span className={`flex size-9 items-center justify-center rounded-[8px] ${einstellungen ? 'bg-text text-tinte' : ''}`}><Settings aria-hidden="true" strokeWidth={1.9} className="size-[22px]" /></span>
          Einstellungen
        </Verweis>
      </div>
    </nav>
  )
}

function beobachteRollen(f: () => void) {
  window.addEventListener('scroll', f, { passive: true })
  return () => window.removeEventListener('scroll', f)
}

/** Ab hier ist die große Überschrift zur Hälfte verschwunden. */
const KOPF_AB = 26

/** Schmaler Kopf, der die große Überschrift ablöst, sobald sie hinausrollt. Er hält auch die Uhr des Handys frei. */
function MitlaufenderKopf({ titel }: { titel: string }) {
  const da = useSyncExternalStore(beobachteRollen, () => window.scrollY > KOPF_AB)
  return (
    <div aria-hidden="true" className={`pointer-events-none fixed inset-x-0 top-0 z-20 border-b bg-grund/90 pt-[var(--oben)] backdrop-blur-lg transition-opacity duration-150 breit:left-[212px] ${da ? 'border-linie opacity-100' : 'border-transparent opacity-0'}`}>
      <span className={`flex h-11 items-center justify-center font-titel text-[18px] font-semibold transition-transform duration-200 motion-reduce:transition-none ${da ? '' : 'translate-y-2'}`}>{titel}</span>
    </div>
  )
}

/** Seite mit Tab-Leiste: große Überschrift, Inhalt rollt mit der Seite. `weit` nutzt breite Bildschirme für zwei Spalten. */
export function TabSeite({ titel, children, neben, weit }: { titel: string; children: ReactNode; neben?: ReactNode; weit?: boolean }) {
  return (
    <main className={`mx-auto w-full px-4 ${weit ? 'max-w-[660px] breit:max-w-[1120px] breit:px-8' : 'max-w-[660px]'} pt-[calc(var(--oben)+16px)] pb-[calc(var(--unten)+88px)] breit:pt-10 breit:pb-14`}>
      <MitlaufenderKopf titel={titel} />
      <div className="mb-4 flex min-h-10 items-baseline justify-between gap-3">
        <h1 className="text-[33px] leading-10 font-semibold tracking-[-0.01em]">{titel}</h1>
        {neben}
      </div>
      {children}
    </main>
  )
}

function ZurueckKnopf({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" aria-label="Zurück" onClick={onClick} className="flex size-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-karte active:bg-karte-hoch">
      <ChevronLeft aria-hidden="true" className="size-7" strokeWidth={2.1} />
      <Tipphaptik />
    </button>
  )
}

/** Kopfzeile von Seiten mit Brett. */
export function Kopf({ bild, titel, unter, ziel, neben, onZurueck }: { bild?: ReactNode; titel: ReactNode; unter?: ReactNode; ziel: string; neben?: ReactNode; onZurueck?: () => void }) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-1 px-1.5 knapp:h-[42px]">
      <ZurueckKnopf onClick={() => (onZurueck ? onZurueck() : zurueck(ziel))} />
      {bild}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[19px] leading-[23px] font-semibold">{titel}</h1>
        {unter && <div className="truncate text-[14px] leading-[18px] text-leise">{unter}</div>}
      </div>
      {neben}
    </header>
  )
}

/** Unterseite, die normal rollt (Einstellungen, Verlauf). Der Titel steht in der Mitte, die Linie kommt erst beim Rollen. */
export function Unterseite({ titel, ziel, suche, children }: { titel: string; ziel: string; suche?: Suchangaben; children: ReactNode }) {
  const gerollt = useSyncExternalStore(beobachteRollen, () => window.scrollY > 4)
  return (
    <div className="min-h-dvh">
      <div className={`sticky top-0 z-20 border-b bg-grund/90 pt-[var(--oben)] backdrop-blur-lg transition-colors duration-150 ${gerollt ? 'border-linie' : 'border-transparent'}`}>
        <header className="relative mx-auto flex h-12 max-w-[672px] items-center px-1.5">
          <ZurueckKnopf onClick={() => zurueck(ziel)} />
          <h1 className={`min-w-0 flex-1 truncate text-center text-[19px] leading-[23px] font-semibold ${suche ? '' : 'pr-11'}`}>{titel}</h1>
          {suche && <Suche {...suche} />}
        </header>
      </div>
      <main className="mx-auto w-full max-w-[660px] px-4 pt-2 pb-[calc(var(--unten)+88px)] breit:pb-14">{children}</main>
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
        <div className="flex min-h-0 flex-1 flex-col breit:overflow-hidden breit:bg-karte/45">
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
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={aktiv} className={`flex h-[52px] flex-col items-center justify-center gap-[3px] text-[12.5px] leading-4 whitespace-nowrap transition-colors hover:bg-karte active:bg-karte-hoch disabled:opacity-35 knapp:h-[46px] knapp:gap-0.5 ${aktiv ? 'text-weg' : 'text-text'}`}>
      <Icon aria-hidden="true" className="size-[22px] knapp:size-5" strokeWidth={1.9} />
      {text}
      {!disabled && <Tipphaptik />}
    </button>
  )
}

export function Werkzeugleiste({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div role="toolbar" aria-label={name} className="grid shrink-0 auto-cols-fr grid-flow-col border-t border-linie bg-grund pb-[calc(var(--unten)*0.75)]">
      {children}
    </div>
  )
}

/** Große Knöpfe am unteren Rand, wo sonst die Werkzeuge stehen. */
export function Knopfleiste({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div role="toolbar" aria-label={name} className="flex shrink-0 gap-2.5 border-t border-linie bg-grund px-4 pt-2.5 pb-[max(12px,calc(var(--unten)*0.75))]">
      {children}
    </div>
  )
}
