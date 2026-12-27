import { BiomeId, MultiplayerRoomState, PlayerProfile, RemoteVehiclePacket, TimeOfDay, WeatherType } from '../types/game';

export interface FriendEntry {
  id: string;
  username: string;
  online: boolean;
}

export interface FriendRequestEntry {
  fromId: string;
  fromUsername: string;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private serverBaseUrl: string;
  private reconnectTimer: number | null = null;
  private intentionalClose = false;

  public connected = false;
  public currentRoom: MultiplayerRoomState | null = null;
  public playerId: string | null = null;

  public onConnectionChange?: (connected: boolean, statusText: string) => void;
  public onRoomUpdate?: (room: MultiplayerRoomState | null) => void;
  public onRaceStart?: (payload: {
    room: MultiplayerRoomState;
    waypoints: Array<[number, number]>;
    startPositions: Record<string, [number, number, number]>;
  }) => void;
  public onRemoteVehicle?: (pkt: RemoteVehiclePacket) => void;
  public onPlayerLeft?: (playerId: string) => void;
  public onServerError?: (message: string) => void;

  constructor(customBaseUrl?: string) {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('mobeen_server_url') : null;
    this.serverBaseUrl = customBaseUrl || saved || this.detectDefaultServerUrl();
    this.token = typeof localStorage !== 'undefined' ? localStorage.getItem('mobeen_auth_token') : null;
  }

