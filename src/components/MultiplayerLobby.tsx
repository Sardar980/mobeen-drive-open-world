import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Play,
  PlusCircle,
  Radio,
  Search,
  Share2,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { WORLD_ZONES } from '../data/biomes';
import { getVehicleById } from '../data/vehicles';
import { FriendEntry, FriendRequestEntry, MultiplayerClient } from '../services/MultiplayerClient';
import { openWhatsAppDirectShare, shareRoomInvite } from '../services/NativeBridge';
import { BiomeId, MultiplayerRoomState, PlayerProfile, TimeOfDay, WeatherType } from '../types/game';

interface Props {
  profile: PlayerProfile;
  mpClient: MultiplayerClient;
  room: MultiplayerRoomState | null;
  connected: boolean;
  connectionStatus: string;
  maxAllowedAI: number;
  onBack: () => void;
}

export const MultiplayerLobby: React.FC<Props> = ({
  profile,
  mpClient,
  room,
  connected,
  connectionStatus,
  maxAllowedAI,
  onBack,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [serverUrl, setServerUrl] = useState(mpClient.getServerUrl());
  const [zoneId, setZoneId] = useState<BiomeId>('modern_city');
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [laps, setLaps] = useState(3);
  const [aiCount, setAiCount] = useState(Math.min(6, maxAllowedAI));
  const [isPrivate, setIsPrivate] = useState(true);
  const [matchMode, setMatchMode] = useState<'ffa' | 'team_battle'>('ffa');
  const [teamFormat, setTeamFormat] = useState<'2v2' | '3v3' | '4v4'>('2v2');
  const [notice, setNotice] = useState<string | null>(null);

  // Friends system state
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [requests, setRequests] = useState<FriendRequestEntry[]>([]);
  const [friendQuery, setFriendQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendEntry[]>([]);

  useEffect(() => {
    mpClient.connectWebSocket(profile);
    if (!profile.isGuest) {
      void mpClient.getFriends().then((res) => {
        setFriends(res.friends || []);
        setRequests(res.incomingRequests || []);
      }).catch(() => {});
    }
  }, [mpClient, profile]);

  const isHost = room?.hostId === profile.id;
  const localMember = room?.players.find((p) => p.id === profile.id);
  const totalVehicles = (room?.players.length ?? 1) + (room?.aiCount ?? aiCount);
  const roomMaxHumans = room?.maxHumans ?? (matchMode === 'team_battle' ? (teamFormat === '4v4' ? 8 : teamFormat === '3v3' ? 6 : 4) : 6);
  const perTeamSlots = room?.teamFormat === '4v4' ? 4 : room?.teamFormat === '3v3' ? 3 : 2;

  const handleShareInvite = async () => {
    if (!room) return;
    const res = await shareRoomInvite(room.code, profile.username);
    setNotice(res === 'shared' ? 'Native share sheet opened!' : res === 'copied' ? `Invite copied! Code: ${room.code}` : `Room Code: ${room.code}`);
  };

  const handleFriendSearch = async () => {
    if (!friendQuery.trim()) return;
    try {
      const users = await mpClient.searchUsers(friendQuery.trim());
      setSearchResults(users);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Sign in with an email account to search friends.');
    }
  };

  return (
    <div className="full-screen-panel">
      <header className="screen-topbar glass-panel">
        <button className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> LOBBY
        </button>
        <div className="row-gap">
          <Users size={18} className="text-emerald" />
          <h2>ONLINE MULTIPLAYER (FFA • TEAM BATTLE 2v2/3v3/4v4 + UP TO {maxAllowedAI} AI)</h2>
        </div>
        <div className={`server-status-badge ${connected ? 'online' : 'offline'}`}>
          {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
          <span>{connected ? 'LIVE SERVER CONNECTED' : 'SERVER OFFLINE'}</span>
        </div>
      </header>

      {notice && <div className="alert-info mx-16">{notice}</div>}

      <div className="mp-grid">
        {/* Left: Room Creation / Joining OR Active Room Lobby */}
        <section className="glass-panel mp-main">
          {!room ? (
            <>
              <div className="mp-section-head">
                <h3>HOST OR JOIN A LIVE RACE ROOM</h3>
                <p className="muted-sm">{connectionStatus}</p>
              </div>

              <div className="mp-server-row">
                <input
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8787"
                />
                <button
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    mpClient.disconnect();
                    mpClient.setServerUrl(serverUrl);
                    mpClient.connectWebSocket(profile);
                    setNotice(`Connecting to ${serverUrl}...`);
                  }}
                >
                  RECONNECT
                </button>
              </div>

              <div className="mp-config-grid">
                <label className="field">
                  <span>RACE MODE</span>
                  <select value={matchMode} onChange={(e) => setMatchMode(e.target.value as 'ffa' | 'team_battle')}>
                    <option value="ffa">FREE FOR ALL (2–6 Humans)</option>
                    <option value="team_battle">TEAM BATTLE (Team A vs Team B)</option>
                  </select>
                </label>

                {matchMode === 'team_battle' && (
                  <label className="field">
                    <span>TEAM FORMAT</span>
                    <select value={teamFormat} onChange={(e) => setTeamFormat(e.target.value as '2v2' | '3v3' | '4v4')}>
                      <option value="2v2">2 vs 2 (4 Players)</option>
                      <option value="3v3">3 vs 3 (6 Players)</option>
                      <option value="4v4">4 vs 4 (8 Players)</option>
                    </select>
                  </label>
                )}

                <label className="field">
                  <span>BIOME / MAP</span>
                  <select value={zoneId} onChange={(e) => setZoneId(e.target.value as BiomeId)}>
                    {WORLD_ZONES.map((z) => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>WEATHER</span>
                  <select value={weather} onChange={(e) => setWeather(e.target.value as WeatherType)}>
                    {['clear', 'cloudy', 'rain', 'heavy_rain', 'fog', 'snow', 'dust', 'storm'].map((w) => (
                      <option key={w} value={w}>{w.replace('_', ' ').toUpperCase()}</option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>TIME OF DAY</span>
                  <select value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value as TimeOfDay)}>
                    {['sunrise', 'day', 'sunset', 'night'].map((t) => (
                      <option key={t} value={t}>{t.toUpperCase()}</option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>LAPS</span>
                  <select value={laps} onChange={(e) => setLaps(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>{l} Laps</option>)}
                  </select>
                </label>

                <label className="field">
                  <span>AI OPPONENTS (0–{maxAllowedAI} • Total {Math.min(20, roomMaxHumans + aiCount)} max)</span>
                  <input
                    type="range"
                    min={0}
                    max={maxAllowedAI}
                    value={aiCount}
                    onChange={(e) => setAiCount(Number(e.target.value))}
                  />
                  <small>{aiCount} AI Racers configured separately from human players</small>
                </label>

                <label className="field">
                  <span>ROOM VISIBILITY</span>
                  <select value={isPrivate ? 'private' : 'public'} onChange={(e) => setIsPrivate(e.target.value === 'private')}>
                    <option value="private">Private Friends Room (Room Code)</option>
                    <option value="public">Public Matchmaking Room</option>
                  </select>
                </label>
              </div>

              <div className="mp-actions-row">
                <button
                  id="btn-create-room"
                  className="btn btn-amber"
                  disabled={!connected}
                  onClick={() => mpClient.createRoom({ isPrivate, zoneId, weather, timeOfDay, laps, aiCount, matchMode, teamFormat })}
                >
                  <PlusCircle size={16} /> CREATE {matchMode === 'team_battle' ? `TEAM ${teamFormat.toUpperCase()}` : 'FFA'} ROOM
                </button>
                <button
                  className="btn btn-cyan"
                  disabled={!connected}
                  onClick={() => mpClient.quickMatch()}
                >
                  <Radio size={16} /> PUBLIC MATCHMAKING
                </button>
              </div>

              <div className="mp-join-box">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ENTER 6-CHAR ROOM CODE"
                  maxLength={8}
                />
                <button
                  className="btn btn-emerald"
                  disabled={!connected || joinCode.trim().length < 4}
                  onClick={() => mpClient.joinRoom(joinCode)}
                >
                  JOIN ROOM
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="room-header-bar">
                <div>
                  <span className="pill-cat">
                    {room.matchMode === 'team_battle' ? `TEAM BATTLE ${room.teamFormat?.toUpperCase() || '2V2'}` : 'FREE FOR ALL'} • {room.isPrivate ? 'PRIVATE' : 'PUBLIC'}
                  </span>
                  <h3>ROOM CODE: <span className="text-amber">{room.code}</span></h3>
                  <p className="muted-sm">
                    Humans: <strong>{room.players.length}/{roomMaxHumans}</strong> • AI Opponents: <strong>{room.aiCount}</strong> • Total Grid: <strong>{totalVehicles} Vehicles</strong>
                  </p>
                </div>
                <div className="row-gap">
                  <button className="btn btn-sm btn-cyan" onClick={handleShareInvite}>
                    <Share2 size={14} /> SHARE INVITE
                  </button>
                  <button
                    className="btn btn-sm btn-emerald"
                    onClick={() => openWhatsAppDirectShare(room.code, profile.username)}
                  >
                    WHATSAPP
                  </button>
                  <button
                    className="btn btn-sm btn-outline"
                    onClick={() => {
                      navigator.clipboard?.writeText(room.code);
                      setNotice(`Copied room code ${room.code}`);
                    }}
                  >
                    <Copy size={14} />
                  </button>
                </div>
              </div>

              {isHost && (
                <div className="mp-config-grid compact">
                  <label className="field">
                    <span>MODE</span>
                    <select
                      value={room.matchMode || 'ffa'}
                      onChange={(e) => mpClient.updateRoomConfig({ matchMode: e.target.value as 'ffa' | 'team_battle' })}
                    >
                      <option value="ffa">FREE FOR ALL</option>
                      <option value="team_battle">TEAM BATTLE</option>
                    </select>
                  </label>
                  {room.matchMode === 'team_battle' && (
                    <label className="field">
                      <span>TEAMS</span>
                      <select
                        value={room.teamFormat || '2v2'}
                        onChange={(e) => mpClient.updateRoomConfig({ teamFormat: e.target.value as '2v2' | '3v3' | '4v4' })}
                      >
                        <option value="2v2">2 vs 2</option>
                        <option value="3v3">3 vs 3</option>
                        <option value="4v4">4 vs 4</option>
                      </select>
                    </label>
                  )}
                  <label className="field">
                    <span>MAP</span>
                    <select value={room.zoneId} onChange={(e) => mpClient.updateRoomConfig({ zoneId: e.target.value as BiomeId })}>
                      {WORLD_ZONES.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span>WEATHER</span>
                    <select value={room.weather} onChange={(e) => mpClient.updateRoomConfig({ weather: e.target.value as WeatherType })}>
                      {['clear', 'cloudy', 'rain', 'heavy_rain', 'fog', 'snow', 'dust', 'storm'].map((w) => (
                        <option key={w} value={w}>{w.replace('_', ' ').toUpperCase()}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>AI COUNT ({room.aiCount})</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.min(maxAllowedAI, 20 - room.players.length)}
                      value={room.aiCount}
                      onChange={(e) => mpClient.updateRoomConfig({ aiCount: Number(e.target.value) })}
                    />
                  </label>
                </div>
              )}

              {room.matchMode === 'team_battle' ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, width: '100%', marginTop: 8 }}>
                  {(['A', 'B'] as const).map((teamId) => {
                    const teamPlayers = room.players.filter((p) => (p.team || 'A') === teamId);
                    const emptyCount = Math.max(0, perTeamSlots - teamPlayers.length);
                    return (
                      <div key={teamId} className="glass-panel" style={{ padding: 10, borderColor: teamId === 'A' ? 'rgba(245,158,11,0.45)' : 'rgba(6,182,212,0.45)' }}>
                        <div className="row-between" style={{ marginBottom: 6 }}>
                          <strong style={{ color: teamId === 'A' ? '#fbbf24' : '#38bdf8' }}>
                            TEAM {teamId} ({teamPlayers.length}/{perTeamSlots})
                          </strong>
                          {localMember?.team !== teamId && teamPlayers.length < perTeamSlots && (
                            <button className="btn btn-sm btn-outline" onClick={() => mpClient.switchTeam(teamId)}>
                              JOIN TEAM {teamId}
                            </button>
                          )}
                        </div>
                        <div className="room-players-list">
                          {teamPlayers.map((p) => {
                            const car = getVehicleById(p.vehicleId);
                            return (
                              <div key={p.id} className="room-player-row">
                                <div className="row-gap">
                                  <span className="swatch-mini" style={{ background: p.vehicleColor }} />
                                  <div>
                                    <strong>{p.username} {p.isHost ? '(HOST)' : ''} {p.id === profile.id ? '(YOU)' : ''}</strong>
                                    <span>{car.name}</span>
                                  </div>
                                </div>
                                <span className={`ready-pill ${p.ready ? 'ready' : ''}`}>
                                  {p.ready ? 'READY' : 'WAIT'}
                                </span>
                              </div>
                            );
                          })}
                          {Array.from({ length: emptyCount }).map((_, idx) => (
                            <div key={`empty-${teamId}-${idx}`} className="room-player-row" style={{ opacity: 0.45 }}>
                              <span className="muted-sm">Open Team {teamId} Slot — Share Code {room.code}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="room-players-list">
                  {room.players.map((p) => {
                    const car = getVehicleById(p.vehicleId);
                    return (
                      <div key={p.id} className="room-player-row">
                        <div className="row-gap">
                          <span className="swatch-mini" style={{ background: p.vehicleColor }} />
                          <div>
                            <strong>{p.username} {p.isHost ? '(HOST)' : ''} {p.id === profile.id ? '(YOU)' : ''}</strong>
                            <span>{car.name} • Real Human Client</span>
                          </div>
                        </div>
                        <span className={`ready-pill ${p.ready ? 'ready' : ''}`}>
                          {p.ready ? 'READY' : 'NOT READY'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mp-actions-row">
                <button
                  className={`btn ${localMember?.ready ? 'btn-emerald' : 'btn-outline'}`}
                  onClick={() => mpClient.setReady(!localMember?.ready)}
                >
                  <CheckCircle2 size={16} /> {localMember?.ready ? 'READY ✓' : 'MARK READY'}
                </button>
                {isHost && (
                  <button
                    className="btn btn-amber"
                    onClick={() => mpClient.startRoomRace()}
                  >
                    <Play size={16} /> START RACE ({room.players.length} HUMANS + {room.aiCount} AI)
                  </button>
                )}
                <button className="btn btn-ghost" onClick={() => mpClient.leaveRoom()}>
                  LEAVE ROOM
                </button>
              </div>
            </>
          )}
        </section>

        {/* Right: Friends & Requests */}
        <aside className="glass-panel mp-friends">
          <h3>FRIENDS & INVITATIONS</h3>
          {profile.isGuest ? (
            <p className="muted-sm">
              You are playing as a Guest. You can still host/join multiplayer rooms by Room Code! Link a permanent email account in Profile to add Friends.
            </p>
          ) : (
            <>
              <div className="search-input">
                <Search size={14} />
                <input
                  value={friendQuery}
                  onChange={(e) => setFriendQuery(e.target.value)}
                  placeholder="Search driver username..."
                />
                <button className="btn btn-sm btn-outline" onClick={handleFriendSearch}>FIND</button>
              </div>

              {searchResults.length > 0 && (
                <div className="friend-list">
                  {searchResults.map((u) => (
                    <div key={u.id} className="friend-row">
                      <span>{u.username}</span>
                      <button
                        className="btn btn-sm btn-cyan"
                        onClick={async () => {
                          await mpClient.sendFriendRequest(u.id);
                          setNotice(`Friend request sent to ${u.username}`);
                        }}
                      >
                        <UserPlus size={13} /> ADD
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {requests.length > 0 && (
                <div className="mt-8">
                  <h4>INCOMING REQUESTS</h4>
                  {requests.map((r) => (
                    <div key={r.fromId} className="friend-row">
                      <span>{r.fromUsername}</span>
                      <div className="row-gap">
                        <button className="btn btn-sm btn-emerald" onClick={() => mpClient.respondFriendRequest(r.fromId, true)}>ACCEPT</button>
                        <button className="btn btn-sm btn-ghost" onClick={() => mpClient.respondFriendRequest(r.fromId, false)}>DECLINE</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-8">
                <h4>FRIENDS ({friends.length})</h4>
                {friends.length === 0 ? (
                  <p className="muted-sm">No friends added yet.</p>
                ) : (
                  friends.map((f) => (
                    <div key={f.id} className="friend-row">
                      <span>{f.username}</span>
                      <span className={f.online ? 'text-emerald' : 'muted-sm'}>{f.online ? '● Online' : 'Offline'}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
