import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Color, Move } from 'chess.js'
import { Chess } from 'chess.js'
import { Blocks, Copy, Pencil, RefreshCw, Share } from 'lucide-react'
import { fenZu, rueckschau, sucheAufbauten, type EigenerAufbau } from '../aufbau/eigene'
import { merkeAufbauten } from '../aufbau/nutzung'
import { GewinnKurve } from '../analyse/GewinnKurve'
import { istAktuell, pruefeAngriffe, wertePartieAus } from '../analyse/auswerten'
import type { PartieAnalyse } from '../analyse/partie'
import { Knopf, Reiter } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { ZugBild } from '../bausteine/LinienRaster'
import { BrettSeite, Kopf, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett } from '../brett/Brett'
import { MiniBrett } from '../brett/MiniBrett'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { Zugsymbol } from '../brett/Zugsymbol'
import { BEWERTUNGEN, type Bewertung } from '../coach/einstufung'
import { KATEGORIEN } from '../coach/kategorien'
import { niveauAusStufenname } from '../coach/niveau'
import { STUFEN } from '../engine/stufen'
import { spieleUci, zugInWorten } from '../game/notation'
import { merkeAusAnalyse } from '../fehler/merken'
import { zugAuftrag } from '../ki/auftrag'
import { useKiText } from '../ki/useKiText'
import { Tipphaptik } from '../haptik/Tipphaptik'
import { gehe, merkeStand, useOrt } from '../navigation'
import { CoachZug } from '../partie/CoachZug'
import { Fehleruebung } from '../partie/Fehleruebung'
import { useElo, usePartien } from '../partie/gespeichert'
import { stammVon } from '../partie/steuerung'
import { kannTeilen, kopiere, teileDatei } from '../partie/teilen'
import { useVorschau } from '../partie/vorschau'
import { Zugleiste } from '../partie/Zugleiste'
import { useNiveau } from '../speicher/niveau'
import { partieLesen, type GespeichertePartie } from '../speicher/partien'
import { spiele, spieleZug } from '../ton/ton'

const REITER = ['ueberblick', 'zug', 'fehler'] as const
type Ansicht = (typeof REITER)[number]

export function AnalyseSeite() {
  const { teile: [, id, reiter, zug] } = useOrt()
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
  return <Analyse key={id} p={stand.p} start={{ reiter: REITER.find((r) => r === reiter) ?? 'ueberblick', zug: Number(zug) }} />
}

function Rahmen({ children }: { children: ReactNode }) {
  return (
    <main className="fixed inset-0 bg-grund pt-[var(--oben)]">
      <Kopf titel="Partie-Analyse" ziel="/" />
      <div className="p-4 text-[16px] leading-6">{children}</div>
    </main>
  )
}

