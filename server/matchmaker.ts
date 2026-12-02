import crypto from 'node:crypto';
import {
  BR_SAFE_ZONE_SCHEDULE,
  CONSUMABLE_SPECS,
  MAX_HEALTH,
  MAX_MATCH_PLAYERS,
  MODE_MAX_TEAM_SIZE,
  WAITING_AREA_CENTER,
  WAITING_AREA_DURATION_SEC,
  WAITING_AREA_HALF_EXTENT,
  type AirplaneState,
  type BotAiProfile,
  type BrMatchMode,
  type BrMatchPhase,
  type BrServerPlayerState,
  type CharacterOutfitId,
  type ConsumableKind,
  type MatchSummary,
  type SafeZoneStageSpec,
  type SafeZoneState,
  type WsServerMessage,
} from '../shared/brProtocol.ts';
import {
  computeAirplaneFlightRoute,
  computeRandomSafeZoneCenter,
  createSeededRng,
  deriveSubSeed,
} from '../shared/brMath.ts';
import { CITY_PLAYABLE_BOUND, CITY_SPAWN_POINTS, resolveCircleCollisions } from '../shared/cityMap.ts';
import type { SessionTokenPayload } from './auth.ts';
import type { SocialCoordinator } from './social.ts';

interface QueuedInput {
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

interface ActiveHotHeal {
  ratePerSec: number;
  remainingSec: number;
}

interface RoomPlayer extends BrServerPlayerState {
  pendingInputs: QueuedInput[];
  lastSpeedViolationAtMs: number;
  activeHots: ActiveHotHeal[];
  botDropProgress?: number;
  botPatrolAngle?: number;
}

export interface BrMatchRoomOptions {
  matchSeed?: number;
  waitingDurationSec?: number;
  airplaneDurationSec?: number;
  zoneSchedule?: SafeZoneStageSpec[];
}

export type BroadcastSink = (playerIds: string[], msg: WsServerMessage) => void;

const OUTFIT_CYCLE: CharacterOutfitId[] = ['grove_classic', 'coastal_aloha', 'street_overshirt'];
const BOT_PROFILES: BotAiProfile[] = ['aggressive', 'defensive', 'loot_focused'];

export class BrMatchRoom {
  public readonly matchId: string;
  public readonly mode: BrMatchMode;
  public readonly tickRateHz: number;
  public readonly matchSeed: number;
  public readonly waitingDurationSec: number;
  public readonly airplaneDurationSec: number;
  public readonly zoneSchedule: SafeZoneStageSpec[];

  public phase: BrMatchPhase = 'lobby';
  public countdownSec: number;
  public winnerId: string | null = null;
  public winnerTeamId: string | null = null;
  public safeZone: SafeZoneState;
  public airplane: AirplaneState | null = null;

  private rng: () => number;
  private airplaneRoute: ReturnType<typeof computeAirplaneFlightRoute>;
  private airplaneElapsedSec = 0;

  private players = new Map<string, RoomPlayer>();
  private occupiedVehicles = new Map<string, string>(); // vehicleId -> driver playerId
  private doorStates = new Map<string, boolean>();
  private claimedLoot = new Map<string, string>(); // lootId -> playerId
  private vehicleRamCooldowns = new Map<string, number>(); // `${vehicleId}:${targetId}` -> ms timestamp
  private policeCooldowns = new Map<string, number>(); // killerId -> ms timestamp
  private tickCount = 0;
  private tickTimer: NodeJS.Timeout | null = null;
  private lastTickMs = Date.now();
  private broadcast: BroadcastSink;
  private onMatchFinished?: (matchId: string) => void;

  constructor(
    mode: BrMatchMode,
    tickRateHz: number,
    broadcast: BroadcastSink,
    onMatchFinished?: (matchId: string) => void,
    options?: BrMatchRoomOptions
  ) {
    this.matchId = `br-${mode}-${crypto.randomBytes(4).toString('hex')}`;
    this.mode = mode;
    this.tickRateHz = tickRateHz;
    this.broadcast = broadcast;
    this.onMatchFinished = onMatchFinished;

    this.matchSeed =
      typeof options?.matchSeed === 'number'
        ? options.matchSeed >>> 0
        : crypto.randomBytes(4).readUInt32BE(0);
    this.waitingDurationSec = options?.waitingDurationSec ?? WAITING_AREA_DURATION_SEC;
    this.airplaneDurationSec = options?.airplaneDurationSec ?? 22;
    this.zoneSchedule =
      options?.zoneSchedule && options.zoneSchedule.length > 0
        ? options.zoneSchedule
        : BR_SAFE_ZONE_SCHEDULE;

    this.countdownSec = this.waitingDurationSec;
    this.rng = createSeededRng(deriveSubSeed(this.matchSeed, 'safe-zone'));
    this.airplaneRoute = computeAirplaneFlightRoute(this.matchSeed);

    const firstStage = this.zoneSchedule[0];
    const initialTarget = computeRandomSafeZoneCenter(
      0,
      0,
      1520,
      firstStage.targetRadius,
      this.rng
    );

    this.safeZone = {
      phase: 1,
      centerX: 0,
      centerZ: 0,
      currentRadius: 1520,
      targetCenterX: initialTarget.x,
      targetCenterZ: initialTarget.z,
      targetRadius: firstStage.targetRadius,
      damagePerSec: firstStage.damagePerSec,
      phaseRemainingSec: firstStage.waitSec,
      isShrinking: false,
    };
  }

  public get playerCount(): number {
    return this.players.size;
  }

  public get humanCount(): number {
    let n = 0;
    for (const p of this.players.values()) {
      if (!p.isBot) n++;
    }
    return n;
  }

  public get botCount(): number {
    let n = 0;
    for (const p of this.players.values()) {
      if (p.isBot) n++;
    }
    return n;
  }

  public get aliveCount(): number {
    let n = 0;
    for (const p of this.players.values()) {
      if (p.alive) n++;
    }
    return n;
  }

