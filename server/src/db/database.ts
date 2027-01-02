import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  getRankByPoints,
  getRankById,
  computePointDelta,
  computeNewMmr,
  getUnlockedRankIdsForPeak,
  RANK_TIERS,
  type RankId,
} from '../../../shared/ranks.js';
import { AI_PROFILES } from '../../../shared/aiProfiles.js';
import { PUZZLE_LIBRARY, type PuzzleDefinition } from '../../../shared/puzzles.js';
import {
  DEFAULT_SETTINGS,
  type AchievementDto,
  type ActiveGameState,
  type FriendItem,
  type FriendRequestItem,
  type GameAnalysisSummary,
  type MatchHistoryItem,
  type MoveRecord,
  type PlayerAnalysisStats,
  type PlayerColor,
  type PlayerProfile,
  type PlayerSettings,
  type PlayerSummary,
  type PrivateMoveEvaluation,
  type RankHistoryPoint,
  type RankPromotionEvent,
  type GameResultReason,
  type GameMode,
} from '../../../shared/types.js';
import { generatePlayerCode, hashPassword, verifyPassword } from '../auth/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_PATH = path.join(DATA_DIR, 'sovereign.db');
export const CURRENT_SEASON = 'S1-2026';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  seedStaticData(db);
  dbInstance = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      firebase_uid TEXT UNIQUE,
      is_ai INTEGER NOT NULL DEFAULT 0,
      is_banned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS player_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      player_code TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      avatar_id TEXT NOT NULL DEFAULT 'crown',
      active_theme_id TEXT NOT NULL DEFAULT 'bronze',
      favourite_time_control TEXT NOT NULL DEFAULT '3+2',
      total_matches INTEGER NOT NULL DEFAULT 0 CHECK (total_matches >= 0),
      wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
      losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
      draws INTEGER NOT NULL DEFAULT 0 CHECK (draws >= 0),
      current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
      best_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_streak >= 0),
      puzzle_xp INTEGER NOT NULL DEFAULT 0 CHECK (puzzle_xp >= 0),
      puzzle_streak INTEGER NOT NULL DEFAULT 0 CHECK (puzzle_streak >= 0),
      best_puzzle_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_puzzle_streak >= 0),
      last_puzzle_date TEXT,
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_profiles_username ON player_profiles(username);
    CREATE INDEX IF NOT EXISTS idx_profiles_code ON player_profiles(player_code);

    CREATE TABLE IF NOT EXISTS rankings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      season_code TEXT NOT NULL DEFAULT 'S1-2026',
      rank_id TEXT NOT NULL DEFAULT 'bronze',
      rank_points INTEGER NOT NULL DEFAULT 0 CHECK (rank_points >= 0),
      peak_points INTEGER NOT NULL DEFAULT 0 CHECK (peak_points >= 0),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, season_code)
    );
    CREATE INDEX IF NOT EXISTS idx_rankings_board ON rankings(season_code, rank_points DESC);

    CREATE TABLE IF NOT EXISTS rank_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      match_id TEXT,
      rank_id TEXT NOT NULL,
      points_before INTEGER NOT NULL,
      points_after INTEGER NOT NULL,
      delta INTEGER NOT NULL,
      mmr_after INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_rank_hist_user ON rank_history(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS matchmaking_ratings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      mmr INTEGER NOT NULL DEFAULT 1000 CHECK (mmr >= 400),
      rd INTEGER NOT NULL DEFAULT 220,
      rated_games INTEGER NOT NULL DEFAULT 0 CHECK (rated_games >= 0),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      room_code TEXT UNIQUE,
      mode TEXT NOT NULL CHECK (mode IN ('ranked', 'friend', 'private', 'ai', 'local')),
      status TEXT NOT NULL CHECK (status IN ('waiting', 'active', 'completed', 'aborted')),
      time_control_id TEXT NOT NULL,
      initial_ms INTEGER NOT NULL,
      increment_ms INTEGER NOT NULL,
      is_rated INTEGER NOT NULL DEFAULT 0,
      live_feedback_enabled INTEGER NOT NULL DEFAULT 0,
      initial_fen TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      final_fen TEXT,
      pgn TEXT,
      winner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      winner_color TEXT CHECK (winner_color IN ('w', 'b', 'draw') OR winner_color IS NULL),
      result_reason TEXT,
      result_processed INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS match_participants (
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      color TEXT NOT NULL CHECK (color IN ('w', 'b')),
      result TEXT CHECK (result IN ('win', 'loss', 'draw') OR result IS NULL),
      points_before INTEGER NOT NULL DEFAULT 0,
      points_delta INTEGER NOT NULL DEFAULT 0,
      mmr_before INTEGER NOT NULL DEFAULT 1000,
      mmr_delta INTEGER NOT NULL DEFAULT 0,
      accuracy REAL,
      brilliant_count INTEGER NOT NULL DEFAULT 0,
      best_count INTEGER NOT NULL DEFAULT 0,
      mistake_count INTEGER NOT NULL DEFAULT 0,
      blunder_count INTEGER NOT NULL DEFAULT 0,
      sacrifice_count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (match_id, user_id),
      UNIQUE (match_id, color)
    );

    CREATE TABLE IF NOT EXISTS moves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      ply INTEGER NOT NULL,
      color TEXT NOT NULL CHECK (color IN ('w', 'b')),
      san TEXT NOT NULL,
      uci TEXT NOT NULL,
      from_sq TEXT NOT NULL,
      to_sq TEXT NOT NULL,
      captured TEXT,
      promotion TEXT,
      flags TEXT,
      fen_after TEXT NOT NULL,
      clock_ms INTEGER NOT NULL,
      played_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (match_id, ply)
    );
    CREATE INDEX IF NOT EXISTS idx_moves_match ON moves(match_id, ply ASC);

    CREATE TABLE IF NOT EXISTS move_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      ply INTEGER NOT NULL,
      owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      color TEXT NOT NULL CHECK (color IN ('w', 'b')),
      classification TEXT NOT NULL,
      eval_before_cp INTEGER NOT NULL,
      eval_after_cp INTEGER NOT NULL,
      cp_loss INTEGER NOT NULL,
      best_move_uci TEXT,
      best_move_san TEXT,
      explanation TEXT NOT NULL,
      sacrifice_type TEXT,
      accuracy REAL NOT NULL,
      is_private INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (match_id, ply)
    );
    CREATE INDEX IF NOT EXISTS idx_evals_owner ON move_evaluations(match_id, owner_user_id);

    CREATE TABLE IF NOT EXISTS friends (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, friend_id),
      CHECK (user_id <> friend_id)
    );

    CREATE TABLE IF NOT EXISTS friend_requests (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (sender_id, receiver_id),
      CHECK (sender_id <> receiver_id)
    );

    CREATE TABLE IF NOT EXISTS daily_puzzles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      theme TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      rating INTEGER NOT NULL,
      xp_reward INTEGER NOT NULL,
      fen TEXT NOT NULL,
      solution_uci_json TEXT NOT NULL,
      hint TEXT NOT NULL,
      explanation TEXT NOT NULL,
      featured_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS puzzle_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      puzzle_id TEXT NOT NULL REFERENCES daily_puzzles(id) ON DELETE CASCADE,
      solved INTEGER NOT NULL,
      hints_used INTEGER NOT NULL DEFAULT 0,
      time_seconds INTEGER NOT NULL DEFAULT 0,
      xp_awarded INTEGER NOT NULL DEFAULT 0,
      attempted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS unlocked_themes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      theme_id TEXT NOT NULL,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, theme_id)
    );

    CREATE TABLE IF NOT EXISTS player_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      settings_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      icon TEXT NOT NULL,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, code)
    );

    CREATE TABLE IF NOT EXISTS match_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      opponent_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      mode TEXT NOT NULL,
      time_control_id TEXT NOT NULL,
      player_color TEXT NOT NULL,
      result TEXT NOT NULL,
      reason TEXT,
      points_delta INTEGER NOT NULL DEFAULT 0,
      mmr_delta INTEGER NOT NULL DEFAULT 0,
      moves_count INTEGER NOT NULL DEFAULT 0,
      accuracy REAL,
      brilliant_count INTEGER NOT NULL DEFAULT 0,
      blunder_count INTEGER NOT NULL DEFAULT 0,
      sacrifice_count INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      ended_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (match_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_history_user ON match_history(user_id, ended_at DESC);

    CREATE TABLE IF NOT EXISTS blocks (
      blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (blocker_id, blocked_id),
      CHECK (blocker_id <> blocked_id)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reported_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      match_id TEXT REFERENCES matches(id) ON DELETE SET NULL,
      reason TEXT NOT NULL,
      details TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function seedStaticData(db: DatabaseSync): void {
  // Seed explicitly flagged AI profiles (never shown as humans or on ranked human leaderboard)
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, email, password_hash, is_ai) VALUES (?, ?, ?, 1)
  `);
  const insertProfile = db.prepare(`
    INSERT OR IGNORE INTO player_profiles (user_id, player_code, username, avatar_id, active_theme_id)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertRank = db.prepare(`
    INSERT OR IGNORE INTO rankings (user_id, season_code, rank_id, rank_points, peak_points)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertMmr = db.prepare(`
    INSERT OR IGNORE INTO matchmaking_ratings (user_id, mmr, rated_games) VALUES (?, ?, 0)
  `);

  for (const ai of AI_PROFILES) {
    const rankTier = getRankById(ai.rankId);
    insertUser.run(ai.id, `${ai.id}@ai.sovereign.local`, 'ai-no-login');
    insertProfile.run(ai.id, `AI-${ai.rankId.slice(0, 4).toUpperCase()}`, ai.username, ai.avatarId, ai.rankId);
    insertRank.run(ai.id, CURRENT_SEASON, ai.rankId, rankTier.minPoints, rankTier.minPoints);
    insertMmr.run(ai.id, ai.ratingLabel);
  }

  // Seed verified puzzle library
  const insertPuzzle = db.prepare(`
    INSERT OR REPLACE INTO daily_puzzles
      (id, title, theme, difficulty, rating, xp_reward, fen, solution_uci_json, hint, explanation)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of PUZZLE_LIBRARY) {
    insertPuzzle.run(
      p.id,
      p.title,
      p.theme,
      p.difficulty,
      p.rating,
      p.xpReward,
      p.fen,
      JSON.stringify(p.solutionUci),
      p.hint,
      p.explanation
    );
  }
}

export function createUserAccount(input: {
  email: string;
  username: string;
  password: string;
  avatarId?: string;
}): PlayerProfile {
  const db = getDb();
  const id = crypto.randomUUID();
  const lowerEmail = input.email.toLowerCase();
  const avatarId = input.avatarId || 'crown';

  // Ensure unique playerCode
  let playerCode = generatePlayerCode();
  const checkCode = db.prepare('SELECT 1 FROM player_profiles WHERE player_code = ?');
  while (checkCode.get(playerCode)) {
    playerCode = generatePlayerCode();
  }

  const passwordHash = hashPassword(input.password);
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO users (id, email, password_hash, is_ai) VALUES (?, ?, ?, 0)').run(
      id,
      lowerEmail,
      passwordHash
    );
    db.prepare(
      'INSERT INTO player_profiles (user_id, player_code, username, avatar_id, active_theme_id) VALUES (?, ?, ?, ?, ?)'
    ).run(id, playerCode, input.username, avatarId, 'bronze');
    db.prepare(
      'INSERT INTO rankings (user_id, season_code, rank_id, rank_points, peak_points) VALUES (?, ?, ?, 0, 0)'
    ).run(id, CURRENT_SEASON, 'bronze');
    db.prepare('INSERT INTO matchmaking_ratings (user_id, mmr, rated_games) VALUES (?, 1000, 0)').run(id);
    db.prepare('INSERT INTO unlocked_themes (user_id, theme_id) VALUES (?, ?)').run(id, 'bronze');
    db.prepare('INSERT INTO player_settings (user_id, settings_json) VALUES (?, ?)').run(
      id,
      JSON.stringify(DEFAULT_SETTINGS)
    );
    db.prepare(
      'INSERT INTO rank_history (user_id, rank_id, points_before, points_after, delta, mmr_after, reason) VALUES (?, ?, 0, 0, 0, 1000, ?)'
    ).run(id, 'bronze', 'Account created');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  unlockAchievement(id, 'first_step', 'Sworn Challenger', 'Entered the Sovereign arena.', 'shield');
  return getPlayerProfile(id, true)!;
}

