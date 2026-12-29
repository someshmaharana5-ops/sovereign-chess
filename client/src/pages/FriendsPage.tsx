import React, { useEffect, useState } from 'react';
import { UserPlus, Search, Swords, KeyRound, Copy, Check, X, ShieldAlert, Ban, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { TIME_CONTROLS } from '@shared/timeControls';
import { AvatarBadge, RankBadge } from '../components/ui/Badges';
import type { FriendItem, FriendRequestItem, PlayerSummary } from '@shared/types';

export const FriendsPage: React.FC = () => {
  const { socket, pushToast } = useApp();
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [requests, setRequests] = useState<FriendRequestItem[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<PlayerSummary[]>([]);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [createdRoom, setCreatedRoom] = useState<{ roomCode: string; timeControlId: string } | null>(null);
  const [roomTc, setRoomTc] = useState('5+0');
  const [liveFeedbackRoom, setLiveFeedbackRoom] = useState(true);

  const loadFriends = () => {
    apiFetch<{ friends: FriendItem[]; requests: FriendRequestItem[] }>('/friends')
      .then((res) => {
        setFriends(res.friends);
        setRequests(res.requests);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadFriends();
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQ.trim().length < 2) return;
    const res = await apiFetch<{ players: PlayerSummary[] }>(`/players/search?q=${encodeURIComponent(searchQ)}`);
    setSearchResults(res.players);
  };

  const handleCreateRoom = async () => {
    try {
      const res = await apiFetch<{ room: { roomCode: string; timeControlId: string } }>('/rooms', {
        method: 'POST',
        body: JSON.stringify({ timeControlId: roomTc, liveFeedbackEnabled: liveFeedbackRoom }),
      });
      setCreatedRoom(res.room);
      pushToast(`Private room ${res.room.roomCode} created!`, 'success');
    } catch (err: any) {
      pushToast(err.message, 'danger');
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/rooms/join', {
        method: 'POST',
        body: JSON.stringify({ roomCode: roomCodeInput.trim().toUpperCase() }),
      });
    } catch (err: any) {
      pushToast(err.message, 'danger');
    }
  };

  const inviteFriend = async (friendId: string) => {
    let code = createdRoom?.roomCode;
    let tc = createdRoom?.timeControlId || roomTc;
    if (!code) {
      const res = await apiFetch<{ room: { roomCode: string; timeControlId: string } }>('/rooms', {
        method: 'POST',
        body: JSON.stringify({ timeControlId: roomTc, liveFeedbackEnabled: liveFeedbackRoom }),
      });
      setCreatedRoom(res.room);
      code = res.room.roomCode;
      tc = res.room.timeControlId;
    }
    socket?.emit('friend:invite_game', { friendId, roomCode: code, timeControlId: tc });
    pushToast(`Game invite sent (room ${code})`, 'success');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div>
        <h1 className="font-display" style={{ fontSize: '2rem' }}>Friends & Private Rooms</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
          Search players by username or Player ID, manage friend requests, and launch private room matches.
        </p>
      </div>

      {/* Private Room Panel */}
      <div className="grid-2">
        <div className="panel panel-pad">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <KeyRound size={18} style={{ color: 'var(--accent)' }} /> Create Private Room
          </h3>
          <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
            <select className="input" style={{ flex: 1 }} value={roomTc} onChange={(e) => setRoomTc(e.target.value)}>
              {TIME_CONTROLS.map((tc) => (
                <option key={tc.id} value={tc.id} style={{ background: '#12151c' }}>
                  {tc.label} ({tc.category})
                </option>
              ))}
            </select>
            <button className="btn btn-primary" onClick={handleCreateRoom}>
              Generate Code
            </button>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input type="checkbox" checked={liveFeedbackRoom} onChange={(e) => setLiveFeedbackRoom(e.target.checked)} />
            Enable live private move feedback (each player sees only their own moves)
          </label>
          {createdRoom && (
            <div style={{ marginTop: 14, padding: '12px 16px', borderRadius: 12, background: 'var(--accent-muted)', border: '1px solid var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Share this code ({createdRoom.timeControlId})</div>
                <div className="font-mono" style={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '0.16em', color: 'var(--accent)' }}>
                  {createdRoom.roomCode}
                </div>
              </div>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  navigator.clipboard?.writeText(createdRoom.roomCode);
                  pushToast('Room code copied!', 'success');
                }}
              >
                <Copy size={15} /> Copy
              </button>
            </div>
          )}
        </div>

        <form className="panel panel-pad" onSubmit={handleJoinRoom}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Swords size={18} style={{ color: 'var(--accent)' }} /> Join by Room Code
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
            Enter a friend’s 6-character code to connect directly to their match.
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <input
              className="input font-mono"
              placeholder="e.g. A7K9P2"
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
              style={{ textTransform: 'uppercase', letterSpacing: '0.12em' }}
            />
            <button className="btn btn-primary" type="submit">Join Room</button>
          </div>
        </form>
      </div>

      {/* Player Search */}
      <div className="panel panel-pad">
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 10, marginBottom: searchResults.length ? 16 : 0 }}>
          <input
            className="input"
            placeholder="Search by username or Player ID (e.g. SOV-XXXXXX)..."
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
          />
          <button className="btn btn-secondary" type="submit">
            <Search size={16} /> Search
          </button>
        </form>
        {searchResults.map((p) => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderTop: '1px solid rgba(255,255,255,0.06)', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <AvatarBadge avatarId={p.avatarId} size={38} online={p.online} />
              <div>
                <div style={{ fontWeight: 600 }}>{p.username} <span className="pill font-mono">{p.playerCode}</span></div>
                <RankBadge rankId={p.rankId} size="sm" showLabel />
              </div>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={async () => {
                try {
                  await apiFetch('/friends/request', { method: 'POST', body: JSON.stringify({ userId: p.id }) });
                  pushToast(`Friend request sent to ${p.username}`, 'success');
                  loadFriends();
                } catch (err: any) {
                  pushToast(err.message, 'warning');
                }
              }}
            >
              <UserPlus size={15} /> Add Friend
            </button>
          </div>
        ))}
      </div>

      {/* Requests */}
      {requests.length > 0 && (
        <div className="panel panel-pad">
          <h3 style={{ marginBottom: 12 }}>Pending Friend Requests</h3>
          {requests.map((r) => (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <AvatarBadge avatarId={r.user.avatarId} size={36} online={r.user.online} />
                <div>
                  <div style={{ fontWeight: 600 }}>{r.user.username}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{r.direction === 'incoming' ? 'Incoming' : 'Sent'}</div>
                </div>
              </div>
              {r.direction === 'incoming' && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={async () => {
                      await apiFetch(`/friends/requests/${r.id}/respond`, { method: 'POST', body: JSON.stringify({ accept: true }) });
                      loadFriends();
                    }}
                  >
                    <Check size={14} /> Accept
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={async () => {
                      await apiFetch(`/friends/requests/${r.id}/respond`, { method: 'POST', body: JSON.stringify({ accept: false }) });
                      loadFriends();
                    }}
                  >
                    <X size={14} /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Friends List */}
      <div className="panel panel-pad">
        <h3 style={{ marginBottom: 12 }}>Your Friends ({friends.length})</h3>
        {friends.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No friends added yet. Search by username or Player ID above.</p>
        ) : (
          friends.map((f) => (
            <div key={f.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0', borderTop: '1px solid rgba(255,255,255,0.06)', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <AvatarBadge avatarId={f.avatarId} size={40} online={f.online} />
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {f.username}{' '}
                    <span style={{ fontSize: '0.76rem', color: f.online ? '#4ade80' : 'var(--text-muted)', marginLeft: 6 }}>
                      {f.inGame ? 'In Match' : f.online ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {f.playerCode} · {f.rankPoints} pts
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-primary btn-sm" onClick={() => inviteFriend(f.id)}>
                  <Swords size={14} /> Invite
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  title="Remove Friend"
                  onClick={async () => {
                    await apiFetch(`/friends/${f.id}`, { method: 'DELETE' });
                    loadFriends();
                  }}
                >
                  <Trash2 size={14} />
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  title="Report Player"
                  onClick={async () => {
                    await apiFetch('/players/report', { method: 'POST', body: JSON.stringify({ userId: f.id, reason: 'conduct' }) });
                    pushToast('Report submitted for review.', 'info');
                  }}
                >
                  <ShieldAlert size={14} />
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  title="Block User"
                  onClick={async () => {
                    await apiFetch('/players/block', { method: 'POST', body: JSON.stringify({ userId: f.id }) });
                    loadFriends();
                    pushToast('User blocked.', 'warning');
                  }}
                >
                  <Ban size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
