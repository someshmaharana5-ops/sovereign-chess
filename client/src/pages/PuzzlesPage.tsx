import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Lightbulb, Flame, CheckCircle2, XCircle, RotateCcw, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { ChessBoard3D } from '../components/chess3d/ChessBoard3D';
import { soundEngine } from '../audio/SoundEngine';
import type { PuzzleDefinition } from '@shared/puzzles';

export const PuzzlesPage: React.FC = () => {
  const { activeTheme, profile, refreshProfile, pushToast } = useApp();
  const [daily, setDaily] = useState<(PuzzleDefinition & { dateKey: string }) | null>(null);
  const [library, setLibrary] = useState<PuzzleDefinition[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [activePuzzle, setActivePuzzle] = useState<PuzzleDefinition | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [fen, setFen] = useState('');
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [legalSquares, setLegalSquares] = useState<Square[]>([]);
  const [status, setStatus] = useState<'playing' | 'solved' | 'wrong'>('playing');
  const [hintShown, setHintShown] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const chessRef = useRef<Chess>(new Chess());

  const loadPuzzleData = () => {
    apiFetch<{ daily: PuzzleDefinition & { dateKey: string }; library: PuzzleDefinition[]; history: any[] }>('/puzzles')
      .then((res) => {
        setDaily(res.daily);
        setLibrary(res.library);
        setHistory(res.history);
        if (!activePuzzle && res.daily) {
          startPuzzle(res.daily);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadPuzzleData();
  }, []);

  useEffect(() => {
    if (status !== 'playing' || !activePuzzle) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [status, activePuzzle?.id]);

  const startPuzzle = (p: PuzzleDefinition) => {
    setActivePuzzle(p);
    chessRef.current = new Chess(p.fen);
    setFen(p.fen);
    setStepIdx(0);
    setSelectedSq(null);
    setLegalSquares([]);
    setStatus('playing');
    setHintShown(false);
    setHintsUsed(0);
    setElapsedSec(0);
  };

  const orientation = useMemo(() => {
    if (!activePuzzle) return 'w';
    return activePuzzle.fen.split(' ')[1] === 'b' ? 'b' : 'w';
  }, [activePuzzle]);

  const handleSquareClick = (sq: Square) => {
    if (!activePuzzle || status !== 'playing') return;
    const c = chessRef.current;
    const piece = c.get(sq);

    if (selectedSq && legalSquares.includes(sq)) {
      const attemptedUci = `${selectedSq}${sq}`;
      const expectedUci = activePuzzle.solutionUci[stepIdx];
      setSelectedSq(null);
      setLegalSquares([]);

      if (attemptedUci === expectedUci || attemptedUci === expectedUci?.slice(0, 4)) {
        const promo = expectedUci?.length === 5 ? expectedUci[4] : undefined;
        c.move({ from: selectedSq, to: sq, promotion: promo as any });
        setFen(c.fen());
        soundEngine.playMove();

        const nextIdx = stepIdx + 1;
        if (nextIdx >= activePuzzle.solutionUci.length) {
          setStatus('solved');
          soundEngine.playBrilliant();
          apiFetch<{ xpAwarded: number }>(`/puzzles/${activePuzzle.id}/attempt`, {
            method: 'POST',
            body: JSON.stringify({ solved: true, hintsUsed, timeSeconds: elapsedSec }),
          })
            .then((r) => {
              pushToast(
                r.xpAwarded > 0
                  ? `Puzzle solved! +${r.xpAwarded} Puzzle XP`
                  : 'Puzzle solved again!',
                'success'
              );
              refreshProfile();
              loadPuzzleData();
            })
            .catch(() => {});
        } else {
          // Play opponent forced reply automatically
          setStepIdx(nextIdx);
          setTimeout(() => {
            const replyUci = activePuzzle.solutionUci[nextIdx];
            if (!replyUci) return;
            c.move({ from: replyUci.slice(0, 2) as Square, to: replyUci.slice(2, 4) as Square });
            setFen(c.fen());
            setStepIdx(nextIdx + 1);
            soundEngine.playCapture();
          }, 520);
        }
      } else {
        setStatus('wrong');
        soundEngine.playBlunder();
        apiFetch(`/puzzles/${activePuzzle.id}/attempt`, {
          method: 'POST',
          body: JSON.stringify({ solved: false, hintsUsed, timeSeconds: elapsedSec }),
        })
          .then(() => {
            refreshProfile();
            loadPuzzleData();
          })
          .catch(() => {});
      }
      return;
    }

    if (piece && piece.color === c.turn()) {
      setSelectedSq(sq);
      setLegalSquares(c.moves({ square: sq, verbose: true }).map((m) => m.to as Square));
    } else {
      setSelectedSq(null);
      setLegalSquares([]);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="font-display" style={{ fontSize: '2rem' }}>Daily Chess Puzzles</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            Puzzle XP is tracked separately from competitive rank points.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          <div className="panel panel-pad-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Flame size={18} style={{ color: '#fb923c' }} />
            <span className="font-mono" style={{ fontWeight: 700 }}>{profile?.puzzleStreak ?? 0}</span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Streak</span>
          </div>
          <div className="panel panel-pad-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} style={{ color: 'var(--accent)' }} />
            <span className="font-mono" style={{ fontWeight: 700 }}>{profile?.puzzleXp ?? 0}</span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>XP</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1.4fr) minmax(290px, 1fr)', gap: 22, alignItems: 'start' }}>
        <div className="panel" style={{ overflow: 'hidden' }}>
          <div style={{ height: 470 }}>
            {fen && (
              <ChessBoard3D
                fen={fen}
                orientation={orientation}
                theme={activeTheme}
                selectedSquare={selectedSq}
                legalSquares={legalSquares}
                showCoordinates
                showLegalMoves
                onSquareClick={handleSquareClick}
              />
            )}
          </div>
          {activePuzzle && (
            <div style={{ padding: 16, borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div style={{ fontWeight: 700 }}>
                  {activePuzzle.title}{' '}
                  <span className="pill" style={{ marginLeft: 6, textTransform: 'capitalize' }}>
                    {activePuzzle.theme.replace(/_/g, ' ')}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  {orientation === 'w' ? 'White to move' : 'Black to move'} · Rating {activePuzzle.rating} · Time{' '}
                  <span className="font-mono">{elapsedSec}s</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setHintShown(true);
                    setHintsUsed((h) => h + 1);
                  }}
                >
                  <Lightbulb size={15} /> Hint
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => startPuzzle(activePuzzle)}>
                  <RotateCcw size={15} /> Reset
                </button>
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {hintShown && activePuzzle && (
            <div className="panel panel-pad-sm" style={{ borderColor: '#facc15' }}>
              <div style={{ color: '#facc15', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>HINT</div>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>{activePuzzle.hint}</p>
            </div>
          )}

          {status === 'solved' && activePuzzle && (
            <div className="panel panel-pad-sm" style={{ borderColor: '#4ade80' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#4ade80', fontWeight: 700, marginBottom: 6 }}>
                <CheckCircle2 size={18} /> Brilliant Find!
              </div>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{activePuzzle.explanation}</p>
            </div>
          )}

          {status === 'wrong' && activePuzzle && (
            <div className="panel panel-pad-sm" style={{ borderColor: '#f87171' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f87171', fontWeight: 700, marginBottom: 6 }}>
                <XCircle size={18} /> Not quite — try again!
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => startPuzzle(activePuzzle)}>
                Retry Puzzle
              </button>
            </div>
          )}

          <div className="panel panel-pad-sm">
            <h3 style={{ fontSize: '0.96rem', marginBottom: 10 }}>Puzzle Library</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
              {library.map((p) => {
                const isDaily = daily?.id === p.id;
                const isActive = activePuzzle?.id === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => startPuzzle(p)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: isActive ? '1px solid var(--accent)' : '1px solid transparent',
                      background: isActive ? 'var(--accent-muted)' : 'rgba(255,255,255,0.03)',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                        {p.title}{' '}
                        {isDaily && <span style={{ fontSize: '0.68rem', color: 'var(--accent)', marginLeft: 4 }}>DAILY</span>}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                        {p.theme.replace(/_/g, ' ')} · {p.difficulty}
                      </div>
                    </div>
                    <span className="font-mono" style={{ fontSize: '0.78rem', color: 'var(--accent)' }}>+{p.xpReward} XP</span>
                  </button>
                );
              })}
            </div>
          </div>

          {history.length > 0 && (
            <div className="panel panel-pad-sm">
              <h3 style={{ fontSize: '0.92rem', marginBottom: 8 }}>Recent Attempts</h3>
              {history.slice(0, 5).map((h, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '5px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <span>{h.title}</span>
                  <span style={{ color: h.solved ? '#4ade80' : '#f87171' }}>
                    {h.solved ? `Solved (+${h.xpAwarded} XP)` : 'Missed'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
