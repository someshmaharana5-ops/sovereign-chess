import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import { Chess, type Square, type PieceSymbol } from 'chess.js';
import {
  PIECE_VALUES,
  cpToWinProb,
  computeMoveAccuracy,
  type MoveClassification,
  type SacrificeType,
} from '../../../shared/analysis.js';
import type { AiProfile } from '../../../shared/aiProfiles.js';
import type { PlayerColor, PrivateMoveEvaluation } from '../../../shared/types.js';

interface UciAnalysisResult {
  scoreCp: number; // Always from side-to-move's perspective
  isMate: boolean;
  mateIn: number | null;
  bestMoveUci: string | null;
  secondBestCp: number | null;
  pv: string[];
}

function resolveStockfishBinary(): string {
  const candidates = [
    process.env.STOCKFISH_PATH,
    '/usr/games/stockfish',
    '/usr/local/bin/stockfish',
    '/usr/bin/stockfish',
    'stockfish',
  ].filter(Boolean) as string[];

  for (const c of candidates) {
    if (c === 'stockfish' || fs.existsSync(c)) {
      return c;
    }
  }
  return 'stockfish';
}

export class EngineService {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private ready = false;
  private queue: Promise<void> = Promise.resolve();
  private lineListeners: Array<(line: string) => void> = [];
  private buffer = '';
  private unavailable = false;

  constructor() {
    this.boot();
  }

