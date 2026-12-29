import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Server } from 'socket.io';
import { getDb } from './db/database.js';
import { verifyToken, type AuthTokenPayload } from './auth/auth.js';
import { EngineService } from './engine/EngineService.js';
import { GameManager } from './game/GameManager.js';
import { createApiRouter } from './routes/api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// Initialize DB & seed AI profiles + verified puzzles
getDb();

const app = express();
const server = http.createServer(app);

app.use(
  helmet({
    contentSecurityPolicy: false, // Allows Vite/Three.js inline shaders & Web Audio
    crossOriginEmbedderPolicy: false,
  })
);
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '512kb' }));

// Rate limiting for anti-abuse
const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' },
});
app.use('/api', apiLimiter);

const authLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  message: { error: 'Too many authentication attempts. Try again shortly.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Socket.IO with JWT authentication
const io = new Server(server, {
  cors: {
    origin: true,
    credentials: true,
  },
  pingTimeout: 25_000,
  pingInterval: 10_000,
});

const engine = new EngineService();
const gameManager = new GameManager(io, engine);

// Mount REST API
app.use('/api', createApiRouter(gameManager, engine));

// Serve built frontend in production if present
const clientDistCandidates = [
  path.resolve(__dirname, '../../client/dist'),
  path.resolve(__dirname, '../../../../client/dist'),
  path.resolve(process.cwd(), 'client/dist'),
  path.resolve(process.cwd(), '../client/dist'),
];
const clientDist = clientDistCandidates.find((d) => fs.existsSync(d));
if (clientDist) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      res.status(404).end();
      return;
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Socket authentication middleware
io.use((socket, next) => {
  const token =
    (socket.handshake.auth?.token as string | undefined) ||
    (socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '');
  if (!token) {
    next(new Error('Authentication required'));
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    next(new Error('Invalid session token'));
    return;
  }
  (socket.data as { user: AuthTokenPayload }).user = payload;
  next();
});

io.on('connection', (socket) => {
  const user = (socket.data as { user: AuthTokenPayload }).user;
  gameManager.registerSocket(user.userId, socket);

  socket.on('matchmaking:join', (payload: { timeControlId?: string }) => {
    gameManager.joinQueue(user.userId, String(payload?.timeControlId || '3+2'));
  });

  socket.on('matchmaking:leave', () => {
    gameManager.leaveQueue(user.userId);
  });

  socket.on(
    'game:start_ai',
    (
      payload: {
        aiId?: string;
        timeControlId?: string;
        playerColor?: 'w' | 'b' | 'random';
        liveFeedbackEnabled?: boolean;
      },
      cb?: (resp: any) => void
    ) => {
      try {
        gameManager.leaveQueue(user.userId);
        const game = gameManager.startAiGame(user.userId, {
          aiId: payload?.aiId,
          timeControlId: payload?.timeControlId || '5+0',
          playerColor: payload?.playerColor || 'random',
          liveFeedbackEnabled: payload?.liveFeedbackEnabled !== false,
        });
        cb?.({ ok: true, game });
      } catch (err: any) {
        cb?.({ ok: false, error: err.message });
      }
    }
  );

  socket.on('game:join', (payload: { gameId?: string }, cb?: (resp: any) => void) => {
    if (!payload?.gameId) return cb?.({ ok: false, error: 'Missing gameId' });
    const game = gameManager.joinGameRoom(user.userId, payload.gameId, socket);
    if (!game) return cb?.({ ok: false, error: 'Game not found' });
    cb?.({ ok: true, game });
  });

  socket.on(
    'game:move',
    (
      payload: { gameId?: string; from?: string; to?: string; promotion?: string },
      cb?: (resp: any) => void
    ) => {
      if (!payload?.gameId || !payload?.from || !payload?.to) {
        cb?.({ ok: false, error: 'Invalid move payload.' });
        return;
      }
      const res = gameManager.handleMove(payload.gameId, user.userId, {
        from: payload.from,
        to: payload.to,
        promotion: payload.promotion,
      });
      cb?.(res);
    }
  );

  socket.on('game:resign', (payload: { gameId?: string }) => {
    if (payload?.gameId) gameManager.handleResign(payload.gameId, user.userId);
  });

  socket.on('game:offer_draw', (payload: { gameId?: string }) => {
    if (payload?.gameId) gameManager.handleDrawOffer(payload.gameId, user.userId);
  });

  socket.on('game:respond_draw', (payload: { gameId?: string; accept?: boolean }) => {
    if (payload?.gameId) gameManager.handleDrawResponse(payload.gameId, user.userId, Boolean(payload.accept));
  });

  socket.on('game:undo_ai', (payload: { gameId?: string }) => {
    if (payload?.gameId) gameManager.handleUndoAi(payload.gameId, user.userId);
  });

  socket.on('game:rematch_request', (payload: { gameId?: string }) => {
    if (payload?.gameId) gameManager.handleRematchRequest(payload.gameId, user.userId);
  });

  socket.on('game:rematch_decline', (payload: { gameId?: string }) => {
    if (payload?.gameId) gameManager.handleRematchDecline(payload.gameId, user.userId);
  });

  socket.on(
    'friend:invite_game',
    (payload: { friendId?: string; roomCode?: string; timeControlId?: string }) => {
      if (payload?.friendId && payload?.roomCode) {
        gameManager.inviteFriendToRoom(
          user.userId,
          payload.friendId,
          payload.roomCode,
          payload.timeControlId || '3+2'
        );
      }
    }
  );

  socket.on('disconnect', () => {
    gameManager.unregisterSocket(user.userId, socket.id);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`♔ SOVEREIGN Chess server running on http://localhost:${PORT} (CORS client: ${CLIENT_URL})`);
});

const shutdown = () => {
  gameManager.shutdown();
  engine.shutdown();
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
