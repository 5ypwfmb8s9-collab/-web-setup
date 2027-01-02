import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react'
import { BookOpen, Check, ChevronDown, CircleCheck, CircleX, ExternalLink, Eye, GraduationCap, Lightbulb, Pencil, RotateCcw, SkipForward } from 'lucide-react'
import { Blatt, Knopf } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { LinienRaster } from '../bausteine/LinienRaster'
import { Raster, Rasterfeld, Ueberschrift } from '../bausteine/Liste'
import { BrettSeite, Kopf, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Sterne } from '../bausteine/Sterne'
import { Brett, type Pfeil } from '../brett/Brett'
import { figurBild, freistehend } from '../brett/figuren'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { erklaereFolgezug, folgezuege } from '../coach/folge'
import { niveauAusWertung } from '../coach/niveau'
import { tipps } from '../coach/tipp'
import { kurzVon } from '../eroeffnung/verzeichnis'
import { offeneFehler } from '../fortschritt/statistik'
import { sanDeutsch, uciVon, zugMitGrund } from '../game/notation'
import { aufgabenAuftrag, type AufgabenText } from '../ki/auftrag'
import { KiFuss } from '../ki/KiFuss'
import { useKiText, type KiStand } from '../ki/useKiText'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { gehe, leiteWeiter, useOrt, zurueck } from '../navigation'
import { useVorschau } from '../partie/vorschau'
import { warumUnerlaubt } from '../partie/regeln'
import { geseheneAufgaben, useAktivitaeten } from '../speicher/aktivitaeten'
import { einstellung, useEinstellung } from '../speicher/einstellungen'
import { useNiveau } from '../speicher/niveau'
import { blickAufKoenig, drohung, drohungText, istRuhig, type Blickpunkt } from '../taktik/angriff'
import { angriffszuege } from '../taktik/vorbereitung'
import { aufgabeDesTages, endetMatt, lichessAdresse, loeserFarbe, loesungszuege, naechsteAufgabe, type Fach, type Raetsel } from '../taktik/aufgaben'
import { ANFANG, neuesErgebnis, restZuege, stellung, weiter, werIstDran, type Ereignis, type Ergebnis, type Phase } from '../taktik/loesen'
import { mattAus, mattPfeile } from '../taktik/matt'
import { nurEchteMattbilder } from '../taktik/mattbild'
import { useAufgaben, type Vorrat } from '../taktik/nutzung'
import { THEMA_ICON } from '../taktik/symbole'
import { THEMEN, THEMEN_GRUPPEN, istMattThema, istThema, motive, type Thema } from '../taktik/themen'
import { SIGNAL, ursachen, type Ursache } from '../taktik/ursache'
import { werteAufgabe } from '../taktik/werten'
import { bereiteVor, erklaereFehler, verwerfeVorbereitung } from '../taktik/widerlegung'
import { spiele, spieleZug } from '../ton/ton'
import { HeuteReihe } from './HeuteReihe'
import { Angriffsweg } from './Angriffsweg'
import { KoenigsBlick } from './KoenigsBlick'
import { MattFiguren } from './MattFiguren'

/** Wartezeiten, damit jeder Zug zu sehen ist. */
const TAKT: Partial<Record<Phase, { ms: number; ereignis: Ereignis }>> = {
  anfang: { ms: 650, ereignis: { art: 'naechster' } },
  gegner: { ms: 480, ereignis: { art: 'naechster' } },
  zeigen: { ms: 850, ereignis: { art: 'naechster' } },
  falsch: { ms: 900, ereignis: { art: 'zuruecknehmen' } },
}
/** So lange steht das Matt auf dem Brett, das ein ruhiger Zug droht. */
const DROHUNG_MS = 1500
const TIPP_FARBE = 'var(--brett-tipp)'
/** Übersprungene Aufgaben kommen erst nach einem Neustart der App wieder dran. */
const uebersprungen = new Set<string>()

/** Was das Brett auf Wunsch markiert: ein Grund, warum es ging, oder eine der drei Zahlen zum Angriff. */
type Zeigbar = Ursache & { art?: string; pfeile?: Pfeil[] }

/** Eine Aufgabe auf dem Level-Pfad. Dort gelten drei Sterne für alle Aufgaben zusammen. */
interface LevelQuelle {
  art: 'level'
  titel: string
  /** Motiv des Levels, oder null, wenn man es selbst erkennen soll. */
  thema: Thema | null
  nummer: number
  von: number
  sterne: number
  /** Der Tipp zu dieser Aufgabe kostet nichts mehr. */
  tippFrei: boolean
  onFehler: () => void
  onTipp: () => void
  onGeloest: () => void
  onWeiter: () => void
}
type Quelle = LevelQuelle | { art: 'thema'; thema: Thema } | { art: 'eroeffnung'; name: string } | { art: 'tag' } | { art: 'verlauf' } | { art: 'fehler' }