  private boot(): void {
    const bin = resolveStockfishBinary();
    try {
      const child = spawn(bin, [], { stdio: ['pipe', 'pipe', 'pipe'] });
      this.proc = child;
      child.stdout.on('data', (chunk: Buffer) => {
        this.buffer += chunk.toString('utf8');
        const lines = this.buffer.split(/\r?\n/);
        this.buffer = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          for (const listener of [...this.lineListeners]) {
            listener(trimmed);
          }
        }
      });
      child.on('error', (err) => {
        console.warn('[Stockfish] Binary unavailable, using fallback evaluator:', err.message);
        this.unavailable = true;
        this.ready = false;
      });
      child.on('exit', () => {
        this.ready = false;
        this.proc = null;
      });

      this.sendRaw('uci');
      this.sendRaw('setoption name Threads value 1');
      this.sendRaw('setoption name Hash value 32');
      this.sendRaw('isready');

      this.waitForLine((l) => l === 'readyok', 5000)
        .then(() => {
          this.ready = true;
          console.log(`[Stockfish] Ready using ${bin}`);
        })
        .catch(() => {
          this.unavailable = true;
        });
    } catch (err: any) {
      console.warn('[Stockfish] Failed to spawn:', err.message);
      this.unavailable = true;
    }
  }

  private sendRaw(cmd: string): void {
    if (this.proc && !this.proc.killed) {
      this.proc.stdin.write(`${cmd}\n`);
    }
  }

  private waitForLine(predicate: (line: string) => boolean, timeoutMs = 6000): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.lineListeners = this.lineListeners.filter((fn) => fn !== handler);
        reject(new Error('Stockfish response timeout'));
      }, timeoutMs);
      const handler = (line: string) => {
        if (predicate(line)) {
          clearTimeout(timer);
          this.lineListeners = this.lineListeners.filter((fn) => fn !== handler);
          resolve(line);
        }
      };
      this.lineListeners.push(handler);
    });
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  public isAvailable(): boolean {
    return this.ready && !this.unavailable && this.proc !== null;
  }

  public async analyzePosition(
    fen: string,
    opts: { depth?: number; moveTimeMs?: number; multiPv?: number } = {}
  ): Promise<UciAnalysisResult> {
    if (!this.isAvailable()) {
      return this.heuristicAnalyze(fen);
    }

    const depth = opts.depth ?? 10;
    const moveTimeMs = opts.moveTimeMs ?? 350;
    const multiPv = opts.multiPv ?? 2;

    return this.enqueue(async () => {
      if (!this.isAvailable()) return this.heuristicAnalyze(fen);

      const pvScores = new Map<number, { cp: number; isMate: boolean; mateIn: number | null; pv: string[] }>();
      let bestMoveUci: string | null = null;

      const handler = (line: string) => {
        if (line.startsWith('info ') && line.includes(' score ')) {
          const mpvMatch = line.match(/\bmultipv\s+(\d+)/);
          const idx = mpvMatch ? Number(mpvMatch[1]) : 1;
          const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
          const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
          const pvMatch = line.match(/\bpv\s+(.+)$/);
          const pv = pvMatch ? pvMatch[1].trim().split(/\s+/) : [];

          if (mateMatch) {
            const m = Number(mateMatch[1]);
            const cp = m > 0 ? 10000 - m * 10 : -10000 - m * 10;
            pvScores.set(idx, { cp, isMate: true, mateIn: m, pv });
          } else if (cpMatch) {
            pvScores.set(idx, { cp: Number(cpMatch[1]), isMate: false, mateIn: null, pv });
          }
        }
      };

      this.lineListeners.push(handler);
      try {
        this.sendRaw(`setoption name MultiPV value ${multiPv}`);
        this.sendRaw(`setoption name Skill Level value 20`);
        this.sendRaw(`position fen ${fen}`);
        this.sendRaw(`go depth ${depth} movetime ${moveTimeMs}`);
        const bmLine = await this.waitForLine((l) => l.startsWith('bestmove '), moveTimeMs + 4000);
        const bmMatch = bmLine.match(/^bestmove\s+(\S+)/);
        if (bmMatch && bmMatch[1] !== '(none)') {
          bestMoveUci = bmMatch[1];
        }
      } catch {
        this.sendRaw('stop');
      } finally {
        this.lineListeners = this.lineListeners.filter((fn) => fn !== handler);
      }

      const top = pvScores.get(1);
      const second = pvScores.get(2);
      if (!top) return this.heuristicAnalyze(fen);

      return {
        scoreCp: top.cp,
        isMate: top.isMate,
        mateIn: top.mateIn,
        bestMoveUci: bestMoveUci || top.pv[0] || null,
        secondBestCp: second ? second.cp : null,
        pv: top.pv,
      };
    });
  }

  public async pickAiMove(fen: string, ai: AiProfile): Promise<string | null> {
    const chess = new Chess(fen);
    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) return null;

    // Gentle intentional human-like variance for beginner/easy tiers
    if (ai.randomness > 0 && Math.random() < ai.randomness) {
      const scored = legalMoves.map((m) => {
        const clone = new Chess(fen);
        clone.move(m);
        let score = (Math.random() - 0.5) * 40;
        if (m.captured) score += (PIECE_VALUES[m.captured] ?? 1) * 15;
        if (clone.isCheckmate()) score += 5000;
        else if (clone.isCheck()) score += 20;
        return { uci: `${m.from}${m.to}${m.promotion || ''}`, score };
      });
      scored.sort((a, b) => b.score - a.score);
      const pool = scored.slice(0, Math.min(4, scored.length));
      return pool[Math.floor(Math.random() * pool.length)].uci;
    }

    if (!this.isAvailable()) {
      const fallback = this.heuristicAnalyze(fen);
      return fallback.bestMoveUci;
    }

    return this.enqueue(async () => {
      if (!this.isAvailable()) return this.heuristicAnalyze(fen).bestMoveUci;
      let bestMove: string | null = null;
      try {
        this.sendRaw('setoption name MultiPV value 1');
        this.sendRaw(`setoption name Skill Level value ${Math.max(0, Math.min(20, ai.skillLevel))}`);
        this.sendRaw(`position fen ${fen}`);
        this.sendRaw(`go depth ${ai.depth} movetime ${ai.moveTimeMs}`);
        const line = await this.waitForLine((l) => l.startsWith('bestmove '), ai.moveTimeMs + 4000);
        const match = line.match(/^bestmove\s+(\S+)/);
        if (match && match[1] !== '(none)') bestMove = match[1];
      } catch {
        this.sendRaw('stop');
      }
      return bestMove || `${legalMoves[0].from}${legalMoves[0].to}${legalMoves[0].promotion || ''}`;
    });
  }

  /**
   * Evaluates a single played move with Stockfish, determines one of the 8 classifications,
   * and performs intelligent non-pawn sacrifice detection (distinguishing intentional sacrifices
   * from ordinary material blunders!).
   */
  public async evaluateMove(params: {
    ply: number;
    fenBefore: string;
    fenAfter: string;
    uci: string;
    san: string;
    color: PlayerColor;
    pieceMoved: PieceSymbol;
    captured?: PieceSymbol;
    toSquare: string;
  }): Promise<PrivateMoveEvaluation> {
    const { ply, fenBefore, fenAfter, uci, san, color, pieceMoved, captured, toSquare } = params;

    const before = await this.analyzePosition(fenBefore, { depth: 9, moveTimeMs: 220, multiPv: 2 });
    const afterChess = new Chess(fenAfter);

    let afterScoreForMoverCp: number;
    if (afterChess.isCheckmate()) {
      afterScoreForMoverCp = 10000;
    } else if (afterChess.isDraw()) {
      afterScoreForMoverCp = 0;
    } else {
      const afterOpp = await this.analyzePosition(fenAfter, { depth: 8, moveTimeMs: 180, multiPv: 1 });
      // Negate opponent's side-to-move score to get mover's perspective
      afterScoreForMoverCp = -afterOpp.scoreCp;
    }

    const evalBeforeCp = before.scoreCp;
    const evalAfterCp = afterScoreForMoverCp;
    const cpLoss = Math.max(0, evalBeforeCp - evalAfterCp);
    const winBefore = cpToWinProb(evalBeforeCp);
    const winAfter = cpToWinProb(evalAfterCp);
    const accuracy = Math.round(computeMoveAccuracy(winBefore, winAfter) * 10) / 10;

    // Best move SAN for explanation
    let bestMoveSan: string | null = null;
    if (before.bestMoveUci) {
      try {
        const tmp = new Chess(fenBefore);
        const m = tmp.move({
          from: before.bestMoveUci.slice(0, 2) as Square,
          to: before.bestMoveUci.slice(2, 4) as Square,
          promotion: (before.bestMoveUci[4] as PieceSymbol) || undefined,
        });
        bestMoveSan = m?.san ?? null;
      } catch {
        bestMoveSan = null;
      }
    }

    const isEngineBest = before.bestMoveUci === uci || cpLoss <= 8;
    const gapOverSecond =
      before.secondBestCp !== null ? Math.max(0, evalBeforeCp - before.secondBestCp) : 0;

    // Intelligent sacrifice detection (ONLY Knight, Bishop, Rook, Queen — never pawn!)
    const sacrificeType = detectIntentionalSacrifice({
      fenAfter,
      pieceMoved,
      captured,
      toSquare,
      cpLoss,
      evalAfterCp,
    });

    // Count legal moves before move for Forced detection
    let legalCountBefore = 2;
    try {
      const beforeChess = new Chess(fenBefore);
      legalCountBefore = beforeChess.moves().length;
    } catch {
      legalCountBefore = 2;
    }

    // Light opening theory check for Book moves (first 6 plies, top 3 solid opening replies)
    const BOOK_MOVES = new Set([
      'e4', 'd4', 'c4', 'Nf3', 'g3', 'e5', 'c5', 'e6', 'c6', 'd5', 'Nf6', 'g6',
      'Nc3', 'Nc6', 'Bc4', 'Bb5', 'Bb4', 'Be7', 'Be2', 'Bg7', 'd6', 'a6', 'exd5', 'Nxd4', 'O-O',
    ]);
    const isBookMove = ply <= 6 && BOOK_MOVES.has(san) && cpLoss <= 35 && Math.abs(evalAfterCp) <= 130;

    // Classify into all 12 Chess.com-style tiers
    let classification: MoveClassification;
    let explanation: string;

    if (legalCountBefore === 1) {
      classification = 'forced';
      explanation = `${san} is the only legal move available.`;
    } else if (sacrificeType && cpLoss <= 60 && evalAfterCp >= -40) {
      classification = 'brilliant';
      const pieceName = sacrificeType.replace('_sacrifice', '');
      const capPiece = pieceName.charAt(0).toUpperCase() + pieceName.slice(1);
      explanation = `A stunning ${capPiece} sacrifice! Engine confirms you keep a strong initiative (${formatCp(evalAfterCp)}).`;
    } else if (isEngineBest && gapOverSecond >= 160 && evalAfterCp >= -30 && ply >= 4) {
      classification = 'brilliant';
      explanation = `Only winning find — ${san} stands far above every alternative.`;
    } else if (isEngineBest && gapOverSecond >= 90 && ply >= 4) {
      classification = 'great';
      explanation = `Strong decisive move! ${san} outperformed the second-best option by ${Math.round(gapOverSecond / 10) / 10} pawns.`;
    } else if (isBookMove) {
      classification = 'book';
      explanation = `${san} is a solid theoretical opening move.`;
    } else if (isEngineBest) {
      classification = 'best';
      explanation = `${san} matches Stockfish’s top choice for this position.`;
    } else if (cpLoss <= 25) {
      classification = 'excellent';
      explanation = `${san} is nearly as strong as ${bestMoveSan || 'the engine top line'}.`;
    } else if (cpLoss <= 60) {
      classification = 'good';
      explanation = `Solid play. ${bestMoveSan ? `${bestMoveSan} was slightly sharper.` : ''}`.trim();
    } else if ((evalBeforeCp >= 350 || before.isMate) && evalAfterCp <= 120 && !afterChess.isCheckmate()) {
      classification = 'missed_win';
      explanation = `You missed a winning chance! ${bestMoveSan ? `${bestMoveSan} kept a crushing advantage.` : ''}`.trim();
    } else if (gapOverSecond >= 150 && evalBeforeCp >= 80 && cpLoss >= 90 && cpLoss <= 260) {
      classification = 'miss';
      explanation = `Missed tactical opportunity. ${bestMoveSan ? `${bestMoveSan} was the stronger continuation.` : ''}`.trim();
    } else if (cpLoss <= 125) {
      classification = 'inaccuracy';
      explanation = `Slight slip (${(cpLoss / 100).toFixed(1)} pawn drop). ${bestMoveSan ? `Consider ${bestMoveSan}.` : ''}`.trim();
    } else if (cpLoss <= 250) {
      classification = 'mistake';
      explanation = `Notable mistake losing ${(cpLoss / 100).toFixed(1)} pawns of advantage. ${bestMoveSan ? `${bestMoveSan} was much better.` : ''}`.trim();
    } else {
      classification = 'blunder';
      explanation = afterChess.isCheckmate()
        ? 'Checkmate!'
        : `Critical oversight (${(cpLoss / 100).toFixed(1)} pawn swing). ${bestMoveSan ? `${bestMoveSan} preserved your position.` : ''}`.trim();
    }

    return {
      ply,
      san,
      uci,
      color,
      classification,
      evalBeforeCp,
      evalAfterCp,
      cpLoss,
      bestMoveUci: before.bestMoveUci,
      bestMoveSan,
      explanation,
      sacrificeType,
      accuracy,
      isPrivate: true,
    };
  }

  /** Lightweight material + center + mobility fallback if Stockfish binary were ever unavailable */
  private heuristicAnalyze(fen: string): UciAnalysisResult {
    const chess = new Chess(fen);
    const moves = chess.moves({ verbose: true });
    if (moves.length === 0) {
      return {
        scoreCp: chess.isCheckmate() ? -10000 : 0,
        isMate: chess.isCheckmate(),
        mateIn: chess.isCheckmate() ? 0 : null,
        bestMoveUci: null,
        secondBestCp: null,
        pv: [],
      };
    }

    const evalMaterial = (c: Chess) => {
      let score = 0;
      const board = c.board();
      for (const row of board) {
        for (const sq of row) {
          if (!sq) continue;
          const v = (PIECE_VALUES[sq.type] ?? 0) * 100;
          score += sq.color === c.turn() ? v : -v;
        }
      }
      return score;
    };

    const candidates = moves.map((m) => {
      const clone = new Chess(fen);
      clone.move(m);
      const s = clone.isCheckmate() ? 10000 : -evalMaterial(clone);
      return { uci: `${m.from}${m.to}${m.promotion || ''}`, score: s };
    });
    candidates.sort((a, b) => b.score - a.score);
    return {
      scoreCp: candidates[0].score,
      isMate: candidates[0].score > 9000,
      mateIn: candidates[0].score > 9000 ? 1 : null,
      bestMoveUci: candidates[0].uci,
      secondBestCp: candidates[1]?.score ?? null,
      pv: [candidates[0].uci],
    };
  }

  public shutdown(): void {
    if (this.proc && !this.proc.killed) {
      this.sendRaw('quit');
      this.proc.kill();
    }
  }
}

