import crypto from 'node:crypto';
import { Chess, type Square, type PieceSymbol } from 'chess.js';
import type { Server, Socket } from 'socket.io';
import { getTimeControl } from '../../../shared/timeControls.js';
import { getAiById, getAiForRank, type AiProfile } from '../../../shared/aiProfiles.js';
import type {
  ActiveGameState,
  GameMode,
  GameResultReason,
  MoveRecord,
  PlayerColor,
  PlayerSummary,
  PrivateMoveEvaluation,
} from '../../../shared/types.js';
import {
  createMatchRecord,
  finalizeMatch,
  getPlayerSummary,
  recordMove,
  recordMoveEvaluation,
  touchLastSeen,
} from '../db/database.js';
import { generateRoomCode } from '../auth/auth.js';
import type { EngineService } from '../engine/EngineService.js';

interface QueueEntry {
  userId: string;
  mmr: number;
  timeControlId: string;
  joinedAt: number;
  suggestedAi: boolean;
}

interface ActiveGameRuntime {
  state: ActiveGameState;
  chess: Chess;
  aiProfile: AiProfile | null;
  aiColor: PlayerColor | null;
  rematchAccepted: Set<string>;
  evalPromises: Promise<void>[];
  disconnectTimers: Map<string, NodeJS.Timeout>;
  aiMoveTimer: NodeJS.Timeout | null;
}

interface PrivateRoomWaiting {
  roomCode: string;
  hostUserId: string;
  timeControlId: string;
  liveFeedbackEnabled: boolean;
  hostPreferredColor: PlayerColor | 'random';
  createdAt: number;
}

export class GameManager {
  private io: Server;
  private engine: EngineService;
  private games = new Map<string, ActiveGameRuntime>();
  private userToGame = new Map<string, string>();
  private roomToGame = new Map<string, string>();
  private waitingRooms = new Map<string, PrivateRoomWaiting>();
  private userSockets = new Map<string, Set<string>>();
  private queue: QueueEntry[] = [];
  private clockInterval: NodeJS.Timeout;
  private matchInterval: NodeJS.Timeout;

  constructor(io: Server, engine: EngineService) {
    this.io = io;
    this.engine = engine;

    // Server-authoritative clock checker (every 250ms)
    this.clockInterval = setInterval(() => this.tickClocks(), 250);
    // Matchmaking loop (every 1000ms)
    this.matchInterval = setInterval(() => this.processMatchmaking(), 1000);
  }

  public getOnlineUserIds(): Set<string> {
    return new Set(this.userSockets.keys());
  }

  public getInGameUserIds(): Set<string> {
    const inGame = new Set<string>();
    for (const [uid, gid] of this.userToGame.entries()) {
      const rt = this.games.get(gid);
      if (rt && rt.state.status === 'active') inGame.add(uid);
    }
    return inGame;
  }

  public registerSocket(userId: string, socket: Socket): void {
    if (!this.userSockets.has(userId)) this.userSockets.set(userId, new Set());
    this.userSockets.get(userId)!.add(socket.id);
    socket.join(`user:${userId}`);
    touchLastSeen(userId);
    this.io.emit('presence:update', { userId, online: true });

    // Cancel pending disconnect forfeit timer if reconnecting
    const activeGameId = this.userToGame.get(userId);
    if (activeGameId) {
      const rt = this.games.get(activeGameId);
      if (rt) {
        const timer = rt.disconnectTimers.get(userId);
        if (timer) {
          clearTimeout(timer);
          rt.disconnectTimers.delete(userId);
        }
        socket.join(`game:${activeGameId}`);
        // Re-sync authoritative game state upon reconnect
        socket.emit('game:state', this.sanitizeGameStateForUser(rt, userId));
      }
    }
  }

