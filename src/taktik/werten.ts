// Trägt das Ergebnis einer Aufgabe ein: als Übung und in die eigene Wertung.
import { merkeAktivitaet } from '../speicher/aktivitaeten'
import { einstellung, setzeEinstellung } from '../speicher/einstellungen'
import { neueWertung, type Raetsel } from './aufgaben'
import type { Ergebnis } from './loesen'
import { motive } from './themen'

/**
 * Ergibt, um wie viel sich die Wertung ändert, oder null, wenn die Aufgabe nicht zählt. Mit Tipp gelöst oder
 * schon einmal gesehen: Das ist Übung. Bei den eigenen Aufgaben ist die Schwierigkeit nur geschätzt.
 */
export function werteAufgabe(r: Raetsel, ergebnis: Ergebnis, wiederholt: boolean): number | null {
  const alt = einstellung('taktikWertung')
  const zaehlt = !wiederholt && ergebnis !== 'hilfe' && !r.eigen
  const neu = zaehlt ? neueWertung(alt, r.wertung, ergebnis === 'geloest') : alt
  if (zaehlt) setzeEinstellung('taktikWertung', neu)
  merkeAktivitaet({
    typ: 'taktik', thema: motive(r.themen)[0], themen: r.themen, richtig: ergebnis !== 'falsch', raetselId: r.id,
    aufgabenWertung: r.wertung, wertung: neu.wertung,
    ...(ergebnis === 'hilfe' ? { hilfe: true } : {}), ...(wiederholt ? { wiederholt: true } : {}),
  })
  return zaehlt ? neu.wertung - alt.wertung : null
}