export function authenticateUser(email: string, password: string): PlayerProfile | null {
  const db = getDb();
  const row = db
    .prepare('SELECT id, password_hash, is_ai, is_banned FROM users WHERE LOWER(email) = LOWER(?)')
    .get(email) as { id: string; password_hash: string; is_ai: number; is_banned: number } | undefined;

  if (!row || row.is_ai || row.is_banned) return null;
  if (!verifyPassword(password, row.password_hash)) return null;
  touchLastSeen(row.id);
  return getPlayerProfile(row.id, true);
}

export function touchLastSeen(userId: string): void {
  const db = getDb();
  db.prepare("UPDATE player_profiles SET last_seen_at = datetime('now') WHERE user_id = ?").run(userId);
}

export function getPlayerSummary(userId: string, onlineSet?: Set<string>): PlayerSummary | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.is_ai, p.player_code, p.username, p.avatar_id, p.active_theme_id,
              p.wins, p.losses, p.draws,
              r.rank_id, r.rank_points, r.peak_points,
              m.mmr
       FROM users u
       JOIN player_profiles p ON p.user_id = u.id
       LEFT JOIN rankings r ON r.user_id = u.id AND r.season_code = ?
       LEFT JOIN matchmaking_ratings m ON m.user_id = u.id
       WHERE u.id = ?`
    )
    .get(CURRENT_SEASON, userId) as Record<string, any> | undefined;

  if (!row) return null;
  const aiMeta = row.is_ai ? AI_PROFILES.find((a) => a.id === row.id) : undefined;
  return {
    id: row.id,
    playerCode: row.player_code,
    username: row.username,
    avatarId: row.avatar_id,
    rankId: (row.rank_id || 'bronze') as RankId,
    rankPoints: Number(row.rank_points ?? 0),
    peakPoints: Number(row.peak_points ?? 0),
    mmr: Number(row.mmr ?? 1000),
    activeThemeId: (row.active_theme_id || 'bronze') as RankId,
    isAi: Boolean(row.is_ai),
    aiTitle: aiMeta?.title,
    online: onlineSet ? onlineSet.has(row.id) : false,
    wins: Number(row.wins ?? 0),
    losses: Number(row.losses ?? 0),
    draws: Number(row.draws ?? 0),
  };
}

export function getPlayerProfile(userId: string, includePrivate = false): PlayerProfile | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.is_ai, u.created_at,
              p.player_code, p.username, p.avatar_id, p.active_theme_id, p.favourite_time_control,
              p.total_matches, p.wins, p.losses, p.draws, p.current_streak, p.best_streak,
              p.puzzle_xp, p.puzzle_streak, p.best_puzzle_streak,
              r.rank_id, r.rank_points, r.peak_points,
              m.mmr
       FROM users u
       JOIN player_profiles p ON p.user_id = u.id
       LEFT JOIN rankings r ON r.user_id = u.id AND r.season_code = ?
       LEFT JOIN matchmaking_ratings m ON m.user_id = u.id
       WHERE u.id = ?`
    )
    .get(CURRENT_SEASON, userId) as Record<string, any> | undefined;

  if (!row) return null;

  const totalMatches = Number(row.total_matches ?? 0);
  const wins = Number(row.wins ?? 0);
  const losses = Number(row.losses ?? 0);
  const draws = Number(row.draws ?? 0);
  const winRate = totalMatches > 0 ? Math.round((wins / totalMatches) * 1000) / 10 : 0;

  const unlockedRows = db
    .prepare('SELECT theme_id FROM unlocked_themes WHERE user_id = ?')
    .all(userId) as { theme_id: RankId }[];
  const unlockedThemes = unlockedRows.map((u) => u.theme_id);
  if (!unlockedThemes.includes('bronze')) unlockedThemes.unshift('bronze');

  const achRows = db
    .prepare(
      'SELECT id, code, title, description, icon, unlocked_at FROM achievements WHERE user_id = ? ORDER BY unlocked_at DESC'
    )
    .all(userId) as any[];
  const achievements: AchievementDto[] = achRows.map((a) => ({
    id: a.id,
    code: a.code,
    title: a.title,
    description: a.description,
    icon: a.icon,
    unlockedAt: a.unlocked_at,
  }));

  const histRows = db
    .prepare(
      'SELECT rank_id, points_after, delta, mmr_after, reason, created_at FROM rank_history WHERE user_id = ? ORDER BY id DESC LIMIT 30'
    )
    .all(userId) as any[];
  const rankHistory: RankHistoryPoint[] = histRows
    .map((h) => ({
      rankId: h.rank_id as RankId,
      points: Number(h.points_after),
      delta: Number(h.delta),
      mmr: Number(h.mmr_after),
      reason: h.reason,
      createdAt: h.created_at,
    }))
    .reverse();

  return {
    id: row.id,
    email: includePrivate ? row.email : undefined,
    playerCode: row.player_code,
    username: row.username,
    avatarId: row.avatar_id,
    rankId: (row.rank_id || 'bronze') as RankId,
    rankPoints: Number(row.rank_points ?? 0),
    peakPoints: Number(row.peak_points ?? 0),
    mmr: Number(row.mmr ?? 1000),
    activeThemeId: (row.active_theme_id || 'bronze') as RankId,
    isAi: Boolean(row.is_ai),
    totalMatches,
    wins,
    losses,
    draws,
    winRate,
    currentStreak: Number(row.current_streak ?? 0),
    bestStreak: Number(row.best_streak ?? 0),
    favouriteTimeControl: row.favourite_time_control || '3+2',
    puzzleXp: Number(row.puzzle_xp ?? 0),
    puzzleStreak: Number(row.puzzle_streak ?? 0),
    bestPuzzleStreak: Number(row.best_puzzle_streak ?? 0),
    unlockedThemes,
    achievements,
    rankHistory,
    createdAt: row.created_at,
  };
}