  public unregisterSocket(userId: string, socketId: string): void {
    const set = this.userSockets.get(userId);
    if (set) {
      set.delete(socketId);
      if (set.size === 0) {
        this.userSockets.delete(userId);
        this.leaveQueue(userId);
        this.io.emit('presence:update', { userId, online: false });
        touchLastSeen(userId);

        // Give disconnected player 60 seconds to reconnect before abandonment
        const activeGameId = this.userToGame.get(userId);
        if (activeGameId) {
          const rt = this.games.get(activeGameId);
          if (rt && rt.state.status === 'active' && rt.state.mode !== 'ai') {
            this.emitToGame(activeGameId, 'game:opponent_connection', { userId, connected: false, graceSeconds: 60 });
            const timer = setTimeout(() => {
              if (rt.state.status === 'active') {
                const winnerColor: PlayerColor = rt.state.white.id === userId ? 'b' : 'w';
                void this.endGame(rt, winnerColor, 'abandonment');
              }
            }, 60_000);
            rt.disconnectTimers.set(userId, timer);
          }
        }
      }
    }
  }

  public emitToUser(userId: string, event: string, payload: unknown): void {
    this.io.to(`user:${userId}`).emit(event, payload);
  }

  private emitToGame(gameId: string, event: string, payload: unknown): void {
    this.io.to(`game:${gameId}`).emit(event, payload);
  }

  /**
   * CRITICAL PRIVACY FILTER:
   * Never send opponent's private move evaluation inside the shared game state!
   * During live ranked games, hide ALL evaluations until the match ends.
   * During practice/AI live-feedback games, include ONLY the viewer's own evaluations.
   */
  private sanitizeGameStateForUser(rt: ActiveGameRuntime, viewerId: string): ActiveGameState {
    const s = rt.state;
    const isCompleted = s.status === 'completed';
    const viewerColor: PlayerColor | null =
      s.white.id === viewerId ? 'w' : s.black.id === viewerId ? 'b' : null;

    const moves = s.moves.map((m) => {
      if (!m.evaluation) return { ...m, evaluation: undefined };
      if (isCompleted) return m;
      if (s.liveFeedbackEnabled && viewerColor && m.color === viewerColor) {
        return m;
      }
      return { ...m, evaluation: undefined };
    });

    return { ...s, moves };
  }

  private broadcastGameState(rt: ActiveGameRuntime): void {
    if (!rt.state.white.isAi) {
      this.emitToUser(rt.state.white.id, 'game:state', this.sanitizeGameStateForUser(rt, rt.state.white.id));
    }
    if (!rt.state.black.isAi) {
      this.emitToUser(rt.state.black.id, 'game:state', this.sanitizeGameStateForUser(rt, rt.state.black.id));
    }
  }

  public joinGameRoom(userId: string, gameId: string, socket: Socket): ActiveGameState | null {
    const rt = this.games.get(gameId);
    if (!rt) return null;
    socket.join(`game:${gameId}`);
    return this.sanitizeGameStateForUser(rt, userId);
  }

  public getActiveGameForUser(userId: string): ActiveGameState | null {
    const gid = this.userToGame.get(userId);
    if (!gid) return null;
    const rt = this.games.get(gid);
    if (!rt || rt.state.status !== 'active') return null;
    return this.sanitizeGameStateForUser(rt, userId);
  }

  // ─── ONLINE RANKED MATCHMAKING ──────────────────────────────────────────────

  public joinQueue(userId: string, timeControlId: string): void {
    this.leaveQueue(userId);
    const tc = getTimeControl(timeControlId);
    const player = getPlayerSummary(userId);
    if (!player) return;

    this.queue.push({
      userId,
      mmr: player.mmr,
      timeControlId: tc.id,
      joinedAt: Date.now(),
      suggestedAi: false,
    });
    this.emitToUser(userId, 'matchmaking:queued', {
      timeControlId: tc.id,
      joinedAt: Date.now(),
      queueSize: this.queue.filter((q) => q.timeControlId === tc.id).length,
    });
    this.processMatchmaking();
  }

  public leaveQueue(userId: string): void {
    const before = this.queue.length;
    this.queue = this.queue.filter((q) => q.userId !== userId);
    if (this.queue.length !== before) {
      this.emitToUser(userId, 'matchmaking:cancelled', {});
    }
  }

