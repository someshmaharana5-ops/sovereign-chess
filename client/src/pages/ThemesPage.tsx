import React, { useState } from 'react';
import { Lock, CheckCircle2 } from 'lucide-react';
import { THEME_LIST } from '@shared/themes';
import { useApp } from '../context/AppContext';
import { ChessBoard3D } from '../components/chess3d/ChessBoard3D';
import { RankBadge } from '../components/ui/Badges';

const PREVIEW_FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

export const ThemesPage: React.FC = () => {
  const { profile, applyTheme, pushToast } = useApp();
  const [inspectId, setInspectId] = useState(profile?.activeThemeId || 'bronze');

  if (!profile) return null;
  const inspecting = THEME_LIST.find((t) => t.id === inspectId) || THEME_LIST[0];
  const isUnlocked = profile.unlockedThemes.includes(inspecting.id) || inspecting.id === 'bronze';
  const isActive = profile.activeThemeId === inspecting.id;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div>
        <h1 className="font-display" style={{ fontSize: '2rem' }}>Rank-Based 3D Themes</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
          Every rank unlocks a bespoke chessboard, sculpted pieces, lighting, particles, and ambient soundscape. Unlocked themes remain yours permanently.
        </p>
      </div>

      {/* Live Interactive 3D Preview Stage */}
      <div className="panel" style={{ overflow: 'hidden' }}>
        <div style={{ height: 340 }}>
          <ChessBoard3D fen={PREVIEW_FEN} orientation="w" theme={inspecting} previewMode graphicsQuality="medium" />
        </div>
        <div style={{ padding: '18px 24px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <RankBadge rankId={inspecting.id} size="lg" />
            <div>
              <h2 className="font-display" style={{ fontSize: '1.45rem' }}>{inspecting.name}</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>{inspecting.tagline}</p>
            </div>
          </div>

          {isActive ? (
            <span className="btn btn-secondary" style={{ color: '#4ade80', borderColor: '#4ade80' }}>
              <CheckCircle2 size={16} /> Currently Equipped
            </span>
          ) : isUnlocked ? (
            <button
              className="btn btn-primary"
              onClick={async () => {
                try {
                  await applyTheme(inspecting.id);
                } catch (err: any) {
                  pushToast(err.message, 'danger');
                }
              }}
            >
              Equip {inspecting.name}
            </button>
          ) : (
            <span className="btn btn-secondary" style={{ opacity: 0.75, cursor: 'default' }}>
              <Lock size={15} /> Reach {inspecting.rankName} ({inspecting.minPoints} pts)
            </span>
          )}
        </div>
      </div>

      {/* Theme Selector Grid */}
      <div className="grid-4">
        {THEME_LIST.map((t) => {
          const owned = profile.unlockedThemes.includes(t.id) || t.id === 'bronze';
          const selected = t.id === inspectId;
          return (
            <button
              key={t.id}
              onClick={() => setInspectId(t.id)}
              className="panel panel-pad-sm"
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                borderColor: selected ? t.ui.accent : 'var(--border)',
                opacity: owned ? 1 : 0.72,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ height: 42, borderRadius: 10, overflow: 'hidden', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', border: '1px solid rgba(255,255,255,0.1)' }}>
                <div style={{ background: t.board.lightSquare }} />
                <div style={{ background: t.board.darkSquare }} />
                <div style={{ background: t.board.frameAccent }} />
                <div style={{ background: t.environment.backgroundTop }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{t.name}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {t.rankName} · {t.minPoints}+ pts
                  </div>
                </div>
                {owned ? (
                  <CheckCircle2 size={16} style={{ color: '#4ade80' }} />
                ) : (
                  <Lock size={15} style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
