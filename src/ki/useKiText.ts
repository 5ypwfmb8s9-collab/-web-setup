// Holt den KI-Text zu einem Auftrag: erst nach kurzer Pause, nie doppelt, und bricht ab,
// sobald die Stellung eine andere ist.
import { useEffect, useEffectEvent, useState } from 'react'
import { useEinstellung } from '../speicher/einstellungen'
import type { Auftrag } from './auftrag'
import { BRAUCHT_EINSTELLUNG, frageClaude, type KiFehler } from './claude'
import { fertigeWerte } from './teiljson'

export type KiPhase =
  /** Kein Schlüssel eingetragen. */
  | 'aus'
  /** Es gibt noch nichts zu erklären, z. B. weil Stockfish noch rechnet. */
  | 'wartet'
  /** Claude schreibt nur auf Knopfdruck. */
  | 'bereit'
  | 'schreibt' | 'fertig' | 'fehler'

export interface KiStand<T> {
  phase: KiPhase
  /** Was schon da und geprüft ist. */
  text: T | null
  /** So viele Sätze passten nicht zur Stellung und erscheinen nicht. */
  verworfen: number
  fehler: KiFehler | null
  starte: () => void
}

interface Lauf {
  id: string
  phase: 'schreibt' | 'fertig' | 'fehler'
  text: unknown
  verworfen: number
  fehler: KiFehler | null
}

/** Wer schnell weiterzieht, soll nicht für Texte bezahlen, die er nie sieht. */
const PAUSE_MS = 600
const MERKEN = 200
const fertige = new Map<string, Lauf>()
/** Mit diesem Schlüssel und Modell geht es nicht. Dann versucht die App es nicht bei jedem Zug von Neuem. */
let sperre: { schluessel: string; modell: string; fehler: KiFehler } | null = null

/** Nach einer erfolgreichen Prüfung in den Einstellungen darf die App es wieder versuchen. */
export function hebeSperreAuf() {
  sperre = null
}

/**
 * @param automatisch Ohne Knopfdruck beginnen, sofern das in den Einstellungen an ist.
 */
export function useKiText<T>(auftrag: Auftrag<T> | null, automatisch: boolean): KiStand<T> {
  const ki = useEinstellung('ki')
  const id = auftrag && ki.schluessel ? `${ki.modell} ${auftrag.id}` : null
  const [lauf, setLauf] = useState<Lauf | null>(null)
  const [wunsch, setWunsch] = useState<{ id: string; nr: number } | null>(null)
  const bekannt = id === null ? undefined : fertige.get(id)
  const gesperrt = sperre?.schluessel === ki.schluessel && sperre.modell === ki.modell ? sperre.fehler : null
  const nr = wunsch !== null && wunsch.id === id ? wunsch.nr : 0
  // Ein begonnener Text läuft weiter, auch wenn der Reiter gewechselt wird. Bezahlt ist er ohnehin.
  const soll = id !== null && !bekannt && (lauf?.id === id || nr > 0 || (automatisch && ki.automatisch && !gesperrt))

  const beginne = useEffectEvent(async (kennung: string, signal: AbortSignal) => {
    if (!auftrag) return
    const { lies, ...anfrage } = auftrag.bau()
    const melde = (json: string, phase: 'schreibt' | 'fertig'): Lauf => {
      const { text, verworfen } = lies(fertigeWerte(json))
      const neu: Lauf = { id: kennung, phase, text, verworfen: verworfen.length, fehler: null }
      setLauf(neu)
      return neu
    }
    setLauf({ id: kennung, phase: 'schreibt', text: null, verworfen: 0, fehler: null })
    const antwort = await frageClaude(anfrage, ki, signal, (bisher) => { if (!signal.aborted) melde(bisher, 'schreibt') })
    if (signal.aborted) return
    if ('text' in antwort) {
      if (fertige.size >= MERKEN) fertige.delete(fertige.keys().next().value as string)
      fertige.set(kennung, melde(antwort.text, 'fertig'))
    } else if (antwort.fehler !== 'abgebrochen') {
      if (BRAUCHT_EINSTELLUNG.has(antwort.fehler)) sperre = { schluessel: ki.schluessel, modell: ki.modell, fehler: antwort.fehler }
      setLauf({ id: kennung, phase: 'fehler', text: null, verworfen: 0, fehler: antwort.fehler })
    }
  })
  useEffect(() => {
    if (!soll || id === null) return
    const halt = new AbortController()
    const t = setTimeout(() => void beginne(id, halt.signal), PAUSE_MS)
    return () => {
      clearTimeout(t)
      halt.abort()
    }
  }, [soll, id, nr])

  const starte = () => { if (id !== null) setWunsch({ id, nr: nr + 1 }) }
  const jetzt = bekannt ?? (lauf !== null && lauf.id === id ? lauf : null)
  if (!ki.schluessel) return { phase: 'aus', text: null, verworfen: 0, fehler: null, starte }
  if (id === null) return { phase: 'wartet', text: null, verworfen: 0, fehler: null, starte }
  if (jetzt) return { phase: jetzt.phase, text: jetzt.text as T | null, verworfen: jetzt.verworfen, fehler: jetzt.fehler, starte }
  if (soll) return { phase: 'schreibt', text: null, verworfen: 0, fehler: null, starte }
  return { phase: gesperrt && automatisch && ki.automatisch ? 'fehler' : 'bereit', text: null, verworfen: 0, fehler: gesperrt, starte }
}
