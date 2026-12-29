import { Router } from 'express';
import { z } from 'zod';
import {
  authenticateUser,
  createUserAccount,
  getAllPuzzles,
  getDailyFeaturedPuzzle,
  getFriendRequests,
  getFriendsLeaderboard,
  getFriendsList,
  getGameAnalysis,
  getGlobalLeaderboard,
  getMatchHistory,
  getPlayerProfile,
  getPlayerSettings,
  getPuzzleHistory,
  getPuzzleLeaderboard,
  blockUser,
  recordPuzzleAttempt,
  removeFriend,
  reportUser,
  respondFriendRequest,
  savePlayerSettings,
  searchPlayers,
  sendFriendRequest,
  updateProfileAppearance,
} from '../db/database.js';
import { loginSchema, registerSchema, requireAuth, signToken, type AuthedRequest } from '../auth/auth.js';
import { AI_PROFILES } from '../../../shared/aiProfiles.js';
import { RANK_TIERS, type RankId } from '../../../shared/ranks.js';
import { TIME_CONTROLS } from '../../../shared/timeControls.js';
import type { GameManager } from '../game/GameManager.js';
import type { EngineService } from '../engine/EngineService.js';

const p = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] || '' : v || '');

export function createApiRouter(games: GameManager, engine: EngineService): Router {
  const router = Router();

  // ── Health & Metadata ──
  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      engine: engine.isAvailable() ? 'Stockfish 16' : 'heuristic-fallback',
      onlinePlayers: games.getOnlineUserIds().size,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/meta', (_req, res) => {
    res.json({
      ranks: RANK_TIERS,
      timeControls: TIME_CONTROLS,
      aiProfiles: AI_PROFILES,
    });
  });

  // ── Authentication ──
  router.post('/auth/register', (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }
    try {
      const profile = createUserAccount(parsed.data);
      const token = signToken({
        userId: profile.id,
        username: profile.username,
        playerCode: profile.playerCode,
      });
      const settings = getPlayerSettings(profile.id);
      res.status(201).json({ token, profile, settings });
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.includes('UNIQUE constraint failed')) {
        if (msg.includes('email')) {
          res.status(409).json({ error: 'An account with this email already exists.' });
        } else {
          res.status(409).json({ error: 'That username is already taken.' });
        }
        return;
      }
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  router.post('/auth/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login credentials.' });
      return;
    }
    const profile = authenticateUser(parsed.data.email, parsed.data.password);
    if (!profile) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }
    const token = signToken({
      userId: profile.id,
      username: profile.username,
      playerCode: profile.playerCode,
    });
    const settings = getPlayerSettings(profile.id);
    res.json({ token, profile, settings });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const profile = getPlayerProfile(req.user!.userId, true);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const settings = getPlayerSettings(profile.id);
    const activeGame = games.getActiveGameForUser(profile.id);
    res.json({ profile, settings, activeGame });
  });

  // ── Profile & Settings ──
  router.get('/profile/:id', requireAuth, (req: AuthedRequest, res) => {
    const targetId = p(req.params.id);
    const isSelf = targetId === req.user!.userId;
    const profile = getPlayerProfile(targetId, isSelf);
    if (!profile) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    res.json({ profile });
  });

  router.patch('/profile/appearance', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      avatarId: z.string().min(1).max(32).optional(),
      activeThemeId: z
        .enum(['bronze', 'silver', 'gold', 'diamond', 'heroic', 'master', 'elite_master', 'grandmaster'])
        .optional(),
      favouriteTimeControl: z.string().min(2).max(10).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid appearance settings.' });
      return;
    }
    try {
      const profile = updateProfileAppearance(req.user!.userId, parsed.data as any);
      res.json({ profile });
    } catch (err: any) {
      res.status(403).json({ error: err.message || 'Cannot update theme.' });
    }
  });

  router.get('/settings', requireAuth, (req: AuthedRequest, res) => {
    res.json({ settings: getPlayerSettings(req.user!.userId) });
  });

  router.patch('/settings', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      masterVolume: z.number().min(0).max(1).optional(),
      moveSoundsVolume: z.number().min(0).max(1).optional(),
      notifSoundsVolume: z.number().min(0).max(1).optional(),
      musicVolume: z.number().min(0).max(1).optional(),
      muted: z.boolean().optional(),
      showCoordinates: z.boolean().optional(),
      showLegalMoves: z.boolean().optional(),
      animationSpeed: z.enum(['fast', 'normal', 'cinematic']).optional(),
      graphicsQuality: z.enum(['low', 'medium', 'high']).optional(),
      cameraPreset: z.enum(['classic', 'dramatic', 'top']).optional(),
      sharePostGameAnalysis: z.boolean().optional(),
      autoQueen: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings payload.' });
      return;
    }
    const settings = savePlayerSettings(req.user!.userId, parsed.data);
    res.json({ settings });
  });

  // ── Match History & Analysis ──
  router.get('/matches/history', requireAuth, (req: AuthedRequest, res) => {
    const targetId = (req.query.userId as string) || req.user!.userId;
    const history = getMatchHistory(targetId, 50);
    res.json({ history });
  });

  router.get('/matches/:id/analysis', requireAuth, (req: AuthedRequest, res) => {
    const analysis = getGameAnalysis(p(req.params.id), req.user!.userId);
    if (!analysis) {
      res.status(404).json({ error: 'Game analysis not found.' });
      return;
    }
    res.json({ analysis });
  });

  // Local practice Stockfish move evaluation (strictly for own client/local board!)
  router.post('/engine/evaluate-move', requireAuth, async (req: AuthedRequest, res) => {
    const schema = z.object({
      ply: z.number().int().min(1),
      fenBefore: z.string().min(10).max(120),
      fenAfter: z.string().min(10).max(120),
      uci: z.string().min(4).max(5),
      san: z.string().min(1).max(12),
      color: z.enum(['w', 'b']),
      pieceMoved: z.enum(['p', 'n', 'b', 'r', 'q', 'k']),
      captured: z.enum(['p', 'n', 'b', 'r', 'q', 'k']).optional(),
      toSquare: z.string().length(2),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid move evaluation payload.' });
      return;
    }
    try {
      const evaluation = await engine.evaluateMove(parsed.data);
      res.json({ evaluation });
    } catch {
      res.status(500).json({ error: 'Engine analysis temporarily unavailable.' });
    }
  });

  // ── Leaderboards ──
  router.get('/leaderboard/global', requireAuth, (_req: AuthedRequest, res) => {
    const players = getGlobalLeaderboard(50, games.getOnlineUserIds());
    res.json({ players });
  });

  router.get('/leaderboard/friends', requireAuth, (req: AuthedRequest, res) => {
    const players = getFriendsLeaderboard(req.user!.userId, games.getOnlineUserIds());
    res.json({ players });
  });

  router.get('/leaderboard/puzzles', requireAuth, (_req: AuthedRequest, res) => {
    const players = getPuzzleLeaderboard(30);
    res.json({ players });
  });

  // ── Friends, Requests, Blocks, Reports ──
  router.get('/friends', requireAuth, (req: AuthedRequest, res) => {
    const friends = getFriendsList(req.user!.userId, games.getOnlineUserIds(), games.getInGameUserIds());
    const requests = getFriendRequests(req.user!.userId, games.getOnlineUserIds());
    res.json({ friends, requests });
  });

  router.get('/players/search', requireAuth, (req: AuthedRequest, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      res.json({ players: [] });
      return;
    }
    const players = searchPlayers(q, req.user!.userId, games.getOnlineUserIds());
    res.json({ players });
  });

  router.post('/friends/request', requireAuth, (req: AuthedRequest, res) => {
    const targetId = String(req.body?.userId || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'Missing player ID.' });
      return;
    }
    try {
      const request = sendFriendRequest(req.user!.userId, targetId);
      games.emitToUser(targetId, 'friend:request_received', { request });
      res.status(201).json({ request });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/friends/requests/:id/respond', requireAuth, (req: AuthedRequest, res) => {
    const accept = Boolean(req.body?.accept);
    try {
      const outcome = respondFriendRequest(req.user!.userId, p(req.params.id), accept);
      if (outcome.accepted) {
        games.emitToUser(outcome.senderId, 'friend:request_accepted', { userId: req.user!.userId });
      }
      res.json({ ok: true, accepted: outcome.accepted });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.delete('/friends/:friendId', requireAuth, (req: AuthedRequest, res) => {
    removeFriend(req.user!.userId, p(req.params.friendId));
    res.json({ ok: true });
  });

  router.post('/players/block', requireAuth, (req: AuthedRequest, res) => {
    const targetId = String(req.body?.userId || '').trim();
    if (!targetId || targetId === req.user!.userId) {
      res.status(400).json({ error: 'Invalid player ID.' });
      return;
    }
    blockUser(req.user!.userId, targetId);
    res.json({ ok: true });
  });

  router.post('/players/report', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      userId: z.string().min(1),
      reason: z.string().min(2).max(64),
      details: z.string().max(400).optional(),
      matchId: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid report payload.' });
      return;
    }
    reportUser(req.user!.userId, parsed.data.userId, parsed.data.reason, parsed.data.details, parsed.data.matchId);
    res.status(201).json({ ok: true });
  });

  // ── Private Rooms ──
  router.post('/rooms', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      timeControlId: z.string().min(2).max(10),
      liveFeedbackEnabled: z.boolean().optional(),
      preferredColor: z.enum(['w', 'b', 'random']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid room options.' });
      return;
    }
    const room = games.createPrivateRoom(req.user!.userId, parsed.data);
    res.status(201).json({ room });
  });

  router.post('/rooms/join', requireAuth, (req: AuthedRequest, res) => {
    const code = String(req.body?.roomCode || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Enter a valid room code.' });
      return;
    }
    try {
      const game = games.joinPrivateRoom(req.user!.userId, code);
      res.json({ game });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ── Daily Puzzles ──
  router.get('/puzzles', requireAuth, (req: AuthedRequest, res) => {
    const daily = getDailyFeaturedPuzzle();
    const library = getAllPuzzles();
    const history = getPuzzleHistory(req.user!.userId);
    res.json({ daily, library, history });
  });

  router.post('/puzzles/:id/attempt', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      solved: z.boolean(),
      hintsUsed: z.number().int().min(0).max(5).default(0),
      timeSeconds: z.number().min(0).max(3600).default(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid attempt payload.' });
      return;
    }
    try {
      const result = recordPuzzleAttempt(
        req.user!.userId,
        p(req.params.id),
        parsed.data.solved,
        parsed.data.hintsUsed,
        parsed.data.timeSeconds
      );
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  return router;
}
