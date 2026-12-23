import type { Niveau } from '../coach/niveau'
import { useEinstellung } from './einstellungen'

/** Die Sprache des Coachs: aus den Einstellungen oder, wenn dort nichts festgelegt ist, der Vorschlag. */
export function useNiveau(vorschlag: Niveau): Niveau {
  const { sprache } = useEinstellung('coach')
  return sprache === 'auto' ? vorschlag : sprache
}
