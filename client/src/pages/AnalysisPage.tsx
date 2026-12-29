import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronFirst,
  ChevronLeft,
  ChevronRight,
  ChevronLast,
  Play,
  Pause,
  RotateCcw,
  ArrowLeft,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { ChessBoard3D } from '../components/chess3d/ChessBoard3D';
import { CLASSIFICATION_META, SACRIFICE_META, cpToWinProb } from '@shared/analysis';
import type { GameAnalysisSummary, PlayerColor } from '@shared/types';
import { AvatarBadge } from '../components/ui/Badges';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const AnalysisPage: React.FC = () => {
  const { analysisGameId, activeTheme, settings, navigate } = useApp();
  const [analysis, setAnalysis] = useState<GameAnalysisSummary | null>(null);
  const [plyIdx, setPlyIdx] = useState(-1); // -1 = initial position
  const [playing, setPlaying] = useState(false);
  const [orientation, setOrientation] = useState<PlayerColor>('w');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!analysisGameId) return;
    apiFetch<{ analysis: GameAnalysisSummary }>(`/matches/${analysisGameId}/analysis`)
      .then((res) => {
        setAnalysis(res.analysis);
        setOrientation(res.analysis.viewerColor || 'w');
        setPlyIdx(res.analysis.moves.length - 1);
      })
      .catch((err) => setError(err.message));
  }, [analysisGameId]);

  useEffect(() => {
    if (!playing || !analysis) return;
    const id = setInterval(() => {
      setPlyIdx((prev) => {
        if (prev >= analysis.moves.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 950);
    return () => clearInterval(id);
  }, [playing, analysis]);

  const activeMove = useMemo(() => {
    if (!analysis || plyIdx < 0) return null;
    return analysis.moves[plyIdx] || null;
  }, [analysis, plyIdx]);

  const evalBarPercent = useMemo(() => {
    if (!activeMove?.evaluation) return 50;
    const whiteCp =
      activeMove.color === 'w'
        ? activeMove.evaluation.evalAfterCp
        : -activeMove.evaluation.evalAfterCp;
    return Math.round(cpToWinProb(whiteCp));
  }, [activeMove]);

  if (error) {
    return (
      <div className="panel panel-pad" style={{ textAlign: 'center', maxWidth: 480, margin: '40px auto' }}>
        <p style={{ color: '#fca5a5', marginBottom: 14 }}>{error}</p>
        <button className="btn btn-secondary" onClick={() => navigate('history')}>
          Back to History
        </button>
      </div>
    );
  }

  if (!analysis) {
    return <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-secondary)' }}>Loading Stockfish analysis...</div>;
  }

  const movePairs: Array<{ num: number; wIdx?: number; bIdx?: number }> = [];
  for (let i = 0; i < analysis.moves.length; i += 2) {
    movePairs.push({ num: i / 2 + 1, wIdx: i, bIdx: i + 1 < analysis.moves.length ? i + 1 : undefined });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => navigate('history')}>
            <ArrowLeft size={16} /> History
          </button>
          <div>
            <h1 className="font-display" style={{ fontSize: '1.5rem' }}>
              {analysis.white.username} vs {analysis.black.username}
            </h1>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {analysis.mode.toUpperCase()} · {analysis.timeControlId} · {analysis.durationSeconds}s ·{' '}
              {(analysis.resultReason || 'completed').replace(/_/g, ' ')}
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1.4fr) minmax(300px, 1fr)', gap: 20, alignItems: 'start' }}>
        {/* Left: 3D Replay Board + Playback Bar + Eval Bar */}
        <div className="panel" style={{ overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '14px 1fr', height: 480 }}>
            {/* Eval Bar */}
            <div style={{ background: '#171923', position: 'relative', height: '100%' }} title={`White win expectancy: ${evalBarPercent}%`}>
              <div
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: `${evalBarPercent}%`,
                  background: '#f1f5f9',
                  transition: 'height 0.4s ease',
                }}
              />
            </div>
            <ChessBoard3D
              fen={activeMove ? activeMove.fenAfter : START_FEN}
              orientation={orientation}
              theme={activeTheme}
              lastMove={activeMove ? { from: activeMove.from, to: activeMove.to } : null}
              showCoordinates={settings.showCoordinates}
              showLegalMoves={false}
              cameraPreset="classic"
              animationSpeed="fast"
            />
          </div>

          {/* Replay controls */}
          <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, borderTop: '1px solid var(--border)' }}>
            <button className="btn btn-secondary btn-sm" onClick={() => setPlyIdx(-1)}><ChevronFirst size={16} /></button>
            <button className="btn btn-secondary btn-sm" onClick={() => setPlyIdx((p) => Math.max(-1, p - 1))}><ChevronLeft size={16} /></button>
            <button className="btn btn-primary btn-sm" onClick={() => setPlaying((v) => !v)}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => setPlyIdx((p) => Math.min(analysis.moves.length - 1, p + 1))}><ChevronRight size={16} /></button>
            <button className="btn btn-secondary btn-sm" onClick={() => setPlyIdx(analysis.moves.length - 1)}><ChevronLast size={16} /></button>
            <button className="btn btn-ghost btn-sm" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}>
              <RotateCcw size={15} /> Flip
            </button>
          </div>
        </div>

        {/* Right: Stats Breakdown + Selected Move Evaluation + Move List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Accuracy Comparison */}
          <div className="panel panel-pad-sm">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, textAlign: 'center' }}>
              {[
                { label: analysis.white.username, av: analysis.white.avatarId, s: analysis.whiteStats },
                { label: analysis.black.username, av: analysis.black.avatarId, s: analysis.blackStats },
              ].map((side, i) => (
                <div key={i} style={{ padding: 12, borderRadius: 12, background: 'rgba(0,0,0,0.22)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 }}>
                    <AvatarBadge avatarId={side.av} size={28} />
                    <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>{side.label}</span>
                  </div>
                  <div className="font-mono" style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--accent)' }}>
                    {side.s.accuracy}%
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 6 }}>
                    !! {side.s.brilliant} · ★ {side.s.best} · ? {side.s.mistake} · ?? {side.s.blunder} · Sac {side.s.sacrifices}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Active Move Classification Details */}
          {activeMove?.evaluation && (
            <div
              className="panel panel-pad-sm"
              style={{ borderColor: CLASSIFICATION_META[activeMove.evaluation.classification].color }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <span
                  className="font-mono"
                  style={{
                    padding: '4px 10px',
                    borderRadius: 8,
                    background: CLASSIFICATION_META[activeMove.evaluation.classification].bgColor,
                    color: CLASSIFICATION_META[activeMove.evaluation.classification].color,
                    fontWeight: 700,
                  }}
                >
                  {CLASSIFICATION_META[activeMove.evaluation.classification].symbol}{' '}
                  {CLASSIFICATION_META[activeMove.evaluation.classification].label}
                </span>
                <span className="font-mono" style={{ fontWeight: 700 }}>{activeMove.san}</span>
                {activeMove.evaluation.sacrificeType && (
                  <span className="pill" style={{ color: SACRIFICE_META[activeMove.evaluation.sacrificeType].color }}>
                    {SACRIFICE_META[activeMove.evaluation.sacrificeType].label}
                  </span>
                )}
              </div>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {activeMove.evaluation.explanation}
              </p>
              {activeMove.evaluation.bestMoveSan && activeMove.evaluation.bestMoveSan !== activeMove.san && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  Engine best: <strong className="font-mono" style={{ color: '#4ade80' }}>{activeMove.evaluation.bestMoveSan}</strong>
                </div>
              )}
            </div>
          )}

          {/* Move Notation Replay Selector */}
          <div className="panel" style={{ maxHeight: 280, overflowY: 'auto', padding: 12 }}>
            {movePairs.map((pair) => (
              <div key={pair.num} className="move-row">
                <span className="move-ply-num">{pair.num}.</span>
                {pair.wIdx !== undefined && (() => {
                  const m = analysis.moves[pair.wIdx!];
                  return (
                    <div
                      className={`move-cell ${plyIdx === pair.wIdx ? 'current' : ''}`}
                      onClick={() => setPlyIdx(pair.wIdx!)}
                    >
                      <span>{m.san}</span>
                      {m.evaluation && (
                        <span style={{ color: CLASSIFICATION_META[m.evaluation.classification].color, fontWeight: 700, fontSize: '0.75rem' }}>
                          {CLASSIFICATION_META[m.evaluation.classification].symbol}
                        </span>
                      )}
                    </div>
                  );
                })()}
                {pair.bIdx !== undefined ? (() => {
                  const m = analysis.moves[pair.bIdx!];
                  return (
                    <div
                      className={`move-cell ${plyIdx === pair.bIdx ? 'current' : ''}`}
                      onClick={() => setPlyIdx(pair.bIdx!)}
                    >
                      <span>{m.san}</span>
                      {m.evaluation && (
                        <span style={{ color: CLASSIFICATION_META[m.evaluation.classification].color, fontWeight: 700, fontSize: '0.75rem' }}>
                          {CLASSIFICATION_META[m.evaluation.classification].symbol}
                        </span>
                      )}
                    </div>
                  );
                })() : <div />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
