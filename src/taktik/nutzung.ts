// Aufgabendaten in der Oberfläche.
import { nachgeladen, type Nachgeladen } from '../bausteine/nachladen'
import { ladeAlles, ladeAngriffe, ladeAufgaben, type Raetsel } from './aufgaben'

const useGrund = nachgeladen(ladeAufgaben)
const useAlles = nachgeladen(ladeAlles)
const useAngriffe = nachgeladen(ladeAngriffe)

export type Vorrat = 'grund' | 'alles' | 'angriff'

/** Die zusätzlichen Matts sind eine große Datei. Geladen wird immer nur der Vorrat, den eine Seite braucht. */
export function useAufgaben(vorrat: Vorrat = 'grund'): Nachgeladen<Raetsel[]> {
  const je = { grund: useGrund(vorrat === 'grund'), alles: useAlles(vorrat === 'alles'), angriff: useAngriffe(vorrat === 'angriff') }
  return je[vorrat]
}