/** `start`: Reiter und Zug, zu denen man aus einer Übung zurückkommt. */
function Analyse({ p, start }: { p: GespeichertePartie; start: { reiter: Ansicht; zug: number } }) {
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
  const [gezeigt, setGezeigt] = useState(start.zug >= 0 && start.zug <= zuege.length ? start.zug : zuege.length)
  const [reiter, setReiter] = useState<Ansicht>(start.reiter)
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
  // Ältere Auswertungen kennen die möglichen Angriffe noch nicht. Sie kommen nach, während man schon liest.
  useEffect(() => {
    if (!a || a.nachpruefung) return
    let weg = false
    void pruefeAngriffe(p, a, () => weg).then((e) => { if (!weg && e) setA(e) })
    return () => { weg = true }
  }, [a, p])

  // Bei älteren Partien steht die Elo erst nach der Auswertung fest.
  const elo = useElo(usePartien(a)).zu.get(p.id)?.elo

  // Die eigenen Fehler dieser Partie kommen in die persönliche Übung, mögliche Angriffe zu „Matt aufbauen“.
  useEffect(() => {
    if (!a) return
    merkeAusAnalyse(a, zuege, ich, p.id, p.vorgabe)
    merkeAufbauten(a, zuege, ich, p.id, p.vorgabe)
  }, [a, zuege, ich, p.id, p.vorgabe])
  const angriffe = useMemo(() => (a ? sucheAufbauten(a, zuege, ich, stammVon(p.id), p.vorgabe) : []), [a, zuege, ich, p.id, p.vorgabe])
  const angriffHier = angriffe.find((e) => e.halbzug === gezeigt - 1)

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
    if (ziel === gezeigt + 1) spieleZug(zuege[ziel - 1], ich)
    else spiele('zug')
    setGezeigt(ziel)
  }
  /** In die Übung und wieder zurück an dieselbe Stelle. */
  function denkeDurch(e: EigenerAufbau) {
    merkeStand(`/analyse/${p.id}/${reiter}/${gezeigt}`)
    gehe(rueckschau(e))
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
      <Fehleruebung
        key={uebung}
        z={a.zuege[uebung]}
        davor={zuege[uebung - 1] ?? null}
        kiAuftrag={() => zugAuftrag({ zuege, urteile: a.zuege, index: uebung, ich, niveau })}
        niveau={niveau}
        ende="Zur Auswertung"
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
          neben={v ? <button type="button" onClick={vorschau.schliesse} className="h-full shrink-0 px-4 text-[16px] font-medium text-weg">Zur Partie<Tipphaptik /></button> : undefined}
        />
      )}
      brett={(
        <Brett
          fen={fen}
          unten={gedreht === (ich === 'w') ? 'b' : 'w'}
          letzter={folgezug?.zug ?? (v ? null : (zug ?? null))}
          symbole={!v && zug && urteil ? [{ feld: zug.to, art: urteil.bewertung, halbzug: gezeigt }] : []}
          onAntippen={v ? vorschau.schliesse : undefined}
          stift={stift}
        />
      )}
      unter={(
        <div className="relative">
          {v
            ? <Zugleiste name="Züge der Vorschau" zuege={v.folge.map((f) => ({ zug: f.zug }))} gezeigt={v.schritt} onZeige={(n) => vorschau.zeige(v.folge, n)} />
            : <Zugleiste name="Züge der Partie" zuege={zuege.map((z, i) => ({ zug: z, bewertung: a?.zuege[i].bewertung }))} gezeigt={gezeigt} onZeige={(n) => { zeige(n); if (reiter === 'fehler') setReiter('zug') }} />}
          {meldung && <p role="status" className="absolute inset-x-2 top-1 z-20 rounded-[8px] bg-text px-3.5 py-2.5 text-[16px] leading-[21px] font-medium text-tinte">{meldung}</p>}
        </div>
      )}
      seite={(
        <section aria-label="Auswertung" className="flex min-h-0 flex-1 flex-col">
          {a && (
            <div className="px-4 pt-1 knapp:pt-0">
              <Reiter<Ansicht>
                name="Auswertung"
                wert={reiter}
                onChange={(r) => { vorschau.schliesse(); setReiter(r) }}
                wahl={[{ wert: 'ueberblick', text: 'Überblick' }, { wert: 'zug', text: 'Zug für Zug' }, { wert: 'fehler', text: `Fehler üben` }]}
              />
            </div>
          )}
          <div key={a ? (reiter === 'zug' ? `zug${gezeigt}` : reiter) : 'warten'} className="rollen min-h-0 flex-1 px-4 pt-3.5 pb-5 knapp:pt-2.5">
            {!a ? (
              <Warten anteil={anteil} fehlschlag={fehlschlag} onErneut={() => { setFehlschlag(false); setAnteil(0); setVersuch((n) => n + 1) }} />
            ) : reiter === 'ueberblick' ? (
              <Ueberblick a={a} ich={ich} gezeigt={gezeigt} onZeige={zeige} zuege={zuege} vorgabe={p.vorgabe ?? 0} elo={elo} stufe={STUFEN.find((s) => s.name === p.stufe)?.nummer} />
            ) : reiter === 'zug' ? (
              gezeigt === 0
                ? <p className="text-[16px] leading-[22px]">Das ist die Ausgangsstellung. Tippe unter dem Brett auf den Pfeil nach rechts, um die Partie Zug für Zug durchzugehen.</p>
                : (
                    <>
                      <CoachZug zuege={zuege.slice(0, gezeigt + 1)} urteile={a.zuege} index={gezeigt - 1} ich={ich} niveau={niveau} nachDerPartie vorgabe={p.vorgabe} vorschau={v} onZeige={vorschau.zeige} onZu={vorschau.schliesse} ki={kiZug} />
                      {angriffHier && !v && <Knopf className="mt-3 w-full" onClick={() => denkeDurch(angriffHier)}><Blocks aria-hidden="true" className="size-5" />Lohnte sich hier ein Angriff?</Knopf>}
                    </>
                  )
            ) : (
              <>
                <Fehlerliste a={a} ich={ich} zuege={zuege} onUeben={setUebung} />
                <Angriffsliste angriffe={angriffe} ich={ich} zuege={zuege} onWahl={denkeDurch} />
              </>
            )}
          </div>
        </section>
      )}
      leiste={stift.an ? <Stiftleiste stift={stift} /> : (
        <Werkzeugleiste name="Analyse">
          <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
          <Werkzeug icon={RefreshCw} text="Drehen" onClick={() => setGedreht(!gedreht)} />
          <Werkzeug icon={Copy} text="Kopieren" onClick={() => void kopiere(p.pgn).then((ok) => setMeldung(ok ? 'Die Züge sind kopiert.' : 'Kopieren ist hier nicht erlaubt. Speichere die Datei.'))} />
          <Werkzeug icon={Share} text={kannTeilen() ? 'Teilen' : 'Speichern'} onClick={() => void teileDatei('zentrum-partie.pgn', p.pgn).then((r) => setMeldung(r === 'abgebrochen' ? null : r === 'geteilt' ? 'Die Datei ist geteilt.' : 'Die Datei ist gespeichert.'))} />
        </Werkzeugleiste>
      )}
    />
  )
}

