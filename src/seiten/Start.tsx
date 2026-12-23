import { useEffect, useMemo, useState } from 'react'
import { Cpu, Flame, GraduationCap, Sparkles, Swords, Timer } from 'lucide-react'
import { Karte, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite } from '../bausteine/Rahmen'
import { stufeZu } from '../engine/stufen'
import { naechsteUebung, tagesSerie, themenStand } from '../fortschritt/statistik'
import { LEKTIONEN } from '../lektionen/daten'
import { gehe } from '../navigation'
import { stellungAus } from '../partie/steuerung'
import { usePartie } from '../partie/laufend'
import { useAktivitaeten, useGesehen } from '../speicher/aktivitaeten'
import { aendere, useEinstellung } from '../speicher/einstellungen'
import { partienLesen, type GespeichertePartie } from '../speicher/partien'
import { PLAENE } from '../strategie/plaene'
import { naechsterPlan } from '../strategie/training'
import { amZugText, aufgabeDesTages, aufgabenStellung, loeserFarbe } from '../taktik/aufgaben'
import { useAufgaben } from '../taktik/nutzung'
import { TAGES_ICON, THEMA_ICON } from '../taktik/symbole'
import { THEMEN, THEMEN_GRUPPEN, type Thema } from '../taktik/themen'
import { BrettZeile } from './BrettZeile'
import { PartieZeile } from './PartieZeile'

export function Start() {
  const laufend = usePartie()
  const aktivitaeten = useAktivitaeten()
  const gesehen = useGesehen()
  const geloest = useEinstellung('lektionen')
  const { alle } = useAufgaben()
  const [heute] = useState(() => new Date())
  const [partien, setPartien] = useState<GespeichertePartie[]>([])
  useEffect(() => {
    let da = true
    void partienLesen().then((p) => da && setPartien(p.slice(0, 3)))
    return () => { da = false }
  }, [])

  const serie = useMemo(() => tagesSerie(aktivitaeten, heute), [aktivitaeten, heute])
  const tag = useMemo(() => (alle ? aufgabeDesTages(alle, heute) : null), [alle, heute])
  const tagesStellung = tag && aufgabenStellung(tag)
  const uebung = useMemo(() => naechsteUebung(themenStand(aktivitaeten), THEMEN_GRUPPEN.flatMap((g) => g.themen)), [aktivitaeten])
  const thema = uebung.thema as Thema
  const plan = useMemo(() => naechsterPlan(aktivitaeten), [aktivitaeten])
  const lektion = LEKTIONEN.find((l) => l.aufgaben.some((_, i) => !geloest.includes(`${l.id}:${i}`)))
  const offen = laufend && !laufend.ende ? laufend : null
  const letzterZug = offen?.zuege.at(-1)

  return (
    <TabSeite
      titel="Zentrum"
      neben={serie > 0 && (
        <span className="flex items-center gap-1.5 text-[15px] text-leise">
          <Flame aria-hidden="true" className="size-5 text-orange" fill="currentColor" strokeWidth={1.5} />
          {serie} {serie === 1 ? 'Tag' : 'Tage'} in Folge
        </span>
      )}
    >
      {offen && (
        <div className="mb-3">
          <BrettZeile
            zu="/partie"
            fen={stellungAus(offen.zuege).fen()}
            unten={offen.farbe}
            letzter={letzterZug ?? null}
            titel="Partie fortsetzen"
            grosserText
            text={`Gegen Stockfish, Stufe ${offen.stufe} (${stufeZu(offen.stufe).name})`}
            icon={Swords}
            iconFarbe="var(--color-orange)"
            fuss={(offen.zuege.length % 2 === 0 ? 'w' : 'b') === offen.farbe ? 'Du bist am Zug' : 'Stockfish ist am Zug'}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => gehe('/partie/neu')}
        className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-[13px] bg-orange text-[17px] font-semibold text-auf-orange transition hover:brightness-108 active:brightness-90"
      >
        <Swords aria-hidden="true" className="size-[22px]" strokeWidth={2.2} />
        Neue Partie
      </button>

      <CoachEinrichten />

      <Ueberschrift>Heute üben</Ueberschrift>
      {tag && tagesStellung && (
        <BrettZeile zu="/aufgaben/tag" fen={tagesStellung.fen} unten={loeserFarbe(tag)} letzter={tagesStellung.letzter} titel="Aufgabe des Tages" grosserText text={gesehen.has(tag.id) ? 'Heute schon erledigt. Morgen gibt es eine neue.' : 'Jeden Tag eine neue Stellung aus einer echten Partie.'} icon={TAGES_ICON} iconFarbe="#a86d22" fuss={gesehen.has(tag.id) ? 'Schon gelöst' : amZugText(loeserFarbe(tag))} />
      )}
      <Karte className="mt-3">
        {lektion ? (
          <Zeile icon={GraduationCap} titel={lektion.titel} text={`Lektion ${lektion.id} von ${LEKTIONEN.length}, ${lektion.kapitel}`} zu={`/lernen/${lektion.id}`} />
        ) : (
          <Zeile icon={GraduationCap} titel="Alle Lektionen geschafft" text="Wiederhole, was du auffrischen willst." zu="/lernen" />
        )}
        <Zeile
          icon={THEMA_ICON[thema]}
          titel={THEMEN[thema].name}
          text={uebung.grund === 'schwach' && uebung.stand ? `Dein schwächstes Thema: ${uebung.stand.richtig} von ${uebung.stand.gesamt} gelöst` : uebung.grund === 'neu' ? 'Dieses Thema hast du noch nicht geübt.' : THEMEN.mix.text}
          zu={`/aufgaben/t/${thema}`}
        />
        <Zeile icon={PLAENE[plan].icon} titel={PLAENE[plan].name} text={`Strategie: ${PLAENE[plan].text}`} zu={`/aufgaben/plan/${plan}`} />
        <Zeile icon={Timer} titel="Aufgaben-Sturm" text="3 Minuten, so viele Aufgaben wie möglich" zu="/aufgaben/sturm" />
      </Karte>

      {partien.length > 0 && (
        <>
          <Ueberschrift neben={<a href="#/fortschritt/partien" className="text-[15px] text-orange">Alle</a>}>Letzte Partien</Ueberschrift>
          <Karte>{partien.map((p) => <PartieZeile key={p.id} p={p} />)}</Karte>
        </>
      )}
    </TabSeite>
  )
}

/** Zwei Dinge machen den Coach deutlich besser, brauchen aber eine Entscheidung. Danach verschwindet die Karte. */
function CoachEinrichten() {
  const ki = useEinstellung('ki')
  const { netz } = useEinstellung('engine')
  if (ki.hinweisWeg || (ki.schluessel && netz === 'voll')) return null
  return (
    <>
      <Ueberschrift neben={<button type="button" className="-my-2 min-h-10 text-[15px] text-leise" onClick={() => aendere('ki', { hinweisWeg: true })}>Ausblenden</button>}>Coach verbessern</Ueberschrift>
      <Karte>
        {!ki.schluessel && <Zeile icon={Sparkles} titel="Erklärungen von Claude" text="Ausführlicher und passend zu deinem Zug. Du brauchst einen API-Schlüssel." zu="/mehr/ki" />}
        {netz === 'lite' && <Zeile icon={Cpu} titel="Stockfish mit großem Netz" text="Beurteilt schwierige Stellungen genauer. Einmal 95 MB laden." zu="/mehr/stockfish" />}
      </Karte>
    </>
  )
}
