import React from 'react';
import { getRankById, type RankId } from '@shared/ranks';

export const RankBadge: React.FC<{
  rankId: RankId;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showLabel?: boolean;
}> = ({ rankId, size = 'md', showLabel = false }) => {
  const rank = getRankById(rankId);
  const dims = size === 'sm' ? 26 : size === 'lg' ? 52 : size === 'xl' ? 92 : 36;
  const fontSize = size === 'sm' ? 11 : size === 'lg' ? 18 : size === 'xl' ? 34 : 13;

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span
        style={{
          width: dims,
          height: dims,
          borderRadius: '28%',
          transform: 'rotate(45deg)',
          background: `linear-gradient(135deg, ${rank.gradient[0]}, ${rank.gradient[1]})`,
          border: `1.5px solid ${rank.accent}`,
          boxShadow: `0 0 ${size === 'xl' ? 36 : 14}px ${rank.badgeGlow}`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
        title={`${rank.name} Rank`}
      >
        <span
          className="font-display"
          style={{
            transform: 'rotate(-45deg)',
            color: '#0c0d12',
            fontWeight: 800,
            fontSize,
            lineHeight: 1,
          }}
        >
          {rank.iconSymbol}
        </span>
      </span>
      {showLabel && (
        <span style={{ fontWeight: 600, color: rank.accent, fontSize: size === 'sm' ? '0.78rem' : '0.9rem' }}>
          {rank.name}
        </span>
      )}
    </span>
  );
};

export const AVATAR_OPTIONS = [
  { id: 'crown', label: 'Crown', glyph: '♛', bg: 'linear-gradient(135deg,#6e4e18,#d4af37)' },
  { id: 'knight', label: 'Knight', glyph: '♞', bg: 'linear-gradient(135deg,#2a3b4c,#89b4d8)' },
  { id: 'rook', label: 'Citadel', glyph: '♜', bg: 'linear-gradient(135deg,#3d2c22,#c48853)' },
  { id: 'bishop', label: 'Oracle', glyph: '♝', bg: 'linear-gradient(135deg,#1d4a3f,#45c799)' },
  { id: 'diamond', label: 'Prism', glyph: '◆', bg: 'linear-gradient(135deg,#174c66,#67d4ef)' },
  { id: 'flame', label: 'Ember', glyph: '▲', bg: 'linear-gradient(135deg,#5a1d17,#e05a47)' },
  { id: 'star', label: 'Astral', glyph: '✦', bg: 'linear-gradient(135deg,#21356e,#7da2f7)' },
  { id: 'shield', label: 'Warden', glyph: '⛨', bg: 'linear-gradient(135deg,#3b3228,#a89275)' },
  { id: 'snowflake', label: 'Frost', glyph: '❄', bg: 'linear-gradient(135deg,#39526b,#cfe4f7)' },
  { id: 'emerald', label: 'Mystic', glyph: '◈', bg: 'linear-gradient(135deg,#164736,#4fd9a7)' },
  { id: 'apex', label: 'Apex', glyph: '♔', bg: 'linear-gradient(135deg,#6e571d,#f5e2a8)' },
];

export const AvatarBadge: React.FC<{ avatarId: string; size?: number; online?: boolean; isAi?: boolean }> = ({
  avatarId,
  size = 40,
  online,
  isAi,
}) => {
  const opt = AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];
  return (
    <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      <span
        style={{
          width: size,
          height: size,
          borderRadius: '12px',
          background: opt.bg,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: size * 0.5,
          color: '#0e0f14',
          fontWeight: 700,
          border: '1px solid rgba(255,255,255,0.22)',
          boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
        }}
      >
        {opt.glyph}
      </span>
      {isAi && (
        <span
          style={{
            position: 'absolute',
            bottom: -4,
            right: -6,
            background: '#1e293b',
            color: '#93c5fd',
            fontSize: 9,
            fontWeight: 800,
            padding: '1px 4px',
            borderRadius: 4,
            border: '1px solid rgba(147,197,253,0.4)',
          }}
        >
          AI
        </span>
      )}
      {!isAi && online !== undefined && (
        <span
          style={{
            position: 'absolute',
            bottom: -2,
            right: -2,
            width: 11,
            height: 11,
            borderRadius: '50%',
            background: online ? '#4ade80' : '#64748b',
            border: '2px solid #0e1015',
          }}
        />
      )}
    </span>
  );
};
