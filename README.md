# SOVEREIGN — 3D Competitive Online Multiplayer Chess

A full-stack, server-authoritative 3D online multiplayer chess platform built with **React**, **TypeScript**, **Three.js / React Three Fiber**, **chess.js**, **Stockfish 16**, **Node.js / Express**, **Socket.IO**, and a **PostgreSQL-compatible relational schema** (running locally out of the box on persistent Node 22 SQLite).

## Highlights

- **Interactive 3D Chessboard & Sculpted Staunton Pieces**: Procedural `LatheGeometry` pieces, CanvasTexture materials across 8 distinct rank aesthetics, smooth eased arc animations, knight leaps, capture bursts, pulsing check spotlight, legal destination highlights, pawn promotion picker, board orientation for White & Black, OrbitControls, and camera presets (`classic`, `dramatic`, `top`).
- **Real Stockfish 16 UCI Engine**: Integrated directly on the backend for move classification (`Brilliant !!`, `Great !`, `Best ★`, `Excellent ✓`, `Good •`, `Inaccuracy ?!`, `Mistake ?`, `Blunder ??`), accuracy calculation, post-game analysis, and 8 clearly-labeled AI opponent tiers (Bronze through Grandmaster).
- **Strict Private Move Feedback**: Evaluations are owned by the mover and emitted **only** to that player's socket (`game:private_evaluation`). Opponents **never** receive private move classifications during live play. In ranked games, evaluations remain concealed until the match completes.
- **Intelligent Non-Pawn Sacrifice Detection**: Uses Stockfish centipawn evaluation before/after combined with capture-threat analysis to detect intentional **Knight, Bishop, Rook, and Queen sacrifices** (never pawns, never ordinary blunders), triggering distinct synthesized sound effects and visual banners.
- **Synthesized Web Audio Sound Engine**: Complete tactile soundscape including piece movement, capture, castling, promotion, check, checkmate, Brilliant, Blunder, distinct Knight/Bishop/Rook/Queen sacrifice sounds, Victory/Defeat, Rank Promotion fanfare, matchmaking pings, rematch chimes, and per-theme ambient soundscapes.
- **Competitive Ranking & Hidden MMR**: 8 ranks (`Bronze` 0–99, `Silver` 100–249, `Gold` 250–449, `Diamond` 450–699, `Heroic` 700–999, `Master` 1,000–1,399, `Elite Master` 1,400–1,799, `Grandmaster` 1,800+). Win **+8**, Loss **-7**, Draw **0**. Separate hidden Elo MMR for matchmaking. Transactional, idempotent result processing prevents duplicate point updates and forbids AI matches from altering ranked points.
- **8 Permanently Unlockable Rank Themes**: Ancient Kingdom, Frozen Empire, Royal Palace, Crystal World, Mystic Arena, Dark Obsidian, Cosmic Dimension, and Celestial Kingdom — complete with live 3D miniature previews and cinematic rank promotion transformation animations. Themes stay unlocked permanently even after demotion.
- **All 15 Screens**: Splash, Login/Register, Home Dashboard, Online Ranked Matchmaking, 3D Chess Game, Game Result, Game Analysis/Replay, AI Selection, Daily Puzzles (13 verified puzzles with separate XP & streaks), Friends & Private Rooms (unique room codes, live presence, invites, block, report), Player Profile, Rankings & Leaderboards (Global / Friends / Puzzle XP), Theme Selection, Match History, and Settings.

## Running Locally

```bash
cd /home/antigravity/sovereign-chess
npm install
npm run build
npm start        # Serves API + Socket.IO + built client on http://localhost:4000
```

For development with hot reload:

```bash
npm run dev      # Backend on :4000, Vite frontend on :5173 (proxied to :4000)
```

## Running the Automated End-to-End Test Suite

Tests real multi-user registration, JWT auth, private rooms, online ranked matchmaking, server-authoritative chess move validation, **strict private move evaluation isolation**, duplicate result prevention, AI exclusion from ranked points, friends, daily puzzles, and permanent theme unlocks:

```bash
npm run test:e2e
```

## One-Click Cloud Deployment

This repo includes a multi-stage [`Dockerfile`](Dockerfile) (Node.js 22 + **Stockfish 16**) and [`render.yaml`](render.yaml) blueprint:

- **Render**: [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/someshmaharana5-ops/sovereign-chess)
- **Railway**: Connect `someshmaharana5-ops/sovereign-chess` in Railway → it auto-detects the `Dockerfile` and exposes port `4000`. Set a `JWT_SECRET` environment variable (and optionally `DATABASE_URL` for PostgreSQL).

> Note: On free ephemeral containers, the built-in SQLite file resets on redeploy. Connect a PostgreSQL instance via `DATABASE_URL` (and run `server/src/db/schema.sql`) for permanent production storage.

## External Services & Production Configuration

Copy `.env.example` to `.env` when deploying to production:

- **PostgreSQL (`DATABASE_URL`)**: Run `server/src/db/schema.sql` against your PostgreSQL database (18 normalized tables with foreign keys, constraints, and indexes). By default with no `DATABASE_URL`, the server persists to `server/data/sovereign.db` via Node 22's built-in `node:sqlite`.
- **Firebase Authentication (`FIREBASE_*`)**: Optional external OAuth/Google sign-in provider. Local email/password authentication uses `crypto.scryptSync`, timing-safe password comparison, and signed JWT tokens out of the box.
- **Cloud Object Storage (`STORAGE_*`)**: Optional S3 / GCS / Cloudflare R2 bucket for custom uploaded avatars and external 3D asset packs.
- **Stockfish (`STOCKFISH_PATH`)**: Auto-detected from `/usr/games/stockfish` (Stockfish 16 is installed in this environment).