  public getHumanIds(): string[] {
    const ids: string[] = [];
    for (const p of this.players.values()) {
      if (!p.isBot) ids.push(p.playerId);
    }
    return ids;
  }

  public getPlayerIds(): string[] {
    return Array.from(this.players.keys());
  }

  public hasPlayer(playerId: string): boolean {
    return this.players.has(playerId);
  }

  public getPlayer(playerId: string): RoomPlayer | undefined {
    return this.players.get(playerId);
  }

  public getVehicleDriver(vehicleId: string): string | null {
    return this.occupiedVehicles.get(vehicleId) ?? null;
  }

  public canAcceptTeam(teamSize: number): boolean {
    if (this.phase === 'airplane' || this.phase === 'active' || this.phase === 'ended') return false;
    return this.players.size + teamSize <= MAX_MATCH_PLAYERS;
  }

  private getWaitingAreaSpawn(idx: number): { x: number; y: number; z: number; yaw: number } {
    const angle = (idx * 2.39996) % (Math.PI * 2);
    const radius = 3.5 + (idx % 7) * 3.6;
    return {
      x: WAITING_AREA_CENTER.x + Math.cos(angle) * radius,
      y: WAITING_AREA_CENTER.y,
      z: WAITING_AREA_CENTER.z + Math.sin(angle) * radius,
      yaw: angle + Math.PI,
    };
  }

  public addPlayer(session: SessionTokenPayload, teamId: string): RoomPlayer | null {
    if (this.players.has(session.playerId)) {
      return this.players.get(session.playerId) ?? null;
    }
    if (this.players.size >= MAX_MATCH_PLAYERS) return null;

    const spawn = this.getWaitingAreaSpawn(this.players.size);
    const rp: RoomPlayer = {
      playerId: session.playerId,
      teamId,
      callsign: session.callsign,
      outfit: session.outfit,
      isBot: false,
      airPhase: 'waiting',
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      yaw: spawn.yaw,
      aimPitch: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      health: MAX_HEALTH,
      maxHealth: MAX_HEALTH,
      armor: 0,
      alive: true,
      kills: 0,
      inVehicle: false,
      vehicleId: null,
      weaponId: 'unarmed',
      aiming: false,
      reloading: false,
      glooWalls: 2,
      medkits: 1,
      bandages: 2,
      juices: 1,
      mushrooms: 0,
      coconuts: 0,
      animState: 'idle',
      lastAckSeq: 0,
      pendingInputs: [],
      lastSpeedViolationAtMs: 0,
      activeHots: [],
    };
    this.players.set(session.playerId, rp);

    if (this.players.size >= 2 && this.phase === 'lobby') {
      this.enterWaitingPhase();
    }
    this.ensureTickLoop();
    return rp;
  }

  public enterWaitingPhase(): void {
    if (this.phase !== 'lobby') return;
    this.phase = 'waiting';
    this.countdownSec = this.waitingDurationSec;
    let idx = 0;
    for (const p of this.players.values()) {
      const sp = this.getWaitingAreaSpawn(idx++);
      p.airPhase = 'waiting';
      p.x = sp.x;
      p.y = sp.y;
      p.z = sp.z;
      p.yaw = sp.yaw;
    }
    this.ensureTickLoop();
    this.broadcast(this.getHumanIds(), {
      type: 'match_update',
      match: this.getSummary(),
    });
  }

  /**
   * Fills missing team slots with AI teammates (in Duo/Squad) and fills remaining
   * match slots up to targetTotalPlayers (default 50) with Battle Royale AI bots,
   * then enters the 20s Waiting Area phase.
   */
  public populateAiRoster(
    requesterId: string,
    options?: {
      fillAiTeammates?: boolean;
      fillAiBots?: boolean;
      targetTotalPlayers?: number;
    }
  ): { aiTeammatesAdded: number; aiBotsAdded: number } {
    const requester = this.players.get(requesterId);
    const fillTeammates = options?.fillAiTeammates ?? this.mode !== 'solo';
    const fillBots = options?.fillAiBots ?? true;
    const targetCap = Math.min(MAX_MATCH_PLAYERS, options?.targetTotalPlayers ?? MAX_MATCH_PLAYERS);

    let aiTeammatesAdded = 0;
    let aiBotsAdded = 0;

    if (requester && fillTeammates) {
      const maxTeamSize = MODE_MAX_TEAM_SIZE[this.mode];
      let currentTeamCount = 0;
      for (const p of this.players.values()) {
        if (p.teamId === requester.teamId) currentTeamCount++;
      }
      for (let slot = currentTeamCount; slot < maxTeamSize && this.players.size < targetCap; slot++) {
        const botId = `ai-mate-${slot + 1}-${crypto.randomBytes(2).toString('hex')}`;
        const sp = this.getWaitingAreaSpawn(this.players.size);
        const mate: RoomPlayer = {
          playerId: botId,
          teamId: requester.teamId,
          callsign: `SquadAI-${slot + 1}`,
          outfit: OUTFIT_CYCLE[(this.players.size + slot) % OUTFIT_CYCLE.length],
          isBot: true,
          aiProfile: 'squad_support',
          airPhase: 'waiting',
          x: sp.x,
          y: sp.y,
          z: sp.z,
          yaw: sp.yaw,
          aimPitch: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          health: MAX_HEALTH,
          maxHealth: MAX_HEALTH,
          armor: 50,
          alive: true,
          kills: 0,
          inVehicle: false,
          vehicleId: null,
          weaponId: 'rifle',
          aiming: false,
          reloading: false,
          glooWalls: 2,
          medkits: 2,
          bandages: 2,
          juices: 1,
          mushrooms: 0,
          coconuts: 0,
          animState: 'idle',
          lastAckSeq: 0,
          pendingInputs: [],
          lastSpeedViolationAtMs: 0,
          activeHots: [],
          botDropProgress: 0.42 + slot * 0.04,
          botPatrolAngle: slot * 1.4,
        };
        this.players.set(botId, mate);
        aiTeammatesAdded++;
      }
    }

    if (fillBots) {
      let botSeq = 1;
      while (this.players.size < targetCap) {
        const idx = this.players.size;
        const botId = `ai-bot-${botSeq}`;
        botSeq++;
        if (this.players.has(botId)) continue;
        const teamIdx =
          this.mode === 'solo'
            ? botSeq
            : Math.floor(botSeq / MODE_MAX_TEAM_SIZE[this.mode]) + 100;
        const sp = this.getWaitingAreaSpawn(idx);
        const profile = BOT_PROFILES[botSeq % BOT_PROFILES.length];
        const bot: RoomPlayer = {
          playerId: botId,
          teamId: `ai-team-${teamIdx}`,
          callsign: `Survivor-${String(botSeq).padStart(2, '0')}`,
          outfit: OUTFIT_CYCLE[idx % OUTFIT_CYCLE.length],
          isBot: true,
          aiProfile: profile,
          airPhase: 'waiting',
          x: sp.x,
          y: sp.y,
          z: sp.z,
          yaw: sp.yaw,
          aimPitch: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          health: MAX_HEALTH,
          maxHealth: MAX_HEALTH,
          armor: 0,
          alive: true,
          kills: 0,
          inVehicle: false,
          vehicleId: null,
          weaponId: 'unarmed',
          aiming: false,
          reloading: false,
          glooWalls: 1,
          medkits: 1,
          bandages: 1,
          juices: 1,
          mushrooms: 0,
          coconuts: 0,
          animState: 'idle',
          lastAckSeq: 0,
          pendingInputs: [],
          lastSpeedViolationAtMs: 0,
          activeHots: [],
          botDropProgress: 0.14 + ((botSeq * 0.137) % 0.72),
          botPatrolAngle: botSeq * 0.95,
        };
        this.players.set(botId, bot);
        aiBotsAdded++;
      }
    }

    if (this.phase === 'lobby' && this.players.size >= 2) {
      this.enterWaitingPhase();
    } else {
      this.broadcast(this.getHumanIds(), {
        type: 'match_update',
        match: this.getSummary(),
      });
    }

    return { aiTeammatesAdded, aiBotsAdded };
  }

