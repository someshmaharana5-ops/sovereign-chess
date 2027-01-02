import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { THEMES, type ThemeConfig } from '@shared/themes';
import {
  DEFAULT_SETTINGS,
  type ActiveGameState,
  type AppScreen,
  type GameInviteItem,
  type PlayerProfile,
  type PlayerSettings,
  type PrivateMoveEvaluation,
  type RankPromotionEvent,
} from '@shared/types';
import { apiFetch, getStoredToken, setStoredToken } from '../lib/api';
import { soundEngine } from '../audio/SoundEngine';

interface ToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'warning' | 'danger';
  action?: { label: string; onClick: () => void };
}

interface MatchmakingState {
  active: boolean;
  timeControlId: string;
  joinedAt: number | null;
  suggestedAi: { id: string; username: string; title: string; ratingLabel: number; rankName: string } | null;
}

interface AppContextValue {
  screen: AppScreen;
  navigate: (next: AppScreen) => void;
  token: string | null;
  profile: PlayerProfile | null;
  settings: PlayerSettings;
  activeTheme: ThemeConfig;
  socket: Socket | null;
  activeGame: ActiveGameState | null;
  setActiveGame: (g: ActiveGameState | null) => void;
  localMode: boolean;
  setLocalMode: (v: boolean) => void;
  localTimeControlId: string;
  setLocalTimeControlId: (id: string) => void;
  analysisGameId: string | null;
  openAnalysis: (gameId: string) => void;
  privateEval: PrivateMoveEvaluation | null;
  clearPrivateEval: () => void;
  promotionEvent: RankPromotionEvent | null;
  dismissPromotion: () => void;
  matchmaking: MatchmakingState;
  startMatchmaking: (timeControlId: string) => void;
  cancelMatchmaking: () => void;
  startAiMatch: (opts: { aiId?: string; timeControlId: string; playerColor?: 'w' | 'b' | 'random'; liveFeedbackEnabled?: boolean }) => void;
  invites: GameInviteItem[];
  dismissInvite: (id: string) => void;
  refreshProfile: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { email: string; username: string; password: string; avatarId?: string }) => Promise<void>;
  logout: () => void;
  updateSettings: (patch: Partial<PlayerSettings>) => Promise<void>;
  applyTheme: (themeId: ThemeConfig['id']) => Promise<void>;
  updateAvatar: (avatarId: string) => Promise<void>;
  pushToast: (message: string, tone?: ToastItem['tone'], action?: ToastItem['action']) => void;
  toasts: ToastItem[];
  removeToast: (id: string) => void;
  bootLoading: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

