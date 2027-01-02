-- SOVEREIGN 3D Competitive Chess — Production PostgreSQL Schema
-- All 17+ core tables with foreign keys, constraints, indexes, and timestamps.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users (Authentication credentials & account status)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  firebase_uid VARCHAR(128) UNIQUE,
  is_ai BOOLEAN NOT NULL DEFAULT FALSE,
  is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Player Profiles
CREATE TABLE IF NOT EXISTS player_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  player_code VARCHAR(16) NOT NULL UNIQUE,
  username VARCHAR(28) NOT NULL UNIQUE,
  avatar_id VARCHAR(32) NOT NULL DEFAULT 'crown',
  active_theme_id VARCHAR(24) NOT NULL DEFAULT 'bronze',
  favourite_time_control VARCHAR(12) NOT NULL DEFAULT '3+2',
  total_matches INTEGER NOT NULL DEFAULT 0 CHECK (total_matches >= 0),
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  draws INTEGER NOT NULL DEFAULT 0 CHECK (draws >= 0),
  current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  best_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_streak >= 0),
  puzzle_xp INTEGER NOT NULL DEFAULT 0 CHECK (puzzle_xp >= 0),
  puzzle_streak INTEGER NOT NULL DEFAULT 0 CHECK (puzzle_streak >= 0),
  best_puzzle_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_puzzle_streak >= 0),
  last_puzzle_date DATE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_profiles_username ON player_profiles (LOWER(username));
CREATE INDEX IF NOT EXISTS idx_profiles_player_code ON player_profiles (player_code);

-- 3. Rankings (Visible competitive rank points & season tracking)
CREATE TABLE IF NOT EXISTS rankings (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_code VARCHAR(16) NOT NULL DEFAULT 'S1-2026',
  rank_id VARCHAR(24) NOT NULL DEFAULT 'bronze',
  rank_points INTEGER NOT NULL DEFAULT 0 CHECK (rank_points >= 0),
  peak_points INTEGER NOT NULL DEFAULT 0 CHECK (peak_points >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, season_code)
);
CREATE INDEX IF NOT EXISTS idx_rankings_leaderboard ON rankings (season_code, rank_points DESC);

-- 4. Rank History (Audit log of every point change, promotion, demotion)
CREATE TABLE IF NOT EXISTS rank_history (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id UUID,
  rank_id VARCHAR(24) NOT NULL,
  points_before INTEGER NOT NULL,
  points_after INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  mmr_after INTEGER NOT NULL,
  reason VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rank_history_user ON rank_history (user_id, created_at DESC);

-- 5. Matchmaking Ratings (Hidden Elo MMR strictly separate from visible rank points)
CREATE TABLE IF NOT EXISTS matchmaking_ratings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mmr INTEGER NOT NULL DEFAULT 1000 CHECK (mmr >= 400),
  rd INTEGER NOT NULL DEFAULT 220,
  rated_games INTEGER NOT NULL DEFAULT 0 CHECK (rated_games >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mmr_rating ON matchmaking_ratings (mmr);

-- 6. Matches
CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(12) UNIQUE,
  mode VARCHAR(16) NOT NULL CHECK (mode IN ('ranked', 'friend', 'private', 'ai', 'local')),
  status VARCHAR(16) NOT NULL CHECK (status IN ('waiting', 'active', 'completed', 'aborted')),
  time_control_id VARCHAR(12) NOT NULL,
  initial_ms INTEGER NOT NULL,
  increment_ms INTEGER NOT NULL,
  is_rated BOOLEAN NOT NULL DEFAULT FALSE,
  live_feedback_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  initial_fen TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  final_fen TEXT,
  pgn TEXT,
  winner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  winner_color VARCHAR(8) CHECK (winner_color IN ('w', 'b', 'draw')),
  result_reason VARCHAR(32),
  result_processed BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_matches_status ON matches (status);
CREATE INDEX IF NOT EXISTS idx_matches_ended ON matches (ended_at DESC);

-- 7. Match Participants
CREATE TABLE IF NOT EXISTS match_participants (
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  color CHAR(1) NOT NULL CHECK (color IN ('w', 'b')),
  result VARCHAR(8) CHECK (result IN ('win', 'loss', 'draw')),
  points_before INTEGER NOT NULL DEFAULT 0,
  points_delta INTEGER NOT NULL DEFAULT 0,
  mmr_before INTEGER NOT NULL DEFAULT 1000,
  mmr_delta INTEGER NOT NULL DEFAULT 0,
  accuracy NUMERIC(5,2),
  brilliant_count INTEGER NOT NULL DEFAULT 0,
  best_count INTEGER NOT NULL DEFAULT 0,
  mistake_count INTEGER NOT NULL DEFAULT 0,
  blunder_count INTEGER NOT NULL DEFAULT 0,
  sacrifice_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (match_id, user_id),
  UNIQUE (match_id, color)
);
CREATE INDEX IF NOT EXISTS idx_participants_user ON match_participants (user_id);

-- 8. Moves
CREATE TABLE IF NOT EXISTS moves (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  ply INTEGER NOT NULL,
  color CHAR(1) NOT NULL CHECK (color IN ('w', 'b')),
  san VARCHAR(16) NOT NULL,
  uci VARCHAR(8) NOT NULL,
  from_sq CHAR(2) NOT NULL,
  to_sq CHAR(2) NOT NULL,
  captured CHAR(1),
  promotion CHAR(1),
  flags VARCHAR(8),
  fen_after TEXT NOT NULL,
  clock_ms INTEGER NOT NULL,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, ply)
);
CREATE INDEX IF NOT EXISTS idx_moves_match ON moves (match_id, ply ASC);

-- 9. Move Evaluations (Strictly owned by mover_user_id for private delivery)
CREATE TABLE IF NOT EXISTS move_evaluations (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  ply INTEGER NOT NULL,
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  color CHAR(1) NOT NULL CHECK (color IN ('w', 'b')),
  classification VARCHAR(20) NOT NULL CHECK (classification IN (
    'brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'miss', 'missed_win', 'blunder'
  )),
  eval_before_cp INTEGER NOT NULL,
  eval_after_cp INTEGER NOT NULL,
  cp_loss INTEGER NOT NULL,
  best_move_uci VARCHAR(8),
  best_move_san VARCHAR(16),
  explanation TEXT NOT NULL,
  sacrifice_type VARCHAR(24),
  accuracy NUMERIC(5,2) NOT NULL,
  is_private BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, ply)
);
CREATE INDEX IF NOT EXISTS idx_evals_owner ON move_evaluations (match_id, owner_user_id);

