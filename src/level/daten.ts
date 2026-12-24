// Die Aufgaben der Level, von scripts/level.mjs aus der Lichess-Datenbank (CC0) ausgesucht.
import { nachgeladen } from '../bausteine/nachladen'
import { ausDaten, type Raetsel } from '../taktik/aufgaben'

export const ladeLevel = (): Promise<Raetsel[][]> =>
  import('./level.json').then((m) => (m.default as (string | number)[][][]).map((aufgaben) => ausDaten({ eroeffnungen: [], aufgaben })))

export const useLevel = nachgeladen(ladeLevel)
