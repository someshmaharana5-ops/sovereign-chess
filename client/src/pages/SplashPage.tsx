import React from 'react';
import { ChevronRight, Shield, Sparkles, Swords } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { HeroPiece3D } from '../components/chess3d/HeroPiece3D';

export const SplashPage: React.FC = () => {
  const { activeTheme, profile, navigate, bootLoading } = useApp();

  return (
    <div
      className="splash-grid"
      style={{
        minHeight: '100vh',
        alignItems: 'center',
        padding: '40px clamp(24px, 6vw, 96px)',
        gap: 40,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div style={{ maxWidth: 580, zIndex: 2 }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            color: 'var(--accent)',
            fontSize: '0.78rem',
            fontWeight: 700,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            marginBottom: 18,
          }}
        >
          <Sparkles size={14} /> 3D Competitive Chess Platform
        </div>

        <h1
          className="font-display"
          style={{
            fontSize: 'clamp(2.8rem, 6vw, 5.2rem)',
            fontWeight: 800,
            letterSpacing: '0.06em',
            lineHeight: 1.05,
            marginBottom: 20,
          }}
        >
          SOVEREIGN
        </h1>

        <p style={{ fontSize: '1.08rem', color: 'var(--text-secondary)', lineHeight: 1.65, marginBottom: 34, maxWidth: 490 }}>
          Master real-time 3D chess with Stockfish 16 analysis, private move feedback, cinematic piece sacrifices, and eight permanently unlockable kingdom themes as you ascend from Bronze to Grandmaster.
        </p>

        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 42 }}>
          <button
            id="splash-enter-btn"
            className="btn btn-primary btn-lg"
            disabled={bootLoading}
            onClick={() => navigate(profile ? 'home' : 'auth')}
          >
            {profile ? 'Enter Dashboard' : 'Play Now'}
            <ChevronRight size={18} />
          </button>
          <button
            className="btn btn-secondary btn-lg"
            onClick={() => {
              navigate(profile ? 'matchmaking' : 'auth');
            }}
          >
            <Swords size={18} /> Ranked Arena
          </button>
        </div>

        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Shield size={15} style={{ color: 'var(--accent)' }} /> Server-Authoritative Clocks
          </span>
          <span>Stockfish 16 Engine</span>
          <span>8 Rank Themes</span>
        </div>
      </div>

      <div style={{ height: 'min(74vh, 620px)', width: '100%', position: 'relative' }}>
        <HeroPiece3D theme={activeTheme} />
      </div>
    </div>
  );
};
