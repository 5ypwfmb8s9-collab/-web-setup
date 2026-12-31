import { useMemo, useState } from 'react'
import { GraduationCap, History, Repeat, Settings } from 'lucide-react'
import { useHeute } from '../fortschritt/heute'
import { Kurve } from '../bausteine/Kurve'
import { Leer } from '../bausteine/Leer'
import { Karte, Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite, Unterseite } from '../bausteine/Rahmen'
import { SpeicherWarnung } from '../bausteine/SpeicherWarnung'
import { Verweis } from '../bausteine/Verweis'
import { figurBild } from '../brett/figuren'
import { faellige } from '../fehler/gedaechtnis'
import { tagName } from '../fortschritt/datum'
import { naechsteUebung, naechsterSchritt, tagVon, tagesSerie, themenStand, uebungenProTag, type Schritt } from '../fortschritt/statistik'
import { LEKTIONEN, kennungVon } from '../lektionen/daten'
import { useAktivitaeten } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { useElo, usePartien } from '../partie/gespeichert'
import type { GespeichertePartie } from '../speicher/partien'
import { THEMA_ICON } from '../taktik/symbole'
import { LERNFOLGE, THEMEN, type Thema } from '../taktik/themen'
import { Aufstellung } from './Aufstellung'
import { PartieZeile } from './PartieZeile'

export function Fortschritt() {
  const aktivitaeten = useAktivitaeten()
  const taktik = useEinstellung('taktikWertung')
  const geloest = useEinstellung('lektionen')
  const partien = usePartien()
  const { zu, schnitt } = useElo(partien)
  const heute = useHeute()
  const serie = tagesSerie(aktivitaeten, heute)
  const heuteGeuebt = aktivitaeten.some((a) => tagVon(a.zeit) === tagVon(heute))
  const tage = uebungenProTag(aktivitaeten, heute)
  const stand = useMemo(() => themenStand(aktivitaeten), [aktivitaeten])
  const eigene = faellige(useEinstellung('eigeneFehler'), heute).length
  const lektion = LEKTIONEN.find((l) => !l.aufgaben.every((_, i) => geloest.includes(kennungVon(l, i))))
  const schritt = naechsterSchritt(eigene, naechsteUebung(stand, LERNFOLGE), lektion?.id ?? null)

  return (
    <TabSeite titel="Profil" neben={(
      <Verweis zu="/mehr" aria-label="Einstellungen" className="-my-1 -mr-2 flex size-11 items-center justify-center self-center rounded-full transition-colors hover:bg-karte active:bg-karte-hoch breit:hidden">
        <Settings aria-hidden="true" className="size-[25px]" strokeWidth={1.9} />
      </Verweis>
    )}>
      <SpeicherWarnung />
      <div className="-mx-4 grid grid-cols-2 breit:mx-0">
        <Zahlfeld name="Elo in Partien" zahl={schnitt} leer={partien === null ? '' : partien.length > 0 ? 'Noch offen' : 'Spiel eine Partie'} zu={partien?.length ? '/fortschritt/partien' : '/partie/neu'} />
        <Zahlfeld name="Wertung in Aufgaben" zahl={taktik.anzahl > 0 ? taktik.wertung : null} leer="Löse eine Aufgabe" zu={taktik.anzahl > 0 ? '/aufgaben/uebersicht' : '/aufgaben/t/mix'} hell />
      </div>

      <h2 className="mt-7 text-[21px] leading-[26px] font-semibold">{serie === 0 ? 'Noch keine Serie' : `${serie} ${serie === 1 ? 'Tag' : 'Tage'} in Folge`}</h2>
      <p className="mt-0.5 text-[16px] leading-[22px] text-leise">{heuteGeuebt ? 'Für heute ist die Serie sicher.' : serie > 0 ? 'Übe heute, damit die Serie weitergeht.' : 'Löse eine Aufgabe, dann beginnt deine Serie.'}</p>
      <Woche tage={tage} heute={heute} />

      <Aufstellung />

      <Ueberschrift>Dein nächster Schritt</Ueberschrift>
      <Liste>
        <SchrittZeile s={schritt} neu={geloest.length === 0} />
      </Liste>

      {partien && partien.length > 0 && (
        <>
          <Ueberschrift>Deine Partien</Ueberschrift>
          <Liste>
            {partien.slice(0, 3).map((p) => <PartieZeile key={p.id} p={p} elo={zu.get(p.id)} />)}
            <Zeile icon={History} titel="Alle Partien" wert={partien.length} zu="/fortschritt/partien" />
          </Liste>
        </>
      )}
    </TabSeite>
  )
}

