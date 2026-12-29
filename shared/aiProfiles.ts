import type { RankId } from './ranks.js';

export interface AiProfile {
  id: string;
  username: string;
  title: string;
  rankId: RankId;
  rankName: string;
  ratingLabel: number;
  avatarId: string;
  style: string;
  description: string;
  skillLevel: number; // Stockfish UCI Skill Level 0..20
  depth: number;      // Stockfish search depth
  moveTimeMs: number; // Max think time ms
  randomness: number; // 0..1 chance to play slightly suboptimal candidate
  isAi: true;
}

export const AI_PROFILES: AiProfile[] = [
  {
    id: 'ai-bronze',
    username: 'Squire Bot',
    title: 'Beginner AI',
    rankId: 'bronze',
    rankName: 'Bronze',
    ratingLabel: 650,
    avatarId: 'shield',
    style: 'Cautious Learner',
    description: 'Makes natural developing moves while occasionally missing simple tactics. Great for learning the board.',
    skillLevel: 0,
    depth: 2,
    moveTimeMs: 180,
    randomness: 0.45,
    isAi: true,
  },
  {
    id: 'ai-silver',
    username: 'Frost Sentinel',
    title: 'Easy AI',
    rankId: 'silver',
    rankName: 'Silver',
    ratingLabel: 950,
    avatarId: 'snowflake',
    style: 'Steady Defender',
    description: 'Protects hanging pieces and develops harmoniously, ideal for practicing fundamentals.',
    skillLevel: 3,
    depth: 4,
    moveTimeMs: 250,
    randomness: 0.28,
    isAi: true,
  },
  {
    id: 'ai-gold',
    username: 'Gilded Knight',
    title: 'Intermediate AI',
    rankId: 'gold',
    rankName: 'Gold',
    ratingLabel: 1250,
    avatarId: 'crown',
    style: 'Active Attacker',
    description: 'Targets the center early and punishes undefended pieces with solid tactical vision.',
    skillLevel: 6,
    depth: 6,
    moveTimeMs: 320,
    randomness: 0.16,
    isAi: true,
  },
  {
    id: 'ai-diamond',
    username: 'Prism Tactician',
    title: 'Advanced AI',
    rankId: 'diamond',
    rankName: 'Diamond',
    ratingLabel: 1550,
    avatarId: 'diamond',
    style: 'Sharp Combinator',
    description: 'Spots forks, pins, and skewers rapidly while steering into dynamic middlegames.',
    skillLevel: 10,
    depth: 8,
    moveTimeMs: 420,
    randomness: 0.08,
    isAi: true,
  },
  {
    id: 'ai-heroic',
    username: 'Emerald Warden',
    title: 'Strong AI',
    rankId: 'heroic',
    rankName: 'Heroic',
    ratingLabel: 1850,
    avatarId: 'emerald',
    style: 'Positional Strategist',
    description: 'Builds relentless pressure through pawn structure mastery and precise endgame technique.',
    skillLevel: 13,
    depth: 10,
    moveTimeMs: 520,
    randomness: 0.04,
    isAi: true,
  },
  {
    id: 'ai-master',
    username: 'Obsidian Engine',
    title: 'Expert AI',
    rankId: 'master',
    rankName: 'Master',
    ratingLabel: 2150,
    avatarId: 'flame',
    style: 'Relentless Calculator',
    description: 'Deep tactical foresight with sharp counterattacks and unforgiving initiative.',
    skillLevel: 16,
    depth: 12,
    moveTimeMs: 650,
    randomness: 0.01,
    isAi: true,
  },
  {
    id: 'ai-elite',
    username: 'Astral Oracle',
    title: 'Very Strong AI',
    rankId: 'elite_master',
    rankName: 'Elite Master',
    ratingLabel: 2450,
    avatarId: 'star',
    style: 'Universal Grandmaster',
    description: 'Masterful prophylactic chess that converts the tiniest inaccuracy into a decisive edge.',
    skillLevel: 18,
    depth: 13,
    moveTimeMs: 750,
    randomness: 0,
    isAi: true,
  },
  {
    id: 'ai-grandmaster',
    username: 'Sovereign Apex',
    title: 'Grandmaster AI',
    rankId: 'grandmaster',
    rankName: 'Grandmaster',
    ratingLabel: 2850,
    avatarId: 'apex',
    style: 'Peak Stockfish 16',
    description: 'Uncompromised Stockfish 16 calculation. Built for serious preparation and elite challenges.',
    skillLevel: 20,
    depth: 15,
    moveTimeMs: 900,
    randomness: 0,
    isAi: true,
  },
];

export function getAiById(id: string): AiProfile {
  return AI_PROFILES.find((p) => p.id === id) ?? AI_PROFILES[0];
}

export function getAiForRank(rankId: RankId): AiProfile {
  return AI_PROFILES.find((p) => p.rankId === rankId) ?? AI_PROFILES[0];
}