/** Adresse der nächsten Aufgabe aus diesem Thema oder dieser Eröffnung. */
function naechsteAdresse(alle: Raetsel[], fach: Fach, ausser?: string): string | null {
  const { wertung } = einstellung('taktikWertung')
  const r = naechsteAufgabe(alle, fach, wertung, new Set([...geseheneAufgaben(), ...uebersprungen]), ausser)
  return r && `/aufgaben/${typeof fach === 'string' ? `t/${fach}` : `e/${kurzVon(fach.eroeffnung)}`}/${r.id}`
}

/** Nach der Aufgabe des Tages geht es bunt gemischt weiter. */
const fachVon = (q: Quelle): Fach => (q.art === 'thema' ? q.thema : q.art === 'eroeffnung' ? { eroeffnung: q.name } : 'mix')

/** Was man schon einmal versucht hat, kann aus jedem Vorrat stammen. */
const vorratFuer = (art?: string, thema = ''): Vorrat => (art === 't' ? (thema === 'angriff' ? 'angriff' : istMattThema(thema) ? 'alles' : 'grund') : art === 'e' || art === 'tag' ? 'grund' : 'alles')

/** Findet zur Adresse die Aufgabe. */
export function AufgabeSeite() {
  const ort = useOrt()
  const [, art, a, b] = ort.teile
  const { alle, fehler, erneut } = useAufgaben(vorratFuer(art, a))
  const aktivitaeten = useAktivitaeten()
  const [heute] = useState(() => new Date())
  /** „Nochmal“ beginnt dieselbe Aufgabe von vorn. */
  const [runde, setRunde] = useState(0)
  const eroeffnung = useMemo(() => (art === 'e' ? alle?.find((r) => r.eroeffnung && kurzVon(r.eroeffnung) === a)?.eroeffnung : undefined), [alle, art, a])
  const quelle: Quelle = art === 'tag' ? { art: 'tag' } : art === 't' && a && istThema(a) ? { art: 'thema', thema: a } : eroeffnung ? { art: 'eroeffnung', name: eroeffnung } : art === 'fehler' ? { art: 'fehler' } : { art: 'verlauf' }
  const id = art === 't' || art === 'e' ? b : art === 'tag' ? undefined : a
  const raetsel = !alle ? null : quelle.art === 'tag' ? aufgabeDesTages(alle, heute) : (alle.find((r) => r.id === id) ?? null)

  // Ohne Kennung in der Adresse wird die passende Aufgabe gesucht.
  const ziel = !alle || raetsel ? null
    : quelle.art === 'thema' || quelle.art === 'eroeffnung' ? (naechsteAdresse(alle, fachVon(quelle)) ?? '/aufgaben')
      : quelle.art === 'fehler' && !id && offeneFehler(aktivitaeten).length > 0 ? `/aufgaben/fehler/${offeneFehler(aktivitaeten)[0]}`
        : '/aufgaben'
  useEffect(() => {
    if (ziel) leiteWeiter(ort, ziel)
  }, [ort, ziel])

  if (raetsel && alle) return <Aufgabe key={`${quelle.art}:${raetsel.id}:${runde}`} r={raetsel} alle={alle} quelle={quelle} onNochmal={() => setRunde((n) => n + 1)} />
  return (
    <main className="fixed inset-0 bg-grund pt-[var(--oben)]">
      <Kopf titel="Aufgabe" ziel="/aufgaben" />
      <div className="p-4 text-[15.5px]">
        {fehler ? (
          <>
            <p>Die Aufgaben konnten nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.</p>
            <Knopf art="haupt" className="mt-3" onClick={erneut}>Erneut laden</Knopf>
          </>
        ) : <p className="flex items-center gap-2 text-leise">Aufgabe wird geladen<Denkpunkte /></p>}
      </div>
    </main>
  )
}