  private processMatchmaking(): void {
    const now = Date.now();
    // Group by identical time control (two players must always use identical time controls!)
    const byTc = new Map<string, QueueEntry[]>();
    for (const entry of this.queue) {
      if (!byTc.has(entry.timeControlId)) byTc.set(entry.timeControlId, []);
      byTc.get(entry.timeControlId)!.push(entry);
    }

    const matchedUsers = new Set<string>();
    for (const [tcId, entries] of byTc.entries()) {
      entries.sort((a, b) => a.joinedAt - b.joinedAt);
      for (let i = 0; i < entries.length; i++) {
        const a = entries[i];
        if (matchedUsers.has(a.userId)) continue;
        const waitSecA = (now - a.joinedAt) / 1000;
        const allowedDiff = Math.min(800, 120 + waitSecA * 35);

        let bestIdx = -1;
        let bestDiff = Infinity;
        for (let j = i + 1; j < entries.length; j++) {
          const b = entries[j];
          if (matchedUsers.has(b.userId) || b.userId === a.userId) continue;
          const diff = Math.abs(a.mmr - b.mmr);
          if (diff <= allowedDiff && diff < bestDiff) {
            bestDiff = diff;
            bestIdx = j;
          }
        }

        if (bestIdx !== -1) {
          const b = entries[bestIdx];
          matchedUsers.add(a.userId);
          matchedUsers.add(b.userId);
          const swap = Math.random() < 0.5;
          const whiteId = swap ? a.userId : b.userId;
          const blackId = swap ? b.userId : a.userId;
          this.createGame({
            mode: 'ranked',
            timeControlId: tcId,
            whiteUserId: whiteId,
            blackUserId: blackId,
            isRated: true,
            liveFeedbackEnabled: false, // Fair ranked gameplay: evaluations revealed after match
          });
        } else if (waitSecA >= 12 && !a.suggestedAi) {
          a.suggestedAi = true;
          const p = getPlayerSummary(a.userId);
          const suggested = p ? getAiForRank(p.rankId) : getAiById('ai-bronze');
          this.emitToUser(a.userId, 'matchmaking:suggest_ai', {
            timeControlId: tcId,
            aiProfile: suggested,
            message: 'No human opponent found yet. Continue waiting or practice against an AI opponent (unranked).',
          });
        }
      }
    }

    if (matchedUsers.size > 0) {
      this.queue = this.queue.filter((q) => !matchedUsers.has(q.userId));
    }
  }

  // ─── PRIVATE ROOMS & FRIEND INVITATIONS ─────────────────────────────────────

  public createPrivateRoom(
    hostUserId: string,
    opts: { timeControlId: string; liveFeedbackEnabled?: boolean; preferredColor?: PlayerColor | 'random' }
  ): PrivateRoomWaiting {
    const tc = getTimeControl(opts.timeControlId);
    let roomCode = generateRoomCode();
    while (this.waitingRooms.has(roomCode) || this.roomToGame.has(roomCode)) {
      roomCode = generateRoomCode();
    }
    const room: PrivateRoomWaiting = {
      roomCode,
      hostUserId,
      timeControlId: tc.id,
      liveFeedbackEnabled: Boolean(opts.liveFeedbackEnabled),
      hostPreferredColor: opts.preferredColor ?? 'random',
      createdAt: Date.now(),
    };
    this.waitingRooms.set(roomCode, room);
    return room;
  }

  public joinPrivateRoom(guestUserId: string, roomCode: string): ActiveGameState {
    const normalized = roomCode.trim().toUpperCase();
    const waiting = this.waitingRooms.get(normalized);
    if (!waiting) {
      const existingGid = this.roomToGame.get(normalized);
      if (existingGid) {
        const rt = this.games.get(existingGid);
        if (rt && (rt.state.white.id === guestUserId || rt.state.black.id === guestUserId)) {
          return this.sanitizeGameStateForUser(rt, guestUserId);
        }
      }
      throw new Error('Room code not found or already started.');
    }
    if (waiting.hostUserId === guestUserId) {
      throw new Error('Share this room code with a friend to start the match.');
    }

    this.waitingRooms.delete(normalized);
    const hostWhite =
      waiting.hostPreferredColor === 'w'
        ? true
        : waiting.hostPreferredColor === 'b'
          ? false
          : Math.random() < 0.5;

    return this.createGame({
      mode: 'private',
      timeControlId: waiting.timeControlId,
      whiteUserId: hostWhite ? waiting.hostUserId : guestUserId,
      blackUserId: hostWhite ? guestUserId : waiting.hostUserId,
      roomCode: normalized,
      isRated: false,
      liveFeedbackEnabled: waiting.liveFeedbackEnabled,
    });
  }

