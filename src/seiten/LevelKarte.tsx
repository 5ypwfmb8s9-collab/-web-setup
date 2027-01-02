import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowDown, ArrowUp, Star } from 'lucide-react'
import { Blatt, Knopf } from '../bausteine/Bedienung'
import { Sterne } from '../bausteine/Sterne'
import { figurBild, freistehend } from '../brett/figuren'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { gemerkt } from '../level/karte'
import { platzVon, REIHEN, SPALTEN } from '../level/pfad'
import { aktuellesLevel, istOffen, STERNE, sterneInWelt, type LevelStand } from '../level/stand'
import { JE_WELT, planVon, WELTEN, type LevelPlan, type Welt } from '../level/welten'
import { gehe, rolleZumAnfang, setzeAnfang } from '../navigation'
import { useEinstellung } from '../speicher/einstellungen'
import { THEMEN } from '../taktik/themen'
import { spiele } from '../ton/ton'

/** Erst ist die Karte ganz da, dann zieht die Figur, dann öffnet sich das nächste Level. */
const ZUG_AB_MS = 420
const ZUG_MS = 620

const farbenVon = (w: Welt) => ({ '--welt-hell': w.farben.hell, '--welt-dunkel': w.farben.dunkel, '--welt-grund': w.farben.grund }) as CSSProperties

export function LevelKarte() {
  const stand = useEinstellung('level')
  const lauf = useEinstellung('levelLauf')
  const aktuell = aktuellesLevel(stand)
  const [wahl, setWahl] = useState<number | null>(null)
  const [start] = useState(() => ({ ...gemerkt }))
  const karte = useRef<HTMLDivElement>(null)
  const figur = useRef<HTMLImageElement>(null)
  /** Liegt das aktuelle Level außerhalb des Bildschirms, führt ein Knopf dorthin. */
  const [weg, setWeg] = useState<'oben' | 'unten' | null>(null)

  useLayoutEffect(() => {
    const feld = (nr: number) => karte.current?.querySelector(`[data-level="${nr}"]`)
    const ziel = feld(aktuell)
    if (!ziel) return
    const r = ziel.getBoundingClientRect()
    setzeAnfang('/level', Math.max(0, window.scrollY + r.top + r.height / 2 - window.innerHeight * 0.5))
    gemerkt.figur = aktuell
    gemerkt.naechstes = false
    const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches
    const von = start.figur !== null && start.figur !== aktuell ? feld(start.figur) : null
    const a = von?.getBoundingClientRect()
    const b = ziel.getBoundingClientRect()
    const zug = a && !ruhig ? figur.current?.animate(
      [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }],
      { duration: ZUG_MS, delay: ZUG_AB_MS, easing: 'cubic-bezier(0.3, 0.1, 0.25, 1)', fill: 'backwards' },
    ) : undefined
    const ton = von ? setTimeout(() => spiele('zug'), ruhig ? 0 : ZUG_AB_MS + ZUG_MS * 0.6) : undefined
    const blatt = start.naechstes ? setTimeout(() => setWahl((w) => w ?? aktuell), ruhig ? 250 : ZUG_AB_MS + ZUG_MS + 260) : undefined
    return () => {
      zug?.cancel()
      clearTimeout(ton)
      clearTimeout(blatt)
    }
  }, [aktuell, start])

  useEffect(() => {
    const ziel = karte.current?.querySelector(`[data-level="${aktuell}"]`)
    if (!ziel) return
    const w = new IntersectionObserver(([e]) => setWeg(e.isIntersecting ? null : e.boundingClientRect.top < 0 ? 'oben' : 'unten'), { rootMargin: '-60px 0px -90px' })
    w.observe(ziel)
    return () => w.disconnect()
  }, [aktuell])

  return (
    <main className="pb-[calc(var(--unten)+58px)] breit:pb-0">
      <h1 className="sr-only">Level</h1>
      {/* Der Weg führt von unten nach oben. Vorgelesen und mit der Tastatur beginnt er bei Level 1. */}
      <div ref={karte} className="flex flex-col-reverse">
        {WELTEN.map((w, i) => (
          <section key={w.name} aria-label={w.name} style={farbenVon(w)} className="welt relative">
            <div className="welt-rahmen pointer-events-none absolute inset-0 z-10">
              <header className="welt-kopf pointer-events-auto sticky">
                <div className="mx-auto flex h-[54px] max-w-[472px] items-center justify-between gap-3 px-4">
                  <h2 className="text-[22px] leading-7 font-semibold">{w.name}</h2>
                  <span aria-label={`${sterneInWelt(i, stand)} von ${JE_WELT * STERNE} Sternen`} role="img" className="flex items-center gap-1.5 text-[16px] tabular-nums">
                    {sterneInWelt(i, stand)}/{JE_WELT * STERNE}
                    <Star aria-hidden="true" className="size-[18px] text-stern" fill="currentColor" />
                  </span>
                </div>
              </header>
            </div>
            <div className="welt-brett relative mx-auto" style={{ '--spalten': SPALTEN, '--reihen': REIHEN } as CSSProperties}>
              <Wegweiser welt={i} />
              <ol>
                {Array.from({ length: JE_WELT }, (_, p) => (
                  <Levelfeld key={p} plan={planVon(i * JE_WELT + p + 1)} stand={stand} aktuell={aktuell} figur={figur} onWahl={setWahl} />
                ))}
              </ol>
            </div>
          </section>
        ))}
      </div>
      {weg && (
        <button type="button" onClick={rolleZumAnfang} className="frisch fixed right-4 bottom-[calc(var(--unten)+76px)] z-20 flex h-12 items-center gap-2 rounded-[10px] bg-text pr-3.5 pl-3 font-semibold text-tinte shadow-[0_4px_16px_rgb(10_14_32/0.5)] breit:bottom-6">
          {weg === 'oben' ? <ArrowUp aria-hidden="true" className="size-5" /> : <ArrowDown aria-hidden="true" className="size-5" />}
          Zu Level {aktuell}
          <Tipphaptik />
        </button>
      )}
      <Levelblatt nr={wahl} stand={stand} aktuell={aktuell} lauf={lauf} onZu={() => setWahl(null)} onAnderes={setWahl} />
    </main>
  )
}

