import type { RankId } from './ranks.js';
import type { MoveClassification, SacrificeType } from './analysis.js';

export type PlayerColor = 'w' | 'b';
export type GameMode = 'ranked' | 'friend' | 'private' | 'ai' | 'local';
export type GameStatus = 'waiting' | 'active' | 'completed' | 'aborted';
export type GameResultReason =
  | 'checkmate'
  | 'timeout'
  | 'resignation'
  | 'stalemate'
  | 'insufficient_material'
  | 'threefold_repetition'
  | 'fifty_move_rule'
  | 'agreement'
  | 'abandonment';

export interface PlayerSummary {
  id: string;
  playerCode: string; // Unique player ID like SOV-4821
  username: string;
  avatarId: string;
  rankId: RankId;
  rankPoints: number;
  peakPoints: number;
  mmr: number;
  activeThemeId: RankId;
  isAi?: boolean;
  aiTitle?: string;
  online?: boolean;
  wins?: number;
  losses?: number;
  draws?: number;
}

export interface PlayerProfile extends PlayerSummary {
  email?: string;
  totalMatches: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  favouriteTimeControl: string;
  puzzleXp: number;
  puzzleStreak: number;
  bestPuzzleStreak: number;
  unlockedThemes: RankId[];
  achievements: AchievementDto[];
  rankHistory: RankHistoryPoint[];
  createdAt: string;
}

export interface AchievementDto {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt: string;
}

export interface RankHistoryPoint {
  points: number;
  mmr: number;
  rankId: RankId;
  delta: number;
  reason: string;
  createdAt: string;
}

export interface PrivateMoveEvaluation {
  ply: number;
  san: string;
  uci: string;
  color: PlayerColor;
  classification: MoveClassification;
  evalBeforeCp: number;
  evalAfterCp: number;
  cpLoss: number;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  explanation: string;
  sacrificeType: SacrificeType;
  accuracy: number;
  isPrivate: boolean;
}

export interface MoveRecord {
  ply: number;
  san: string;
  uci: string;
  from: string;
  to: string;
  color: PlayerColor;
  fenAfter: string;
  captured?: string;
  promotion?: string;
  flags?: string;
  clockMs: number;
  playedAt: string;
  /** ONLY present for the player who owns this move (live practice/AI) or post-game analysis */
  evaluation?: PrivateMoveEvaluation;
}

export interface ActiveGameState {
  id: string;
  roomCode: string | null;
  mode: GameMode;
  status: GameStatus;
  timeControlId: string;
  initialMs: number;
  incrementMs: number;
  isRated: boolean;
  liveFeedbackEnabled: boolean;
  fen: string;
  turn: PlayerColor;
  white: PlayerSummary;
  black: PlayerSummary;
  whiteClockMs: number;
  blackClockMs: number;
  clockUpdatedAt: number;
  moves: MoveRecord[];
  lastMove: { from: string; to: string } | null;
  inCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  winnerId: string | null;
  winnerColor: PlayerColor | 'draw' | null;
  resultReason: GameResultReason | null;
  whitePointsDelta?: number;
  blackPointsDelta?: number;
  whiteMmrDelta?: number;
  blackMmrDelta?: number;
  whiteAccuracy?: number | null;
  blackAccuracy?: number | null;
  drawOfferBy?: PlayerColor | null;
  rematchRequestedBy?: string | null;
  startedAt: string;
  endedAt: string | null;
}

export interface MatchHistoryItem {
  id: string;
  mode: GameMode;
  timeControlId: string;
  opponent: PlayerSummary;
  playerColor: PlayerColor;
  result: 'win' | 'loss' | 'draw';
  reason: GameResultReason | null;
  pointsDelta: number;
  mmrDelta: number;
  movesCount: number;
  accuracy: number | null;
  brilliantCount: number;
  blunderCount: number;
  sacrificeCount: number;
  durationSeconds: number;
  endedAt: string;
}

export interface GameAnalysisSummary {
  gameId: string;
  mode: GameMode;
  timeControlId: string;
  white: PlayerSummary;
  black: PlayerSummary;
  winnerColor: PlayerColor | 'draw' | null;
  resultReason: GameResultReason | null;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  moves: MoveRecord[];
  whiteStats: PlayerAnalysisStats;
  blackStats: PlayerAnalysisStats;
  viewerColor: PlayerColor | null;
}

export interface PlayerAnalysisStats {
  accuracy: number;
  brilliant: number;
  great: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  forced: number;
  inaccuracy: number;
  mistake: number;
  miss: number;
  missed_win: number;
  blunder: number;
  sacrifices: number;
}

export interface PlayerSettings {
  masterVolume: number;       // 0..1
  moveSoundsVolume: number;   // 0..1
  notifSoundsVolume: number;  // 0..1
  musicVolume: number;        // 0..1
  muted: boolean;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  animationSpeed: 'fast' | 'normal' | 'cinematic';
  graphicsQuality: 'low' | 'medium' | 'high';
  cameraPreset: 'classic' | 'dramatic' | 'top';
  sharePostGameAnalysis: boolean;
  autoQueen: boolean;
}

export const DEFAULT_SETTINGS: PlayerSettings = {
  masterVolume: 0.78,
  moveSoundsVolume: 0.85,
  notifSoundsVolume: 0.8,
  musicVolume: 0.25,
  muted: false,
  showCoordinates: true,
  showLegalMoves: true,
  animationSpeed: 'normal',
  graphicsQuality: 'high',
  cameraPreset: 'classic',
  sharePostGameAnalysis: true,
  autoQueen: false,
};

export interface FriendItem {
  id: string;
  playerCode: string;
  username: string;
  avatarId: string;
  rankId: RankId;
  rankPoints: number;
  online: boolean;
  inGame: boolean;
  since: string;
}

export interface FriendRequestItem {
  id: string;
  direction: 'incoming' | 'outgoing';
  user: PlayerSummary;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface GameInviteItem {
  id: string;
  from: PlayerSummary;
  roomCode: string;
  timeControlId: string;
  createdAt: string;
}

export interface RankPromotionEvent {
  oldRankId: RankId;
  newRankId: RankId;
  oldPoints: number;
  newPoints: number;
  newlyUnlockedThemeId: RankId | null;
}

export type AppScreen =
  | 'splash'
  | 'auth'
  | 'home'
  | 'matchmaking'
  | 'game'
  | 'result'
  | 'analysis'
  | 'ai_select'
  | 'puzzles'
  | 'friends'
  | 'profile'
  | 'leaderboard'
  | 'themes'
  | 'history'
  | 'settings';
