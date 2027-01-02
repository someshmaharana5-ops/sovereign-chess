export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'forced'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'missed_win'
  | 'blunder';

export type SacrificeType =
  | 'knight_sacrifice'
  | 'bishop_sacrifice'
  | 'rook_sacrifice'
  | 'queen_sacrifice'
  | null;

export interface ClassificationMeta {
  id: MoveClassification;
  label: string;
  symbol: string;
  color: string;
  badgeBg: string;
  bgColor: string;
  iconKind: 'brilliant' | 'blunder' | 'book' | 'forced' | 'miss' | 'missed_win' | 'inaccuracy' | 'mistake' | 'good' | 'excellent' | 'best' | 'great';
  description: string;
  soundEvent: 'brilliant' | 'great' | 'best' | 'blunder' | 'mistake' | null;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    id: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#21b8a6',
    badgeBg: '#1bada6',
    bgColor: 'rgba(27, 173, 166, 0.16)',
    iconKind: 'brilliant',
    description: 'An extraordinary, hard-to-find move or sound sacrifice that dominates the position.',
    soundEvent: 'brilliant',
  },
  great: {
    id: 'great',
    label: 'Great',
    symbol: '!',
    color: '#6c94b8',
    badgeBg: '#6c94b8',
    bgColor: 'rgba(108, 148, 184, 0.18)',
    iconKind: 'great',
    description: 'A decisive tactical or positional find that stood far above alternatives.',
    soundEvent: 'great',
  },
  best: {
    id: 'best',
    label: 'Best',
    symbol: '★',
    color: '#7db84f',
    badgeBg: '#7db84f',
    bgColor: 'rgba(125, 184, 79, 0.16)',
    iconKind: 'best',
    description: 'The engine’s top recommended move.',
    soundEvent: 'best',
  },
  excellent: {
    id: 'excellent',
    label: 'Excellent',
    symbol: '👍',
    color: '#84b855',
    badgeBg: '#84b855',
    bgColor: 'rgba(132, 184, 85, 0.14)',
    iconKind: 'excellent',
    description: 'Very strong play, virtually indistinguishable from the engine best.',
    soundEvent: null,
  },
  good: {
    id: 'good',
    label: 'Good',
    symbol: '✓',
    color: '#749263',
    badgeBg: '#749263',
    bgColor: 'rgba(116, 146, 99, 0.15)',
    iconKind: 'good',
    description: 'A solid move that maintains a reasonable position.',
    soundEvent: null,
  },
  book: {
    id: 'book',
    label: 'Book',
    symbol: '📖',
    color: '#c89f78',
    badgeBg: '#c89f78',
    bgColor: 'rgba(200, 159, 120, 0.16)',
    iconKind: 'book',
    description: 'An established opening theory move.',
    soundEvent: null,
  },
  forced: {
    id: 'forced',
    label: 'Forced',
    symbol: '→',
    color: '#8ea486',
    badgeBg: '#8ea486',
    bgColor: 'rgba(142, 164, 134, 0.16)',
    iconKind: 'forced',
    description: 'The only legal move in this position.',
    soundEvent: null,
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#f5c52b',
    badgeBg: '#f5c52b',
    bgColor: 'rgba(245, 197, 43, 0.16)',
    iconKind: 'inaccuracy',
    description: 'A slightly imprecise move that concedes some advantage.',
    soundEvent: null,
  },
  mistake: {
    id: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#f9a354',
    badgeBg: '#f9a354',
    bgColor: 'rgba(249, 163, 84, 0.16)',
    iconKind: 'mistake',
    description: 'A notable error that materially worsens the evaluation.',
    soundEvent: 'mistake',
  },
  miss: {
    id: 'miss',
    label: 'Miss',
    symbol: '✕',
    color: '#f4786b',
    badgeBg: '#f4786b',
    bgColor: 'rgba(244, 120, 107, 0.16)',
    iconKind: 'miss',
    description: 'Missed a strong tactical opportunity that was available.',
    soundEvent: 'mistake',
  },
  missed_win: {
    id: 'missed_win',
    label: 'Missed Win',
    symbol: '—',
    color: '#d4a017',
    badgeBg: '#d4a017',
    bgColor: 'rgba(212, 160, 23, 0.16)',
    iconKind: 'missed_win',
    description: 'A winning advantage or forced mate was available here.',
    soundEvent: 'mistake',
  },
  blunder: {
    id: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#ee3f2d',
    badgeBg: '#ee3f2d',
    bgColor: 'rgba(238, 63, 45, 0.18)',
    iconKind: 'blunder',
    description: 'A severe oversight that loses significant advantage or invites mate.',
    soundEvent: 'blunder',
  },
};

export const SACRIFICE_META: Record<Exclude<SacrificeType, null>, { label: string; piece: string; color: string }> = {
  knight_sacrifice: { label: 'Knight Sacrifice', piece: 'Knight', color: '#38bdf8' },
  bishop_sacrifice: { label: 'Bishop Sacrifice', piece: 'Bishop', color: '#60a5fa' },
  rook_sacrifice: { label: 'Rook Sacrifice', piece: 'Rook', color: '#f59e0b' },
  queen_sacrifice: { label: 'Queen Sacrifice', piece: 'Queen', color: '#f43f5e' },
};

export const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Convert centipawns from the side-to-move's perspective into an expected score (0..100).
 * Used for Chess.com-style accuracy statistics.
 */
export function cpToWinProb(cp: number): number {
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export function computeMoveAccuracy(winProbBefore: number, winProbAfter: number): number {
  const loss = Math.max(0, winProbBefore - winProbAfter);
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}
