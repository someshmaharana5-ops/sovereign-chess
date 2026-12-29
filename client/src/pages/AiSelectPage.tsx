import React, { useState } from 'react';
import { Cpu, Sparkles } from 'lucide-react';
import { AI_PROFILES } from '@shared/aiProfiles';
import { TIME_CONTROLS } from '@shared/timeControls';
import { useApp } from '../context/AppContext';
import { AvatarBadge, RankBadge } from '../components/ui/Badges';

export const AiSelectPage: React.FC = () => {
  const { startAiMatch, profile } = useApp();
  const [selectedAiId, setSelectedAiId] = useState(
    AI_PROFILES.find((a) => a.rankId === profile?.rankId)?.id || AI_PROFILES[2].id
  );
  const [timeControlId, setTimeControlId] = useState('10+0');
  const [playerColor, setPlayerColor] = useState<'w' | 'b' | 'random'>('w');
  const [liveFeedback, setLiveFeedback] = useState(true);

  const selectedAi = AI_PROFILES.find((a) => a.id === selectedAiId) || AI_PROFILES[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <h1 className="font-display" style={{ fontSize: '2rem' }}>Play Against Computer</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
          Powered by Stockfish 16. All AI matches are clearly marked unranked and never affect your online competitive points.
        </p>
      </div>

      <div className="grid-4">
        {AI_PROFILES.map((ai) => {
          const active = ai.id === selectedAiId;
          return (
            <button
              key={ai.id}
              onClick={() => setSelectedAiId(ai.id)}
              className="panel panel-pad-sm"
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                borderColor: active ? 'var(--accent)' : 'var(--border)',
                background: active ? 'var(--accent-muted)' : 'var(--bg-surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                transition: 'all 0.16s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <AvatarBadge avatarId={ai.avatarId} size={42} isAi />
                <RankBadge rankId={ai.rankId} size="sm" />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{ai.username}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--accent)' }}>
                  {ai.title} · ~{ai.ratingLabel}
                </div>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                {ai.description}
              </div>
            </button>
          );
        })}
      </div>

      <div className="panel panel-pad" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20, alignItems: 'end' }}>
        <div>
          <label className="label">Time Control</label>
          <select className="input" value={timeControlId} onChange={(e) => setTimeControlId(e.target.value)}>
            {TIME_CONTROLS.map((tc) => (
              <option key={tc.id} value={tc.id} style={{ background: '#12151c' }}>
                {tc.label} ({tc.category})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Play As</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            {[
              { id: 'w', label: 'White' },
              { id: 'random', label: 'Random' },
              { id: 'b', label: 'Black' },
            ].map((c) => (
              <button
                key={c.id}
                type="button"
                className={`btn btn-sm ${playerColor === c.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setPlayerColor(c.id as any)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Private Live Move Feedback</label>
          <button
            type="button"
            className={`btn btn-sm ${liveFeedback ? 'btn-primary' : 'btn-secondary'}`}
            style={{ width: '100%' }}
            onClick={() => setLiveFeedback((v) => !v)}
          >
            <Sparkles size={15} /> {liveFeedback ? 'Enabled (Own Moves)' : 'Off (Post-Game)'}
          </button>
        </div>

        <button
          id="start-ai-match-btn"
          className="btn btn-primary btn-lg"
          onClick={() =>
            startAiMatch({
              aiId: selectedAi.id,
              timeControlId,
              playerColor,
              liveFeedbackEnabled: liveFeedback,
            })
          }
        >
          <Cpu size={18} /> Challenge {selectedAi.username}
        </button>
      </div>
    </div>
  );
};
