import React, { useState } from 'react';
import {
  Home,
  Swords,
  Cpu,
  Users,
  Puzzle,
  Trophy,
  Palette,
  History,
  User,
  Settings,
  Menu,
  X,
  Volume2,
  VolumeX,
  LogOut,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { AppScreen } from '@shared/types';
import { AvatarBadge, RankBadge } from '../ui/Badges';

const NAV_ITEMS: Array<{ id: AppScreen; label: string; icon: React.ComponentType<any> }> = [
  { id: 'home', label: 'Dashboard', icon: Home },
  { id: 'matchmaking', label: 'Play Online', icon: Swords },
  { id: 'ai_select', label: 'Computer AI', icon: Cpu },
  { id: 'friends', label: 'Friends & Rooms', icon: Users },
  { id: 'puzzles', label: 'Daily Puzzles', icon: Puzzle },
  { id: 'leaderboard', label: 'Rankings', icon: Trophy },
  { id: 'themes', label: 'Themes', icon: Palette },
  { id: 'history', label: 'Match History', icon: History },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { screen, navigate, profile, settings, updateSettings, logout } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isFullscreen = screen === 'game';

  return (
    <div className="app-shell">
      {!isFullscreen && (
        <div className="mobile-topbar">
          <button className="btn btn-ghost btn-sm" onClick={() => setDrawerOpen((v) => !v)} aria-label="Menu">
            {drawerOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <span className="brand-title">SOVEREIGN</span>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => updateSettings({ muted: !settings.muted })}
            aria-label="Toggle Mute"
          >
            {settings.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      )}

      {!isFullscreen && (
        <aside className={`sidebar ${drawerOpen ? 'open' : ''}`}>
          <div className="brand-lockup" onClick={() => navigate('home')}>
            <div className="brand-mark font-display">♛</div>
            <div>
              <div className="brand-title">SOVEREIGN</div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', letterSpacing: '0.12em' }}>
                3D CHESS
              </div>
            </div>
          </div>

          <nav className="nav-group">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  id={`nav-${item.id}`}
                  className={`nav-item ${screen === item.id ? 'active' : ''}`}
                  onClick={() => {
                    navigate(item.id);
                    setDrawerOpen(false);
                  }}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {profile && (
            <div className="sidebar-footer">
              <button
                className="nav-item"
                style={{ padding: '8px 10px' }}
                onClick={() => {
                  navigate('profile');
                  setDrawerOpen(false);
                }}
              >
                <AvatarBadge avatarId={profile.avatarId} size={34} online />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {profile.username}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {profile.rankPoints} pts
                  </div>
                </div>
                <RankBadge rankId={profile.rankId} size="sm" />
              </button>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => updateSettings({ muted: !settings.muted })}
                >
                  {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  {settings.muted ? 'Muted' : 'Audio'}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={logout} title="Sign Out">
                  <LogOut size={15} />
                </button>
              </div>
            </div>
          )}
        </aside>
      )}

      {drawerOpen && (
        <div
          onClick={() => setDrawerOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 35 }}
        />
      )}

      <main className={`main-content ${isFullscreen ? 'fullscreen' : ''}`}>{children}</main>
    </div>
  );
};