/** Eines der beiden großen Felder oben: deine Stärke in einer Zahl. */
function Zahlfeld({ name, zahl, leer, zu, hell }: { name: string; zahl: number | null; leer: string; zu: string; hell?: boolean }) {
  return (
    <Verweis zu={zu} className={`flex min-h-[112px] flex-col justify-end px-4 pt-3 pb-3.5 text-tinte transition-[filter] hover:brightness-105 active:brightness-93 focus-visible:z-1 ${hell ? 'bg-hell' : 'bg-dunkel'}`}>
      {zahl !== null ? <span className="font-titel text-[46px] leading-[50px] font-semibold tabular-nums">{zahl}</span> : <span className="min-h-6 text-[18px] leading-6 font-semibold">{leer}</span>}
      <span className="text-[15px] leading-[19px]">{name}</span>
    </Verweis>
  )
}

function SchrittZeile({ s, neu }: { s: Schritt; neu: boolean }) {
  if (s.art === 'fehler') return <Zeile icon={Repeat} titel="Meine Fehler üben" text={s.anzahl === 1 ? 'Heute steht eine Stellung an' : `Heute stehen ${s.anzahl} Stellungen an`} zu="/aufgaben/meine/ueben" />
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
      text={grund === 'schwach' && stand ? `Dein schwächstes Thema: ${stand.richtig} von ${stand.gesamt} gelöst` : grund === 'neu' ? 'Dazu hast du noch keine Aufgabe gelöst' : 'Alle Themen sitzen, bleib in Form'}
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

/** Wie die Partien ausgingen und wie sich deine Elo entwickelt. */
function Bilanz({ partien, zu, schnitt }: { partien: GespeichertePartie[] } & ReturnType<typeof useElo>) {
  const heute = useHeute()
  const [punkt, setPunkt] = useState<number | null>(null)
  const zahl = (e: GespeichertePartie['ergebnis']) => partien.filter((p) => p.ergebnis === e).length
  // Wo der Coach viel geholfen hat, sagt die Zahl wenig über dich. Solche Partien fehlen in der Kurve.
  const gewertet = partien.filter((p) => zu.get(p.id)?.mitHilfe === false).slice(0, 30).reverse()
  const werte = gewertet.map((p) => zu.get(p.id)!.elo)
  const text = (i: number) => `Gegen ${gewertet[i].stufe}, ${tagName(gewertet[i].datum, heute)}`
  return (
    <>
      {werte.length > 0 && (
        <Karte className="mb-5 px-4 pt-3.5 pb-3.5">
          <p className="text-[15px] text-leise">{punkt === null ? (werte.length > 1 ? 'Deine Elo im Schnitt' : 'Deine Elo') : text(punkt)}</p>
          <p className="font-titel text-[46px] leading-[50px] font-semibold tabular-nums">{punkt === null ? schnitt : werte[punkt]}</p>
          {werte.length > 1 && <div className="mt-3"><Kurve werte={werte} gewaehlt={punkt} onWahl={setPunkt} name="Elo deiner Partien" einheit={(w) => `Elo ${w}`} titel={text} hoehe={104} /></div>}
        </Karte>
      )}
      <dl className="flex gap-10">
        {([['Gewonnen', 'sieg'], ['Remis', 'remis'], ['Verloren', 'niederlage']] as const).map(([name, e]) => (
          <div key={e} className="flex flex-col-reverse">
            <dt className="text-[15px] text-leise">{name}</dt>
            <dd className="font-titel text-[30px] leading-9 font-semibold tabular-nums">{zahl(e)}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

export function AllePartien() {
  const partien = usePartien()
  const elo = useElo(partien)
  return (
    <Unterseite titel="Deine Partien" ziel="/fortschritt">
      {partien?.length === 0 && (
        <Leer figuren={[{ s: 1, z: 0, farbe: 'b', art: 'k' }, { s: 1, z: 2, farbe: 'w', art: 'k' }, { s: 3, z: 0, farbe: 'w', art: 'r' }]} weg={[[2, 0], [1, 0]]} titel="Noch keine Partie" knopf="Neue Partie" zu="/partie/neu">
          <p>Hier findest du jede beendete Partie wieder. Stockfish zeigt dir dann, wo sie sich entschieden hat.</p>
        </Leer>
      )}
      {partien && partien.length > 0 && (
        <>
          <Bilanz partien={partien} {...elo} />
          <Liste className="mt-6">{partien.map((p) => <PartieZeile key={p.id} p={p} elo={elo.zu.get(p.id)} />)}</Liste>
        </>
      )}
    </Unterseite>
  )
}