  public inviteFriendToRoom(fromUserId: string, toUserId: string, roomCode: string, timeControlId: string): void {
    const from = getPlayerSummary(fromUserId, this.getOnlineUserIds());
    if (!from) return;
    this.emitToUser(toUserId, 'friend:game_invite', {
      id: crypto.randomUUID(),
      from,
      roomCode,
      timeControlId,
      createdAt: new Date().toISOString(),
    });
  }

  // ─── AI PRACTICE MATCHES ────────────────────────────────────────────────────

  public startAiGame(
    userId: string,
    opts: {
      aiId?: string;
      timeControlId: string;
      playerColor?: PlayerColor | 'random';
      liveFeedbackEnabled?: boolean;
    }
  ): ActiveGameState {
    const player = getPlayerSummary(userId);
    if (!player) throw new Error('Player not found.');
    const ai = opts.aiId ? getAiById(opts.aiId) : getAiForRank(player.rankId);
    const humanWhite =
      opts.playerColor === 'w'
        ? true
        : opts.playerColor === 'b'
          ? false
          : Math.random() < 0.5;

    const state = this.createGame({
      mode: 'ai',
      timeControlId: opts.timeControlId,
      whiteUserId: humanWhite ? userId : ai.id,
      blackUserId: humanWhite ? ai.id : userId,
      isRated: false, // NEVER awards or deducts ranked points!
      liveFeedbackEnabled: opts.liveFeedbackEnabled !== false,
      aiProfile: ai,
      aiColor: humanWhite ? 'b' : 'w',
    });

    return state;
  }

  // ─── CORE GAME CREATION ─────────────────────────────────────────────────────

  private createGame(params: {
    mode: GameMode;
    timeControlId: string;
    whiteUserId: string;
    blackUserId: string;
    roomCode?: string | null;
    isRated: boolean;
    liveFeedbackEnabled: boolean;
    aiProfile?: AiProfile;
    aiColor?: PlayerColor;
  }): ActiveGameState {
    const tc = getTimeControl(params.timeControlId);
    const white = getPlayerSummary(params.whiteUserId, this.getOnlineUserIds());
    const black = getPlayerSummary(params.blackUserId, this.getOnlineUserIds());
    if (!white || !black) throw new Error('Unable to load match participants.');

    const chess = new Chess();
    const id = crypto.randomUUID();
    const nowMs = Date.now();
    const state: ActiveGameState = {
      id,
      roomCode: params.roomCode ?? null,
      mode: params.mode,
      status: 'active',
      timeControlId: tc.id,
      initialMs: tc.initialSeconds * 1000,
      incrementMs: tc.incrementSeconds * 1000,
      isRated: params.isRated && !white.isAi && !black.isAi,
      liveFeedbackEnabled: params.liveFeedbackEnabled,
      fen: chess.fen(),
      turn: 'w',
      white,
      black,
      whiteClockMs: tc.initialSeconds * 1000,
      blackClockMs: tc.initialSeconds * 1000,
      clockUpdatedAt: nowMs,
      moves: [],
      lastMove: null,
      inCheck: false,
      isCheckmate: false,
      isDraw: false,
      winnerId: null,
      winnerColor: null,
      resultReason: null,
      drawOfferBy: null,
      rematchRequestedBy: null,
      startedAt: new Date(nowMs).toISOString(),
      endedAt: null,
    };

    const rt: ActiveGameRuntime = {
      state,
      chess,
      aiProfile: params.aiProfile ?? null,
      aiColor: params.aiColor ?? null,
      rematchAccepted: new Set(),
      evalPromises: [],
      disconnectTimers: new Map(),
      aiMoveTimer: null,
    };

    this.games.set(id, rt);
    if (state.roomCode) this.roomToGame.set(state.roomCode, id);
    if (!white.isAi) this.userToGame.set(white.id, id);
    if (!black.isAi) this.userToGame.set(black.id, id);

    createMatchRecord(state);

    // Join all connected sockets for both players into the game room
    for (const uid of [white.id, black.id]) {
      if ((uid === white.id && white.isAi) || (uid === black.id && black.isAi)) continue;
      const sockIds = this.userSockets.get(uid);
      if (sockIds) {
        for (const sid of sockIds) {
          this.io.sockets.sockets.get(sid)?.join(`game:${id}`);
        }
      }
      this.emitToUser(uid, 'game:started', this.sanitizeGameStateForUser(rt, uid));
    }

    // If AI plays White, schedule opening move
    if (rt.aiProfile && rt.aiColor === 'w') {
      this.scheduleAiMove(rt);
    }

    return this.sanitizeGameStateForUser(rt, white.isAi ? black.id : white.id);
  }

