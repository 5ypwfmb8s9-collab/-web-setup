import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Check, CircleX, Flame, Timer, Trophy, X } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { BrettSeite, Unterseite } from '../bausteine/Rahmen'
import { Ueberschrift } from '../bausteine/Liste'
import { Brett } from '../brett/Brett'
import { figurBild } from '../brett/figuren'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { warumUnerlaubt } from '../partie/regeln'
import { merkeAktivitaet } from '../speicher/aktivitaeten'
import { setzeEinstellung, useEinstellung } from '../speicher/einstellungen'
import { loeserFarbe, type Raetsel } from '../taktik/aufgaben'
import { useAufgaben } from '../taktik/nutzung'
import { bonusZiel, sturmFolge } from '../taktik/sturm'
import { eigenerZug, fenJetzt, gegnerzug, punkte, raetselJetzt, spielerDran, starteSturm, vorbei, type Sturmlauf } from '../taktik/sturmlauf'
import { THEMA_ICON } from '../taktik/symbole'
import { THEMEN, motive } from '../taktik/themen'
import { spiele, spieleZug } from '../ton/ton'
import { BrettKachel, KACHELN } from './BrettKachel'

const GEGNER_MS = 280
/** Ab hier tickt die Uhr hörbar. */
const ENDSPURT_S = 10

interface Abschluss {
  punkte: number
  fehler: Raetsel[]
  serie: number
  versuche: number
  rekord: boolean
}
/** Bleibt stehen, während man sich eine verpasste Aufgabe ansieht. */
let letzter: Abschluss | null = null

export function Sturm() {
  const { alle, fehler, erneut } = useAufgaben()
  const [lauf, setLauf] = useState<Sturmlauf | null>(null)
  const { rekord } = useEinstellung('sturm')
  const [abschluss, setAbschluss] = useState(letzter)

  function los() {
    if (!alle) return
    spiele('zug')
    setLauf(starteSturm(sturmFolge(alle), Date.now()))
  }

  function beende(s: Sturmlauf) {
    const p = punkte(s)
    letzter = { punkte: p, fehler: s.verlauf.filter((v) => !v.richtig).map((v) => v.r), serie: s.besteSerie, versuche: s.verlauf.length, rekord: p > rekord }
    if (s.verlauf.length > 0) merkeAktivitaet({ typ: 'sturm', thema: 'sturm', richtig: true, punkte: p })
    if (p > rekord) setzeEinstellung('sturm', { rekord: p })
    spiele(p > 0 ? 'geschafft' : 'remis')
    setAbschluss(letzter)
    setLauf(null)
  }

  if (lauf) return <Lauf lauf={lauf} setLauf={setLauf} onEnde={beende} />
  return (
    <Unterseite titel="Aufgaben-Sturm" ziel="/aufgaben">
      {abschluss ? <Bilanz a={abschluss} /> : (
        <>
          <div className="-mx-4 grid grid-cols-2 text-tinte breit:mx-0">
            <div className="flex aspect-[4/3] flex-col justify-end bg-hell p-4">
              <Timer aria-hidden="true" className="mb-auto size-8" strokeWidth={1.8} />
              <p className="font-titel text-[52px] leading-[52px] font-semibold tabular-nums">3:00</p>
              <p className="text-[15px] leading-[19px]">Minuten auf der Uhr</p>
            </div>
            <div className="flex aspect-[4/3] flex-col justify-end bg-dunkel p-4">
              <Trophy aria-hidden="true" className="mb-auto size-8" strokeWidth={1.8} />
              <p className="font-titel text-[52px] leading-[52px] font-semibold tabular-nums">{rekord}</p>
              <p className="text-[15px] leading-[19px]">{rekord > 0 ? 'Dein Rekord' : 'Noch kein Rekord'}</p>
            </div>
          </div>
          <p className="mt-5 text-[17px] leading-6">Löse so viele Aufgaben, wie du schaffst. Sie werden immer schwerer.</p>
        </>
      )}
      {fehler ? (
        <div className="mt-4">
          <p>Die Aufgaben konnten nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.</p>
          <Knopf art="haupt" className="mt-3 w-full" onClick={erneut}>Erneut laden</Knopf>
        </div>
      ) : <Knopf art="haupt" className="mt-5 min-h-[54px] w-full text-[17px]" onClick={los} disabled={!alle}>{alle ? (abschluss ? 'Noch einmal' : 'Los geht’s') : 'Aufgaben werden geladen'}</Knopf>}
      {!abschluss && (
        <ul className="mt-6 flex flex-col gap-3 text-[16px] leading-[22px]">
          <li className="flex gap-3"><Flame aria-hidden="true" className="size-6 shrink-0 text-weg" strokeWidth={1.8} />Richtige Züge in Folge bringen dir zusätzliche Sekunden.</li>
          <li className="flex gap-3"><CircleX aria-hidden="true" className="size-6 shrink-0 text-schlecht" strokeWidth={1.8} />Ein Fehler kostet 10 Sekunden, und die Serie beginnt von vorn.</li>
        </ul>
      )}
      {abschluss && abschluss.fehler.length > 0 && (
        <>
          <Ueberschrift>Das ging daneben</Ueberschrift>
          <ul className={KACHELN}>
            {abschluss.fehler.map((r) => {
              const thema = motive(r.themen)[0]
              return <BrettKachel key={r.id} r={r} name={THEMEN[thema].name} label={`${THEMEN[thema].name}, Wertung ${r.wertung}. In Ruhe lösen`} icon={THEMA_ICON[thema]} farbe="text-leise" />
            })}
          </ul>
        </>
      )}
    </Unterseite>
  )
}

