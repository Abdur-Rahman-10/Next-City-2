export type BrMatchMode = 'solo' | 'duo' | 'squad';

export const MAX_MATCH_PLAYERS = 50;
export const MAX_SQUAD_SIZE = 4;
export const MAX_HEALTH = 200;
export const WAITING_AREA_DURATION_SEC = 20;

export const WAITING_AREA_CENTER = {
  x: 2200,
  y: 2.0,
  z: 0,
} as const;
export const WAITING_AREA_HALF_EXTENT = 34;

export interface SafeZoneStageSpec {
  phase: number;
  waitSec: number;
  shrinkSec: number;
  targetRadius: number;
  damagePerSec: number;
}

/**
 * Canonical Safe Zone timing & storm damage schedule:
 * - Zone 1 starts 600s (10 min) after match start -> 1 HP/s outside zone
 * - Zone 2 starts 300s (5 min) after Zone 1 -> 2 HP/s outside zone
 * - Zone 3 starts 180s (3 min) after Zone 2 -> 3 HP/s outside zone
 * - Zone 4+ escalates to 6+ HP/s
 */
export const BR_SAFE_ZONE_SCHEDULE: SafeZoneStageSpec[] = [
  { phase: 1, waitSec: 600, shrinkSec: 90, targetRadius: 960, damagePerSec: 1 },
  { phase: 2, waitSec: 300, shrinkSec: 75, targetRadius: 620, damagePerSec: 2 },
  { phase: 3, waitSec: 180, shrinkSec: 60, targetRadius: 340, damagePerSec: 3 },
  { phase: 4, waitSec: 150, shrinkSec: 45, targetRadius: 155, damagePerSec: 6 },
  { phase: 5, waitSec: 120, shrinkSec: 35, targetRadius: 55, damagePerSec: 6 },
  { phase: 6, waitSec: 90, shrinkSec: 25, targetRadius: 14, damagePerSec: 8 },
];

export const MODE_MAX_TEAM_SIZE: Record<BrMatchMode, number> = {
  solo: 1,
  duo: 2,
  squad: 4,
};

export type PlayerPresenceStatus = 'offline' | 'online' | 'in_lobby' | 'in_match';
export type CharacterOutfitId = 'grove_classic' | 'coastal_aloha' | 'street_overshirt';

export interface PlayerIdentity {
  playerId: string;
  callsign: string;
  outfit: CharacterOutfitId;
  authProvider: 'guest' | 'firebase';
  uid?: string;
}

export interface FriendSummary {
  playerId: string;
  callsign: string;
  status: PlayerPresenceStatus;
  squadId: string | null;
}

export interface FriendRequestItem {
  requestId: string;
  fromPlayerId: string;
  fromCallsign: string;
  toPlayerId: string;
  toCallsign: string;
  createdAtIso: string;
}

export interface SquadMemberState {
  playerId: string;
  callsign: string;
  outfit: CharacterOutfitId;
  ready: boolean;
  isLeader: boolean;
  online: boolean;
  isAi?: boolean;
}

export interface SquadState {
  squadId: string;
  inviteCode: string;
  mode: BrMatchMode;
  maxMembers: number;
  leaderId: string;
  members: SquadMemberState[];
  matchId: string | null;
}

export interface SquadInviteItem {
  inviteId: string;
  squadId: string;
  mode: BrMatchMode;
  fromPlayerId: string;
  fromCallsign: string;
  createdAtIso: string;
}

export type BrMatchPhase = 'lobby' | 'waiting' | 'countdown' | 'airplane' | 'active' | 'ended';
export type AirDropPhase = 'lobby' | 'waiting' | 'plane' | 'freefall' | 'parachute' | 'landed';
export type BotAiProfile = 'aggressive' | 'defensive' | 'loot_focused' | 'squad_support';

export type ConsumableKind = 'medkit' | 'bandage' | 'juice' | 'mushroom' | 'coconut';

export interface ConsumableHealSpec {
  kind: ConsumableKind;
  label: string;
  instantHeal: number;
  hotPerSec: number;
  hotDurationSec: number;
  castDurationSec: number;
}

export const CONSUMABLE_SPECS: Record<ConsumableKind, ConsumableHealSpec> = {
  medkit: { kind: 'medkit', label: 'Medkit', instantHeal: 75, hotPerSec: 0, hotDurationSec: 0, castDurationSec: 1.4 },
  bandage: { kind: 'bandage', label: 'Bandage', instantHeal: 25, hotPerSec: 0, hotDurationSec: 0, castDurationSec: 0.7 },
  juice: { kind: 'juice', label: 'Tropical Juice', instantHeal: 10, hotPerSec: 6, hotDurationSec: 5, castDurationSec: 0.6 },
  mushroom: { kind: 'mushroom', label: 'Forest Mushroom', instantHeal: 12, hotPerSec: 4, hotDurationSec: 5, castDurationSec: 0.5 },
  coconut: { kind: 'coconut', label: 'Fresh Coconut', instantHeal: 10, hotPerSec: 3, hotDurationSec: 4, castDurationSec: 0.5 },
};

export interface AirplaneState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  progress: number;
}

export interface SafeZoneState {
  phase: number;
  centerX: number;
  centerZ: number;
  currentRadius: number;
  targetCenterX: number;
  targetCenterZ: number;
  targetRadius: number;
  damagePerSec: number;
  phaseRemainingSec: number;
  isShrinking?: boolean;
}

