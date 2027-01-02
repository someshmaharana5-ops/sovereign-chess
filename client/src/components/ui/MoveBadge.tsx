import React from 'react';
import { CLASSIFICATION_META, type MoveClassification } from '@shared/analysis';

/**
 * Exact Chess.com-style circular move classification icon badges matching
 * Brilliant (!!), Blunder (??), Book, Forced (→), Miss (✕), Missed Win (—),
 * Inaccuracy (?!), Mistake (?), Good (✓), Excellent (thumbs-up), Best (★), Great (!).
 */
export const MoveBadge: React.FC<{
  classification: MoveClassification;
  size?: number;
  title?: string;
}> = ({ classification, size = 20, title }) => {
  const meta = CLASSIFICATION_META[classification];
  if (!meta) return null;

  return (
    <span
      title={title || meta.label}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: meta.badgeBg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxShadow: '0 2px 6px rgba(0,0,0,0.28)',
      }}
    >
      <svg viewBox="0 0 64 64" width={size} height={size} style={{ display: 'block' }}>
        {renderBadgeGlyphSvg(classification)}
      </svg>
    </span>
  );
};

function renderBadgeGlyphSvg(c: MoveClassification) {
  switch (c) {
    case 'brilliant':
      return (
        <text x="32" y="45" textAnchor="middle" fill="#fff" fontSize="34" fontWeight="900" fontFamily="Inter, Arial, sans-serif">
          !!
        </text>
      );
    case 'blunder':
      return (
        <text x="32" y="45" textAnchor="middle" fill="#fff" fontSize="33" fontWeight="900" fontFamily="Inter, Arial, sans-serif">
          ??
        </text>
      );
    case 'great':
      return (
        <text x="32" y="46" textAnchor="middle" fill="#fff" fontSize="38" fontWeight="900" fontFamily="Inter, Arial, sans-serif">
          !
        </text>
      );
    case 'mistake':
      return (
        <text x="32" y="46" textAnchor="middle" fill="#fff" fontSize="38" fontWeight="900" fontFamily="Inter, Arial, sans-serif">
          ?
        </text>
      );
    case 'inaccuracy':
      return (
        <text x="32" y="45" textAnchor="middle" fill="#fff" fontSize="32" fontWeight="900" fontFamily="Inter, Arial, sans-serif">
          ?!
        </text>
      );
    case 'book':
      return (
        <g fill="#fff">
          <path d="M16 19h14a3 3 0 0 1 2 1v24a3 3 0 0 0-2-1H16a2 2 0 0 1-2-2V21a2 2 0 0 1 2-2z" />
          <path d="M48 19H34a3 3 0 0 0-2 1v24a3 3 0 0 1 2-1h14a2 2 0 0 0 2-2V21a2 2 0 0 0-2-2z" />
        </g>
      );
    case 'forced':
      return (
        <path fill="#fff" d="M14 27h20v-9l16 14-16 14v-9H14z" />
      );
    case 'miss':
      return (
        <path
          fill="#fff"
          d="M21 15l11 11 11-11 6 6-11 11 11 11-6 6-11-11-11 11-6-6 11-11-11-11z"
        />
      );
    case 'missed_win':
      return <rect x="14" y="26" width="36" height="12" rx="3" fill="#fff" />;
    case 'good':
      return (
        <path
          fill="none"
          stroke="#fff"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M17 34l10 10 20-22"
        />
      );
    case 'excellent':
      return (
        <g fill="#fff">
          <rect x="14" y="28" width="9" height="19" rx="2" />
          <path d="M26 28l7-14c2-2 5 0 4 4l-2 9h10c3 0 5 3 4 6l-3 10c-1 3-3 4-6 4H26V28z" />
        </g>
      );
    case 'best':
      return (
        <path
          fill="#fff"
          d="M32 13l5.5 11.4 12.6 1.8-9.1 8.8 2.2 12.5L32 41.6 20.8 47.5l2.2-12.5-9.1-8.8 12.6-1.8z"
        />
      );
  }
}

/**
 * Generates a high-DPI 256×256 canvas texture matching the exact circular Chess.com
 * badge so it floats crisply on the top side of the moved piece in 3D space!
 */
export function drawMoveBadgeCanvas(classification: MoveClassification): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const meta = CLASSIFICATION_META[classification];

  // Outer soft shadow + crisp white hairline ring
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.arc(128, 124, 102, 0, Math.PI * 2);
  ctx.fillStyle = meta.badgeBg;
  ctx.fill();
  ctx.restore();

  // Subtle top glossy highlight for crisp 3D polish
  const grad = ctx.createLinearGradient(0, 22, 0, 140);
  grad.addColorStop(0, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath();
  ctx.arc(128, 124, 98, Math.PI, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp subtle white outer border
  ctx.beginPath();
  ctx.arc(128, 124, 101, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.stroke();

  // Draw crisp white glyph centered inside circle
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.2)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 3;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  switch (classification) {
    case 'brilliant':
      ctx.font = '900 124px Inter, Arial, sans-serif';
      ctx.fillText('!!', 128, 130);
      break;
    case 'blunder':
      ctx.font = '900 116px Inter, Arial, sans-serif';
      ctx.fillText('??', 128, 130);
      break;
    case 'great':
      ctx.font = '900 144px Inter, Arial, sans-serif';
      ctx.fillText('!', 128, 132);
      break;
    case 'mistake':
      ctx.font = '900 140px Inter, Arial, sans-serif';
      ctx.fillText('?', 128, 132);
      break;
    case 'inaccuracy':
      ctx.font = '900 110px Inter, Arial, sans-serif';
      ctx.fillText('?!', 128, 130);
      break;
    case 'book':
      // Open book left & right pages
      ctx.beginPath();
      ctx.roundRect(68, 82, 54, 82, 8);
      ctx.roundRect(134, 82, 54, 82, 8);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = meta.badgeBg;
      ctx.fillRect(122, 80, 12, 88);
      break;
    case 'forced':
      ctx.beginPath();
      ctx.moveTo(64, 102);
      ctx.lineTo(136, 102);
      ctx.lineTo(136, 70);
      ctx.lineTo(196, 124);
      ctx.lineTo(136, 178);
      ctx.lineTo(136, 146);
      ctx.lineTo(64, 146);
      ctx.closePath();
      ctx.fill();
      break;
    case 'miss':
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(86, 82);
      ctx.lineTo(170, 166);
      ctx.moveTo(170, 82);
      ctx.lineTo(86, 166);
      ctx.stroke();
      break;
    case 'missed_win':
      ctx.beginPath();
      ctx.roundRect(68, 104, 120, 40, 10);
      ctx.fill();
      break;
    case 'good':
      ctx.lineWidth = 28;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(76, 128);
      ctx.lineTo(112, 164);
      ctx.lineTo(182, 88);
      ctx.stroke();
      break;
    case 'excellent':
      // Crisp thumbs-up
      ctx.beginPath();
      ctx.roundRect(68, 114, 34, 62, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(110, 114);
      ctx.lineTo(136, 64);
      ctx.quadraticCurveTo(152, 60, 152, 82);
      ctx.lineTo(146, 110);
      ctx.lineTo(178, 110);
      ctx.quadraticCurveTo(194, 112, 190, 130);
      ctx.lineTo(178, 164);
      ctx.quadraticCurveTo(174, 176, 160, 176);
      ctx.lineTo(110, 176);
      ctx.closePath();
      ctx.fill();
      break;
    case 'best':
      // Crisp 5-point star
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 72 : 31;
        const x = 128 + Math.cos(ang) * r;
        const y = 126 + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      break;
  }

  ctx.restore();
  return canvas;
}