  private detectDefaultServerUrl(): string {
    if (typeof window === 'undefined') return 'http://127.0.0.1:8787';
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      // In dev/preview, Vite proxies /api and /ws to 127.0.0.1:8787
      return window.location.origin;
    }
    return 'http://127.0.0.1:8787';
  }

  public getServerUrl(): string {
    return this.serverBaseUrl;
  }

  public setServerUrl(url: string): void {
    this.serverBaseUrl = url.replace(/\/$/, '');
    try {
      localStorage.setItem('mobeen_server_url', this.serverBaseUrl);
    } catch {
      // ignore
    }
  }

  private async api<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await fetch(`${this.serverBaseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data as T;
  }

  public async checkHealth(): Promise<{ ok: boolean; playersOnline?: number; activeRooms?: number; googleOAuthConfigured?: boolean }> {
    try {
      return await this.api('/api/health', undefined, 'GET');
    } catch {
      return { ok: false };
    }
  }

  public async registerEmail(username: string, email: string, password: string, guestProfile?: PlayerProfile) {
    const res = await this.api<{ token: string; user: { id: string; username: string; email: string }; profile: PlayerProfile }>(
      '/api/auth/register',
      { username, email, password, guestProfile }
    );
    this.setSession(res.token, res.user.id);
    return res;
  }

  public async loginEmail(email: string, password: string) {
    const res = await this.api<{ token: string; user: { id: string; username: string; email: string }; profile: PlayerProfile }>(
      '/api/auth/login',
      { email, password }
    );
    this.setSession(res.token, res.user.id);
    return res;
  }

  public async requestPasswordReset(email: string) {
    return this.api<{ ok: boolean; message: string; resetCodePreview?: string }>('/api/auth/forgot-password', { email });
  }

  public async resetPassword(email: string, resetCode: string, newPassword: string) {
    return this.api<{ ok: boolean; message: string }>('/api/auth/reset-password', { email, resetCode, newPassword });
  }

  public async syncProfileToCloud(profile: PlayerProfile): Promise<boolean> {
    if (!this.token) return false;
    try {
      await this.api('/api/profile/sync', { profile });
      return true;
    } catch {
      return false;
    }
  }

  public async validateEconomyReward(claimToken: string, coins: number, xp: number, source: string) {
    if (!this.token) return { ok: true, offline: true };
    return this.api<{ ok: boolean; coins: number; xp: number }>('/api/economy/claim', { claimToken, coins, xp, source });
  }

  public async searchUsers(query: string): Promise<FriendEntry[]> {
    const res = await this.api<{ users: FriendEntry[] }>(`/api/friends/search?q=${encodeURIComponent(query)}`, undefined, 'GET');
    return res.users;
  }

  public async getFriends(): Promise<{ friends: FriendEntry[]; incomingRequests: FriendRequestEntry[] }> {
    return this.api('/api/friends', undefined, 'GET');
  }

  public async sendFriendRequest(targetUserId: string): Promise<void> {
    await this.api('/api/friends/request', { targetUserId });
  }

  public async respondFriendRequest(fromUserId: string, accept: boolean): Promise<void> {
    await this.api('/api/friends/respond', { fromUserId, accept });
  }

  private setSession(token: string, userId: string): void {
    this.token = token;
    this.playerId = userId;
    try {
      localStorage.setItem('mobeen_auth_token', token);
    } catch {
      // ignore
    }
  }

  public connectWebSocket(profile: PlayerProfile): void {
    this.intentionalClose = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;

    const wsUrl = this.serverBaseUrl.replace(/^http/, 'ws') + '/ws';
    try {
      this.ws = new WebSocket(wsUrl);
    } catch {
      this.onConnectionChange?.(false, 'Unable to initialize WebSocket');
      return;
    }

    this.ws.onopen = () => {
      this.connected = true;
      this.playerId = profile.id;
      this.send({
        type: 'hello',
        playerId: profile.id,
        username: profile.username,
        vehicleId: profile.selectedVehicleId,
        vehicleColor: profile.customizations[profile.selectedVehicleId]?.color ?? '#e11d48',
        token: this.token,
      });
      this.onConnectionChange?.(true, 'Connected to Mobeen Drive Multiplayer Server');
    };

    this.ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'room_state') {
          this.currentRoom = msg.room;
          this.onRoomUpdate?.(msg.room);
        } else if (msg.type === 'room_left') {
          this.currentRoom = null;
          this.onRoomUpdate?.(null);
        } else if (msg.type === 'race_start') {
          this.currentRoom = msg.room;
          this.onRoomUpdate?.(msg.room);
          this.onRaceStart?.(msg);
        } else if (msg.type === 'vehicle_state') {
          if (msg.packet && msg.packet.playerId !== this.playerId) {
            this.onRemoteVehicle?.(msg.packet);
          }
        } else if (msg.type === 'player_left') {
          this.onPlayerLeft?.(msg.playerId);
        } else if (msg.type === 'error') {
          this.onServerError?.(msg.message);
        }
      } catch {
        // ignore malformed packet
      }
    };

    this.ws.onclose = () => {
      this.connected = false;
      this.onConnectionChange?.(false, 'Offline (Server unreachable — retry or run local server)');
      if (!this.intentionalClose && !this.reconnectTimer) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connectWebSocket(profile);
        }, 4000);
      }
    };

    this.ws.onerror = () => {
      this.onConnectionChange?.(false, 'Multiplayer server unavailable');
    };
  }

  public disconnect(): void {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public createRoom(opts: {
    isPrivate: boolean;
    zoneId: BiomeId;
    weather: WeatherType;
    timeOfDay: TimeOfDay;
    laps: number;
    aiCount: number;
    matchMode?: 'ffa' | 'team_battle';
    teamFormat?: '2v2' | '3v3' | '4v4';
  }): void {
    this.send({ type: 'create_room', ...opts });
  }

  public joinRoom(code: string): void {
    this.send({ type: 'join_room', code: code.trim().toUpperCase() });
  }

  public quickMatch(): void {
    this.send({ type: 'quick_match' });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'set_ready', ready });
  }

  public switchTeam(team: 'A' | 'B'): void {
    this.send({ type: 'switch_team', team });
  }

  public updateVehicle(vehicleId: string, vehicleColor: string): void {
    this.send({ type: 'update_vehicle', vehicleId, vehicleColor });
  }

  public updateRoomConfig(
    patch: Partial<{
      zoneId: BiomeId;
      weather: WeatherType;
      timeOfDay: TimeOfDay;
      laps: number;
      aiCount: number;
      matchMode: 'ffa' | 'team_battle';
      teamFormat: '2v2' | '3v3' | '4v4';
    }>
  ): void {
    this.send({ type: 'update_room_config', ...patch });
  }

  public startRoomRace(): void {
    this.send({ type: 'start_race' });
  }

  public sendVehicleState(pkt: Omit<RemoteVehiclePacket, 'playerId' | 'username' | 'ts'>): void {
    this.send({ type: 'vehicle_state', packet: pkt });
  }
}
