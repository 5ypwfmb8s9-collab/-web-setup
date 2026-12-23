import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Color, Move } from 'chess.js'
import { Chess } from 'chess.js'
import { ArrowLeft, CircleCheck, CircleX, Copy, Eye, Lightbulb, Pencil, RefreshCw, Share } from 'lucide-react'
import { GewinnKurve } from '../analyse/GewinnKurve'
import { istAktuell, wertePartieAus } from '../analyse/auswerten'
import type { PartieAnalyse } from '../analyse/partie'
import { Knopf, Segmente } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { ZugBild } from '../bausteine/LinienRaster'
import { BrettSeite, Kopf, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett } from '../brett/Brett'
import { MiniBrett } from '../brett/MiniBrett'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { Zugsymbol } from '../brett/Zugsymbol'
import { BEWERTUNGEN, SCHLECHT, type Bewertung } from '../coach/einstufung'
import { KATEGORIEN } from '../coach/kategorien'
import { niveauAusStufenname, type Niveau } from '../coach/niveau'
import { textZumZug } from '../coach/texte'
import { tipps, type Tipp } from '../coach/tipp'
import { sanDeutsch, spieleUci, uciVon, zugInWorten } from '../game/notation'
import { zugAuftrag } from '../ki/auftrag'
import { KiFuss } from '../ki/KiFuss'
import { useKiText } from '../ki/useKiText'
import { gehe, useOrt } from '../navigation'
import { CoachZug } from '../partie/CoachZug'
import { warumUnerlaubt } from '../partie/regeln'
import { kopiere, teileDatei } from '../partie/teilen'
import { useVorschau } from '../partie/vorschau'
import { Zugleiste } from '../partie/Zugleiste'
import { useNiveau } from '../speicher/niveau'
import { partieLesen, type GespeichertePartie } from '../speicher/partien'
import { bereiteVor, beurteileVersuch, verwerfeVorbereitung } from '../taktik/widerlegung'
import { spiele, spieleZug } from '../ton/ton'

type Reiter = 'ueberblick' | 'zug' | 'fehler'

export function AnalyseSeite() {
  const { teile: [, id] } = useOrt()
  const [stand, setStand] = useState<{ id: string; p: GespeichertePartie | null } | null>(null)
  useEffect(() => {
    let da = true
    void partieLesen(id).then((p) => da && setStand({ id, p: p ?? null }))
    return () => { da = false }
  }, [id])
  if (stand?.id !== id) return <Rahmen><p className="flex items-center gap-2 text-leise">Partie wird geladen<Denkpunkte /></p></Rahmen>
  if (!stand.p || stand.p.uci.length === 0) {
    return (
      <Rahmen>
        <p>Diese Partie ist auf diesem Gerät nicht gespeichert.</p>
        <Knopf art="haupt" className="mt-3" onClick={() => gehe('/', { ersetzen: true })}>Zur Startseite</Knopf>
      </Rahmen>
    )
  }
  return <Analyse key={id} p={stand.p} />
}

function Rahmen({ children }: { children: ReactNode }) {
  return (
    <main className="fixed inset-0 bg-grund pt-[var(--oben)]">
      <Kopf titel="Partie-Analyse" ziel="/" />
      <div className="p-4 text-[16px] leading-6">{children}</div>
    </main>
  )
}

