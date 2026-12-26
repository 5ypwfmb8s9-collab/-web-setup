// Aufgabendaten in der Oberfläche.
import { nachgeladen, type Nachgeladen } from '../bausteine/nachladen'
import { ladeAufgaben, ladeMitMatts, type Raetsel } from './aufgaben'

const useGrundbestand = nachgeladen(ladeAufgaben)
const useMitMatts = nachgeladen(ladeMitMatts)

/** Die zusätzlichen Matts sind eine große Datei. Geladen werden sie erst, wenn eine Seite sie braucht. */
export function useAufgaben(mitMatts = false): Nachgeladen<Raetsel[]> {
  const grundbestand = useGrundbestand(!mitMatts)
  const alles = useMitMatts(mitMatts)
  return mitMatts ? alles : grundbestand
}
