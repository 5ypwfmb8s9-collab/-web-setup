import { useEffect, useMemo, useState } from 'react'
import { ChartNoAxesColumn, GraduationCap, History, Repeat, Target, Timer } from 'lucide-react'
import { useHeute } from '../fortschritt/heute'
import { Kurve } from '../bausteine/Kurve'
import { Leer } from '../bausteine/Leer'
import { Karte, Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite, Unterseite } from '../bausteine/Rahmen'
import { SpeicherWarnung } from '../bausteine/SpeicherWarnung'
import { figurBild } from '../brett/figuren'
import { faellige } from '../fehler/gedaechtnis'
import { tagName } from '../fortschritt/datum'
import { naechsteUebung, naechsterSchritt, staerkenUndSchwaechen, tagVon, tagesSerie, themenStand, uebungenProTag, type Schritt } from '../fortschritt/statistik'
import { LEKTIONEN } from '../lektionen/daten'
import { useAktivitaeten } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { partienLesen, type GespeichertePartie } from '../speicher/partien'
import { usePlanaufgaben } from '../strategie/nutzung'
import { planStand } from '../strategie/training'
import { THEMA_ICON } from '../taktik/symbole'
import { LERNFOLGE, THEMEN, type Thema } from '../taktik/themen'
import { Aufstellung } from './Aufstellung'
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
  const heute = useHeute()
  const serie = tagesSerie(aktivitaeten, heute)
  const heuteGeuebt = aktivitaeten.some((a) => tagVon(a.zeit) === tagVon(heute))
  const tage = uebungenProTag(aktivitaeten, heute)
  const stand = useMemo(() => themenStand(aktivitaeten), [aktivitaeten])
  const { staerken, schwaechen } = staerkenUndSchwaechen(stand)
  const eigene = faellige(useEinstellung('eigeneFehler'), heute).length
  const offeneLektionen = LEKTIONEN.filter((l) => !l.aufgaben.every((_, i) => geloest.includes(`${l.id}:${i}`)))
  const schritt = naechsterSchritt(eigene, naechsteUebung(stand, LERNFOLGE), offeneLektionen[0]?.id ?? null)

  return (
    <TabSeite titel="Fortschritt">
      <SpeicherWarnung />
      <h2 className="text-[25px] leading-[30px] font-semibold">{serie === 0 ? 'Noch keine Serie' : `${serie} ${serie === 1 ? 'Tag' : 'Tage'} in Folge`}</h2>
      <p className="mt-0.5 text-[16px] leading-[22px] text-leise">{heuteGeuebt ? 'Für heute ist die Serie sicher.' : serie > 0 ? 'Übe heute, damit die Serie weitergeht.' : 'Löse eine Aufgabe, dann beginnt deine Serie.'}</p>
      <Woche tage={tage} heute={heute} />

      <Aufstellung />

      <Ueberschrift>Dein nächster Schritt</Ueberschrift>
      <Liste>
        <SchrittZeile s={schritt} neu={geloest.length === 0} />
      </Liste>

      <Ueberschrift>Dein Stand</Ueberschrift>
      <Liste>
        <Zeile icon={ChartNoAxesColumn} titel="Aufgaben-Wertung" wert={wertung} zu="/aufgaben/uebersicht" />
        <Zeile icon={Target} titel="Strategie" wert={plaene ? `${plaeneGeschafft} von ${plaene.length}` : undefined} zu="/aufgaben/strategie" />
        <Zeile icon={GraduationCap} titel="Lektionen" wert={`${LEKTIONEN.length - offeneLektionen.length} von ${LEKTIONEN.length}`} zu="/lernen" />
        <Zeile icon={Timer} titel="Aufgaben-Sturm" wert={rekord > 0 ? `Rekord ${rekord}` : 'Noch offen'} zu="/aufgaben/sturm" />
      </Liste>

      {schwaechen.length > 0 && <><Ueberschrift>Schwächen</Ueberschrift><ThemenBalken stand={schwaechen.slice(0, 3)} /></>}
      {staerken.length > 0 && <><Ueberschrift>Stärken</Ueberschrift><ThemenBalken stand={staerken.slice(0, 3)} /></>}
      {partien && partien.length > 0 && <Partien partien={partien} heute={heute} />}
    </TabSeite>
  )
}

