// Lädt den Fortschritt beim Start und hält ihn fest: Was bei einer Störung liegen geblieben ist, wird hier nachgeholt.
import { useSyncExternalStore } from 'react'
import { aktivitaetenGeladen, ladeAktivitaeten } from './aktivitaeten'
import { einstellungenGeladen, ladeEinstellungen } from './einstellungen'
import { beobachteSpeicher, holeNach, offene, speicherVerloren } from './kopie'

/** Antwortet die Datenbank nicht gleich, beginnt die App nach dieser Zeit mit dem Stand der Kopie. */
const GEDULD_MS = 1000
const WIEDERHOLEN_MS = 8000

const allesGeladen = () => einstellungenGeladen() && aktivitaetenGeladen()
const hoerer = new Set<() => void>()

let laufend: Promise<void> | null = null

/** Lädt, was noch fehlt, und schreibt, was noch offen ist. Läuft das schon, wird darauf gewartet. */
function erhole(): Promise<void> {
  laufend ??= (async () => {
    const vorher = allesGeladen()
    await Promise.all([einstellungenGeladen() || ladeEinstellungen(), aktivitaetenGeladen() || ladeAktivitaeten()])
    if (allesGeladen() && !vorher) for (const f of hoerer) f()
  })().finally(() => {
    laufend = null
    // Das Nachschreiben darf die Anzeige nicht aufhalten.
    if (allesGeladen()) void holeNach()
  })
  return laufend
}

/**
 * Einmal beim Start aufrufen. Ist fertig, sobald alles gelesen ist, spätestens nach einer Sekunde. Danach
 * wird weiter versucht: im Hintergrund, alle paar Sekunden und sobald die App wieder zu sehen ist.
 */
export function speicherStarten(): Promise<void> {
  const geladen = erhole()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void erhole()
  })
  setInterval(() => {
    if (!allesGeladen() || offene('aktivitaeten').length > 0 || offene('partien').length > 0) void erhole()
  }, WIEDERHOLEN_MS)
  return Promise.race([geladen, new Promise<void>((r) => setTimeout(r, GEDULD_MS))])
}

/** Wahr, wenn der gespeicherte Fortschritt vollständig gelesen ist. Fehlt noch etwas, wird es einmal versucht. */
export async function stelleSicher(): Promise<boolean> {
  if (!allesGeladen()) await erhole()
  return allesGeladen()
}

/** Ruft `f` auf, sobald alles geladen ist, auch wenn das schon so war. */
export function wennGeladen(f: () => void): void {
  if (allesGeladen()) return f()
  const einmal = () => {
    hoerer.delete(einmal)
    f()
  }
  hoerer.add(einmal)
}

function beobachte(f: () => void) {
  hoerer.add(f)
  return () => hoerer.delete(f)
}

/** Ist der gespeicherte Fortschritt schon da? */
export function useGeladen(): boolean {
  return useSyncExternalStore(beobachte, allesGeladen)
}

/** Stimmt nur, wenn weder die Datenbank noch die Kopie etwas annimmt, zum Beispiel im privaten Fenster. */
export function useSpeicherVerloren(): boolean {
  return useSyncExternalStore(beobachteSpeicher, speicherVerloren)
}
