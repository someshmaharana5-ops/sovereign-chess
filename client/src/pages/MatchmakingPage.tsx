import React, { useEffect, useState } from 'react';
import { Swords, Zap, Clock, Shield, Cpu, X } from 'lucide-react';
import { TIME_CONTROLS, type TimeControlCategory } from '@shared/timeControls';
import { useApp } from '../context/AppContext';
import { RankBadge } from '../components/ui/Badges';

const CAT_LABEL: Record<TimeControlCategory, string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
};

export const MatchmakingPage: React.FC = () => {
  const { profile, matchmaking, startMatchmaking, cancelMatchmaking, startAiMatch } = useApp();
  const [selectedTc, setSelectedTc] = useState(profile?.favouriteTimeControl || '3+2');
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!matchmaking.active || !matchmaking.joinedAt) {
      setElapsedSec(0);
      return;
    }
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - matchmaking.joinedAt!) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [matchmaking.active, matchmaking.joinedAt]);

  if (!profile) return null;

  return (
    <div style={{ maxWidth: 920, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 className="font-display" style={{ fontSize: '2rem' }}>Online Ranked Arena</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            Paired by hidden MMR against opponents with identical time controls. Evaluations unlock after the match for fair play.
          </p>
        </div>
        <div className="panel panel-pad-sm" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <RankBadge rankId={profile.rankId} size="md" />
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Competitive Points</div>
            <div className="font-mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>{profile.rankPoints} pts</div>
          </div>
        </div>
      </div>

      {/* Time Control Grid grouped by category */}
      {(['bullet', 'blitz', 'rapid', 'classical'] as TimeControlCategory[]).map((cat) => (
        <div key={cat} className="panel panel-pad-sm">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, color: 'var(--text-secondary)', fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em' }}>
            {cat === 'bullet' ? <Zap size={15} style={{ color: '#fbbf24' }} /> : <Clock size={15} style={{ color: 'var(--accent)' }} />}
            {CAT_LABEL[cat]}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 12 }}>
            {TIME_CONTROLS.filter((tc) => tc.category === cat).map((tc) => {
              const active = selectedTc === tc.id;
              return (
                <button
                  key={tc.id}
                  id={`tc-${tc.id}`}
                  disabled={matchmaking.active}
                  onClick={() => setSelectedTc(tc.id)}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 12,
                    border: active ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                    background: active ? 'var(--accent-muted)' : 'rgba(0,0,0,0.22)',
                    color: 'var(--text-primary)',
                    textAlign: 'left',
                    cursor: matchmaking.active ? 'not-allowed' : 'pointer',
                    transition: 'all 0.16s',
                  }}
                >
                  <div className="font-mono" style={{ fontSize: '1.2rem', fontWeight: 700, color: active ? 'var(--accent)' : 'var(--text-primary)' }}>
                    {tc.label}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>{tc.description}</div>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {/* Queue Action / Searching State */}
      <div className="panel panel-pad" style={{ textAlign: 'center' }}>
        {!matchmaking.active ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 22, marginBottom: 18, fontSize: '0.86rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
              <span>Win: <strong style={{ color: '#4ade80' }}>+8 pts</strong></span>
              <span>Loss: <strong style={{ color: '#f87171' }}>-7 pts</strong></span>
              <span>Draw: <strong>0 pts</strong></span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Shield size={14} style={{ color: 'var(--accent)' }} /> Hidden MMR: {profile.mmr}
              </span>
            </div>
            <button
              id="start-matchmaking-btn"
              className="btn btn-primary btn-lg"
              style={{ minWidth: 260 }}
              onClick={() => startMatchmaking(selectedTc)}
            >
              <Swords size={19} /> Find Ranked Match ({selectedTc})
            </button>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
            <div className="font-display" style={{ fontSize: '1.35rem', color: 'var(--accent)' }}>
              Searching for opponent ({matchmaking.timeControlId})
            </div>
            <div className="font-mono" style={{ fontSize: '2rem', fontWeight: 700 }}>
              {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')}
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: 460 }}>
              Matching against players near MMR {profile.mmr}. Only genuine human players are queued here.
            </p>

            {matchmaking.suggestedAi && (
              <div style={{ padding: 16, borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border)', maxWidth: 460, width: '100%' }}>
                <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
                  No human opponent has joined yet. Keep waiting, or practice unranked against <strong>{matchmaking.suggestedAi.username}</strong> ({matchmaking.suggestedAi.title}).
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    startAiMatch({
                      aiId: matchmaking.suggestedAi!.id,
                      timeControlId: matchmaking.timeControlId,
                      playerColor: 'random',
                      liveFeedbackEnabled: true,
                    })
                  }
                >
                  <Cpu size={15} /> Practice vs {matchmaking.suggestedAi.username} (Unranked AI)
                </button>
              </div>
            )}

            <button className="btn btn-danger" onClick={cancelMatchmaking}>
              <X size={16} /> Cancel Search
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