function SchrittZeile({ s, neu }: { s: Schritt; neu: boolean }) {
  if (s.art === 'fehler') return <Zeile icon={Repeat} titel="Deine eigenen Fehler üben" text={s.anzahl === 1 ? 'Eine Stellung aus deinen Partien steht an' : `${s.anzahl} Stellungen aus deinen Partien stehen an`} zu="/aufgaben/meine/ueben" />
  if (s.art === 'lektion') {
    const l = LEKTIONEN.find((x) => x.id === s.id)!
    return <Zeile icon={GraduationCap} titel={neu ? `Mit Lektion ${l.id} beginnen` : `Weiter mit Lektion ${l.id}`} text={l.titel} zu={`/lernen/${l.id}`} />
  }
  const thema = s.uebung.thema as Thema
  const { grund, stand } = s.uebung
  return (
    <Zeile
      icon={THEMA_ICON[thema]}
      titel={`${THEMEN[thema].name} üben`}
      text={grund === 'schwach' && stand ? `Dein schwächstes Thema: ${stand.richtig} von ${stand.gesamt} gelöst` : grund === 'neu' ? 'Dazu hast du noch keine Aufgabe gelöst.' : 'Alle Themen sitzen. Bleib mit gemischten Aufgaben in Form.'}
      zu={`/aufgaben/t/${thema}`}
    />
  )
}

/** Die letzten sieben Tage als Reihe auf dem Brett: Wo geübt wurde, steht ein Bauer. */
function Woche({ tage, heute }: { tage: { tag: string; datum: Date; anzahl: number }[]; heute: Date }) {
  return (
    <ol aria-label="Übungen der letzten sieben Tage" className="-mx-4 mt-4 grid grid-cols-7 breit:mx-0">
      {tage.map((t, i) => {
        const istHeute = t.tag === tagVon(heute)
        return (
          <li key={t.tag} aria-label={`${t.datum.toLocaleDateString('de-DE', { weekday: 'long' })}: ${t.anzahl} ${t.anzahl === 1 ? 'Übung' : 'Übungen'}`}>
            <span aria-hidden="true" className={`relative block aspect-square text-tinte ${i % 2 === 0 ? 'bg-dunkel' : 'bg-hell'} ${istHeute ? 'shadow-[inset_0_0_0_3px_#7a52e8]' : ''}`}>
              {t.anzahl > 0 && <img src={figurBild('w', 'p')} alt="" className="size-full" />}
              {t.anzahl > 0 && <span className="absolute top-1 right-1.5 text-[14px] leading-4 font-semibold tabular-nums">{t.anzahl}</span>}
            </span>
            <span aria-hidden="true" className={`mt-1.5 block text-center text-[14px] ${istHeute ? 'font-semibold text-text' : 'text-leise'}`}>{istHeute ? 'Heute' : t.datum.toLocaleDateString('de-DE', { weekday: 'short' })}</span>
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
      <dl className="flex gap-10">
        {([['Gewonnen', 'sieg'], ['Remis', 'remis'], ['Verloren', 'niederlage']] as const).map(([name, e]) => (
          <div key={e} className="flex flex-col-reverse">
            <dt className="text-[15px] text-leise">{name}</dt>
            <dd className="font-titel text-[32px] leading-9 font-semibold tabular-nums">{zahl(e)}</dd>
          </div>
        ))}
      </dl>
      {werte.length > 0 && (
        <Karte className="mt-4 px-4 pt-3.5 pb-3.5">
          <p className="text-[15px] text-leise">{punkt === null ? (werte.length > 1 ? 'Genauigkeit im Schnitt' : 'Genauigkeit') : text(punkt)}</p>
          <p className="font-titel text-[36px] leading-10 font-semibold tabular-nums">{Math.round(punkt === null ? mittel : werte[punkt])} %</p>
          {werte.length > 1 && <div className="mt-3"><Kurve werte={werte} gewaehlt={punkt} onWahl={setPunkt} name="Genauigkeit deiner analysierten Partien" einheit={(w) => `${Math.round(w)} Prozent`} titel={text} hoehe={104} /></div>}
        </Karte>
      )}
      <Liste className="mt-3">
        {partien.slice(0, 3).map((p) => <PartieZeile key={p.id} p={p} />)}
        {partien.length > 3 && <Zeile icon={History} titel="Alle Partien" wert={partien.length} zu="/fortschritt/partien" />}
      </Liste>
    </>
  )
}

export function AllePartien() {
  const partien = usePartien()
  return (
    <Unterseite titel="Deine Partien" ziel="/fortschritt">
      {partien?.length === 0 && (
        <Leer figuren={[{ s: 1, z: 0, farbe: 'b', art: 'k' }, { s: 1, z: 2, farbe: 'w', art: 'k' }, { s: 3, z: 0, farbe: 'w', art: 'r' }]} weg={[[2, 0], [1, 0]]} titel="Noch keine Partie" knopf="Neue Partie" zu="/partie/neu">
          <p>Hier findest du jede beendete Partie wieder. Stockfish zeigt dir dann, wo sie sich entschieden hat.</p>
        </Leer>
      )}
      {partien && partien.length > 0 && <Liste className="mt-1">{partien.map((p) => <PartieZeile key={p.id} p={p} />)}</Liste>}
    </Unterseite>
  )
}
