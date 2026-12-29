import React, { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import type { MatchHistoryItem } from '@shared/types';
import { RankBadge } from '../components/ui/Badges';

export const HistoryPage: React.FC = () => {
  const { openAnalysis } = useApp();
  const [items, setItems] = useState<MatchHistoryItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'win' | 'loss' | 'draw'>('all');

  useEffect(() => {
    apiFetch<{ history: MatchHistoryItem[] }>('/matches/history')
      .then((res) => setItems(res.history))
      .catch(() => {});
  }, []);

  const filtered = filter === 'all' ? items : items.filter((i) => i.result === filter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="font-display" style={{ fontSize: '2rem' }}>Match History</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            Replay and inspect Stockfish move-by-move evaluations for every completed game.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['all', 'win', 'loss', 'draw'] as const).map((f) => (
            <button key={f} className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter(f)} style={{ textTransform: 'capitalize' }}>
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="panel" style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Result</th>
              <th>Opponent</th>
              <th>Mode</th>
              <th>Accuracy</th>
              <th>Points</th>
              <th>Highlights</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  No completed matches yet. Play a game to build your archive!
                </td>
              </tr>
            ) : (
              filtered.map((m) => (
                <tr key={m.id}>
                  <td>
                    <span
                      className="pill"
                      style={{
                        textTransform: 'uppercase',
                        color: m.result === 'win' ? '#4ade80' : m.result === 'loss' ? '#f87171' : '#cbd5e1',
                      }}
                    >
                      {m.result}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <RankBadge rankId={m.opponent.rankId} size="sm" />
                      <div>
                        <div style={{ fontWeight: 600 }}>{m.opponent.username}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {m.opponent.isAi ? 'AI Opponent' : m.opponent.playerCode}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td style={{ textTransform: 'capitalize', fontSize: '0.84rem' }}>
                    {m.mode} · <span className="font-mono">{m.timeControlId}</span>
                  </td>
                  <td className="font-mono">{m.accuracy !== null ? `${m.accuracy}%` : '—'}</td>
                  <td className="font-mono" style={{ color: m.pointsDelta > 0 ? '#4ade80' : m.pointsDelta < 0 ? '#f87171' : 'var(--text-muted)' }}>
                    {m.mode === 'ranked' ? (m.pointsDelta > 0 ? `+${m.pointsDelta}` : m.pointsDelta) : '—'}
                  </td>
                  <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    !! {m.brilliantCount} · ?? {m.blunderCount} · Sac {m.sacrificeCount}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => openAnalysis(m.id)}>
                      <BarChart3 size={14} /> Analyze
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
