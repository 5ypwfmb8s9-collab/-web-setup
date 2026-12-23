// Aufgabendaten in der Oberfläche.
import { nachgeladen } from '../bausteine/nachladen'
import { ladeAufgaben } from './aufgaben'

export const useAufgaben = nachgeladen(ladeAufgaben)
