import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { Chess, type Color, type Square } from 'chess.js'
import { ZUG_SYMBOLE, type SymbolArt } from '../coach/symbole'
import { NAME } from '../coach/sprache'
import { zielfelder, zugPruefen, type Umwandlung } from '../game/rules'
import { legeTastbrett, useHaptik, vibriere, type Tastbrett } from '../haptik/haptik'
import { istHell } from '../lernen/felder'
import { useEinstellung } from '../speicher/einstellungen'
import { ersterAbgleich, gleicheAb } from './abgleich'
import { figurBild } from './figuren'
import { feldBei, pfeilPfad, punktVon } from './geometrie'
import { gleitSchweif, ziehSchweif, type Ziehschweif } from './schweif'
import { ZEICHENFARBEN, mausfarbe, useStift, type Stift, type Strich } from './stift'
import { Zugsymbol } from './Zugsymbol'

export interface Pfeil {
  von: string
  nach: string
  /** „weg“ zeigt schwach, wohin es später geht, „matt“, was die Figuren zum Matt beitragen. */
  farbe?: 'gruen' | 'blau' | 'rot' | 'weg' | 'matt'
}
export interface Markierung {
  farbe: string
  art: string
}

interface Props {
  fen: string
  /** Farbe am unteren Rand. */
  unten?: Color
  letzter?: { from: string; to: string } | null
  /** Wer darf ziehen? Ohne Angabe zeigt das Brett nur an. */
  amZug?: Color | null
  /** Führt den Zug aus. false: Der Zug wird nicht angenommen, die Figur gleitet zurück. */
  onZug?: (von: Square, nach: Square, umwandlung?: Umwandlung) => boolean
  onUnerlaubt?: (von: Square, nach: Square) => void
  pfeile?: Pfeil[]
  markierungen?: Map<string, Markierung>
  /** Zugsymbole oben rechts an den Figuren. Mit der Nummer des Halbzugs erscheint das Zeichen eines Schlagzugs auch dann neu, wenn dort schon das gleiche stand. */
  symbole?: Brettzeichen[]
  /** Damit teilt das Brett die Zeichnung mit der Leiste darunter. Ohne gibt es keine Farbwahl. */
  stift?: Stift
  /** Dieser König hat verloren und liegt. */
  gefallen?: Color | null
  /** Gewöhnliches Antippen, also kein Zeichnen. Gemeldet wird es erst, wenn kein zweites Tippen mehr folgt. */
  onAntippen?: () => void
  /** Statt zu ziehen tippt man auf ein Feld, zum Beispiel als Antwort auf eine Frage. Gemeldet wird sofort. */
  onFeld?: (feld: Square) => void
  /** Diese Figur ist schon ausgewählt, weil man sie gerade gefunden hat. Ein Tipp auf das Zielfeld genügt, und wer sie noch einmal antippt, wählt sie nicht ab. */
  vorwahl?: Square | null
}

/** Grün ist der beste Zug, violett führt der Plan weiter, rot droht. Alle anderen Ideen bleiben neutral. */
const PFEILFARBE = { gruen: '#2a8a3a', blau: '#1c2442', rot: '#d3382a', weg: '#7a52e8', matt: '#7a52e8' }
const WAHL: { art: Umwandlung; name: string }[] = [
  { art: 'q', name: 'Dame' }, { art: 'n', name: 'Springer' }, { art: 'r', name: 'Turm' }, { art: 'b', name: 'Läufer' },
]
/** Ab dieser Strecke in Pixeln wird aus einem Antippen ein Ziehen. */
const ZIEHSCHWELLE = 5
/** So schnell muss das zweite Tippen auf dasselbe Feld folgen, damit es eine Zeichnung beginnt. */
const DOPPELT_MS = 350
const SYMBOL_GROESSE = 5.4
const IST_MAC = /Mac/.test(navigator.platform)
/** So nah am Bildschirmrand deutet iOS eine Berührung als „zurück“. */
const WISCHRAND = 32

interface Griff {
  feld: Square
  el: HTMLImageElement
  rect: DOMRect
  startX: number
  startY: number
  zieht: boolean
  warGewaehlt: boolean
  finger: boolean
  /** Über diesem Feld schwebt die Figur gerade. */
  ueber: Square | null
  schweif?: Ziehschweif | null
  /** Das Zugsymbol der Figur. Es gehört zu ihr und bleibt nicht allein auf dem leeren Feld zurück. */
  symbol?: Element | null
}

