import React from 'react';
import { Volume2, VolumeX, Sliders, LogOut, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { soundEngine } from '../audio/SoundEngine';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, logout } = useApp();

  const sliderRow = (label: string, key: 'masterVolume' | 'moveSoundsVolume' | 'notifSoundsVolume' | 'musicVolume') => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
        <span>{label}</span>
        <span className="font-mono" style={{ color: 'var(--accent)' }}>{Math.round(settings[key] * 100)}%</span>
      </div>
      <input
        type="range"
        className="slider"
        min={0}
        max={1}
        step={0.01}
        value={settings[key]}
        onChange={(e) => updateSettings({ [key]: Number(e.target.value) })}
      />
    </div>
  );

  return (
    <div style={{ maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div>
        <h1 className="font-display" style={{ fontSize: '2rem' }}>Settings</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
          Configure audio mixing, 3D rendering quality, gameplay preferences, and analysis privacy.
        </p>
      </div>

      {/* Audio Mixer */}
      <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Volume2 size={18} style={{ color: 'var(--accent)' }} /> Audio Mixer
          </h3>
          <button
            className={`btn btn-sm ${settings.muted ? 'btn-danger' : 'btn-secondary'}`}
            onClick={() => updateSettings({ muted: !settings.muted })}
          >
            {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            {settings.muted ? 'Unmute All' : 'Mute All'}
          </button>
        </div>

        {sliderRow('Master Volume', 'masterVolume')}
        {sliderRow('Piece Move & Capture Sounds', 'moveSoundsVolume')}
        {sliderRow('Notification, Sacrifice & Rank Sounds', 'notifSoundsVolume')}
        {sliderRow('Theme Ambient Atmosphere', 'musicVolume')}

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Preview Sound Effects
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary btn-sm" onClick={() => soundEngine.playMove()}>Wood Move</button>
            <button className="btn btn-secondary btn-sm" onClick={() => soundEngine.playCapture()}>Wood Capture</button>
            <button className="btn btn-secondary btn-sm" onClick={() => soundEngine.playCastle()}>Wood Castle</button>
            <button className="btn btn-secondary btn-sm" onClick={() => soundEngine.playBrilliant()}>Brilliant !!</button>
            <button className="btn btn-secondary btn-sm" onClick={() => soundEngine.playBlunder()}>Blunder ??</button>
            <button className="btn btn-secondary btn-sm" onClick={() => soundEngine.playSacrifice('knight_sacrifice')}>Knight Sac</button>
            <button className="btn btn-secondary btn-sm" onClick={() => soundEngine.playSacrifice('rook_sacrifice')}>Rook Sac</button>
            <button className="btn btn-secondary btn-sm" onClick={() => soundEngine.playSacrifice('queen_sacrifice')}>Queen Sac</button>
            <button className="btn btn-secondary btn-sm" onClick={() => soundEngine.playRankPromotion()}>Rank Up</button>
          </div>
        </div>
      </div>

      {/* Board & Graphics */}
      <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sliders size={18} style={{ color: 'var(--accent)' }} /> 3D Board & Gameplay
        </h3>

        <div className="grid-2">
          <div>
            <label className="label">Graphics Quality</label>
            <select
              className="input"
              value={settings.graphicsQuality}
              onChange={(e) => updateSettings({ graphicsQuality: e.target.value as any })}
            >
              <option value="high" style={{ background: '#12151c' }}>High (Full Shadows & DPR)</option>
              <option value="medium" style={{ background: '#12151c' }}>Medium (Balanced)</option>
              <option value="low" style={{ background: '#12151c' }}>Low (Battery Saver)</option>
            </select>
          </div>
          <div>
            <label className="label">Piece Animation Speed</label>
            <select
              className="input"
              value={settings.animationSpeed}
              onChange={(e) => updateSettings({ animationSpeed: e.target.value as any })}
            >
              <option value="fast" style={{ background: '#12151c' }}>Fast</option>
              <option value="normal" style={{ background: '#12151c' }}>Normal</option>
              <option value="cinematic" style={{ background: '#12151c' }}>Cinematic</option>
            </select>
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.9rem' }}>
          <input type="checkbox" checked={settings.showCoordinates} onChange={(e) => updateSettings({ showCoordinates: e.target.checked })} />
          Show algebraic coordinates on 3D board frame
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.9rem' }}>
          <input type="checkbox" checked={settings.showLegalMoves} onChange={(e) => updateSettings({ showLegalMoves: e.target.checked })} />
          Highlight legal destination squares
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.9rem' }}>
          <input type="checkbox" checked={settings.autoQueen} onChange={(e) => updateSettings({ autoQueen: e.target.checked })} />
          Auto-promote pawns to Queen
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.9rem' }}>
          <input type="checkbox" checked={settings.sharePostGameAnalysis} onChange={(e) => updateSettings({ sharePostGameAnalysis: e.target.checked })} />
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} style={{ color: 'var(--accent)' }} /> Allow opponent to view my move analysis post-game (never during live play)
          </span>
        </label>
      </div>

      <div className="panel panel-pad-sm" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Sign out of your Sovereign account on this device.</span>
        <button className="btn btn-danger" onClick={logout}>
          <LogOut size={16} /> Sign Out
        </button>
      </div>
    </div>
  );
};
