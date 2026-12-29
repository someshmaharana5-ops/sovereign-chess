export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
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
  bgColor: string;
  description: string;
  soundEvent: 'brilliant' | 'great' | 'best' | 'blunder' | 'mistake' | null;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    id: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#2dd4bf',
    bgColor: 'rgba(45, 212, 191, 0.16)',
    description: 'An extraordinary, hard-to-find move or sound sacrifice that dominates the position.',
    soundEvent: 'brilliant',
  },
  great: {
    id: 'great',
    label: 'Great',
    symbol: '!',
    color: '#60a5fa',
    bgColor: 'rgba(96, 165, 250, 0.16)',
    description: 'A decisive tactical or positional find that stood far above alternatives.',
    soundEvent: 'great',
  },
  best: {
    id: 'best',
    label: 'Best',
    symbol: '★',
    color: '#4ade80',
    bgColor: 'rgba(74, 222, 128, 0.15)',
    description: 'The engine’s top recommended move.',
    soundEvent: 'best',
  },
  excellent: {
    id: 'excellent',
    label: 'Excellent',
    symbol: '✓',
    color: '#86efac',
    bgColor: 'rgba(134, 239, 172, 0.12)',
    description: 'Very strong play, virtually indistinguishable from the engine best.',
    soundEvent: null,
  },
  good: {
    id: 'good',
    label: 'Good',
    symbol: '•',
    color: '#a3b1c6',
    bgColor: 'rgba(163, 177, 198, 0.12)',
    description: 'A solid move that maintains a reasonable position.',
    soundEvent: null,
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#facc15',
    bgColor: 'rgba(250, 204, 21, 0.14)',
    description: 'A slightly imprecise move that concedes some advantage.',
    soundEvent: null,
  },
  mistake: {
    id: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#fb923c',
    bgColor: 'rgba(251, 146, 60, 0.15)',
    description: 'A notable error that materially worsens the evaluation.',
    soundEvent: 'mistake',
  },
  blunder: {
    id: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#f87171',
    bgColor: 'rgba(248, 113, 113, 0.18)',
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
