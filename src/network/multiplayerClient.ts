import type {
  AirplaneState,
  AirDropPhase,
  BotAiProfile,
  BrMatchMode,
  BrMatchPhase,
  ConsumableKind,
  FriendRequestItem,
  FriendSummary,
  MatchSummary,
  SafeZoneState,
  SquadInviteItem,
  SquadState,
} from '../../shared/brProtocol';
import { CharacterOutfitId } from '../game/characterTextures';
import {
  CharacterAnimState,
  CharacterBaseAnimState,
  WeaponUpperAnimState,
} from '../game/playerCharacter';
import { WeaponId } from '../game/weapons';

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface PlayerInputCommand {
  seq: number;
  timestamp: number;
  dt: number;
  moveX: number;
  moveZ: number;
  cameraYaw: number;
  cameraPitch: number;
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
  inVehicle: boolean;
  vehicleId?: string | null;
  vehicleX?: number;
  vehicleZ?: number;
  vehicleYaw?: number;
  weaponId: WeaponId;
  aiming: boolean;
  firing: boolean;
  reloading: boolean;
}

export interface AuthoritativePlayerState {
  playerId: string;
  teamId?: string;
  callsign: string;
  outfit: CharacterOutfitId;
  isBot?: boolean;
  aiProfile?: BotAiProfile;
  airPhase?: AirDropPhase;
  x: number;
  y: number;
  z: number;
  yaw: number;
  aimPitch?: number;
  vx: number;
  vy: number;
  vz: number;
  animState: CharacterAnimState;
  baseAnimState?: CharacterBaseAnimState;
  weaponUpperAnim?: WeaponUpperAnimState;
  weaponId?: WeaponId;
  aiming?: boolean;
  reloading?: boolean;
  inVehicle: boolean;
  vehicleId?: string | null;
  vehicleX?: number;
  vehicleZ?: number;
  vehicleYaw?: number;
  health?: number;
  maxHealth?: number;
  alive?: boolean;
  kills?: number;
  lastAckSeq: number;
}

export interface MultiplayerChatMessage {
  id: string;
  playerId: string;
  callsign: string;
  text: string;
  timestampIso: string;
}

export interface MultiplayerWorldPing {
  id: string;
  playerId: string;
  callsign: string;
  x: number;
  z: number;
  label: string;
}

export interface KillFeedItem {
  id: string;
  killerId: string;
  killerCallsign: string;
  victimId: string;
  victimCallsign: string;
  weaponId: string;
  timestampMs: number;
}

export interface MultiplayerSnapshotEvent {
  status: ConnectionStatus;
  playerId: string;
  callsign: string;
  serverUrl: string;
  rttMs: number | null;
  remotePlayers: AuthoritativePlayerState[];
  chatMessages: MultiplayerChatMessage[];
  worldPings: MultiplayerWorldPing[];
  killFeed: KillFeedItem[];
  safeZone: SafeZoneState | null;
  match: MatchSummary | null;
  matchSeed: number | null;
  matchPhase: BrMatchPhase | null;
  waitingRemainingSec: number;
  airplane: AirplaneState | null;
  squad: SquadState | null;
  friends: FriendSummary[];
  incomingRequests: FriendRequestItem[];
  squadInvites: SquadInviteItem[];
  lastError: string | null;
}

export interface RemoteCombatEvent {
  type: 'fire' | 'reload' | 'equip' | 'vehicle_enter' | 'vehicle_exit';
  playerId: string;
  weaponId?: WeaponId;
  origin?: [number, number, number];
  dir?: [number, number, number];
}

export interface WorldSyncCallbacks {
  onDoorState?: (doorId: string, isOpen: boolean, playerId: string) => void;
  onLootClaimed?: (lootId: string, playerId: string) => void;
  onLootRejected?: (lootId: string, reason: string) => void;
  onHealthUpdate?: (playerId: string, health: number, maxHealth: number, source: string) => void;
  onPoliceAlert?: (triggerPlayerId: string, killerCallsign: string, x: number, z: number, units: number) => void;
  onMatchUpdate?: (match: MatchSummary) => void;
}