function Bilanz({ a }: { a: Abschluss }) {
  return (
    <section aria-label="Ergebnis" className="pt-3 text-center" role="status">
      <p className="font-titel text-[84px] leading-[84px] font-semibold tabular-nums">{a.punkte}</p>
      <p className="text-[17px]">{a.punkte === 1 ? 'Aufgabe gelöst' : 'Aufgaben gelöst'}{a.rekord && <b className="font-semibold text-weg">, neuer Rekord</b>}</p>
      <p className="mt-1.5 text-[15px] text-leise">Längste Serie: {a.serie} {a.serie === 1 ? 'Zug' : 'Züge'}. {a.fehler.length === 0 ? 'Kein Fehler.' : `${a.fehler.length} Fehler bei ${a.versuche} Aufgaben.`}</p>
    </section>
  )
}

function Uhr({ bis, onAbgelaufen }: { bis: number; onAbgelaufen: () => void }) {
  const [rest, setRest] = useState(() => bis - Date.now())
  const sekunde = useRef(Infinity)
  const abgelaufen = useEffectEvent(onAbgelaufen)
  useEffect(() => {
    const takt = () => {
      const r = bis - Date.now()
      setRest(r)
      const s = Math.ceil(r / 1000)
      if (s < sekunde.current && s <= ENDSPURT_S && s > 0) spiele('tick')
      sekunde.current = s
      if (r <= 0) abgelaufen()
    }
    takt()
    const t = setInterval(takt, 100)
    return () => clearInterval(t)
  }, [bis])
  const s = Math.max(0, Math.ceil(rest / 1000))
  return <span role="timer" aria-label={`Noch ${s} Sekunden`} className={`text-[27px] leading-8 font-bold tabular-nums ${s <= ENDSPURT_S ? 'text-schlecht' : ''}`}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
}

