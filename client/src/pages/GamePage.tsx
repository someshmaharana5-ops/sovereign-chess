import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square, type PieceSymbol } from 'chess.js';
import {
  Flag,
  Handshake,
  RotateCcw,
  Camera,
  ArrowLeft,
  Undo2,
  Volume2,
  VolumeX,
  Lock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ChessBoard3D } from '../components/chess3d/ChessBoard3D';
import { AvatarBadge, RankBadge } from '../components/ui/Badges';
import { formatClockMs, getTimeControl, TIME_CONTROLS } from '@shared/timeControls';
import { CLASSIFICATION_META, PIECE_VALUES, SACRIFICE_META } from '@shared/analysis';
import type { MoveRecord, PlayerColor, PrivateMoveEvaluation } from '@shared/types';
import { soundEngine } from '../audio/SoundEngine';
import { apiFetch } from '../lib/api';

const PIECE_GLYPH: Record<string, string> = {
  p: '♟',
  n: '♞',
  b: '♝',
  r: '♜',
  q: '♛',
};

function computeCaptured(fen: string): { whiteLost: string[]; blackLost: string[]; materialDiff: number } {
  const startCounts: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const wHave: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const bHave: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const boardPart = fen.split(' ')[0];
  for (const ch of boardPart) {
    if (ch in bHave) bHave[ch] += 1;
    else if (ch.toLowerCase() in wHave && ch === ch.toUpperCase()) wHave[ch.toLowerCase()] += 1;
  }
  const whiteLost: string[] = [];
  const blackLost: string[] = [];
  let diff = 0;
  for (const type of ['q', 'r', 'b', 'n', 'p']) {
    const wl = Math.max(0, startCounts[type] - wHave[type]);
    const bl = Math.max(0, startCounts[type] - bHave[type]);
    for (let i = 0; i < wl; i++) whiteLost.push(type);
    for (let i = 0; i < bl; i++) blackLost.push(type);
    diff += (wHave[type] - bHave[type]) * PIECE_VALUES[type];
  }
  return { whiteLost, blackLost, materialDiff: diff };
}

function findCheckKingSquare(chess: Chess): Square | null {
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.type === 'k' && cell.color === turn) {
        return `${String.fromCharCode(97 + c)}${8 - r}` as Square;
      }
    }
  }
  return null;
}

