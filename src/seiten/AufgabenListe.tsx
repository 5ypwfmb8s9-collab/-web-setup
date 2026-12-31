import { useMemo, useState } from 'react'
import { Blocks, BookOpen, ChevronRight, Repeat, Timer } from 'lucide-react'
import { useHeute } from '../fortschritt/heute'
import { Knopf, Reiter } from '../bausteine/Bedienung'
import { Liste, Raster, Rasterfeld, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite } from '../bausteine/Rahmen'
import { Verweis } from '../bausteine/Verweis'
import { MiniBrett } from '../brett/MiniBrett'
import { faellige } from '../fehler/gedaechtnis'
import { gehe } from '../navigation'
import { useAktivitaeten, useGesehen } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { usePlanaufgaben } from '../strategie/nutzung'
import { MIX, PLAENE, PLAN_GRUPPEN } from '../strategie/plaene'
import { planStand } from '../strategie/training'
import { amZugText, aufgabeDesTages, aufgabenStellung, loeserFarbe, type Raetsel } from '../taktik/aufgaben'
import { useAufgaben } from '../taktik/nutzung'
import { THEMA_ICON } from '../taktik/symbole'
import { THEMEN, THEMEN_GRUPPEN } from '../taktik/themen'

/** Zwei Bereiche: Taktik (Kombinationen) und Strategie (Pläne). */
export function AufgabenListe({ bereich = 'taktik' }: { bereich?: 'taktik' | 'strategie' }) {
  const { wertung } = useEinstellung('taktikWertung')
  return (
    <TabSeite titel="Aufgaben" neben={bereich === 'taktik' && (
      <Verweis zu="/aufgaben/uebersicht" className="-my-2 -mr-1.5 flex min-h-11 items-center gap-1.5 self-center text-[16px] text-leise transition-colors hover:text-text active:text-text">
        Wertung <b className="text-[18px] font-semibold text-text tabular-nums">{wertung}</b>
        <ChevronRight aria-hidden="true" className="size-5 text-matt" strokeWidth={2} />
      </Verweis>
    )}>
      <Reiter
        name="Bereich"
        wert={bereich}
        onChange={(b) => gehe(b === 'taktik' ? '/aufgaben' : '/aufgaben/strategie', { ersetzen: true, art: 'gleich' })}
        wahl={[{ wert: 'taktik', text: 'Taktik' }, { wert: 'strategie', text: 'Strategie' }]}
      />
      {bereich === 'taktik' ? <Taktik /> : <Strategie />}
    </TabSeite>
  )
}

function Taktik() {
  const { alle, fehler, erneut } = useAufgaben()
  const { rekord } = useEinstellung('sturm')
  const eigene = useEinstellung('eigeneFehler')
  const [jetzt] = useState(() => new Date())
  const offen = faellige(eigene, jetzt).length
  return (
    <>
      {alle ? <TagesAufgabe alle={alle} /> : !fehler && <Platzhalter />}
      {fehler && (
        <div className="mt-6 rounded-[10px] bg-karte p-4">
          <p>Die Aufgaben konnten nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.</p>
          <Knopf art="haupt" className="mt-3" onClick={erneut}>Erneut laden</Knopf>
        </div>
      )}
      <Liste className="mt-6">
        <Zeile icon={THEMA_ICON.mix} titel={THEMEN.mix.name} text={THEMEN.mix.text} zu="/aufgaben/t/mix" />
        <Zeile icon={THEMA_ICON.matt} titel={THEMEN.matt.name} text={THEMEN.matt.text} zu="/aufgaben/t/matt" />
        <Zeile icon={Blocks} titel="Matt aufbauen" text="Bring deine Figuren zusammen, bis du mit Matt drohst." zu="/aufgaben/aufbau" />
        <Zeile icon={THEMA_ICON.angriff} titel={THEMEN.angriff.name} text={THEMEN.angriff.text} zu="/aufgaben/t/angriff" />
        <Zeile icon={Repeat} titel="Meine Fehler" text="Stellungen aus deinen Partien" wert={offen > 0 ? `${offen} heute` : undefined} zu="/aufgaben/meine" />
        <Zeile icon={Timer} titel="Aufgaben-Sturm" text="So viele wie möglich in 3 Minuten" wert={rekord > 0 ? `Rekord ${rekord}` : undefined} zu="/aufgaben/sturm" />
        <Zeile icon={BookOpen} titel="Taktik nach Eröffnung" zu="/aufgaben/eroeffnungen" />
        <Zeile icon={THEMA_ICON.eigen} titel={THEMEN.eigen.name} zu="/aufgaben/t/eigen" />
      </Liste>
      {alle && THEMEN_GRUPPEN.map((g) => (
        <section key={g.titel}>
          <Ueberschrift>{g.titel}</Ueberschrift>
          <Raster>{g.themen.map((t) => <Rasterfeld key={t} icon={THEMA_ICON[t]} titel={THEMEN[t].name} zu={`/aufgaben/t/${t}`} />)}</Raster>
        </section>
      ))}
    </>
  )
}

