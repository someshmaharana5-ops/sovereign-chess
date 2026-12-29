import React from 'react';
import { Award, Flame, Trophy } from 'lucide-react';
import { getRankProgress } from '@shared/ranks';
import { THEMES } from '@shared/themes';
import { useApp } from '../context/AppContext';
import { AVATAR_OPTIONS, AvatarBadge, RankBadge } from '../components/ui/Badges';

export const ProfilePage: React.FC = () => {
  const { profile, updateAvatar } = useApp();
  if (!profile) return null;

  const progress = getRankProgress(profile.rankPoints);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="panel panel-pad" style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
        <AvatarBadge avatarId={profile.avatarId} size={86} online />
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h1 className="font-display" style={{ fontSize: '2.1rem' }}>{profile.username}</h1>
            <span className="pill font-mono">{profile.playerCode}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
            <RankBadge rankId={profile.rankId} size="md" showLabel />
            <span className="font-mono" style={{ color: 'var(--accent)', fontWeight: 700 }}>{profile.rankPoints} pts</span>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>Hidden MMR: {profile.mmr}</span>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>Fav: {profile.favouriteTimeControl}</span>
          </div>
          <div style={{ maxWidth: 380, marginTop: 12 }}>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${progress.percent}%` }} /></div>
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid-4">
        {[
          { label: 'Total Matches', value: profile.totalMatches },
          { label: 'Record (W / L / D)', value: `${profile.wins} / ${profile.losses} / ${profile.draws}` },
          { label: 'Win Percentage', value: `${profile.winRate}%` },
          { label: 'Streaks (Cur / Best)', value: `${profile.currentStreak} / ${profile.bestStreak}` },
        ].map((s) => (
          <div key={s.label} className="panel panel-pad-sm" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{s.label}</div>
            <div className="font-mono" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 4 }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Avatar Picker */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 14 }}>Choose Avatar Crest</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {AVATAR_OPTIONS.map((av) => (
            <button
              key={av.id}
              onClick={() => updateAvatar(av.id)}
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                background: av.bg,
                border: profile.avatarId === av.id ? '2px solid #fff' : '1px solid rgba(255,255,255,0.16)',
                fontSize: 22,
                color: '#0e0f14',
                cursor: 'pointer',
              }}
              title={av.label}
            >
              {av.glyph}
            </button>
          ))}
        </div>
      </div>

      <div className="grid-2">
        {/* Unlocked Themes */}
        <div className="panel panel-pad">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Trophy size={18} style={{ color: 'var(--accent)' }} /> Permanently Unlocked Themes ({profile.unlockedThemes.length}/8)
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {profile.unlockedThemes.map((tid) => (
              <span key={tid} className="pill" style={{ color: 'var(--accent)', border: '1px solid var(--border)' }}>
                {THEMES[tid]?.name}
              </span>
            ))}
          </div>
        </div>

        {/* Achievements */}
        <div className="panel panel-pad">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Award size={18} style={{ color: 'var(--accent)' }} /> Achievements ({profile.achievements.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {profile.achievements.map((a) => (
              <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                <Flame size={16} style={{ color: 'var(--accent)' }} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{a.title}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{a.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