function Lauf({ lauf, setLauf, onEnde }: { lauf: Sturmlauf; setLauf: (s: Sturmlauf | null) => void; onEnde: (s: Sturmlauf) => void }) {
  const r = raetselJetzt(lauf)
  const [meldung, setMeldung] = useState<string | null>(null)
  const dran = spielerDran(lauf)
  const gegner = useEffectEvent(() => {
    const neu = gegnerzug(lauf)
    if (neu === lauf) return
    spieleZug(neu.zuege[neu.zuege.length - 1])
    setLauf(neu)
  })
  useEffect(() => {
    if (dran || !r) return
    const t = setTimeout(() => gegner(), GEGNER_MS)
    return () => clearTimeout(t)
  }, [dran, r, lauf.zuege.length])
  const leer = useEffectEvent(() => onEnde(lauf))
  useEffect(() => { if (!r) leer() }, [r])
  if (!r) return null

  const farbe = loeserFarbe(r)
  const ziel = bonusZiel(lauf.serie)
  const letzte = lauf.verlauf.slice(-9)
  const geloest = punkte(lauf)

  function zieh(uci: string): boolean {
    if (vorbei(lauf, Date.now())) return false
    const e = eigenerZug(lauf, uci)
    if (!e) return false
    setMeldung(null)
    spieleZug(e.zug)
    if (e.ausgang === 'falsch') spiele('falsch', 60)
    else if (e.lauf.zeit !== lauf.zeit) spiele('bonus', 80)
    else if (e.ausgang === 'geloest') spiele('richtig', 60)
    setLauf(e.lauf)
    return true
  }

  return (
    <BrettSeite
      kopf={(
        <header className="flex h-12 shrink-0 items-center gap-3 pr-4 pl-1.5">
          <button type="button" aria-label="Sturm beenden" onClick={() => onEnde(lauf)} className="flex size-11 items-center justify-center rounded-full hover:bg-karte active:bg-karte-hoch"><X aria-hidden="true" className="size-6" /><Tipphaptik /></button>
          <h1 className="sr-only">Aufgaben-Sturm</h1>
          <Uhr bis={lauf.bis} onAbgelaufen={() => onEnde(lauf)} />
          {lauf.zeit && <span key={lauf.zeit.nr} className={`zeitgutschrift text-[17px] font-semibold ${lauf.zeit.sekunden > 0 ? 'text-gut' : 'text-schlecht'}`}>{lauf.zeit.sekunden > 0 ? '+' : '−'}{Math.abs(lauf.zeit.sekunden)} s</span>}
          <span className="ml-auto text-[15px] text-leise">Gelöst <b className="ml-1 text-[22px] font-bold text-text tabular-nums">{geloest}</b></span>
        </header>
      )}
      brett={(
        <Brett
          key={lauf.nr}
          fen={fenJetzt(lauf)}
          unten={farbe}
          letzter={lauf.zuege.at(-1) ?? null}
          amZug={dran ? farbe : null}
          onZug={(von, nach, um) => zieh(von + nach + (um ?? ''))}
          onUnerlaubt={(von, nach) => {
            spiele('unerlaubt')
            setMeldung(warumUnerlaubt(fenJetzt(lauf), von, nach))
          }}
        />
      )}
      unter={(
        <div className="flex h-10 items-center gap-3 bg-grund px-4 text-[14px] text-leise">
          <Flame aria-hidden="true" className={`size-[19px] shrink-0 ${lauf.serie > 0 ? 'text-weg' : 'text-matt'}`} fill={lauf.serie > 0 ? 'currentColor' : 'none'} strokeWidth={1.8} />
          <span className="h-2 flex-1 bg-karte-hoch" role="img" aria-label={`Serie ${lauf.serie}. Bei ${ziel.bis} gibt es ${ziel.sekunden} Sekunden dazu.`}>
            <span className="block h-full rounded-r-[3px] bg-weg transition-[width] duration-200" style={{ width: `${((lauf.serie - ziel.von) / (ziel.bis - ziel.von)) * 100}%` }} />
          </span>
          <span className="tabular-nums">noch {ziel.bis - lauf.serie} bis +{ziel.sekunden} s</span>
        </div>
      )}
      seite={(
        <section aria-label="Aufgabe" className="flex min-h-0 flex-1 flex-col px-4 pt-4 pb-[max(16px,var(--unten))]">
          <div className="flex items-center gap-3.5" role="status">
            <img src={figurBild(farbe, 'k')} alt="" className="size-14 shrink-0" />
            <div>
              <h2 className="text-[19px] leading-6 font-semibold">Du spielst {farbe === 'w' ? 'Weiß' : 'Schwarz'}</h2>
              <p className="text-[15px] leading-5 text-leise">{meldung ?? 'Finde den besten Zug.'}</p>
            </div>
          </div>
          <ol aria-label="Bisherige Aufgaben" className="mt-auto flex gap-1.5 pt-3">
            {letzte.map((v, i) => (
              <li key={lauf.verlauf.length - letzte.length + i} className={`flex size-8 items-center justify-center rounded-[8px] bg-karte ${v.richtig ? 'text-gut' : 'text-schlecht'}`}>
                {v.richtig ? <Check aria-label="Gelöst" className="size-5" strokeWidth={2.6} /> : <X aria-label="Falsch" className="size-5" strokeWidth={2.6} />}
              </li>
            ))}
          </ol>
        </section>
      )}
    />
  )
}