function hebeSymbolAb(g: Griff) {
  g.symbol = g.el.closest('.brett')?.querySelector(`[data-symbol-feld="${g.feld}"]`)
  g.symbol?.setAttribute('data-abgehoben', '')
}

/** Die Figur ist nicht mehr in der Luft. */
function beendeZiehen(g: Griff | null) {
  g?.schweif?.ende()
  g?.symbol?.removeAttribute('data-abgehoben')
  g?.el.removeAttribute('data-zieht')
}

function lage(feld: string, unten: Color): string {
  const { s, z } = punktVon(feld, unten)
  return `translate(${s * 100}%, ${z * 100}%)`
}

function feldName(spiel: Chess, feld: Square): string {
  const f = spiel.get(feld)
  if (!f) return `${feld}, leer`
  const endung = f.type === 'q' ? '' : 'r'
  return `${feld}, ${f.color === 'w' ? 'weiße' : 'schwarze'}${endung} ${NAME[f.type]}`
}

interface Brettzeichen {
  feld: string
  art: SymbolArt
  halbzug?: number
}

const symbolName = (s: Brettzeichen) => `${s.halbzug ?? ''}${s.feld}${s.art}`

/** Zugsymbol oben rechts an seiner Figur. Kommt es zusammen mit dem Zug, wartet es, bis die Figur da ist. */
function Brettsymbol({ feld, art, unten, nachgereicht }: Brettzeichen & { unten: Color; nachgereicht: boolean }) {
  // Was beim Erscheinen gilt, bleibt. Eine spätere Änderung würde das Aufpoppen noch einmal abspielen.
  const [sofort] = useState(nachgereicht)
  const ort = punktVon(feld, unten)
  return (
    <span
      className="brett-symbol"
      data-symbol-feld={feld}
      data-sofort={sofort || undefined}
      style={{
        width: `${SYMBOL_GROESSE}%`,
        left: `${Math.min(100 - SYMBOL_GROESSE, (ort.s + 1) * 12.5 - SYMBOL_GROESSE * 0.66)}%`,
        top: `${Math.max(0, ort.z * 12.5 - SYMBOL_GROESSE * 0.34)}%`,
      }}
    >
      <Zugsymbol art={art} className="block w-full" />
    </span>
  )
}

