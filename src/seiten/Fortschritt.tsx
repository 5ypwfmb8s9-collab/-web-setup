import { useEffect, useMemo, useState } from 'react'
import { ChartNoAxesColumn, Flame, GraduationCap, History, Target, Timer } from 'lucide-react'
import { Kurve } from '../bausteine/Kurve'
import { Karte, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite, Unterseite } from '../bausteine/Rahmen'
import { Knopf } from '../bausteine/Bedienung'
import { tagName } from '../fortschritt/datum'
import { naechsteUebung, staerkenUndSchwaechen, tagVon, tagesSerie, themenStand, uebungenProTag } from '../fortschritt/statistik'
import { LEKTIONEN } from '../lektionen/daten'
import { gehe } from '../navigation'
import { useAktivitaeten } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { partienLesen, type GespeichertePartie } from '../speicher/partien'
import { usePlanaufgaben } from '../strategie/nutzung'
import { planStand } from '../strategie/training'
import { THEMA_ICON } from '../taktik/symbole'
import { THEMEN, THEMEN_GRUPPEN, type Thema } from '../taktik/themen'
import { PartieZeile } from './PartieZeile'
import { ThemenBalken } from './ThemenStand'

function usePartien(): GespeichertePartie[] | null {
  const [partien, setPartien] = useState<GespeichertePartie[] | null>(null)
  useEffect(() => {
    let da = true
    void partienLesen().then((p) => da && setPartien(p))
    return () => { da = false }
  }, [])
  return partien
}

export function Fortschritt() {
  const aktivitaeten = useAktivitaeten()
  const { wertung } = useEinstellung('taktikWertung')
  const { rekord } = useEinstellung('sturm')
  const geloest = useEinstellung('lektionen')
  const partien = usePartien()
  const { alle: plaene } = usePlanaufgaben()
  const plaeneGeschafft = [...planStand(aktivitaeten).values()].reduce((s, p) => s + p.geschafft.size, 0)
  const [heute] = useState(() => new Date())
  const serie = tagesSerie(aktivitaeten, heute)
  const heuteGeuebt = aktivitaeten.some((a) => tagVon(a.zeit) === tagVon(heute))
  const tage = uebungenProTag(aktivitaeten, heute)
  const stand = useMemo(() => themenStand(aktivitaeten), [aktivitaeten])
  const { staerken, schwaechen } = staerkenUndSchwaechen(stand)
  const uebung = naechsteUebung(stand, THEMEN_GRUPPEN.flatMap((g) => g.themen))
  const thema = uebung.thema as Thema
  const lektionen = LEKTIONEN.filter((l) => l.aufgaben.every((_, i) => geloest.includes(`${l.id}:${i}`))).length

  return (
    <TabSeite titel="Fortschritt">
      <Karte className="px-4 pt-4 pb-3">
        <div className="flex items-center gap-3.5">
          <Flame aria-hidden="true" className={`size-11 shrink-0 ${serie > 0 ? 'text-orange' : 'text-[#6a6a6a]'}`} fill={serie > 0 ? 'currentColor' : 'none'} strokeWidth={1.5} />
          <div>
            <p className="text-[22px] leading-7 font-bold">{serie === 0 ? 'Noch keine Serie' : `${serie} ${serie === 1 ? 'Tag' : 'Tage'} in Folge`}</p>
            <p className="text-[14.5px] leading-[19px] text-leise">{heuteGeuebt ? 'Für heute ist die Serie sicher.' : serie > 0 ? 'Übe heute, damit die Serie weitergeht.' : 'Löse eine Aufgabe, dann beginnt deine Serie.'}</p>
          </div>
        </div>
        <Woche tage={tage} heute={heute} />
      </Karte>

      <Ueberschrift>Dein nächster Schritt</Ueberschrift>
      <Karte>
        <Zeile
          icon={THEMA_ICON[thema]}
          titel={`${THEMEN[thema].name} üben`}
          text={uebung.grund === 'schwach' && uebung.stand ? `Dein schwächstes Thema: ${uebung.stand.richtig} von ${uebung.stand.gesamt} gelöst` : uebung.grund === 'neu' ? 'Dazu hast du noch keine Aufgabe gelöst.' : 'Alle Themen sitzen. Bleib mit gemischten Aufgaben in Form.'}
          zu={`/aufgaben/t/${thema}`}
        />
      </Karte>

      <Ueberschrift>Dein Stand</Ueberschrift>
      <Karte>
        <Zeile icon={ChartNoAxesColumn} titel="Aufgaben-Wertung" wert={wertung} zu="/aufgaben/uebersicht" />
        <Zeile icon={Target} titel="Strategie" wert={plaene ? `${plaeneGeschafft} von ${plaene.length}` : undefined} zu="/aufgaben/strategie" />
        <Zeile icon={GraduationCap} titel="Lektionen" wert={`${lektionen} von ${LEKTIONEN.length}`} zu="/lernen" />
        <Zeile icon={Timer} titel="Aufgaben-Sturm" wert={rekord > 0 ? `Rekord ${rekord}` : 'Noch offen'} zu="/aufgaben/sturm" />
      </Karte>

      {schwaechen.length > 0 && <><Ueberschrift>Schwächen</Ueberschrift><ThemenBalken stand={schwaechen.slice(0, 3)} /></>}
      {staerken.length > 0 && <><Ueberschrift>Stärken</Ueberschrift><ThemenBalken stand={staerken.slice(0, 3)} /></>}
      {partien && partien.length > 0 && <Partien partien={partien} heute={heute} />}
    </TabSeite>
  )
}

