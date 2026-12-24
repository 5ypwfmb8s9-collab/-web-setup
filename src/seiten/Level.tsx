import { useEffect, useState, type CSSProperties } from 'react'
import { Star, X } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { Kopf } from '../bausteine/Rahmen'
import { figurBild } from '../brett/figuren'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { useLevel } from '../level/daten'
import { gemerkt } from '../level/karte'
import { aktuellesLevel, istOffen, mitSternen, STERNE } from '../level/stand'
import { ANZAHL, planVon, WELTEN, type LevelPlan } from '../level/welten'
import { gehe, useOrt, zurueck } from '../navigation'
import { einstellung, setzeEinstellung, useEinstellung, type Levellauf } from '../speicher/einstellungen'
import type { Raetsel } from '../taktik/aufgaben'
import { spiele } from '../ton/ton'
import { Aufgabe } from './Aufgabe'

/** Findet zur Adresse das Level. Geschlossene führen zur Karte. */
export function LevelSeite() {
  const { teile } = useOrt()
  const nr = Number(teile[1])
  const { alle, fehler, erneut } = useLevel()
  const offen = istOffen(nr, useEinstellung('level'))
  /** „Von vorn“ beginnt dasselbe Level neu. */
  const [versuch, setVersuch] = useState(0)
  useEffect(() => {
    if (!offen) gehe('/level', { ersetzen: true, art: 'zurueck' })
  }, [offen])
  if (offen && alle) return <Lauf key={`${nr}:${versuch}`} plan={planVon(nr)} aufgaben={alle[nr - 1]} onNeu={() => setVersuch((n) => n + 1)} />
  return (
    <main className="fixed inset-0 bg-grund pt-[var(--oben)]">
      <Kopf titel={offen ? `Level ${nr}` : 'Level'} ziel="/level" />
      <div className="p-4 text-[15.5px]">
        {fehler ? (
          <>
            <p>Das Level konnte nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.</p>
            <Knopf art="haupt" className="mt-3" onClick={erneut}>Erneut laden</Knopf>
          </>
        ) : <p className="flex items-center gap-2 text-leise">Level wird geladen<Denkpunkte /></p>}
      </div>
    </main>
  )
}

/** Eine Runde: die Aufgaben nacheinander, drei Sterne für alle zusammen. Jeder Schritt wird sofort gespeichert. */
function Lauf({ plan, aufgaben, onNeu }: { plan: LevelPlan; aufgaben: Raetsel[]; onNeu: () => void }) {
  const { nr } = plan
  const [anfang] = useState<Levellauf>(() => {
    const l = einstellung('levelLauf')[nr]
    // Nach einem Update kann ein Level kürzer sein als der gemerkte Stand.
    return l && l.geloest < aufgaben.length ? l : { geloest: 0, sterne: STERNE }
  })
  const [i, setI] = useState(anfang.geloest)
  const [sterne, setSterne] = useState(anfang.sterne)
  /** Der Tipp zu dieser Aufgabe hat seinen Stern schon gekostet. */
  const [tippFrei, setTippFrei] = useState(anfang.tipp === true)
  const [fertig, setFertig] = useState(false)
  /** Dieses Level war das nächste auf dem Weg, danach öffnet sich ein neues. */
  const [neu] = useState(() => nr >= aktuellesLevel(einstellung('level')))
  const farben = WELTEN[plan.welt].farben

  /** Merkt sich, wie weit das Level ist. null: Es ist zu Ende. */
  function merke(l: Levellauf | null) {
    const andere = Object.fromEntries(Object.entries(einstellung('levelLauf')).filter(([n]) => Number(n) !== nr))
    setzeEinstellung('levelLauf', l ? { ...andere, [nr]: l } : andere)
  }
  function verliereStern(tipp: boolean) {
    const rest = sterne - 1
    setSterne(rest)
    setTippFrei(tipp)
    merke(rest > 0 ? { geloest: i, sterne: rest, tipp } : null)
  }
  function geloest() {
    const letzte = i + 1 === aufgaben.length
    if (letzte) setzeEinstellung('level', mitSternen(einstellung('level'), nr, sterne))
    merke(letzte ? null : { geloest: i + 1, sterne })
  }
  function weiter() {
    if (sterne === 0) return onNeu()
    if (i + 1 < aufgaben.length) {
      setTippFrei(false)
      return setI(i + 1)
    }
    spiele(plan.art === 'pruefung' ? 'sieg' : 'bonus')
    setFertig(true)
  }

  return (
    // Gespielt wird auf dem Brett der Welt.
    <div style={{ '--color-hell': farben.hell, '--color-dunkel': farben.dunkel } as CSSProperties}>
      {fertig ? <Ergebnis plan={plan} sterne={sterne} neu={neu && nr < ANZAHL} onNeu={onNeu} /> : (
        <Aufgabe
          key={i}
          r={aufgaben[i]}
          alle={aufgaben}
          quelle={{
            art: 'level', titel: `Level ${nr}`, thema: plan.art === 'motiv' ? plan.themen[0] : null,
            nummer: i + 1, von: aufgaben.length, sterne, tippFrei,
            onFehler: () => verliereStern(tippFrei), onTipp: () => verliereStern(true), onGeloest: geloest, onWeiter: weiter,
          }}
          onNochmal={onNeu}
        />
      )}
    </div>
  )
}

