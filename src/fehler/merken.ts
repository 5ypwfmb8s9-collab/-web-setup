// Verbindet das Fehlergedächtnis mit dem Speicher der App.
import type { Move } from 'chess.js'
import type { Zugurteil } from '../coach/einstufung'
import type { PartieAnalyse } from '../analyse/partie'
import { stammVon } from '../partie/steuerung'
import { einstellung, setzeEinstellung } from '../speicher/einstellungen'
import { merke, nachUebung } from './gedaechtnis'

export function merkeFehler(zug: Move, davor: Move | null, urteil: Zugurteil, partie: string): void {
  const alt = einstellung('eigeneFehler')
  // Gemeinsame Züge einer weitergespielten Partie zählen nur einmal.
  const neu = merke(alt, { zug, davor, urteil, partie: stammVon(partie), jetzt: new Date() })
  if (neu !== alt) setzeEinstellung('eigeneFehler', neu)
}

/** Auch ältere Partien füllen das Gedächtnis, sobald sie ausgewertet sind. Die Züge der gewählten Eröffnung zählen nicht als eigene. */
export function merkeAusAnalyse(a: PartieAnalyse, zuege: Move[], farbe: 'w' | 'b', partie: string, vorgabe = 0): void {
  a.zuege.forEach((z, i) => {
    if (i >= vorgabe && z.farbe === farbe) merkeFehler(zuege[i], zuege[i - 1] ?? null, z, partie)
  })
}

export function merkeUebung(id: string, sauber: boolean): void {
  setzeEinstellung('eigeneFehler', nachUebung(einstellung('eigeneFehler'), id, sauber, new Date()))
}