/** Hält den Platz der Aufgabe des Tages frei, bis die Aufgaben da sind. */
function Platzhalter() {
  return (
    <div role="status" aria-label="Aufgaben werden geladen" className="-mx-4 mt-5 flex items-stretch bg-karte breit:mx-0">
      <MiniBrett fen="8/8/8/8/8/8/8/8 w - - 0 1" className="w-[47%] max-w-[250px] shrink-0 opacity-60" />
      <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col gap-2.5 p-4 pt-5">
        {['w-4/5 h-5', 'w-full h-3.5', 'w-2/3 h-3.5'].map((b) => <span key={b} className={`rounded-[4px] bg-karte-hoch ${b}`} />)}
      </span>
    </div>
  )
}

/** Eine Stellung für heute, für alle dieselbe. Das Brett steht am Rand wie die Felder der Listen darunter. */
function TagesAufgabe({ alle }: { alle: Raetsel[] }) {
  const gesehen = useGesehen()
  const heute = useHeute()
  const r = useMemo(() => aufgabeDesTages(alle, heute), [alle, heute])
  if (!r) return null
  const s = aufgabenStellung(r)
  const fertig = gesehen.has(r.id)
  return (
    <Verweis zu="/aufgaben/tag" className="-mx-4 mt-5 flex items-stretch bg-karte transition-colors hover:bg-karte-hoch active:bg-karte-hoch breit:mx-0">
      <MiniBrett fen={s.fen} unten={loeserFarbe(r)} letzter={s.letzter} className="w-[47%] max-w-[250px] shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col p-4">
        <span className="font-titel text-[21px] leading-[25px] font-semibold">Aufgabe des Tages</span>
        <span className="mt-1.5 text-[15.5px] leading-[20px] text-leise">{fertig ? 'Morgen kommt eine neue.' : `${amZugText(loeserFarbe(r))}. Finde den besten Zug.`}</span>
        <span className="mt-auto pt-3 text-[16px] font-medium text-weg">{fertig ? 'Noch einmal ansehen' : 'Jetzt lösen'}</span>
      </span>
    </Verweis>
  )
}

function Strategie() {
  const { alle } = usePlanaufgaben()
  const stand = planStand(useAktivitaeten())
  return (
    <>
      <p className="my-4 text-[16px] leading-[22px] text-leise">Erkenne den Plan und finde den Zug dazu.</p>
      <Liste><Zeile icon={MIX.icon} titel={MIX.name} text={MIX.text} zu="/aufgaben/plan/mix" /></Liste>
      {PLAN_GRUPPEN.map((g) => (
        <section key={g.titel}>
          <Ueberschrift>{g.titel}</Ueberschrift>
          <Raster>
            {g.arten.map((art) => {
              const gesamt = alle?.filter((a) => a.art === art).length ?? 0
              const geschafft = stand.get(art)!.geschafft.size
              return <Rasterfeld key={art} icon={PLAENE[art].icon} titel={PLAENE[art].name} anteil={gesamt > 0 ? geschafft / gesamt : 0} stand={`${geschafft} von ${gesamt} geschafft`} zu={`/aufgaben/plan/${art}`} />
            })}
          </Raster>
        </section>
      ))}
    </>
  )
}
