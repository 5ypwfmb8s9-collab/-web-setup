import { useEffect, useMemo, useState } from 'react'
import type { Color, PieceSymbol } from 'chess.js'
import { BookOpen, CalendarDays, Cpu, Flag, Flame, Repeat, Route, Swords, Timer } from 'lucide-react'
import { useHeute } from '../fortschritt/heute'
import { Liste, Ueberschrift, Zeile } from '../bausteine/Liste'
import { TabSeite } from '../bausteine/Rahmen'
import { aktuellesLevel } from '../level/stand'
import { planVon, WELTEN } from '../level/welten'
import { SpeicherWarnung } from '../bausteine/SpeicherWarnung'
import { Tagesbauer } from '../bausteine/Tagesbauer'
import { figurBild } from '../brett/figuren'
import { KURSE, LINIEN } from '../eroeffnung/kurse'
import { ausKursen } from '../eroeffnung/lernstand'
import { faellige } from '../fehler/gedaechtnis'
import { naechsteUebung, tagesSerie, themenStand, uebungenProTag } from '../fortschritt/statistik'
import { LEKTIONEN } from '../lektionen/daten'
import { gehe } from '../navigation'
import { usePartie } from '../partie/laufend'
import { useAktivitaeten, useGesehen } from '../speicher/aktivitaeten'
import { aendere, useEinstellung } from '../speicher/einstellungen'
import { partienLesen, type GespeichertePartie } from '../speicher/partien'
import { PLAENE } from '../strategie/plaene'
import { naechsterPlan } from '../strategie/training'
import { amZugText, aufgabeDesTages, loeserFarbe } from '../taktik/aufgaben'
import { useAufgaben } from '../taktik/nutzung'
import { LERNFOLGE, THEMEN, type Thema } from '../taktik/themen'

/** Die jüngste Partie vom letzten Besuch der Seite. So springt die Liste beim Zurückkommen nicht. */
let bekannt: GespeichertePartie | null = null

export function Start() {
  const laufend = usePartie()
  const aktivitaeten = useAktivitaeten()
  const gesehen = useGesehen()
  const geloest = useEinstellung('lektionen')
  const { rekord } = useEinstellung('sturm')
  const { alle } = useAufgaben()
  const heute = useHeute()
  const [letzte, setLetzte] = useState(bekannt)
  useEffect(() => {
    let da = true
    void partienLesen().then((p) => {
      bekannt = p[0] ?? null
      if (da) setLetzte(bekannt)
    })
    return () => { da = false }
  }, [])

  const serie = useMemo(() => tagesSerie(aktivitaeten, heute), [aktivitaeten, heute])
  const uebungen = useMemo(() => uebungenProTag(aktivitaeten, heute, 1)[0].anzahl, [aktivitaeten, heute])
  const tag = useMemo(() => (alle ? aufgabeDesTages(alle, heute) : null), [alle, heute])
  const uebung = useMemo(() => naechsteUebung(themenStand(aktivitaeten), LERNFOLGE), [aktivitaeten])
  const thema = uebung.thema as Thema
  const plan = useMemo(() => naechsterPlan(aktivitaeten), [aktivitaeten])
  const lektion = LEKTIONEN.find((l) => l.aufgaben.some((_, i) => !geloest.includes(`${l.id}:${i}`)))
  const eigene = faellige(useEinstellung('eigeneFehler'), heute).length
  const varianten = ausKursen(useEinstellung('eroeffnungen')).length
  const offen = laufend && !laufend.ende ? laufend : null
  const levelStand = useEinstellung('level')
  const level = aktuellesLevel(levelStand)
  const sterne = Object.values(levelStand).reduce((a, b) => a + b, 0)

  return (
    <TabSeite titel="Zentrum" weit neben={serie > 0 && (
      <span className="flex items-center gap-1.5 text-[16px] text-leise">
        <Flame aria-hidden="true" className={`size-[19px] ${uebungen > 0 ? 'text-weg' : 'text-matt'}`} fill={uebungen > 0 ? 'currentColor' : 'none'} strokeWidth={1.9} />
        {serie} {serie === 1 ? 'Tag' : 'Tage'} in Folge
      </span>
    )}>
      <SpeicherWarnung />
      <div className="breit:grid breit:grid-cols-[min(44%,500px)_minmax(0,1fr)] breit:items-start breit:gap-7 lg:gap-11">
        <div>
          <Tagesbauer uebungen={uebungen} />
          {/* Die vier Felder in der Mitte des Bretts, hell und dunkel wie d5, e5, d4 und e4. */}
          <div className="-mx-4 grid grid-cols-2 breit:mx-0">
            <Mittelfeld zu="/partie/neu" titel="Spielen" text="Neue Partie gegen Stockfish" farbe="b" figur="k" hell />
            <Mittelfeld zu={`/aufgaben/t/${thema}`} titel="Taktik" text={uebung.stand ? `${THEMEN[thema].name}, ${uebung.stand.richtig} von ${uebung.stand.gesamt} gelöst` : THEMEN[thema].name} farbe="w" figur="n" />
            <Mittelfeld zu={`/aufgaben/plan/${plan}`} titel="Strategie" text={PLAENE[plan].name} farbe="w" figur="b" />
            <Mittelfeld zu={lektion ? `/lernen/${lektion.id}` : '/lernen'} titel="Lernen" text={lektion ? `Lektion ${lektion.id}: ${lektion.titel}` : 'Alle Lektionen geschafft'} farbe="b" figur="p" hell />
          </div>
        </div>

        <div className="breit:-mt-8">
          <Ueberschrift>{offen || letzte ? 'Weitermachen' : 'Für heute'}</Ueberschrift>
          <Liste>
            {offen && (
              <Zeile
                icon={Swords}
                titel={`Partie gegen Stufe ${offen.stufe}`}
                text={`Zug ${Math.floor(offen.zuege.length / 2) + 1}, ${(offen.zuege.length % 2 === 0 ? 'w' : 'b') === offen.farbe ? 'du bist am Zug' : 'Stockfish ist am Zug'}`}
                aktion="Fortsetzen"
                zu="/partie"
              />
            )}
            <Zeile icon={Route} titel={`Level ${level}`} text={`${WELTEN[planVon(level).welt].name}, ${sterne > 0 ? `${sterne} ${sterne === 1 ? 'Stern' : 'Sterne'} gesammelt` : 'hier beginnt dein Weg'}`} aktion={sterne > 0 ? 'Weiter' : 'Starten'} zu="/level" />
            {eigene > 0 && <Zeile icon={Repeat} titel="Meine Fehler" text={eigene === 1 ? 'Eine Stellung aus deinen Partien steht an' : `${eigene} Stellungen aus deinen Partien stehen an`} aktion="Üben" zu="/aufgaben/meine/ueben" />}
            <Zeile icon={CalendarDays} titel="Aufgabe des Tages" text={!tag ? 'Jeden Tag eine andere' : gesehen.has(tag.id) ? 'Schon versucht, morgen kommt eine neue' : amZugText(loeserFarbe(tag))} aktion={tag && gesehen.has(tag.id) ? 'Ansehen' : 'Lösen'} zu="/aufgaben/tag" />
            <Zeile icon={BookOpen} titel="Eröffnungen" text={varianten > 0 ? `${varianten} von ${LINIEN} Varianten gelernt` : `${KURSE.length} Eröffnungen, Zug für Zug erklärt`} aktion="Lernen" zu="/lernen/eroeffnungen" />
            {letzte && <LetztePartie p={letzte} />}
            <Zeile icon={Timer} titel="Aufgaben-Sturm" text={rekord > 0 ? `3 Minuten, dein Rekord liegt bei ${rekord}` : '3 Minuten, so viele Aufgaben wie möglich'} aktion="Starten" zu="/aufgaben/sturm" />
          </Liste>
          <CoachEinrichten />
        </div>
      </div>
    </TabSeite>
  )
}

