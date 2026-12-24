import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Chess, type Color } from 'chess.js'
import { Ellipsis, Grid2x2, Lightbulb, Pencil, Undo2 } from 'lucide-react'
import { Knopf, Reiter } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { BrettSeite, Knopfleiste, Kopf, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett, type Pfeil } from '../brett/Brett'
import { figurBild } from '../brett/figuren'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { Zugsymbol } from '../brett/Zugsymbol'
import { absicht as absichtZu, stellungFuerDrohung } from '../coach/bester'
import { BEWERTUNGEN, type Bewertung } from '../coach/einstufung'
import { niveauAusStufe } from '../coach/niveau'
import { ZUG_SYMBOLE } from '../coach/symbole'
import { tipps, type Tipp } from '../coach/tipp'
import { gewinnVon } from '../engine/gewinn'
import { stufeZu } from '../engine/stufen'
import { eroeffnungDer } from '../eroeffnung/buch'
import { planAuftrag, zugAuftrag } from '../ki/auftrag'
import { useKiText } from '../ki/useKiText'
import { erzeugeLernfrage, type Lernfrage } from '../lernen/frage'
import type { FelderArt } from '../lernen/felderArten'
import { markierungen } from '../lernen/markierungen'
import { erzeugePlanfrage } from '../lernen/planfrage'
import { gehe } from '../navigation'
import { CoachZug } from '../partie/CoachZug'
import { EloTafel } from '../partie/EloTafel'
import { FelderBlatt } from '../partie/FelderBlatt'
import { ideenAus, lageKurz, lageText, type Ideen } from '../partie/ideen'
import { LernFrage } from '../partie/LernFrage'
import { PartieMenue } from '../partie/PartieMenue'
import { planZu } from '../partie/plan'
import { PlanTafel } from '../partie/PlanTafel'
import { warumUnerlaubt } from '../partie/regeln'
import { partie, useEngineStatus, usePartie } from '../partie/laufend'
import { stellungAus, type PartieEnde, type PartieZustand } from '../partie/steuerung'
import { useVorschau } from '../partie/vorschau'
import { Vorsprung } from '../partie/Vorsprung'
import { Zugleiste } from '../partie/Zugleiste'
import { setzeEinstellung, useEinstellung } from '../speicher/einstellungen'
import { useNiveau } from '../speicher/niveau'
import { spiele, spieleZug } from '../ton/ton'

type Ansicht = 'frage' | 'zug' | 'naechste'
const MELDUNG_MS = 4200
const TIPP_TIEFE = 16
/** Ab dieser Suchtiefe ändert sich der beste Zug nur noch selten. Dann lohnt es sich, ihn erklären zu lassen. */
const KI_TIEFE = 18
/** So lange (in Halbzügen) steht die Eröffnung beim Plan. */
const EROEFFNUNG_BIS = 24
const TIPP_FARBE = 'var(--brett-tipp)'

export function PartieSeite() {
  const z = usePartie()
  useEffect(() => {
    if (!partie.zustand()) gehe('/partie/neu', { ersetzen: true })
    partie.setzeFort()
    return () => partie.pausiere()
  }, [])
  return z ? <Partie key={z.id} z={z} /> : null
}

