// Lädt das große Stockfish-Netz im Hintergrund. Der Download läuft weiter, wenn man die Seite wechselt.
import { useSyncExternalStore } from 'react'
import { aendere, einstellung } from '../speicher/einstellungen'
import { analyseEngine } from './engines'
import { ladeVoll, loescheVoll, vollGeladen, type Netz } from './netz'

export interface NetzStand {
  /** Liegt das große Netz auf dem Gerät? null, solange noch nicht nachgesehen wurde. */
  da: boolean | null
  /** Fortschritt von 0 bis 1, solange geladen wird. */
  anteil: number | null
  fehler: string | null
}

let stand: NetzStand = { da: null, anteil: null, fehler: null }
let halt: AbortController | null = null
const hoerer = new Set<() => void>()

function setze(teil: Partial<NetzStand>) {
  stand = { ...stand, ...teil }
  for (const f of hoerer) f()
}

/** Einmal beim Start aufrufen: stellt das gewählte Netz ein. */
export function netzStarten(): void {
  if (einstellung('engine').netz === 'voll') {
    void vollGeladen().then((da) => {
      setze({ da })
      if (da) return analyseEngine.setzeNetz('voll')
      // Bei knappem Speicher räumen Browser auch einmal auf.
      aendere('engine', { netz: 'lite' })
      setze({ fehler: 'Die große Fassung liegt nicht mehr auf deinem Gerät. Bis du sie neu lädst, rechnet der Coach mit der kleinen.' })
    })
  }
  analyseEngine.beobachte(() => {
    if (!analyseEngine.zuGross || einstellung('engine').netz !== 'voll') return
    // Dauerhaft zurück zum kleinen Netz, sonst wartet man bei jedem Start vergeblich auf das große.
    aendere('engine', { netz: 'lite' })
    setze({ fehler: 'Die große Fassung startet auf diesem Gerät nicht, wahrscheinlich fehlt Arbeitsspeicher. Der Coach rechnet wieder mit der kleinen.' })
  })
}

async function siehNach() {
  if (stand.da === null) setze({ da: await vollGeladen() })
}

export function waehleNetz(netz: Netz): void {
  aendere('engine', { netz })
  analyseEngine.setzeNetz(netz)
}

/** Lädt das große Netz und stellt den Coach danach darauf um. */
export async function ladeNetz(): Promise<void> {
  if (halt) return
  halt = new AbortController()
  const { signal } = halt
  setze({ anteil: 0, fehler: null })
  let gezeigt = 0 // in ganzen Prozent, wie in der Anzeige
  try {
    await ladeVoll((anteil) => {
      // Nur melden, wenn sich die angezeigte Zahl ändert. So bleibt der Balken ruhig und stimmt immer.
      const prozent = Math.round(anteil * 100)
      if (prozent === gezeigt) return
      gezeigt = prozent
      setze({ anteil })
    }, signal)
    setze({ da: true, anteil: null })
    waehleNetz('voll')
    // Bittet den Browser, die Daten auch bei knappem Speicher zu behalten.
    void navigator.storage?.persist?.().catch(() => undefined)
  } catch (e) {
    setze({ anteil: null, fehler: signal.aborted ? null : fehlerText(e) })
  } finally {
    halt = null
  }
}

function fehlerText(e: unknown): string {
  if (e instanceof DOMException && e.name === 'QuotaExceededError') return 'Auf deinem Gerät ist zu wenig Platz. Die große Fassung braucht rund 100 MB.'
  return 'Der Download ist abgebrochen. Prüf deine Internetverbindung und lade noch einmal.'
}

export function brichAb(): void {
  halt?.abort()
}

export async function entferneNetz(): Promise<void> {
  waehleNetz('lite')
  await loescheVoll()
  setze({ da: false, fehler: null })
}

export function useNetz(): NetzStand {
  return useSyncExternalStore(
    (f) => {
      hoerer.add(f)
      void siehNach()
      return () => hoerer.delete(f)
    },
    () => stand,
  )
}