  // ─── MOVE EXECUTION (SERVER AUTHORITATIVE) ──────────────────────────────────

  public handleMove(
    gameId: string,
    userId: string,
    moveInput: { from: string; to: string; promotion?: string }
  ): { ok: boolean; error?: string } {
    const rt = this.games.get(gameId);
    if (!rt) return { ok: false, error: 'Game not found.' };
    if (rt.state.status !== 'active') return { ok: false, error: 'Game has already ended.' };

    const expectedColor: PlayerColor | null =
      rt.state.white.id === userId ? 'w' : rt.state.black.id === userId ? 'b' : null;
    if (!expectedColor) return { ok: false, error: 'You are not a player in this match.' };
    if (rt.chess.turn() !== expectedColor) return { ok: false, error: 'It is not your turn.' };

    return this.executeMoveInternal(rt, moveInput, userId);
  }

  private executeMoveInternal(
    rt: ActiveGameRuntime,
    moveInput: { from: string; to: string; promotion?: string },
    moverUserId: string
  ): { ok: boolean; error?: string } {
    const now = Date.now();
    const turn = rt.chess.turn();
    const elapsed = Math.max(0, now - rt.state.clockUpdatedAt);

    // Deduct clock time only after move 1 starts ticking (standard online chess rule: both clocks tick after white moves)
    if (rt.state.moves.length >= 1) {
      if (turn === 'w') rt.state.whiteClockMs = Math.max(0, rt.state.whiteClockMs - elapsed);
      else rt.state.blackClockMs = Math.max(0, rt.state.blackClockMs - elapsed);
    }

    if ((turn === 'w' && rt.state.whiteClockMs <= 0) || (turn === 'b' && rt.state.blackClockMs <= 0)) {
      const winner: PlayerColor = turn === 'w' ? 'b' : 'w';
      void this.endGame(rt, winner, 'timeout');
      return { ok: false, error: 'Time expired.' };
    }

    const fenBefore = rt.chess.fen();
    let result;
    try {
      result = rt.chess.move({
        from: moveInput.from as Square,
        to: moveInput.to as Square,
        promotion: (moveInput.promotion as PieceSymbol) || undefined,
      });
    } catch {
      return { ok: false, error: 'Illegal move.' };
    }
    if (!result) return { ok: false, error: 'Illegal move.' };

    // Apply increment
    if (rt.state.moves.length >= 1 || turn === 'b') {
      if (turn === 'w') rt.state.whiteClockMs += rt.state.incrementMs;
      else rt.state.blackClockMs += rt.state.incrementMs;
    }

    const fenAfter = rt.chess.fen();
    const ply = rt.state.moves.length + 1;
    const uci = `${result.from}${result.to}${result.promotion || ''}`;
    const moveRecord: MoveRecord = {
      ply,
      san: result.san,
      uci,
      from: result.from,
      to: result.to,
      color: turn,
      fenAfter,
      captured: result.captured,
      promotion: result.promotion,
      flags: result.flags,
      clockMs: turn === 'w' ? rt.state.whiteClockMs : rt.state.blackClockMs,
      playedAt: new Date(now).toISOString(),
    };

    rt.state.moves.push(moveRecord);
    rt.state.fen = fenAfter;
    rt.state.turn = rt.chess.turn();
    rt.state.lastMove = { from: result.from, to: result.to };
    rt.state.inCheck = rt.chess.inCheck();
    rt.state.isCheckmate = rt.chess.isCheckmate();
    rt.state.isDraw = rt.chess.isDraw();
    rt.state.clockUpdatedAt = now;
    rt.state.drawOfferBy = null;

    recordMove(rt.state.id, moveRecord);

    // Emit pure move update to room (ZERO private evaluation data inside!)
    this.broadcastGameState(rt);
    this.emitToGame(rt.state.id, 'game:move_played', {
      gameId: rt.state.id,
      move: { ...moveRecord, evaluation: undefined },
      whiteClockMs: rt.state.whiteClockMs,
      blackClockMs: rt.state.blackClockMs,
      inCheck: rt.state.inCheck,
    });

    // Asynchronously run Stockfish evaluation + sacrifice detection strictly owned by moverUserId
    const evalTask = this.engine
      .evaluateMove({
        ply,
        fenBefore,
        fenAfter,
        uci,
        san: result.san,
        color: turn,
        pieceMoved: result.piece,
        captured: result.captured,
        toSquare: result.to,
      })
      .then((ev: PrivateMoveEvaluation) => {
        moveRecord.evaluation = ev;
        recordMoveEvaluation(rt.state.id, moverUserId, ev);

        // STRICT PRIVATE FEEDBACK RULE:
        // ONLY emit to the player who made the move — NEVER to the opponent or room!
        // In ranked live play, suppress live toast until match ends.
        const moverIsAi =
          (turn === 'w' && rt.state.white.isAi) || (turn === 'b' && rt.state.black.isAi);
        if (!moverIsAi && rt.state.liveFeedbackEnabled) {
          this.emitToUser(moverUserId, 'game:private_evaluation', {
            gameId: rt.state.id,
            evaluation: ev,
          });
        }
      })
      .catch((err) => {
        console.warn('[Engine] Move evaluation skipped:', err?.message);
      });
    rt.evalPromises.push(evalTask);

    // Check terminal game states
    if (rt.chess.isCheckmate()) {
      void this.endGame(rt, turn, 'checkmate');
    } else if (rt.chess.isStalemate()) {
      void this.endGame(rt, 'draw', 'stalemate');
    } else if (rt.chess.isInsufficientMaterial()) {
      void this.endGame(rt, 'draw', 'insufficient_material');
    } else if (rt.chess.isThreefoldRepetition()) {
      void this.endGame(rt, 'draw', 'threefold_repetition');
    } else if (rt.chess.isDraw()) {
      void this.endGame(rt, 'draw', 'fifty_move_rule');
    } else if (rt.aiProfile && rt.chess.turn() === rt.aiColor) {
      this.scheduleAiMove(rt);
    }

    return { ok: true };
  }