function Partie({ z }: { z: PartieZustand }) {
  const ich = z.farbe
  const anzahl = z.zuege.length
  const engine = useEngineStatus()
  const wunschReiter = useEinstellung('coachReiter')
  const niveau = useNiveau(niveauAusStufe(z.stufe))

  // Alles Folgende gilt nur für die Stellung, zu der es gehört, und verfällt mit dem nächsten Zug.
  const [blick, setBlick] = useState<{ basis: number; n: number } | null>(null)
  const [tipp, setTipp] = useState<{ basis: number; stufe: number; liste: Tipp[] | null } | null>(null)
  const [frageFertig, setFrageFertig] = useState(-1)
  const [frageOffen, setFrageOffen] = useState<number | null>(null)
  const [planLernfrage, setPlanLernfrage] = useState<{ basis: number; frage: Lernfrage | null } | null>(null)
  const [meldung, setMeldung] = useState<{ text: string } | null>(null)
  const [ideeUci, setIdeeUci] = useState<string | null>(null)
  const [absichtBei, setAbsichtBei] = useState<string | null>(null)
  const [felder, setFelder] = useState<ReadonlySet<FelderArt>>(new Set())
  const [blatt, setBlatt] = useState<'felder' | 'menue' | null>(null)

  const gezeigt = blick?.basis === anzahl ? blick.n : anzahl
  const live = gezeigt === anzahl
  const spiel = useMemo(() => stellungAus(z.zuege.slice(0, gezeigt)), [z.zuege, gezeigt])
  const stellung = spiel.fen()
  const vorschau = useVorschau(`${anzahl}:${gezeigt}`)
  const v = vorschau.aktiv
  const folgezug = v && v.schritt > 0 ? v.folge[v.schritt - 1] : null
  const fen = v ? (folgezug?.nachher ?? v.folge[0].vorher) : stellung
  const amZug = partie.spielerAmZug
  const stift = useStift(fen)

  // ---------- Ton ----------
  const letzteZahl = useRef(anzahl)
  useEffect(() => {
    const vorher = letzteZahl.current
    letzteZahl.current = anzahl
    if (anzahl === vorher + 1) spieleZug(z.zuege[anzahl - 1], ich)
    else if (anzahl < vorher) spiele('zug')
  }, [anzahl, z.zuege, ich])
  const ergebnis = z.ende?.ergebnis ?? null
  const letztesErgebnis = useRef(ergebnis)
  useEffect(() => {
    if (ergebnis && letztesErgebnis.current !== ergebnis) spiele(ergebnis, 380)
    letztesErgebnis.current = ergebnis
  }, [ergebnis])

  useEffect(() => {
    if (!meldung) return
    const t = setTimeout(() => setMeldung(null), MELDUNG_MS)
    return () => clearTimeout(t)
  }, [meldung])

  // ---------- Vorschläge ----------
  const analyse = live ? z.analyse : partie.analyseNach(gezeigt)
  const ichAmZug = spiel.turn() === ich && !spiel.isGameOver()
  const frisch = useMemo(() => (analyse && ichAmZug ? ideenAus(stellung, analyse) : null), [analyse, ichAmZug, stellung])
  // Während der Vorschau bleiben die Ideen stehen, auch wenn Stockfish weiterrechnet.
  const [fest, setFest] = useState<{ stellung: string; ideen: Ideen } | null>(null)
  // Ebenso die Ideen, über die Claude gerade schreibt: Text und Tabelle müssen zusammenpassen.
  const [erklaert, setErklaert] = useState<{ stellung: string; ideen: Ideen; tiefe: number; nachtrag: boolean } | null>(null)
  const hier = erklaert?.stellung === stellung ? erklaert : null
  const ideen = v && fest?.stellung === stellung ? fest.ideen : (hier?.ideen ?? frisch)
  const gewaehlt = Math.max(0, ideen?.ideen.findIndex((i) => i.folge[0].uci === ideeUci) ?? 0)
  // Der Plan gehört zu genau den Zügen, die daneben stehen.
  const bisher = useMemo(() => z.zuege.slice(0, gezeigt), [z.zuege, gezeigt])
  const kurs = useMemo(() => (ideen && ideen.ideen.length > 0 ? planZu(stellung, bisher, { varianten: ideen.ideen.map((i) => i.zeile) }) : null), [ideen, stellung, bisher])
  const drohung = live ? z.drohung : partie.drohungNach(gezeigt)
  const absicht = useMemo(() => {
    const fenGegner = drohung && stellungFuerDrohung(new Chess(stellung))
    return fenGegner && ideen?.ideen[0] ? absichtZu(fenGegner, drohung, ideen.ideen[0].zeile) : null
  }, [drohung, ideen, stellung])
  const absichtAn = absicht !== null && absichtBei === stellung
  const eroeffnung = useMemo(() => (gezeigt > 0 && gezeigt <= EROEFFNUNG_BIS ? eroeffnungDer(bisher) : null), [bisher, gezeigt])

  // ---------- Reiter ----------
  const eigene = z.zuege.map((_, i) => i).filter((i) => i < gezeigt && z.zuege[i].color === ich)
  const brettfrage = useMemo(() => (z.lernmodus && live && amZug ? erzeugeLernfrage(spiel) : null), [z.lernmodus, live, amZug, spiel])
  // Bei jedem zweiten Zug geht es um den Plan, außer es hängt gerade etwas. Dafür muss Stockfish fertig sein.
  // Eine Frage, die schon offen ist, wird nicht mehr ausgetauscht.
  if (brettfrage && !['gefahr', 'beute'].includes(brettfrage.art) && eigene.length % 2 === 1 && planLernfrage?.basis !== anzahl && frageOffen !== anzahl && z.analyse && (!z.rechnet || z.analyse.tiefe >= TIPP_TIEFE)) {
    setPlanLernfrage({ basis: anzahl, frage: erzeugePlanfrage(stellung, z.analyse.varianten, z.zuege.at(-1)) })
  }
  const frage = brettfrage && ((planLernfrage?.basis === anzahl && planLernfrage.frage) || brettfrage)
  const offeneFrage = frage && frageFertig !== anzahl ? frage : null
  const besprochen = live ? (eigene.at(-1) ?? (anzahl > 0 ? anzahl - 1 : null)) : gezeigt > 0 ? gezeigt - 1 : null
  // Im Lernmodus kommt erst der Rückblick auf den letzten Zug, dann die neue Frage.
  const zeigeFrage = offeneFrage !== null && (frageOffen === anzahl || eigene.length === 0)
  const reiter: Ansicht = zeigeFrage ? 'frage' : wunschReiter

  // ---------- Erklärungen von Claude ----------
  const mitKi = useEinstellung('ki').schluessel !== ''
  const ausgerechnet = !live || !z.rechnet
  if (mitKi && !v && reiter === 'naechste' && frisch && frisch.ideen.length > 0 && analyse && (ausgerechnet || analyse.tiefe >= KI_TIEFE)) {
    // Findet Stockfish am Ende doch einen anderen besten Zug, gilt der. Neu erklärt wird er auf Knopfdruck.
    const ueberholt = hier !== null && ausgerechnet && hier.ideen.ideen[0].folge[0].uci !== frisch.ideen[0].folge[0].uci
    if (hier === null || ueberholt) setErklaert({ stellung, ideen: frisch, tiefe: analyse.tiefe, nachtrag: ueberholt })
  }
  const planFrage = useMemo(
    () => (hier && mitKi ? planAuftrag({ fen: stellung, zuege: bisher, ich, ideen: hier.ideen, tiefe: hier.tiefe, kurs, absicht, niveau }) : null),
    [hier, mitKi, stellung, bisher, ich, kurs, absicht, niveau],
  )
  const kiPlan = useKiText(planFrage, live && !hier?.nachtrag && reiter === 'naechste')
  const zugFrage = useMemo(() => {
    if (!mitKi || besprochen === null) return null
    // Erst mit der bewerteten Antwort des Gegners ist das Bild vollständig.
    const vollstaendig = z.urteile[besprochen + 1] || z.ende
    if (!vollstaendig) return null
    const vorher = partie.analyseNach(besprochen)
    const zug = z.zuege[besprochen]
    const kursVorher = vorher && zug.color === ich ? planZu(zug.before, z.zuege.slice(0, besprochen), vorher) : null
    return zugAuftrag({ zuege: z.zuege, urteile: z.urteile, index: besprochen, ich, niveau, kurs: kursVorher })
  }, [mitKi, besprochen, z.urteile, z.ende, z.zuege, ich, niveau])
  const kiZug = useKiText(zugFrage, live && reiter === 'zug' && tipp === null)

  function waehle(r: Ansicht) {
    vorschau.schliesse()
    setTipp(null)
    if (r === 'frage') setFrageOffen(anzahl)
    else {
      setFrageOffen(null)
      // Wer einen anderen Reiter antippt, überspringt die Frage.
      if (zeigeFrage) setFrageFertig(anzahl)
      setzeEinstellung('coachReiter', r)
    }
  }

  function zeige(n: number) {
    vorschau.schliesse()
    const ziel = Math.max(0, Math.min(anzahl, n))
    if (ziel === gezeigt) return
    if (ziel === gezeigt + 1) spieleZug(z.zuege[ziel - 1], ich)
    else spiele('zug')
    setBlick(ziel === anzahl ? null : { basis: anzahl, n: ziel })
  }

  function zurPartie() {
    vorschau.schliesse()
    if (!live) zeige(anzahl)
  }

  function schritteDerIdee(n: number) {
    if (!ideen) return
    if (!v) setFest({ stellung, ideen })
    vorschau.zeige(ideen.ideen[gewaehlt].folge, n)
  }

  // ---------- Tasten ----------
  const blaettere = useRef<(r: -1 | 1) => void>(() => undefined)
  useEffect(() => {
    blaettere.current = (r) => {
      if (v) vorschau.zeige(v.folge, v.schritt + r)
      else zeige(gezeigt + r)
    }
  })
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as Element).closest?.('.brett, dialog, [role="radiogroup"]')) return
      e.preventDefault()
      blaettere.current(e.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [])

  // ---------- Tipp ----------
  const tippStufe = tipp?.basis === anzahl && live && !v ? tipp.stufe : 0
  /** Lernmodus: Unter der Besprechung geht es zur Frage der neuen Stellung. */
  const zurFrage = Boolean(offeneFrage) && live && reiter === 'zug' && besprochen !== null && tippStufe === 0
  // Alle drei Stufen müssen vom selben Zug handeln. Deshalb entstehen sie auf einmal, sobald die Suche tief genug ist.
  if (tipp && tippStufe > 0 && !tipp.liste && amZug && z.analyse && (!z.rechnet || z.analyse.tiefe >= TIPP_TIEFE)) {
    setTipp({ ...tipp, liste: tipps(stellung, z.analyse, z.zuege.at(-1)) })
  }
  const tippAktiv = tippStufe > 0 ? tipp?.liste?.[tippStufe - 1] : undefined

  // ---------- Was auf dem Brett liegt ----------
  const letzter = folgezug?.zug ?? (v ? null : (z.zuege[gezeigt - 1] ?? null))
  const symbole = useMemo(() => {
    if (v) return []
    const liste: { feld: string; art: Bewertung }[] = []
    const urteil = z.urteile[gezeigt - 1]
    const zug = z.zuege[gezeigt - 1]
    if (zug && urteil) liste.push({ feld: zug.to, art: urteil.bewertung })
    const davor = z.zuege[gezeigt - 2]
    const urteilDavor = z.urteile[gezeigt - 2]
    // Das Zeichen des vorigen Zugs bleibt stehen, solange die Figur noch dort steht.
    if (davor && urteilDavor && zug && zug.to !== davor.to) liste.push({ feld: davor.to, art: urteilDavor.bewertung })
    return liste
  }, [v, z.urteile, z.zuege, gezeigt])

  // Hat der Coach zu dieser Stellung schon Züge gezeigt, zählt der nächste eigene nicht für die Elo.
  const geholfenBei = useRef(-1)
  const zeigtZuege = live && amZug && (tippStufe > 0 || (reiter === 'naechste' && Boolean(ideen?.ideen.length)))
  useEffect(() => { if (zeigtZuege) geholfenBei.current = anzahl }, [zeigtZuege, anzahl])

  const pfeile: Pfeil[] = []
  if (tippAktiv?.pfeil) pfeile.push({ ...tippAktiv.pfeil, farbe: 'gruen' })
  else if (!v && reiter === 'naechste' && tippStufe === 0 && ideen?.ideen[gewaehlt]) {
    const { from, to } = ideen.ideen[gewaehlt].folge[0].zug
    if (gewaehlt === 0) for (const w of kurs?.wege ?? []) if (w.von !== from || w.nach !== to) pfeile.push({ ...w, farbe: 'weg' })
    pfeile.push({ von: from, nach: to, farbe: gewaehlt === 0 ? 'gruen' : 'blau' })
    if (absichtAn) pfeile.push({ von: absicht.von, nach: absicht.nach, farbe: 'rot' })
  }
  const flaechen = useMemo(() => {
    const karte = new Map<string, { farbe: string; art: string }>(markierungen(new Chess(fen), felder, ich))
    if (tippAktiv?.feld) karte.set(tippAktiv.feld, { farbe: TIPP_FARBE, art: 'tipp' })
    return karte
  }, [fen, felder, ich, tippAktiv])

  // ---------- Bewertung ----------
  const urteilHier = gezeigt > 0 ? z.urteile[gezeigt - 1] : null
  const gewinnJetzt = analyse && ichAmZug
    ? gewinnVon(analyse.varianten[0])
    : z.ende && live ? { sieg: 100, niederlage: 0, remis: 50 }[z.ende.ergebnis]
      : urteilHier ? (z.zuege[gezeigt - 1].color === ich ? urteilHier.gewinnNachher : 100 - urteilHier.gewinnNachher) : null
  // Solange gerechnet wird, bleibt der letzte bekannte Wert stehen, damit der Balken nicht springt.
  const [bekannterGewinn, setBekannterGewinn] = useState(50)
  if (gewinnJetzt !== null && gewinnJetzt !== bekannterGewinn) setBekannterGewinn(gewinnJetzt)
  const gewinn = gewinnJetzt ?? bekannterGewinn

  /** Der König der Seite, die verloren hat, legt sich am Ende hin. */
  const besiegt: Color | null = !live || v || !z.ende || z.ende.ergebnis === 'remis' ? null : (z.ende.ergebnis === 'niederlage') === (ich === 'w') ? 'w' : 'b'

  let status: ReactNode
  if (z.stoerung) status = <button type="button" className="text-weg underline underline-offset-2" onClick={() => partie.erneut()}>Stockfish antwortet nicht. Erneut versuchen</button>
  else if (v) status = `Vorschau, Zug ${v.schritt} von ${v.folge.length}`
  else if (!live) status = gezeigt === 0 ? 'Ausgangsstellung' : `Stellung nach Zug ${Math.ceil(gezeigt / 2)}`
  else if (z.ende) status = 'Partie beendet'
  else if (engine === 'laedt') status = <>Stockfish wird geladen<Denkpunkte className="ml-1.5" /></>
  else if (!amZug) status = <>Stockfish denkt nach<Denkpunkte className="ml-1.5" /></>
  else status = 'Du bist am Zug'

  const stufe = stufeZu(z.stufe)
  const inDerZeit = Boolean(v) || !live
  /** Die Partie ist zu Ende und ihre letzte Stellung zu sehen. */
  const vorbei = inDerZeit ? null : z.ende

  return (
    <>
      <BrettSeite
        kopf={(
          <Kopf
            bild={<Spielerbild farbe={ich === 'w' ? 'b' : 'w'} dran={live && !v && !z.ende && !amZug} />}
            titel={`Stockfish, Stufe ${stufe.nummer}`}
            unter={<span role="status" className="flex items-center">{status}{live && !v && !z.ende && amZug && anzahl > 1 && <span className="hidden min-[400px]:inline">{`, ${lageKurz(gewinn)}`}</span>}</span>}
            ziel="/"
            neben={inDerZeit
              ? <button type="button" onClick={zurPartie} className="h-full shrink-0 px-4 text-[16px] font-medium text-weg">Zur Partie</button>
              : <span className="pr-3"><Vorsprung fen={fen} ich={ich} /></span>}
          />
        )}
        brett={(
          <Brett
            fen={fen}
            unten={ich}
            letzter={letzter}
            amZug={!inDerZeit && amZug ? ich : null}
            onZug={(von, nach, um) => {
              setMeldung(null)
              return partie.ziehe(von, nach, um, geholfenBei.current === anzahl) !== null
            }}
            onUnerlaubt={(von, nach) => {
              spiele('unerlaubt')
              setMeldung({ text: warumUnerlaubt(fen, von, nach) })
            }}
            // Antippen in der Vorschau führt zurück zur Partie, statt dass scheinbar nichts geht.
            onAntippen={inDerZeit ? zurPartie : undefined}
            pfeile={pfeile}
            markierungen={flaechen}
            symbole={symbole}
            stift={stift}
            gefallen={besiegt}
          />
        )}
        unter={(
          <div className="relative">
            <div role="img" aria-label={`${lageText(gewinn)}. Deine Gewinnchance liegt bei ${Math.round(gewinn)} Prozent.`} className={`h-1.5 overflow-hidden ${ich === 'w' ? 'bg-karte-hoch' : 'bg-text'}`}>
              <div className={`h-full transition-[width] duration-500 ${ich === 'w' ? 'bg-text' : 'bg-karte-hoch'}`} style={{ width: `${gewinn}%` }} />
            </div>
            {meldung && (
              <p role="alert" className="absolute inset-x-2 top-2 z-20 rounded-[8px] bg-text px-3.5 py-2.5 text-[16px] leading-[21px] font-medium text-tinte">{meldung.text}</p>
            )}
            {v ? (
              <Zugleiste name="Züge der Vorschau" zuege={v.folge.map((f) => ({ zug: f.zug }))} gezeigt={v.schritt} onZeige={(n) => vorschau.zeige(v.folge, n)} />
            ) : (
              <Zugleiste name="Züge der Partie" leer="Hier stehen gleich eure Züge" zuege={z.zuege.map((zug, i) => ({ zug, bewertung: z.urteile[i]?.bewertung }))} gezeigt={gezeigt} onZeige={zeige} />
            )}
          </div>
        )}
        seite={(
          <section aria-label="Coach" className="flex min-h-0 flex-1 flex-col">
            {!z.ende && (
              <div className="px-4 pt-1 knapp:pt-0">
                <Reiter<Ansicht>
                  name="Coach"
                  wert={reiter}
                  onChange={waehle}
                  wahl={[
                    ...(offeneFrage ? [{ wert: 'frage' as const, text: 'Frage' }] : []),
                    { wert: 'zug', text: 'Dein Zug' },
                    { wert: 'naechste', text: 'Dein Plan' },
                  ]}
                />
              </div>
            )}
            {/* Neuer Inhalt beginnt immer oben. */}
            {!live && !v && (
              <div className="px-4 pt-3">
                <Knopf art="haupt" className="w-full" onClick={() => { setBlick(null); partie.weiterAb(gezeigt) }}>Ab hier weiterspielen</Knopf>
              </div>
            )}
            <div key={tippStufe > 0 ? `tipp${tippStufe}` : reiter === 'zug' ? `zug${besprochen}` : reiter} className="rollen min-h-0 flex-1 px-4 pt-3.5 pb-5 knapp:pt-2.5">
              {vorbei ? <Ergebnis z={z} ende={vorbei} /> : tippStufe > 0 ? (
                <TippKarte
                  stufe={tippStufe}
                  text={tippAktiv?.text ?? null}
                  onWeiter={() => setTipp((t) => t && { ...t, stufe: t.stufe + 1 })}
                  onZu={() => setTipp(null)}
                />
              ) : reiter === 'frage' && offeneFrage ? (
                <LernFrage
                  key={anzahl}
                  frage={offeneFrage}
                  // Nur diese beiden Fragen nennen in Tipp und Erklärung einen guten Zug.
                  onHilfe={() => { if (offeneFrage.art === 'plan' || offeneFrage.art === 'beute') geholfenBei.current = anzahl }}
                  onFertig={() => { setFrageFertig(anzahl); setFrageOffen(null) }}
                />
              ) : reiter === 'naechste' && !z.ende ? (
                ideen && ideen.ideen.length > 0 ? (
                  <PlanTafel
                    fen={stellung}
                    kurs={kurs}
                    ideen={ideen}
                    gewaehlt={gewaehlt}
                    onIdee={(i) => { vorschau.schliesse(); setIdeeUci(ideen.ideen[i].folge[0].uci) }}
                    schritt={v?.schritt ?? 0}
                    onSchritt={schritteDerIdee}
                    ich={ich}
                    vorzug={z.zuege[gezeigt - 1]}
                    laeuft={vorschau.laeuft}
                    absicht={absicht}
                    absichtAn={absichtAn}
                    onAbsicht={() => { vorschau.schliesse(); setAbsichtBei(absichtAn ? null : stellung) }}
                    eroeffnung={eroeffnung}
                    niveau={niveau}
                    ki={kiPlan}
                    onAbspielen={() => {
                      if (!v) setFest({ stellung, ideen })
                      vorschau.abspielen(ideen.ideen[gewaehlt].folge)
                    }}
                  />
                ) : (
                  <p className="flex items-center gap-2.5 text-[16px] leading-[22px] text-leise">
                    {live ? (amZug ? 'Stockfish sucht die besten Züge für dich' : 'Gleich siehst du hier deine besten Ideen. Stockfish ist noch am Zug') : 'In dieser Stellung war Stockfish am Zug.'}
                    {live && <Denkpunkte />}
                  </p>
                )
              ) : besprochen !== null ? (
                <>
                  <CoachZug zuege={z.zuege} urteile={z.urteile} index={besprochen} ich={ich} niveau={niveau} rechnetNoch={partie.bewertetNoch} vorgabe={z.vorgabe} vorschau={v} onZeige={vorschau.zeige} onZu={vorschau.schliesse} ki={kiZug} />
                  {zurFrage && <div className="mt-4 hidden knapp:block"><Knopf art="haupt" className="w-full" onClick={() => waehle('frage')}>Frage zur neuen Stellung</Knopf></div>}
                </>
              ) : (
                <div className="text-[16px] leading-[22px]">
                  <h2 className="text-[20px] leading-6 font-semibold">{amZug ? 'Eröffne die Partie' : 'Stockfish eröffnet die Partie'}</h2>
                  <p className="mt-1.5">Nach jedem deiner Züge steht hier, wie gut er war, warum das so ist und was besser gewesen wäre.</p>
                  <p className="mt-1.5 text-leise">Unter „Dein Plan“ steht, wohin du gerade gehst und welche Züge dorthin führen.</p>
                </div>
              )}
            </div>
            {/* Auf niedrigen Bildschirmen bliebe darüber kein Platz zum Lesen, dort steht er unter dem Text. */}
            {zurFrage && (
              <div className="shrink-0 border-t border-linie px-4 py-2.5 knapp:hidden">
                <Knopf art="haupt" className="w-full" onClick={() => waehle('frage')}>Frage zur neuen Stellung</Knopf>
              </div>
            )}
          </section>
        )}
        leiste={stift.an ? <Stiftleiste stift={stift} /> : vorbei ? (
          <Knopfleiste name="Nach der Partie">
            <Knopf aria-label="Menü" className="w-[54px] shrink-0 px-0" onClick={() => setBlatt('menue')}><Ellipsis aria-hidden="true" className="size-6" /></Knopf>
            <Knopf className="flex-1" onClick={() => { partie.neustart(); spiele('start') }}>{z.start.length > 0 ? 'Noch einmal' : 'Neue Partie'}</Knopf>
            {anzahl > z.vorgabe && <Knopf art="haupt" className="flex-1" onClick={() => gehe(`/analyse/${z.id}`)}>Analysieren</Knopf>}
          </Knopfleiste>
        ) : (
          <Werkzeugleiste name="Partie">
            <Werkzeug icon={Undo2} text="Zug zurück" onClick={() => { zurPartie(); partie.zurueck() }} disabled={!partie.kannZurueck} />
            <Werkzeug icon={Lightbulb} text="Tipp" aktiv={tippStufe > 0} disabled={!amZug} onClick={() => { zurPartie(); setTipp((t) => (t?.basis === anzahl ? null : { basis: anzahl, stufe: 1, liste: null })) }} />
            <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
            <Werkzeug icon={Grid2x2} text="Felder" aktiv={felder.size > 0} onClick={() => setBlatt('felder')} />
            <Werkzeug icon={Ellipsis} text="Menü" onClick={() => setBlatt('menue')} />
          </Werkzeugleiste>
        )}
      />
      <FelderBlatt offen={blatt === 'felder'} onZu={() => setBlatt(null)} an={felder} onChange={setFelder} spiel={new Chess(fen)} ich={ich} zahl={(art) => markierungen(new Chess(fen), new Set([art]), ich).size} />
      <PartieMenue z={z} offen={blatt === 'menue'} onZu={() => setBlatt(null)} />
    </>
  )
}

