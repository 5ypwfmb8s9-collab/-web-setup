// Aufgaben und eigene Stellungen von „Matt aufbauen“ in der Oberfläche.
import type { Color, Move } from 'chess.js'
import type { PartieAnalyse } from '../analyse/partie'
import { nachgeladen } from '../bausteine/nachladen'
import { stammVon } from '../partie/steuerung'
import { einstellung, setzeEinstellung } from '../speicher/einstellungen'
import { ladeAufbauten } from './aufgabe'
import { nimmDazu, sucheAufbauten } from './eigene'

export const useAufbauten = nachgeladen(ladeAufbauten)

/** Sobald eine Partie ausgewertet ist, kommen ihre verpassten Angriffe ins Training. */
export function merkeAufbauten(a: PartieAnalyse, zuege: Move[], ich: Color, partie: string, vorgabe = 0): void {
  const alt = einstellung('eigeneAufbauten')
  const neu = nimmDazu(alt, sucheAufbauten(a, zuege, ich, stammVon(partie), vorgabe))
  if (neu !== alt) setzeEinstellung('eigeneAufbauten', neu)
}