function Warten({ anteil, fehlschlag, onErneut }: { anteil: number; fehlschlag: boolean; onErneut: () => void }) {
  if (fehlschlag) {
    return (
      <div className="text-[16px] leading-[22px]">
        <p>Stockfish hat nicht geantwortet, die Analyse wurde nicht fertig.</p>
        <Knopf art="haupt" className="mt-3" onClick={onErneut}>Erneut versuchen</Knopf>
      </div>
    )
  }
  return (
    <div className="pt-2">
      <h2 className="text-[20px] leading-6 font-semibold">Stockfish geht deine Partie durch</h2>
      <div role="progressbar" aria-label="Fortschritt der Analyse" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(anteil * 100)} className="mt-3 h-2 bg-karte-hoch">
        <div className="h-full rounded-r-[3px] bg-weg transition-[width] duration-300" style={{ width: `${anteil * 100}%` }} />
      </div>
      <p className="mt-2 text-[14px] text-leise">{Math.round(anteil * 100)} Prozent. Du kannst dir die Züge schon ansehen.</p>
    </div>
  )
}

function Ueberblick({ a, ich, gezeigt, onZeige, zuege, vorgabe, elo, stufe }: { a: PartieAnalyse; ich: Color; gezeigt: number; onZeige: (n: number) => void; zuege: Move[]; vorgabe: number; elo?: number; stufe?: number }) {
  const gegner = ich === 'w' ? 'b' : 'w'
  const zahl = (art: Bewertung, farbe: Color) => a.zuege.filter((z) => z.halbzug >= vorgabe && z.bewertung === art && z.farbe === farbe).length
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
          <tr className="text-[14.5px] text-leise">
            <th scope="col" className="pb-1 text-left font-normal"><span className="sr-only">Art</span></th>
            <th scope="col" className="w-20 pb-1 text-right font-normal">Du</th>
            <th scope="col" className="w-24 pb-1 text-right font-normal">Stockfish</th>
          </tr>
        </thead>
        <tbody>
          {elo !== undefined && (
            <tr>
              <th scope="row" className="py-1.5 text-left text-[16px] font-semibold">Elo</th>
              <td className="py-1.5 text-right text-[19px] font-semibold tabular-nums">{elo}</td>
              <td className="py-1.5 text-right text-leise">{stufe && `Stufe ${stufe}`}</td>
            </tr>
          )}
          <tr>
            <th scope="row" className="py-1.5 text-left text-[16px] font-semibold">Genauigkeit</th>
            {[ich, gegner].map((f) => <td key={f} className="py-1.5 text-right text-[19px] font-semibold tabular-nums">{a.genauigkeit[f as 'w' | 'b'].toLocaleString('de-DE', { maximumFractionDigits: 0 })} %</td>)}
          </tr>
          {BEWERTUNGEN.filter((art) => zahl(art, ich) + zahl(art, gegner) > 0).map((art) => (
            <tr key={art} className="border-t border-linie">
              <th scope="row" className="py-[7px] text-left font-normal"><span className="flex items-center gap-2.5"><Zugsymbol art={art} stumm className="size-[21px]" />{KATEGORIEN[art].name}</span></th>
              <td className="text-right tabular-nums">{zahl(art, ich)}</td>
              <td className="text-right text-leise tabular-nums">{zahl(art, gegner)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {vorgabe > 0 && <p className="mt-3 text-[14px] leading-[19px] text-leise">Gezählt ab Zug {Math.floor(vorgabe / 2) + 1}. Davor stand die Eröffnung schon fest.</p>}
    </div>
  )
}

function Fehlerliste({ a, ich, zuege, onUeben }: { a: PartieAnalyse; ich: Color; zuege: Move[]; onUeben: (h: number) => void }) {
  if (a.fehler.length === 0) return <p className="text-[16px] leading-[22px]">In dieser Partie hast du keinen groben Fehler gemacht. Stark!</p>
  return (
    <>
      <p className="mb-2 text-[16px] leading-[22px] text-leise">{a.fehler.length === 1 ? 'Dein wichtigster Fehler als Übung. Findest du den besseren Zug?' : `Deine ${a.fehler.length} wichtigsten Fehler als Übung. Findest du jeweils den besseren Zug?`}</p>
      <ul>
        {a.fehler.map((h) => {
          const z = a.zuege[h]
          return (
            <li key={h}>
              <button type="button" onClick={() => onUeben(h)} className="-mx-1.5 flex w-[calc(100%+12px)] items-center gap-3 rounded-[10px] p-1.5 text-left hover:bg-karte active:bg-karte-hoch">
                <MiniBrett fen={z.fen} unten={ich} letzter={zuege[h - 1] ?? null} className="w-[84px] shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[15.5px] font-semibold">Zug {Math.floor(h / 2) + 1}: <ZugBild san={z.san} farbe={z.farbe} /><Zugsymbol art={z.bewertung} className="size-[18px]" /></span>
                  <span className="mt-0.5 block text-[15px] leading-[20px] text-leise">Kostete dich {Math.round(z.verlust)} Prozentpunkte Gewinnchance.</span>
                </span>
                <Tipphaptik />
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Stellungen, in denen ein Königsangriff zur Frage stand. Was richtig war, steht erst nach der eigenen Antwort da. */
function Angriffsliste({ angriffe, ich, zuege, onWahl }: { angriffe: EigenerAufbau[]; ich: Color; zuege: Move[]; onWahl: (e: EigenerAufbau) => void }) {
  if (angriffe.length === 0) return null
  return (
    <section aria-label="Dein Königsangriff" className="mt-5">
      <h2 className="text-[18px] leading-6 font-semibold">Dein Königsangriff</h2>
      <p className="mt-0.5 mb-2 text-[16px] leading-[22px] text-leise">Geh {angriffe.length === 1 ? 'diese Stellung' : 'diese Stellungen'} mit den fünf Fragen durch.</p>
      <ul>
        {angriffe.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => onWahl(e)} className="-mx-1.5 flex w-[calc(100%+12px)] items-center gap-3 rounded-[10px] p-1.5 text-left hover:bg-karte active:bg-karte-hoch">
              <MiniBrett fen={fenZu(e)} unten={ich} letzter={zuege[e.halbzug - 1] ?? null} className="w-[84px] shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15.5px] font-semibold">Zug {Math.floor(e.halbzug / 2) + 1}</span>
                <span className="mt-0.5 block text-[15px] leading-[20px] text-leise">Lohnte sich hier ein Angriff?</span>
              </span>
              <Tipphaptik />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
