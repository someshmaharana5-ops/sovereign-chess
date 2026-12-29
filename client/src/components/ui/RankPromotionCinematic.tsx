import React, { useEffect, useState } from 'react';
import { getRankById } from '@shared/ranks';
import { THEMES } from '@shared/themes';
import type { RankPromotionEvent } from '@shared/types';
import { RankBadge } from './Badges';
import { ArrowRight, Sparkles } from 'lucide-react';

export const RankPromotionCinematic: React.FC<{
  event: RankPromotionEvent;
  onApplyTheme: (themeId: any) => void;
  onClose: () => void;
}> = ({ event, onApplyTheme, onClose }) => {
  const [stage, setStage] = useState<'old' | 'transform' | 'reveal'>('old');
  const oldRank = getRankById(event.oldRankId);
  const newRank = getRankById(event.newRankId);
  const unlockedTheme = THEMES[event.newRankId];

  useEffect(() => {
    const t1 = setTimeout(() => setStage('transform'), 900);
    const t2 = setTimeout(() => setStage('reveal'), 1800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  return (
    <div className="modal-backdrop">
      <div className="promotion-stage" style={{ borderColor: newRank.accent }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: newRank.accent, fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.16em', marginBottom: 14 }}>
          <Sparkles size={15} /> Rank Promotion
        </div>
        <h2 className="font-display" style={{ fontSize: '2rem', marginBottom: 10 }}>
          {stage === 'reveal' ? `Welcome to ${newRank.name}!` : 'Ascending...'}
        </h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 34, fontSize: '0.94rem' }}>
          {event.oldPoints} pts → <strong style={{ color: newRank.accent }}>{event.newPoints} pts</strong>
        </p>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 28, marginBottom: 34, minHeight: 112 }}>
          <div style={{ opacity: stage === 'old' ? 1 : 0.35, transform: stage === 'transform' ? 'scale(0.8)' : 'scale(1)', transition: 'all 0.6s ease' }}>
            <RankBadge rankId={oldRank.id} size="lg" />
            <div style={{ marginTop: 12, fontSize: '0.78rem', color: 'var(--text-muted)' }}>{oldRank.name}</div>
          </div>

          <ArrowRight size={24} style={{ color: newRank.accent }} />

          <div
            style={{
              transform: stage === 'reveal' ? 'scale(1.12)' : 'scale(0.75)',
              opacity: stage === 'old' ? 0.25 : 1,
              transition: 'all 0.65s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <RankBadge rankId={newRank.id} size="xl" />
            <div style={{ marginTop: 18, fontWeight: 700, color: newRank.accent }}>{newRank.name}</div>
          </div>
        </div>

        {stage === 'reveal' && (
          <div style={{ padding: '16px 20px', borderRadius: 14, background: 'rgba(255,255,255,0.05)', border: `1px solid ${newRank.color}55`, marginBottom: 26 }}>
            <div style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-muted)', marginBottom: 4 }}>
              Theme Permanently Unlocked
            </div>
            <div className="font-display" style={{ fontSize: '1.25rem', color: newRank.accent }}>
              {unlockedTheme.name}
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              {unlockedTheme.tagline}
            </p>
          </div>
        )}

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary btn-lg"
            onClick={() => {
              onApplyTheme(newRank.id);
              onClose();
            }}
          >
            Equip {unlockedTheme.name}
          </button>
          <button className="btn btn-secondary btn-lg" onClick={onClose}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
};
