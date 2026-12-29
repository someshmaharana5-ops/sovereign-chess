import test from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const BASE = process.env.TEST_URL || 'http://127.0.0.1:4000';
const suffix = Date.now().toString(36).slice(-5);

async function api(path, token, opts = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const s = io(BASE, { auth: { token }, transports: ['websocket'] });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

function waitEvent(socket, event, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload) => {
      clearTimeout(t);
      resolve(payload);
    });
  });
}

test('Full End-to-End Sovereign 3D Chess Platform Verification', async (t) => {
  // 1. Health & Stockfish 16 check
  const health = await api('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.engine, 'Stockfish 16', 'Stockfish 16 should be active');

  // 2. Register two real human users
  const regA = await api('/auth/register', null, {
    method: 'POST',
    body: JSON.stringify({
      email: `alice_${suffix}@sovereign.test`,
      username: `Alice_${suffix}`,
      password: 'password123',
      avatarId: 'crown',
    }),
  });
  assert.equal(regA.status, 201);
  const tokenA = regA.data.token;
  const userA = regA.data.profile;
  assert.match(userA.playerCode, /^SOV-/);

  const regB = await api('/auth/register', null, {
    method: 'POST',
    body: JSON.stringify({
      email: `bob_${suffix}@sovereign.test`,
      username: `Bob_${suffix}`,
      password: 'password123',
      avatarId: 'knight',
    }),
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.data.token;
  const userB = regB.data.profile;

  const sockA = await connectSocket(tokenA);
  const sockB = await connectSocket(tokenB);
  t.after(() => {
    sockA.disconnect();
    sockB.disconnect();
  });

  // 3. Friends search, request & accept
  const searchRes = await api(`/players/search?q=${encodeURIComponent(userB.playerCode)}`, tokenA);
  assert.equal(searchRes.status, 200);
  assert.ok(searchRes.data.players.some((p) => p.id === userB.id));

  const reqRes = await api('/friends/request', tokenA, {
    method: 'POST',
    body: JSON.stringify({ userId: userB.id }),
  });
  assert.equal(reqRes.status, 201);

  const accRes = await api(`/friends/requests/${reqRes.data.request.id}/respond`, tokenB, {
    method: 'POST',
    body: JSON.stringify({ accept: true }),
  });
  assert.equal(accRes.status, 200);
  assert.equal(accRes.data.accepted, true);

  // 4. Private room with live private move feedback — VERIFY ZERO OPPONENT LEAK!
  const roomRes = await api('/rooms', tokenA, {
    method: 'POST',
    body: JSON.stringify({ timeControlId: '3+2', liveFeedbackEnabled: true, preferredColor: 'w' }),
  });
  assert.equal(roomRes.status, 201);
  const roomCode = roomRes.data.room.roomCode;

  const privStartedA = waitEvent(sockA, 'game:started');
  const privStartedB = waitEvent(sockB, 'game:started');
  await api('/rooms/join', tokenB, { method: 'POST', body: JSON.stringify({ roomCode }) });
  const privGame = await privStartedA;
  await privStartedB;

  const evalsReceivedByA = [];
  const evalsReceivedByB = [];
  sockA.on('game:private_evaluation', (p) => evalsReceivedByA.push(p.evaluation));
  sockB.on('game:private_evaluation', (p) => evalsReceivedByB.push(p.evaluation));

  // Verify illegal move is rejected by server
  const illegalResp = await new Promise((res) =>
    sockA.emit('game:move', { gameId: privGame.id, from: 'e2', to: 'e5' }, res)
  );
  assert.equal(illegalResp.ok, false);

  // White plays legal move e2->e4
  const moveA = await new Promise((res) =>
    sockA.emit('game:move', { gameId: privGame.id, from: 'e2', to: 'e4' }, res)
  );
  assert.equal(moveA.ok, true);

  // Wait for Stockfish to finish evaluating White's move
  await new Promise((r) => setTimeout(r, 1400));
  assert.ok(evalsReceivedByA.length >= 1, 'White must receive their own private evaluation');
  assert.equal(evalsReceivedByA[0].color, 'w');
  assert.equal(
    evalsReceivedByB.length,
    0,
    'PRIVACY VIOLATION: Black must NEVER receive White’s private evaluation!'
  );

  // Black plays e7->e5
  const moveB = await new Promise((res) =>
    sockB.emit('game:move', { gameId: privGame.id, from: 'e7', to: 'e5' }, res)
  );
  assert.equal(moveB.ok, true);
  await new Promise((r) => setTimeout(r, 1400));
  assert.ok(evalsReceivedByB.length >= 1, 'Black must receive their own private evaluation');
  assert.equal(evalsReceivedByB[0].color, 'b');
  assert.ok(
    evalsReceivedByA.every((e) => e.color === 'w'),
    'PRIVACY VIOLATION: White must NEVER receive Black’s private evaluation!'
  );

  // End private game via resignation (private game must NOT touch ranked points)
  const privEndA = waitEvent(sockA, 'game:ended');
  sockB.emit('game:resign', { gameId: privGame.id });
  const privEnded = await privEndA;
  assert.equal(privEnded.game.whitePointsDelta, 0);

  // 5. Real Online Ranked Matchmaking + Win (+8 pts) / Loss (-7 floored) + Hidden MMR
  const rStartA = waitEvent(sockA, 'game:started');
  const rStartB = waitEvent(sockB, 'game:started');
  sockA.emit('matchmaking:join', { timeControlId: '3+0' });
  sockB.emit('matchmaking:join', { timeControlId: '3+0' });
  const rankedGame = await rStartA;
  await rStartB;
  assert.equal(rankedGame.isRated, true);
  assert.equal(rankedGame.liveFeedbackEnabled, false, 'Ranked live play hides evals until post-game');

  // Resign from black side
  const blackSock = rankedGame.black.id === userB.id ? sockB : sockA;
  const winnerToken = rankedGame.white.id === userA.id ? tokenA : tokenB;
  const rEndA = waitEvent(sockA, 'game:ended');
  blackSock.emit('game:resign', { gameId: rankedGame.id });
  await rEndA;

  // Attempt duplicate resign (must be idempotent!)
  blackSock.emit('game:resign', { gameId: rankedGame.id });
  await new Promise((r) => setTimeout(r, 250));

  const winnerAfter = (await api('/auth/me', winnerToken)).data.profile;
  assert.equal(winnerAfter.rankPoints, 8, 'Ranked win must award exactly +8 points (no duplicates)');

  // 6. Post-game Stockfish Analysis works
  const analysisRes = await api(`/matches/${rankedGame.id}/analysis`, winnerToken);
  assert.equal(analysisRes.status, 200);
  assert.equal(analysisRes.data.analysis.gameId, rankedGame.id);

  // 7. AI Match NEVER modifies ranked points
  const aiStarted = waitEvent(sockA, 'game:started');
  sockA.emit('game:start_ai', { aiId: 'ai-bronze', timeControlId: '5+0', playerColor: 'w' });
  const aiGame = await aiStarted;
  assert.equal(aiGame.isRated, false);
  const aiEnded = waitEvent(sockA, 'game:ended');
  sockA.emit('game:resign', { gameId: aiGame.id });
  const aiOut = await aiEnded;
  assert.equal(aiOut.game.whitePointsDelta, 0);

  // 8. Daily puzzle XP is tracked separately from competitive rank points
  const pzList = await api('/puzzles', tokenA);
  assert.equal(pzList.status, 200);
  const attempt = await api(`/puzzles/${pzList.data.daily.id}/attempt`, tokenA, {
    method: 'POST',
    body: JSON.stringify({ solved: true, hintsUsed: 0, timeSeconds: 12 }),
  });
  assert.equal(attempt.status, 200);
  assert.ok(attempt.data.xpAwarded > 0);
  const afterPz = (await api('/auth/me', tokenA)).data.profile;
  assert.ok(afterPz.puzzleXp >= attempt.data.xpAwarded);
});
