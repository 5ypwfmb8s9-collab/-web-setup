import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Move, type Square } from 'chess.js'
import { CircleCheck, CircleX, Eye, Info, Lightbulb, Pencil, RotateCcw, SkipForward } from 'lucide-react'
import { gegnerName, gesucht, rolle, spieleNach, uciIn, type Aufbauaufgabe, type Loesung, type Zugwert } from '../aufbau/aufgabe'
import { EINHEIT, alsMessung, aufbauVersuche, einfachere, naechsteUebung, type Uebungswahl } from '../aufbau/auswahl'
import { kannMatt, mattplaene } from '../aufbau/bild'
import { FRAGEN, abwehrfrage, drohfrage, gegnerdrohung, helferDa, luecke, mattfelder, warumNichtDort } from '../aufbau/denkfolge'
import { alsAufgabe } from '../aufbau/eigene'
import { hauptgrund, merkmale, verlockend } from '../aufbau/merkmale'
import { useAufbauten } from '../aufbau/nutzung'
import {
  FRAGE_ZU, IDEE_OHNE, UEBUNGEN, ablauf, alleFragen, beurteileZug, erkannt, mattfolge, vorhabenNr, vorhabenOptionen, zugfrage, zugtipps,
  type Koennen, type Schritt, type Stufe, type Uebungsart, type Urteil,
} from '../aufbau/uebung'
import { planPfeile, wirkungen } from '../aufbau/wirkung'
import { Knopf } from '../bausteine/Bedienung'
import { Denkpunkte } from '../bausteine/Denkpunkte'
import { BrettSeite, Kopf, Knopfleiste, Werkzeug, Werkzeugleiste } from '../bausteine/Rahmen'
import { Brett, type Pfeil } from '../brett/Brett'
import { useStift } from '../brett/stift'
import { Stiftleiste } from '../brett/Stiftleiste'
import { DEIN, gross } from '../coach/sprache'
import { spieleUci, uciVon, zugInWorten } from '../game/notation'
import { gehe, leiteWeiter, useOrt, zurueck } from '../navigation'
import { Antworten } from '../partie/LernFrage'
import { warumUnerlaubt } from '../partie/regeln'
import { merkeAktivitaet, useAktivitaeten } from '../speicher/aktivitaeten'
import { useEinstellung } from '../speicher/einstellungen'
import { beurteileVersuch, bereiteVor, verwerfeVorbereitung } from '../taktik/widerlegung'
import { spiele, spieleZug } from '../ton/ton'
import { AufbauEnde } from './AufbauEnde'
import { AufbauFertig, type Ansicht } from './AufbauFertig'

const GEGNERZUG_MS = 650
/** So lange steht ein falscher Zug mit der Antwort des Gegners auf dem Brett. */
const FALSCH_MS = 2000
/** So lange sieht man, was der eigene Zug verändert hat, bevor es weitergeht. */
const WIRKUNG_MS = 2200

const adresse = (u: Uebungswahl) => `/aufgaben/aufbau/${u.id}/${u.art}/${u.pruefung ? 'p' : u.alle ? 'a' : u.stufe}`
const wechsle = (pfad: string) => gehe(pfad, { ersetzen: true, art: 'gleich' })