  private transitionToAirplanePhase(): void {
    if (this.airplaneDurationSec <= 0) {
      this.phase = 'active';
      this.airplane = null;
      let idx = 0;
      for (const p of this.players.values()) {
        const sp = CITY_SPAWN_POINTS[idx % CITY_SPAWN_POINTS.length];
        idx++;
        p.airPhase = 'landed';
        p.x = sp.x;
        p.y = sp.y;
        p.z = sp.z;
        p.yaw = sp.yaw;
      }
      this.broadcast(this.getHumanIds(), {
        type: 'match_update',
        match: this.getSummary(),
      });
      return;
    }

    this.phase = 'airplane';
    this.airplaneElapsedSec = 0;
    this.airplane = {
      active: true,
      x: this.airplaneRoute.startX,
      y: this.airplaneRoute.altitude,
      z: this.airplaneRoute.startZ,
      yaw: this.airplaneRoute.yaw,
      startX: this.airplaneRoute.startX,
      startZ: this.airplaneRoute.startZ,
      endX: this.airplaneRoute.endX,
      endZ: this.airplaneRoute.endZ,
      progress: 0,
    };

    for (const p of this.players.values()) {
      p.airPhase = 'plane';
      p.x = this.airplane.x;
      p.y = this.airplane.y;
      p.z = this.airplane.z;
    }

    this.broadcast(this.getHumanIds(), {
      type: 'match_update',
      match: this.getSummary(),
    });
  }

  public jumpFromPlane(playerId: string): boolean {
    const p = this.players.get(playerId);
    if (!p || !p.alive || this.phase !== 'airplane' || p.airPhase !== 'plane' || !this.airplane) {
      return false;
    }
    p.airPhase = 'freefall';
    p.x = this.airplane.x;
    p.y = this.airplane.y - 2;
    p.z = this.airplane.z;
    p.vy = -16;
    p.animState = 'freefall';
    return true;
  }

  public deployParachute(playerId: string): boolean {
    const p = this.players.get(playerId);
    if (!p || !p.alive || p.airPhase !== 'freefall') return false;
    p.airPhase = 'parachute';
    p.vy = -5.5;
    p.animState = 'parachute';
    return true;
  }

  public markLanded(playerId: string, x: number, y: number, z: number): boolean {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return false;
    if (p.airPhase !== 'freefall' && p.airPhase !== 'parachute' && p.airPhase !== 'plane') {
      return false;
    }
    const clampedX = Math.max(-CITY_PLAYABLE_BOUND, Math.min(CITY_PLAYABLE_BOUND, x));
    const clampedZ = Math.max(-CITY_PLAYABLE_BOUND, Math.min(CITY_PLAYABLE_BOUND, z));
    p.airPhase = 'landed';
    p.x = clampedX;
    p.y = Math.max(-1.2, Math.min(90, y));
    p.z = clampedZ;
    p.vy = 0;
    p.animState = 'land';
    return true;
  }

  public toggleDoor(playerId: string, doorId: string, isOpen: boolean): boolean {
    if (!this.players.has(playerId)) return false;
    const cleanId = doorId.trim().slice(0, 64);
    if (!cleanId) return false;
    this.doorStates.set(cleanId, isOpen);
    this.broadcast(this.getHumanIds(), {
      type: 'door_state',
      doorId: cleanId,
      isOpen,
      playerId,
    });
    return true;
  }

