import React, { useEffect, useState } from 'react';
import { Trophy, Users, Puzzle } from 'lucide-react';
import { RANK_TIERS } from '@shared/ranks';
import { apiFetch } from '../lib/api';
import { AvatarBadge, RankBadge } from '../components/ui/Badges';
import type { PlayerSummary } from '@shared/types';

export const LeaderboardPage: React.FC = () => {
  const [tab, setTab] = useState<'global' | 'friends' | 'puzzles'>('global');
  const [rows, setRows] = useState<Array<PlayerSummary & { puzzleXp?: number; puzzleStreak?: number }>>([]);

  useEffect(() => {
    apiFetch<{ players: any[] }>(`/leaderboard/${tab}`)
      .then((res) => setRows(res.players))
      .catch(() => setRows([]));
  }, [tab]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="font-display" style={{ fontSize: '2rem' }}>Rankings & Leaderboard</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            Season S1-2026 competitive standings. Only verified human accounts appear here.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={`btn btn-sm ${tab === 'global' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('global')}>
            <Trophy size={15} /> Global
          </button>
          <button className={`btn btn-sm ${tab === 'friends' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('friends')}>
            <Users size={15} /> Friends
          </button>
          <button className={`btn btn-sm ${tab === 'puzzles' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('puzzles')}>
            <Puzzle size={15} /> Puzzle XP
          </button>
        </div>
      </div>

      {/* Rank Tier Threshold Reference */}
      <div className="grid-4">
        {RANK_TIERS.map((tier) => (
          <div key={tier.id} className="panel panel-pad-sm" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <RankBadge rankId={tier.id} size="md" />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: tier.accent }}>{tier.name}</div>
              <div className="font-mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {tier.maxPoints !== null ? `${tier.minPoints}–${tier.maxPoints} pts` : `${tier.minPoints}+ pts`}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="panel" style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Player</th>
              <th>Rank</th>
              <th>{tab === 'puzzles' ? 'Puzzle XP' : 'Points'}</th>
              <th>Record</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
                  No players listed in this tab yet.
                </td>
              </tr>
            ) : (
              rows.map((p, i) => (
                <tr key={p.id}>
                  <td className="font-mono" style={{ fontWeight: 700, color: i < 3 ? 'var(--accent)' : 'var(--text-muted)' }}>
                    {i + 1}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <AvatarBadge avatarId={p.avatarId} size={32} online={p.online} />
                      <div>
                        <div style={{ fontWeight: 600 }}>{p.username}</div>
                        <div className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{p.playerCode}</div>
                      </div>
                    </div>
                  </td>
                  <td><RankBadge rankId={p.rankId} size="sm" showLabel /></td>
                  <td className="font-mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                    {tab === 'puzzles' ? `${p.puzzleXp ?? 0} XP` : `${p.rankPoints} pts`}
                  </td>
                  <td className="font-mono" style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                    {p.wins ?? 0}W · {p.losses ?? 0}L · {p.draws ?? 0}D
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