export interface GlooWallState {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  expiresAtMs: number;
}

export interface WorldLootItem {
  id: string;
  kind:
    | 'weapon'
    | 'ammo'
    | 'medkit'
    | 'bandage'
    | 'juice'
    | 'mushroom'
    | 'coconut'
    | 'armor'
    | 'gloo_wall'
    | 'grenade'
    | 'helmet'
    | 'vest'
    | 'backpack';
  weaponId?: string;
  amount: number;
  x: number;
  y: number;
  z: number;
  claimedBy?: string | null;
}

export interface MatchSummary {
  matchId: string;
  mode: BrMatchMode;
  phase: BrMatchPhase;
  matchSeed: number;
  playerCount: number;
  humanCount: number;
  botCount: number;
  aiTeammatesCount: number;
  aliveCount: number;
  maxPlayers: number;
  tickRateHz: number;
  countdownSec: number;
  waitingRemainingSec: number;
  airplane: AirplaneState | null;
  winnerId: string | null;
  winnerTeamId: string | null;
}

export interface BrServerPlayerState {
  playerId: string;
  teamId: string;
  callsign: string;
  outfit: CharacterOutfitId;
  isBot?: boolean;
  aiProfile?: BotAiProfile;
  airPhase: AirDropPhase;
  x: number;
  y: number;
  z: number;
  yaw: number;
  aimPitch: number;
  vx: number;
  vy: number;
  vz: number;
  health: number;
  maxHealth: number;
  armor: number;
  alive: boolean;
  kills: number;
  inVehicle: boolean;
  vehicleId: string | null;
  vehicleX?: number;
  vehicleZ?: number;
  vehicleYaw?: number;
  weaponId: string;
  aiming: boolean;
  reloading: boolean;
  glooWalls: number;
  medkits: number;
  bandages: number;
  juices: number;
  mushrooms: number;
  coconuts: number;
  animState: string;
  lastAckSeq: number;
}

export type WsClientMessage =
  | { type: 'auth'; token: string }
  | { type: 'ping'; ts: number }
  | { type: 'profile_update'; callsign: string; outfit: string }
  | { type: 'join_match'; matchId?: string; mode?: BrMatchMode }
  | { type: 'start_match'; mode?: BrMatchMode; fillAiTeammates?: boolean; fillAiBots?: boolean }
  | { type: 'leave_match' }
  | {
      type: 'input';
      seq: number;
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
      weaponId: string;
      aiming: boolean;
      firing: boolean;
      reloading: boolean;
    }
  | { type: 'jump_plane' }
  | { type: 'deploy_parachute' }
  | { type: 'landed'; x: number; y: number; z: number }
  | { type: 'door_toggle'; doorId: string; isOpen: boolean }
  | { type: 'loot_claim'; lootId: string }
  | { type: 'use_consumable'; kind: ConsumableKind }
  | { type: 'vehicle_ram'; vehicleId: string; targetId: string; speed: number }
  | { type: 'report_kill'; victimId: string; weaponId?: string; x?: number; z?: number }
  | {
      type: 'combat_event';
      eventType: 'fire' | 'reload' | 'equip' | 'vehicle_enter' | 'vehicle_exit';
      weaponId?: string;
      origin?: [number, number, number];
      dir?: [number, number, number];
    }
  | { type: 'chat_message'; text: string }
  | { type: 'world_ping'; x: number; z: number; label?: string };

export type WsServerMessage =
  | { type: 'auth_ok'; playerId: string; callsign: string }
  | { type: 'error'; code: string; message: string }
  | { type: 'pong'; ts: number }
  | { type: 'social_update'; friends: FriendSummary[]; incomingRequests: FriendRequestItem[]; squadInvites: SquadInviteItem[] }
  | { type: 'squad_update'; squad: SquadState | null }
  | { type: 'match_joined'; match: MatchSummary }
  | { type: 'match_update'; match: MatchSummary }
  | {
      type: 'world_snapshot';
      matchId: string;
      matchSeed: number;
      tick: number;
      phase: BrMatchPhase;
      waitingRemainingSec: number;
      aliveCount: number;
      airplane: AirplaneState | null;
      players: BrServerPlayerState[];
      safeZone?: SafeZoneState;
      doors?: Record<string, boolean>;
    }
  | { type: 'door_state'; doorId: string; isOpen: boolean; playerId: string }
  | { type: 'loot_claimed'; lootId: string; playerId: string }
  | { type: 'loot_rejected'; lootId: string; reason: string }
  | { type: 'health_update'; playerId: string; health: number; maxHealth: number; source: string }
  | { type: 'police_alert'; triggerPlayerId: string; killerCallsign: string; x: number; z: number; units: number }
  | { type: 'kill_feed'; killerId: string; killerCallsign: string; victimId: string; victimCallsign: string; weaponId: string }
  | {
      type: 'combat_event';
      eventType: 'fire' | 'reload' | 'equip' | 'vehicle_enter' | 'vehicle_exit';
      playerId: string;
      weaponId?: string;
      origin?: [number, number, number];
      dir?: [number, number, number];
    }
  | { type: 'chat_message'; id: string; playerId: string; callsign: string; text: string; timestampIso: string }
  | { type: 'world_ping'; playerId: string; callsign: string; x: number; z: number; label: string }
  | { type: 'player_left'; playerId: string };