  public claimLoot(
    playerId: string,
    lootId: string
  ): { ok: true } | { ok: false; reason: string } {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return { ok: false, reason: 'Player unavailable.' };
    const cleanLootId = lootId.trim().slice(0, 96);
    if (!cleanLootId) return { ok: false, reason: 'Invalid loot ID.' };

    const existingOwner = this.claimedLoot.get(cleanLootId);
    if (existingOwner) {
      return { ok: false, reason: 'Item already looted by another player.' };
    }

    this.claimedLoot.set(cleanLootId, playerId);

    // Sync consumable inventories when kind is encoded in lootId
    if (cleanLootId.includes('medkit')) p.medkits = Math.min(7, p.medkits + 1);
    else if (cleanLootId.includes('bandage')) p.bandages = Math.min(10, p.bandages + 1);
    else if (cleanLootId.includes('juice')) p.juices = Math.min(7, p.juices + 1);
    else if (cleanLootId.includes('mushroom')) p.mushrooms = Math.min(8, p.mushrooms + 1);
    else if (cleanLootId.includes('coconut')) p.coconuts = Math.min(8, p.coconuts + 1);
    else if (cleanLootId.includes('gloo')) p.glooWalls = Math.min(7, p.glooWalls + 1);

    this.broadcast(this.getHumanIds(), {
      type: 'loot_claimed',
      lootId: cleanLootId,
      playerId,
    });
    return { ok: true };
  }

  public useConsumable(
    playerId: string,
    kind: ConsumableKind
  ): { ok: true; health: number } | { ok: false; reason: string } {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return { ok: false, reason: 'Player is not alive.' };
    if (p.health >= MAX_HEALTH) return { ok: false, reason: 'Health is already full (200/200).' };
    const spec = CONSUMABLE_SPECS[kind];
    if (!spec) return { ok: false, reason: 'Unknown consumable.' };

    const fieldMap: Record<ConsumableKind, 'medkits' | 'bandages' | 'juices' | 'mushrooms' | 'coconuts'> = {
      medkit: 'medkits',
      bandage: 'bandages',
      juice: 'juices',
      mushroom: 'mushrooms',
      coconut: 'coconuts',
    };
    const field = fieldMap[kind];
    if (p[field] <= 0) {
      return { ok: false, reason: `No ${spec.label} remaining.` };
    }
    p[field]--;

    p.health = Math.min(MAX_HEALTH, p.health + spec.instantHeal);
    if (spec.hotPerSec > 0 && spec.hotDurationSec > 0) {
      p.activeHots.push({
        ratePerSec: spec.hotPerSec,
        remainingSec: spec.hotDurationSec,
      });
    }

    this.broadcast(this.getHumanIds(), {
      type: 'health_update',
      playerId: p.playerId,
      health: Number(p.health.toFixed(1)),
      maxHealth: MAX_HEALTH,
      source: kind,
    });

    return { ok: true, health: p.health };
  }

  public processVehicleRam(
    driverId: string,
    vehicleId: string,
    targetId: string,
    reportedSpeed: number
  ): { ok: true; damage: number; eliminated: boolean } | { ok: false; reason: string } {
    const driver = this.players.get(driverId);
    const target = this.players.get(targetId);
    if (!driver || !driver.alive) return { ok: false, reason: 'Driver invalid.' };
    if (!target || !target.alive) return { ok: false, reason: 'Target unavailable.' };
    if (driver.teamId === target.teamId && driver.playerId !== target.playerId) {
      return { ok: false, reason: 'Friendly fire disabled.' };
    }

    const currentDriver = this.occupiedVehicles.get(vehicleId);
    if (currentDriver && currentDriver !== driverId) {
      return { ok: false, reason: 'Not authorized vehicle driver.' };
    }

    const nowMs = Date.now();
    const pairKey = `${vehicleId}:${targetId}`;
    const lastHitMs = this.vehicleRamCooldowns.get(pairKey) ?? 0;
    if (nowMs - lastHitMs < 650) {
      return { ok: false, reason: 'Impact cooldown active.' };
    }

    const clampedSpeed = Math.max(0, Math.min(62, Math.abs(reportedSpeed)));
    if (clampedSpeed < 4.5) {
      return { ok: false, reason: 'Vehicle speed below injury threshold.' };
    }

    this.vehicleRamCooldowns.set(pairKey, nowMs);
    const dmg = Math.min(185, Math.round(8 + (clampedSpeed - 4.5) * 3.8));
    target.health = Math.max(0, target.health - dmg);

    this.broadcast(this.getHumanIds(), {
      type: 'health_update',
      playerId: target.playerId,
      health: Number(target.health.toFixed(1)),
      maxHealth: MAX_HEALTH,
      source: 'vehicle_ram',
    });

    let eliminated = false;
    if (target.health <= 0) {
      eliminated = true;
      this.handleElimination(driver, target, 'vehicle', target.x, target.z);
    }

    return { ok: true, damage: dmg, eliminated };
  }

  public reportKill(
    killerId: string,
    victimId: string,
    weaponId = 'rifle',
    x?: number,
    z?: number
  ): boolean {
    const killer = this.players.get(killerId);
    const victim = this.players.get(victimId);
    if (!killer || !victim || !victim.alive) return false;
    this.handleElimination(
      killer,
      victim,
      weaponId,
      typeof x === 'number' ? x : victim.x,
      typeof z === 'number' ? z : victim.z
    );
    return true;
  }

  private handleElimination(
    killer: RoomPlayer,
    victim: RoomPlayer,
    weaponId: string,
    x: number,
    z: number
  ): void {
    if (!victim.alive) return;
    victim.alive = false;
    victim.health = 0;
    victim.inVehicle = false;
    victim.vehicleId = null;
    this.releasePlayerVehicle(victim.playerId);

    if (killer.playerId !== victim.playerId) {
      killer.kills++;
    }

    this.broadcast(this.getHumanIds(), {
      type: 'kill_feed',
      killerId: killer.playerId,
      killerCallsign: killer.callsign,
      victimId: victim.playerId,
      victimCallsign: victim.callsign,
      weaponId,
    });

    // Police AI dispatched only on confirmed kills with cooldown throttling
    const nowMs = Date.now();
    const lastDispatchMs = this.policeCooldowns.get(killer.playerId) ?? 0;
    if (nowMs - lastDispatchMs >= 14_000) {
      this.policeCooldowns.set(killer.playerId, nowMs);
      this.broadcast(this.getHumanIds(), {
        type: 'police_alert',
        triggerPlayerId: killer.playerId,
        killerCallsign: killer.callsign,
        x,
        z,
        units: Math.min(3, Math.max(1, Math.ceil(killer.kills / 2))),
      });
    }

    this.checkVictoryCondition();
  }

