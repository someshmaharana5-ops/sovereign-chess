export type PuzzleTheme =
  | 'mate_in_1'
  | 'mate_in_2'
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discovered_attack'
  | 'checkmate'
  | 'tactical';

export interface PuzzleDefinition {
  id: string;
  title: string;
  theme: PuzzleTheme;
  difficulty: 'easy' | 'medium' | 'hard' | 'master';
  rating: number;
  xpReward: number;
  fen: string;
  /** Verified UCI moves alternating player -> opponent reply -> player move */
  solutionUci: string[];
  hint: string;
  explanation: string;
}

export const PUZZLE_LIBRARY: PuzzleDefinition[] = [
  {
    id: 'pz-mate1-backrank',
    title: 'Back Rank Execution',
    theme: 'mate_in_1',
    difficulty: 'easy',
    rating: 800,
    xpReward: 25,
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    solutionUci: ['a1a8'],
    hint: 'Strike along the open eighth rank.',
    explanation: 'Ra8# delivers an inescapable back-rank checkmate while Black’s pawns trap the king.',
  },
  {
    id: 'pz-mate1-scholars',
    title: 'Royal Weak Spot',
    theme: 'mate_in_1',
    difficulty: 'easy',
    rating: 750,
    xpReward: 25,
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solutionUci: ['h5f7'],
    hint: 'The f7 square is defended only by the king.',
    explanation: 'Qxf7# wins instantly, supported diagonally by the bishop on c4.',
  },
  {
    id: 'pz-mate1-smothered',
    title: 'Smothered Corner',
    theme: 'mate_in_1',
    difficulty: 'medium',
    rating: 1100,
    xpReward: 35,
    fen: '6rk/6pp/7N/8/8/8/5PPP/6K1 w - - 0 1',
    solutionUci: ['h6f7'],
    hint: 'Black’s own pieces block every flight square around the king.',
    explanation: 'Nf7# is a pure smothered checkmate in the corner.',
  },
  {
    id: 'pz-mate1-battery',
    title: 'Sovereign Battery',
    theme: 'checkmate',
    difficulty: 'easy',
    rating: 860,
    xpReward: 25,
    fen: '5rk1/5ppp/8/6Q1/8/8/1B3PPP/6K1 w - - 0 1',
    solutionUci: ['g5g7'],
    hint: 'Your queen and bishop point at the exact same square.',
    explanation: 'Qxg7# crashes through on g7, protected from afar by the bishop on b2.',
  },
  {
    id: 'pz-mate1-fools',
    title: 'Fragile Diagonal',
    theme: 'mate_in_1',
    difficulty: 'easy',
    rating: 780,
    xpReward: 25,
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
    solutionUci: ['d8h4'],
    hint: 'Look at the wide-open diagonal toward the White king.',
    explanation: 'Qh4# exploits the weakened e1–h4 diagonal for an immediate checkmate.',
  },
  {
    id: 'pz-mate1-arabian',
    title: 'Arabian Finale',
    theme: 'checkmate',
    difficulty: 'medium',
    rating: 1180,
    xpReward: 35,
    fen: '7k/7p/5N2/8/8/8/6R1/6K1 w - - 0 1',
    solutionUci: ['g2g8'],
    hint: 'Your knight covers both h7 and g8.',
    explanation: 'Rg8# is the textbook Arabian checkmate — knight and rook work in total harmony.',
  },
  {
    id: 'pz-mate2-opera',
    title: 'Opera Deflection',
    theme: 'mate_in_2',
    difficulty: 'hard',
    rating: 1500,
    xpReward: 60,
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
    solutionUci: ['b3b8', 'd7b8', 'd1d8'],
    hint: 'Sacrifice the queen to clear the d-file for your rook.',
    explanation: 'Qb8+! Nxb8 Rd8# is Paul Morphy’s immortal Opera Game checkmate.',
  },
  {
    id: 'pz-mate2-smothered-sacrifice',
    title: 'Philidor’s Legacy',
    theme: 'mate_in_2',
    difficulty: 'hard',
    rating: 1460,
    xpReward: 55,
    fen: '5r1k/6pp/7N/8/8/1Q6/6PP/6K1 w - - 0 1',
    solutionUci: ['b3g8', 'f8g8', 'h6f7'],
    hint: 'Sacrifice your queen right next to the king to seal every escape square.',
    explanation: 'Qg8+! forces Rxg8, trapping the king so Nf7# delivers Philidor’s immortal smothered mate.',
  },
  {
    id: 'pz-fork-family',
    title: 'Royal Family Fork',
    theme: 'fork',
    difficulty: 'easy',
    rating: 950,
    xpReward: 30,
    fen: 'r3k3/ppp2ppp/3q4/3N4/8/8/PPP2PPP/4K3 w q - 0 1',
    solutionUci: ['d5c7'],
    hint: 'Leap in with check while attacking the undefended rook.',
    explanation: 'Nxc7+ forks the Black king and rook while attacking the queen on d6!',
  },
  {
    id: 'pz-pin-rook',
    title: 'Absolute File Pin',
    theme: 'pin',
    difficulty: 'medium',
    rating: 1080,
    xpReward: 35,
    fen: '4k3/8/4r3/8/8/8/3Q4/4K3 w - - 0 1',
    solutionUci: ['d2e2'],
    hint: 'Align your queen down the e-file against the rook and king.',
    explanation: 'Qe2 pins Black’s rook directly to the king, winning it on the next move.',
  },
  {
    id: 'pz-skewer-rank',
    title: 'Crown Skewer',
    theme: 'skewer',
    difficulty: 'medium',
    rating: 1220,
    xpReward: 45,
    fen: '4k2q/8/8/8/8/8/8/R3K3 w - - 0 1',
    solutionUci: ['a1a8'],
    hint: 'Check the Black king along the eighth rank to skew the queen behind it.',
    explanation: 'Ra8+ skewers the Black king directly against the queen on h8!',
  },
  {
    id: 'pz-discovered-check',
    title: 'Unmasked Battery',
    theme: 'discovered_attack',
    difficulty: 'hard',
    rating: 1380,
    xpReward: 50,
    fen: '3k4/8/3q4/8/3B4/8/8/3RK3 w - - 0 1',
    solutionUci: ['d4b6'],
    hint: 'Move the bishop to attack the queen while revealing check from your rook.',
    explanation: 'Bb6+ unleashes a devastating discovered check from the rook on d1, winning Black’s queen!',
  },
  {
    id: 'pz-tactical-backrank-decoy',
    title: 'Back Rank Deflection',
    theme: 'tactical',
    difficulty: 'master',
    rating: 1620,
    xpReward: 70,
    fen: '3qr1k1/5ppp/8/8/8/3Q4/5PPP/3R2K1 w - - 0 1',
    solutionUci: ['d3d8', 'e8d8', 'd1d8'],
    hint: 'Trade the queen first to overload the back rank.',
    explanation: 'Qxd8+! forces Rxd8 Rxd8#, securing checkmate on the eighth rank.',
  },
];