/** Findet zur Adresse die Übung: /aufgaben/aufbau/<Kennung>/<Übungsart>/<Stufe>. Ohne Angaben kommt die nächste. Aus der Partie-Analyse kommt die Stufe „a“: alle fünf Fragen. */
export function AufbauSeite() {
  const ort = useOrt()
  const [, , id, art, stufe] = ort.teile
  const { alle, fehler, erneut } = useAufbauten()
  const aktivitaeten = useAktivitaeten()
  const gespeichert = useEinstellung('eigeneAufbauten')
  const eigene = useMemo(() => gespeichert.map(alsAufgabe), [gespeichert])
  /** „Nochmal“ beginnt dieselbe Stellung von vorn. */
  const [nochmal, setNochmal] = useState({ id: '', n: 0 })
  const runde = nochmal.id === id ? nochmal.n : 0
  /** Übersprungene Stellungen kommen in dieser Sitzung nicht sofort wieder. */
  const ausgelassen = useRef(new Set<string>())
  const aufgabe = alle?.find((a) => a.id === id) ?? eigene.find((a) => a.id === id) ?? null
  const gueltig = aufgabe !== null && UEBUNGEN.includes(art as Uebungsart) && /^[123pa]$/.test(stufe ?? '')

  /** Adresse der nächsten Übung. */
  const suche = useCallback((ohne?: string) => {
    if (!alle) return null
    if (ohne) ausgelassen.current.add(ohne)
    const rest = alle.filter((a) => !ausgelassen.current.has(a.id))
    const u = naechsteUebung(rest.length > EINHEIT ? rest : alle, aktivitaeten, eigene.filter((a) => !ausgelassen.current.has(a.id)), ohne)
    return u && adresse(u)
  }, [alle, aktivitaeten, eigene])
  const naechste = (ohne?: string) => {
    const ziel = suche(ohne)
    if (ziel) wechsle(ziel)
    else zurueck('/aufgaben')
  }
  const sucht = alle !== null && !gueltig && id !== 'ende'
  useEffect(() => { if (sucht) leiteWeiter(ort, suche() ?? '/aufgaben') }, [ort, sucht, suche])

  if (id === 'ende') return <AufbauEnde onWeiter={() => wechsle('/aufgaben/aufbau')} />
  if (gueltig && alle) {
    const u: Uebungswahl = { id: aufgabe.id, art: art as Uebungsart, stufe: stufe === 'p' ? 3 : stufe === 'a' ? 2 : (Number(stufe) as Stufe), pruefung: stufe === 'p', alle: stufe === 'a' }
    const leichter = einfachere(alle, aufgabe, aktivitaeten)
    return (
      <Training
        key={`${adresse(u)}:${runde}`}
        a={aufgabe}
        u={u}
        eigene={gespeichert.find((e) => e.id === aufgabe.id) ?? null}
        wiederholt={runde > 0 || u.alle === true}
        onNochmal={() => {
          setNochmal({ id: u.id, n: runde + 1 })
          if (!u.alle) wechsle(adresse({ ...u, stufe: 3, pruefung: false }))
        }}
        onWeiter={() => (u.alle ? zurueck('/aufgaben') : naechste())}
        onAndere={() => naechste(aufgabe.id)}
        onEinfacher={leichter && (() => wechsle(adresse(leichter)))}
      />
    )
  }
  return (
    <main className="fixed inset-0 bg-grund pt-[var(--oben)]">
      <Kopf titel="Matt aufbauen" ziel="/aufgaben" />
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
  | 'gegner' // Der Gegner macht gleich seinen Zug.
  | 'dran'
  | 'erklaert' // Die Antwort auf eine Frage steht da.
  | 'prueft' // Stockfish beurteilt einen Zug, der nicht bei den Daten liegt.
  | 'zurueck' // Der Zug steht noch kurz auf dem Brett und wird dann zurückgenommen.
  | 'wirkung' // Der richtige Zug steht da, man sieht seine Wirkung.
  | 'fertig'

interface Stand {
  fen: string
  zuege: Zugwert[]
  /** Der wievielte eigene Zug kommt jetzt? */
  nr: number
}

interface Meldung {
  art: 'gut' | 'schlecht' | 'neutral'
  text: string
  felder?: Square[]
  pfeile?: Pfeil[]
}

const Zeichen = { gut: CircleCheck, schlecht: CircleX, neutral: Info }
const ZEICHENFARBE = { gut: 'text-gut', schlecht: 'text-schlecht', neutral: 'text-leise' }

export interface EigeneStellung {
  zuege: Zugwert[]
  fund: string
}

interface Props {
  a: Aufbauaufgabe
  u: Uebungswahl
  eigene: Parameters<typeof AufbauFertig>[0]['eigene']
  wiederholt: boolean
  onNochmal: () => void
  onWeiter: () => void
  onAndere: () => void
  onEinfacher: (() => void) | null
}

function Training({ a, u, eigene, wiederholt, onNochmal, onWeiter, onAndere, onEinfacher }: Props) {
  const vor = useMemo(() => spieleNach(a.start, a.vorher), [a])
  const vorzug = vor.at(-1)!
  const ich = vorzug.color === 'w' ? 'b' : 'w'
  const gegner = gegnerName(ich)
  const plan = useMemo(() => (u.alle ? alleFragen(a, vorzug.after) : ablauf(u.art, u.stufe, u.pruefung)), [a, u.alle, u.art, u.stufe, u.pruefung, vorzug.after])
  const ohneHilfe = u.pruefung || u.stufe === 3

  const [phase, setPhase] = useState<Phase>('gegner')
  const [nr, setNr] = useState(0)
  const [stand, setStand] = useState<Stand>({ fen: vorzug.after, zuege: a.zuege, nr: 0 })
  /** Meine Aufbauzüge und die Antworten darauf. */
  const [verlauf, setVerlauf] = useState<Move[]>([])
  const [gespielt, setGespielt] = useState<Loesung | null>(null)
  const [meldung, setMeldung] = useState<Meldung | null>(null)
  const [antwort, setAntwort] = useState<number | null>(null)
  const [nachfrage, setNachfrage] = useState<'wo' | 'luecke' | null>(null)
  const [tipp, setTipp] = useState(0)
  const [versuch, setVersuch] = useState<{ zug: Move; urteil: Urteil | null } | null>(null)
  const [danebenJetzt, setDanebenJetzt] = useState(0)
  const [fehler, setFehler] = useState(0)
  const [gefunden, setGefunden] = useState<{ felder: Square[]; pfeile: Pfeil[] }>({ felder: [], pfeile: [] })
  /** Die Figur, die man bei „Welche fehlt?“ gefunden hat. Nach ihr fragt der nächste Schritt. */
  const [gewaehlt, setGewaehlt] = useState<Square | null>(null)
  const [standOffen, setStandOffen] = useState(false)
  const [ansicht, setAnsicht] = useState<Ansicht | null>(null)
  const [aufgedeckt, setAufgedeckt] = useState(false)
  const [schluss, setSchluss] = useState<string | null>(null)
  /** Was für die Statistik zählt. Es ändert nichts an der Anzeige. */
  const bilanz = useRef({ fehler: 0, hilfe: false, offen: false, messung: {} as Partial<Record<Koennen, boolean>> })
  /** Stand der Einheit beim Öffnen: Diese Stellung ist die wievielte? */
  const aktivitaeten = useAktivitaeten()
  const [bisher] = useState(() => aufbauVersuche(aktivitaeten))
  const platz = bisher.length % EINHEIT

  const alle = useMemo(() => gesucht(a, stand.fen, stand.zuege), [a, stand])
  const l = alle[0] as Loesung | undefined
  const schritt = plan[nr]
  const uhr = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** Ist die Stellung noch offen? Nach dem Verlassen darf ein spätes Urteil nichts mehr zählen. */
  const offen = useRef(true)
  useEffect(() => {
    offen.current = true
    return () => {
      offen.current = false
      clearTimeout(uhr.current)
    }
  }, [])
  const spaeter = (ms: number, f: () => void) => {
    clearTimeout(uhr.current)
    uhr.current = setTimeout(f, ms)
  }

  useEffect(() => {
    if (phase !== 'gegner') return
    const t = setTimeout(() => {
      spieleZug(vorzug)
      setPhase('dran')
    }, GEGNERZUG_MS)
    return () => clearTimeout(t)
  }, [phase, vorzug])
  // Stockfish rechnet still mit, damit er auch Züge beurteilen kann, die nicht bei den Daten liegen.
  useEffect(() => {
    if (phase === 'dran' && schritt === 'zug') void bereiteVor(stand.fen)
  }, [phase, schritt, stand.fen])
  useEffect(() => verwerfeVorbereitung, [])

  // ---------- Von Schritt zu Schritt ----------
  const miss = (k: Koennen, richtig: boolean) => {
    // Was markiert war oder mit einem Tipp gelang, sagt nichts über das eigene Erkennen.
    if (u.stufe === 1 || tipp > 0 || wiederholt || bilanz.current.messung[k] !== undefined) return
    bilanz.current.messung[k] = richtig
  }

  function verpasst() {
    bilanz.current.fehler++
    setFehler((n) => n + 1)
    setDanebenJetzt((n) => n + 1)
  }

  function weiter(m: Meldung | null = null) {
    setMeldung(m)
    setAntwort(null)
    setNachfrage(null)
    setTipp(0)
    setDanebenJetzt(0)
    setVersuch(null)
    if (nr + 1 < plan.length) {
      setNr(nr + 1)
      setPhase('dran')
    } else beende()
  }

  function beende() {
    const b = bilanz.current
    setPhase('fertig')
    setMeldung(null)
    if (!b.offen) spiele(b.fehler === 0 && !b.hilfe ? 'geschafft' : 'richtig', 170)
    merkeAktivitaet({
      typ: 'aufbau', thema: a.paar ?? 'ohne', raetselId: a.id, richtig: b.fehler === 0 && !b.hilfe && !b.offen,
      ...(b.hilfe && { hilfe: true }), ...(wiederholt && { wiederholt: true }), ...alsMessung(b.messung),
    })
  }

  // ---------- Fragen zum Antippen auf dem Brett ----------
  const tappziel = useMemo((): { felder: Square[]; gut: (f: Square) => Meldung; daneben: (f: Square) => string; koennen?: Koennen; merke?: (f: Square) => { felder: Square[]; pfeile: Pfeil[] } } | null => {
    const spiel = new Chess(stand.fen)
    const meine = (f: Square) => spiel.get(f)?.color === ich
    if (nachfrage) {
      const nachZug = verlauf.at(-1)!.after
      const p = mattplaene(nachZug, ich)
      if (nachfrage === 'wo') {
        return { felder: p.map((x) => x.mattfeld), gut: () => ({ art: 'gut', text: `Genau, auf ${p[0].mattfeld}.`, pfeile: planPfeile(p[0]) }), daneben: (f) => warumNichtDort(nachZug, f, ich) }
      }
      if (!gespielt) return null
      const wo = luecke(nachZug, ich, gespielt.plan, alle.filter((x) => uciVon(x.zug) === uciVon(gespielt.zug)).flatMap((x) => x.weg.slice(2, 3)))
      const falsch = { helfer: 'Diese Figur ist es nicht. Such weiter.', verteidiger: 'Die Figur verhindert es nicht. Such weiter.', flucht: 'Dorthin kann der König nicht.' }[wo.art]
      return { felder: wo.felder, gut: () => ({ art: 'gut', text: wo.text, felder: wo.felder, pfeile: wo.pfeile }), daneben: () => falsch }
    }
    if (!l) return null
    if (schritt === 'mattfeld') {
      const felder = mattfelder(alle, ich)
      return { felder, gut: (f) => ({ art: 'gut', text: `Ja, auf ${f} könnte es matt werden.` }), daneben: (f) => warumNichtDort(stand.fen, f, ich), merke: (f) => ({ felder: [f], pfeile: [] }) }
    }
    if (schritt === 'hilft') {
      const felder = helferDa(stand.fen, l)
      return {
        felder, merke: (f) => ({ felder: [l.plan.mattfeld], pfeile: [{ von: f, nach: l.plan.mattfeld, farbe: 'weg' }] }),
        gut: (f) => ({ art: 'gut', text: `Ja, ${DEIN[spiel.get(f)!.type]} hilft dort schon.` }),
        daneben: (f) => (!meine(f) ? 'Tipp auf eine deiner Figuren.' : `${gross(DEIN[spiel.get(f)!.type])} auf ${f} zielt noch nicht dorthin.`),
      }
    }
    if (schritt === 'fehlt' || schritt === 'zuerst') {
      const felder = [...new Set(alle.map((x) => x.zug.from))]
      const da = helferDa(stand.fen, l)
      const danach = new Set(alle.flatMap((x) => x.weg.slice(2, 3).map((z) => z.from)))
      return {
        felder, koennen: 'figur', merke: (f) => ({ felder: gefunden.felder, pfeile: gefunden.pfeile.filter((p) => p.von !== f) }),
        gut: (f) => ({ art: 'gut', text: schritt === 'zuerst' ? `Ja, ${DEIN[spiel.get(f)!.type]} geht voran.` : `Ja, ${DEIN[spiel.get(f)!.type]} kann noch helfen.`, felder: [f] }),
        daneben: (f) => {
          const figur = spiel.get(f)
          if (!figur || figur.color !== ich) return 'Tipp auf eine deiner Figuren.'
          if (schritt === 'zuerst' && danach.has(f)) return `${gross(DEIN[figur.type])} kommt danach. Wer geht voran?`
          return da.includes(f) ? `${gross(DEIN[figur.type])} hilft schon. Wer kommt noch dazu?` : `${gross(DEIN[figur.type])} auf ${f} hilft hier weniger. Such weiter.`
        },
      }
    }
    return null
  }, [alle, gefunden, gespielt, ich, l, nachfrage, schritt, stand.fen, verlauf])

  function tippe(f: Square) {
    if (!tappziel) return
    if (tappziel.felder.includes(f)) return trifft(f, danebenJetzt === 0)
    spiele('falsch')
    verpasst()
    if (tappziel.koennen) miss(tappziel.koennen, false)
    // Beim dritten Mal hilft Raten nicht mehr weiter.
    if (danebenJetzt >= 2) return trifft(tappziel.felder[0], false, true)
    setMeldung({ art: 'schlecht', text: tappziel.daneben(f) })
  }

  function trifft(f: Square, sofort: boolean, gezeigt = false) {
    if (!tappziel) return
    if (!gezeigt) spiele('richtig')
    if (tappziel.koennen && sofort) miss(tappziel.koennen, true)
    if (tappziel.merke) setGefunden(tappziel.merke(f))
    if (tappziel.koennen === 'figur') setGewaehlt(f)
    const m = tappziel.gut(f)
    if (nachfrage === 'luecke') setSchluss(m.text)
    weiter(gezeigt ? { ...m, art: 'neutral', text: m.text.replace(/^(Ja, |Gut, |Genau, )(\S)/, (_, __, b: string) => b.toUpperCase()) } : m)
  }

  // ---------- Ein Zug ----------
  function zieh(uci: string): boolean {
    const zug = spieleUci(new Chess(stand.fen), uci)
    if (!zug) return false
    setMeldung(null)
    spieleZug(zug, ich)
    if (uciIn(stand.zuege, zug)) werte(zug, null)
    else {
      setVersuch({ zug, urteil: null })
      setPhase('prueft')
      void beurteileVersuch(stand.fen, zug).then((s) => { if (offen.current) werte(zug, s && { uci, gewinn: stand.zuege[0].gewinn - s.verlust, folge: s.folge }) })
    }
    return true
  }

  function werte(zug: Move, frisch: Zugwert | null) {
    const urteil = beurteileZug(a, stand.fen, stand.zuege, zug, frisch, gegner)
    if (stand.nr === 0 && (ohneHilfe || u.art === 'feld' || u.art === 'figur')) {
      const m = erkannt(a, stand.fen, zug, urteil.wert !== 'falsch')
      if (ohneHilfe && m.figur !== undefined) miss('figur', m.figur)
      if (m.feld !== undefined) miss('feld', m.feld)
      if (ohneHilfe && m.zeit !== undefined && !plan.includes('lohnt')) miss('zeit', m.zeit)
    }
    if (a.art === 'reihe' && u.art !== 'drohung' && urteil.wert === 'falsch') miss('folge', false)
    if (urteil.wert === 'richtig') return richtig(zug, urteil.loesung ?? null)
    setVersuch({ zug, urteil })
    setMeldung({ art: urteil.wert === 'falsch' ? 'schlecht' : 'neutral', text: urteil.text })
    setPhase('zurueck')
    if (urteil.wert === 'falsch') {
      spiele('falsch', 130)
      verpasst()
    }
    spaeter(urteil.wert === 'falsch' ? FALSCH_MS : FALSCH_MS / 2, nimmZurueck)
  }

  function nimmZurueck() {
    clearTimeout(uhr.current)
    setVersuch(null)
    setPhase('dran')
  }

  function richtig(zug: Move, loesung: Loesung | null) {
    const folge = loesung ? loesung.weg.slice(1) : []
    setVersuch(null)
    setTipp(0)
    setDanebenJetzt(0)
    setStandOffen(false)
    setVerlauf((v) => [...v, zug])
    if (stand.nr === 0) setGespielt(loesung)
    if (nr + 1 >= plan.length && folge.length === 0) {
      if (a.art === 'reihe') miss('folge', bilanz.current.fehler === 0)
      return beende()
    }
    // Das spätere Mattfeld nennt der Coach nur, wenn es schon markiert war.
    const w = wirkungen(zug, folge[1] && uciVon(folge[1]), u.stufe === 1 ? loesung?.plan.mattfeld : undefined)[0]
    if (!bilanz.current.offen) spiele('richtig', 170)
    // Bei „Droht jetzt Matt?“ darf die Wirkung die Antwort nicht verraten.
    const verrat = plan[nr + 1] === 'matt'
    setMeldung(verrat ? null : { art: 'gut', text: w?.text ?? 'Guter Zug.', felder: w?.felder, pfeile: w?.pfeile })
    setPhase('wirkung')
    spaeter(verrat ? 500 : WIRKUNG_MS, () => {
      if (folge.length === 0 || verrat) return weiter()
      const [reply] = folge
      spieleZug(reply, ich)
      setVerlauf((v) => [...v, reply])
      setStand({ fen: reply.after, zuege: loesung!.wert.danach!, nr: stand.nr + 1 })
      setGefunden({ felder: [], pfeile: [] })
      setGewaehlt(null)
      setMeldung({ art: 'neutral', text: `${gegner} antwortet: ${zugInWorten(reply)}.` })
      setPhase('dran')
    })
  }

  // ---------- Auswahlfragen ----------
  const auswahl = useMemo(() => {
    if (schritt === 'droht') return drohfrage(stand.fen, ich, a.droht)
    if (schritt === 'matt' && verlauf.length > 0) {
      const ja = kannMatt(verlauf.at(-1)!.after, ich)
      return { frage: 'Droht jetzt Matt im nächsten Zug?', optionen: ['Ja', 'Nein'], richtig: ja ? 0 : 1, irrtum: [], antwort: { text: '', felder: [], pfeile: [] } }
    }
    if (schritt === 'abwehr' && gespielt && verlauf.length > 0) return abwehrfrage(verlauf.at(-1)!.after, mattplaene(verlauf.at(-1)!.after, ich)[0] ?? gespielt.plan, ich, gespielt.wert.folge[0])
    if (schritt !== 'lohnt') return null
    // Gezeigt wird immer nur der wichtigste Grund, und der steht auf dem Brett.
    const wahl = { frage: 'Was machst du hier?', optionen: vorhabenOptionen, richtig: vorhabenNr(a) }
    if (a.art === 'sofort') {
      return { ...wahl, irrtum: [undefined, 'Du musst nicht mehr warten.', 'Hier geht mehr.'], antwort: { text: 'Hier geht ein Matt mit Schachs.', felder: [], pfeile: [] } }
    }
    const lohnt = a.art !== 'anders'
    const grund = hauptgrund(merkmale(stand.fen, ich, stand.zuege, a.droht), lohnt)
    if (lohnt) return { ...wahl, irrtum: ['Noch zu früh. Ein Schach allein reicht nicht.', undefined, a.droht.length > 0 ? 'Dein Angriff ist schneller.' : 'Du hast Zeit für den Aufbau.'], antwort: grund }
    const lockt = grund.merkmal === 'abwehr' ? verlockend(stand.fen, stand.zuege) : null
    const antwort = lockt ? { ...grund, text: `${zugInWorten(lockt.zug)}? ${grund.text}`, pfeile: [{ von: lockt.zug.from, nach: lockt.zug.to, farbe: 'weg' as const }, ...grund.pfeile] } : grund
    return { ...wahl, irrtum: ['Das sieht nur gut aus.', 'Dafür ist es zu früh.', undefined], antwort }
  }, [a, gespielt, ich, schritt, stand, verlauf])

  function antworte(i: number) {
    if (!auswahl) return
    const stimmt = i === auswahl.richtig
    if (!stimmt) verpasst()
    if (schritt === 'lohnt') miss('zeit', stimmt)
    if (schritt === 'matt') {
      const ja = auswahl.richtig === 0
      setMeldung({ art: stimmt ? 'gut' : 'schlecht', text: ja ? (stimmt ? 'Richtig. Und wo?' : 'Doch, es droht Matt. Findest du das Feld?') : stimmt ? 'Richtig, noch nicht.' : 'Noch nicht. Etwas fehlt.' })
      setNachfrage(ja ? 'wo' : 'luecke')
      setTipp(0)
      setDanebenJetzt(0)
      return
    }
    setAntwort(i)
    const irrtum = stimmt ? undefined : auswahl.irrtum[i]
    setMeldung({ art: stimmt ? 'gut' : 'schlecht', text: [...new Set([irrtum, auswahl.antwort.text])].filter(Boolean).join(' '), felder: auswahl.antwort.felder, pfeile: auswahl.antwort.pfeile })
    setPhase('erklaert')
  }

  // ---------- Hilfe ----------
  const tipps = useMemo(() => (schritt === 'zug' ? zugtipps(a, stand.fen, stand.zuege) : []), [a, schritt, stand])
  const drohung = useMemo(() => gegnerdrohung(stand.fen, ich, a.droht), [a.droht, ich, stand.fen])
  function hilf() {
    bilanz.current.hilfe = true
    setTipp(tipp + 1)
    if (schritt === 'zug' && !nachfrage) return setMeldung(null)
    const t = fragetipp(schritt)
    if (tipp === 0 && t) return setMeldung({ art: 'neutral', ...t })
    if (tappziel) setMeldung({ art: 'neutral', text: 'Es ist das markierte Feld.', felder: tappziel.felder.slice(0, 1) })
  }
  function fragetipp(s: Schritt): Omit<Meldung, 'art'> | null {
    if (nachfrage === 'wo') return { text: 'Wo steht dein Helfer schon bereit?', felder: [] }
    if (nachfrage) return { text: 'Spiel das Matt im Kopf. Was geht schief?', felder: [] }
    if (s === 'droht') return drohung && drohung.art !== 'ruhig' ? { text: 'Achte auf diese Figur.', felder: [drohung.zug.from] } : { text: 'Such seine Schachs und seine Schlagzüge.' }
    if (s === 'matt') return { text: 'Wärst du noch einmal dran: Ginge dann ein Matt?' }
    if (s === 'abwehr') return { text: 'Spiel das Matt im Kopf. Was könnte dazwischenkommen?', pfeile: gespielt ? planPfeile(gespielt.plan) : [] }
    if (s === 'lohnt') return drohung && drohung.art !== 'ruhig' ? { text: 'Schau zuerst, was dein Gegner droht.', pfeile: drohung.pfeile } : { text: 'Zähl deine Figuren, die auf den König zielen.' }
    if (s === 'mattfeld') return { text: 'Suche ein Feld, das deine Figuren gemeinsam erreichen.' }
    if (!l) return null
    if (s === 'hilft') return { text: `Welche Figur zielt schon auf ${l.plan.mattfeld}?`, felder: [l.plan.mattfeld] }
    const wie = rolle(l)
    return { text: l.weg.length > 1 ? 'Welche Figur steht noch zu weit entfernt?' : wie === 'dazu' ? 'Wer kann in einem Zug dazukommen?' : IDEE_OHNE[wie], felder: [] }
  }

  function loese() {
    bilanz.current.hilfe = true
    if (tappziel) {
      const m = tappziel.gut(tappziel.felder[0])
      if (tappziel.merke) setGefunden(tappziel.merke(tappziel.felder[0]))
      if (tappziel.koennen === 'figur') setGewaehlt(tappziel.felder[0])
      if (nachfrage === 'luecke') setSchluss(m.text)
      return weiter({ ...m, art: 'neutral', text: m.text.replace(/^(Ja, |Gut, |Genau, )(\S)/, (_, __, b: string) => b.toUpperCase()) })
    }
    if (auswahl) return antworte(auswahl.richtig)
    bilanz.current.offen = true
    setAufgedeckt(true)
    const zug = l?.zug ?? (a.art === 'sofort' ? mattfolge(stand.fen)[0] : undefined) ?? spieleUci(new Chess(stand.fen), stand.zuege[0].uci)!
    spieleZug(zug, ich)
    richtig(zug, l ?? null)
  }

  // ---------- Brett ----------
  const fertig = phase === 'fertig'
  const letzterZug = verlauf.at(-1)
  const zeigt = versuch?.zug ?? (phase === 'gegner' ? null : (letzterZug ?? vorzug))
  const aufBrett = ansicht?.fen ?? versuch?.zug.after ?? (phase === 'gegner' ? vorzug.before : (letzterZug?.after ?? vorzug.after))
  const stift = useStift(aufBrett)
  const tippJetzt = phase === 'dran' && schritt === 'zug' && tipp > 0 ? tipps[tipp - 1] : undefined
  /** Am Anfang ist das Mattfeld markiert, und eine Zeile sagt, was die Markierung bedeutet. */
  const mattfeldGezeigt = u.stufe === 1 && ['figur', 'feld', 'reihenfolge'].includes(u.art) ? l?.plan.mattfeld : undefined
  const markierungen = new Map<string, { farbe: string; art: string }>()
  const pfeile: Pfeil[] = []
  const markiere = (felder: Square[] | undefined, art: 'ziel' | 'tipp') => { for (const f of felder ?? []) markierungen.set(f, { farbe: `var(--brett-${art})`, art }) }
  if (ansicht) {
    markiere(ansicht.felder, 'ziel')
    pfeile.push(...ansicht.pfeile)
  } else if (versuch?.urteil) {
    markiere(versuch.urteil.grund?.felder, 'tipp')
    pfeile.push(...(versuch.urteil.grund?.pfeile ?? []))
  } else if (phase !== 'gegner' && !fertig && !versuch) {
    const jetzt = phase === 'dran' || phase === 'erklaert'
    if (jetzt && mattfeldGezeigt && l) {
      markiere([mattfeldGezeigt], 'ziel')
      const da = u.art === 'feld' ? helferDa(stand.fen, l)[0] : undefined
      if (da) pfeile.push({ von: da, nach: l.plan.mattfeld, farbe: 'weg' })
    }
    if (jetzt && schritt === 'zug' && l && !ohneHilfe && (u.art === 'feld' || (u.art === 'drohung' && u.stufe === 1))) markiere([l.zug.from], 'tipp')
    if (jetzt) {
      markiere(gefunden.felder, 'ziel')
      pfeile.push(...gefunden.pfeile)
    }
    markiere(meldung?.felder, meldung?.art === 'gut' && phase === 'wirkung' ? 'ziel' : 'tipp')
    pfeile.push(...(meldung?.pfeile ?? []))
    if (tippJetzt) {
      markiere(tippJetzt.felder, 'tipp')
      if (tippJetzt.zug) pfeile.push({ ...tippJetzt.zug, farbe: 'gruen' })
    }
  }
  const symbole = versuch?.urteil?.wert === 'falsch' ? [{ feld: versuch.zug.to, art: 'falsch' as const }]
    : !ansicht && !aufgedeckt && letzterZug && letzterZug.color === ich && (phase === 'wirkung' || fertig) ? [{ feld: letzterZug.to, art: 'richtig' as const }] : []

  // ---------- Text ----------
  const tippbar = phase === 'dran' && tappziel !== null
  const fragenNr = ohneHilfe || nachfrage || (!u.alle && ['zug', 'matt', 'lohnt'].includes(schritt)) ? null : FRAGE_ZU[schritt] + 1
  const vorhaben = a.art === 'sofort' ? 'angreifen' : a.art === 'anders' ? 'anders' : 'heranholen'
  const frage = nachfrage === 'wo' ? 'Auf welchem Feld?' : nachfrage && gespielt && letzterZug
    ? luecke(letzterZug.after, ich, gespielt.plan, alle.filter((x) => uciVon(x.zug) === uciVon(gespielt.zug)).flatMap((x) => x.weg.slice(2, 3))).frage
    : schritt === 'zug' ? (gewaehlt ? `Wohin gehört ${DEIN[new Chess(stand.fen).get(gewaehlt)!.type]}?` : zugfrage(u.art, u.stufe, u.pruefung, l, stand.fen, stand.nr, vorhaben))
      : schritt === 'fehlt' ? 'Welche Figur fehlt noch?' : schritt === 'zuerst' ? 'Welche Figur verbesserst du zuerst?' : schritt === 'hilft' ? (u.stufe === 1 ? 'Welche Figur hilft auf dem markierten Feld schon?' : FRAGEN[2]) : (auswahl?.frage ?? FRAGEN[FRAGE_ZU[schritt]])
  const zwischenstand = u.art === 'reihenfolge' && stand.nr > 0 && phase === 'dran' && gespielt && l

  return (
    <BrettSeite
      kopf={<Kopf titel="Matt aufbauen" unter={`${ich === 'w' ? 'Weiß' : 'Schwarz'} am Zug`} ziel="/aufgaben" neben={!wiederholt && <Einheitsleiste ergebnisse={bisher.slice(bisher.length - platz).map((x) => x.richtig)} fertig={fertig ? bilanz.current.fehler === 0 && !bilanz.current.hilfe : null} />} />}
      brett={(
        <Brett
          fen={aufBrett}
          unten={ich}
          letzter={ansicht ? ansicht.letzter : zeigt}
          amZug={phase === 'dran' && schritt === 'zug' && !nachfrage ? ich : null}
          onZug={(von, nach, um) => zieh(von + nach + (um ?? ''))}
          onFeld={tippbar ? tippe : undefined}
          vorwahl={phase === 'dran' && schritt === 'zug' && !nachfrage ? gewaehlt : null}
          onUnerlaubt={(von, nach) => {
            spiele('unerlaubt')
            setMeldung({ art: 'neutral', text: warumUnerlaubt(stand.fen, von, nach) })
          }}
          onAntippen={phase === 'zurueck' ? nimmZurueck : undefined}
          symbole={symbole}
          pfeile={pfeile}
          markierungen={markierungen}
          stift={stift}
        />
      )}
      seite={(
        <section aria-label="Matt aufbauen" key={fertig ? 'fertig' : 'uebung'} className="rollen min-h-0 flex-1 px-4 pt-3.5 pb-4 knapp:pt-2.5">
          {fertig ? (
            <AufbauFertig a={a} vor={vor} verlauf={verlauf} gespielt={gespielt} aufgedeckt={aufgedeckt} fehler={fehler} hilfe={bilanz.current.hilfe} schluss={schluss} eigene={eigene} ansicht={ansicht} onAnsicht={setAnsicht} />
          ) : (
            <>
              {fragenNr && <Denkleiste nr={fragenNr} />}
              <h2 className="text-[18px] leading-6 font-semibold">{frage}</h2>
              {mattfeldGezeigt && <p className="mt-0.5 text-[16px] leading-[22px] text-leise">Auf {mattfeldGezeigt} willst du mattsetzen.</p>}
              {auswahl && !nachfrage && (phase === 'dran' || phase === 'erklaert' || phase === 'gegner') && (
                <div className="mt-2.5"><Antworten optionen={auswahl.optionen} richtig={auswahl.richtig} antwort={antwort} onAntwort={antworte} /></div>
              )}
              {phase === 'prueft' && <p role="status" className="erst-nach-warten mt-2.5 flex min-h-8 items-center gap-2 text-[16px] text-leise">Stockfish prüft deinen Zug<Denkpunkte /></p>}
              {meldung && phase !== 'prueft' && <Hinweis m={meldung} />}
              {tippJetzt && <p role="status" className="mt-3 rounded-[10px] bg-karte px-3 py-2.5 text-[16px] leading-[22px]"><b className="font-semibold text-weg">Tipp {tipp} von 3: </b>{tippJetzt.text}</p>}
              {zwischenstand && (standOffen
                ? <p role="status" className="mt-3 text-[16px] leading-[22px]">{wirkungen(gespielt.zug, uciVon(l.zug), l.plan.mattfeld)[0]?.text ?? 'Deine Figur steht besser.'} {l.zug.piece === gespielt.zug.piece ? 'Jetzt fehlt noch ein Zug.' : `Jetzt fehlt noch ${DEIN[l.zug.piece]}.`}</p>
                : <button type="button" onClick={() => setStandOffen(true)} className="mt-2 flex min-h-10 items-center gap-2 text-[15.5px] text-weg"><Info aria-hidden="true" className="size-[18px]" />Was ist erreicht, was fehlt noch?</button>)}
              {fehler >= 2 && onEinfacher && !u.alle && phase === 'dran' && (
                <button type="button" onClick={() => { bilanz.current.offen = true; merkeAktivitaet({ typ: 'aufbau', thema: a.paar ?? 'ohne', raetselId: a.id, richtig: false, hilfe: true, ...(wiederholt && { wiederholt: true }) }); onEinfacher() }} className="mt-2 flex min-h-10 items-center gap-2 text-[15.5px] text-weg">
                  <SkipForward aria-hidden="true" className="size-[18px]" />Erst eine einfachere Stellung
                </button>
              )}
            </>
          )}
        </section>
      )}
      leiste={stift.an ? <Stiftleiste stift={stift} /> : fertig ? (
        <Knopfleiste name="Weiter">
          <Knopf aria-label="Ohne Hilfe noch einmal" onClick={onNochmal}><RotateCcw aria-hidden="true" className="size-5" />Nochmal</Knopf>
          <Knopf art="haupt" className="flex-1" onClick={() => (!wiederholt && platz === EINHEIT - 1 ? wechsle('/aufgaben/aufbau/ende') : onWeiter())}>{u.alle ? 'Zurück zur Partie' : !wiederholt && platz === EINHEIT - 1 ? 'Ergebnis ansehen' : 'Nächste Stellung'}</Knopf>
        </Knopfleiste>
      ) : phase === 'erklaert' ? (
        <Knopfleiste name="Weiter"><Knopf art="haupt" className="flex-1" onClick={() => weiter()}>Weiter</Knopf></Knopfleiste>
      ) : (
        <Werkzeugleiste name="Hilfen">
          <Werkzeug icon={Lightbulb} text={tipp > 0 ? 'Mehr Tipp' : 'Tipp'} aktiv={tipp > 0} disabled={phase !== 'dran' || tipp >= (schritt === 'zug' && !nachfrage ? 3 : tappziel ? 2 : 1)} onClick={hilf} />
          <Werkzeug icon={Eye} text="Lösung" disabled={phase !== 'dran'} onClick={loese} />
          <Werkzeug icon={Pencil} text="Zeichnen" onClick={() => stift.setzeAn(true)} />
          {!u.alle && <Werkzeug icon={SkipForward} text="Andere" onClick={onAndere} />}
        </Werkzeugleiste>
      )}
    />
  )
}

function Hinweis({ m }: { m: Meldung }) {
  const Icon = Zeichen[m.art]
  const zeile = useRef<HTMLParagraphElement>(null)
  // Auf kleinen Bildschirmen läge die Erklärung sonst unter dem Rand.
  useEffect(() => {
    // Ohne Rückgabewert: Neuere Browser liefern hier ein Versprechen, und React hielte es für die Aufräumfunktion.
    zeile.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [m])
  return (
    <p ref={zeile} role="status" className="mt-2.5 flex items-start gap-2.5 text-[16px] leading-[22px]">
      <Icon aria-hidden="true" className={`mt-px size-[22px] shrink-0 ${ZEICHENFARBE[m.art]}`} strokeWidth={2} />
      <span className="flex-1">{m.text}</span>
    </p>
  )
}

/** Die fünf Fragen haben immer dieselbe Reihenfolge. Man sieht, bei welcher man gerade ist. */
function Denkleiste({ nr }: { nr: number }) {
  return (
    <div role="img" aria-label={`Frage ${nr} von 5`} className="mb-1.5 flex items-center gap-1.5">
      {FRAGEN.map((_, i) => (
        <span key={i} className={`flex size-[21px] items-center justify-center rounded-full text-[13px] font-semibold tabular-nums ${i + 1 === nr ? 'bg-weg text-tinte' : 'bg-karte text-leise'}`}>{i + 1}</span>
      ))}
    </div>
  )
}

/** Sechs Stellungen sind eine Einheit. Die letzte ist ohne Hilfen. */
function Einheitsleiste({ ergebnisse, fertig }: { ergebnisse: boolean[]; fertig: boolean | null }) {
  const alle = fertig === null ? ergebnisse : [...ergebnisse, fertig]
  return (
    <div role="img" aria-label={`Stellung ${Math.min(EINHEIT, ergebnisse.length + 1)} von ${EINHEIT}`} className="mr-2.5 flex shrink-0 gap-[3px]">
      {Array.from({ length: EINHEIT }, (_, i) => (
        <span key={i} className={`h-1.5 w-3 rounded-full ${i < alle.length ? (alle[i] ? 'bg-gut' : 'bg-leise') : i === alle.length && fertig === null ? 'bg-weg' : 'bg-karte-hoch'}`} />
      ))}
    </div>
  )
}