export function Aufgabe({ r, alle, quelle, onNochmal }: { r: Raetsel; alle: Raetsel[]; quelle: Quelle; onNochmal: () => void }) {
  const farbe = loeserFarbe(r)
  const aktivitaeten = useAktivitaeten()
  const eigene = useEinstellung('taktikWertung')
  const niveau = useNiveau(niveauAusWertung(eigene.wertung))
  const [stand, setStand] = useState(ANFANG)
  const [wiederholt] = useState(() => geseheneAufgaben().has(r.id))
  const [gewertet, setGewertet] = useState<{ ergebnis: Ergebnis; aenderung: number | null } | null>(null)
  const [gruende, setGruende] = useState<{ nach: string; texte: string[] } | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  /** Das ist gerade auf dem Brett markiert, nach der Lösung in der Ausgangsstellung. */
  const [grund, setGrund] = useState<Zeigbar | null>(null)
  const [themenOffen, setThemenOffen] = useState(false)
  const vorschau = useVorschau(stand.phase)
  const v = vorschau.aktiv
  const fertig = stand.phase === 'fertig'
  const level = quelle.art === 'level' ? quelle : null
  const thema = quelle.art === 'thema' || quelle.art === 'level' ? quelle.thema : null
  /** Wer ein Matt sucht, muss wissen, wie schnell es gehen soll: Ein langsameres zählt nicht. */
  const mattGesucht = r.angriff || (thema !== null && istMattThema(thema) && endetMatt(r))
  const ohneSterne = level?.sterne === 0
  const tippKostet = level !== null && !level.tippFrei

  function tue(e: Ereignis): boolean {
    const neu = weiter(r, stand, e)
    if (neu === stand) return false
    if (neu.falsch && neu.falsch !== stand.falsch) {
      spieleZug(neu.falsch)
      spiele('falsch', 130)
      const nach = neu.falsch.after
      void erklaereFehler(stellung(r, stand), neu.falsch, niveau, mattGesucht ? restZuege(r, stand) : undefined).then((texte) => setGruende({ nach, texte }))
    } else if (neu.zuege.length > stand.zuege.length) {
      spieleZug(neu.zuege[neu.zuege.length - 1], farbe)
      if (neu.phase === 'fertig' && !neu.aufgedeckt) spiele('geschafft', 170)
    }
    const ergebnis = neuesErgebnis(stand, neu)
    if (ergebnis) setGewertet({ ergebnis, aenderung: werteAufgabe(r, ergebnis, wiederholt) })
    if (level) {
      if (neu.fehler > stand.fehler) level.onFehler()
      if (neu.tipp > 0 && !level.tippFrei) level.onTipp()
      if (neu.phase === 'fertig' && stand.phase !== 'fertig' && !neu.aufgedeckt) level.onGeloest()
    }
    setMeldung(null)
    setGrund(null)
    setStand(neu)
    return neu.falsch === null
  }

  // Bei „Matt vorbereiten“ zeigt die Seite, was für einen Angriff spricht und welches Matt ein ruhiger Zug droht.
  const plan = useMemo(() => (r.angriff ? loesungszuege(r) : null), [r])
  const meinLetzter = plan ? stand.zuege.findLast((z) => z.color === farbe) : undefined
  const droht = useMemo(() => (plan && meinLetzter && istRuhig(meinLetzter) ? drohung(meinLetzter.after, plan.at(-1)) : null), [plan, meinLetzter])
  const drohtJetzt = droht !== null && stand.zuege.at(-1) === meinLetzter && stand.phase !== 'fertig'

  const takten = useEffectEvent((e: Ereignis) => tue(e))
  useEffect(() => {
    // Ist im Level der letzte Stern weg, läuft die Lösung ab.
    const takt = stand.phase === 'falsch' && ohneSterne ? { ms: 1400, ereignis: { art: 'loesung' } as const } : TAKT[stand.phase]
    if (!takt) return
    const t = setTimeout(() => takten(takt.ereignis), drohtJetzt ? DROHUNG_MS : takt.ms)
    return () => clearTimeout(t)
  }, [stand, ohneSterne, drohtJetzt])

  // Stockfish rechnet still mit, damit er einen falschen Zug sofort erklären kann.
  const fenJetzt = stellung(r, stand)
  useEffect(() => {
    if (stand.phase === 'du') void bereiteVor(fenJetzt)
  }, [stand.phase, fenJetzt])
  useEffect(() => verwerfeVorbereitung, [])

  const tippListe = useMemo(() => {
    if (stand.phase !== 'du') return []
    const pv = r.zuege.slice(stand.zuege.length)
    const matt = endetMatt(r) ? restZuege(r, stand) : undefined
    const liste = tipps(fenJetzt, { bestzug: pv[0], tiefe: 0, varianten: [{ tiefe: 0, pv, ...(matt ? { matt } : { cp: 300 }) }] }, stand.zuege.at(-1))
    // Wer das Matt kennt, das der Zug droht, findet auch den Zug.
    const gesucht = plan?.[stand.zuege.length]
    const ziel = gesucht && istRuhig(gesucht) ? drohung(gesucht.after, plan.at(-1)) : null
    if (ziel && liste[0]) liste[0].text = `Hier ist kein Schach gefragt. Such einen ruhigen Zug, der ${drohungText(ziel)} droht.`
    return liste
  }, [r, plan, stand, fenJetzt])
  const tipp = stand.tippJetzt > 0 ? tippListe[stand.tippJetzt - 1] : undefined

  const loesung = useMemo(() => (fertig && stand.zuege[0] ? folgezuege(stand.zuege[0].after, stand.zuege.slice(1).map(uciVon)) : []), [fertig, stand.zuege])
  /** Bei „Matt vorbereiten“: wozu jeder eigene Zug gut war und wo die Drohung entstand. */
  const weg = useMemo(() => (plan && loesung.length > 0 ? angriffszuege(loesung.map((f) => f.zug)) : null), [plan, loesung])
  const warum = useMemo(() => (fertig && stand.zuege[0] ? ursachen(stand.zuege[0], stand.zuege.slice(1), r.themen) : []), [fertig, stand.zuege, r.themen])
  const gezeigterGrund = !fertig || v?.schritt === 0 ? grund : null
  const zeigeGrund = (g: Zeigbar | null) => {
    if (fertig) {
      if (g) vorschau.zeige(loesung, 0)
      else vorschau.schliesse()
    }
    setGrund(g)
  }
  const blickStellung = plan && (fertig || stand.zuege.length === 0 ? plan[0].after : fenJetzt)
  const blick = useMemo(() => (blickStellung ? blickAufKoenig(blickStellung, farbe) : null), [blickStellung, farbe])
  const ki = useKiText(
    useMemo(
      () => (fertig ? aufgabenAuftrag({ r, zuege: stand.zuege, versuch: stand.letzterFehler, gruende: gruende?.texte ?? [], ursachen: warum.map((u) => u.text), aufgedeckt: stand.aufgedeckt, niveau }) : null),
      [fertig, r, stand.zuege, stand.letzterFehler, stand.aufgedeckt, gruende, warum, niveau],
    ),
    true,
  )
  const folgezug = v && v.schritt > 0 ? v.folge[v.schritt - 1] : null
  const fen = v ? (folgezug?.nachher ?? v.folge[0].vorher) : (stand.falsch?.after ?? fenJetzt)
  const stift = useStift(fen)
  const letzter = v ? (folgezug?.zug ?? stand.zuege[0]) : (stand.falsch ?? stand.zuege.at(-1) ?? null)
  const letzterRichtiger = stand.zuege.at(-1)
  const matt = useMemo(() => (fertig && letzterRichtiger ? mattAus(letzterRichtiger.after) : null), [fertig, letzterRichtiger])
  /** Jedes Matt zählt. Wer ein anderes findet als das der Datenbank, hat vielleicht auch ein anderes Mattbild auf dem Brett. */
  const motiv = motive(matt ? nurEchteMattbilder(r.themen, matt) : r.themen)
  /** Zu diesem Zug der Lösung steht die Erklärung da: der in der Vorschau, sonst der letzte. */
  const gezeigterZug = (v ? Math.max(1, v.schritt) : loesung.length) - 1
  const zugJetzt = loesung[gezeigterZug]?.zug
  const gezeigteDrohung = useMemo(() => (plan && zugJetzt?.color === farbe && istRuhig(zugJetzt) ? drohung(zugJetzt.after, plan.at(-1)) : null), [plan, zugJetzt, farbe])
  const satz = zugJetzt && zugMitGrund(zugJetzt, ki.text?.zuege[gezeigterZug] ?? (gezeigteDrohung ? `Droht ${drohungText(gezeigteDrohung)}.` : erklaereFolgezug(loesung, gezeigterZug, stand.zuege[0])))
  const symbole = v ? [] : stand.falsch ? [{ feld: stand.falsch.to, art: 'falsch' as const }]
    : letzterRichtiger?.color === farbe && !stand.aufgedeckt ? [{ feld: letzterRichtiger.to, art: 'richtig' as const }] : []
  const drohpfeil = drohtJetzt ? droht : v && gezeigteDrohung
  const pfeile: Pfeil[] = tipp?.pfeil ? [tipp.pfeil] : gezeigterGrund?.pfeile ? gezeigterGrund.pfeile
    : drohpfeil ? [{ von: drohpfeil.zug.from, nach: drohpfeil.zug.to, farbe: 'matt' }] : matt && (!v || v.schritt === loesung.length) ? mattPfeile(matt).map((p) => ({ ...p, farbe: 'matt' })) : []
  const markierungen = new Map(
    gezeigterGrund ? gezeigterGrund.felder.map((f) => [f as string, { farbe: TIPP_FARBE, art: 'grund' }])
      : tipp?.feld ? [[tipp.feld, { farbe: TIPP_FARBE, art: 'tipp' }]] : [],
  )

  function naechste() {
    if (level) return level.onWeiter()
    if (quelle.art === 'fehler') {
      const rest = offeneFehler(aktivitaeten).filter((x) => x !== r.id)
      gehe(rest[0] ? `/aufgaben/fehler/${rest[0]}` : '/aufgaben/verlauf', { ersetzen: true, art: rest[0] ? 'gleich' : 'zurueck' })
      return
    }
    if (quelle.art === 'verlauf') return zurueck('/aufgaben/verlauf')
    if (!fertig && stand.fehler === 0) uebersprungen.add(r.id)
    const n = naechsteAdresse(alle, fachVon(quelle), r.id)
    if (n) gehe(n, { ersetzen: true, art: 'gleich' })
  }

  const titel = level ? level.titel : quelle.art === 'thema' ? (
    <button type="button" onClick={() => setThemenOffen(true)} aria-haspopup="dialog" className="relative -mx-1.5 flex max-w-full items-center gap-1 rounded-[8px] px-1.5 before:absolute before:-inset-x-1 before:-inset-y-2.5 hover:bg-karte">
      <span className="truncate">{THEMEN[quelle.thema].name}</span>
      <ChevronDown aria-hidden="true" className="size-[18px] shrink-0 text-weg" strokeWidth={2.4} />
      <span className="sr-only">Thema wechseln</span>
      <Tipphaptik />
    </button>
  ) : quelle.art === 'tag' ? 'Aufgabe des Tages' : quelle.art === 'fehler' ? 'Fehler wiederholen' : quelle.art === 'eroeffnung' ? quelle.name : 'Aufgabe wiederholen'

  return (
    <>
      <BrettSeite
        kopf={level ? <Kopf titel={titel} unter={`Aufgabe ${level.nummer} von ${level.von}`} ziel="/level" neben={<span className="pr-3 text-stern"><Sterne n={level.sterne} className="size-[26px]" /></span>} /> : <Kopf titel={titel} unter={wiederholt ? 'Wiederholung, ohne Wertung' : r.eigen ? 'Übung ohne Wertung' : `Deine Wertung: ${eigene.wertung}`} ziel={quelle.art === 'eroeffnung' ? '/aufgaben/eroeffnungen' : '/aufgaben'} />}
        brett={(
          <Brett
            fen={fen}
            unten={farbe}
            letzter={letzter}
            amZug={v ? null : werIstDran(r, stand)}
            onZug={(von, nach, um) => tue({ art: 'zug', uci: von + nach + (um ?? '') })}
            onUnerlaubt={(von, nach) => {
              spiele('unerlaubt')
              setMeldung(warumUnerlaubt(fen, von, nach))
            }}
            symbole={symbole}
            pfeile={pfeile}
            markierungen={markierungen}
            stift={stift}
          />
        )}
        seite={(
          <section aria-label="Aufgabe" key={fertig ? 'fertig' : 'laeuft'} className="rollen min-h-0 flex-1 px-4 pt-4 pb-4 knapp:pt-2.5">
            {fertig ? (
              <Geschafft
                r={r}
                motiv={motiv}
                aufgedeckt={stand.aufgedeckt}
                fehler={stand.fehler}
                gewertet={gewertet}
                ki={ki}
                warum={warum}
                blick={blick}
                gezeigt={gezeigterGrund}
                onGrund={zeigeGrund}
              >
                {ohneSterne && <p className="text-[16px] leading-[22px]">Alle drei Sterne sind weg. Sieh dir die Lösung an, dann beginnt das Level von vorn.</p>}
                {satz && (
                  <>
                    {loesung.length > 1 && <LinienRaster folge={loesung} ich={farbe} spalten={Math.ceil(loesung.length / 2)} schritt={v?.schritt ?? loesung.length} onSchritt={(n) => vorschau.zeige(loesung, n)} drohungen={weg?.filter((z) => z.vorbereitung).map((z) => z.i)} />}
                    {weg ? <Angriffsweg zuege={weg} texte={ki.text?.zuege} schritt={v?.schritt ?? loesung.length} onSchritt={(n) => vorschau.zeige(loesung, n)} /> : (
                      <p className="text-[16px] leading-[22px] text-text" aria-live="polite">
                        <b className="font-semibold text-text">{satz.zug} </b>
                        {satz.grund}
                      </p>
                    )}
                  </>
                )}
                {matt && <MattFiguren matt={matt} bild={motiv[0].endsWith('Mate') ? THEMEN[motiv[0]].name : undefined} />}
              </Geschafft>
            ) : (
              <div className="flex min-h-full flex-col">
                <Lage
                  phase={stand.phase}
                  fehler={stand.letzterFehler !== null}
                  weiter={stand.zuege.length > 1}
                  farbe={farbe}
                  auftrag={mattGesucht ? mattText(restZuege(r, stand)) : null}
                />
                {quelle.art === 'thema' && !['mix', 'matt', 'angriff'].includes(quelle.thema) && !quelle.thema.startsWith('mateIn') && stand.zuege.length <= 1 && stand.tippJetzt === 0 && !stand.letzterFehler && <p className="mt-3 text-[16px] leading-[22px]">{THEMEN[quelle.thema].text}</p>}
                {stand.letzterFehler && (
                  <div className="mt-2.5 flex flex-col gap-1 text-[16px] leading-[22px]" aria-live="polite">
                    {gruende?.nach === stand.letzterFehler.after
                      ? gruende.texte.map((t) => <p key={t}>{t}</p>)
                      : <p className="flex items-center gap-2 text-leise">Stockfish prüft, warum<Denkpunkte /></p>}
                  </div>
                )}
                {droht && meinLetzter && !stand.letzterFehler && (
                  <p aria-live="polite" className="mt-3 text-[16px] leading-[22px]"><b className="font-semibold">{sanDeutsch(meinLetzter.san)}</b> {drohtJetzt ? 'droht' : 'drohte'} {drohungText(droht)}.</p>
                )}
                {blick && <div className="mt-3.5"><KoenigsBlick blick={blick} gezeigt={grund?.art ?? null} onZeige={zeigeGrund} /></div>}
                {meldung && <p role="alert" className="mt-2.5 text-[16px] leading-[22px] text-schlecht">{meldung}</p>}
                {tipp && (
                  <p role="status" className="mt-3 rounded-[10px] bg-karte px-3 py-2.5 text-[16px] leading-[22px]">
                    <b className="font-semibold text-weg">Tipp {stand.tippJetzt} von 3: </b>{tipp.text}
                  </p>
                )}
                {level ? <LevelReihe {...level} /> : <HeuteReihe typ="taktik" />}
              </div>
            )}
          </section>
        )}
        leiste={stift.an ? <Stiftleiste stift={stift} /> : fertig ? (
          <div className="flex shrink-0 gap-2 border-t border-linie bg-grund px-3 pt-2.5 pb-[max(10px,calc(var(--unten)*0.9))]">
            {!level && <Knopf aria-label="Noch einmal lösen" onClick={onNochmal}><RotateCcw aria-hidden="true" className="size-5" />Nochmal</Knopf>}
            <Knopf art="haupt" className="flex-1" onClick={naechste}>{level && (ohneSterne || level.nummer === level.von) ? (ohneSterne ? 'Level von vorn' : 'Level abschließen') : quelle.art === 'tag' ? 'Weiter üben' : quelle.art === 'verlauf' ? 'Zum Verlauf' : 'Nächste Aufgabe'}</Knopf>
          </div>
        ) : (
          <Werkzeugleiste name="Aufgabe">
            <Werkzeug icon={Lightbulb} text={tippKostet ? (level.sterne > 1 ? 'Tipp für einen Stern' : 'Kein Stern für einen Tipp') : stand.tippJetzt > 0 && stand.tippJetzt < 3 ? 'Mehr Tipp' : 'Tipp'} aktiv={stand.tippJetzt > 0} disabled={stand.phase !== 'du' || stand.tippJetzt >= 3 || (tippKostet && level.sterne <= 1)} onClick={() => tue({ art: 'tipp' })} />
            {!level && <Werkzeug icon={Eye} text="Lösung" disabled={stand.phase !== 'du' && stand.phase !== 'falsch'} onClick={() => tue({ art: 'loesung' })} />}
            <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
            {!level && quelle.art !== 'tag' && quelle.art !== 'verlauf' && <Werkzeug icon={SkipForward} text="Andere" onClick={naechste} />}
          </Werkzeugleiste>
        )}
      />
      {quelle.art === 'thema' && <ThemenBlatt offen={themenOffen} onZu={() => setThemenOffen(false)} aktuell={quelle.thema} />}
    </>
  )
}

