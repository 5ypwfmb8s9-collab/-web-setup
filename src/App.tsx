import { useEffect, useMemo, useRef, useState } from 'react'
import type { Chess, Move, Square } from 'chess.js'
import { EngineClient, type Analyseergebnis } from './engine/EngineClient'
import { bewerteZug, type Bewertung, type CoachUrteil } from './coach/coach'
import { ZUG_SYMBOLE } from './coach/symbole'
import {
  baueSpiel,
  spielende,
  zielfelder,
  zugAusfuehren,
  zugPruefen,
  type Umwandlung,
} from './game/rules'
import { Brett } from './ui/Brett'
import { STANDARD_STUFE, stufeZu } from './engine/stufen'
import { erstellePgn } from './game/pgn'
import { StaerkeWahl } from './ui/StaerkeWahl'
import { FelderPanel } from './ui/FelderPanel'
import type { FelderArt } from './lernen/felderArten'
import { LernPanel } from './ui/LernPanel'
import { aussenposten, laeuferUrteile, offeneDiagonalen, schwacheFelder, zentrumsKontrolle } from './lernen/felder'
import { erzeugeLernfrage } from './lernen/frage'
import { CoachPanel } from './ui/CoachPanel'
import { AnalyseAnsicht } from './ui/AnalyseAnsicht'

const MENSCH = 'w' as const
/** Suchtiefe für die Analyse des Coachs. */
const ANALYSE_TIEFE = 10

const UMWANDLUNGEN: { wert: Umwandlung; text: string }[] = [
  { wert: 'q', text: 'Dame' },
  { wert: 'r', text: 'Turm' },
  { wert: 'b', text: 'Läufer' },
  { wert: 'n', text: 'Springer' },
]

function uciVon(z: Move): string {
  return z.from + z.to + (z.promotion ?? '')
}