  private scheduleAiMove(rt: ActiveGameRuntime): void {
    if (!rt.aiProfile || !rt.aiColor) return;
    if (rt.aiMoveTimer) clearTimeout(rt.aiMoveTimer);
    const delayMs = 380 + Math.floor(Math.random() * 420);
    rt.aiMoveTimer = setTimeout(async () => {
      if (rt.state.status !== 'active' || !rt.aiProfile || rt.chess.turn() !== rt.aiColor) return;
      const uci = await this.engine.pickAiMove(rt.chess.fen(), rt.aiProfile);
      if (!uci || rt.state.status !== 'active') return;
      this.executeMoveInternal(
        rt,
        { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] },
        rt.aiProfile.id
      );
    }, delayMs);
  }

  // ─── UNDO (AI PRACTICE) / RESIGN / DRAW / REMATCH ───────────────────────────

  public handleResign(gameId: string, userId: string): void {
    const rt = this.games.get(gameId);
    if (!rt || rt.state.status !== 'active') return;
    const isWhite = rt.state.white.id === userId;
    const isBlack = rt.state.black.id === userId;
    if (!isWhite && !isBlack) return;
    void this.endGame(rt, isWhite ? 'b' : 'w', 'resignation');
  }

  public handleDrawOffer(gameId: string, userId: string): void {
    const rt = this.games.get(gameId);
    if (!rt || rt.state.status !== 'active' || rt.state.mode === 'ai') return;
    const color: PlayerColor | null =
      rt.state.white.id === userId ? 'w' : rt.state.black.id === userId ? 'b' : null;
    if (!color) return;
    rt.state.drawOfferBy = color;
    this.broadcastGameState(rt);
    const oppId = color === 'w' ? rt.state.black.id : rt.state.white.id;
    this.emitToUser(oppId, 'game:draw_offered', { gameId, fromColor: color });
  }

  public handleDrawResponse(gameId: string, userId: string, accept: boolean): void {
    const rt = this.games.get(gameId);
    if (!rt || rt.state.status !== 'active' || !rt.state.drawOfferBy) return;
    const color: PlayerColor | null =
      rt.state.white.id === userId ? 'w' : rt.state.black.id === userId ? 'b' : null;
    if (!color || color === rt.state.drawOfferBy) return;
    if (accept) {
      void this.endGame(rt, 'draw', 'agreement');
    } else {
      rt.state.drawOfferBy = null;
      this.broadcastGameState(rt);
    }
  }

  public handleUndoAi(gameId: string, userId: string): void {
    const rt = this.games.get(gameId);
    if (!rt || rt.state.status !== 'active' || rt.state.mode !== 'ai') return;
    if (rt.state.white.id !== userId && rt.state.black.id !== userId) return;
    if (rt.aiMoveTimer) clearTimeout(rt.aiMoveTimer);
    if (rt.state.moves.length >= 2) {
      rt.chess.undo();
      rt.chess.undo();
      rt.state.moves.pop();
      rt.state.moves.pop();
    } else if (rt.state.moves.length === 1 && rt.chess.turn() === rt.aiColor) {
      rt.chess.undo();
      rt.state.moves.pop();
    }
    const last = rt.state.moves[rt.state.moves.length - 1];
    rt.state.fen = rt.chess.fen();
    rt.state.turn = rt.chess.turn();
    rt.state.lastMove = last ? { from: last.from, to: last.to } : null;
    rt.state.inCheck = rt.chess.inCheck();
    rt.state.clockUpdatedAt = Date.now();
    this.broadcastGameState(rt);
  }

  public handleRematchRequest(gameId: string, userId: string): void {
    const rt = this.games.get(gameId);
    if (!rt || rt.state.status !== 'completed') return;
    if (rt.state.white.id !== userId && rt.state.black.id !== userId) return;

    // For AI games, start rematch immediately swapping colors
    if (rt.state.mode === 'ai' && rt.aiProfile) {
      this.startAiGame(userId, {
        aiId: rt.aiProfile.id,
        timeControlId: rt.state.timeControlId,
        playerColor: rt.aiColor === 'b' ? 'b' : 'w', // Swap colors!
        liveFeedbackEnabled: rt.state.liveFeedbackEnabled,
      });
      return;
    }

    // For online games, BOTH players MUST accept before a rematch starts
    rt.rematchAccepted.add(userId);
    rt.state.rematchRequestedBy = userId;
    const oppId = rt.state.white.id === userId ? rt.state.black.id : rt.state.white.id;

    if (rt.rematchAccepted.has(rt.state.white.id) && rt.rematchAccepted.has(rt.state.black.id)) {
      rt.rematchAccepted.clear();
      this.createGame({
        mode: rt.state.mode,
        timeControlId: rt.state.timeControlId,
        whiteUserId: rt.state.black.id, // Alternate colors fairly
        blackUserId: rt.state.white.id,
        isRated: rt.state.isRated,
        liveFeedbackEnabled: rt.state.liveFeedbackEnabled,
      });
    } else {
      this.emitToUser(oppId, 'game:rematch_requested', {
        gameId,
        fromUsername:
          rt.state.white.id === userId ? rt.state.white.username : rt.state.black.username,
      });
      this.broadcastGameState(rt);
    }
  }

  public handleRematchDecline(gameId: string, userId: string): void {
    const rt = this.games.get(gameId);
    if (!rt) return;
    rt.rematchAccepted.clear();
    rt.state.rematchRequestedBy = null;
    const oppId = rt.state.white.id === userId ? rt.state.black.id : rt.state.white.id;
    this.emitToUser(oppId, 'game:rematch_declined', { gameId });
    this.broadcastGameState(rt);
  }

  // ─── GAME COMPLETION & CLOCK TICKING ────────────────────────────────────────

  private tickClocks(): void {
    const now = Date.now();
    for (const rt of this.games.values()) {
      if (rt.state.status !== 'active') continue;
      if (rt.state.moves.length < 1) continue; // Don't drain before move 1

      const elapsed = now - rt.state.clockUpdatedAt;
      const whiteRemaining =
        rt.state.turn === 'w' ? rt.state.whiteClockMs - elapsed : rt.state.whiteClockMs;
      const blackRemaining =
        rt.state.turn === 'b' ? rt.state.blackClockMs - elapsed : rt.state.blackClockMs;

      if (whiteRemaining <= 0) {
        rt.state.whiteClockMs = 0;
        void this.endGame(rt, 'b', 'timeout');
      } else if (blackRemaining <= 0) {
        rt.state.blackClockMs = 0;
        void this.endGame(rt, 'w', 'timeout');
      }
    }
  }

  private async endGame(
    rt: ActiveGameRuntime,
    winnerColor: PlayerColor | 'draw',
    reason: GameResultReason
  ): Promise<void> {
    if (rt.state.status === 'completed') return;
    rt.state.status = 'completed';
    rt.state.winnerColor = winnerColor;
    rt.state.winnerId =
      winnerColor === 'w' ? rt.state.white.id : winnerColor === 'b' ? rt.state.black.id : null;
    rt.state.resultReason = reason;
    rt.state.endedAt = new Date().toISOString();

    if (rt.aiMoveTimer) clearTimeout(rt.aiMoveTimer);
    for (const t of rt.disconnectTimers.values()) clearTimeout(t);
    rt.disconnectTimers.clear();

    if (!rt.state.white.isAi && this.userToGame.get(rt.state.white.id) === rt.state.id) {
      this.userToGame.delete(rt.state.white.id);
    }
    if (!rt.state.black.isAi && this.userToGame.get(rt.state.black.id) === rt.state.id) {
      this.userToGame.delete(rt.state.black.id);
    }

    // Wait briefly (max 2.5s) for in-flight Stockfish evaluations so stats/accuracy are rich immediately
    await Promise.race([
      Promise.allSettled(rt.evalPromises),
      new Promise((res) => setTimeout(res, 2500)),
    ]);

    const outcome = finalizeMatch(rt.state, winnerColor, reason, rt.chess.pgn());
    rt.state.whitePointsDelta = outcome.whitePointsDelta;
    rt.state.blackPointsDelta = outcome.blackPointsDelta;
    rt.state.whiteMmrDelta = outcome.whiteMmrDelta;
    rt.state.blackMmrDelta = outcome.blackMmrDelta;

    const wEvals = rt.state.moves.filter((m) => m.color === 'w' && m.evaluation);
    const bEvals = rt.state.moves.filter((m) => m.color === 'b' && m.evaluation);
    rt.state.whiteAccuracy = wEvals.length
      ? Math.round((wEvals.reduce((s, m) => s + m.evaluation!.accuracy, 0) / wEvals.length) * 10) / 10
      : null;
    rt.state.blackAccuracy = bEvals.length
      ? Math.round((bEvals.reduce((s, m) => s + m.evaluation!.accuracy, 0) / bEvals.length) * 10) / 10
      : null;

    this.broadcastGameState(rt);

    if (!rt.state.white.isAi) {
      this.emitToUser(rt.state.white.id, 'game:ended', {
        game: this.sanitizeGameStateForUser(rt, rt.state.white.id),
        promotion: outcome.whitePromotion,
      });
    }
    if (!rt.state.black.isAi) {
      this.emitToUser(rt.state.black.id, 'game:ended', {
        game: this.sanitizeGameStateForUser(rt, rt.state.black.id),
        promotion: outcome.blackPromotion,
      });
    }
  }

  public shutdown(): void {
    clearInterval(this.clockInterval);
    clearInterval(this.matchInterval);
  }
}