/** Der Weg durch das Level: ein Feld je Aufgabe, die Figur steht auf der aktuellen. */
function LevelReihe({ nummer, von }: LevelQuelle) {
  return (
    <div aria-hidden="true" className="-mx-4 mt-auto grid auto-cols-fr grid-flow-col pt-6 knapp:hidden">
      {Array.from({ length: von }, (_, i) => (
        <span key={i} className={`flex h-12 items-center justify-center font-titel text-[20px] font-semibold ${i < nummer ? `text-tinte ${i % 2 === 0 ? 'bg-dunkel' : 'bg-hell'}` : `text-leise ${i % 2 === 0 ? 'bg-karte' : 'bg-karte-hoch'}`}`}>
          {i + 1 < nummer ? <Check className="size-6" strokeWidth={2.6} /> : i + 1 === nummer ? <img src={figurBild('w', 'p')} alt="" className="size-11" /> : i + 1}
        </span>
      ))}
    </div>
  )
}

function mattText(n: number): string {
  return n === 1 ? 'Setz mit diesem Zug matt.' : `Setz in ${n} Zügen matt.`
}

function Lage({ phase, fehler, weiter: teilweise, farbe, auftrag }: { phase: Phase; fehler: boolean; weiter: boolean; farbe: 'w' | 'b'; auftrag: string | null }) {
  const seite = farbe === 'w' ? 'Weiß' : 'Schwarz'
  let bild: ReactNode = <img src={figurBild(farbe, 'k')} alt="" className={`-my-1 -ml-1 size-14 shrink-0 ${freistehend(farbe)}`} />
  let titel = 'Du bist am Zug'
  let text = auftrag ?? `Finde den besten Zug für ${seite}.`
  if (phase === 'zeigen') {
    titel = 'So geht es'
    text = 'Sieh dir die Lösung Zug für Zug an.'
  } else if (fehler) {
    bild = <CircleX aria-hidden="true" className="size-12 shrink-0 text-schlecht" strokeWidth={1.6} />
    titel = 'Das ist nicht der Zug'
    text = 'Versuch etwas anderes.'
  } else if (teilweise) {
    bild = <CircleCheck aria-hidden="true" className="size-12 shrink-0 text-gut" strokeWidth={1.6} />
    titel = 'Richtig'
    text = auftrag ?? 'Weiter so. Such den nächsten Zug.'
  }
  return (
    <div role="status" className="flex items-center gap-3.5">
      {bild}
      <div>
        <h2 className="text-[19px] leading-6 font-semibold">{titel}</h2>
        <p className="text-[15px] leading-5 text-leise">{text}</p>
      </div>
    </div>
  )
}