export function TippKarte({ stufe, text, onWeiter, onZu }: { stufe: number; text: string | null; onWeiter: () => void; onZu: () => void }) {
  return (
    <section aria-label="Tipp">
      <h2 className="flex items-center gap-2 text-[20px] leading-6 font-semibold"><Lightbulb aria-hidden="true" className="size-5 text-weg" />Tipp {stufe} von 3</h2>
      <p role="status" className="mt-1.5 flex min-h-[42px] items-center gap-2 text-[16px] leading-[22px]">{text ?? <>Stockfish rechnet noch<Denkpunkte /></>}</p>
      <div className="mt-2.5 flex gap-2">
        {stufe < 3 && <Knopf className="flex-1" onClick={onWeiter} disabled={text === null}>Mehr verraten</Knopf>}
        <Knopf className="flex-1" onClick={onZu}>Schließen</Knopf>
      </div>
    </section>
  )
}

/** Der Gegner als Figur auf einem Feld. Ein violetter Rand zeigt, dass er am Zug ist. */
function Spielerbild({ farbe, dran }: { farbe: Color; dran: boolean }) {
  return (
    <span aria-hidden="true" className={`mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-[7px] transition-shadow knapp:size-8 ${farbe === 'w' ? 'bg-dunkel' : 'bg-hell'} ${dran ? 'shadow-[0_0_0_2.5px_var(--color-weg)]' : ''}`}>
      <img src={figurBild(farbe, 'k')} alt="" className="size-8 knapp:size-7" />
    </span>
  )
}