/**
 * Distinguishes deliberate non-pawn sacrifices (Knight, Bishop, Rook, Queen)
 * from ordinary material losses/blunders using both tactical capture analysis
 * and Stockfish centipawn evaluation.
 */
function detectIntentionalSacrifice(params: {
  fenAfter: string;
  pieceMoved: PieceSymbol;
  captured?: PieceSymbol;
  toSquare: string;
  cpLoss: number;
  evalAfterCp: number;
}): SacrificeType {
  const { fenAfter, pieceMoved, captured, toSquare, cpLoss, evalAfterCp } = params;

  // Never classify pawns or kings as sacrifices
  if (pieceMoved === 'p' || pieceMoved === 'k') return null;

  // Must NOT be a blunder — engine must confirm the sacrifice is sound/promising!
  if (cpLoss > 75 || evalAfterCp < -80) return null;

  const movedValue = PIECE_VALUES[pieceMoved] ?? 0;
  const capturedValue = captured ? (PIECE_VALUES[captured] ?? 0) : 0;

  // If the piece captured an equal or higher-value piece immediately, it's a trade/capture, not a sacrifice
  if (capturedValue >= movedValue) return null;

  // Check if opponent can legally capture our moved piece right now with a lesser piece or if it's hanging
  const chess = new Chess(fenAfter);
  const oppMoves = chess.moves({ verbose: true });
  const capturesOfMoved = oppMoves.filter((m) => m.to === toSquare && m.captured === pieceMoved);

  if (capturesOfMoved.length === 0) return null;

  // Verify at least one capture lets opponent win material immediately (e.g. pawn/minor captures rook/queen,
  // or mover's piece is undefended / exchanged down)
  const isMateriallyOffered = capturesOfMoved.some((m) => {
    const attackerValue = PIECE_VALUES[m.piece] ?? 0;
    // Lower-value attacker taking our piece (e.g., pawn taking knight, bishop taking rook, rook taking queen)
    if (attackerValue < movedValue - capturedValue) return true;
    // Or check if square is undefended by mover after opponent captures
    const afterCap = new Chess(fenAfter);
    afterCap.move(m);
    const recaptures = afterCap.moves({ verbose: true }).filter((rm) => rm.to === toSquare);
    if (recaptures.length === 0) return true; // Completely hanging offer!
    return false;
  });

  if (!isMateriallyOffered) return null;

  if (pieceMoved === 'n') return 'knight_sacrifice';
  if (pieceMoved === 'b') return 'bishop_sacrifice';
  if (pieceMoved === 'r') return 'rook_sacrifice';
  if (pieceMoved === 'q') return 'queen_sacrifice';
  return null;
}

function formatCp(cp: number): string {
  if (cp > 9000) return 'Forced Mate';
  if (cp < -9000) return 'Mated';
  const sign = cp >= 0 ? '+' : '';
  return `${sign}${(cp / 100).toFixed(1)}`;
}