function Levelfeld({ plan, stand, aktuell, figur, onWahl }: { plan: LevelPlan; stand: LevelStand; aktuell: number; figur: React.Ref<HTMLImageElement>; onWahl: (nr: number) => void }) {
  const { nr, welt, platz, art } = plan
  const { spalte, reihe, hell } = platzVon(welt, platz)
  const sterne = stand[nr] ?? 0
  const hier = nr === aktuell
  const erreicht = nr <= aktuell
  const waechter = art === 'pruefung' && sterne === 0 && !hier
  const lage = sterne > 0 ? `${sterne} von ${STERNE} Sternen` : hier ? 'hier bist du' : istOffen(nr, stand) ? 'offen' : 'noch geschlossen'
  return (
    <li className="absolute size-[var(--feld)]" style={{ left: `calc(var(--feld) * ${spalte})`, bottom: `calc(var(--feld) * ${reihe} + var(--rand))` }}>
      <button
        type="button"
        data-level={nr}
        aria-label={`Level ${nr}${art === 'pruefung' ? ', Prüfung' : ''}, ${lage}`}
        aria-current={hier ? 'step' : undefined}
        onClick={() => onWahl(nr)}
        className={`levelfeld relative flex size-full flex-col items-center justify-center ${hell ? 'levelfeld-hell' : ''} ${erreicht ? 'text-tinte' : 'levelfeld-zu text-text'}`}
      >
        {hier || waechter ? <span className="absolute top-1 left-1.5 text-[15px] leading-[18px] font-bold tabular-nums">{nr}</span>
          : <span className="font-titel text-[27px] leading-8 font-semibold tabular-nums">{nr}</span>}
        {waechter && <img src={figurBild('b', WELTEN[welt].waechter)} alt="" className={`absolute right-[3%] bottom-[2%] size-[80%] ${erreicht ? '' : freistehend('b')}`} />}
        {hier && <img ref={figur} src={figurBild('w', WELTEN[welt].figur)} alt="" className="absolute right-[3%] bottom-[2%] z-1 size-[82%]" />}
        {sterne > 0 && !hier && <Sterne n={sterne} stumm className="size-[17px]" />}
        {sterne > 0 && hier && <span className="absolute top-1 right-1.5 z-2"><Sterne n={sterne} stumm className="size-3" /></span>}
        <Tipphaptik />
      </button>
    </li>
  )
}

