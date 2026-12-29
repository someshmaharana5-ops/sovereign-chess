import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { RankPromotionCinematic } from './components/ui/RankPromotionCinematic';
import { SplashPage } from './pages/SplashPage';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { MatchmakingPage } from './pages/MatchmakingPage';
import { GamePage } from './pages/GamePage';
import { ResultPage } from './pages/ResultPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { AiSelectPage } from './pages/AiSelectPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { FriendsPage } from './pages/FriendsPage';
import { ProfilePage } from './pages/ProfilePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ThemesPage } from './pages/ThemesPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import { X } from 'lucide-react';

const ToastStack: React.FC = () => {
  const { toasts, removeToast } = useApp();
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="toast-item"
          style={{
            borderColor:
              t.tone === 'success'
                ? 'rgba(74,222,128,0.4)'
                : t.tone === 'danger'
                  ? 'rgba(248,113,113,0.45)'
                  : t.tone === 'warning'
                    ? 'rgba(250,204,21,0.4)'
                    : 'var(--border)',
          }}
        >
          <span style={{ flex: 1 }}>{t.message}</span>
          {t.action && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                t.action!.onClick();
                removeToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button
            className="btn btn-ghost btn-sm"
            style={{ padding: 4 }}
            onClick={() => removeToast(t.id)}
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};

const RouterView: React.FC = () => {
  const { screen, profile, localMode, promotionEvent, applyTheme, dismissPromotion, navigate } = useApp();

  // Unauthenticated screens
  if (screen === 'splash') return <SplashPage />;
  if (screen === 'auth' || (!profile && !localMode)) return <AuthPage />;

  const renderScreen = () => {
    switch (screen) {
      case 'home': return <HomePage />;
      case 'matchmaking': return <MatchmakingPage />;
      case 'game': return <GamePage />;
      case 'result': return <ResultPage />;
      case 'analysis': return <AnalysisPage />;
      case 'ai_select': return <AiSelectPage />;
      case 'puzzles': return <PuzzlesPage />;
      case 'friends': return <FriendsPage />;
      case 'profile': return <ProfilePage />;
      case 'leaderboard': return <LeaderboardPage />;
      case 'themes': return <ThemesPage />;
      case 'history': return <HistoryPage />;
      case 'settings': return <SettingsPage />;
      default: return <HomePage />;
    }
  };

  return (
    <AppShell>
      {renderScreen()}
      {promotionEvent && (
        <RankPromotionCinematic
          event={promotionEvent}
          onApplyTheme={(tid) => applyTheme(tid)}
          onClose={() => {
            dismissPromotion();
            navigate('home');
          }}
        />
      )}
    </AppShell>
  );
};

export default function App() {
  return (
    <AppProvider>
      <RouterView />
      <ToastStack />
    </AppProvider>
  );
}