/** Übungen der letzten sieben Tage. Jede Säule trägt ihren Wert, deshalb braucht es keine Achse. */
function Woche({ tage, heute }: { tage: { tag: string; datum: Date; anzahl: number }[]; heute: Date }) {
  const max = Math.max(1, ...tage.map((t) => t.anzahl))
  return (
    <ol aria-label="Übungen der letzten sieben Tage" className="mt-4 grid grid-cols-7">
      {tage.map((t) => {
        const istHeute = t.tag === tagVon(heute)
        return (
          <li key={t.tag} className="flex flex-col items-center" aria-label={`${t.datum.toLocaleDateString('de-DE', { weekday: 'long' })}: ${t.anzahl} ${t.anzahl === 1 ? 'Übung' : 'Übungen'}`}>
            <span aria-hidden="true" className="flex h-[92px] w-full flex-col items-center justify-end border-b border-[#4a4a4a]">
              {t.anzahl > 0 && <span className="mb-1 text-[13px] text-leise tabular-nums">{t.anzahl}</span>}
              <span className="w-[22px] rounded-t-[4px] bg-orange" style={{ height: t.anzahl === 0 ? 0 : `${Math.max(5, (t.anzahl / max) * 66)}px` }} />
            </span>
            <span aria-hidden="true" className={`mt-1.5 text-[13px] ${istHeute ? 'font-semibold text-text' : 'text-leise'}`}>{istHeute ? 'Heute' : t.datum.toLocaleDateString('de-DE', { weekday: 'short' })}</span>
          </li>
        )
      })}
    </ol>
  )
}

function Partien({ partien, heute }: { partien: GespeichertePartie[]; heute: Date }) {
  const [punkt, setPunkt] = useState<number | null>(null)
  const zahl = (e: GespeichertePartie['ergebnis']) => partien.filter((p) => p.ergebnis === e).length
  const analysiert = partien.filter((p) => p.auswertung?.genauigkeit && p.farbe).slice(0, 30).reverse()
  const werte = analysiert.map((p) => p.auswertung!.genauigkeit[p.farbe!])
  const mittel = werte.reduce((s, w) => s + w, 0) / Math.max(1, werte.length)
  const text = (i: number) => `Gegen ${analysiert[i].stufe}, ${tagName(analysiert[i].datum, heute)}`
  return (
    <>
      <Ueberschrift>Partien</Ueberschrift>
      <dl className="grid grid-cols-3 gap-2">
        {([['Gewonnen', 'sieg'], ['Remis', 'remis'], ['Verloren', 'niederlage']] as const).map(([name, e]) => (
          <div key={e} className="flex flex-col-reverse rounded-[13px] bg-karte px-3 py-2.5">
            <dt className="text-[13px] text-leise">{name}</dt>
            <dd className="text-[24px] leading-8 font-semibold">{zahl(e)}</dd>
          </div>
        ))}
      </dl>
      {werte.length > 0 && (
        <Karte className="mt-2 px-4 pt-3.5 pb-3.5">
          <p className="text-[15px] text-leise">{punkt === null ? (werte.length > 1 ? 'Genauigkeit im Schnitt' : 'Genauigkeit') : text(punkt)}</p>
          <p className="text-[34px] leading-10 font-bold">{Math.round(punkt === null ? mittel : werte[punkt])} %</p>
          {werte.length > 1 && <div className="mt-3"><Kurve werte={werte} gewaehlt={punkt} onWahl={setPunkt} name="Genauigkeit deiner analysierten Partien" einheit={(w) => `${Math.round(w)} Prozent`} titel={text} hoehe={104} /></div>}
        </Karte>
      )}
      <Karte className="mt-2">
        {partien.slice(0, 3).map((p) => <PartieZeile key={p.id} p={p} />)}
        {partien.length > 3 && <Zeile icon={History} titel="Alle Partien" wert={partien.length} zu="/fortschritt/partien" />}
      </Karte>
    </>
  )
}

export function AllePartien() {
  const partien = usePartien()
  return (
    <Unterseite titel="Deine Partien" ziel="/fortschritt">
      {partien?.length === 0 && (
        <div className="pt-8 text-center">
          <p className="text-[17px] leading-6">Hier findest du jede beendete Partie wieder und kannst sie analysieren.</p>
          <Knopf art="haupt" className="mt-5 w-full" onClick={() => gehe('/partie/neu')}>Neue Partie</Knopf>
        </div>
      )}
      {partien && partien.length > 0 && <Karte className="mt-1">{partien.map((p) => <PartieZeile key={p.id} p={p} />)}</Karte>}
    </Unterseite>
  )
}