-- 10. Friends
CREATE TABLE IF NOT EXISTS friends (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, friend_id),
  CHECK (user_id <> friend_id)
);

-- 11. Friend Requests
CREATE TABLE IF NOT EXISTS friend_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (sender_id, receiver_id),
  CHECK (sender_id <> receiver_id)
);

-- 12. Daily Puzzles
CREATE TABLE IF NOT EXISTS daily_puzzles (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(100) NOT NULL,
  theme VARCHAR(32) NOT NULL,
  difficulty VARCHAR(16) NOT NULL,
  rating INTEGER NOT NULL,
  xp_reward INTEGER NOT NULL,
  fen TEXT NOT NULL,
  solution_uci_json TEXT NOT NULL,
  hint TEXT NOT NULL,
  explanation TEXT NOT NULL,
  featured_date DATE UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Puzzle Attempts
CREATE TABLE IF NOT EXISTS puzzle_attempts (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  puzzle_id VARCHAR(64) NOT NULL REFERENCES daily_puzzles(id) ON DELETE CASCADE,
  solved BOOLEAN NOT NULL,
  hints_used INTEGER NOT NULL DEFAULT 0,
  time_seconds INTEGER NOT NULL DEFAULT 0,
  xp_awarded INTEGER NOT NULL DEFAULT 0,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_user ON puzzle_attempts (user_id, attempted_at DESC);

-- 14. Unlocked Themes (Permanent ownership — never revoked on demotion)
CREATE TABLE IF NOT EXISTS unlocked_themes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  theme_id VARCHAR(24) NOT NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, theme_id)
);

-- 15. Player Settings
CREATE TABLE IF NOT EXISTS player_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Achievements
CREATE TABLE IF NOT EXISTS achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code VARCHAR(48) NOT NULL,
  title VARCHAR(80) NOT NULL,
  description TEXT NOT NULL,
  icon VARCHAR(32) NOT NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, code)
);

-- 17. Match History Denormalized Summary
CREATE TABLE IF NOT EXISTS match_history (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opponent_id UUID REFERENCES users(id) ON DELETE SET NULL,
  mode VARCHAR(16) NOT NULL,
  time_control_id VARCHAR(12) NOT NULL,
  player_color CHAR(1) NOT NULL,
  result VARCHAR(8) NOT NULL,
  reason VARCHAR(32),
  points_delta INTEGER NOT NULL DEFAULT 0,
  mmr_delta INTEGER NOT NULL DEFAULT 0,
  moves_count INTEGER NOT NULL DEFAULT 0,
  accuracy NUMERIC(5,2),
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  ended_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_match_history_user ON match_history (user_id, ended_at DESC);

-- 18. Reports and Blocks
CREATE TABLE IF NOT EXISTS blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id UUID REFERENCES matches(id) ON DELETE SET NULL,
  reason VARCHAR(64) NOT NULL,
  details TEXT,
  status VARCHAR(16) NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
