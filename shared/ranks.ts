export type RankId =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'diamond'
  | 'heroic'
  | 'master'
  | 'elite_master'
  | 'grandmaster';

export interface RankTier {
  id: RankId;
  order: number;
  name: string;
  minPoints: number;
  maxPoints: number | null;
  themeId: RankId;
  themeName: string;
  color: string;
  accent: string;
  badgeGlow: string;
  gradient: [string, string];
  iconSymbol: string;
  description: string;
}

export const RANK_TIERS: RankTier[] = [
  {
    id: 'bronze',
    order: 0,
    name: 'Bronze',
    minPoints: 0,
    maxPoints: 99,
    themeId: 'bronze',
    themeName: 'Ancient Kingdom',
    color: '#c88a55',
    accent: '#e0a96d',
    badgeGlow: 'rgba(200, 138, 85, 0.35)',
    gradient: ['#7f4f24', '#c88a55'],
    iconSymbol: 'I',
    description: 'Forged in the sandstone citadels of the Ancient Kingdom.',
  },
  {
    id: 'silver',
    order: 1,
    name: 'Silver',
    minPoints: 100,
    maxPoints: 249,
    themeId: 'silver',
    themeName: 'Frozen Empire',
    color: '#b8c9d9',
    accent: '#dce8f5',
    badgeGlow: 'rgba(184, 201, 217, 0.38)',
    gradient: ['#5f7489', '#c8d8e8'],
    iconSymbol: 'II',
    description: 'Tempered in the glacial winds of the Frozen Empire.',
  },
  {
    id: 'gold',
    order: 2,
    name: 'Gold',
    minPoints: 250,
    maxPoints: 449,
    themeId: 'gold',
    themeName: 'Royal Palace',
    color: '#e5b84b',
    accent: '#ffd875',
    badgeGlow: 'rgba(229, 184, 75, 0.4)',
    gradient: ['#9b6d16', '#f2ca5b'],
    iconSymbol: 'III',
    description: 'Crowned beneath the gilded arches of the Royal Palace.',
  },
  {
    id: 'diamond',
    order: 3,
    name: 'Diamond',
    minPoints: 450,
    maxPoints: 699,
    themeId: 'diamond',
    themeName: 'Crystal World',
    color: '#67d4ef',
    accent: '#b4f0ff',
    badgeGlow: 'rgba(103, 212, 239, 0.42)',
    gradient: ['#1f7a99', '#7be3ff'],
    iconSymbol: 'IV',
    description: 'Refracted through the prismatic spires of the Crystal World.',
  },
  {
    id: 'heroic',
    order: 4,
    name: 'Heroic',
    minPoints: 700,
    maxPoints: 999,
    themeId: 'heroic',
    themeName: 'Mystic Arena',
    color: '#3ec496',
    accent: '#82f0c6',
    badgeGlow: 'rgba(62, 196, 150, 0.42)',
    gradient: ['#1a6b52', '#4fd9a7'],
    iconSymbol: 'V',
    description: 'Proven in the lantern-lit trials of the Mystic Arena.',
  },
  {
    id: 'master',
    order: 5,
    name: 'Master',
    minPoints: 1000,
    maxPoints: 1399,
    themeId: 'master',
    themeName: 'Dark Obsidian',
    color: '#e05a47',
    accent: '#ff8a75',
    badgeGlow: 'rgba(224, 90, 71, 0.42)',
    gradient: ['#4a1f1c', '#e05a47'],
    iconSymbol: 'VI',
    description: 'Carved from volcanic glass inside Dark Obsidian.',
  },
  {
    id: 'elite_master',
    order: 6,
    name: 'Elite Master',
    minPoints: 1400,
    maxPoints: 1799,
    themeId: 'elite_master',
    themeName: 'Cosmic Dimension',
    color: '#7da2f7',
    accent: '#bfd4ff',
    badgeGlow: 'rgba(125, 162, 247, 0.45)',
    gradient: ['#263d7a', '#8ab4ff'],
    iconSymbol: 'VII',
    description: 'Ascended among drifting stars in the Cosmic Dimension.',
  },
  {
    id: 'grandmaster',
    order: 7,
    name: 'Grandmaster',
    minPoints: 1800,
    maxPoints: null,
    themeId: 'grandmaster',
    themeName: 'Celestial Kingdom',
    color: '#f5d78e',
    accent: '#fff2c2',
    badgeGlow: 'rgba(245, 215, 142, 0.52)',
    gradient: ['#9f7b2f', '#fff0bc'],
    iconSymbol: '♛',
    description: 'Immortalized upon the radiant heights of the Celestial Kingdom.',
  },
];

export const POINTS_WIN = 8;
export const POINTS_LOSS = -7;
export const POINTS_DRAW = 0;

export function getRankByPoints(points: number): RankTier {
  const safePoints = Math.max(0, Math.floor(points));
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (safePoints >= RANK_TIERS[i].minPoints) {
      return RANK_TIERS[i];
    }
  }
  return RANK_TIERS[0];
}

export function getRankById(id: RankId): RankTier {
  return RANK_TIERS.find((r) => r.id === id) ?? RANK_TIERS[0];
}

export function getNextRank(points: number): RankTier | null {
  const current = getRankByPoints(points);
  if (current.order >= RANK_TIERS.length - 1) return null;
  return RANK_TIERS[current.order + 1];
}

export function getRankProgress(points: number): {
  current: RankTier;
  next: RankTier | null;
  percent: number;
  pointsIntoTier: number;
  pointsToNext: number;
} {
  const current = getRankByPoints(points);
  const next = getNextRank(points);
  if (!next) {
    return {
      current,
      next: null,
      percent: 100,
      pointsIntoTier: points - current.minPoints,
      pointsToNext: 0,
    };
  }
  const span = next.minPoints - current.minPoints;
  const into = Math.max(0, points - current.minPoints);
  return {
    current,
    next,
    percent: Math.min(100, Math.max(0, Math.round((into / span) * 100))),
    pointsIntoTier: into,
    pointsToNext: Math.max(0, next.minPoints - points),
  };
}

export function computePointDelta(result: 'win' | 'loss' | 'draw'): number {
  if (result === 'win') return POINTS_WIN;
  if (result === 'loss') return POINTS_LOSS;
  return POINTS_DRAW;
}

export function getUnlockedRankIdsForPeak(peakPoints: number): RankId[] {
  const peak = Math.max(0, peakPoints);
  return RANK_TIERS.filter((r) => peak >= r.minPoints).map((r) => r.id);
}

/**
 * Standard Elo formula for the hidden matchmaking rating (MMR).
 * Kept strictly separate from visible competitive rank points.
 */
export function computeNewMmr(
  playerMmr: number,
  opponentMmr: number,
  score: 1 | 0.5 | 0,
  gamesPlayed: number
): number {
  const kFactor = gamesPlayed < 20 ? 36 : gamesPlayed < 60 ? 24 : 18;
  const expected = 1 / (1 + Math.pow(10, (opponentMmr - playerMmr) / 400));
  return Math.max(400, Math.round(playerMmr + kFactor * (score - expected)));
}