function Analyse({ p }: { p: GespeichertePartie }) {
  const ich: Color = p.farbe ?? 'w'
  const niveau = useNiveau(niveauAusStufenname(p.stufe))
  const zuege = useMemo(() => {
    const spiel = new Chess()
    return p.uci.map((u) => spieleUci(spiel, u)).filter((z): z is Move => z !== null)
  }, [p])
  const [a, setA] = useState<PartieAnalyse | null>(istAktuell(p.auswertung, p) ? p.auswertung : null)
  const [anteil, setAnteil] = useState(0)
  const [fehlschlag, setFehlschlag] = useState(false)
  const [versuch, setVersuch] = useState(0)
  const [gezeigt, setGezeigt] = useState(zuege.length)
  const [reiter, setReiter] = useState<Reiter>('ueberblick')
  const [uebung, setUebung] = useState<number | null>(null)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [gedreht, setGedreht] = useState(false)
  const fertig = a !== null
  useEffect(() => {
    if (fertig) return
    let weg = false
    wertePartieAus(p, (x) => !weg && setAnteil(x), () => weg).then(
      (e) => { if (!weg && e) setA(e) },
      () => !weg && setFehlschlag(true),
    )
    return () => { weg = true }
  }, [p, fertig, versuch])

  const vorschau = useVorschau(String(gezeigt))
  const v = vorschau.aktiv
  const folgezug = v && v.schritt > 0 ? v.folge[v.schritt - 1] : null
  const zug = zuege[gezeigt - 1]
  const stellung = zug?.after ?? zuege[0].before
  const urteil = gezeigt > 0 ? a?.zuege[gezeigt - 1] : undefined
  const fen = v ? (folgezug?.nachher ?? v.folge[0].vorher) : stellung
  const stift = useStift(fen)
  const kiZug = useKiText(useMemo(() => (a && gezeigt > 0 ? zugAuftrag({ zuege, urteile: a.zuege, index: gezeigt - 1, ich, niveau }) : null), [a, gezeigt, zuege, ich, niveau]), false)

  useEffect(() => {
    if (!meldung) return
    const t = setTimeout(() => setMeldung(null), 3500)
    return () => clearTimeout(t)
  }, [meldung])

  function zeige(n: number) {
    vorschau.schliesse()
    const ziel = Math.max(0, Math.min(zuege.length, n))
    if (ziel === gezeigt) return
    if (ziel === gezeigt + 1) spieleZug(zuege[ziel - 1])
    else spiele('zug')
    setGezeigt(ziel)
  }
  const blaettere = useRef<(r: -1 | 1) => void>(() => undefined)
  useEffect(() => {
    blaettere.current = (r) => {
      if (uebung !== null) return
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

  if (a && uebung !== null) {
    const i = a.fehler.indexOf(uebung)
    const naechster = a.fehler[i + 1]
    return (
      <FehlerUebung
        key={uebung}
        a={a}
        h={uebung}
        zuege={zuege}
        niveau={niveau}
        nummer={`Fehler ${i + 1} von ${a.fehler.length}`}
        onZurueck={() => { setUebung(null); setReiter('fehler') }}
        onWeiter={naechster === undefined ? null : () => setUebung(naechster)}
      />
    )
  }

  const datum = new Date(p.datum).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })
  return (
    <BrettSeite
      kopf={(
        <Kopf
          titel="Partie-Analyse"
          unter={v ? `Vorschau, Zug ${v.schritt} von ${v.folge.length}` : `Gegen Stockfish, ${p.stufe}, ${datum}`}
          ziel="/"
          neben={v ? <button type="button" onClick={vorschau.schliesse} className="h-full shrink-0 px-3 text-[15px] font-medium text-orange">Zur Partie</button> : undefined}
        />
      )}
      brett={(
        <Brett
          fen={fen}
          unten={gedreht === (ich === 'w') ? 'b' : 'w'}
          letzter={folgezug?.zug ?? (v ? null : (zug ?? null))}
          symbole={!v && zug && urteil ? [{ feld: zug.to, art: urteil.bewertung }] : []}
          onAntippen={v ? vorschau.schliesse : undefined}
          stift={stift}
        />
      )}
      unter={(
        <div className="relative">
          {v
            ? <Zugleiste name="Züge der Vorschau" zuege={v.folge.map((f) => ({ zug: f.zug }))} gezeigt={v.schritt} onZeige={(n) => vorschau.zeige(v.folge, n)} />
            : <Zugleiste name="Züge der Partie" zuege={zuege.map((z, i) => ({ zug: z, bewertung: a?.zuege[i].bewertung }))} gezeigt={gezeigt} onZeige={(n) => { zeige(n); if (reiter === 'fehler') setReiter('zug') }} />}
          {meldung && <p role="status" className="absolute inset-x-2 top-1 z-20 rounded-[10px] bg-karte-hoch px-3 py-2 text-[14.5px] leading-[19px] shadow-lg">{meldung}</p>}
        </div>
      )}
      seite={(
        <section aria-label="Auswertung" className="flex min-h-0 flex-1 flex-col">
          {a && (
            <div className="px-3 pt-2.5 knapp:pt-1.5">
              <Segmente<Reiter>
                name="Auswertung"
                klein
                wert={reiter}
                onChange={(r) => { vorschau.schliesse(); setReiter(r) }}
                wahl={[{ wert: 'ueberblick', text: 'Überblick' }, { wert: 'zug', text: 'Zug für Zug' }, { wert: 'fehler', text: `Fehler üben` }]}
              />
            </div>
          )}
          <div key={a ? (reiter === 'zug' ? `zug${gezeigt}` : reiter) : 'warten'} className="rollen min-h-0 flex-1 px-3.5 pt-3 pb-4 knapp:pt-2">
            {!a ? (
              <Warten anteil={anteil} fehlschlag={fehlschlag} onErneut={() => { setFehlschlag(false); setAnteil(0); setVersuch((n) => n + 1) }} />
            ) : reiter === 'ueberblick' ? (
              <Ueberblick a={a} ich={ich} gezeigt={gezeigt} onZeige={zeige} zuege={zuege} />
            ) : reiter === 'zug' ? (
              gezeigt === 0
                ? <p className="text-[15px] leading-[21px]">Das ist die Ausgangsstellung. Tippe unter dem Brett auf den Pfeil nach rechts, um die Partie Zug für Zug durchzugehen.</p>
                : <CoachZug zuege={zuege.slice(0, gezeigt + 1)} urteile={a.zuege} index={gezeigt - 1} ich={ich} niveau={niveau} nachDerPartie vorschau={v} onZeige={vorschau.zeige} onZu={vorschau.schliesse} ki={kiZug} />
            ) : (
              <Fehlerliste a={a} ich={ich} zuege={zuege} onUeben={setUebung} />
            )}
          </div>
        </section>
      )}
      leiste={stift.an ? <Stiftleiste stift={stift} /> : (
        <Werkzeugleiste name="Analyse">
          <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
          <Werkzeug icon={RefreshCw} text="Drehen" onClick={() => setGedreht(!gedreht)} />
          <Werkzeug icon={Copy} text="Kopieren" onClick={() => void kopiere(p.pgn).then((ok) => setMeldung(ok ? 'Die Züge sind kopiert.' : 'Kopieren ist hier nicht erlaubt. Speichere die Datei.'))} />
          <Werkzeug icon={Share} text="PGN-Datei" onClick={() => void teileDatei('zentrum-partie.pgn', p.pgn).then((r) => setMeldung(r === 'abgebrochen' ? null : r === 'geteilt' ? 'Die Datei ist geteilt.' : 'Die Datei ist gespeichert.'))} />
        </Werkzeugleiste>
      )}
    />
  )
}

function Warten({ anteil, fehlschlag, onErneut }: { anteil: number; fehlschlag: boolean; onErneut: () => void }) {
  if (fehlschlag) {
    return (
      <div className="text-[15.5px] leading-[22px]">
        <p>Stockfish hat nicht geantwortet, die Analyse wurde nicht fertig.</p>
        <Knopf art="haupt" className="mt-3" onClick={onErneut}>Erneut versuchen</Knopf>
      </div>
    )
  }
  return (
    <div className="pt-2">
      <h2 className="text-[17px] font-semibold">Stockfish geht deine Partie durch</h2>
      <div role="progressbar" aria-label="Fortschritt der Analyse" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(anteil * 100)} className="mt-3 h-[8px] overflow-hidden rounded-full bg-[#46331f]">
        <div className="h-full rounded-full bg-orange transition-[width] duration-300" style={{ width: `${anteil * 100}%` }} />
      </div>
      <p className="mt-2 text-[14px] text-leise">{Math.round(anteil * 100)} Prozent. Du kannst dir die Züge schon ansehen.</p>
    </div>
  )
}