export default function App() {
  const [verlauf, setVerlauf] = useState<Move[]>([])
  /** Bewertung jedes Zugs nach seiner Nummer im Verlauf (0 = erster Zug). */
  const [bewertungen, setBewertungen] = useState<Record<number, Bewertung>>({})
  const [auswahl, setAuswahl] = useState<Square | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [umwandlung, setUmwandlung] = useState<{ von: Square; nach: Square } | null>(null)
  const [engineStatus, setEngineStatus] = useState<'laedt' | 'bereit' | 'fehler'>('laedt')
  const [engineAmZug, setEngineAmZug] = useState(false)
  const [urteil, setUrteil] = useState<CoachUrteil | null>(null)
  const [stufe, setStufe] = useState(STANDARD_STUFE)
  const [stufenWahlOffen, setStufenWahlOffen] = useState(false)
  const [pgnOffen, setPgnOffen] = useState(false)
  const [felder, setFelder] = useState<Record<FelderArt, boolean>>({
    schwachHell: false,
    schwachDunkel: false,
    aussenposten: false,
    diagonalen: false,
    laeufer: false,
    zentrum: false,
  })
  const [lernmodus, setLernmodus] = useState(false)
  const [vorabAnalyse, setVorabAnalyse] = useState<{ fen: string; ergebnis: Analyseergebnis | null } | null>(null)

  const engineRef = useRef<EngineClient | null>(null)
  /** Erhöht sich bei Zug zurück und Neues Spiel. Alte Antworten werden dann verworfen. */
  const sitzungRef = useRef(0)

  const spiel = useMemo(() => baueSpiel(verlauf), [verlauf])
  const fen = spiel.fen()
  const ende = spielende(spiel)
  const menschAmZug = spiel.turn() === MENSCH
  const gesperrt =
    engineStatus !== 'bereit' || engineAmZug || !menschAmZug || ende.ende || umwandlung !== null
  const ziele = auswahl ? zielfelder(spiel, auswahl) : []
  const letzteZugDaten = verlauf.at(-1)
  const letzter = letzteZugDaten ? { von: letzteZugDaten.from, nach: letzteZugDaten.to } : null
  const schachFeld = spiel.inCheck() ? findeKoenig(spiel) : null
  const pfeil = urteil?.besserZug ? { von: urteil.besserZug.von as Square, nach: urteil.besserZug.nach as Square } : null

  // Engine einmal starten und beim Verlassen der Seite beenden.
  useEffect(() => {
    let e: EngineClient
    try {
      e = new EngineClient()
    } catch {
      setEngineStatus('fehler')
      return
    }
    engineRef.current = e
    e.init()
      .then(() => {
        if (engineRef.current === e) setEngineStatus('bereit')
      })
      .catch(() => {
        if (engineRef.current === e) setEngineStatus('fehler')
      })
    return () => {
      e.beenden()
      if (engineRef.current === e) engineRef.current = null
    }
  }, [])

  // Vorab-Analyse für die Stellung, in der du am Zug bist. Sie speist den Coach.
  useEffect(() => {
    const e = engineRef.current
    if (engineStatus !== 'bereit' || !menschAmZug || ende.ende || !e) return
    if (vorabAnalyse?.fen === fen) return
    let aktiv = true
    e.analysiere(fen, ANALYSE_TIEFE).then((ergebnis) => {
      if (aktiv) setVorabAnalyse({ fen, ergebnis })
    })
    return () => {
      aktiv = false
    }
  }, [fen, engineStatus, menschAmZug, ende.ende, vorabAnalyse?.fen])

  async function zugMensch(von: Square, nach: Square, wahl?: Umwandlung) {
    const e = engineRef.current
    if (!e || gesperrt) return
    const pruefung = zugPruefen(spiel, von, nach)
    if (!pruefung.legal) {
      setMeldung('Dieser Zug ist nicht erlaubt.')
      setAuswahl(null)
      return
    }
    if (pruefung.umwandlungNoetig && !wahl) {
      setUmwandlung({ von, nach })
      return
    }

    const kopie = baueSpiel(verlauf)
    const zug = zugAusfuehren(kopie, von, nach, wahl)
    if (!zug) {
      setMeldung('Dieser Zug ist nicht erlaubt.')
      return
    }
    const fenVorher = fen
    const fenNach = kopie.fen()
    const sitzung = sitzungRef.current

    const zugNummer = verlauf.length
    setVerlauf((alt) => [...alt, zug])
    setAuswahl(null)
    setUmwandlung(null)
    setMeldung(null)
    setUrteil(null)
    setEngineAmZug(true)

    const vorher =
      vorabAnalyse?.fen === fenVorher ? vorabAnalyse.ergebnis : await e.analysiere(fenVorher, ANALYSE_TIEFE)
    const nachher = await e.analysiere(fenNach, ANALYSE_TIEFE)
    if (sitzung !== sitzungRef.current) return

    const urteilDu = bewerteZug({
      fenVorher,
      zugUci: uciVon(zug),
      bestzugUci: vorher?.bestzug ?? null,
      analyseVorher: vorher?.info ?? null,
      analyseNachher: nachher?.info ?? null,
      zweitAnalyse: vorher?.zweit ?? null,
    })
    setUrteil(urteilDu)
    setBewertungen((alt) => ({ ...alt, [zugNummer]: urteilDu.bewertung }))

    const st = stufeZu(stufe)
    const antwort = await e.engineZug(fenNach, st.skill, st.bedenkzeitMs)
    if (sitzung !== sitzungRef.current) return
    if (!antwort) {
      setEngineAmZug(false)
      setMeldung('Die Engine hat keinen Zug geliefert.')
      return
    }
    const engineZug = zugAusfuehren(
      kopie,
      antwort.slice(0, 2) as Square,
      antwort.slice(2, 4) as Square,
      antwort.length === 5 ? (antwort[4] as Umwandlung) : undefined,
    )
    if (engineZug) setVerlauf((alt) => [...alt, engineZug])
    setEngineAmZug(false)

    // Auch der Zug der Engine bekommt ein Symbol: Bewertung aus der Stellung vor und nach ihrem Zug.
    if (engineZug && nachher?.info) {
      const danach = await e.analysiere(kopie.fen(), ANALYSE_TIEFE)
      if (sitzung !== sitzungRef.current || !danach?.info) return
      try {
        const urteilEngine = bewerteZug({
          fenVorher: fenNach,
          zugUci: antwort,
          bestzugUci: nachher.bestzug,
          analyseVorher: nachher.info,
          analyseNachher: danach.info,
          zweitAnalyse: nachher.zweit,
        })
        setBewertungen((alt) => ({ ...alt, [zugNummer + 1]: urteilEngine.bewertung }))
      } catch {
        // Der Zug passt nicht zur Stellung: kein Symbol.
      }
    }
  }

  function zugZurueck() {
    sitzungRef.current++
    engineRef.current?.abbrechen()
    setEngineAmZug(false)
    setUmwandlung(null)
    setAuswahl(null)
    setUrteil(null)
    setMeldung(null)
    const laenge = verlauf.length
    const neueLaenge = laenge === 0 ? 0 : laenge % 2 === 1 ? laenge - 1 : laenge - 2
    setVerlauf((alt) => alt.slice(0, neueLaenge))
    setBewertungen((alt) => Object.fromEntries(Object.entries(alt).filter(([k]) => Number(k) < neueLaenge)))
  }

  function neuePartie(nummer: number) {
    sitzungRef.current++
    engineRef.current?.abbrechen()
    setEngineAmZug(false)
    setUmwandlung(null)
    setAuswahl(null)
    setUrteil(null)
    setMeldung(null)
    setStufenWahlOffen(false)
    setPgnOffen(false)
    setStufe(nummer)
    setVerlauf([])
    setBewertungen({})
    engineRef.current?.neuePartie()
  }

  const markierungen = useMemo(() => baueMarkierungen(spiel, felder), [spiel, felder])
  const laeuferTexte = useMemo(() => laeuferUrteile(spiel).map((u) => u.text), [spiel])
  const zentrumText = useMemo(
    () =>
      'Zentrum (Angreifer Weiß : Schwarz): ' +
      zentrumsKontrolle(spiel)
        .map((z) => `${z.feld} ${z.weiss}:${z.schwarz}`)
        .join(' · '),
    [spiel],
  )
  const lernfrage = useMemo(
    () => (lernmodus && menschAmZug && !ende.ende ? erzeugeLernfrage(spiel) : null),
    [spiel, lernmodus, menschAmZug, ende.ende],
  )

  function felderUmschalten(art: FelderArt) {
    setFelder((alt) => ({ ...alt, [art]: !alt[art] }))
  }

  const aktuelleStufe = stufeZu(stufe)
  const pgn = erstellePgn(verlauf, `Stufe ${aktuelleStufe.nummer} ${aktuelleStufe.name}`)

  function pgnHerunterladen() {
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'zentrum-partie.pgn'
    link.click()
    URL.revokeObjectURL(url)
  }

  const zugliste = verlauf.map((z, i) => {
    const b = bewertungen[i]
    const text = b ? `${z.san} ${ZUG_SYMBOLE[b].text}` : z.san
    return i % 2 === 0 ? `${i / 2 + 1}. ${text}` : text
  })
  // Symbol am Zielfeld des letzten Zugs
  const letzterIndex = verlauf.length - 1
  const zugSymbol =
    letzterIndex >= 0 && bewertungen[letzterIndex]
      ? { feld: verlauf[letzterIndex].to as Square, ...ZUG_SYMBOLE[bewertungen[letzterIndex]] }
      : null

  const endeText = ende.ende ? ende.text : null
  const engineText =
    engineStatus === 'laedt'
      ? 'Stockfish wird geladen …'
      : engineStatus === 'fehler'
        ? 'Die Engine konnte nicht geladen werden.'
        : engineAmZug
          ? 'Stockfish denkt nach …'
          : 'Stockfish ist bereit.'

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-stone-900 p-4 text-stone-100">
      <header className="flex items-center gap-3">
        <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="6" fill="#1c1917" />
          <rect x="8" y="8" width="20" height="20" fill="#065f46" />
          <rect x="14" y="14" width="8" height="8" fill="#fbbf24" />
        </svg>
        <div>
          <h1 className="text-xl font-bold leading-tight">Zentrum</h1>
          <p className="text-xs text-stone-400">
            Schach lernen wie starke Spieler denken · Stufe {aktuelleStufe.nummer} {aktuelleStufe.name}
          </p>
        </div>
      </header>

      <p className="text-sm text-stone-400" role="status">
        {engineText}
      </p>

      <Brett
        spiel={spiel}
        auswahl={auswahl}
        ziele={ziele}
        letzter={letzter}
        schach={schachFeld}
        pfeil={pfeil}
        markierungen={markierungen}
        zugSymbol={zugSymbol}
        gesperrt={gesperrt}
        onZug={(von, nach) => zugMensch(von, nach)}
        onAuswahl={setAuswahl}
      />

      {umwandlung && (
        <div className="rounded-xl bg-stone-800 p-3" role="dialog" aria-label="Umwandlung wählen">
          <p className="mb-2 font-semibold">Welche Figur soll der Bauer werden?</p>
          <div className="grid grid-cols-4 gap-2">
            {UMWANDLUNGEN.map((u) => (
              <button
                key={u.wert}
                type="button"
                className="rounded-lg bg-stone-700 px-2 py-3 font-medium hover:bg-stone-600"
                onClick={() => zugMensch(umwandlung.von, umwandlung.nach, u.wert)}
              >
                {u.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {meldung && (
        <p className="rounded-lg bg-red-950/60 p-2 text-red-200" role="alert">
          {meldung}
        </p>
      )}
      {endeText && (
        <p className="rounded-lg bg-stone-800 p-3 text-lg font-semibold" role="status">
          {endeText}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={zugZurueck}
          disabled={verlauf.length === 0}
          className="flex-1 rounded-lg bg-stone-700 py-3 font-medium disabled:opacity-40"
        >
          Zug zurück
        </button>
        <button
          type="button"
          onClick={() => setStufenWahlOffen((v) => !v)}
          className="flex-1 rounded-lg bg-emerald-700 py-3 font-medium"
        >
          Neues Spiel
        </button>
        <button
          type="button"
          onClick={() => neuePartie(stufe)}
          className="flex-1 rounded-lg bg-stone-700 py-3 font-medium"
        >
          Neustart
        </button>
      </div>

      {stufenWahlOffen && (
        <StaerkeWahl
          aktuell={stufe}
          onWaehlen={(nummer) => neuePartie(nummer)}
          onAbbrechen={() => setStufenWahlOffen(false)}
        />
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setLernmodus((v) => !v)}
          aria-pressed={lernmodus}
          className={`flex-1 rounded-lg py-2 font-medium ${lernmodus ? 'bg-sky-700' : 'bg-stone-700'}`}
        >
          Lernmodus {lernmodus ? 'an' : 'aus'}
        </button>
      </div>

      {lernfrage && <LernPanel key={fen} frage={lernfrage} />}

      <CoachPanel urteil={urteil} arbeitet={engineAmZug} />

      <FelderPanel
        an={felder}
        onUmschalten={felderUmschalten}
        laeuferTexte={laeuferTexte}
        zentrumText={zentrumText}
      />

      <section className="rounded-xl bg-stone-800 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-400">Züge</h2>
        <p className="mt-2 min-h-6 text-stone-200" data-testid="zugliste">
          {zugliste.length ? zugliste.join('  ') : 'Noch keine Züge.'}
        </p>
      </section>

      <section className="rounded-xl bg-stone-800 p-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPgnOffen((v) => !v)}
            className="flex-1 rounded-lg bg-stone-700 py-2 font-medium"
            aria-expanded={pgnOffen}
          >
            PGN {pgnOffen ? 'ausblenden' : 'anzeigen'}
          </button>
          <button
            type="button"
            onClick={pgnHerunterladen}
            disabled={verlauf.length === 0}
            className="flex-1 rounded-lg bg-stone-700 py-2 font-medium disabled:opacity-40"
          >
            PGN speichern
          </button>
        </div>
        {pgnOffen && (
          <textarea
            readOnly
            aria-label="PGN der Partie"
            data-testid="pgn"
            value={pgn}
            rows={8}
            className="mt-3 w-full rounded-lg bg-stone-900 p-2 font-mono text-xs text-stone-200"
          />
        )}
      </section>
      <section className="rounded-xl bg-stone-800 p-4">
        <h2 className="mb-3 font-semibold">Partie-Analyse</h2>
        <AnalyseAnsicht
          uciZuege={verlauf.map((z) => z.from + z.to + (z.promotion ?? ''))}
          pgn={pgn}
          stufeName={stufeZu(stufe).name}
          auswerter={(fen) => (engineRef.current ? engineRef.current.analysiere(fen, 10) : Promise.resolve(null))}
          verfuegbar={engineStatus === 'bereit' && !engineAmZug}
        />
      </section>
    </main>
  )
}

function baueMarkierungen(
  spiel: Chess,
  an: Record<FelderArt, boolean>,
): Map<Square, { farbe: string; art: string }> {
  const karte = new Map<Square, { farbe: string; art: string }>()
  const setze = (feld: Square, farbe: string, art: string) => {
    if (!karte.has(feld)) karte.set(feld, { farbe, art })
  }
  const rot = 'rgba(248,113,113,0.45)'
  const blau = 'rgba(56,189,248,0.4)'
  if (an.schwachHell || an.schwachDunkel) {
    for (const farbe of ['b', 'w'] as const) {
      const f = farbe === 'b' ? rot : blau
      if (an.schwachHell) schwacheFelder(spiel, farbe, true).forEach((x) => setze(x, f, 'schwachHell'))
      if (an.schwachDunkel) schwacheFelder(spiel, farbe, false).forEach((x) => setze(x, f, 'schwachDunkel'))
    }
  }
  if (an.aussenposten) {
    aussenposten(spiel).forEach((a) => setze(a.feld, 'rgba(251,191,36,0.55)', 'aussenposten'))
  }
  if (an.diagonalen) {
    offeneDiagonalen(spiel).forEach((x) => setze(x, 'rgba(125,211,252,0.3)', 'diagonalen'))
  }
  if (an.laeufer) {
    for (const u of laeuferUrteile(spiel)) {
      if (u.urteil === 'eingeschränkt') setze(u.feld, rot, 'laeufer')
      if (u.urteil === 'aktiv') setze(u.feld, 'rgba(52,211,153,0.5)', 'laeufer')
    }
  }
  if (an.zentrum) {
    for (const z of zentrumsKontrolle(spiel)) {
      const farbe = z.weiss > z.schwarz ? blau : z.schwarz > z.weiss ? rot : 'rgba(168,162,158,0.35)'
      setze(z.feld, farbe, 'zentrum')
    }
  }
  return karte
}

function findeKoenig(spiel: ReturnType<typeof baueSpiel>): Square | null {
  const farbe = spiel.turn()
  for (const zeile of spiel.board()) {
    for (const feld of zeile) {
      if (feld && feld.type === 'k' && feld.color === farbe) return feld.square
    }
  }
  return null
}