/** Eines der vier großen Felder auf der Startseite. */
function Mittelfeld({ zu, titel, text, farbe, figur, hell }: { zu: string; titel: string; text: string; farbe: Color; figur: PieceSymbol; hell?: boolean }) {
  return (
    <a
      href={`#${zu}`}
      onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); gehe(zu) } }}
      className={`group @container relative flex aspect-square flex-col justify-end overflow-hidden p-4 text-tinte transition-[filter] hover:brightness-105 active:brightness-93 focus-visible:z-1 ${hell ? 'bg-hell' : 'bg-dunkel'}`}
    >
      <img src={figurBild(farbe, figur)} alt="" className="absolute top-[6%] right-[5%] w-[min(60%,100cqw-100px)] @max-[130px]:w-[46px] transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transform-none" />
      <span className="font-titel text-[26px] leading-[30px] font-semibold">{titel}</span>
      <span className="mt-0.5 line-clamp-2 min-h-[38px] text-[15px] leading-[19px] @max-[130px]:line-clamp-1 @max-[130px]:min-h-0">{text}</span>
    </a>
  )
}

/** Die jüngste beendete Partie, mit dem, was sich daraus lernen lässt. */
function LetztePartie({ p }: { p: GespeichertePartie }) {
  const ergebnis = p.ergebnis ? { sieg: 'Gewonnen', niederlage: 'Verloren', remis: 'Remis' }[p.ergebnis] : 'Beendet'
  const fehler = p.auswertung?.fehler.length
  return (
    <Zeile
      icon={Flag}
      titel="Letzte Partie"
      text={fehler === undefined ? `${ergebnis}, noch nicht ausgewertet` : fehler === 0 ? `${ergebnis}, ohne groben Fehler` : `${ergebnis}, ${fehler} Fehler zum Üben`}
      aktion={fehler === undefined ? 'Auswerten' : 'Ansehen'}
      zu={`/analyse/${p.id}`}
    />
  )
}

/** Das große Netz macht den Coach genauer und kostet nichts, braucht aber Speicher. Danach verschwindet der Abschnitt. */
function CoachEinrichten() {
  const ki = useEinstellung('ki')
  const { netz } = useEinstellung('engine')
  if (ki.hinweisWeg || netz === 'voll') return null
  return (
    <>
      <Ueberschrift neben={<button type="button" className="-my-2 min-h-10 text-[15.5px] text-leise hover:text-text" onClick={() => aendere('ki', { hinweisWeg: true })}>Ausblenden</button>}>Den Coach verbessern</Ueberschrift>
      <Liste>
        <Zeile icon={Cpu} titel="Großes Netz für Stockfish" text="Kostenlos, beurteilt schwierige Stellungen genauer, 95 MB" zu="/mehr/stockfish" />
      </Liste>
    </>
  )
}
