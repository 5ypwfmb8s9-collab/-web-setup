import {
  Anvil, ArrowUpFromLine, BookOpen, CalendarDays, Crosshair, Crown, DoorClosed, Flag, Footprints, Ghost, Grab, HandCoins,
  Hourglass, Layers2, Lock, Magnet, Move3d, Pin, Shield, ShieldOff, Shuffle, Swords, Target, Trophy, Utensils,
  WandSparkles, Zap, type LucideIcon,
} from 'lucide-react'
import type { Thema } from './themen'

export const TAGES_ICON: LucideIcon = CalendarDays

export const THEMA_ICON: Record<Thema, LucideIcon> = {
  mix: Target, opening: BookOpen, middlegame: Swords, endgame: Hourglass,
  fork: Utensils, pin: Pin, skewer: Crosshair, discoveredAttack: Move3d, doubleCheck: Layers2, hangingPiece: Grab,
  trappedPiece: Lock, deflection: Shuffle, attraction: Magnet, capturingDefender: ShieldOff, sacrifice: HandCoins,
  quietMove: Footprints, intermezzo: Zap, defensiveMove: Shield,
  mateIn1: Crown, mateIn2: Trophy, mateIn3: Flag, backRankMate: DoorClosed, smotheredMate: Anvil,
  promotion: WandSparkles, advancedPawn: ArrowUpFromLine, enPassant: Ghost,
}
