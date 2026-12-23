import { useMemo, useState } from 'react'
import { BookOpen, ChartNoAxesColumn, History, Repeat, Timer } from 'lucide-react'
import { useHeute } from '../fortschritt/heute'
import { Knopf, Reiter } from '../bausteine/Bedienung'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite } from '../bausteine/Rahmen'
import { MiniBrett } from '../brett/MiniBrett'
import { faellige } from '../fehler/gedaechtnis'
import { themenStand } from '../fortschritt/statistik'
import { gehe } from '../navigation'
import { useAktivitaeten, useGesehen } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { usePlanaufgaben } from '../strategie/nutzung'
import { MIX, PLAENE, PLAN_GRUPPEN } from '../strategie/plaene'
import { planStand } from '../strategie/training'
import { amZugText, aufgabeDesTages, aufgabenStellung, loeserFarbe, type Raetsel } from '../taktik/aufgaben'
import { useAufgaben } from '../taktik/nutzung'
import { THEMA_ICON } from '../taktik/symbole'
import { THEMEN, THEMEN_GRUPPEN, type Thema } from '../taktik/themen'

/** Zwei Bereiche: Taktik (Kombinationen) und Strategie (Pläne). */
export function AufgabenListe({ bereich = 'taktik' }: { bereich?: 'taktik' | 'strategie' }) {
  const { wertung } = useEinstellung('taktikWertung')
  return (
    <TabSeite titel="Aufgaben" neben={bereich === 'taktik' && <span className="text-[16px] text-leise">Wertung <b className="ml-1 text-[18px] font-semibold text-text tabular-nums">{wertung}</b></span>}>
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
  const gesehen = useGesehen()
  const eigeneAufgaben = useMemo(() => alle?.filter((r) => r.eigen) ?? [], [alle])
  const lichess = (alle?.length ?? 0) - eigeneAufgaben.length
  const aktivitaeten = useAktivitaeten()
  const stand = useMemo(() => new Map(themenStand(aktivitaeten).map((s) => [s.thema, s])), [aktivitaeten])
  const zeile = (t: Thema) => {
    const s = stand.get(t)
    return <Zeile key={t} icon={THEMA_ICON[t]} titel={THEMEN[t].name} text={THEMEN[t].text} wert={s && <span aria-label={`${s.richtig} von ${s.gesamt} gelöst`}>{s.richtig}/{s.gesamt}</span>} zu={`/aufgaben/t/${t}`} />
  }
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
        <Zeile icon={Repeat} titel="Meine Fehler" text={eigene.length === 0 ? 'Aufgaben aus deinen eigenen Partien' : offen === 0 ? 'Für heute alles geübt' : 'Stellungen aus deinen Partien, die heute anstehen'} wert={offen > 0 ? <span aria-label={`${offen} offen`}>{offen}</span> : undefined} zu="/aufgaben/meine" />
        <Zeile icon={THEMA_ICON.mix} titel={THEMEN.mix.name} text={alle ? `${lichess.toLocaleString('de-DE')} Aufgaben, passend zu deiner Wertung. Du weißt vorher nicht, welches Motiv kommt.` : THEMEN.mix.text} zu="/aufgaben/t/mix" />
        <Zeile icon={BookOpen} titel="Taktik nach Eröffnung" text="Aufgaben aus Partien, die mit deiner Eröffnung begonnen haben" zu="/aufgaben/eroeffnungen" />
        {eigeneAufgaben.length > 0 && <Zeile icon={THEMA_ICON.eigen} titel={THEMEN.eigen.name} text={THEMEN.eigen.text} wert={<span aria-label={`${eigeneAufgaben.filter((r) => gesehen.has(r.id)).length} von ${eigeneAufgaben.length} gesehen`}>{eigeneAufgaben.filter((r) => gesehen.has(r.id)).length}/{eigeneAufgaben.length}</span>} zu="/aufgaben/t/eigen" />}
        <Zeile icon={Timer} titel="Aufgaben-Sturm" text="Löse in 3 Minuten so viele Aufgaben wie möglich" zu="/aufgaben/sturm" wert={rekord > 0 ? <span aria-label={`Rekord ${rekord}`}>{rekord}</span> : undefined} />
        <Zeile icon={ChartNoAxesColumn} titel="Aufgabenübersicht" text="Deine Wertung, Stärken und Schwächen" zu="/aufgaben/uebersicht" />
        <Zeile icon={History} titel="Aufgabenverlauf" text="Sieh dir deine letzten Versuche noch einmal an" zu="/aufgaben/verlauf" />
      </Liste>
      {alle && THEMEN_GRUPPEN.map((g) => (
        <section key={g.titel}>
          <Ueberschrift>{g.titel}</Ueberschrift>
          <Liste>{g.themen.map(zeile)}</Liste>
        </section>
      ))}
    </>
  )
}

/** Eine Stellung für heute, für alle dieselbe. Das Brett steht am Rand wie die Felder der Listen darunter. */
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

function TagesAufgabe({ alle }: { alle: Raetsel[] }) {
  const gesehen = useGesehen()
  const heute = useHeute()
  const r = useMemo(() => aufgabeDesTages(alle, heute), [alle, heute])
  if (!r) return null
  const s = aufgabenStellung(r)
  const fertig = gesehen.has(r.id)
  return (
    <a
      href="#/aufgaben/tag"
      onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe('/aufgaben/tag') } }}
      className="-mx-4 mt-5 flex items-stretch bg-karte transition-colors hover:bg-karte-hoch breit:mx-0"
    >
      <MiniBrett fen={s.fen} unten={loeserFarbe(r)} letzter={s.letzter} className="w-[47%] max-w-[250px] shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col p-4">
        <span className="font-titel text-[21px] leading-[25px] font-semibold">Aufgabe des Tages</span>
        <span className="mt-1.5 text-[15.5px] leading-[20px] text-leise">{amZugText(loeserFarbe(r))}. Finde den besten Zug.</span>
        <span className="mt-auto pt-3 text-[16px] font-medium text-weg">{fertig ? 'Noch einmal ansehen' : 'Jetzt lösen'}</span>
        {fertig && <span className="text-[14px] text-leise">Morgen kommt eine neue.</span>}
      </span>
    </a>
  )
}

function Strategie() {
  const { alle } = usePlanaufgaben()
  const stand = planStand(useAktivitaeten())
  return (
    <>
      <p className="mt-4 mb-4 text-[16px] leading-[22px] text-leise">Ruhige Stellungen aus echten Partien. Du erkennst den Plan, findest einen Zug dazu und siehst dann, wie Stockfish weiterspielt.</p>
      <Liste><Zeile icon={MIX.icon} titel={MIX.name} text={MIX.text} zu="/aufgaben/plan/mix" /></Liste>
      {PLAN_GRUPPEN.map((g) => (
        <section key={g.titel}>
          <Ueberschrift>{g.titel}</Ueberschrift>
          <Liste>
            {g.arten.map((art) => {
              const gesamt = alle?.filter((a) => a.art === art).length ?? 0
              const geschafft = stand.get(art)!.geschafft.size
              return <Zeile key={art} icon={PLAENE[art].icon} titel={PLAENE[art].name} text={PLAENE[art].text} wert={gesamt > 0 ? <span aria-label={`${geschafft} von ${gesamt} geschafft`}>{geschafft}/{gesamt}</span> : undefined} zu={`/aufgaben/plan/${art}`} />
            })}
          </Liste>
        </section>
      ))}
    </>
  )
}