export class MultiplayerClient {
  public playerId: string;
  private callsign: string;
  private outfit: CharacterOutfitId;
  private authToken: string | null = null; // Strictly kept in JS memory (never localStorage)
  private httpBaseUrl = '';
  private ws: WebSocket | null = null;
  private serverUrl = '';
  private status: ConnectionStatus = 'disconnected';
  private lastError: string | null = null;
  private rttMs: number | null = null;

  private seqCounter = 0;
  private pendingInputs: PlayerInputCommand[] = [];
  private remotePlayers = new Map<string, AuthoritativePlayerState>();
  private chatMessages: MultiplayerChatMessage[] = [];
  private worldPings: MultiplayerWorldPing[] = [];
  private killFeed: KillFeedItem[] = [];
  private latestSafeZone: SafeZoneState | null = null;
  private latestMatch: MatchSummary | null = null;
  private latestMatchSeed: number | null = null;
  private latestPhase: BrMatchPhase | null = null;
  private waitingRemainingSec = 0;
  private latestAirplane: AirplaneState | null = null;
  private squad: SquadState | null = null;
  private friends: FriendSummary[] = [];
  private incomingRequests: FriendRequestItem[] = [];
  private squadInvites: SquadInviteItem[] = [];

  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private manualDisconnect = false;

  private onStateChange?: (snap: MultiplayerSnapshotEvent) => void;
  private onAuthoritativeSelf?: (selfState: AuthoritativePlayerState) => void;
  private onRemoteCombatEvent?: (evt: RemoteCombatEvent) => void;
  private worldSyncCallbacks: WorldSyncCallbacks = {};

