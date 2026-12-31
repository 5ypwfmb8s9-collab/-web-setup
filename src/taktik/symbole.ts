import {
  Anvil, ArrowUpFromLine, BellRing, Bird, BookOpen, BowArrow, Box, CalendarDays, ChessBishop, ChessKing, ChessKnight, ChessPawn, ChessQueen, ChessRook, Columns2, CornerRightUp, Crosshair, Crown,
  DoorClosed, DoorOpen, Drama, Feather, FishingHook, Flag, Footprints, Ghost, Grab, HandCoins, Hourglass, Landmark, Layers2, Locate, Lock, Magnet, Medal, Milestone, MoonStar,
  Mountain, Move3d, PiggyBank, Pin, Puzzle, Radar, ScanEye, Scissors, Shield, ShieldAlert, ShieldOff, Shuffle, Sparkles, Split, Sword, Swords, Target, TimerOff, Tornado, Triangle, Trophy, Utensils,
  WandSparkles, X, Zap, type LucideIcon,
} from 'lucide-react'
import type { Thema } from './themen'

export const TAGES_ICON: LucideIcon = CalendarDays

export const THEMA_ICON: Record<Thema, LucideIcon> = {
  mix: Target, matt: ChessKing, angriff: Radar, eigen: Sparkles, opening: BookOpen, middlegame: Swords, endgame: Hourglass,
  fork: Utensils, pin: Pin, skewer: Crosshair, discoveredAttack: Move3d, doubleCheck: Layers2, hangingPiece: Grab,
  trappedPiece: Lock, deflection: Shuffle, attraction: Magnet, capturingDefender: ShieldOff, sacrifice: HandCoins,
  quietMove: Footprints, intermezzo: Zap, defensiveMove: Shield, discoveredCheck: BellRing, xRayAttack: ScanEye, interference: Split,
  clearance: DoorOpen, zugzwang: TimerOff, attackingF2F7: Locate, exposedKing: ShieldAlert, kingsideAttack: Sword,
  mateIn1: Crown, mateIn2: Trophy, mateIn3: Flag, mateIn4: Milestone, mateIn5: Mountain, backRankMate: DoorClosed, smotheredMate: Anvil,
  operaMate: Drama, pillsburysMate: Landmark, epauletteMate: Medal, arabianMate: MoonStar, anastasiaMate: Columns2, bodenMate: Scissors,
  hookMate: FishingHook, cornerMate: CornerRightUp, triangleMate: Triangle, swallowstailMate: Bird, dovetailMate: Puzzle, morphysMate: Feather,
  blindSwineMate: PiggyBank, killBoxMate: Box, doubleBishopMate: X, vukovicMate: Tornado, balestraMate: BowArrow,
  pawnEndgame: ChessPawn, rookEndgame: ChessRook, queenEndgame: ChessQueen, bishopEndgame: ChessBishop, knightEndgame: ChessKnight,
  promotion: WandSparkles, advancedPawn: ArrowUpFromLine, enPassant: Ghost,
}