  private checkVictoryCondition(): void {
    if (this.players.size < 2 || this.phase === 'ended' || this.phase === 'lobby' || this.phase === 'waiting') {
      return;
    }
    const alivePlayers = Array.from(this.players.values()).filter((p) => p.alive);
    const aliveTeams = new Set(alivePlayers.map((p) => p.teamId));
    if (aliveTeams.size <= 1) {
      this.phase = 'ended';
      this.winnerId = alivePlayers[0]?.playerId ?? null;
      this.winnerTeamId = alivePlayers[0]?.teamId ?? null;
      this.broadcast(this.getHumanIds(), {
        type: 'match_update',
        match: this.getSummary(),
      });
    }
  }

  private releasePlayerVehicle(playerId: string): void {
    for (const [vid, driverId] of this.occupiedVehicles.entries()) {
      if (driverId === playerId) {
        this.occupiedVehicles.delete(vid);
      }
    }
  }

  public removePlayer(playerId: string): boolean {
    this.releasePlayerVehicle(playerId);
    const removed = this.players.delete(playerId);
    if (!removed) return false;

    this.broadcast(this.getHumanIds(), { type: 'player_left', playerId });

    if (this.humanCount === 0 && this.players.size === 0) {
      this.stopTickLoop();
      this.phase = 'ended';
      this.onMatchFinished?.(this.matchId);
    } else if ((this.phase === 'waiting' || this.phase === 'countdown') && this.players.size < 2) {
      this.phase = 'lobby';
      this.countdownSec = this.waitingDurationSec;
    } else if (this.humanCount === 0) {
      this.stopTickLoop();
      this.players.clear();
      this.phase = 'ended';
      this.onMatchFinished?.(this.matchId);
    }
    return true;
  }

  public queueInput(playerId: string, input: QueuedInput): boolean {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return false;
    if (p.pendingInputs.length >= 20) {
      p.pendingInputs.shift();
    }
    p.pendingInputs.push(input);
    return true;
  }

  public getSummary(): MatchSummary {
    let aiTeammatesCount = 0;
    for (const p of this.players.values()) {
      if (p.isBot && p.aiProfile === 'squad_support') aiTeammatesCount++;
    }
    return {
      matchId: this.matchId,
      mode: this.mode,
      phase: this.phase,
      matchSeed: this.matchSeed,
      playerCount: this.players.size,
      humanCount: this.humanCount,
      botCount: this.botCount,
      aiTeammatesCount,
      aliveCount: this.aliveCount,
      maxPlayers: MAX_MATCH_PLAYERS,
      tickRateHz: this.tickRateHz,
      countdownSec: Math.max(0, Math.ceil(this.countdownSec)),
      waitingRemainingSec: Math.max(0, Math.ceil(this.countdownSec)),
      airplane: this.airplane ? { ...this.airplane } : null,
      winnerId: this.winnerId,
      winnerTeamId: this.winnerTeamId,
    };
  }

  public getSnapshotPlayers(): BrServerPlayerState[] {
    const list: BrServerPlayerState[] = [];
    for (const p of this.players.values()) {
      list.push({
        playerId: p.playerId,
        teamId: p.teamId,
        callsign: p.callsign,
        outfit: p.outfit,
        isBot: Boolean(p.isBot),
        aiProfile: p.aiProfile,
        airPhase: p.airPhase,
        x: Number(p.x.toFixed(3)),
        y: Number(p.y.toFixed(3)),
        z: Number(p.z.toFixed(3)),
        yaw: Number(p.yaw.toFixed(4)),
        aimPitch: Number(p.aimPitch.toFixed(4)),
        vx: Number(p.vx.toFixed(3)),
        vy: Number(p.vy.toFixed(3)),
        vz: Number(p.vz.toFixed(3)),
        health: Number(p.health.toFixed(1)),
        maxHealth: p.maxHealth,
        armor: p.armor,
        alive: p.alive,
        kills: p.kills,
        inVehicle: p.inVehicle,
        vehicleId: p.vehicleId,
        vehicleX: p.vehicleX,
        vehicleZ: p.vehicleZ,
        vehicleYaw: p.vehicleYaw,
        weaponId: p.weaponId,
        aiming: p.aiming,
        reloading: p.reloading,
        glooWalls: p.glooWalls,
        medkits: p.medkits,
        bandages: p.bandages,
        juices: p.juices,
        mushrooms: p.mushrooms,
        coconuts: p.coconuts,
        animState: p.animState,
        lastAckSeq: p.lastAckSeq,
      });
    }
    return list;
  }

  private ensureTickLoop(): void {
    if (this.tickTimer) return;
    const intervalMs = Math.max(16, Math.round(1000 / this.tickRateHz));
    this.lastTickMs = Date.now();
    this.tickTimer = setInterval(() => {
      this.stepTick();
    }, intervalMs);
  }