function applyThemeCssVars(theme: ThemeConfig): void {
  const root = document.documentElement;
  root.style.setProperty('--bg-primary', theme.ui.bgPrimary);
  root.style.setProperty('--bg-secondary', theme.ui.bgSecondary);
  root.style.setProperty('--bg-surface', theme.ui.bgSurface);
  root.style.setProperty('--bg-elevated', theme.ui.bgElevated);
  root.style.setProperty('--border', theme.ui.border);
  root.style.setProperty('--accent', theme.ui.accent);
  root.style.setProperty('--accent-hover', theme.ui.accentHover);
  root.style.setProperty('--accent-muted', theme.ui.accentMuted);
  root.style.setProperty('--text-primary', theme.ui.textPrimary);
  root.style.setProperty('--text-secondary', theme.ui.textSecondary);
  root.style.setProperty('--text-muted', theme.ui.textMuted);
  root.style.setProperty('--hero-glow', theme.ui.heroGlow);
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [screen, setScreen] = useState<AppScreen>('splash');
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [settings, setSettings] = useState<PlayerSettings>(DEFAULT_SETTINGS);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [activeGame, setActiveGame] = useState<ActiveGameState | null>(null);
  const [localMode, setLocalMode] = useState(false);
  const [localTimeControlId, setLocalTimeControlId] = useState('5+0');
  const [analysisGameId, setAnalysisGameId] = useState<string | null>(null);
  const [privateEval, setPrivateEval] = useState<PrivateMoveEvaluation | null>(null);
  const [promotionEvent, setPromotionEvent] = useState<RankPromotionEvent | null>(null);
  const [invites, setInvites] = useState<GameInviteItem[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [bootLoading, setBootLoading] = useState(true);
  const [matchmaking, setMatchmaking] = useState<MatchmakingState>({
    active: false,
    timeControlId: '3+2',
    joinedAt: null,
    suggestedAi: null,
  });

  const evalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileRef = useRef<PlayerProfile | null>(null);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const activeTheme = useMemo<ThemeConfig>(() => {
    const id = profile?.activeThemeId || 'bronze';
    return THEMES[id] || THEMES.bronze;
  }, [profile?.activeThemeId]);

  useEffect(() => {
    applyThemeCssVars(activeTheme);
    soundEngine.setAmbienceFreq(activeTheme.environment.accentDroneFreq);
  }, [activeTheme]);

  useEffect(() => {
    soundEngine.updateSettings(settings);
  }, [settings]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info', action?: ToastItem['action']) => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone, action }]);
      setTimeout(() => removeToast(id), action ? 9000 : 4200);
    },
    [removeToast]
  );

  const navigate = useCallback((next: AppScreen) => {
    soundEngine.playClick();
    soundEngine.startAmbience();
    setScreen(next);
  }, []);

  const openAnalysis = useCallback((gameId: string) => {
    setAnalysisGameId(gameId);
    setScreen('analysis');
  }, []);

  const clearPrivateEval = useCallback(() => setPrivateEval(null), []);
  const dismissPromotion = useCallback(() => setPromotionEvent(null), []);
  const dismissInvite = useCallback((id: string) => {
    setInvites((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const data = await apiFetch<{ profile: PlayerProfile; settings: PlayerSettings; activeGame: ActiveGameState | null }>('/auth/me');
      setProfile(data.profile);
      setSettings(data.settings);
      if (data.activeGame) setActiveGame(data.activeGame);
    } catch {
      // session may have expired
    }
  }, []);

  // Boot restore session
  useEffect(() => {
    const existing = getStoredToken();
    if (!existing) {
      setBootLoading(false);
      return;
    }
    apiFetch<{ profile: PlayerProfile; settings: PlayerSettings; activeGame: ActiveGameState | null }>('/auth/me')
      .then((data) => {
        setToken(existing);
        setProfile(data.profile);
        setSettings(data.settings);
        if (data.activeGame) setActiveGame(data.activeGame);
      })
      .catch(() => {
        setStoredToken(null);
        setToken(null);
      })
      .finally(() => setBootLoading(false));
  }, []);

  // Connect authenticated Socket.IO
  useEffect(() => {
    if (!token) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    const s = io({
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 12,
    });
    setSocket(s);

    s.on('matchmaking:queued', (data: { timeControlId: string; joinedAt: number }) => {
      setMatchmaking({ active: true, timeControlId: data.timeControlId, joinedAt: data.joinedAt, suggestedAi: null });
    });

    s.on('matchmaking:cancelled', () => {
      setMatchmaking((m) => ({ ...m, active: false, joinedAt: null, suggestedAi: null }));
    });

    s.on('matchmaking:suggest_ai', (data: { aiProfile: any }) => {
      setMatchmaking((m) => ({ ...m, suggestedAi: data.aiProfile }));
    });

    s.on('game:started', (game: ActiveGameState) => {
      soundEngine.playMatchFound();
      setMatchmaking({ active: false, timeControlId: game.timeControlId, joinedAt: null, suggestedAi: null });
      setLocalMode(false);
      setPrivateEval(null);
      setActiveGame(game);
      setScreen('game');
    });

    s.on('game:state', (game: ActiveGameState) => {
      setActiveGame(game);
    });

    s.on('game:move_played', (payload: { move: any; inCheck: boolean }) => {
      const m = payload.move;
      if (m.flags?.includes('k') || m.flags?.includes('q')) {
        soundEngine.playCastle();
      } else if (m.promotion) {
        soundEngine.playPromotion();
      } else if (m.captured) {
        soundEngine.playCapture();
      } else {
        soundEngine.playMove();
      }
      if (payload.inCheck) soundEngine.playCheck();
    });

    // STRICT PRIVATE FEEDBACK: Only the player who made the move receives this event
    s.on('game:private_evaluation', (payload: { evaluation: PrivateMoveEvaluation }) => {
      const ev = payload.evaluation;
      setPrivateEval(ev);
      if (evalTimerRef.current) clearTimeout(evalTimerRef.current);
      evalTimerRef.current = setTimeout(() => setPrivateEval(null), 12_000);

      if (ev.sacrificeType) {
        soundEngine.playSacrifice(ev.sacrificeType);
      } else if (ev.classification === 'brilliant') {
        soundEngine.playBrilliant();
      } else if (ev.classification === 'great') {
        soundEngine.playGreat();
      } else if (ev.classification === 'best') {
        soundEngine.playBest();
      } else if (ev.classification === 'mistake') {
        soundEngine.playMistake();
      } else if (ev.classification === 'blunder') {
        soundEngine.playBlunder();
      }
    });

    s.on('game:ended', (payload: { game: ActiveGameState; promotion: RankPromotionEvent | null }) => {
      setActiveGame(payload.game);
      const myColor = payload.game.white.id === profileRef.current?.id ? 'w' : 'b';
      if (payload.game.winnerColor === myColor) {
        soundEngine.playVictory();
      } else if (payload.game.winnerColor !== 'draw') {
        soundEngine.playDefeat();
      }
      if (payload.game.resultReason === 'checkmate') {
        soundEngine.playCheckmate();
      }
      if (payload.promotion) {
        setTimeout(() => {
          soundEngine.playRankPromotion();
          setPromotionEvent(payload.promotion);
        }, 700);
      }
      refreshProfile();
      setScreen('result');
    });

    s.on('game:rematch_requested', (payload: { fromUsername: string }) => {
      soundEngine.playRematchInvite();
      pushToast(`${payload.fromUsername} wants a rematch!`, 'info');
    });

    s.on('game:rematch_declined', () => {
      pushToast('Opponent declined the rematch.', 'warning');
    });

    s.on('game:draw_offered', () => {
      pushToast('Your opponent offered a draw.', 'info');
    });

    s.on('game:opponent_connection', (payload: { connected: boolean; graceSeconds: number }) => {
      if (!payload.connected) {
        pushToast(`Opponent disconnected. ${payload.graceSeconds}s to reconnect.`, 'warning');
      }
    });

    s.on('friend:request_received', (payload: { request: any }) => {
      soundEngine.playRematchInvite();
      pushToast(`${payload.request.user?.username || 'A player'} sent you a friend request!`, 'info', {
        label: 'View',
        onClick: () => setScreen('friends'),
      });
    });

    s.on('friend:request_accepted', () => {
      pushToast('Friend request accepted!', 'success');
    });

    s.on('friend:game_invite', (invite: GameInviteItem) => {
      soundEngine.playRematchInvite();
      setInvites((prev) => [invite, ...prev.slice(0, 3)]);
      pushToast(`${invite.from.username} invited you to play (${invite.timeControlId})`, 'info', {
        label: 'Join',
        onClick: async () => {
          try {
            await apiFetch('/rooms/join', {
              method: 'POST',
              body: JSON.stringify({ roomCode: invite.roomCode }),
            });
            dismissInvite(invite.id);
          } catch (err: any) {
            pushToast(err.message, 'danger');
          }
        },
      });
    });

    return () => {
      s.disconnect();
    };
  }, [token]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiFetch<{ token: string; profile: PlayerProfile; settings: PlayerSettings }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) }
    );
    setStoredToken(data.token);
    setToken(data.token);
    setProfile(data.profile);
    setSettings(data.settings);
    soundEngine.startAmbience();
    soundEngine.playMatchFound();
    setScreen('home');
  }, []);

  const register = useCallback(
    async (input: { email: string; username: string; password: string; avatarId?: string }) => {
      const data = await apiFetch<{ token: string; profile: PlayerProfile; settings: PlayerSettings }>(
        '/auth/register',
        { method: 'POST', body: JSON.stringify(input) }
      );
      setStoredToken(data.token);
      setToken(data.token);
      setProfile(data.profile);
      setSettings(data.settings);
      soundEngine.startAmbience();
      soundEngine.playRankPromotion();
      setScreen('home');
    },
    []
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setProfile(null);
    setActiveGame(null);
    setMatchmaking({ active: false, timeControlId: '3+2', joinedAt: null, suggestedAi: null });
    setScreen('auth');
  }, []);

  const startMatchmaking = useCallback(
    (timeControlId: string) => {
      if (!socket) return;
      soundEngine.playQueuePing();
      socket.emit('matchmaking:join', { timeControlId });
    },
    [socket]
  );

  const cancelMatchmaking = useCallback(() => {
    socket?.emit('matchmaking:leave');
    setMatchmaking((m) => ({ ...m, active: false, joinedAt: null, suggestedAi: null }));
  }, [socket]);

  const startAiMatch = useCallback(
    (opts: { aiId?: string; timeControlId: string; playerColor?: 'w' | 'b' | 'random'; liveFeedbackEnabled?: boolean }) => {
      if (!socket) return;
      socket.emit('game:start_ai', opts, (resp: any) => {
        if (!resp?.ok) pushToast(resp?.error || 'Failed to start AI match.', 'danger');
      });
    },
    [socket, pushToast]
  );

  const updateSettings = useCallback(async (patch: Partial<PlayerSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    if (getStoredToken()) {
      const res = await apiFetch<{ settings: PlayerSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setSettings(res.settings);
    }
  }, []);

  const applyTheme = useCallback(
    async (themeId: ThemeConfig['id']) => {
      const res = await apiFetch<{ profile: PlayerProfile }>('/profile/appearance', {
        method: 'PATCH',
        body: JSON.stringify({ activeThemeId: themeId }),
      });
      setProfile(res.profile);
      soundEngine.playBest();
      pushToast(`Applied ${THEMES[themeId].name} theme`, 'success');
    },
    [pushToast]
  );

  const updateAvatar = useCallback(
    async (avatarId: string) => {
      const res = await apiFetch<{ profile: PlayerProfile }>('/profile/appearance', {
        method: 'PATCH',
        body: JSON.stringify({ avatarId }),
      });
      setProfile(res.profile);
      pushToast('Avatar updated', 'success');
    },
    [pushToast]
  );

  return (
    <AppContext.Provider
      value={{
        screen,
        navigate,
        token,
        profile,
        settings,
        activeTheme,
        socket,
        activeGame,
        setActiveGame,
        localMode,
        setLocalMode,
        localTimeControlId,
        setLocalTimeControlId,
        analysisGameId,
        openAnalysis,
        privateEval,
        clearPrivateEval,
        promotionEvent,
        dismissPromotion,
        matchmaking,
        startMatchmaking,
        cancelMatchmaking,
        startAiMatch,
        invites,
        dismissInvite,
        refreshProfile,
        login,
        register,
        logout,
        updateSettings,
        applyTheme,
        updateAvatar,
        pushToast,
        toasts,
        removeToast,
        bootLoading,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