const ENDE: Record<PartieEnde['ergebnis'], string> = { sieg: 'Du hast gewonnen', niederlage: 'Stockfish hat gewonnen', remis: 'Remis' }

function Ergebnis({ z, ende }: { z: PartieZustand; ende: PartieEnde }) {
  const gegner: Color = z.farbe === 'w' ? 'b' : 'w'
  const eigene = z.urteile.filter((u, i) => u && i >= z.vorgabe && z.zuege[i].color === z.farbe).map((u) => u!.bewertung)
  const bilanz = BEWERTUNGEN.map((art) => ({ art, zahl: eigene.filter((b) => b === art).length })).filter((b) => b.zahl > 0)
  const zuege = Math.ceil(z.zuege.length / 2)
  return (
    <section aria-label="Ergebnis">
      <div className="flex items-center gap-3.5">
        <span aria-hidden="true" className={`frisch flex h-14 shrink-0 items-center justify-center rounded-[9px] ${ende.ergebnis === 'remis' ? 'w-[88px]' : 'w-14'} ${(ende.ergebnis === 'niederlage' ? gegner : z.farbe) === 'w' || ende.ergebnis === 'remis' ? 'bg-dunkel' : 'bg-hell'}`}>
          {ende.ergebnis !== 'niederlage' && <img src={figurBild(z.farbe, 'k')} alt="" className="size-12" />}
          {ende.ergebnis !== 'sieg' && <img src={figurBild(gegner, 'k')} alt="" className={ende.ergebnis === 'remis' ? '-ml-3 size-12' : 'size-12'} />}
        </span>
        <div>
          <h2 className="text-[24px] leading-7 font-semibold">{ENDE[ende.ergebnis]}</h2>
          <p className="text-[15px] leading-5 text-leise">{ende.text.startsWith('Schachmatt') ? `Schachmatt nach ${zuege} ${zuege === 1 ? 'Zug' : 'Zügen'}` : ende.text}</p>
        </div>
      </div>
      <EloTafel z={z} />
      {bilanz.length > 0 && (
        <ul aria-label="Deine Züge" className="mt-3.5 flex flex-wrap gap-x-4 gap-y-2">
          {bilanz.map(({ art, zahl }) => (
            <li key={art} aria-label={`${ZUG_SYMBOLE[art].titel}: ${zahl}`} className="flex items-center gap-1.5 text-[17px] font-medium tabular-nums">
              <Zugsymbol art={art} stumm className="size-[22px]" />{zahl}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
