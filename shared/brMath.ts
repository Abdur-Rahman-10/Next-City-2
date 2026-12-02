import { CITY_PLAYABLE_BOUND } from './cityMap.ts';

/**
 * Deterministic 32-bit PRNG (Mulberry32) used across server & client
 * for synced interior furniture, loot distribution, airplane paths,
 * and randomized off-center safe zones.
 */
export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deriveSubSeed(baseSeed: number, salt: string): number {
  let h = (baseSeed >>> 0) ^ 0x811c9dc5;
  for (let i = 0; i < salt.length; i++) {
    h ^= salt.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Computes a randomized, non-symmetric next Safe Zone center strictly contained
 * inside the current Safe Zone circle and safely inside playable island bounds.
 */
export function computeRandomSafeZoneCenter(
  curX: number,
  curZ: number,
  curRadius: number,
  nextRadius: number,
  rng: () => number,
  mapBound: number = CITY_PLAYABLE_BOUND - 60
): { x: number; z: number } {
  const maxOffset = Math.max(0, curRadius - nextRadius) * 0.85;
  if (maxOffset < 1) {
    return { x: curX, z: curZ };
  }

  for (let attempt = 0; attempt < 16; attempt++) {
    const angle = rng() * Math.PI * 2;
    // Square-root bias toward off-center sectors rather than clustering near center
    const r = Math.sqrt(0.18 + rng() * 0.82) * maxOffset;
    const candX = curX + Math.cos(angle) * r;
    const candZ = curZ + Math.sin(angle) * r;
    const margin = Math.max(80, mapBound - nextRadius * 0.35);
    if (Math.abs(candX) <= margin && Math.abs(candZ) <= margin) {
      return {
        x: Math.round(candX * 10) / 10,
        z: Math.round(candZ * 10) / 10,
      };
    }
  }

  const fallbackAngle = rng() * Math.PI * 2;
  const fallbackDist = Math.min(maxOffset * 0.5, 220);
  const clampedBound = Math.max(120, mapBound - nextRadius * 0.4);
  return {
    x: Math.max(-clampedBound, Math.min(clampedBound, curX + Math.cos(fallbackAngle) * fallbackDist)),
    z: Math.max(-clampedBound, Math.min(clampedBound, curZ + Math.sin(fallbackAngle) * fallbackDist)),
  };
}

/**
 * Computes a randomized cross-map airplane flight vector anchored across
 * opposite perimeter sectors of the island.
 */
export function computeAirplaneFlightRoute(seed: number): {
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  yaw: number;
  altitude: number;
} {
  const rng = createSeededRng(deriveSubSeed(seed, 'airplane-route'));
  const entryAngle = rng() * Math.PI * 2;
  const jitter = (rng() - 0.5) * 0.45;
  const exitAngle = entryAngle + Math.PI + jitter;
  const span = 1480;
  const startX = Math.cos(entryAngle) * span;
  const startZ = Math.sin(entryAngle) * span;
  const endX = Math.cos(exitAngle) * span;
  const endZ = Math.sin(exitAngle) * span;
  const yaw = Math.atan2(endX - startX, endZ - startZ);
  return {
    startX: Math.round(startX),
    startZ: Math.round(startZ),
    endX: Math.round(endX),
    endZ: Math.round(endZ),
    yaw,
    altitude: 175,
  };
}

export interface VehicleCharCollisionResult {
  collided: boolean;
  pushX: number;
  pushZ: number;
  knockbackVx: number;
  knockbackVz: number;
  damage: number;
  impactSpeed: number;
}

/**
 * Resolves oriented bounding box collision between a moving/parked vehicle
 * and a character capsule, preventing clipping and scaling knockback + damage
 * smoothly with impact speed (0 damage below 4.5 m/s crawl).
 */
export function resolveVehicleCharacterCollision(
  vehX: number,
  vehZ: number,
  vehYaw: number,
  vehSpeed: number,
  charX: number,
  charZ: number,
  charRadius = 0.45,
  halfWidth = 1.12,
  halfLength = 2.38
): VehicleCharCollisionResult {
  const dx = charX - vehZ * 0 - vehX;
  const dz = charZ - vehZ;

  // Transform character center into vehicle local space (vehicle forward is +Z rotated by vehYaw)
  const cosY = Math.cos(vehYaw);
  const sinY = Math.sin(vehYaw);
  // World vector -> local: localX = cosY*dx - sinY*dz, localZ = sinY*dx + cosY*dz
  const localX = cosY * dx - sinY * dz;
  const localZ = sinY * dx + cosY * dz;

  const limitX = halfWidth + charRadius;
  const limitZ = halfLength + charRadius;

  if (Math.abs(localX) >= limitX || Math.abs(localZ) >= limitZ) {
    return {
      collided: false,
      pushX: charX,
      pushZ: charZ,
      knockbackVx: 0,
      knockbackVz: 0,
      damage: 0,
      impactSpeed: 0,
    };
  }

  const penX = limitX - Math.abs(localX);
  const penZ = limitZ - Math.abs(localZ);

  let resolvedLocalX = localX;
  let resolvedLocalZ = localZ;
  let normLocalX = 0;
  let normLocalZ = 0;

  if (penX < penZ) {
    const signX = localX >= 0 ? 1 : -1;
    resolvedLocalX = signX * limitX + signX * 0.08;
    normLocalX = signX;
  } else {
    const signZ = localZ >= 0 ? 1 : -1;
    resolvedLocalZ = signZ * limitZ + signZ * 0.08;
    normLocalZ = signZ;
  }

  // Transform back from vehicle local to world space:
  // worldX = cosY*localX + sinY*localZ, worldZ = -sinY*localX + cosY*localZ
  const pushX = vehX + cosY * resolvedLocalX + sinY * resolvedLocalZ;
  const pushZ = vehZ - sinY * resolvedLocalX + cosY * resolvedLocalZ;
  const normWorldX = cosY * normLocalX + sinY * normLocalZ;
  const normWorldZ = -sinY * normLocalX + cosY * normLocalZ;

  const absSpeed = Math.abs(vehSpeed);
  // Zero damage for parked / slow creep below 4.5 m/s
  let damage = 0;
  if (absSpeed >= 4.5) {
    // 4.5 m/s -> ~14 dmg, 15 m/s -> ~48 dmg, 30+ m/s -> ~115 dmg, capped at 185 (200 HP allows survival of medium hits)
    damage = Math.min(185, Math.round(8 + (absSpeed - 4.5) * 3.8));
  }

  const knockImpulse = absSpeed >= 4.5 ? Math.min(26, 6 + absSpeed * 0.62) : 2.5;
  const fwdWorldX = sinY * (vehSpeed >= 0 ? 1 : -1);
  const fwdWorldZ = cosY * (vehSpeed >= 0 ? 1 : -1);

  const kbX = (normWorldX * 0.65 + fwdWorldX * 0.35) * knockImpulse;
  const kbZ = (normWorldZ * 0.65 + fwdWorldZ * 0.35) * knockImpulse;

  return {
    collided: true,
    pushX,
    pushZ,
    knockbackVx: kbX,
    knockbackVz: kbZ,
    damage,
    impactSpeed: absSpeed,
  };
}
