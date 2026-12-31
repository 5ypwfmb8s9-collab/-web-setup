import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Chess, type Move } from 'chess.js'
import { BookOpen, ChevronDown, CircleCheck, CircleX, Eye, Lightbulb, Pencil, RotateCcw, SkipForward } from 'lucide-react'
import { Blatt, Knopf } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { Raster, Rasterfeld, Ueberschrift } from '../bausteine/Liste'
import { BrettSeite, Kopf, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett, type Pfeil } from '../brett/Brett'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { absicht as absichtZu, stellungFuerDrohung } from '../coach/bester'
import { niveauAusWertung } from '../coach/niveau'
import { textZumZug } from '../coach/texte'
import { spieleUci, zugInWorten } from '../game/notation'
import { planAuftrag } from '../ki/auftrag'
import { useKiText } from '../ki/useKiText'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { gehe, leiteWeiter, useOrt, zurueck } from '../navigation'
import { ideenAus } from '../partie/ideen'
import { Antworten } from '../partie/LernFrage'
import { PlanTafel } from '../partie/PlanTafel'
import { warumUnerlaubt } from '../partie/regeln'
import { useVorschau } from '../partie/vorschau'
import { merkeAktivitaet, useAktivitaeten } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { useNiveau } from '../speicher/niveau'
import { MIX, PLAENE, PLAN_GRUPPEN, istPlanArt, type PlanArt } from '../strategie/plaene'
import { SPIELRAUM, bekannterZug, dientZiel, naechstePlanaufgabe, planfrageZu, vorzugVon, zugtipps, type Planaufgabe, type Planfrage } from '../strategie/training'
import { usePlanaufgaben } from '../strategie/nutzung'
import { beurteileVersuch, bereiteVor, verwerfeVorbereitung } from '../taktik/widerlegung'
import { spiele, spieleZug } from '../ton/ton'
import { HeuteReihe } from './HeuteReihe'

const GEGNERZUG_MS = 650
const FALSCH_MS = 1000

type Wahl = PlanArt | 'mix'

/** Findet zur Adresse die Stellung: /aufgaben/plan/<Art oder mix>/<Kennung>. */
export function StrategieSeite() {
  const ort = useOrt()
  const [, , a, id] = ort.teile
  const { alle, fehler, erneut } = usePlanaufgaben()
  const aktivitaeten = useAktivitaeten()
  const [runde, setRunde] = useState(0)
  const wahl: Wahl = istPlanArt(a) ? a : 'mix'
  const aufgabe = alle?.find((x) => x.id === id) ?? null
  const frage = useMemo(() => aufgabe && planfrageZu(aufgabe), [aufgabe])
  const naechste = !alle || frage ? null : naechstePlanaufgabe(alle, wahl, aktivitaeten, aufgabe?.id)?.id
  useEffect(() => {
    if (naechste) leiteWeiter(ort, `/aufgaben/plan/${wahl}/${naechste}`)
  }, [naechste, ort, wahl])

  if (aufgabe && frage && alle) return <Training key={`${aufgabe.id}:${runde}`} a={aufgabe} frage={frage} alle={alle} wahl={wahl} onNochmal={() => setRunde((n) => n + 1)} />
  return (
    <main className="fixed inset-0 bg-grund pt-[var(--oben)]">
      <Kopf titel="Strategie" ziel="/aufgaben/strategie" />
      <div className="p-4 text-[15.5px]">
        {fehler ? (
          <>
            <p>Die Stellungen konnten nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.</p>
            <Knopf art="haupt" className="mt-3" onClick={erneut}>Erneut laden</Knopf>
          </>
        ) : <p className="flex items-center gap-2 text-leise">Stellung wird geladen<Denkpunkte /></p>}
      </div>
    </main>
  )
}

type Phase =
  | 'gegner' // Der Gegner macht gleich seinen letzten Zug.
  | 'plan'
  | 'zug'
  | 'prueft' // Stockfish beurteilt einen Zug, der nicht bei den Daten liegt.
  | 'falsch' // Der falsche oder nicht geprüfte Zug steht noch kurz auf dem Brett.
  | 'fertig'

interface Fazit {
  zug: Move
  bester: boolean
  passt: boolean
}