function Ergebnis({ plan, sterne, neu, onNeu }: { plan: LevelPlan; sterne: number; neu: boolean; onNeu: () => void }) {
  const welt = WELTEN[plan.welt]
  const pruefung = plan.art === 'pruefung'
  const naechste = WELTEN.at(plan.welt + 1)
  const satz = sterne === STERNE ? 'Kein Fehler und kein Tipp. Besser geht es nicht.' : sterne === 2 ? 'Ein Stern fehlt noch. Beim nächsten Mal holst du ihn.' : 'Geschafft ist geschafft. Mit etwas Übung werden es mehr Sterne.'
  function zurKarte(naechstes: boolean) {
    gemerkt.naechstes = naechstes
    zurueck('/level')
  }
  return (
    <main style={{ backgroundColor: welt.farben.grund }} className="fixed inset-0 flex flex-col px-4 pt-[var(--oben)] pb-[max(16px,var(--unten))]">
      <button type="button" aria-label="Zur Karte" onClick={() => zurKarte(false)} className="-mx-2.5 mt-0.5 flex size-11 items-center justify-center rounded-full hover:bg-text/10 active:bg-text/20"><X aria-hidden="true" className="size-6" /><Tipphaptik /></button>
      <div role="status" className="mx-auto flex w-full max-w-[420px] flex-1 flex-col items-center justify-center text-center">
        <img src={figurBild('w', welt.figur)} alt="" className="mb-3 size-28" />
        <div className="grid w-full max-w-[330px] grid-cols-3" role="img" aria-label={`${sterne} von ${STERNE} Sternen`}>
          {Array.from({ length: STERNE }, (_, i) => (
            <span key={i} className={`flex aspect-square items-center justify-center ${i % 2 === 0 ? 'bg-hell' : 'bg-dunkel'}`}>
              <Star aria-hidden="true" className={`size-[58%] text-tinte ${i < sterne ? 'frisch' : 'opacity-25'}`} style={{ animationDelay: `${200 + i * 190}ms` }} fill={i < sterne ? 'currentColor' : 'none'} strokeWidth={1.6} />
            </span>
          ))}
        </div>
        <h1 className="mt-6 text-[33px] leading-10 font-semibold">{pruefung ? 'Prüfung bestanden' : `Level ${plan.nr} geschafft`}</h1>
        <p className="mt-1.5 text-[17px] leading-6">{pruefung ? (naechste ? `Der Wächter ist geschlagen. Jetzt geht es ${naechste.dorthin}.` : 'Du hast den ganzen Weg geschafft.') : satz}</p>
      </div>
      <div className="mx-auto flex w-full max-w-[420px] flex-col gap-2.5">
        <Knopf art="haupt" className="min-h-[54px] w-full text-[17px]" onClick={() => zurKarte(neu)}>{neu ? 'Nächstes Level' : 'Weiter'}</Knopf>
        <Knopf className="min-h-[50px] w-full" onClick={onNeu}>{sterne < STERNE ? 'Noch einmal für drei Sterne' : 'Noch einmal'}</Knopf>
      </div>
    </main>
  )
}