  constructor(
    callsign = 'Operator-01',
    outfit: CharacterOutfitId = 'grove_classic',
    onStateChange?: (snap: MultiplayerSnapshotEvent) => void,
    onAuthoritativeSelf?: (selfState: AuthoritativePlayerState) => void,
    onRemoteCombatEvent?: (evt: RemoteCombatEvent) => void
  ) {
    this.playerId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `nc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.callsign = callsign;
    this.outfit = outfit;
    this.onStateChange = onStateChange;
    this.onAuthoritativeSelf = onAuthoritativeSelf;
    this.onRemoteCombatEvent = onRemoteCombatEvent;
  }

  public setWorldSyncCallbacks(callbacks: WorldSyncCallbacks) {
    this.worldSyncCallbacks = callbacks;
  }

  public setProfile(callsign: string, outfit: CharacterOutfitId) {
    const clean = callsign.trim().slice(0, 24) || 'Operator-01';
    this.callsign = clean;
    this.outfit = outfit;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'profile_update',
          callsign: this.callsign,
          outfit: this.outfit,
        })
      );
    }
  }

  private getSameOriginBase(): string {
    if (typeof window === 'undefined') return '';
    return window.location.origin;
  }

  private deriveHttpBase(wsOrHttpUrl?: string): string {
    if (!wsOrHttpUrl) return this.getSameOriginBase();
    try {
      const parsed = new URL(wsOrHttpUrl, this.getSameOriginBase() || 'http://127.0.0.1:3000');
      const proto = parsed.protocol === 'wss:' || parsed.protocol === 'https:' ? 'https:' : 'http:';
      return `${proto}//${parsed.host}`;
    } catch {
      return this.getSameOriginBase();
    }
  }

  private deriveWsUrl(httpBase: string, ticket?: string): string {
    const parsed = new URL(httpBase || 'http://127.0.0.1:3000');
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    const q = ticket ? `?ticket=${encodeURIComponent(ticket)}` : '';
    return `${wsProto}//${parsed.host}/ws${q}`;
  }

  private async apiJson<T>(
    path: string,
    method: 'GET' | 'POST' = 'GET',
    body?: unknown
  ): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
    const base = this.httpBaseUrl || this.getSameOriginBase();
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.authToken) headers.Authorization = `Bearer ${this.authToken}`;
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        return { ok: false, error: json.error || `HTTP ${res.status}` };
      }
      return { ok: true, data: json };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  public async ensureSession(firebaseIdToken?: string): Promise<boolean> {
    if (!this.httpBaseUrl) {
      this.httpBaseUrl = this.getSameOriginBase();
    }
    if (firebaseIdToken) {
      const res = await this.apiJson<{ token: string; playerId: string; callsign: string }>(
        '/api/auth/firebase',
        'POST',
        { idToken: firebaseIdToken, callsign: this.callsign, outfit: this.outfit }
      );
      if (res.ok) {
        this.authToken = res.data.token;
        this.playerId = res.data.playerId;
        this.callsign = res.data.callsign;
        this.emitState();
        return true;
      }
    }
    if (this.authToken) return true;
    const res = await this.apiJson<{ token: string; playerId: string; callsign: string }>(
      '/api/auth/session',
      'POST',
      { callsign: this.callsign, outfit: this.outfit }
    );
    if (!res.ok) {
      this.lastError = res.error;
      this.emitState();
      return false;
    }
    this.authToken = res.data.token;
    this.playerId = res.data.playerId;
    this.callsign = res.data.callsign;
    this.emitState();
    return true;
  }

  public async connectSameOrigin(firebaseIdToken?: string): Promise<boolean> {
    const base = this.getSameOriginBase();
    return this.connectWithAuth(base, firebaseIdToken);
  }

  public async connectWithAuth(baseOrWsUrl: string, firebaseIdToken?: string): Promise<boolean> {
    this.httpBaseUrl = this.deriveHttpBase(baseOrWsUrl);
    const authed = await this.ensureSession(firebaseIdToken);
    if (!authed) return false;

    const ticketRes = await this.apiJson<{ ticket: string }>('/api/auth/ws-ticket', 'POST', {});
    if (!ticketRes.ok) {
      this.lastError = ticketRes.error;
      this.status = 'error';
      this.emitState();
      return false;
    }

    const wsUrl = this.deriveWsUrl(this.httpBaseUrl, ticketRes.data.ticket);
    this.connectRawWebSocket(wsUrl);
    await this.refreshSocialState();
    return true;
  }

  public connect(url: string) {
    const trimmed = url.trim();
    if (!trimmed) {
      this.status = 'error';
      this.lastError = 'Enter a valid WebSocket server URL (ws:// or wss://).';
      this.emitState();
      return;
    }

    // Attempt full authenticated session + ticket handshake first
    void this.connectWithAuth(trimmed);
  }

  private connectRawWebSocket(wsUrl: string) {
    this.manualDisconnect = false;
    this.serverUrl = wsUrl.split('?')[0];
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
    this.status = this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting';
    this.lastError = null;
    this.emitState();

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.status = 'connected';
        this.reconnectAttempts = 0;
        this.lastError = null;
        if (this.authToken && !wsUrl.includes('ticket=')) {
          ws.send(JSON.stringify({ type: 'auth', token: this.authToken }));
        }
        this.startPingLoop();
        this.emitState();
      };

      ws.onmessage = (evt) => {
        this.handleMessage(evt.data);
      };

      ws.onerror = () => {
        this.lastError = 'Unable to reach multiplayer authority server.';
      };

      ws.onclose = () => {
        this.clearPingTimer();
        if (this.manualDisconnect) {
          this.status = 'disconnected';
          this.remotePlayers.clear();
          this.emitState();
          return;
        }
        this.scheduleReconnect();
      };
    } catch (err) {
      this.status = 'error';
      this.lastError = err instanceof Error ? err.message : 'WebSocket initialization failed.';
      this.emitState();
    }
  }

  public disconnect() {
    this.manualDisconnect = true;
    this.reconnectAttempts = 0;
    this.clearTimers();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.remotePlayers.clear();
    this.pendingInputs = [];
    this.status = 'disconnected';
    this.rttMs = null;
    this.emitState();
  }

  // --- Social & Matchmaking HTTP + WS Controls ---

  public async refreshSocialState(): Promise<void> {
    if (!this.authToken) return;
    const [fRes, sRes] = await Promise.all([
      this.apiJson<{
        friends: FriendSummary[];
        incomingRequests: FriendRequestItem[];
        squadInvites: SquadInviteItem[];
      }>('/api/friends', 'GET'),
      this.apiJson<{ squad: SquadState | null }>('/api/squads/current', 'GET'),
    ]);
    if (fRes.ok) {
      this.friends = fRes.data.friends;
      this.incomingRequests = fRes.data.incomingRequests;
      this.squadInvites = fRes.data.squadInvites;
    }
    if (sRes.ok) {
      this.squad = sRes.data.squad;
    }
    this.emitState();
  }

  public async sendFriendRequest(target: string): Promise<{ ok: boolean; error?: string }> {
    if (!(await this.ensureSession())) return { ok: false, error: 'Session unavailable' };
    const res = await this.apiJson<{ request: FriendRequestItem }>('/api/friends/request', 'POST', {
      target,
    });
    if (!res.ok) return { ok: false, error: res.error };
    await this.refreshSocialState();
    return { ok: true };
  }

  public async respondFriendRequest(requestId: string, accept: boolean): Promise<boolean> {
    const res = await this.apiJson<{ ok: boolean }>('/api/friends/respond', 'POST', {
      requestId,
      accept,
    });
    if (res.ok) await this.refreshSocialState();
    return res.ok;
  }

  public async createSquad(mode: BrMatchMode): Promise<SquadState | null> {
    if (!(await this.ensureSession())) return null;
    const res = await this.apiJson<{ squad: SquadState }>('/api/squads/create', 'POST', { mode });
    if (res.ok) {
      this.squad = res.data.squad;
      this.emitState();
      return res.data.squad;
    }
    this.lastError = res.error;
    this.emitState();
    return null;
  }

  public async joinSquadByCode(inviteCode: string): Promise<{ ok: boolean; error?: string }> {
    if (!(await this.ensureSession())) return { ok: false, error: 'Session unavailable' };
    const res = await this.apiJson<{ squad: SquadState }>('/api/squads/join', 'POST', { inviteCode });
    if (!res.ok) return { ok: false, error: res.error };
    this.squad = res.data.squad;
    this.emitState();
    return { ok: true };
  }

  public async inviteFriendToSquad(friendId: string): Promise<{ ok: boolean; error?: string }> {
    const res = await this.apiJson<{ squad: SquadState | null }>('/api/squads/invite', 'POST', {
      friendId,
    });
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data.squad) this.squad = res.data.squad;
    this.emitState();
    return { ok: true };
  }

  public async respondSquadInvite(inviteId: string, accept: boolean): Promise<boolean> {
    const res = await this.apiJson<{ squad: SquadState | null }>('/api/squads/invite/respond', 'POST', {
      inviteId,
      accept,
    });
    if (res.ok) {
      this.squad = res.data.squad;
      await this.refreshSocialState();
    }
    return res.ok;
  }

  public async setSquadReady(ready: boolean): Promise<boolean> {
    const res = await this.apiJson<{ squad: SquadState }>('/api/squads/ready', 'POST', { ready });
    if (res.ok) {
      this.squad = res.data.squad;
      this.emitState();
    }
    return res.ok;
  }

  public async leaveSquad(): Promise<void> {
    await this.apiJson('/api/squads/leave', 'POST', {});
    this.squad = null;
    this.emitState();
  }

  public async startMatch(
    mode: BrMatchMode,
    fillAiTeammates: boolean
  ): Promise<MatchSummary | null> {
    if (this.status !== 'connected') {
      await this.connectSameOrigin();
    }
    const res = await this.apiJson<{ match: MatchSummary }>('/api/matchmaking/queue', 'POST', {
      mode,
      fillAiTeammates,
      fillAiBots: true,
    });
    if (res.ok) {
      this.latestMatch = res.data.match;
      this.latestMatchSeed = res.data.match.matchSeed;
      this.latestPhase = res.data.match.phase;
      this.waitingRemainingSec = res.data.match.waitingRemainingSec;
      this.latestAirplane = res.data.match.airplane;
      this.emitState();
      return res.data.match;
    }
    return null;
  }

  public async leaveMatch(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave_match' }));
    } else if (this.authToken) {
      await this.apiJson('/api/matchmaking/leave', 'POST', {});
    }
    this.latestMatch = null;
    this.latestPhase = null;
    this.latestAirplane = null;
    this.emitState();
  }

  // --- In-Game Synchronized Commands ---

  public sendInput(cmd: Omit<PlayerInputCommand, 'seq' | 'timestamp'>): number {
    const seq = ++this.seqCounter;
    const packet: PlayerInputCommand = {
      ...cmd,
      seq,
      timestamp: performance.now(),
    };

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.pendingInputs.push(packet);
      if (this.pendingInputs.length > 60) {
        this.pendingInputs.shift();
      }
      this.ws.send(
        JSON.stringify({
          type: 'input',
          playerId: this.playerId,
          ...packet,
        })
      );
    }
    return seq;
  }

  public sendJumpPlane() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'jump_plane' }));
    }
  }

  public sendDeployParachute() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'deploy_parachute' }));
    }
  }

  public sendLanded(x: number, y: number, z: number) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'landed', x, y, z }));
    }
  }

  public sendDoorToggle(doorId: string, isOpen: boolean) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'door_toggle', doorId, isOpen }));
    }
  }

  public sendLootClaim(lootId: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'loot_claim', lootId }));
    }
  }

  public sendUseConsumable(kind: ConsumableKind) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'use_consumable', kind }));
    }
  }

  public sendVehicleRam(vehicleId: string, targetId: string, speed: number) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'vehicle_ram', vehicleId, targetId, speed }));
    }
  }

  public sendReportKill(victimId: string, weaponId = 'rifle', x?: number, z?: number) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'report_kill', victimId, weaponId, x, z }));
    }
  }

  public sendCombatEvent(
    eventType: RemoteCombatEvent['type'],
    payload: Omit<RemoteCombatEvent, 'type' | 'playerId'> = {}
  ) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'combat_event',
          eventType,
          playerId: this.playerId,
          timestamp: performance.now(),
          ...payload,
        })
      );
    }
  }

  public sendChatMessage(text: string): boolean {
    const trimmed = text.trim().slice(0, 160);
    if (!trimmed || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(
      JSON.stringify({
        type: 'chat_message',
        text: trimmed,
      })
    );
    return true;
  }

  public sendWorldPing(x: number, z: number, label = 'Squad Waypoint'): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(
      JSON.stringify({
        type: 'world_ping',
        x,
        z,
        label: label.slice(0, 48),
      })
    );
    return true;
  }

  public getRemotePlayers(): AuthoritativePlayerState[] {
    return Array.from(this.remotePlayers.values());
  }

  public getSnapshot(): MultiplayerSnapshotEvent {
    return {
      status: this.status,
      playerId: this.playerId,
      callsign: this.callsign,
      serverUrl: this.serverUrl,
      rttMs: this.rttMs,
      remotePlayers: this.getRemotePlayers(),
      chatMessages: [...this.chatMessages],
      worldPings: [...this.worldPings],
      killFeed: [...this.killFeed],
      safeZone: this.latestSafeZone ? { ...this.latestSafeZone } : null,
      match: this.latestMatch ? { ...this.latestMatch } : null,
      matchSeed: this.latestMatchSeed,
      matchPhase: this.latestPhase,
      waitingRemainingSec: this.waitingRemainingSec,
      airplane: this.latestAirplane ? { ...this.latestAirplane } : null,
      squad: this.squad,
      friends: [...this.friends],
      incomingRequests: [...this.incomingRequests],
      squadInvites: [...this.squadInvites],
      lastError: this.lastError,
    };
  }

  private handleMessage(raw: unknown) {
    if (typeof raw !== 'string') return;
    try {
      const msg = JSON.parse(raw) as Record<string, unknown>;
      const type = msg.type;

      if (type === 'auth_ok' && typeof msg.playerId === 'string') {
        this.playerId = msg.playerId;
        if (typeof msg.callsign === 'string') this.callsign = msg.callsign;
        this.emitState();
        return;
      }

      if (type === 'pong' && typeof msg.ts === 'number') {
        this.rttMs = Math.max(1, Math.round(performance.now() - msg.ts));
        this.emitState();
        return;
      }

      if (type === 'error' && typeof msg.message === 'string') {
        this.lastError = msg.message;
        this.emitState();
        return;
      }

      if (type === 'social_update') {
        if (Array.isArray(msg.friends)) this.friends = msg.friends as FriendSummary[];
        if (Array.isArray(msg.incomingRequests)) {
          this.incomingRequests = msg.incomingRequests as FriendRequestItem[];
        }
        if (Array.isArray(msg.squadInvites)) {
          this.squadInvites = msg.squadInvites as SquadInviteItem[];
        }
        this.emitState();
        return;
      }

      if (type === 'squad_update') {
        this.squad = (msg.squad as SquadState | null) ?? null;
        this.emitState();
        return;
      }

      if ((type === 'match_joined' || type === 'match_update') && msg.match) {
        const m = msg.match as MatchSummary;
        this.latestMatch = m;
        this.latestMatchSeed = m.matchSeed;
        this.latestPhase = m.phase;
        this.waitingRemainingSec = m.waitingRemainingSec;
        this.latestAirplane = m.airplane;
        this.worldSyncCallbacks.onMatchUpdate?.(m);
        this.emitState();
        return;
      }

      if (type === 'world_snapshot' && Array.isArray(msg.players)) {
        if (msg.safeZone) {
          this.latestSafeZone = msg.safeZone as SafeZoneState;
        }
        if (typeof msg.matchSeed === 'number') this.latestMatchSeed = msg.matchSeed;
        if (typeof msg.phase === 'string') this.latestPhase = msg.phase as BrMatchPhase;
        if (typeof msg.waitingRemainingSec === 'number') {
          this.waitingRemainingSec = msg.waitingRemainingSec;
        }
        if (msg.airplane !== undefined) {
          this.latestAirplane = (msg.airplane as AirplaneState | null) ?? null;
        }

        const players = msg.players as AuthoritativePlayerState[];
        const seen = new Set<string>();
        for (const p of players) {
          if (!p.playerId) continue;
          if (p.playerId === this.playerId) {
            this.pendingInputs = this.pendingInputs.filter((i) => i.seq > p.lastAckSeq);
            this.onAuthoritativeSelf?.(p);
          } else {
            seen.add(p.playerId);
            this.remotePlayers.set(p.playerId, p);
          }
        }
        for (const id of this.remotePlayers.keys()) {
          if (!seen.has(id)) {
            this.remotePlayers.delete(id);
          }
        }
        this.emitState();
        return;
      }

      if (type === 'door_state' && typeof msg.doorId === 'string') {
        this.worldSyncCallbacks.onDoorState?.(
          msg.doorId,
          Boolean(msg.isOpen),
          String(msg.playerId || '')
        );
        return;
      }

      if (type === 'loot_claimed' && typeof msg.lootId === 'string') {
        this.worldSyncCallbacks.onLootClaimed?.(msg.lootId, String(msg.playerId || ''));
        return;
      }

      if (type === 'loot_rejected' && typeof msg.lootId === 'string') {
        this.worldSyncCallbacks.onLootRejected?.(msg.lootId, String(msg.reason || 'Unavailable'));
        return;
      }

      if (type === 'health_update' && typeof msg.playerId === 'string' && typeof msg.health === 'number') {
        this.worldSyncCallbacks.onHealthUpdate?.(
          msg.playerId,
          msg.health,
          typeof msg.maxHealth === 'number' ? msg.maxHealth : 200,
          String(msg.source || '')
        );
        return;
      }

      if (type === 'police_alert' && typeof msg.triggerPlayerId === 'string') {
        this.worldSyncCallbacks.onPoliceAlert?.(
          msg.triggerPlayerId,
          String(msg.killerCallsign || ''),
          Number(msg.x || 0),
          Number(msg.z || 0),
          Number(msg.units || 1)
        );
        return;
      }

      if (type === 'kill_feed' && typeof msg.killerCallsign === 'string' && typeof msg.victimCallsign === 'string') {
        this.killFeed = [
          ...this.killFeed.slice(-7),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            killerId: String(msg.killerId || ''),
            killerCallsign: msg.killerCallsign,
            victimId: String(msg.victimId || ''),
            victimCallsign: msg.victimCallsign,
            weaponId: String(msg.weaponId || 'rifle'),
            timestampMs: Date.now(),
          },
        ];
        this.emitState();
        return;
      }

      if (
        type === 'combat_event' &&
        msg.eventType &&
        msg.playerId &&
        msg.playerId !== this.playerId
      ) {
        this.onRemoteCombatEvent?.({
          type: msg.eventType as RemoteCombatEvent['type'],
          playerId: String(msg.playerId),
          weaponId: msg.weaponId as WeaponId | undefined,
          origin: msg.origin as [number, number, number] | undefined,
          dir: msg.dir as [number, number, number] | undefined,
        });
      } else if (type === 'chat_message' && msg.text && msg.playerId) {
        this.chatMessages = [
          ...this.chatMessages.slice(-24),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            playerId: String(msg.playerId),
            callsign: String(msg.callsign || 'Player'),
            text: String(msg.text).slice(0, 160),
            timestampIso: String(msg.timestampIso || new Date().toISOString()),
          },
        ];
        this.emitState();
      } else if (
        type === 'world_ping' &&
        typeof msg.x === 'number' &&
        typeof msg.z === 'number' &&
        msg.playerId
      ) {
        this.worldPings = [
          ...this.worldPings.filter((wp) => wp.playerId !== msg.playerId),
          {
            id: `ping-${msg.playerId}`,
            playerId: String(msg.playerId),
            callsign: String(msg.callsign || 'Player'),
            x: msg.x,
            z: msg.z,
            label: String(msg.label || 'Squad Waypoint'),
          },
        ];
        this.emitState();
      } else if (type === 'player_left' && typeof msg.playerId === 'string') {
        this.remotePlayers.delete(msg.playerId);
        this.emitState();
      }
    } catch {
      // Ignore malformed frames
    }
  }

  private startPingLoop() {
    this.clearPingTimer();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping', ts: performance.now() }));
      }
    }, 2500);
  }

  private scheduleReconnect() {
    if (this.reconnectAttempts >= 5) {
      this.status = 'error';
      this.lastError = 'Server unreachable after 5 reconnect attempts.';
      this.emitState();
      return;
    }
    this.reconnectAttempts++;
    this.status = 'reconnecting';
    this.emitState();
    const delayMs = Math.min(12000, 1000 * Math.pow(2, this.reconnectAttempts - 1));
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.manualDisconnect && this.httpBaseUrl) {
        void this.connectWithAuth(this.httpBaseUrl);
      }
    }, delayMs);
  }

  private clearPingTimer() {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimers() {
    this.clearPingTimer();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private emitState() {
    this.onStateChange?.(this.getSnapshot());
  }
}

