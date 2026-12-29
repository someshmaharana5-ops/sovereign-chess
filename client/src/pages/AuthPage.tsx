import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { AVATAR_OPTIONS } from '../components/ui/Badges';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export const AuthPage: React.FC = () => {
  const { login, register, navigate } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [avatarId, setAvatarId] = useState('crown');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ email, username, password, avatarId });
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div className="panel panel-pad" style={{ maxWidth: 460, width: '100%' }}>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('splash')} style={{ marginBottom: 18 }}>
          <ArrowLeft size={16} /> Back
        </button>

        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div className="font-display" style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--accent)' }}>
            ♛ SOVEREIGN
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 6 }}>
            {mode === 'register'
              ? 'Create your competitive profile and enter the arena.'
              : 'Welcome back. Resume your climb to Grandmaster.'}
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: 4, borderRadius: 12, background: 'rgba(0,0,0,0.3)', marginBottom: 22 }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {mode === 'register' && (
            <div>
              <label className="label" htmlFor="auth-username">Username</label>
              <input
                id="auth-username"
                className="input"
                type="text"
                required
                minLength={3}
                maxLength={20}
                placeholder="e.g. Magnus_V"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
          )}

          <div>
            <label className="label" htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              className="input"
              type="email"
              required
              placeholder="player@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="label" htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              className="input"
              type="password"
              required
              minLength={6}
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="label">Choose Crest Avatar</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {AVATAR_OPTIONS.slice(0, 8).map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarId(av.id)}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: av.bg,
                      border: avatarId === av.id ? '2px solid #fff' : '1px solid rgba(255,255,255,0.16)',
                      fontSize: 20,
                      color: '#0e0f14',
                      cursor: 'pointer',
                      transform: avatarId === av.id ? 'scale(1.1)' : 'scale(1)',
                      transition: 'transform 0.15s',
                    }}
                    title={av.label}
                  >
                    {av.glyph}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(248,113,113,0.14)', border: '1px solid rgba(248,113,113,0.3)', color: '#fca5a5', fontSize: '0.86rem' }}>
              {error}
            </div>
          )}

          <button id="auth-submit-btn" className="btn btn-primary btn-lg" type="submit" disabled={loading}>
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20, color: 'var(--text-muted)', fontSize: '0.78rem' }}>
          <ShieldCheck size={14} /> Scrypt-hashed credentials & signed JWT sessions
        </div>
      </div>
    </div>
  );
};
