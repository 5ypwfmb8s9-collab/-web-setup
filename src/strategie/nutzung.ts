// Stellungen des Strategie-Trainings in der Oberfläche.
import { nachgeladen } from '../bausteine/nachladen'
import { ladePlanaufgaben } from './training'

export const usePlanaufgaben = nachgeladen(ladePlanaufgaben)
