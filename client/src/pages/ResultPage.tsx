import React from 'react';
import { Trophy, BarChart3, RotateCcw, Home, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AvatarBadge, RankBadge } from '../components/ui/Badges';

export const ResultPage: React.FC = () => {
  const { activeGame, profile, socket, openAnalysis, navigate } = useApp();

  if (!activeGame || !profile) {
    return (
      <div className="panel panel-pad" style={{ textAlign: 'center', maxWidth: 480, margin: '40px auto' }}>
        <h2>No recent match found</h2>
        <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => navigate('home')}>
          Return to Dashboard
        </button>
      </div>
    );
  }

  const myColor = activeGame.white.id === profile.id ? 'w' : 'b';
  const isDraw = activeGame.winnerColor === 'draw';
  const didWin = activeGame.winnerColor === myColor;
  const myPointsDelta = myColor === 'w' ? activeGame.whitePointsDelta ?? 0 : activeGame.blackPointsDelta ?? 0;
  const oppPointsDelta = myColor === 'w' ? activeGame.blackPointsDelta ?? 0 : activeGame.whitePointsDelta ?? 0;
  const myAccuracy = myColor === 'w' ? activeGame.whiteAccuracy : activeGame.blackAccuracy;
  const oppAccuracy = myColor === 'w' ? activeGame.blackAccuracy : activeGame.whiteAccuracy;
  const waitingForOppRematch = activeGame.rematchRequestedBy === profile.id;
  const oppRequestedRematch =
    activeGame.rematchRequestedBy && activeGame.rematchRequestedBy !== profile.id;

  return (
    <div style={{ maxWidth: 720, margin: '20px auto', display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="panel panel-pad" style={{ textAlign: 'center' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 68,
            height: 68,
            borderRadius: '50%',
            background: isDraw
              ? 'rgba(148,163,184,0.16)'
              : didWin
                ? 'rgba(74,222,128,0.16)'
                : 'rgba(248,113,113,0.16)',
            color: isDraw ? '#cbd5e1' : didWin ? '#4ade80' : '#f87171',
            marginBottom: 14,
          }}
        >
          <Trophy size={32} />
        </div>

        <h1 className="font-display" style={{ fontSize: '2.4rem', marginBottom: 6 }}>
          {isDraw ? 'Draw' : didWin ? 'Victory!' : 'Defeat'}
        </h1>
        <p style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
          Ended by {(activeGame.resultReason || 'completion').replace(/_/g, ' ')} · {activeGame.mode} ({activeGame.timeControlId})
        </p>

        {/* Both players comparison */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 18, alignItems: 'center', margin: '28px 0', padding: '20px 16px', borderRadius: 14, background: 'rgba(0,0,0,0.24)' }}>
          {[
            { p: activeGame.white, delta: activeGame.whitePointsDelta ?? 0, acc: activeGame.whiteAccuracy, side: 'White' },
            null,
            { p: activeGame.black, delta: activeGame.blackPointsDelta ?? 0, acc: activeGame.blackAccuracy, side: 'Black' },
          ].map((slot, idx) =>
            slot === null ? (
              <div key={idx} className="font-display" style={{ color: 'var(--text-muted)', fontSize: '1.1rem' }}>
                VS
              </div>
            ) : (
              <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <AvatarBadge avatarId={slot.p.avatarId} size={52} isAi={slot.p.isAi} />
                <div style={{ fontWeight: 700 }}>{slot.p.username}</div>
                <RankBadge rankId={slot.p.rankId} size="sm" showLabel />
                {activeGame.isRated ? (
                  <div className="font-mono" style={{ fontWeight: 700, color: slot.delta > 0 ? '#4ade80' : slot.delta < 0 ? '#f87171' : 'var(--text-secondary)' }}>
                    {slot.delta > 0 ? `+${slot.delta}` : slot.delta} pts
                  </div>
                ) : (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Unranked</div>
                )}
                {slot.acc !== null && slot.acc !== undefined && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    Accuracy: <strong>{slot.acc}%</strong>
                  </div>
                )}
              </div>
            )
          )}
        </div>

        {/* Rematch Notification if opponent asked */}
        {oppRequestedRematch && (
          <div style={{ padding: '12px 16px', borderRadius: 12, background: 'var(--accent-muted)', border: '1px solid var(--accent)', marginBottom: 18, fontSize: '0.9rem' }}>
            Your opponent invited you to a <strong>Rematch</strong> ({activeGame.timeControlId}).
          </div>
        )}

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary btn-lg"
            disabled={waitingForOppRematch}
            onClick={() => socket?.emit('game:rematch_request', { gameId: activeGame.id })}
          >
            <RotateCcw size={18} />
            {waitingForOppRematch
              ? 'Waiting for opponent...'
              : oppRequestedRematch
                ? 'Accept Rematch'
                : 'Rematch'}
          </button>

          {oppRequestedRematch && (
            <button
              className="btn btn-danger btn-lg"
              onClick={() => socket?.emit('game:rematch_decline', { gameId: activeGame.id })}
            >
              <XCircle size={18} /> Decline
            </button>
          )}

          <button className="btn btn-secondary btn-lg" onClick={() => openAnalysis(activeGame.id)}>
            <BarChart3 size={18} /> Analyze Game
          </button>

          <button className="btn btn-ghost btn-lg" onClick={() => navigate('home')}>
            <Home size={18} /> Exit
          </button>
        </div>
      </div>

      {/* Quick Accuracy Summary */}
      {(myAccuracy !== null || oppAccuracy !== null) && (
        <div className="panel panel-pad-sm" style={{ display: 'flex', justifyContent: 'space-around', textAlign: 'center' }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Your Accuracy</div>
            <div className="font-mono" style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--accent)' }}>
              {myAccuracy ?? '—'}%
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Rank Point Change</div>
            <div className="font-mono" style={{ fontSize: '1.4rem', fontWeight: 700 }}>
              {activeGame.isRated ? (myPointsDelta > 0 ? `+${myPointsDelta}` : myPointsDelta) : '0'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Total Moves</div>
            <div className="font-mono" style={{ fontSize: '1.4rem', fontWeight: 700 }}>
              {Math.ceil(activeGame.moves.length / 2)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