export const GamePage: React.FC = () => {
  const {
    activeGame,
    profile,
    settings,
    activeTheme,
    socket,
    localMode,
    setLocalMode,
    localTimeControlId,
    setLocalTimeControlId,
    privateEval,
    clearPrivateEval,
    updateSettings,
    navigate,
    pushToast,
  } = useApp();

  // Offline Local Two-Player state
  const localChessRef = useRef(new Chess());
  const localTc = useMemo(() => getTimeControl(localTimeControlId), [localTimeControlId]);
  const [localFen, setLocalFen] = useState(localChessRef.current.fen());
  const [localMoves, setLocalMoves] = useState<MoveRecord[]>([]);
  const [localClocks, setLocalClocks] = useState({ w: localTc.initialSeconds * 1000, b: localTc.initialSeconds * 1000 });
  const [localLastTick, setLocalLastTick] = useState(Date.now());
  const [localEval, setLocalEval] = useState<PrivateMoveEvaluation | null>(null);
  const [localResult, setLocalResult] = useState<string | null>(null);

  useEffect(() => {
    if (localMode && localMoves.length === 0) {
      setLocalClocks({ w: localTc.initialSeconds * 1000, b: localTc.initialSeconds * 1000 });
    }
  }, [localMode, localTc.initialSeconds, localMoves.length]);

  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [legalSquares, setLegalSquares] = useState<Square[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square; color: PlayerColor } | null>(null);
  const [displayClocks, setDisplayClocks] = useState({ w: 300_000, b: 300_000 });

  const moveListEndRef = useRef<HTMLDivElement>(null);

  const currentFen = localMode ? localFen : activeGame?.fen || new Chess().fen();
  const chess = useMemo(() => {
    try {
      return new Chess(currentFen);
    } catch {
      return new Chess();
    }
  }, [currentFen]);

  const myColor: PlayerColor = useMemo(() => {
    if (localMode) return 'w';
    if (!activeGame || !profile) return 'w';
    return activeGame.black.id === profile.id ? 'b' : 'w';
  }, [localMode, activeGame, profile]);

  const orientation: PlayerColor = flipped ? (myColor === 'w' ? 'b' : 'w') : myColor;
  const moves = localMode ? localMoves : activeGame?.moves || [];
  const lastMove = localMode
    ? localMoves.length
      ? { from: localMoves[localMoves.length - 1].from, to: localMoves[localMoves.length - 1].to }
      : null
    : activeGame?.lastMove || null;
  const checkSquare = useMemo(() => findCheckKingSquare(chess), [chess]);
  const captured = useMemo(() => computeCaptured(currentFen), [currentFen]);

  // Smoothly scroll move list
  useEffect(() => {
    moveListEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [moves.length]);

  // Live clock interpolation synchronized with server authoritative timestamps
  useEffect(() => {
    const id = setInterval(() => {
      if (localMode) {
        if (localResult || localMoves.length < 1) return;
        const now = Date.now();
        const elapsed = now - localLastTick;
        setLocalLastTick(now);
        setLocalClocks((prev) => {
          const turn = localChessRef.current.turn();
          const next = { ...prev };
          next[turn] = Math.max(0, next[turn] - elapsed);
          if (next[turn] <= 0) {
            setLocalResult(turn === 'w' ? 'Black wins on time' : 'White wins on time');
            soundEngine.playCheckmate();
          }
          return next;
        });
        return;
      }

      if (!activeGame) return;
      if (activeGame.status !== 'active' || activeGame.moves.length < 1) {
        setDisplayClocks({ w: activeGame.whiteClockMs, b: activeGame.blackClockMs });
        return;
      }
      const elapsed = Math.max(0, Date.now() - activeGame.clockUpdatedAt);
      setDisplayClocks({
        w: activeGame.turn === 'w' ? Math.max(0, activeGame.whiteClockMs - elapsed) : activeGame.whiteClockMs,
        b: activeGame.turn === 'b' ? Math.max(0, activeGame.blackClockMs - elapsed) : activeGame.blackClockMs,
      });
    }, 100);
    return () => clearInterval(id);
  }, [localMode, localLastTick, localMoves.length, localResult, activeGame]);

  const effectiveClocks = localMode ? localClocks : displayClocks;
  const shownEval = localMode ? localEval : privateEval;

  const canMoveNow = localMode
    ? !localResult
    : Boolean(activeGame && activeGame.status === 'active' && activeGame.turn === myColor);

  const commitMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    setSelectedSq(null);
    setLegalSquares([]);
    setPendingPromotion(null);

    if (localMode) {
      const c = localChessRef.current;
      const fenBefore = c.fen();
      const mover = c.turn();
      try {
        const res = c.move({ from, to, promotion });
        if (!res) return;
        if (localMoves.length >= 1 || mover === 'b') {
          setLocalClocks((prev) => ({
            ...prev,
            [mover]: prev[mover] + localTc.incrementSeconds * 1000,
          }));
        }
        const fenAfter = c.fen();
        const ply = localMoves.length + 1;
        const rec: MoveRecord = {
          ply,
          san: res.san,
          uci: `${res.from}${res.to}${res.promotion || ''}`,
          from: res.from,
          to: res.to,
          color: mover,
          fenAfter,
          captured: res.captured,
          promotion: res.promotion,
          flags: res.flags,
          clockMs: localClocks[mover],
          playedAt: new Date().toISOString(),
        };
        setLocalFen(fenAfter);
        setLocalMoves((prev) => [...prev, rec]);
        setLocalLastTick(Date.now());

        if (res.flags.includes('k') || res.flags.includes('q')) soundEngine.playCastle();
        else if (res.promotion) soundEngine.playPromotion();
        else if (res.captured) soundEngine.playCapture();
        else soundEngine.playMove();

        if (c.isCheckmate()) {
          soundEngine.playCheckmate();
          setLocalResult(`${mover === 'w' ? 'White' : 'Black'} wins by Checkmate!`);
        } else if (c.isDraw()) {
          setLocalResult('Game drawn');
        } else if (c.inCheck()) {
          soundEngine.playCheck();
        }

        // Request Stockfish private feedback on local practice board
        apiFetch<{ evaluation: PrivateMoveEvaluation }>('/engine/evaluate-move', {
          method: 'POST',
          body: JSON.stringify({
            ply,
            fenBefore,
            fenAfter,
            uci: rec.uci,
            san: rec.san,
            color: mover,
            pieceMoved: res.piece,
            captured: res.captured,
            toSquare: res.to,
          }),
        })
          .then(({ evaluation }) => {
            setLocalEval(evaluation);
            if (evaluation.sacrificeType) soundEngine.playSacrifice(evaluation.sacrificeType);
            else if (evaluation.classification === 'brilliant') soundEngine.playBrilliant();
            else if (evaluation.classification === 'blunder') soundEngine.playBlunder();
          })
          .catch(() => {});
      } catch {
        // illegal
      }
      return;
    }

    if (!activeGame || !socket) return;
    socket.emit(
      'game:move',
      { gameId: activeGame.id, from, to, promotion },
      (resp: { ok: boolean; error?: string }) => {
        if (!resp?.ok && resp?.error) pushToast(resp.error, 'warning');
      }
    );
  };

  const handleSquareClick = (sq: Square) => {
    if (!canMoveNow) return;
    const piece = chess.get(sq);

    if (selectedSq) {
      if (selectedSq === sq) {
        setSelectedSq(null);
        setLegalSquares([]);
        return;
      }
      if (legalSquares.includes(sq)) {
        const movingPiece = chess.get(selectedSq);
        const isPromo =
          movingPiece?.type === 'p' &&
          ((movingPiece.color === 'w' && sq[1] === '8') ||
            (movingPiece.color === 'b' && sq[1] === '1'));
        if (isPromo && !settings.autoQueen) {
          setPendingPromotion({ from: selectedSq, to: sq, color: movingPiece.color });
          return;
        }
        commitMove(selectedSq, sq, isPromo ? 'q' : undefined);
        return;
      }
    }

    if (piece && piece.color === chess.turn() && (localMode || piece.color === myColor)) {
      setSelectedSq(sq);
      const legals = chess.moves({ square: sq, verbose: true }).map((m) => m.to as Square);
      setLegalSquares(legals);
    } else {
      setSelectedSq(null);
      setLegalSquares([]);
    }
  };

  const handleUndoLocal = () => {
    if (localMode) {
      if (localMoves.length === 0) return;
      localChessRef.current.undo();
      setLocalFen(localChessRef.current.fen());
      setLocalMoves((prev) => prev.slice(0, -1));
      setLocalResult(null);
      setSelectedSq(null);
      setLegalSquares([]);
      return;
    }
    if (activeGame && activeGame.mode === 'ai' && socket) {
      socket.emit('game:undo_ai', { gameId: activeGame.id });
    }
  };

  const cycleCamera = () => {
    const order: Array<'classic' | 'dramatic' | 'top'> = ['classic', 'dramatic', 'top'];
    const idx = order.indexOf(settings.cameraPreset);
    updateSettings({ cameraPreset: order[(idx + 1) % order.length] });
  };

  const topPlayer = orientation === 'w' ? activeGame?.black : activeGame?.white;
  const bottomPlayer = orientation === 'w' ? activeGame?.white : activeGame?.black;
  const topColor: PlayerColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PlayerColor = orientation;

  const evalMeta = shownEval ? CLASSIFICATION_META[shownEval.classification] : null;
  const sacMeta = shownEval?.sacrificeType ? SACRIFICE_META[shownEval.sacrificeType] : null;

  // Group moves into pairs (1. e4 e5)
  const movePairs: Array<{ num: number; w?: MoveRecord; b?: MoveRecord }> = [];
  for (let i = 0; i < moves.length; i += 2) {
    movePairs.push({ num: i / 2 + 1, w: moves[i], b: moves[i + 1] });
  }

  return (
    <div className="game-layout">
      {/* 3D Chess Stage */}
      <div className="board-stage">
        <ChessBoard3D
          fen={currentFen}
          orientation={orientation}
          theme={activeTheme}
          selectedSquare={selectedSq}
          legalSquares={legalSquares}
          lastMove={lastMove}
          checkSquare={checkSquare}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={settings.showLegalMoves}
          cameraPreset={settings.cameraPreset}
          animationSpeed={settings.animationSpeed}
          graphicsQuality={settings.graphicsQuality}
          onSquareClick={handleSquareClick}
        />

        {/* Top Opponent HUD */}
        <div className="board-hud-top">
          <div className={`player-chip ${chess.turn() === topColor ? 'active-turn' : ''}`}>
            {localMode ? (
              <>
                <AvatarBadge avatarId={topColor === 'w' ? 'crown' : 'knight'} size={36} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                    {topColor === 'w' ? 'White Player' : 'Black Player'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Local Two-Player</div>
                </div>
              </>
            ) : topPlayer ? (
              <>
                <AvatarBadge avatarId={topPlayer.avatarId} size={36} online={topPlayer.online} isAi={topPlayer.isAi} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{topPlayer.username}</span>
                    <RankBadge rankId={topPlayer.rankId} size="sm" />
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {topPlayer.isAi ? topPlayer.aiTitle : `${topPlayer.rankPoints} pts`}
                  </div>
                </div>
              </>
            ) : null}
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 2, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              {(topColor === 'w' ? captured.blackLost : captured.whiteLost).slice(0, 8).map((p, i) => (
                <span key={i}>{PIECE_GLYPH[p]}</span>
              ))}
            </div>
          </div>

          <div
            className={`clock-box ${chess.turn() === topColor ? 'active' : ''} ${effectiveClocks[topColor] < 15_000 ? 'low-time' : ''}`}
          >
            {formatClockMs(effectiveClocks[topColor])}
          </div>
        </div>

        {/* Private Move Feedback Toast (Strictly own moves!) */}
        {shownEval && evalMeta && (
          <div className="private-eval-banner" style={{ borderColor: evalMeta.color }}>
            <div
              style={{
                minWidth: 38,
                height: 38,
                borderRadius: 10,
                background: evalMeta.bgColor,
                color: evalMeta.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.05rem',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {evalMeta.symbol}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontWeight: 700, color: evalMeta.color, fontSize: '0.9rem' }}>
                  {evalMeta.label} · {shownEval.san}
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Lock size={10} /> Private
                </span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{shownEval.explanation}</div>
            </div>
          </div>
        )}

        {/* Sacrifice Cinematic Banner (Non-Pawn Pieces Only!) */}
        {sacMeta && (
          <div className="sacrifice-banner" style={{ color: sacMeta.color }}>
            ✦ {sacMeta.label}! ✦
          </div>
        )}

        {/* Bottom Player HUD */}
        <div className="board-hud-bottom">
          <div className={`player-chip ${chess.turn() === bottomColor ? 'active-turn' : ''}`}>
            {localMode ? (
              <>
                <AvatarBadge avatarId={bottomColor === 'w' ? 'crown' : 'knight'} size={36} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                    {bottomColor === 'w' ? 'White Player' : 'Black Player'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {chess.turn() === bottomColor ? 'Your turn' : 'Waiting'}
                  </div>
                </div>
              </>
            ) : bottomPlayer ? (
              <>
                <AvatarBadge avatarId={bottomPlayer.avatarId} size={36} online isAi={bottomPlayer.isAi} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{bottomPlayer.username}</span>
                    <RankBadge rankId={bottomPlayer.rankId} size="sm" />
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {bottomPlayer.isAi ? bottomPlayer.aiTitle : `${bottomPlayer.rankPoints} pts`}
                  </div>
                </div>
              </>
            ) : null}
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 2, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              {(bottomColor === 'w' ? captured.blackLost : captured.whiteLost).slice(0, 8).map((p, i) => (
                <span key={i}>{PIECE_GLYPH[p]}</span>
              ))}
              {captured.materialDiff !== 0 && (
                <span style={{ fontSize: '0.74rem', color: 'var(--accent)', fontFamily: 'var(--font-mono)', marginLeft: 4 }}>
                  {(bottomColor === 'w' ? captured.materialDiff : -captured.materialDiff) > 0
                    ? `+${bottomColor === 'w' ? captured.materialDiff : -captured.materialDiff}`
                    : ''}
                </span>
              )}
            </div>
          </div>

          <div
            className={`clock-box ${chess.turn() === bottomColor ? 'active' : ''} ${effectiveClocks[bottomColor] < 15_000 ? 'low-time' : ''}`}
          >
            {formatClockMs(effectiveClocks[bottomColor])}
          </div>
        </div>

        {/* Local Game Over Overlay */}
        {localMode && localResult && (
          <div className="modal-backdrop" style={{ position: 'absolute' }}>
            <div className="panel panel-pad" style={{ textAlign: 'center', maxWidth: 380 }}>
              <h2 className="font-display" style={{ fontSize: '1.6rem', color: 'var(--accent)', marginBottom: 10 }}>
                {localResult}
              </h2>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    localChessRef.current = new Chess();
                    setLocalFen(localChessRef.current.fen());
                    setLocalMoves([]);
                    setLocalClocks({ w: localTc.initialSeconds * 1000, b: localTc.initialSeconds * 1000 });
                    setLocalResult(null);
                    setLocalEval(null);
                  }}
                >
                  New Local Game
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setLocalMode(false);
                    navigate('home');
                  }}
                >
                  Exit
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Pawn Promotion Picker Modal */}
        {pendingPromotion && (
          <div className="modal-backdrop" style={{ position: 'absolute' }}>
            <div className="panel panel-pad" style={{ textAlign: 'center' }}>
              <h3 className="font-display" style={{ marginBottom: 14 }}>Promote Pawn</h3>
              <div style={{ display: 'flex', gap: 12 }}>
                {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
                  <button
                    key={p}
                    className="btn btn-secondary"
                    style={{ width: 62, height: 62, fontSize: '1.9rem' }}
                    onClick={() => commitMove(pendingPromotion.from, pendingPromotion.to, p)}
                  >
                    {PIECE_GLYPH[p]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right Side Match Sidebar */}
      <aside className="game-sidebar">
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              clearPrivateEval();
              setLocalMode(false);
              navigate('home');
            }}
          >
            <ArrowLeft size={16} /> Hub
          </button>
          <span className="pill font-mono">
            {localMode
              ? `LOCAL · ${localTc.label}`
              : activeGame
                ? `${activeGame.mode.toUpperCase()} · ${activeGame.timeControlId}`
                : 'MATCH'}
          </span>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => updateSettings({ muted: !settings.muted })}
            title="Toggle Audio"
          >
            {settings.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>

        {/* Fair-Play Privacy Notice */}
        <div style={{ padding: '8px 16px', fontSize: '0.74rem', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Lock size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          {activeGame?.isRated
            ? 'Ranked mode: move evaluations unlock post-game.'
            : 'Private analysis: you see evaluations ONLY for your own moves.'}
        </div>

        {/* Local Two-Player Time Control Selector (before move 1) */}
        {localMode && localMoves.length === 0 && (
          <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Time Control</span>
            <select
              className="input"
              style={{ width: 'auto', padding: '6px 10px', fontSize: '0.82rem' }}
              value={localTimeControlId}
              onChange={(e) => setLocalTimeControlId(e.target.value)}
            >
              {TIME_CONTROLS.map((tc) => (
                <option key={tc.id} value={tc.id} style={{ background: '#12151c' }}>
                  {tc.label} ({tc.category})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Draw Offer Incoming Alert */}
        {activeGame?.drawOfferBy && activeGame.drawOfferBy !== myColor && (
          <div style={{ padding: '12px 16px', background: 'rgba(96,165,250,0.12)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: '0.84rem' }}>Opponent offered a draw</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-primary btn-sm" onClick={() => socket?.emit('game:respond_draw', { gameId: activeGame.id, accept: true })}>
                Accept
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => socket?.emit('game:respond_draw', { gameId: activeGame.id, accept: false })}>
                Decline
              </button>
            </div>
          </div>
        )}

        {/* Move Notation List */}
        <div className="move-list">
          {movePairs.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem', textAlign: 'center', marginTop: 40 }}>
              {chess.turn() === 'w' ? 'White to move — select a piece on the 3D board.' : 'Black to move.'}
            </div>
          ) : (
            movePairs.map((pair) => (
              <div key={pair.num} className="move-row">
                <span className="move-ply-num">{pair.num}.</span>
                <div className={`move-cell ${pair.w?.ply === moves.length ? 'current' : ''}`}>
                  <span>{pair.w?.san}</span>
                  {pair.w?.evaluation && (
                    <span style={{ color: CLASSIFICATION_META[pair.w.evaluation.classification].color, fontWeight: 700, fontSize: '0.76rem' }}>
                      {CLASSIFICATION_META[pair.w.evaluation.classification].symbol}
                    </span>
                  )}
                </div>
                <div className={`move-cell ${pair.b?.ply === moves.length ? 'current' : ''}`}>
                  <span>{pair.b?.san || ''}</span>
                  {pair.b?.evaluation && (
                    <span style={{ color: CLASSIFICATION_META[pair.b.evaluation.classification].color, fontWeight: 700, fontSize: '0.76rem' }}>
                      {CLASSIFICATION_META[pair.b.evaluation.classification].symbol}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={moveListEndRef} />
        </div>

        {/* Bottom Controls Bar */}
        <div style={{ padding: '14px 16px', borderTop: '1px solid var(--border)', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setFlipped((v) => !v)} title="Flip Board">
            <RotateCcw size={15} />
          </button>
          <button className="btn btn-secondary btn-sm" onClick={cycleCamera} title={`Camera: ${settings.cameraPreset}`}>
            <Camera size={15} />
          </button>
          {(localMode || activeGame?.mode === 'ai') ? (
            <button className="btn btn-secondary btn-sm" onClick={handleUndoLocal} title="Undo Move">
              <Undo2 size={15} />
            </button>
          ) : (
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => activeGame && socket?.emit('game:offer_draw', { gameId: activeGame.id })}
              title="Offer Draw"
              disabled={!activeGame || activeGame.status !== 'active'}
            >
              <Handshake size={15} />
            </button>
          )}
          <button
            className="btn btn-danger btn-sm"
            onClick={() => {
              if (localMode) {
                setLocalMode(false);
                navigate('home');
              } else if (activeGame && activeGame.status === 'active') {
                socket?.emit('game:resign', { gameId: activeGame.id });
              }
            }}
            title={localMode ? 'Exit Local Game' : 'Resign'}
          >
            <Flag size={15} />
          </button>
        </div>
      </aside>
    </div>
  );
};
