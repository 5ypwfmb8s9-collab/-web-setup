// Die Pläne des Strategie-Trainings mit deutschen Namen und Erklärungen.
import { Blocks, Castle, ChevronsUp, Compass, Crosshair, Crown, DoorOpen, Expand, Hand, Rocket, Shield, Target, TrendingUp, Trophy, type LucideIcon } from 'lucide-react'
import type { ZielArt } from '../coach/strategie'

export type PlanArt = Extract<ZielArt, 'entwicklung' | 'koenig' | 'zentrum' | 'angriff' | 'linie' | 'schwach' | 'aussenposten' | 'figur' | 'oeffnen' | 'raum' | 'freibauer' | 'stoppen' | 'koenigaktiv'>

export const PLAENE: Record<PlanArt, { name: string; text: string; icon: LucideIcon; lektion?: number }> = {
  entwicklung: { name: 'Figuren entwickeln', text: 'Erst alle Figuren ins Spiel bringen, dann angreifen.', icon: Rocket, lektion: 13 },
  koenig: { name: 'König sichern', text: 'Rechtzeitig rochieren und die Bauern vor dem König zusammenhalten.', icon: Shield, lektion: 9 },
  zentrum: { name: 'Um das Zentrum kämpfen', text: 'Wer die Mitte beherrscht, kommt überall schneller hin.', icon: Target, lektion: 12 },
  angriff: { name: 'König angreifen', text: 'Erst genug Figuren heranführen, dann zuschlagen.', icon: Crosshair, lektion: 20 },
  linie: { name: 'Linien besetzen', text: 'Türme brauchen Linien, auf denen kein eigener Bauer steht.', icon: Castle, lektion: 5 },
  schwach: { name: 'Schwache Bauern angreifen', text: 'Ein Bauer ohne Nachbarn bindet Figuren, die ihn decken müssen.', icon: TrendingUp },
  aussenposten: { name: 'Außenposten nutzen', text: 'Eine Figur auf ein Feld stellen, von dem sie kein Bauer vertreibt.', icon: Trophy, lektion: 19 },
  figur: { name: 'Schlechteste Figur verbessern', text: 'Die Figur suchen, die am wenigsten tut, und ihr ein besseres Feld geben.', icon: Compass },
  oeffnen: { name: 'Stellung öffnen', text: 'Mit einem Bauernzug Linien und Diagonalen für die Figuren öffnen.', icon: DoorOpen },
  raum: { name: 'Raum gewinnen', text: 'Bauern vorrücken und den Figuren des Gegners Felder nehmen.', icon: Expand },
  freibauer: { name: 'Freibauern vorbringen', text: 'Ein Bauer ohne Gegner vor sich will zur Umwandlung.', icon: ChevronsUp, lektion: 18 },
  stoppen: { name: 'Freibauern aufhalten', text: 'Den Bauern des Gegners blockieren, bevor er zur Gefahr wird.', icon: Hand, lektion: 18 },
  koenigaktiv: { name: 'König im Endspiel', text: 'Ohne Damen wird der König zu einer starken Figur.', icon: Crown },
}

export const PLAN_GRUPPEN: { titel: string; arten: PlanArt[] }[] = [
  { titel: 'Eröffnung', arten: ['entwicklung', 'koenig', 'zentrum'] },
  { titel: 'Mittelspiel', arten: ['angriff', 'linie', 'schwach', 'aussenposten', 'figur', 'oeffnen', 'raum'] },
  { titel: 'Endspiel', arten: ['freibauer', 'stoppen', 'koenigaktiv'] },
]

export const PLAN_ARTEN = PLAN_GRUPPEN.flatMap((g) => g.arten)
export const MIX = { name: 'Gemischte Pläne', text: 'Welcher Plan gefragt ist, musst du selbst erkennen, wie in einer Partie.', icon: Blocks }

export function istPlanArt(t: string | undefined): t is PlanArt {
  return t !== undefined && Object.hasOwn(PLAENE, t)
}