  public stopTickLoop(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  /**
   * Authoritative SafeZone shrinking + randomized off-center target + storm damage validation step.
   */
  public stepSafeZone(dt: number): void {
    if (this.phase !== 'active') return;
    const stageIdx = Math.min(this.zoneSchedule.length - 1, Math.max(0, this.safeZone.phase - 1));
    const stage = this.zoneSchedule[stageIdx];
    this.safeZone.damagePerSec = stage.damagePerSec;
    this.safeZone.phaseRemainingSec = Math.max(0, this.safeZone.phaseRemainingSec - dt);

    if (!this.safeZone.isShrinking) {
      if (this.safeZone.phaseRemainingSec <= 0) {
        this.safeZone.isShrinking = true;
        this.safeZone.phaseRemainingSec = stage.shrinkSec;
      }
    } else {
      const shrinkBlend = Math.min(1, dt / Math.max(0.5, this.safeZone.phaseRemainingSec + dt));
      this.safeZone.currentRadius += (this.safeZone.targetRadius - this.safeZone.currentRadius) * shrinkBlend;
      this.safeZone.centerX += (this.safeZone.targetCenterX - this.safeZone.centerX) * shrinkBlend;
      this.safeZone.centerZ += (this.safeZone.targetCenterZ - this.safeZone.centerZ) * shrinkBlend;

      if (this.safeZone.phaseRemainingSec <= 0) {
        this.safeZone.currentRadius = this.safeZone.targetRadius;
        this.safeZone.centerX = this.safeZone.targetCenterX;
        this.safeZone.centerZ = this.safeZone.targetCenterZ;
        this.safeZone.isShrinking = false;

        if (this.safeZone.phase < this.zoneSchedule.length) {
          this.safeZone.phase++;
          const nextStage = this.zoneSchedule[this.safeZone.phase - 1];
          const nextCenter = computeRandomSafeZoneCenter(
            this.safeZone.centerX,
            this.safeZone.centerZ,
            this.safeZone.currentRadius,
            nextStage.targetRadius,
            this.rng
          );
          this.safeZone.targetRadius = nextStage.targetRadius;
          this.safeZone.damagePerSec = nextStage.damagePerSec;
          this.safeZone.phaseRemainingSec = nextStage.waitSec;
          this.safeZone.targetCenterX = nextCenter.x;
          this.safeZone.targetCenterZ = nextCenter.z;
        }
      }
    }

    // Apply progressive storm damage to landed/active players outside SafeZone
    for (const p of this.players.values()) {
      if (!p.alive || p.airPhase === 'waiting' || p.airPhase === 'plane') continue;
      const dist = Math.hypot(p.x - this.safeZone.centerX, p.z - this.safeZone.centerZ);
      if (dist > this.safeZone.currentRadius) {
        p.health = Math.max(0, p.health - this.safeZone.damagePerSec * dt);
        if (p.health <= 0) {
          p.alive = false;
          p.inVehicle = false;
          p.vehicleId = null;
          this.releasePlayerVehicle(p.playerId);
        }
      }
    }

    this.checkVictoryCondition();
  }

  public stepTick(overrideDt?: number): void {
    const now = Date.now();
    const dt = overrideDt ?? Math.min(0.1, Math.max(0.01, (now - this.lastTickMs) / 1000));
    this.lastTickMs = now;
    this.tickCount++;

    if (this.phase === 'waiting' || this.phase === 'countdown') {
      this.countdownSec -= dt;
      // Gently roam server-side bots inside Waiting Area bounds
      for (const p of this.players.values()) {
        if (!p.isBot || !p.alive) continue;
        p.botPatrolAngle = (p.botPatrolAngle ?? 0) + dt * 0.7;
        const nextX = p.x + Math.cos(p.botPatrolAngle) * 2.2 * dt;
        const nextZ = p.z + Math.sin(p.botPatrolAngle) * 2.2 * dt;
        p.x = Math.max(
          WAITING_AREA_CENTER.x - (WAITING_AREA_HALF_EXTENT - 2),
          Math.min(WAITING_AREA_CENTER.x + (WAITING_AREA_HALF_EXTENT - 2), nextX)
        );
        p.z = Math.max(
          WAITING_AREA_CENTER.z - (WAITING_AREA_HALF_EXTENT - 2),
          Math.min(WAITING_AREA_CENTER.z + (WAITING_AREA_HALF_EXTENT - 2), nextZ)
        );
        p.yaw = Math.atan2(Math.cos(p.botPatrolAngle), Math.sin(p.botPatrolAngle));
        p.animState = 'walk';
      }

      if (this.countdownSec <= 0) {
        this.countdownSec = 0;
        this.transitionToAirplanePhase();
      }
    } else if (this.phase === 'airplane' && this.airplane) {
      this.airplaneElapsedSec += dt;
      const progress = Math.min(1, this.airplaneElapsedSec / Math.max(1, this.airplaneDurationSec));
      this.airplane.progress = progress;
      this.airplane.x =
        this.airplane.startX + (this.airplane.endX - this.airplane.startX) * progress;
      this.airplane.z =
        this.airplane.startZ + (this.airplane.endZ - this.airplane.startZ) * progress;
      this.airplane.y = this.airplaneRoute.altitude;

      for (const p of this.players.values()) {
        if (!p.alive) continue;
        if (p.airPhase === 'plane') {
          p.x = this.airplane.x;
          p.y = this.airplane.y;
          p.z = this.airplane.z;
          p.yaw = this.airplane.yaw;
          if (p.isBot && progress >= (p.botDropProgress ?? 0.5)) {
            this.jumpFromPlane(p.playerId);
          }
        } else if (p.airPhase === 'freefall' || p.airPhase === 'parachute') {
          if (p.airPhase === 'freefall' && p.y <= 55) {
            p.airPhase = 'parachute';
          }
          const descent = p.airPhase === 'parachute' ? 11 : 28;
          p.y = Math.max(0.2, p.y - descent * dt);
          if (p.isBot) {
            p.x += Math.sin(p.yaw) * (p.airPhase === 'parachute' ? 10 : 7) * dt;
            p.z += Math.cos(p.yaw) * (p.airPhase === 'parachute' ? 10 : 7) * dt;
          }
          if (p.y <= 0.25) {
            p.airPhase = 'landed';
            p.y = 0.2;
          }
        }
      }

      if (progress >= 1) {
        // Auto-eject anyone still inside transport airplane
        for (const p of this.players.values()) {
          if (p.alive && p.airPhase === 'plane') {
            this.jumpFromPlane(p.playerId);
          }
        }
        this.airplane.active = false;
        this.phase = 'active';
        this.broadcast(this.getHumanIds(), {
          type: 'match_update',
          match: this.getSummary(),
        });
      }
    }

    // Active HoT regeneration ticks (juice, mushroom, coconut) capped at MAX_HEALTH (200)
    for (const p of this.players.values()) {
      if (!p.alive || p.activeHots.length === 0) continue;
      for (let i = p.activeHots.length - 1; i >= 0; i--) {
        const hot = p.activeHots[i];
        const tickDur = Math.min(dt, hot.remainingSec);
        if (tickDur > 0 && p.health < MAX_HEALTH) {
          p.health = Math.min(MAX_HEALTH, p.health + hot.ratePerSec * tickDur);
        }
        hot.remainingSec -= dt;
        if (hot.remainingSec <= 0) {
          p.activeHots.splice(i, 1);
        }
      }
    }

    // Authoritative movement validation, waiting-area boundary lock, single-driver vehicle lock
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const inputs = p.pendingInputs.splice(0, p.pendingInputs.length);
      for (const inp of inputs) {
        const stepDt = Math.min(0.06, Math.max(0.005, Number.isFinite(inp.dt) ? inp.dt : dt));
        const mx = Math.max(-1, Math.min(1, Number.isFinite(inp.moveX) ? inp.moveX : 0));
        const mz = Math.max(-1, Math.min(1, Number.isFinite(inp.moveZ) ? inp.moveZ : 0));
        const mag = Math.hypot(mx, mz);
        const nx = mag > 1 ? mx / mag : mx;
        const nz = mag > 1 ? mz / mag : mz;

        let acceptedInVehicle = Boolean(inp.inVehicle) && this.phase === 'active';
        let acceptedVehicleId: string | null =
          acceptedInVehicle && typeof inp.vehicleId === 'string' && inp.vehicleId.trim()
            ? inp.vehicleId.trim().slice(0, 48)
            : null;

        if (acceptedInVehicle && acceptedVehicleId) {
          const currentDriver = this.occupiedVehicles.get(acceptedVehicleId);
          if (currentDriver && currentDriver !== p.playerId) {
            acceptedInVehicle = false;
            acceptedVehicleId = null;
          } else {
            this.releasePlayerVehicle(p.playerId);
            this.occupiedVehicles.set(acceptedVehicleId, p.playerId);
          }
        } else if (!acceptedInVehicle) {
          this.releasePlayerVehicle(p.playerId);
          acceptedVehicleId = null;
        }

        const yaw = Number.isFinite(inp.cameraYaw) ? inp.cameraYaw : p.yaw;
        const pitch = Math.max(-1.3, Math.min(1.3, Number.isFinite(inp.cameraPitch) ? inp.cameraPitch : 0));
        const maxSpeed = acceptedInVehicle
          ? 58
          : p.airPhase === 'freefall' || p.airPhase === 'parachute'
          ? 15
          : inp.crouch
          ? 3.5
          : inp.sprint
          ? 10.6
          : 6.4;

        const fwdX = -Math.sin(yaw);
        const fwdZ = -Math.cos(yaw);
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);

        const vx = (rightX * nx + fwdX * nz) * maxSpeed;
        const vz = (rightZ * nx + fwdZ * nz) * maxSpeed;

        const nextX = p.x + vx * stepDt;
        const nextZ = p.z + vz * stepDt;

        if (this.phase === 'waiting' || this.phase === 'lobby' || this.phase === 'countdown') {
          const limit = WAITING_AREA_HALF_EXTENT - 0.8;
          p.x = Math.max(WAITING_AREA_CENTER.x - limit, Math.min(WAITING_AREA_CENTER.x + limit, nextX));
          p.z = Math.max(WAITING_AREA_CENTER.z - limit, Math.min(WAITING_AREA_CENTER.z + limit, nextZ));
          p.y = WAITING_AREA_CENTER.y;
        } else if (p.airPhase === 'plane' && this.airplane) {
          p.x = this.airplane.x;
          p.y = this.airplane.y;
          p.z = this.airplane.z;
        } else {
          const resolved = resolveCircleCollisions(nextX, nextZ, acceptedInVehicle ? 1.65 : 0.48);
          p.x = resolved.x;
          p.z = resolved.z;
        }

        p.vx = vx;
        p.vz = vz;
        p.yaw = yaw;
        p.aimPitch = pitch;
        p.inVehicle = acceptedInVehicle;
        p.vehicleId = acceptedVehicleId;
        if (acceptedInVehicle && Number.isFinite(inp.vehicleX) && Number.isFinite(inp.vehicleZ)) {
          p.vehicleX = Number(inp.vehicleX);
          p.vehicleZ = Number(inp.vehicleZ);
          p.vehicleYaw = Number.isFinite(inp.vehicleYaw) ? Number(inp.vehicleYaw) : yaw;
        } else {
          p.vehicleX = undefined;
          p.vehicleZ = undefined;
          p.vehicleYaw = undefined;
        }
        p.weaponId = typeof inp.weaponId === 'string' ? inp.weaponId : 'unarmed';
        p.aiming = Boolean(inp.aiming);
        p.reloading = Boolean(inp.reloading);
        p.animState = p.inVehicle
          ? 'sitDrive'
          : p.airPhase === 'freefall'
          ? 'freefall'
          : p.airPhase === 'parachute'
          ? 'parachute'
          : inp.crouch
          ? 'crouch'
          : mag > 0.1
          ? inp.sprint
            ? 'sprint'
            : 'run'
          : 'idle';
        if (inp.seq > p.lastAckSeq) {
          p.lastAckSeq = inp.seq;
        }
      }
    }