function Geschafft({ r, motiv, aufgedeckt, fehler, gewertet, ki, warum, blick, gezeigt, onGrund, children }: {
  r: Raetsel
  /** Das wichtigste zuerst. */
  motiv: Thema[]
  aufgedeckt: boolean
  fehler: number
  gewertet: { ergebnis: Ergebnis; aenderung: number | null } | null
  ki: KiStand<AufgabenText>
  /** Was in der Ausgangsstellung nicht in Ordnung war. */
  warum: Ursache[]
  /** Bei „Matt vorbereiten“: was in der Ausgangsstellung für den Angriff sprach. */
  blick: Blickpunkt[] | null
  gezeigt: Zeigbar | null
  onGrund: (u: Zeigbar | null) => void
  children: ReactNode
}) {
  const sauber = !aufgedeckt && fehler === 0
  const aenderung = gewertet?.aenderung ?? null
  return (
    <div className="flex flex-col gap-3">
      <div role="status" className="flex items-center gap-3.5">
        {aufgedeckt ? <Eye aria-hidden="true" className="size-11 shrink-0 text-leise" strokeWidth={1.6} /> : <CircleCheck aria-hidden="true" className={`frisch size-11 shrink-0 ${sauber ? 'text-gut' : 'text-leise'}`} strokeWidth={1.6} />}
        <div className="flex-1">
          <h2 className="text-[19px] leading-6 font-semibold">{aufgedeckt ? 'Das war die Lösung' : sauber ? 'Gelöst' : 'Am Ende gefunden'}</h2>
          <p className="text-[14px] leading-[18px] text-leise">
            {gewertet?.ergebnis === 'hilfe' ? 'Mit Tipp gelöst, deine Wertung bleibt gleich.' : r.eigen ? `Aus einer echten Partie, geprüft von Stockfish. Schwierigkeit geschätzt: ${r.wertung}` : `Aufgabe mit Wertung ${r.wertung}, ${r.gespielt.toLocaleString('de-DE')} mal gespielt`}
          </p>
        </div>
        {aenderung !== null && <span aria-label={`Wertung ${aenderung >= 0 ? 'plus' : 'minus'} ${Math.abs(aenderung)}`} className={`frisch text-[22px] font-semibold tabular-nums ${aenderung >= 0 ? 'text-gut' : 'text-schlecht'}`}>{aenderung >= 0 ? '+' : '−'}{Math.abs(aenderung)}</span>}
      </div>
      {children}
      {ki.text?.idee && <p className="ki-text text-[16px] leading-[22px]"><b className="font-semibold">Warum es klappt: </b>{ki.text.idee}</p>}
      {blick ? (
        <section aria-label="Daran erkennst du es">
          <h3 className="mb-2 text-[16px] leading-[22px] font-semibold">Daran erkennst du es</h3>
          <KoenigsBlick blick={blick} gezeigt={gezeigt?.art ?? null} onZeige={onGrund} />
        </section>
      ) : warum.length > 0 && (
        <section aria-label="Warum war das möglich?">
          <h3 className="mb-0.5 text-[16px] leading-[22px] font-semibold">Warum war das möglich?</h3>
          <ul className="flex flex-col gap-1">
            {warum.map((u) => (
              <li key={u.text} className="flex items-start gap-2.5 text-[16px] leading-[22px]">
                <span className="flex-1">{u.text}</span>
                <button type="button" aria-pressed={gezeigt === u} onClick={() => onGrund(gezeigt === u ? null : u)} className="-my-2 min-h-10 shrink-0 px-1 text-[15.5px] text-weg">{gezeigt === u ? 'Ausblenden' : 'Zeigen'}<Tipphaptik /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ki.text?.versuch && <p className="ki-text text-[16px] leading-[22px]"><b className="font-semibold">Dein Versuch: </b>{ki.text.versuch}</p>}
      <p key={ki.text?.merksatz ? 'ki' : 'app'} className={`text-[16px] leading-[22px] ${ki.text?.merksatz ? 'ki-text' : ''}`}><b className="font-semibold">Beim nächsten Mal: </b>{ki.text?.merksatz ?? SIGNAL[r.angriff ? 'angriff' : motiv[0]]}</p>
      {ki.phase !== 'aus' && <div className="-mt-3"><KiFuss stand={ki} /></div>}
      <p className="text-[16px] leading-[22px]"><b className="font-semibold">{THEMEN[motiv[0]].name}: </b>{THEMEN[motiv[0]].text}{motiv.length > 1 && <span className="text-leise"> Außerdem: {motiv.slice(1).map((t) => THEMEN[t].name).join(', ')}.</span>}</p>
      <div className="flex flex-col items-start">
        {r.eroeffnung && <a href={`#/lernen/verzeichnis/${kurzVon(r.eroeffnung)}`} className="flex min-h-9 items-center gap-1.5 text-[14px] text-weg"><BookOpen aria-hidden="true" className="size-4" />So begann die Partie: {r.eroeffnung}</a>}
        {r.angriff && <a href="#/lernen/21" className="flex min-h-9 items-center gap-1.5 text-[14px] text-weg"><GraduationCap aria-hidden="true" className="size-4" />Lektion: Matt vorbereiten</a>}
        <a href={lichessAdresse(r)} target="_blank" rel="noopener noreferrer" className="flex min-h-9 items-center gap-1.5 text-[14px] text-weg"><ExternalLink aria-hidden="true" className="size-4" />{r.eigen ? 'Partie auf Lichess ansehen' : 'Aufgabe auf Lichess öffnen'}</a>
      </div>
    </div>
  )
}

function ThemenBlatt({ offen, onZu, aktuell }: { offen: boolean; onZu: () => void; aktuell: Thema }) {
  const waehle = (t: Thema) => {
    onZu()
    if (t !== aktuell) gehe(`/aufgaben/t/${t}`, { ersetzen: true, art: 'gleich' })
  }
  const feld = (t: Thema) => <Rasterfeld key={t} icon={THEMA_ICON[t]} titel={THEMEN[t].name} gewaehlt={t === aktuell} onClick={() => waehle(t)} />
  return (
    <Blatt titel="Thema wählen" offen={offen} onZu={onZu}>
      <Raster>{feld('mix')}{feld('matt')}{feld('angriff')}{feld('eigen')}</Raster>
      {THEMEN_GRUPPEN.map((g) => (
        <section key={g.titel}>
          <Ueberschrift>{g.titel}</Ueberschrift>
          <Raster>{g.themen.map(feld)}</Raster>
        </section>
      ))}
    </Blatt>
  )
}
