import React from 'react';
import { Swords, Cpu, Users, Puzzle, Trophy, Palette, MonitorSmartphone, ArrowRight, Flame } from 'lucide-react';
import { getRankProgress } from '@shared/ranks';
import { useApp } from '../context/AppContext';
import { AvatarBadge, RankBadge } from '../components/ui/Badges';
import { THEMES } from '@shared/themes';

export const HomePage: React.FC = () => {
  const { profile, navigate, setLocalMode, setActiveGame, activeGame } = useApp();
  if (!profile) return null;

  const progress = getRankProgress(profile.rankPoints);
  const currentTheme = THEMES[profile.activeThemeId];

  const primaryModes = [
    {
      id: 'play-online',
      title: 'Play Online',
      desc: 'Ranked matchmaking paired by hidden MMR. Win +8, Loss -7, Draw 0.',
      icon: Swords,
      cta: 'Find Match',
      onClick: () => navigate('matchmaking'),
    },
    {
      id: 'play-computer',
      title: 'Play Computer',
      desc: 'Challenge 8 Stockfish 16 AI tiers with live private feedback.',
      icon: Cpu,
      cta: 'Choose AI',
      onClick: () => navigate('ai_select'),
    },
    {
      id: 'play-friends',
      title: 'Play With Friends',
      desc: 'Private room codes, direct invitations, and custom time controls.',
      icon: Users,
      cta: 'Open Rooms',
      onClick: () => navigate('friends'),
    },
    {
      id: 'play-local',
      title: 'Local Two-Player',
      desc: 'Offline pass-and-play on one device with Undo support.',
      icon: MonitorSmartphone,
      cta: 'Start Local',
      onClick: () => {
        setActiveGame(null);
        setLocalMode(true);
        navigate('game');
      },
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Reconnect Banner if player has an active game */}
      {activeGame && activeGame.status === 'active' && (
        <div
          className="panel panel-pad-sm"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderColor: 'var(--accent)', gap: 12, flexWrap: 'wrap' }}
        >
          <div>
            <strong style={{ color: 'var(--accent)' }}>Active match in progress</strong>
            <span style={{ color: 'var(--text-secondary)', marginLeft: 10, fontSize: '0.88rem' }}>
              {activeGame.white.username} vs {activeGame.black.username} ({activeGame.timeControlId})
            </span>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => navigate('game')}>
            Rejoin Match <ArrowRight size={15} />
          </button>
        </div>
      )}

      {/* Hero Profile Header */}
      <section className="panel panel-pad" style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 1.4fr) minmax(240px, 1fr)', gap: 28, alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
          <AvatarBadge avatarId={profile.avatarId} size={74} online />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 className="font-display" style={{ fontSize: '1.9rem', fontWeight: 700 }}>{profile.username}</h1>
              <span className="pill font-mono">{profile.playerCode}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8, color: 'var(--text-secondary)', fontSize: '0.88rem', flexWrap: 'wrap' }}>
              <RankBadge rankId={profile.rankId} size="sm" showLabel />
              <span>Theme: <strong style={{ color: 'var(--text-primary)' }}>{currentTheme.name}</strong></span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Flame size={14} style={{ color: '#fb923c' }} /> {profile.currentStreak} win streak
              </span>
            </div>
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {progress.next ? `Next: ${progress.next.name}` : 'Apex Grandmaster'}
            </span>
            <span className="font-mono" style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent)' }}>
              {profile.rankPoints} pts
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 6 }}>
            <span>{progress.percent}% to next rank</span>
            <span>{progress.next ? `${progress.pointsToNext} pts needed` : 'Top tier achieved'}</span>
          </div>
        </div>
      </section>

      {/* Primary Play Modes */}
      <section>
        <h2 className="font-display" style={{ fontSize: '1.18rem', marginBottom: 14 }}>Choose Your Arena</h2>
        <div className="grid-4">
          {primaryModes.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                id={m.id}
                className="panel panel-pad"
                onClick={m.onClick}
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  transition: 'transform 0.2s, border-color 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-3px)';
                  e.currentTarget.style.borderColor = 'var(--accent)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.borderColor = 'var(--border)';
                }}
              >
                <div style={{ width: 42, height: 42, borderRadius: 12, background: 'var(--accent-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}>
                  <Icon size={21} />
                </div>
                <div style={{ flex: 1 }}>
                  <h3 style={{ fontSize: '1.08rem', marginBottom: 6 }}>{m.title}</h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{m.desc}</p>
                </div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--accent)', fontSize: '0.84rem', fontWeight: 600 }}>
                  {m.cta} <ArrowRight size={14} />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Secondary Row: Daily Puzzle, Leaderboard, Themes, Stats */}
      <div className="grid-3">
        <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent)', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
              <Puzzle size={15} /> Daily Tactics
            </div>
            <h3 style={{ fontSize: '1.15rem', marginBottom: 6 }}>Daily Chess Puzzle</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Sharpen forks, pins, skewers, and checkmates. Current streak: <strong>{profile.puzzleStreak} days</strong> ({profile.puzzleXp} XP).
            </p>
          </div>
          <button className="btn btn-secondary" onClick={() => navigate('puzzles')}>
            Solve Today’s Puzzle <ArrowRight size={15} />
          </button>
        </div>

        <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent)', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
              <Trophy size={15} /> Season S1-2026
            </div>
            <h3 style={{ fontSize: '1.15rem', marginBottom: 6 }}>Global & Friends Rankings</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Track competitive standings across all eight ranks from Bronze to Grandmaster.
            </p>
          </div>
          <button className="btn btn-secondary" onClick={() => navigate('leaderboard')}>
            View Leaderboard <ArrowRight size={15} />
          </button>
        </div>

        <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent)', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
              <Palette size={15} /> 3D Collection
            </div>
            <h3 style={{ fontSize: '1.15rem', marginBottom: 6 }}>{profile.unlockedThemes.length} / 8 Themes Unlocked</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Every reached rank permanently unlocks its unique 3D board, pieces, lighting, and soundscape.
            </p>
          </div>
          <button className="btn btn-secondary" onClick={() => navigate('themes')}>
            Browse Themes <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* Quick Stats */}
      <section className="grid-4">
        {[
          { label: 'Total Matches', value: profile.totalMatches },
          { label: 'Win Rate', value: `${profile.winRate}%` },
          { label: 'Hidden MMR', value: profile.mmr },
          { label: 'Best Win Streak', value: profile.bestStreak },
        ].map((stat) => (
          <div key={stat.label} className="panel panel-pad-sm" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
              {stat.label}
            </div>
            <div className="font-mono" style={{ fontSize: '1.45rem', fontWeight: 700 }}>{stat.value}</div>
          </div>
        ))}
      </section>
    </div>
  );
};
