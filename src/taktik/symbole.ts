import {
  Anvil, ArrowUpFromLine, BellRing, BookOpen, CalendarDays, ChessBishop, ChessKnight, ChessPawn, ChessQueen, ChessRook, Columns2, Crosshair, Crown,
  DoorClosed, DoorOpen, Drama, Flag, Footprints, Ghost, Grab, HandCoins, Hourglass, Landmark, Layers2, Locate, Lock, Magnet, Medal, Milestone, MoonStar,
  Move3d, Pin, ScanEye, Scissors, Shield, ShieldAlert, ShieldOff, Shuffle, Sparkles, Split, Sword, Swords, Target, TimerOff, Trophy, Utensils,
  WandSparkles, Zap, type LucideIcon,
} from 'lucide-react'
import type { Thema } from './themen'

export const TAGES_ICON: LucideIcon = CalendarDays

export const THEMA_ICON: Record<Thema, LucideIcon> = {
  mix: Target, eigen: Sparkles, opening: BookOpen, middlegame: Swords, endgame: Hourglass,
  fork: Utensils, pin: Pin, skewer: Crosshair, discoveredAttack: Move3d, doubleCheck: Layers2, hangingPiece: Grab,
  trappedPiece: Lock, deflection: Shuffle, attraction: Magnet, capturingDefender: ShieldOff, sacrifice: HandCoins,
  quietMove: Footprints, intermezzo: Zap, defensiveMove: Shield, discoveredCheck: BellRing, xRayAttack: ScanEye, interference: Split,
  clearance: DoorOpen, zugzwang: TimerOff, attackingF2F7: Locate, exposedKing: ShieldAlert, kingsideAttack: Sword,
  mateIn1: Crown, mateIn2: Trophy, mateIn3: Flag, mateIn4: Milestone, backRankMate: DoorClosed, smotheredMate: Anvil,
  operaMate: Drama, pillsburysMate: Landmark, epauletteMate: Medal, arabianMate: MoonStar, anastasiaMate: Columns2, bodenMate: Scissors,
  pawnEndgame: ChessPawn, rookEndgame: ChessRook, queenEndgame: ChessQueen, bishopEndgame: ChessBishop, knightEndgame: ChessKnight,
  promotion: WandSparkles, advancedPawn: ArrowUpFromLine, enPassant: Ghost,
}