function Training({ a, frage, alle, wahl, onNochmal }: { a: Planaufgabe; frage: Planfrage; alle: Planaufgabe[]; wahl: Wahl; onNochmal: () => void }) {
  const vorzug = useMemo(() => vorzugVon(a), [a])
  const fen = vorzug.after
  const ich = vorzug.color === 'w' ? 'b' : 'w'
  const ziel = frage.kurs.ziel!
  const { wertung } = useEinstellung('taktikWertung')
  const niveau = useNiveau(niveauAusWertung(wertung))
  const aktivitaeten = useAktivitaeten()

  const [phase, setPhase] = useState<Phase>('gegner')
  const [antwort, setAntwort] = useState<number | null>(null)
  const [blick, setBlick] = useState(false)
  const [tipp, setTipp] = useState(0)
  const [versuch, setVersuch] = useState<Move | null>(null)
  const [gruende, setGruende] = useState<string[] | null>(null)
  const [fehler, setFehler] = useState(0)
  const [aufgedeckt, setAufgedeckt] = useState(false)
  const [fazit, setFazit] = useState<Fazit | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [artenOffen, setArtenOffen] = useState(false)
  const [ideeNr, setIdeeNr] = useState(0)
  const [absichtAn, setAbsichtAn] = useState(false)
  const vorschau = useVorschau(phase)
  const v = vorschau.aktiv

  useEffect(() => {
    if (phase !== 'gegner') return
    const t = setTimeout(() => {
      spieleZug(vorzug)
      setPhase('plan')
    }, GEGNERZUG_MS)
    return () => clearTimeout(t)
  }, [phase, vorzug])
  useEffect(() => {
    if (phase !== 'falsch') return
    const t = setTimeout(() => setPhase('zug'), FALSCH_MS)
    return () => clearTimeout(t)
  }, [phase])
  // Stockfish rechnet still mit, damit er auch Züge beurteilen kann, die nicht bei den Daten liegen.
  useEffect(() => {
    if (phase === 'zug') void bereiteVor(fen)
  }, [phase, fen])
  useEffect(() => verwerfeVorbereitung, [])

  const beende = useCallback((f: Fazit, offen: boolean) => {
    const planRichtig = antwort === frage.richtig
    setFazit(f)
    setAufgedeckt(offen)
    setVersuch(null)
    setPhase('fertig')
    if (!offen) spiele(planRichtig && fehler === 0 && tipp === 0 ? 'geschafft' : 'richtig', 170)
    merkeAktivitaet({ typ: 'strategie', thema: a.art, raetselId: a.id, plan: planRichtig, richtig: planRichtig && fehler === 0 && !offen && tipp === 0 })
  }, [a, antwort, fehler, frage, tipp])

  function zieh(uci: string): boolean {
    const zug = spieleUci(new Chess(fen), uci)
    if (!zug) return false
    setMeldung(null)
    spieleZug(zug)
    const probe = bekannterZug(a, fen, ziel.id, uci)
    if (probe?.gut) {
      beende({ zug, bester: probe.bester, passt: probe.passt }, false)
      return true
    }
    setVersuch(zug)
    setGruende(null)
    setPhase('prueft')
    void beurteileVersuch(fen, zug).then((urteil) => {
      if (urteil && urteil.verlust <= SPIELRAUM) {
        beende({ zug, bester: false, passt: dientZiel(fen, { tiefe: 0, cp: 0, pv: [uci, ...urteil.folge] }, ziel.id) }, false)
        return
      }
      // Ohne Antwort von Stockfish ist der Versuch nicht falsch.
      if (urteil) {
        spiele('falsch', 130)
        setFehler((n) => n + 1)
        setGruende(textZumZug(fen, uci, urteil, { vorzug, niveau }).warum)
      }
      setPhase('falsch')
    })
    return true
  }

  function zeigeLoesung() {
    const zug = spieleUci(new Chess(fen), a.varianten[0].pv[0])!
    spieleZug(zug)
    beende({ zug, bester: true, passt: true }, true)
  }

  function naechste() {
    const n = naechstePlanaufgabe(alle, wahl, aktivitaeten, a.id)
    if (n) gehe(`/aufgaben/plan/${wahl}/${n.id}`, { ersetzen: true, art: 'gleich' })
    else zurueck('/aufgaben/strategie')
  }

  // ---------- Der Plan danach ----------
  const fertig = phase === 'fertig'
  const ideen = useMemo(() => ideenAus(fen, { varianten: a.varianten.slice(0, 3) }), [fen, a])
  const absicht = useMemo(() => {
    const fenGegner = a.drohung && stellungFuerDrohung(new Chess(fen))
    return fenGegner && a.drohung ? absichtZu(fenGegner, a.drohung, a.varianten[0]) : null
  }, [a, fen])
  const auftrag = useMemo(() => (fertig ? planAuftrag({ fen, zuege: [vorzug], ich, ideen, tiefe: a.tiefe, kurs: frage.kurs, absicht, niveau }) : null), [fertig, fen, vorzug, ich, ideen, a.tiefe, frage, absicht, niveau])
  const ki = useKiText(auftrag, true)

  const folgezug = v && v.schritt > 0 ? v.folge[v.schritt - 1] : null
  const zugAufBrett = v ? (folgezug?.zug ?? vorzug) : (versuch && (phase === 'prueft' || phase === 'falsch') ? versuch : (fazit?.zug ?? (phase === 'gegner' ? null : vorzug)))
  const aufBrett = v ? (folgezug?.nachher ?? v.folge[0].vorher) : (zugAufBrett?.after ?? a.fenVorher)
  const stift = useStift(aufBrett)
  const tippListe = useMemo(() => zugtipps(a, fen, frage.kurs), [a, fen, frage])
  const tippJetzt = phase === 'zug' && tipp > 0 ? tippListe[tipp - 1] : undefined

  const markierungen = new Map<string, { farbe: string; art: string }>()
  if (phase === 'zug') for (const f of ziel.felder) markierungen.set(f, { farbe: 'var(--brett-ziel)', art: 'ziel' })
  if (tippJetzt?.feld) markierungen.set(tippJetzt.feld, { farbe: 'var(--brett-tipp)', art: 'tipp' })
  const pfeile: Pfeil[] = tippJetzt?.pfeil ? [{ ...tippJetzt.pfeil, farbe: 'gruen' }] : []
  if (fertig && absichtAn && absicht && !v) pfeile.push({ von: absicht.von, nach: absicht.nach, farbe: 'rot' })
  const symbole = v ? [] : phase === 'falsch' && versuch && gruende ? [{ feld: versuch.to, art: 'falsch' as const }] : fazit && !aufgedeckt ? [{ feld: fazit.zug.to, art: 'richtig' as const }] : []

  const name = wahl === 'mix' ? MIX.name : PLAENE[wahl].name
  const titel = (
    <button type="button" onClick={() => setArtenOffen(true)} aria-haspopup="dialog" className="relative -mx-1.5 flex max-w-full items-center gap-1 rounded-[8px] px-1.5 before:absolute before:-inset-x-1 before:-inset-y-2.5 hover:bg-karte">
      <span className="truncate">{name}</span>
      <ChevronDown aria-hidden="true" className="size-[18px] shrink-0 text-weg" strokeWidth={2.4} />
      <span className="sr-only">Plan wechseln</span>
      <Tipphaptik />
    </button>
  )

  return (
    <>
      <BrettSeite
        kopf={<Kopf titel={titel} unter={`${ich === 'w' ? 'Weiß' : 'Schwarz'} am Zug`} ziel="/aufgaben/strategie" />}
        brett={(
          <Brett
            fen={aufBrett}
            unten={ich}
            letzter={zugAufBrett}
            amZug={phase === 'zug' ? ich : null}
            onZug={(von, nach, um) => zieh(von + nach + (um ?? ''))}
            onUnerlaubt={(von, nach) => {
              spiele('unerlaubt')
              setMeldung(warumUnerlaubt(fen, von, nach))
            }}
            onAntippen={phase === 'plan' ? () => setMeldung('Wähl zuerst einen Plan. Danach ziehst du.') : v ? vorschau.schliesse : undefined}
            symbole={symbole}
            pfeile={pfeile}
            markierungen={markierungen}
            stift={stift}
          />
        )}
        seite={(
          <section aria-label="Strategie" key={fertig ? 'fertig' : phase === 'plan' || phase === 'gegner' ? 'plan' : 'zug'} className="rollen min-h-0 flex-1 px-4 pt-3.5 pb-4 knapp:pt-2.5">
            {fertig && fazit ? (
              <>
                <Ausgang planRichtig={antwort === frage.richtig} fehler={fehler} mitTipp={tipp > 0} aufgedeckt={aufgedeckt} fazit={fazit} bester={zugInWorten(ideen.ideen[0].folge[0].zug)} />
                <PlanTafel
                  fen={fen}
                  kurs={frage.kurs}
                  ideen={ideen}
                  gewaehlt={Math.min(ideeNr, ideen.ideen.length - 1)}
                  onIdee={(i) => { vorschau.schliesse(); setIdeeNr(i) }}
                  schritt={v?.schritt ?? 0}
                  onSchritt={(n) => vorschau.zeige(ideen.ideen[ideeNr].folge, n)}
                  ich={ich}
                  vorzug={vorzug}
                  laeuft={vorschau.laeuft}
                  onAbspielen={() => vorschau.abspielen(ideen.ideen[ideeNr].folge)}
                  absicht={absicht}
                  absichtAn={absichtAn}
                  onAbsicht={() => { vorschau.schliesse(); setAbsichtAn(!absichtAn) }}
                  eroeffnung={null}
                  niveau={niveau}
                  ki={ki}
                />
                {PLAENE[a.art].lektion && (
                  <button type="button" onClick={() => gehe(`/lernen/${PLAENE[a.art].lektion}`)} className="mt-3 flex min-h-10 items-center gap-2 text-[15.5px] text-weg"><BookOpen aria-hidden="true" className="size-[18px]" />Lektion dazu lesen<Tipphaptik /></button>
                )}
                <p className="mt-2 text-[14.5px] leading-[18px] text-matt">Aus einer Partie zweier Spieler mit etwa {Math.round(a.elo / 50) * 50} Wertungspunkten auf Lichess.</p>
              </>
            ) : phase === 'gegner' || phase === 'plan' ? (
              <div className="flex min-h-full flex-col">
                <h2 className="text-[18px] leading-6 font-semibold">Welcher Plan passt hier?</h2>
                {wahl !== 'mix' && <p className="mt-0.5 text-[15.5px] leading-5 text-leise">{PLAENE[wahl].text}</p>}
                <div className="mt-2.5"><Antworten optionen={frage.optionen} richtig={frage.richtig} antwort={null} onAntwort={(i) => { setMeldung(null); setAntwort(i); setPhase('zug') }} /></div>
                {blick && <p role="status" className="mt-3 rounded-[10px] bg-karte px-3 py-2.5 text-[16px] leading-[22px]"><b className="font-semibold text-weg">Tipp: </b>{frage.blick}</p>}
                {meldung && <p role="alert" className="mt-2.5 text-[16px] leading-[22px] text-leise">{meldung}</p>}
                <HeuteReihe typ="strategie" />
              </div>
            ) : (
              <>
                {versuch ? (
                  <div role="status" className="flex items-start gap-3">
                    {gruende && <CircleX aria-hidden="true" className="size-8 shrink-0 text-schlecht" strokeWidth={1.8} />}
                    <div className="flex-1 text-[16px] leading-[22px]">
                      {phase === 'prueft' ? <p className="erst-nach-warten flex min-h-8 items-center gap-2 text-leise">Stockfish prüft deinen Zug<Denkpunkte /></p> : !gruende ? (
                        <p>Stockfish konnte {zugInWorten(versuch)} gerade nicht prüfen. Versuch es noch einmal.</p>
                      ) : (
                        <>
                          <p><b className="font-semibold">{zugInWorten(versuch)} hilft nicht. </b>{gruende.join(' ')}</p>
                          <p className="mt-1 text-leise">Dein Plan: {ziel.titel}. Versuch es noch einmal.</p>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <PlanGefunden richtig={antwort === frage.richtig} irrtum={antwort !== null ? frage.irrtum?.[antwort] : undefined} titel={ziel.titel} warum={ziel.warum} />
                )}
                {meldung && <p role="alert" className="mt-2.5 text-[16px] leading-[22px] text-schlecht">{meldung}</p>}
                {tippJetzt && <p role="status" className="mt-3 rounded-[10px] bg-karte px-3 py-2.5 text-[16px] leading-[22px]"><b className="font-semibold text-weg">Tipp {tipp} von 3: </b>{tippJetzt.text}</p>}
              </>
            )}
          </section>
        )}
        leiste={stift.an ? <Stiftleiste stift={stift} /> : fertig ? (
          <div className="flex shrink-0 gap-2 border-t border-linie bg-grund px-3 pt-2.5 pb-[max(10px,calc(var(--unten)*0.9))]">
            <Knopf aria-label="Noch einmal versuchen" onClick={onNochmal}><RotateCcw aria-hidden="true" className="size-5" />Nochmal</Knopf>
            <Knopf art="haupt" className="flex-1" onClick={naechste}>Nächste Stellung</Knopf>
          </div>
        ) : (
          <Werkzeugleiste name="Strategie">
            {phase === 'plan' || phase === 'gegner'
              ? <Werkzeug icon={Lightbulb} text="Tipp" aktiv={blick} onClick={() => setBlick(true)} />
              : <Werkzeug icon={Lightbulb} text={tipp > 0 && tipp < 3 ? 'Mehr Tipp' : 'Tipp'} aktiv={tipp > 0} disabled={phase !== 'zug' || tipp >= 3} onClick={() => setTipp(tipp + 1)} />}
            <Werkzeug icon={Eye} text="Lösung" disabled={phase !== 'zug'} onClick={zeigeLoesung} />
            <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
            <Werkzeug icon={SkipForward} text="Andere" onClick={naechste} />
          </Werkzeugleiste>
        )}
      />
      <ArtenBlatt offen={artenOffen} onZu={() => setArtenOffen(false)} aktuell={wahl} />
    </>
  )
}

/** Rückmeldung zur Planfrage und der Auftrag, jetzt zu ziehen. */
function PlanGefunden({ richtig, irrtum, titel, warum }: { richtig: boolean; irrtum: string | undefined; titel: string; warum: string }) {
  const Icon = richtig ? CircleCheck : CircleX
  return (
    <div role="status" className="flex items-start gap-3">
      <Icon aria-hidden="true" className={`size-8 shrink-0 ${richtig ? 'text-gut' : 'text-schlecht'}`} strokeWidth={1.8} />
      <div className="flex-1 text-[16px] leading-[22px]">
        {!richtig && <p className="text-leise">Nicht ganz. Hier passt besser:</p>}
        <h2 className="text-[18px] leading-6 font-semibold">{titel}</h2>
        {!richtig && irrtum && <p className="mt-1">{irrtum}</p>}
        <p className="mt-1">{warum}</p>
        <p className="mt-2 font-semibold">Finde jetzt einen Zug, der dazu passt.</p>
      </div>
    </div>
  )
}

function Ausgang({ planRichtig, fehler, mitTipp, aufgedeckt, fazit, bester }: { planRichtig: boolean; fehler: number; mitTipp: boolean; aufgedeckt: boolean; fazit: Fazit; bester: string }) {
  const sauber = planRichtig && fehler === 0 && !mitTipp && !aufgedeckt
  const titel = aufgedeckt ? 'So geht der Plan weiter' : sauber ? 'Plan und Zug gefunden' : !planRichtig ? 'Zug gefunden, Plan verwechselt' : mitTipp ? 'Mit Tipp gefunden' : 'Am Ende gefunden'
  let text: ReactNode = `${zugInWorten(fazit.zug)} ist der beste Zug.`
  if (!fazit.bester) text = fazit.passt ? `${zugInWorten(fazit.zug)} passt zum Plan. Am stärksten ist ${bester}.` : `${zugInWorten(fazit.zug)} ist ein guter Zug, verfolgt aber etwas anderes. Zum Plan passt ${bester}.`
  return (
    <div role="status" className="mb-4 flex items-center gap-3.5">
      {aufgedeckt ? <Eye aria-hidden="true" className="size-11 shrink-0 text-leise" strokeWidth={1.6} /> : <CircleCheck aria-hidden="true" className={`size-11 shrink-0 ${sauber ? 'text-gut' : 'text-leise'}`} strokeWidth={1.6} />}
      <div className="flex-1">
        <h2 className="text-[19px] leading-6 font-semibold">{titel}</h2>
        <p className="text-[15.5px] leading-[19px] text-leise">{text}</p>
      </div>
    </div>
  )
}

function ArtenBlatt({ offen, onZu, aktuell }: { offen: boolean; onZu: () => void; aktuell: Wahl }) {
  const waehle = (w: Wahl) => {
    onZu()
    if (w !== aktuell) gehe(`/aufgaben/plan/${w}`, { ersetzen: true, art: 'gleich' })
  }
  const feld = (w: Wahl) => {
    const p = w === 'mix' ? MIX : PLAENE[w]
    return <Rasterfeld key={w} icon={p.icon} titel={p.name} gewaehlt={w === aktuell} onClick={() => waehle(w)} />
  }
  return (
    <Blatt titel="Plan wählen" offen={offen} onZu={onZu}>
      <Raster>{feld('mix')}</Raster>
      {PLAN_GRUPPEN.map((g) => (
        <section key={g.titel}>
          <Ueberschrift>{g.titel}</Ueberschrift>
          <Raster>{g.arten.map(feld)}</Raster>
        </section>
      ))}
    </Blatt>
  )
}