export function updateProfileAppearance(
  userId: string,
  updates: { avatarId?: string; activeThemeId?: RankId; favouriteTimeControl?: string }
): PlayerProfile {
  const db = getDb();
  if (updates.avatarId) {
    db.prepare("UPDATE player_profiles SET avatar_id = ?, updated_at = datetime('now') WHERE user_id = ?").run(
      updates.avatarId,
      userId
    );
  }
  if (updates.favouriteTimeControl) {
    db.prepare(
      "UPDATE player_profiles SET favourite_time_control = ?, updated_at = datetime('now') WHERE user_id = ?"
    ).run(updates.favouriteTimeControl, userId);
  }
  if (updates.activeThemeId) {
    const owned = db
      .prepare('SELECT 1 FROM unlocked_themes WHERE user_id = ? AND theme_id = ?')
      .get(userId, updates.activeThemeId);
    if (!owned && updates.activeThemeId !== 'bronze') {
      throw new Error('This theme is locked. Reach the corresponding rank to permanently unlock it.');
    }
    db.prepare("UPDATE player_profiles SET active_theme_id = ?, updated_at = datetime('now') WHERE user_id = ?").run(
      updates.activeThemeId,
      userId
    );
  }
  return getPlayerProfile(userId, true)!;
}

export function getPlayerSettings(userId: string): PlayerSettings {
  const db = getDb();
  const row = db
    .prepare('SELECT settings_json FROM player_settings WHERE user_id = ?')
    .get(userId) as { settings_json: string } | undefined;
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(row.settings_json) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function savePlayerSettings(userId: string, patch: Partial<PlayerSettings>): PlayerSettings {
  const db = getDb();
  const merged = { ...getPlayerSettings(userId), ...patch };
  db.prepare(
    `INSERT INTO player_settings (user_id, settings_json, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = datetime('now')`
  ).run(userId, JSON.stringify(merged));
  return merged;
}

export function unlockAchievement(
  userId: string,
  code: string,
  title: string,
  description: string,
  icon: string
): boolean {
  const db = getDb();
  const result = db
    .prepare(
      'INSERT OR IGNORE INTO achievements (id, user_id, code, title, description, icon) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(crypto.randomUUID(), userId, code, title, description, icon);
  return Number(result.changes) > 0;
}

// ─── MATCH PERSISTENCE & TRANSACTIONAL RANKING ────────────────────────────────

export function createMatchRecord(game: ActiveGameState): void {
  const db = getDb();
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO matches (id, room_code, mode, status, time_control_id, initial_ms, increment_ms, is_rated, live_feedback_enabled, started_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      game.id,
      game.roomCode,
      game.mode,
      game.status,
      game.timeControlId,
      game.initialMs,
      game.incrementMs,
      game.isRated ? 1 : 0,
      game.liveFeedbackEnabled ? 1 : 0,
      game.startedAt
    );

    const wRank = db
      .prepare('SELECT rank_points FROM rankings WHERE user_id = ? AND season_code = ?')
      .get(game.white.id, CURRENT_SEASON) as { rank_points: number } | undefined;
    const bRank = db
      .prepare('SELECT rank_points FROM rankings WHERE user_id = ? AND season_code = ?')
      .get(game.black.id, CURRENT_SEASON) as { rank_points: number } | undefined;
    const wMmr = db
      .prepare('SELECT mmr FROM matchmaking_ratings WHERE user_id = ?')
      .get(game.white.id) as { mmr: number } | undefined;
    const bMmr = db
      .prepare('SELECT mmr FROM matchmaking_ratings WHERE user_id = ?')
      .get(game.black.id) as { mmr: number } | undefined;

    const insertPart = db.prepare(
      `INSERT INTO match_participants (match_id, user_id, color, points_before, mmr_before)
       VALUES (?, ?, ?, ?, ?)`
    );
    insertPart.run(game.id, game.white.id, 'w', Number(wRank?.rank_points ?? 0), Number(wMmr?.mmr ?? 1000));
    insertPart.run(game.id, game.black.id, 'b', Number(bRank?.rank_points ?? 0), Number(bMmr?.mmr ?? 1000));
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function recordMove(matchId: string, move: MoveRecord): void {
  const db = getDb();
  db.prepare(
    `INSERT OR IGNORE INTO moves (match_id, ply, color, san, uci, from_sq, to_sq, captured, promotion, flags, fen_after, clock_ms, played_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    matchId,
    move.ply,
    move.color,
    move.san,
    move.uci,
    move.from,
    move.to,
    move.captured ?? null,
    move.promotion ?? null,
    move.flags ?? null,
    move.fenAfter,
    Math.max(0, Math.round(move.clockMs)),
    move.playedAt
  );
}

export function recordMoveEvaluation(
  matchId: string,
  ownerUserId: string,
  ev: PrivateMoveEvaluation
): void {
  const db = getDb();
  db.prepare(
    `INSERT OR REPLACE INTO move_evaluations
      (match_id, ply, owner_user_id, color, classification, eval_before_cp, eval_after_cp, cp_loss,
       best_move_uci, best_move_san, explanation, sacrifice_type, accuracy, is_private)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    matchId,
    ev.ply,
    ownerUserId,
    ev.color,
    ev.classification,
    Math.round(ev.evalBeforeCp),
    Math.round(ev.evalAfterCp),
    Math.round(ev.cpLoss),
    ev.bestMoveUci,
    ev.bestMoveSan,
    ev.explanation,
    ev.sacrificeType,
    ev.accuracy,
    ev.isPrivate ? 1 : 0
  );
}

export interface FinalizeMatchResult {
  whitePointsDelta: number;
  blackPointsDelta: number;
  whiteMmrDelta: number;
  blackMmrDelta: number;
  whitePromotion: RankPromotionEvent | null;
  blackPromotion: RankPromotionEvent | null;
}

/**
 * Idempotent, transactional match finalization.
 * Strictly guards against duplicate result processing, prevents AI matches from modifying ranked points,
 * applies Win +8 / Loss -7 / Draw 0, updates separate hidden MMR, promotes/demotes ranks,
 * and permanently unlocks newly reached rank themes!
 */
export function finalizeMatch(
  game: ActiveGameState,
  winnerColor: PlayerColor | 'draw',
  reason: GameResultReason,
  pgn: string
): FinalizeMatchResult {
  const db = getDb();
  const endedAt = new Date().toISOString();
  const durationSeconds = Math.max(
    1,
    Math.round((Date.parse(endedAt) - Date.parse(game.startedAt)) / 1000)
  );
  const winnerId =
    winnerColor === 'w' ? game.white.id : winnerColor === 'b' ? game.black.id : null;

  const result: FinalizeMatchResult = {
    whitePointsDelta: 0,
    blackPointsDelta: 0,
    whiteMmrDelta: 0,
    blackMmrDelta: 0,
    whitePromotion: null,
    blackPromotion: null,
  };

  db.exec('BEGIN');
  try {
    const existing = db
      .prepare('SELECT result_processed FROM matches WHERE id = ?')
      .get(game.id) as { result_processed: number } | undefined;

    if (!existing || existing.result_processed === 1) {
      db.exec('ROLLBACK');
      return result;
    }

    db.prepare(
      `UPDATE matches
       SET status = 'completed', final_fen = ?, pgn = ?, winner_id = ?, winner_color = ?,
           result_reason = ?, result_processed = 1, ended_at = ?
       WHERE id = ?`
    ).run(game.fen, pgn, winnerId, winnerColor, reason, endedAt, game.id);

    // Strictly forbid AI matches or non-rated matches from affecting ranked competitive points
    const isTrulyRanked =
      game.isRated && game.mode === 'ranked' && !game.white.isAi && !game.black.isAi;

    const whiteOutcome: 'win' | 'loss' | 'draw' =
      winnerColor === 'draw' ? 'draw' : winnerColor === 'w' ? 'win' : 'loss';
    const blackOutcome: 'win' | 'loss' | 'draw' =
      winnerColor === 'draw' ? 'draw' : winnerColor === 'b' ? 'win' : 'loss';

    const sides: Array<{
      player: PlayerSummary;
      opponent: PlayerSummary;
      color: PlayerColor;
      outcome: 'win' | 'loss' | 'draw';
    }> = [
      { player: game.white, opponent: game.black, color: 'w', outcome: whiteOutcome },
      { player: game.black, opponent: game.white, color: 'b', outcome: blackOutcome },
    ];

    // Fetch current ratings before mutating so MMR uses symmetric pre-game ratings
    const wMmrRow = db
      .prepare('SELECT mmr, rated_games FROM matchmaking_ratings WHERE user_id = ?')
      .get(game.white.id) as { mmr: number; rated_games: number } | undefined;
    const bMmrRow = db
      .prepare('SELECT mmr, rated_games FROM matchmaking_ratings WHERE user_id = ?')
      .get(game.black.id) as { mmr: number; rated_games: number } | undefined;

    const preMmr: Record<PlayerColor, { mmr: number; games: number }> = {
      w: { mmr: Number(wMmrRow?.mmr ?? 1000), games: Number(wMmrRow?.rated_games ?? 0) },
      b: { mmr: Number(bMmrRow?.mmr ?? 1000), games: Number(bMmrRow?.rated_games ?? 0) },
    };

    for (const side of sides) {
      if (side.player.isAi) continue;

      const oppColor: PlayerColor = side.color === 'w' ? 'b' : 'w';
      const evalStats = computeSideEvalStats(db, game.id, side.color);

      let pointsDelta = 0;
      let mmrDelta = 0;

      const rankRow = db
        .prepare('SELECT rank_id, rank_points, peak_points FROM rankings WHERE user_id = ? AND season_code = ?')
        .get(side.player.id, CURRENT_SEASON) as
        | { rank_id: RankId; rank_points: number; peak_points: number }
        | undefined;

      const oldPoints = Number(rankRow?.rank_points ?? 0);
      const oldPeak = Number(rankRow?.peak_points ?? 0);
      const oldRank = getRankByPoints(oldPoints);

      if (isTrulyRanked) {
        pointsDelta = computePointDelta(side.outcome);
        const newPoints = Math.max(0, oldPoints + pointsDelta);
        const actualPointsDelta = newPoints - oldPoints;
        const newPeak = Math.max(oldPeak, newPoints);
        const newRank = getRankByPoints(newPoints);

        const score: 1 | 0.5 | 0 =
          side.outcome === 'win' ? 1 : side.outcome === 'draw' ? 0.5 : 0;
        const newMmr = computeNewMmr(
          preMmr[side.color].mmr,
          preMmr[oppColor].mmr,
          score,
          preMmr[side.color].games
        );
        mmrDelta = newMmr - preMmr[side.color].mmr;

        db.prepare(
          `UPDATE rankings SET rank_id = ?, rank_points = ?, peak_points = ?, updated_at = datetime('now')
           WHERE user_id = ? AND season_code = ?`
        ).run(newRank.id, newPoints, newPeak, side.player.id, CURRENT_SEASON);

        db.prepare(
          `UPDATE matchmaking_ratings SET mmr = ?, rated_games = rated_games + 1, updated_at = datetime('now')
           WHERE user_id = ?`
        ).run(newMmr, side.player.id);

        db.prepare(
          `INSERT INTO rank_history (user_id, match_id, rank_id, points_before, points_after, delta, mmr_after, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          side.player.id,
          game.id,
          newRank.id,
          oldPoints,
          newPoints,
          actualPointsDelta,
          newMmr,
          `Ranked ${side.outcome} (${reason})`
        );

        // Permanently unlock all themes up to peak points (never revoked on demotion)
        let newlyUnlockedThemeId: RankId | null = null;
        for (const rId of getUnlockedRankIdsForPeak(newPeak)) {
          const ins = db
            .prepare('INSERT OR IGNORE INTO unlocked_themes (user_id, theme_id) VALUES (?, ?)')
            .run(side.player.id, rId);
          if (Number(ins.changes) > 0 && rId === newRank.id) {
            newlyUnlockedThemeId = rId;
          }
        }

        if (newRank.order > oldRank.order) {
          const promo: RankPromotionEvent = {
            oldRankId: oldRank.id,
            newRankId: newRank.id,
            oldPoints,
            newPoints,
            newlyUnlockedThemeId,
          };
          if (side.color === 'w') result.whitePromotion = promo;
          else result.blackPromotion = promo;

          db.prepare(
            'INSERT OR IGNORE INTO achievements (id, user_id, code, title, description, icon) VALUES (?, ?, ?, ?, ?, ?)'
          ).run(
            crypto.randomUUID(),
            side.player.id,
            `rank_${newRank.id}`,
            `${newRank.name} Ascendant`,
            `Reached ${newRank.name} rank and unlocked ${newRank.themeName}.`,
            'trophy'
          );
        }

        pointsDelta = actualPointsDelta;
        if (side.color === 'w') {
          result.whitePointsDelta = pointsDelta;
          result.whiteMmrDelta = mmrDelta;
        } else {
          result.blackPointsDelta = pointsDelta;
          result.blackMmrDelta = mmrDelta;
        }
      }

      // Update player stats (wins/losses/draws/streaks)
      const prof = db
        .prepare('SELECT current_streak, best_streak, wins FROM player_profiles WHERE user_id = ?')
        .get(side.player.id) as { current_streak: number; best_streak: number; wins: number };
      const newStreak = side.outcome === 'win' ? Number(prof.current_streak) + 1 : 0;
      const newBest = Math.max(Number(prof.best_streak), newStreak);

      db.prepare(
        `UPDATE player_profiles
         SET total_matches = total_matches + 1,
             wins = wins + ?,
             losses = losses + ?,
             draws = draws + ?,
             current_streak = ?,
             best_streak = ?,
             favourite_time_control = ?,
             updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(
        side.outcome === 'win' ? 1 : 0,
        side.outcome === 'loss' ? 1 : 0,
        side.outcome === 'draw' ? 1 : 0,
        newStreak,
        newBest,
        game.timeControlId,
        side.player.id
      );

      db.prepare(
        `UPDATE match_participants
         SET result = ?, points_delta = ?, mmr_delta = ?, accuracy = ?,
             brilliant_count = ?, best_count = ?, mistake_count = ?, blunder_count = ?, sacrifice_count = ?
         WHERE match_id = ? AND user_id = ?`
      ).run(
        side.outcome,
        pointsDelta,
        mmrDelta,
        evalStats.accuracy,
        evalStats.brilliant,
        evalStats.best,
        evalStats.mistake,
        evalStats.blunder,
        evalStats.sacrifices,
        game.id,
        side.player.id
      );

      db.prepare(
        `INSERT OR REPLACE INTO match_history
          (match_id, user_id, opponent_id, mode, time_control_id, player_color, result, reason,
           points_delta, mmr_delta, moves_count, accuracy, brilliant_count, blunder_count, sacrifice_count, duration_seconds, ended_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        game.id,
        side.player.id,
        side.opponent.id,
        game.mode,
        game.timeControlId,
        side.color,
        side.outcome,
        reason,
        pointsDelta,
        mmrDelta,
        game.moves.length,
        evalStats.accuracy,
        evalStats.brilliant,
        evalStats.blunder,
        evalStats.sacrifices,
        durationSeconds,
        endedAt
      );

      // Achievements
      if (side.outcome === 'win' && Number(prof.wins) === 0) {
        db.prepare(
          'INSERT OR IGNORE INTO achievements (id, user_id, code, title, description, icon) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(
          crypto.randomUUID(),
          side.player.id,
          'first_victory',
          'First Blood',
          'Claimed your first victory in Sovereign Chess.',
          'award'
        );
      }
      if (evalStats.brilliant > 0) {
        db.prepare(
          'INSERT OR IGNORE INTO achievements (id, user_id, code, title, description, icon) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(
          crypto.randomUUID(),
          side.player.id,
          'brilliant_mind',
          'Mastermind',
          'Played a Brilliant (!!) move verified by Stockfish.',
          'sparkles'
        );
      }
      if (evalStats.sacrifices > 0) {
        db.prepare(
          'INSERT OR IGNORE INTO achievements (id, user_id, code, title, description, icon) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(
          crypto.randomUUID(),
          side.player.id,
          'tactician_sacrifice',
          'Bold Offering',
          'Executed an intentional piece sacrifice detected by the engine.',
          'flame'
        );
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return result;
}

function computeSideEvalStats(
  db: DatabaseSync,
  matchId: string,
  color: PlayerColor
): PlayerAnalysisStats {
  const rows = db
    .prepare('SELECT classification, sacrifice_type, accuracy FROM move_evaluations WHERE match_id = ? AND color = ?')
    .all(matchId, color) as { classification: string; sacrifice_type: string | null; accuracy: number }[];

  const stats: PlayerAnalysisStats = {
    accuracy: 0,
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    forced: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    missed_win: 0,
    blunder: 0,
    sacrifices: 0,
  };
  if (rows.length === 0) return stats;

  let accSum = 0;
  for (const r of rows) {
    accSum += Number(r.accuracy ?? 0);
    if (r.classification in stats) {
      (stats as any)[r.classification] += 1;
    }
    if (r.sacrifice_type) stats.sacrifices += 1;
  }
  stats.accuracy = Math.round((accSum / rows.length) * 10) / 10;
  return stats;
}

export function getMatchHistory(userId: string, limit = 40): MatchHistoryItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT mh.*, p.player_code, p.username, p.avatar_id, p.active_theme_id, u.is_ai,
              r.rank_id, r.rank_points, r.peak_points, m.mmr
       FROM match_history mh
       LEFT JOIN users u ON u.id = mh.opponent_id
       LEFT JOIN player_profiles p ON p.user_id = mh.opponent_id
       LEFT JOIN rankings r ON r.user_id = mh.opponent_id AND r.season_code = ?
       LEFT JOIN matchmaking_ratings m ON m.user_id = mh.opponent_id
       WHERE mh.user_id = ?
       ORDER BY mh.ended_at DESC
       LIMIT ?`
    )
    .all(CURRENT_SEASON, userId, limit) as any[];

  return rows.map((r) => ({
    id: r.match_id,
    mode: r.mode as GameMode,
    timeControlId: r.time_control_id,
    playerColor: r.player_color as PlayerColor,
    result: r.result as 'win' | 'loss' | 'draw',
    reason: r.reason as GameResultReason | null,
    pointsDelta: Number(r.points_delta ?? 0),
    mmrDelta: Number(r.mmr_delta ?? 0),
    movesCount: Number(r.moves_count ?? 0),
    accuracy: r.accuracy === null ? null : Number(r.accuracy),
    brilliantCount: Number(r.brilliant_count ?? 0),
    blunderCount: Number(r.blunder_count ?? 0),
    sacrificeCount: Number(r.sacrifice_count ?? 0),
    durationSeconds: Number(r.duration_seconds ?? 0),
    endedAt: r.ended_at,
    opponent: {
      id: r.opponent_id || 'unknown',
      playerCode: r.player_code || 'UNKNOWN',
      username: r.username || 'Former Player',
      avatarId: r.avatar_id || 'crown',
      rankId: (r.rank_id || 'bronze') as RankId,
      rankPoints: Number(r.rank_points ?? 0),
      peakPoints: Number(r.peak_points ?? 0),
      mmr: Number(r.mmr ?? 1000),
      activeThemeId: (r.active_theme_id || 'bronze') as RankId,
      isAi: Boolean(r.is_ai),
    },
  }));
}

/**
 * Returns game analysis enforcing strict private move feedback during live games.
 * After a match ends, evaluations are accessible to participants (respecting opponent privacy setting).
 */
export function getGameAnalysis(matchId: string, viewerUserId: string): GameAnalysisSummary | null {
  const db = getDb();
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as any;
  if (!match) return null;

  const parts = db
    .prepare('SELECT user_id, color FROM match_participants WHERE match_id = ?')
    .all(matchId) as { user_id: string; color: PlayerColor }[];

  const whitePart = parts.find((p) => p.color === 'w');
  const blackPart = parts.find((p) => p.color === 'b');
  if (!whitePart || !blackPart) return null;

  const white = getPlayerSummary(whitePart.user_id);
  const black = getPlayerSummary(blackPart.user_id);
  if (!white || !black) return null;

  const viewerColor: PlayerColor | null =
    viewerUserId === white.id ? 'w' : viewerUserId === black.id ? 'b' : null;
  const isCompleted = match.status === 'completed';

  // Determine opponent sharing preference post-game
  const oppUserId = viewerColor === 'w' ? black.id : viewerColor === 'b' ? white.id : null;
  const oppSharesAnalysis =
    !oppUserId ||
    (viewerColor === 'w' ? black.isAi : white.isAi) ||
    getPlayerSettings(oppUserId).sharePostGameAnalysis;

  const moveRows = db
    .prepare('SELECT * FROM moves WHERE match_id = ? ORDER BY ply ASC')
    .all(matchId) as any[];
  const evalRows = db
    .prepare('SELECT * FROM move_evaluations WHERE match_id = ? ORDER BY ply ASC')
    .all(matchId) as any[];

  const evalByPly = new Map<number, any>();
  for (const e of evalRows) {
    // STRICT PRIVACY CHECK: During active play, ONLY return own evaluations.
    // Post-game, return own evaluations + opponent's only if opponent allows sharing.
    const isOwn = e.owner_user_id === viewerUserId;
    if (isOwn || (isCompleted && oppSharesAnalysis)) {
      evalByPly.set(Number(e.ply), e);
    }
  }

  const moves: MoveRecord[] = moveRows.map((m) => {
    const ev = evalByPly.get(Number(m.ply));
    return {
      ply: Number(m.ply),
      san: m.san,
      uci: m.uci,
      from: m.from_sq,
      to: m.to_sq,
      color: m.color as PlayerColor,
      fenAfter: m.fen_after,
      captured: m.captured || undefined,
      promotion: m.promotion || undefined,
      flags: m.flags || undefined,
      clockMs: Number(m.clock_ms),
      playedAt: m.played_at,
      evaluation: ev
        ? {
            ply: Number(ev.ply),
            san: m.san,
            uci: m.uci,
            color: ev.color as PlayerColor,
            classification: ev.classification,
            evalBeforeCp: Number(ev.eval_before_cp),
            evalAfterCp: Number(ev.eval_after_cp),
            cpLoss: Number(ev.cp_loss),
            bestMoveUci: ev.best_move_uci,
            bestMoveSan: ev.best_move_san,
            explanation: ev.explanation,
            sacrificeType: ev.sacrifice_type,
            accuracy: Number(ev.accuracy),
            isPrivate: Boolean(ev.is_private),
          }
        : undefined,
    };
  });

  const durationSeconds = match.ended_at
    ? Math.max(1, Math.round((Date.parse(match.ended_at) - Date.parse(match.started_at)) / 1000))
    : 0;

  return {
    gameId: match.id,
    mode: match.mode as GameMode,
    timeControlId: match.time_control_id,
    white,
    black,
    winnerColor: match.winner_color as PlayerColor | 'draw' | null,
    resultReason: match.result_reason as GameResultReason | null,
    startedAt: match.started_at,
    endedAt: match.ended_at,
    durationSeconds,
    moves,
    whiteStats: computeSideEvalStats(db, matchId, 'w'),
    blackStats: computeSideEvalStats(db, matchId, 'b'),
    viewerColor,
  };
}

// ─── LEADERBOARDS ─────────────────────────────────────────────────────────────

export function getGlobalLeaderboard(limit = 50, onlineSet?: Set<string>): PlayerSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id
       FROM users u
       JOIN rankings r ON r.user_id = u.id AND r.season_code = ?
       WHERE u.is_ai = 0 AND u.is_banned = 0
       ORDER BY r.rank_points DESC, u.created_at ASC
       LIMIT ?`
    )
    .all(CURRENT_SEASON, limit) as { id: string }[];
  return rows.map((r) => getPlayerSummary(r.id, onlineSet)).filter(Boolean) as PlayerSummary[];
}

export function getFriendsLeaderboard(userId: string, onlineSet?: Set<string>): PlayerSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id
       FROM users u
       JOIN rankings r ON r.user_id = u.id AND r.season_code = ?
       WHERE u.is_ai = 0 AND (
         u.id = ? OR u.id IN (SELECT friend_id FROM friends WHERE user_id = ?)
       )
       ORDER BY r.rank_points DESC`
    )
    .all(CURRENT_SEASON, userId, userId) as { id: string }[];
  return rows.map((r) => getPlayerSummary(r.id, onlineSet)).filter(Boolean) as PlayerSummary[];
}

export function getPuzzleLeaderboard(limit = 30): Array<PlayerSummary & { puzzleXp: number; puzzleStreak: number }> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id, p.puzzle_xp, p.puzzle_streak
       FROM users u
       JOIN player_profiles p ON p.user_id = u.id
       WHERE u.is_ai = 0 AND u.is_banned = 0
       ORDER BY p.puzzle_xp DESC, p.puzzle_streak DESC
       LIMIT ?`
    )
    .all(limit) as { id: string; puzzle_xp: number; puzzle_streak: number }[];

  return rows
    .map((r) => {
      const s = getPlayerSummary(r.id);
      if (!s) return null;
      return { ...s, puzzleXp: Number(r.puzzle_xp), puzzleStreak: Number(r.puzzle_streak) };
    })
    .filter(Boolean) as Array<PlayerSummary & { puzzleXp: number; puzzleStreak: number }>;
}

// ─── FRIENDS, SEARCH, REQUESTS, BLOCKS, REPORTS ───────────────────────────────

export function searchPlayers(query: string, viewerId: string, onlineSet?: Set<string>): PlayerSummary[] {
  const db = getDb();
  const like = `%${query.trim()}%`;
  const rows = db
    .prepare(
      `SELECT u.id
       FROM users u
       JOIN player_profiles p ON p.user_id = u.id
       WHERE u.is_ai = 0 AND u.id <> ?
         AND (p.username LIKE ? OR p.player_code LIKE ?)
         AND u.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?)
       LIMIT 20`
    )
    .all(viewerId, like, like, viewerId) as { id: string }[];
  return rows.map((r) => getPlayerSummary(r.id, onlineSet)).filter(Boolean) as PlayerSummary[];
}

export function getFriendsList(
  userId: string,
  onlineSet: Set<string>,
  inGameSet: Set<string>
): FriendItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT f.friend_id, f.created_at, p.player_code, p.username, p.avatar_id,
              r.rank_id, r.rank_points
       FROM friends f
       JOIN player_profiles p ON p.user_id = f.friend_id
       LEFT JOIN rankings r ON r.user_id = f.friend_id AND r.season_code = ?
       WHERE f.user_id = ?
       ORDER BY p.username ASC`
    )
    .all(CURRENT_SEASON, userId) as any[];
  return rows.map((r) => ({
    id: r.friend_id,
    playerCode: r.player_code,
    username: r.username,
    avatarId: r.avatar_id,
    rankId: (r.rank_id || 'bronze') as RankId,
    rankPoints: Number(r.rank_points ?? 0),
    online: onlineSet.has(r.friend_id),
    inGame: inGameSet.has(r.friend_id),
    since: r.created_at,
  }));
}

export function getFriendRequests(userId: string, onlineSet?: Set<string>): FriendRequestItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM friend_requests
       WHERE (receiver_id = ? OR sender_id = ?) AND status = 'pending'
       ORDER BY created_at DESC`
    )
    .all(userId, userId) as any[];

  return rows
    .map((r) => {
      const direction: 'incoming' | 'outgoing' = r.receiver_id === userId ? 'incoming' : 'outgoing';
      const otherId = direction === 'incoming' ? r.sender_id : r.receiver_id;
      const other = getPlayerSummary(otherId, onlineSet);
      if (!other) return null;
      return {
        id: r.id,
        direction,
        user: other,
        status: r.status,
        createdAt: r.created_at,
      };
    })
    .filter(Boolean) as FriendRequestItem[];
}

export function sendFriendRequest(senderId: string, receiverId: string): FriendRequestItem {
  const db = getDb();
  if (senderId === receiverId) throw new Error('You cannot add yourself.');
  const blocked = db
    .prepare('SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)')
    .get(senderId, receiverId, receiverId, senderId);
  if (blocked) throw new Error('Unable to send friend request to this user.');

  const alreadyFriends = db
    .prepare('SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?')
    .get(senderId, receiverId);
  if (alreadyFriends) throw new Error('You are already friends.');

  const existing = db
    .prepare(
      'SELECT id, status FROM friend_requests WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)'
    )
    .get(senderId, receiverId, receiverId, senderId) as { id: string; status: string } | undefined;

  if (existing && existing.status === 'pending') {
    throw new Error('A pending friend request already exists.');
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO friend_requests (id, sender_id, receiver_id, status) VALUES (?, ?, ?, 'pending')
     ON CONFLICT(sender_id, receiver_id) DO UPDATE SET status = 'pending', updated_at = datetime('now')`
  ).run(id, senderId, receiverId);

  return {
    id,
    direction: 'outgoing',
    user: getPlayerSummary(receiverId)!,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}

export function respondFriendRequest(
  userId: string,
  requestId: string,
  accept: boolean
): { senderId: string; accepted: boolean } {
  const db = getDb();
  const req = db
    .prepare("SELECT * FROM friend_requests WHERE id = ? AND receiver_id = ? AND status = 'pending'")
    .get(requestId, userId) as any;
  if (!req) throw new Error('Friend request not found.');

  db.exec('BEGIN');
  try {
    db.prepare("UPDATE friend_requests SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
      accept ? 'accepted' : 'rejected',
      requestId
    );
    if (accept) {
      db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(
        req.sender_id,
        req.receiver_id
      );
      db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(
        req.receiver_id,
        req.sender_id
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { senderId: req.sender_id, accepted: accept };
}

export function removeFriend(userId: string, friendId: string): void {
  const db = getDb();
  db.prepare('DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)').run(
    userId,
    friendId,
    friendId,
    userId
  );
}

export function blockUser(blockerId: string, blockedId: string): void {
  const db = getDb();
  removeFriend(blockerId, blockedId);
  db.prepare('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?, ?)').run(blockerId, blockedId);
}

export function reportUser(
  reporterId: string,
  reportedId: string,
  reason: string,
  details?: string,
  matchId?: string
): void {
  const db = getDb();
  db.prepare(
    'INSERT INTO reports (id, reporter_id, reported_id, match_id, reason, details) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), reporterId, reportedId, matchId ?? null, reason, details ?? null);
}

// ─── DAILY PUZZLES ────────────────────────────────────────────────────────────

export function getAllPuzzles(): PuzzleDefinition[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM daily_puzzles ORDER BY rating ASC').all() as any[];
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    theme: r.theme,
    difficulty: r.difficulty,
    rating: Number(r.rating),
    xpReward: Number(r.xp_reward),
    fen: r.fen,
    solutionUci: JSON.parse(r.solution_uci_json),
    hint: r.hint,
    explanation: r.explanation,
  }));
}

export function getDailyFeaturedPuzzle(): PuzzleDefinition & { dateKey: string } {
  const puzzles = getAllPuzzles();
  const today = new Date().toISOString().slice(0, 10);
  const hash = today.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 0);
  const picked = puzzles[Math.abs(hash) % puzzles.length];
  return { ...picked, dateKey: today };
}

export function recordPuzzleAttempt(
  userId: string,
  puzzleId: string,
  solved: boolean,
  hintsUsed: number,
  timeSeconds: number
): { xpAwarded: number; puzzleXp: number; puzzleStreak: number; bestPuzzleStreak: number } {
  const db = getDb();
  const puzzle = db.prepare('SELECT xp_reward FROM daily_puzzles WHERE id = ?').get(puzzleId) as
    | { xp_reward: number }
    | undefined;
  if (!puzzle) throw new Error('Puzzle not found.');

  const alreadySolved = db
    .prepare('SELECT 1 FROM puzzle_attempts WHERE user_id = ? AND puzzle_id = ? AND solved = 1')
    .get(userId, puzzleId);

  const xpAwarded =
    solved && !alreadySolved ? Math.max(5, Number(puzzle.xp_reward) - hintsUsed * 5) : 0;

  db.prepare(
    'INSERT INTO puzzle_attempts (user_id, puzzle_id, solved, hints_used, time_seconds, xp_awarded) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(userId, puzzleId, solved ? 1 : 0, hintsUsed, Math.max(0, Math.round(timeSeconds)), xpAwarded);

  const prof = db
    .prepare('SELECT puzzle_xp, puzzle_streak, best_puzzle_streak, last_puzzle_date FROM player_profiles WHERE user_id = ?')
    .get(userId) as any;

  const today = new Date().toISOString().slice(0, 10);
  let newStreak = Number(prof.puzzle_streak ?? 0);
  if (solved) {
    if (prof.last_puzzle_date !== today) {
      newStreak += 1;
    } else if (newStreak === 0) {
      newStreak = 1;
    }
  } else {
    newStreak = 0;
  }
  const newBest = Math.max(Number(prof.best_puzzle_streak ?? 0), newStreak);
  const newXp = Number(prof.puzzle_xp ?? 0) + xpAwarded;

  db.prepare(
    `UPDATE player_profiles
     SET puzzle_xp = ?, puzzle_streak = ?, best_puzzle_streak = ?, last_puzzle_date = ?, updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(newXp, newStreak, newBest, solved ? today : prof.last_puzzle_date, userId);

  if (solved) {
    unlockAchievement(userId, 'tactics_initiate', 'Tactical Eye', 'Solved a Sovereign daily puzzle.', 'compass');
  }

  return { xpAwarded, puzzleXp: newXp, puzzleStreak: newStreak, bestPuzzleStreak: newBest };
}

export function getPuzzleHistory(userId: string): Array<{
  puzzleId: string;
  title: string;
  theme: string;
  solved: boolean;
  hintsUsed: number;
  timeSeconds: number;
  xpAwarded: number;
  attemptedAt: string;
}> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT pa.*, dp.title, dp.theme
       FROM puzzle_attempts pa
       JOIN daily_puzzles dp ON dp.id = pa.puzzle_id
       WHERE pa.user_id = ?
       ORDER BY pa.attempted_at DESC
       LIMIT 30`
    )
    .all(userId) as any[];
  return rows.map((r) => ({
    puzzleId: r.puzzle_id,
    title: r.title,
    theme: r.theme,
    solved: Boolean(r.solved),
    hintsUsed: Number(r.hints_used),
    timeSeconds: Number(r.time_seconds),
    xpAwarded: Number(r.xp_awarded),
    attemptedAt: r.attempted_at,
  }));
}

export function getRankTiersMetadata() {
  return RANK_TIERS;
}