/** Das Motiv der Welt als kleiner Ausschnitt vom Brett, neben dem Weg. */
function Wegweiser({ welt }: { welt: number }) {
  const felder = WELTEN[welt].bild.split('/').flatMap((z) => [...z])
  return (
    <div aria-hidden="true" className={`absolute top-[calc(var(--feld)*0.95)] grid w-[calc(var(--feld)*1.62)] grid-cols-3 ${welt % 2 === 0 ? 'left-[calc(var(--feld)*0.14)]' : 'right-[calc(var(--feld)*0.14)]'}`}>
      {felder.map((f, i) => (
        <span key={i} className={`aspect-square ${i % 2 === 0 ? 'bg-[color-mix(in_srgb,var(--welt-dunkel)_62%,var(--welt-grund))]' : 'bg-[color-mix(in_srgb,var(--welt-hell)_62%,var(--welt-grund))]'}`}>
          {f !== '.' && <img src={figurBild(f === f.toUpperCase() ? 'w' : 'b', f.toLowerCase() as 'p')} alt="" className="size-full" />}
        </span>
      ))}
    </div>
  )
}

function Levelblatt({ nr, stand, aktuell, lauf, onZu, onAnderes }: { nr: number | null; stand: LevelStand; aktuell: number; lauf: Record<number, { geloest: number }>; onZu: () => void; onAnderes: (nr: number) => void }) {
  if (nr === null) return null
  const plan = planVon(nr)
  const welt = WELTEN[plan.welt]
  const sterne = stand[nr] ?? 0
  const offen = istOffen(nr, stand)
  const geloest = lauf[nr]?.geloest ?? 0
  const naechste = WELTEN.at(plan.welt + 1)
  const thema = THEMEN[plan.themen[0]]
  const hinweis = !offen ? `Dieses Level öffnet sich, sobald du Level ${nr - 1} geschafft hast.`
    : plan.art === 'pruefung' && nr > aktuell ? 'Die Prüfung geht jederzeit. Schaffst du sie, sind auch alle Level davor offen.'
      // Wer die Regel ein paar Mal gelesen hat, kennt sie.
      : aktuell <= 5 ? 'Du beginnst mit drei Sternen. Jeder Fehler und jeder Tipp kostet einen. Sind alle weg, beginnt das Level von vorn.' : null
  return (
    <Blatt titel={plan.art === 'pruefung' ? `Level ${nr}: Prüfung` : `Level ${nr}`} offen onZu={onZu}>
      <p className="text-[18px] leading-6 font-semibold">{plan.art === 'motiv' ? thema.name : plan.art === 'mischung' ? 'Gemischt' : welt.name}</p>
      <p className="mt-1 text-[16px] leading-[23px]">
        {plan.art === 'motiv' ? thema.text
          : plan.art === 'mischung' ? 'Motive aus dieser und aus früheren Welten. Welches gerade dran ist, erkennst du selbst.'
            : naechste ? `${plan.welt === 0 ? 'Fünf Aufgaben, etwas schwerer als bisher.' : 'Fünf Aufgaben, und das Motiv verrät dir niemand.'} Danach führt der Weg ${naechste.dorthin}.`
              : 'Fünf schwere Aufgaben quer durch die Welten. Danach hast du den ganzen Weg geschafft.'}
      </p>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-linie pt-3.5 text-[15.5px] leading-[21px]">
        <span>{plan.themen.length} Aufgaben</span>
        <span className="text-stern"><Sterne n={sterne} className="size-[22px]" /></span>
      </div>
      {hinweis && <p className="mt-2 text-[15px] leading-[21px] text-leise">{hinweis}</p>}
      {offen
        ? <Knopf art="haupt" className="mt-5 min-h-[54px] w-full text-[17px]" onClick={() => gehe(`/level/${nr}`)}>{geloest > 0 ? `Weiter bei Aufgabe ${geloest + 1}` : sterne > 0 ? 'Noch einmal spielen' : 'Los geht’s'}</Knopf>
        : <Knopf art="haupt" className="mt-5 min-h-[54px] w-full text-[17px]" onClick={() => onAnderes(aktuell)}>Zu Level {aktuell}</Knopf>}
    </Blatt>
  )
}