    this.stepSafeZone(dt);

    const humanIds = this.getHumanIds();
    if (humanIds.length > 0) {
      const doorsObj: Record<string, boolean> = {};
      for (const [did, open] of this.doorStates.entries()) {
        doorsObj[did] = open;
      }
      this.broadcast(humanIds, {
        type: 'world_snapshot',
        matchId: this.matchId,
        matchSeed: this.matchSeed,
        tick: this.tickCount,
        phase: this.phase,
        waitingRemainingSec: Math.max(0, Math.ceil(this.countdownSec)),
        aliveCount: this.aliveCount,
        airplane: this.airplane ? { ...this.airplane } : null,
        players: this.getSnapshotPlayers(),
        safeZone: { ...this.safeZone },
        doors: doorsObj,
      });
    }
  }
}

export class MatchmakingCoordinator {
  public readonly tickRateHz: number;
  private rooms = new Map<string, BrMatchRoom>();
  private playerToMatchId = new Map<string, string>();
  private social: SocialCoordinator;
  private broadcast: BroadcastSink;

  constructor(social: SocialCoordinator, broadcast: BroadcastSink, tickRateHz?: number) {
    const envTick = Number(process.env.BR_TICK_RATE || 20);
    const chosen = tickRateHz ?? (Number.isFinite(envTick) ? envTick : 20);
    this.tickRateHz = Math.max(10, Math.min(60, Math.round(chosen)));
    this.social = social;
    this.broadcast = broadcast;
  }