export function Brett({ fen, unten = 'w', letzter, amZug = null, onZug, onUnerlaubt, pfeile, markierungen, symbole, stift: vonAussen, gefallen, onAntippen, onFeld, vorwahl = null }: Props) {
  const optionen = useEinstellung('brett')
  const spiel = useMemo(() => new Chess(fen), [fen])
  const brettRef = useRef<HTMLDivElement>(null)
  const zielRef = useRef<HTMLDivElement>(null)
  const schweifRef = useRef<HTMLDivElement>(null)
  const griff = useRef<Griff | null>(null)
  const getippt = useRef<Square | null>(null)
  const eigenerStift = useStift(fen)
  const stift = vonAussen ?? eigenerStift
  /** Hier hat das Zeichnen begonnen: mit der rechten Maustaste, am Mac auch mit Strg und Klick, mit dem Stift oder durch doppeltes Tippen. */
  const ansatz = useRef<{ von: Square; rect: DOMRect; art: 'rechts' | 'strgklick' | 'stift' | 'doppelt'; zeiger: number } | null>(null)
  /** Das letzte Tippen, solange noch ein zweites folgen kann. Erst danach räumt es die Zeichnung weg. */
  const tipp = useRef<{ feld: Square | null; fen: string; uhr: ReturnType<typeof setTimeout>; raeume: () => void } | null>(null)
  useEffect(() => () => {
    clearTimeout(tipp.current?.uhr)
    griff.current?.schweif?.ende()
  }, [])
  const [entwurf, setEntwurf] = useState<{ fen: string; strich: Strich } | null>(null)

  // Die Auswahl gilt nur für die Stellung, in der sie getroffen wurde.
  const [wahl, setWahl] = useState<{ fen: string; feld: Square } | null>(null)
  const [umwandlung, setUmwandlung] = useState<{ fen: string; von: Square; nach: Square } | null>(null)
  const [fokus, setFokus] = useState<Square>(unten === 'w' ? 'e2' : 'e7')
  const [vorgewaehlt, setVorgewaehlt] = useState<Square | null>(null)
  if (vorgewaehlt !== vorwahl) {
    setVorgewaehlt(vorwahl)
    if (vorwahl) setWahl({ fen, feld: vorwahl })
  }
  const auswahl = wahl?.fen === fen ? wahl.feld : null
  const offeneWahl = umwandlung?.fen === fen ? umwandlung : null
  // Nicht isGameOver(): In den Lektionen steht auch mal nur ein Springer neben den Königen. Das wäre
  // in einer Partie remis, ziehen soll man hier trotzdem. Ob eine Partie vorbei ist, weiß die Partie-Seite.
  const hatZuege = useMemo(() => spiel.moves().length > 0, [spiel])
  const kannZiehen = amZug !== null && spiel.turn() === amZug && hatZuege

  // Diese Zugsymbole standen schon fest, als die Stellung aufs Brett kam. Jedes weitere reicht Stockfish nach.
  const [mitDemZug, setMitDemZug] = useState({ fen, namen: symbole?.map(symbolName) ?? [] })
  if (mitDemZug.fen !== fen) setMitDemZug({ fen, namen: symbole?.map(symbolName) ?? [] })

  const [abgleich, setAbgleich] = useState(() => ersterAbgleich(fen))
  let bild = abgleich
  if (abgleich.fen !== fen) {
    bild = gleicheAb(abgleich, fen)
    setAbgleich(bild)
  }

  const ziele = useMemo(() => new Set<string>(auswahl && kannZiehen ? zielfelder(spiel, auswahl) : []), [spiel, auswahl, kannZiehen])
  const schachFeld = useMemo(() => {
    if (!spiel.isCheck()) return null
    return spiel.board().flat().find((f) => f?.type === 'k' && f.color === spiel.turn())?.square ?? null
  }, [spiel])

  // Bewegungsunschärfe für alles, was von selbst gleitet. Eine von Hand abgesetzte Figur ist schon am Ziel.
  const vorher = useRef({ unten, figuren: bild.figuren })
  useLayoutEffect(() => {
    const alt = vorher.current
    vorher.current = { unten, figuren: bild.figuren }
    const ebene = schweifRef.current
    if (!ebene || alt.unten !== unten) return
    const felder = new Map(alt.figuren.map((f) => [f.id, f.feld]))
    const gezogen = bild.figuren.filter((f) => felder.has(f.id) && felder.get(f.id) !== f.feld)
    // Mehr als König und Turm bewegt kein Zug. Dann springt die Stellung, und Schweife wären nur Unruhe.
    if (gezogen.length > 2) return
    for (const f of gezogen) {
      const el = brettRef.current?.querySelector<HTMLImageElement>(`[data-figur="${f.id}"]`)
      if (!el || el.style.transition === 'none') continue
      const [a, b] = [punktVon(felder.get(f.id)!, unten), punktVon(f.feld, unten)]
      gleitSchweif(ebene, el, lage(felder.get(f.id)!, unten), lage(f.feld, unten), Math.hypot(a.s - b.s, a.z - b.z))
    }
  }, [bild.figuren, unten])

  // Ein Zeichen kann auch erst eintreffen, während die Figur schon in der Luft ist.
  useLayoutEffect(() => {
    if (griff.current?.zieht) hebeSymbolAb(griff.current)
  }, [symbole])

  // Ein laufender Griff ist nach einem Stellungswechsel hinfällig.
  useEffect(() => {
    const g = griff.current
    beendeZiehen(g)
    if (g?.el.isConnected) g.el.style.transition = ''
    griff.current = null
    ansatz.current = null
    zielRef.current?.removeAttribute('data-sichtbar')
  }, [fen])

  const beruehrbar = amZug !== null || onFeld !== undefined || stift.an
  const mitTastbrett = useHaptik() === 'schalter' && beruehrbar
  const tastbrett = useRef<Tastbrett | null>(null)
  useEffect(() => {
    const el = brettRef.current
    if (!el || !mitTastbrett) return
    const t = legeTastbrett(el)
    tastbrett.current = t
    return () => {
      tastbrett.current = null
      t.entferne()
    }
  }, [mitTastbrett])
  // iOS deutet eine Berührung am Rand sonst als „zurück“. Auf dem Brett heißt sie „ziehen“.
  useEffect(() => {
    const el = brettRef.current
    if (!el) return
    const halt = (e: TouchEvent) => {
      if (!e.cancelable || (e.target as Element).closest('button')) return
      // Ein Brett nur zum Ansehen lässt die Seite rollen, außer das zweite Tippen beginnt gerade einen Pfeil.
      if (!beruehrbar && !ansatz.current) return
      // Abseits vom Rand braucht der Schalter die Berührung selbst, sonst klopft er nicht.
      const x = e.touches[0]?.clientX ?? 0
      if (mitTastbrett && x > WISCHRAND && x < innerWidth - WISCHRAND) return
      e.preventDefault()
    }
    el.addEventListener('touchstart', halt, { passive: false })
    return () => el.removeEventListener('touchstart', halt)
  }, [beruehrbar, mitTastbrett])

  function feldAn(e: PointerEvent, rect: DOMRect): Square | null {
    return feldBei(
      Math.floor(((e.clientX - rect.left) / rect.width) * 8),
      Math.floor(((e.clientY - rect.top) / rect.height) * 8),
      unten,
    )
  }

  /** Versucht einen Zug. Gibt zurück, ob die Figur am Ziel bleibt. */
  function versuche(von: Square, nach: Square): boolean {
    const { legal, umwandlungNoetig } = zugPruefen(spiel, von, nach)
    setWahl(null)
    if (!legal) {
      onUnerlaubt?.(von, nach)
      return false
    }
    if (umwandlungNoetig) {
      setUmwandlung({ fen, von, nach })
      return false
    }
    return onZug?.(von, nach) ?? false
  }

  // ---------- Zeichnen ----------
  function strichBis(e: PointerEvent): Strich | null {
    const a = ansatz.current
    const nach = a && feldAn(e, a.rect)
    if (!a || !nach) return null
    const { shiftKey, altKey, ctrlKey } = e
    return { von: a.von, nach, farbe: a.art === 'stift' || a.art === 'doppelt' ? stift.farbe : mausfarbe({ shiftKey, altKey, ctrlKey: ctrlKey && a.art === 'rechts' }, nach === a.von) }
  }

  function zeigeEntwurf(e: PointerEvent) {
    const strich = strichBis(e)
    setEntwurf((alt) => (alt && strich && alt.fen === fen && alt.strich.nach === strich.nach && alt.strich.farbe === strich.farbe ? alt : strich && { fen, strich }))
  }

  /** Nimmt das letzte Tippen aus der Wartezeit. Zählt es als einfaches, räumt es jetzt auf. */
  function beendeTipp(einfach: boolean) {
    const t = tipp.current
    tipp.current = null
    clearTimeout(t?.uhr)
    if (einfach) t?.raeume()
  }

  function druecken(e: PointerEvent<HTMLDivElement>) {
    if (offeneWahl || griff.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const feld = feldAn(e, rect)
    const doppelt = e.button === 0 && feld !== null && tipp.current?.feld === feld && tipp.current.fen === fen
    beendeTipp(!doppelt)
    const art = e.button === 2 ? 'rechts' : IST_MAC && e.button === 0 && e.ctrlKey ? 'strgklick' : stift.an && e.button === 0 ? 'stift' : doppelt ? 'doppelt' : null
    if (art) {
      if (!feld || ansatz.current) return
      setWahl(null)
      getippt.current = null
      e.currentTarget.setPointerCapture(e.pointerId)
      ansatz.current = { von: feld, rect, art, zeiger: e.pointerId }
      zeigeEntwurf(e)
      return
    }
    if (e.button !== 0) return
    // Wie bei chess.com räumt ein normaler Klick die Zeichnung weg. Folgt gleich ein zweiter auf dasselbe
    // Feld, wird gezeichnet, und was schon da ist, bleibt stehen.
    const raeume = () => {
      stift.leere()
      onAntippen?.()
    }
    if (onFeld) {
      // Eine Antwort gilt sofort. Das nächste Tippen auf dasselbe Feld ist kein Doppeltippen, sondern der Zug danach.
      raeume()
      getippt.current = feld
      return
    }
    tipp.current = { feld, fen, raeume, uhr: setTimeout(() => beendeTipp(true), DOPPELT_MS) }
    if (!kannZiehen || !feld) return
    const figur = bild.figuren.find((f) => f.feld === feld)
    if (figur?.farbe === amZug) {
      const el = e.currentTarget.querySelector<HTMLImageElement>(`[data-figur="${figur.id}"]`)
      if (!el) return
      e.currentTarget.setPointerCapture(e.pointerId)
      griff.current = {
        feld, el, rect, startX: e.clientX, startY: e.clientY, zieht: false,
        warGewaehlt: auswahl === feld && feld !== vorwahl, finger: e.pointerType === 'touch', ueber: feld,
      }
      setWahl({ fen, feld })
      vibriere('tick')
      return
    }
    getippt.current = auswahl ? feld : null
  }

  function bewegen(e: PointerEvent<HTMLDivElement>) {
    if (ansatz.current?.zeiger === e.pointerId) return zeigeEntwurf(e)
    const g = griff.current
    if (!g) return
    // Die rechte Taste bricht einen Zug ab, solange die Figur noch in der Luft ist.
    if (e.buttons & 2) return abbrechen()
    const q = g.rect.width / 8
    const groesse = g.finger ? 1.75 : 1.08
    if (!g.zieht) {
      if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < ZIEHSCHWELLE) return
      g.zieht = true
      beendeTipp(true)
      tastbrett.current?.klopfe()
      g.el.style.transition = 'none'
      g.el.setAttribute('data-zieht', '')
      hebeSymbolAb(g)
      if (schweifRef.current) g.schweif = ziehSchweif(schweifRef.current, g.el, q, groesse)
    }
    const x = e.clientX - g.rect.left - q / 2
    // Unter dem Finger sieht man nichts. Deshalb schwebt die Figur größer darüber.
    const y = e.clientY - g.rect.top - q / 2 - (g.finger ? q * 0.85 : 0)
    // Wie schräg sie liegt, bestimmt ihr Tempo, siehe ziehSchweif().
    g.el.style.transform = `translate(${x}px, ${y}px) rotate(var(--neigung, 0deg)) scale(${groesse})`
    g.schweif?.bewege(x, y)
    const ziel = feldAn(e, g.rect)
    if (ziel !== g.ueber) {
      g.ueber = ziel
      // Über jedem erlaubten Feld rastet die Figur spürbar ein.
      if (ziel && ziele.has(ziel)) {
        vibriere('tick')
        tastbrett.current?.klopfe()
      }
    }
    const anzeige = zielRef.current
    if (!anzeige) return
    if (ziel) {
      anzeige.style.transform = lage(ziel, unten)
      anzeige.setAttribute('data-sichtbar', g.finger ? 'finger' : 'maus')
    } else anzeige.removeAttribute('data-sichtbar')
  }

  function loslassen(e: PointerEvent<HTMLDivElement>) {
    if (ansatz.current?.zeiger === e.pointerId) {
      const strich = strichBis(e)
      ansatz.current = null
      setEntwurf(null)
      // Wer neben dem Brett loslässt, hat es sich anders überlegt.
      if (!strich) return
      stift.zeichne(strich)
      vibriere('tick')
      tastbrett.current?.bestaetige()
      return
    }
    const g = griff.current
    griff.current = null
    beendeZiehen(g)
    zielRef.current?.removeAttribute('data-sichtbar')
    if (!g) {
      const feld = getippt.current
      getippt.current = null
      if (feld && onFeld) {
        if (feldAn(e, e.currentTarget.getBoundingClientRect()) !== feld) return
        tastbrett.current?.bestaetige()
        vibriere('tick')
        onFeld(feld)
        return
      }
      if (!feld || !auswahl) return
      if (feldAn(e, e.currentTarget.getBoundingClientRect()) === feld && ziele.has(feld)) {
        tastbrett.current?.bestaetige()
        versuche(auswahl, feld)
      } else setWahl(null)
      return
    }
    if (!g.zieht) {
      if (g.warGewaehlt) setWahl(null)
      else tastbrett.current?.bestaetige()
      return
    }
    const ziel = feldAn(e, g.rect)
    const bleibt = ziel !== null && ziel !== g.feld && versuche(g.feld, ziel)
    if (bleibt) {
      // Losgelassen heißt angekommen: kein Nachgleiten vom Finger zum Feld.
      g.el.style.transform = lage(ziel, unten)
      requestAnimationFrame(() => requestAnimationFrame(() => (g.el.style.transition = '')))
    } else {
      g.el.style.transition = ''
      g.el.style.transform = lage(g.feld, unten)
      if (ziel === null) setWahl(null)
    }
  }

  function abbrechen() {
    // Die Seite rollt: Das war kein Tippen.
    beendeTipp(false)
    const g = griff.current
    griff.current = null
    beendeZiehen(g)
    ansatz.current = null
    setEntwurf(null)
    zielRef.current?.removeAttribute('data-sichtbar')
    if (!g) return
    g.el.style.transition = ''
    g.el.style.transform = lage(g.feld, unten)
    setWahl(null)
  }

  function taste(e: KeyboardEvent<HTMLDivElement>) {
    const richtung = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (richtung) {
      e.preventDefault()
      const p = punktVon(fokus, unten)
      const neu = feldBei(p.s + richtung[0], p.z + richtung[1], unten)
      if (!neu) return
      setFokus(neu)
      brettRef.current?.querySelector<HTMLElement>(`[data-square="${neu}"]`)?.focus()
      return
    }
    if (e.key === 'Escape') {
      setWahl(null)
      stift.setzeAn(false)
    }
    if ((e.key !== 'Enter' && e.key !== ' ') || (!kannZiehen && !onFeld) || offeneWahl) return
    e.preventDefault()
    if (onFeld) return onFeld(fokus)
    if (auswahl && ziele.has(fokus)) versuche(auswahl, fokus)
    else if ((auswahl !== fokus || fokus === vorwahl) && spiel.get(fokus)?.color === amZug) setWahl({ fen, feld: fokus })
    else setWahl(null)
  }

  const wahlOrt = offeneWahl && punktVon(offeneWahl.nach, unten)
  const neuerStrich = entwurf?.fen === fen ? entwurf.strich : null
  const striche = neuerStrich ? [...stift.striche.filter((s) => s.von !== neuerStrich.von || s.nach !== neuerStrich.nach), neuerStrich] : stift.striche
  const gezeichnet = new Map(striche.filter((s) => s.von === s.nach).map((s) => [s.von, s.farbe]))
  // Wie bei chess.com trägt der letzte Zug die Farbe seiner Bewertung.
  const bewertet = letzter && symbole?.find((s) => s.feld === letzter.to)

  return (
    <div
      ref={brettRef}
      role="grid"
      aria-label={unten === 'w' ? 'Schachbrett, Weiß unten' : 'Schachbrett, Schwarz unten'}
      className="brett"
      data-fen={fen}
      data-aktiv={kannZiehen || undefined}
      data-antippen={onFeld ? '' : undefined}
      data-stift={stift.an || undefined}
      data-bewertet={bewertet ? '' : undefined}
      style={{ '--stift': ZEICHENFARBEN[stift.farbe].knopf, ...(bewertet && { '--letzter': ZUG_SYMBOLE[bewertet.art].farbe }) } as CSSProperties}
      onPointerDown={druecken}
      onPointerMove={bewegen}
      onPointerUp={loslassen}
      onPointerCancel={abbrechen}
      onKeyDown={taste}
      onContextMenu={(e) => e.preventDefault()}
    >
      {[0, 1, 2, 3, 4, 5, 6, 7].map((z) => (
        <div key={z} role="row" className="contents">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((s) => {
            const feld = feldBei(s, z, unten) as Square
            const ziel = optionen.zielfelder && ziele.has(feld)
            const m = markierungen?.get(feld)
            return (
              <div
                key={feld}
                role="gridcell"
                data-square={feld}
                data-letzter={letzter && (letzter.from === feld || letzter.to === feld) ? '' : undefined}
                data-auswahl={auswahl === feld ? '' : undefined}
                data-schach={schachFeld === feld ? '' : undefined}
                data-ziel={ziel ? (bild.figuren.some((f) => f.feld === feld) ? 'schlagen' : 'frei') : undefined}
                aria-label={feldName(spiel, feld)}
                aria-selected={auswahl === feld}
                tabIndex={(amZug !== null || onFeld) && fokus === feld ? 0 : -1}
                onFocus={() => setFokus(feld)}
                className={`feld ${istHell(feld) ? 'feld-hell' : 'feld-dunkel'}`}
              >
                {m && <span data-markierung={m.art} className="feld-markierung" style={{ backgroundColor: m.farbe }} />}
                {gezeichnet.has(feld) && <span data-gezeichnet={gezeichnet.get(feld)} className="feld-markierung" style={{ backgroundColor: ZEICHENFARBEN[gezeichnet.get(feld)!].feld }} />}
                {optionen.koordinaten && s === 0 && <span aria-hidden="true" className="koordinate koordinate-reihe">{feld[1]}</span>}
                {optionen.koordinaten && z === 7 && <span aria-hidden="true" className="koordinate koordinate-linie">{feld[0]}</span>}
              </div>
            )
          })}
        </div>
      ))}

      {optionen.zentrum && <div aria-hidden="true" className="brett-zentrum" />}

      {/* Neue Drehung, neue Ebene: Beim Umdrehen sollen nicht alle Figuren quer übers Brett fliegen. */}
      <div key={unten} aria-hidden="true" className="figuren">
        <div ref={schweifRef} />
        {bild.geschlagen.map((f) => (
          <img key={`x${f.id}`} src={figurBild(f.farbe, f.art)} alt="" draggable={false} className="figur geschlagen" style={{ transform: lage(f.feld, unten) }} />
        ))}
        {bild.figuren.map((f) => (
          <img
            key={f.id}
            data-figur={f.id}
            data-art={f.farbe + f.art}
            data-feld={f.feld}
            src={figurBild(f.farbe, f.art)}
            alt=""
            draggable={false}
            data-gefallen={f.art === 'k' && f.farbe === gefallen ? '' : undefined}
            className="figur"
            style={{ transform: lage(f.feld, unten) + (f.art === 'k' && f.farbe === gefallen ? ' translateY(3%) rotate(84deg)' : '') }}
          />
        ))}
        <div ref={zielRef} className="ziehziel" />
      </div>

      {pfeile && pfeile.length > 0 && (
        <svg className="pfeile" viewBox="0 0 8 8" aria-hidden="true">
          {pfeile.map((p) => (
            <path
              key={(p.farbe ?? '') + p.von + p.nach}
              data-pfeil={p.von + p.nach}
              data-farbe={p.farbe ?? 'gruen'}
              d={pfeilPfad(punktVon(p.von, unten), punktVon(p.nach, unten))}
              fill={PFEILFARBE[p.farbe ?? 'gruen']}
              stroke="#f5f1e8"
              strokeWidth={p.farbe === 'weg' || p.farbe === 'matt' ? 0 : 0.045}
              opacity={p.farbe === 'weg' ? 0.5 : p.farbe === 'matt' ? 0.6 : p.farbe === 'blau' ? 0.72 : 0.88}
            />
          ))}
        </svg>
      )}

      {striche.length > gezeichnet.size && (
        <svg className="pfeile" viewBox="0 0 8 8" aria-hidden="true">
          {striche.filter((s) => s.von !== s.nach).map((s) => (
            <path key={s.von + s.nach} data-strich={s.von + s.nach} data-farbe={s.farbe} d={pfeilPfad(punktVon(s.von, unten), punktVon(s.nach, unten))} fill={ZEICHENFARBEN[s.farbe].pfeil} />
          ))}
        </svg>
      )}

      {symbole?.map((s) => (
        <Brettsymbol key={symbolName(s)} {...s} unten={unten} nachgereicht={mitDemZug.fen === fen && !mitDemZug.namen.includes(symbolName(s))} />
      ))}

      {offeneWahl && wahlOrt && (
        <div className="umwandlung" role="dialog" aria-label="Umwandlung" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" aria-label="Umwandlung abbrechen" className="umwandlung-grund" onClick={() => setUmwandlung(null)} />
          {WAHL.map((w, i) => (
            <button
              key={w.art}
              type="button"
              aria-label={w.name}
              className="umwandlung-wahl"
              style={{ left: `${wahlOrt.s * 12.5}%`, top: `${(wahlOrt.z === 0 ? i : 7 - i) * 12.5}%` }}
              onClick={() => {
                setUmwandlung(null)
                onZug?.(offeneWahl.von, offeneWahl.nach, w.art)
              }}
            >
              <img src={figurBild(spiel.turn(), w.art)} alt="" draggable={false} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