function Ueberblick({ a, ich, gezeigt, onZeige, zuege }: { a: PartieAnalyse; ich: Color; gezeigt: number; onZeige: (n: number) => void; zuege: Move[] }) {
  const gegner = ich === 'w' ? 'b' : 'w'
  const zahl = (art: Bewertung, farbe: Color) => a.zuege.filter((z) => z.bewertung === art && z.farbe === farbe).length
  const marken = a.fehler.map((h) => ({ n: h + 1, art: a.zuege[h].bewertung }))
  return (
    <div>
      <GewinnKurve
        kurve={a.kurve}
        gezeigt={gezeigt}
        onZeige={onZeige}
        marken={marken}
        text={(n) => (n === 0 ? 'Ausgangsstellung' : `Zug ${Math.ceil(n / 2)}, ${zugInWorten(zuege[n - 1])}`)}
      />
      <table className="mt-3 w-full text-[15px]">
        <thead>
          <tr className="text-[13.5px] text-leise">
            <th scope="col" className="pb-1 text-left font-normal"><span className="sr-only">Art</span></th>
            <th scope="col" className="w-20 pb-1 text-right font-normal">Du</th>
            <th scope="col" className="w-24 pb-1 text-right font-normal">Stockfish</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className="py-1.5 text-left text-[16px] font-semibold">Genauigkeit</th>
            {[ich, gegner].map((f) => <td key={f} className="py-1.5 text-right text-[19px] font-semibold tabular-nums">{a.genauigkeit[f as 'w' | 'b'].toLocaleString('de-DE', { maximumFractionDigits: 0 })} %</td>)}
          </tr>
          {BEWERTUNGEN.filter((art) => zahl(art, ich) + zahl(art, gegner) > 0).map((art) => (
            <tr key={art} className="border-t-[0.5px] border-linie">
              <th scope="row" className="py-[7px] text-left font-normal"><span className="flex items-center gap-2.5"><Zugsymbol art={art} stumm className="size-[21px]" />{KATEGORIEN[art].name}</span></th>
              <td className="text-right tabular-nums">{zahl(art, ich)}</td>
              <td className="text-right text-leise tabular-nums">{zahl(art, gegner)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Fehlerliste({ a, ich, zuege, onUeben }: { a: PartieAnalyse; ich: Color; zuege: Move[]; onUeben: (h: number) => void }) {
  if (a.fehler.length === 0) return <p className="text-[15.5px] leading-[22px]">In dieser Partie hast du keinen groben Fehler gemacht. Stark!</p>
  return (
    <>
      <p className="mb-2 text-[15px] leading-[21px] text-leise">{a.fehler.length === 1 ? 'Dein wichtigster Fehler als Übung. Findest du den besseren Zug?' : `Deine ${a.fehler.length} wichtigsten Fehler als Übung. Findest du jeweils den besseren Zug?`}</p>
      <ul>
        {a.fehler.map((h) => {
          const z = a.zuege[h]
          return (
            <li key={h}>
              <button type="button" onClick={() => onUeben(h)} className="-mx-1.5 flex w-[calc(100%+12px)] items-center gap-3 rounded-[12px] p-1.5 text-left hover:bg-karte active:bg-karte-hoch">
                <MiniBrett fen={z.fen} unten={ich} letzter={zuege[h - 1] ?? null} className="w-[84px] shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[15.5px] font-semibold">Zug {Math.floor(h / 2) + 1}: <ZugBild san={z.san} farbe={z.farbe} /><Zugsymbol art={z.bewertung} className="size-[18px]" /></span>
                  <span className="mt-0.5 block text-[14px] leading-[19px] text-leise">Kostete dich {Math.round(z.verlust)} Prozentpunkte Gewinnchance.</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Stellung vor dem eigenen Fehler: Es zählt jeder Zug, der laut Stockfish gut genug ist. */
function FehlerUebung({ a, h, zuege, niveau, nummer, onZurueck, onWeiter }: { a: PartieAnalyse; h: number; zuege: Move[]; niveau: Niveau; nummer: string; onZurueck: () => void; onWeiter: (() => void) | null }) {
  const z = a.zuege[h]
  const davor = zuege[h - 1]
  const [versuch, setVersuch] = useState<{ zug: Move; ausgang: 'prueft' | 'gut' | 'schlecht' } | null>(null)
  const [aufBrett, setAufBrett] = useState<Move | null>(null)
  const [gruende, setGruende] = useState<string[]>([])
  const [tipp, setTipp] = useState(0)
  const [loesung, setLoesung] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)
  useEffect(() => {
    void bereiteVor(z.fen)
    return verwerfeVorbereitung
  }, [z.fen])
  useEffect(() => {
    if (versuch?.ausgang !== 'schlecht') return
    const t = setTimeout(() => setAufBrett(null), 900)
    return () => clearTimeout(t)
  }, [versuch])
  const liste: Tipp[] = useMemo(() => (z.bestzug ? tipps(z.fen, { bestzug: z.bestzug, tiefe: 0, varianten: [{ tiefe: 0, pv: z.besteFolge, ...(z.mattVorher && z.mattVorher > 0 ? { matt: z.mattVorher } : { cp: 0 }) }] }, davor) : []), [z, davor])
  const aktiv = tipp > 0 ? liste[tipp - 1] : undefined
  const gut = versuch?.ausgang === 'gut'
  const eigenerText = useMemo(() => textZumZug(z.fen, z.uci, z, { vorzug: davor, niveau }), [z, davor, niveau])
  // Erst nach der Lösung, sonst verrät der Text den Zug.
  const ki = useKiText(useMemo(() => (gut ? zugAuftrag({ zuege, urteile: a.zuege, index: h, ich: z.farbe, niveau }) : null), [gut, zuege, a, h, z.farbe, niveau]), true)

  async function pruefe(zug: Move) {
    setMeldung(null)
    setAufBrett(zug)
    spieleZug(zug)
    const uci = uciVon(zug)
    if (uci === z.bestzug || zug.san.endsWith('#')) {
      setVersuch({ zug, ausgang: 'gut' })
      setGruende(['Das ist der beste Zug.'])
      spiele('geschafft', 170)
      return
    }
    if (uci === z.uci) {
      setVersuch({ zug, ausgang: 'schlecht' })
      setGruende(['Genau diesen Zug hast du in der Partie gespielt. Such einen anderen.'])
      spiele('falsch', 130)
      return
    }
    setVersuch({ zug, ausgang: 'prueft' })
    const u = await beurteileVersuch(z.fen, zug)
    const taugt = u !== null && !SCHLECHT.includes(u.bewertung)
    setVersuch({ zug, ausgang: taugt ? 'gut' : 'schlecht' })
    setGruende(taugt ? [`Auch gut. Stockfish hätte ${z.bestzug ? sanDeutsch(spieleUci(new Chess(z.fen), z.bestzug)?.san ?? '') : 'anders'} gespielt.`] : u ? textZumZug(z.fen, uci, u, { vorzug: davor, niveau }).warum : ['Stockfish konnte den Zug gerade nicht prüfen. Versuch es noch einmal.'])
    spiele(taugt ? 'geschafft' : 'falsch')
  }

  const ziel = z.bestzug ?? ''
  const fen = aufBrett?.after ?? z.fen
  const stift = useStift(fen)
  return (
    <BrettSeite
      kopf={<Kopf titel="Finde den besseren Zug" unter={nummer} ziel="/" onZurueck={onZurueck} />}
      brett={(
        <Brett
          fen={fen}
          unten={z.farbe}
          letzter={aufBrett ?? davor ?? null}
          amZug={aufBrett ? null : z.farbe}
          onZug={(von, nach, um) => {
            const zug = spieleUci(new Chess(z.fen), von + nach + (um ?? ''))
            if (!zug) return false
            void pruefe(zug)
            return true
          }}
          onUnerlaubt={(von, nach) => { spiele('unerlaubt'); setMeldung(warumUnerlaubt(z.fen, von, nach)) }}
          symbole={aufBrett && versuch && versuch.ausgang !== 'prueft' ? [{ feld: aufBrett.to, art: gut ? 'richtig' : 'falsch' }] : []}
          pfeile={aufBrett ? [] : loesung ? [{ von: ziel.slice(0, 2), nach: ziel.slice(2, 4), farbe: 'gruen' }] : aktiv?.pfeil ? [aktiv.pfeil] : []}
          markierungen={!aufBrett && aktiv?.feld ? new Map([[aktiv.feld, { farbe: 'var(--brett-tipp)', art: 'tipp' }]]) : undefined}
          stift={stift}
        />
      )}
      seite={(
        <section aria-label="Übung" key={gut ? 'gut' : 'offen'} className="rollen min-h-0 flex-1 px-4 pt-4 pb-4 text-[15.5px] leading-[22px]">
          <p>In der Partie kam hier <b className="font-semibold">{sanDeutsch(z.san)}</b>. Das war {{ patzer: 'ein Patzer', fehler: 'ein Fehler', verpasst: 'eine verpasste Chance', ungenau: 'ungenau' }[z.bewertung as 'patzer' | 'fehler' | 'verpasst' | 'ungenau']}. Was ist besser?</p>
          {versuch && (
            <div role="status" className="mt-3 flex gap-3">
              {versuch.ausgang === 'prueft' ? <span className="flex size-8 shrink-0 items-center justify-center"><Denkpunkte /></span> : gut ? <CircleCheck aria-hidden="true" className="size-8 shrink-0 text-gut" strokeWidth={1.8} /> : <CircleX aria-hidden="true" className="size-8 shrink-0 text-schlecht" strokeWidth={1.8} />}
              <div className="flex flex-col gap-1">{versuch.ausgang === 'prueft' ? <p>Stockfish prüft {sanDeutsch(versuch.zug.san)}.</p> : gruende.map((g) => <p key={g}>{g}</p>)}</div>
            </div>
          )}
          {gut && (
            <div className="mt-3 flex flex-col gap-3 border-t-[0.5px] border-linie pt-3">
              {eigenerText.besser && <p key={ki.text?.besser ? 'ki' : 'app'} className={ki.text?.besser ? 'ki-text' : ''}><b className="font-semibold">Warum {sanDeutsch(eigenerText.besser.san)} besser ist: </b>{ki.text?.besser ?? eigenerText.besser.text}</p>}
              <p key={ki.text?.urteil ? 'ki2' : 'app2'} className={ki.text?.urteil ? 'ki-text' : ''}><b className="font-semibold">Was an {sanDeutsch(z.san)} falsch war: </b>{ki.text?.urteil ?? eigenerText.warum.join(' ')}</p>
              {ki.text?.merksatz && <p className="ki-text"><b className="font-semibold text-orange">Merke dir: </b>{ki.text.merksatz}</p>}
              {ki.phase !== 'aus' && <div className="-mt-3"><KiFuss stand={ki} /></div>}
            </div>
          )}
          {meldung && <p role="alert" className="mt-3 text-schlecht">{meldung}</p>}
          {!gut && aktiv && <p role="status" className="mt-3 rounded-[11px] bg-karte px-3 py-2.5"><b className="font-semibold text-orange">Tipp {tipp} von 3: </b>{aktiv.text}</p>}
          {!gut && loesung && <p role="status" className="mt-3 text-leise">Der Pfeil zeigt den besten Zug. Spiel ihn selbst nach.</p>}
        </section>
      )}
      leiste={stift.an ? <Stiftleiste stift={stift} /> : gut ? (
        <div className="shrink-0 border-t-[0.5px] border-linie bg-[#1c1c1c] px-3 pt-2.5 pb-[max(10px,calc(var(--unten)*0.9))]">
          <Knopf art="haupt" className="w-full" onClick={onWeiter ?? onZurueck}>{onWeiter ? 'Nächster Fehler' : 'Zur Auswertung'}</Knopf>
        </div>
      ) : (
        <Werkzeugleiste name="Übung">
          <Werkzeug icon={Lightbulb} text={tipp > 0 && tipp < 3 ? 'Mehr Tipp' : 'Tipp'} aktiv={tipp > 0} disabled={tipp >= 3 || aufBrett !== null} onClick={() => setTipp(tipp + 1)} />
          <Werkzeug icon={Eye} text="Lösung" aktiv={loesung} disabled={loesung || aufBrett !== null} onClick={() => setLoesung(true)} />
          <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
          <Werkzeug icon={ArrowLeft} text="Auswertung" onClick={onZurueck} />
        </Werkzeugleiste>
      )}
    />
  )
}