  public queueMatch(
    requester: SessionTokenPayload,
    requestedMode?: BrMatchMode,
    options?: {
      fillAiTeammates?: boolean;
      fillAiBots?: boolean;
      targetTotalPlayers?: number;
      roomOptions?: BrMatchRoomOptions;
    }
  ): { ok: true; match: MatchSummary; memberIds: string[] } | { ok: false; error: string } {
    const squad = this.social.getSquadForPlayer(requester.playerId);
    const mode: BrMatchMode = squad?.mode ?? requestedMode ?? 'solo';
    const memberIds = squad ? squad.members.map((m) => m.playerId) : [requester.playerId];

    if (squad && squad.leaderId !== requester.playerId) {
      return { ok: false, error: 'Only the squad leader can start matchmaking.' };
    }
    if (memberIds.length > MODE_MAX_TEAM_SIZE[mode]) {
      return {
        ok: false,
        error: `Party size (${memberIds.length}) exceeds ${mode} mode limit (${MODE_MAX_TEAM_SIZE[mode]}).`,
      };
    }

    for (const mid of memberIds) {
      this.leaveMatch(mid);
    }

    let targetRoom: BrMatchRoom | null = null;
    for (const room of this.rooms.values()) {
      if (room.mode === mode && room.canAcceptTeam(memberIds.length)) {
        targetRoom = room;
        break;
      }
    }
    if (!targetRoom) {
      targetRoom = new BrMatchRoom(
        mode,
        this.tickRateHz,
        this.broadcast,
        (finishedId) => {
          this.rooms.delete(finishedId);
        },
        options?.roomOptions
      );
      this.rooms.set(targetRoom.matchId, targetRoom);
    }

    const teamId = squad ? squad.squadId : `team-${requester.playerId}`;
    for (const memberId of memberIds) {
      const pRec = this.social.getPlayer(memberId);
      const memberSession: SessionTokenPayload = {
        playerId: memberId,
        callsign: pRec?.callsign ?? requester.callsign,
        outfit: pRec?.outfit ?? requester.outfit,
        authProvider: requester.authProvider,
        iat: requester.iat,
        exp: requester.exp,
      };
      targetRoom.addPlayer(memberSession, teamId);
      this.playerToMatchId.set(memberId, targetRoom.matchId);
      this.social.setPresence(memberId, 'in_match', targetRoom.matchId);
    }
    if (squad) {
      this.social.setSquadMatchId(squad.squadId, targetRoom.matchId);
    }

    if (options?.fillAiBots || options?.fillAiTeammates) {
      targetRoom.populateAiRoster(requester.playerId, {
        fillAiTeammates: options.fillAiTeammates,
        fillAiBots: options.fillAiBots,
        targetTotalPlayers: options.targetTotalPlayers,
      });
    }

    const summary = targetRoom.getSummary();
    this.broadcast(memberIds, { type: 'match_joined', match: summary });
    return { ok: true, match: summary, memberIds };
  }

  public joinSpecificMatch(
    session: SessionTokenPayload,
    matchId: string
  ): { ok: true; match: MatchSummary } | { ok: false; error: string } {
    const room = this.rooms.get(matchId);
    if (!room) return { ok: false, error: 'Match not found.' };
    if (!room.canAcceptTeam(1)) {
      return { ok: false, error: 'Match is full (50/50) or already started.' };
    }
    this.leaveMatch(session.playerId);
    room.addPlayer(session, `team-${session.playerId}`);
    this.playerToMatchId.set(session.playerId, room.matchId);
    this.social.setPresence(session.playerId, 'in_match', room.matchId);
    const summary = room.getSummary();
    this.broadcast([session.playerId], { type: 'match_joined', match: summary });
    return { ok: true, match: summary };
  }

  public leaveMatch(playerId: string): void {
    const matchId = this.playerToMatchId.get(playerId);
    if (!matchId) return;
    this.playerToMatchId.delete(playerId);
    const room = this.rooms.get(matchId);
    if (room) {
      room.removePlayer(playerId);
      if (room.playerCount === 0) {
        room.stopTickLoop();
        this.rooms.delete(matchId);
      }
    }
    const p = this.social.getPlayer(playerId);
    this.social.setPresence(playerId, p?.squadId ? 'in_lobby' : 'online', null);
  }

  public getRoomForPlayer(playerId: string): BrMatchRoom | null {
    const id = this.playerToMatchId.get(playerId);
    return id ? this.rooms.get(id) ?? null : null;
  }

  public listActiveMatches(): MatchSummary[] {
    return Array.from(this.rooms.values()).map((r) => r.getSummary());
  }

  public destroyAll(): void {
    for (const room of this.rooms.values()) {
      room.stopTickLoop();
    }
    this.rooms.clear();
    this.playerToMatchId.clear();
  }
}

