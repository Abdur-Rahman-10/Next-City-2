import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEnterableBuildingWallColliders,
  CITY_DISTRICTS,
  CITY_MAP_HALF_SPAN,
  CITY_PLAYABLE_BOUND,
  CITY_SPAWN_POINTS,
  ENTERABLE_BUILDINGS,
  getDistrictAt,
  getDoorPlacementsForBuilding,
  getTerrainHeightAt,
  isInCanalWater,
  isOnBridgeSpan,
  MOUNTAIN_PEAKS,
  POND_ZONES,
  resolveCircleCollisions,
  RICE_PADDIES,
} from '../shared/cityMap.ts';
import {
  cloneDefaultPcControls,
  DEFAULT_PC_CONTROLS,
  findDuplicateBindings,
  formatKeyCodeLabel,
  matchesAction,
  PC_ACTION_META,
} from '../src/game/controls.ts';
import { buildPresetButtons } from '../src/game/hudLayout.ts';
import { MAX_CARRIED_WEAPONS, resolveWeaponPickupDecision } from '../src/game/weapons.ts';
import { GRAPHICS_PROFILES, normalizeGraphicsProfile } from '../src/spec/androidSpec.ts';

test('Map Expansion: 3.2 km x 3.2 km bounds, 14 districts (villages/farms/mountains), water & 50 spawns', () => {
  assert.equal(CITY_MAP_HALF_SPAN, 1600);
  assert.equal(CITY_PLAYABLE_BOUND, 1580);
  assert.equal(CITY_DISTRICTS.length, 14);

  const sampleCoords: [number, number, string][] = [
    [0, -20, 'downtown'],
    [-540, -490, 'residential'],
    [540, -490, 'commercial'],
    [0, -580, 'military'],
    [-540, 540, 'industrial'],
    [560, 540, 'harbor'],
    [0, 320, 'highways'],
    [0, 820, 'forest'],
    [-360, -1140, 'village_north'],
    [-1180, -140, 'village_west'],
    [1180, 180, 'village_east'],
    [460, -1120, 'agriculture'],
    [0, 1220, 'countryside'],
    [1160, -1200, 'mountains'],
  ];

  const found = new Set<string>();
  for (const [x, z, expected] of sampleCoords) {
    const d = getDistrictAt(x, z);
    assert.equal(d.id, expected, `Expected district ${expected} at (${x}, ${z}), got ${d.id}`);
    found.add(d.id);
  }
  assert.equal(found.size, 14);

  // Canal bridges & canal trench
  assert.equal(isOnBridgeSpan(0, 205), true);
  assert.equal(isInCanalWater(0, 205), false);
  assert(getTerrainHeightAt(0, 205) > 1.5, 'Center bridge deck should arch over canal');

  assert.equal(isOnBridgeSpan(120, 205), false);
  assert.equal(isInCanalWater(120, 205), true);
  assert(getTerrainHeightAt(120, 205) < -1.5, 'Canal trench should dip below water');

  // Village ponds dip below water, rice paddies step subtly, mountains rise high
  assert(getTerrainHeightAt(POND_ZONES[0].x, POND_ZONES[0].z) < -1.0);
  assert(getTerrainHeightAt(RICE_PADDIES[0].x, RICE_PADDIES[0].z) >= 0.1);
  assert(getTerrainHeightAt(MOUNTAIN_PEAKS[2].x, MOUNTAIN_PEAKS[2].z) > 65);

  // 50 Battle Royale spawn points across city & villages
  assert.equal(CITY_SPAWN_POINTS.length, 50);
  for (const sp of CITY_SPAWN_POINTS) {
    assert(Math.abs(sp.x) <= CITY_PLAYABLE_BOUND);
    assert(Math.abs(sp.z) <= CITY_PLAYABLE_BOUND);
  }
});

test('Enterable Buildings & Interactive Hinged Doors: doorway clearance and closed-door collision', () => {
  assert(ENTERABLE_BUILDINGS.length >= 32);

  const atrium = ENTERABLE_BUILDINGS.find((b) => b.id === 'dt-atrium-east');
  assert(atrium, 'Expected Downtown Atrium HQ enterable building');
  const boxes = buildEnterableBuildingWallColliders(atrium);

  // facing = 3 places front doorway at (26 - 9, 16) = (17, 16)
  const frontDoorOpen = resolveCircleCollisions(17, 16, 0.55, boxes, 0);
  assert.equal(frontDoorOpen.collided, false, 'Front doorway opening must allow passage');

  // Door collider blocks when door is closed
  const atriumDoors = getDoorPlacementsForBuilding(atrium);
  assert.equal(atriumDoors.length, 2, 'Enclosed building should expose front & rear hinged doors');
  const frontDoorCollider = atriumDoors[0].closedCollider;
  const doorMidX = (frontDoorCollider.minX + frontDoorCollider.maxX) * 0.5;
  const doorMidZ = (frontDoorCollider.minZ + frontDoorCollider.maxZ) * 0.5;
  const closedHit = resolveCircleCollisions(doorMidX, doorMidZ, 0.55, [frontDoorCollider], 0);
  assert.equal(closedHit.collided, true, 'Closed door collider must block player passage until opened');

  // Open-front tea stall should not generate blocking doors
  const teaStall = ENTERABLE_BUILDINGS.find((b) => b.kind === 'village_tea_stall');
  assert(teaStall);
  assert.equal(getDoorPlacementsForBuilding(teaStall).length, 0);

  // Interior partition clears on 2nd floor
  const partitionGround = resolveCircleCollisions(26, 21, 0.55, boxes, 0);
  assert.equal(partitionGround.collided, true);
  const partitionSecondFloor = resolveCircleCollisions(26, 21, 0.55, boxes, 4.04);
  assert.equal(partitionSecondFloor.collided, false);

  // North Village building entrance check (facing = 0, depth = 12 => front doorway at z = -1105 + 6 = -1099)
  const villageHouse = ENTERABLE_BUILDINGS.find((b) => b.id === 'vn-house-1');
  assert(villageHouse);
  const vBoxes = buildEnterableBuildingWallColliders(villageHouse);
  assert.equal(resolveCircleCollisions(-395, -1099, 0.55, vBoxes, 0).collided, false);
});

test('Camera-Relative WASD & Facing Vector Alignment', () => {
  const computeMove = (camYaw: number, inputFwd: number, inputRight: number) => {
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);
    return {
      x: fwdX * inputFwd + rightX * inputRight,
      z: fwdZ * inputFwd + rightZ * inputRight,
    };
  };

  const wNorth = computeMove(0, 1, 0);
  assert(Math.abs(wNorth.x) < 1e-6 && wNorth.z === -1);
  const dEast = computeMove(0, 0, 1);
  assert(dEast.x === 1 && Math.abs(dEast.z) < 1e-6);

  const wWest = computeMove(Math.PI / 2, 1, 0);
  assert(wWest.x < -0.99 && Math.abs(wWest.z) < 1e-6);
  const dNorth = computeMove(Math.PI / 2, 0, 1);
  assert(Math.abs(dNorth.x) < 1e-6 && dNorth.z < -0.99);
});

test('PC Controls & Keybinding Conflict Detection', () => {
  assert.equal(PC_ACTION_META.length, 22);
  assert.deepEqual(findDuplicateBindings(DEFAULT_PC_CONTROLS.bindings), {});
  assert.equal(matchesAction(DEFAULT_PC_CONTROLS, 'glooWall', 'KeyG'), true);
  assert.equal(matchesAction(DEFAULT_PC_CONTROLS, 'grenade', 'KeyQ'), true);
  assert.equal(matchesAction(DEFAULT_PC_CONTROLS, 'medkit', 'KeyH'), true);
  assert.equal(formatKeyCodeLabel('KeyG'), 'G');
  assert.equal(formatKeyCodeLabel('Space'), 'SPACE');
  assert.equal(formatKeyCodeLabel('Tab'), 'TAB');

  const modified = cloneDefaultPcControls();
  modified.bindings.glooWall = 'KeyW';
  const dups = findDuplicateBindings(modified.bindings);
  assert(Array.isArray(dups.KeyW));
  assert(dups.KeyW.includes('moveForward'));
  assert(dups.KeyW.includes('glooWall'));
});

test('Mobile Touch HUD: all 14 required always-visible gameplay buttons & left-hand mirroring', () => {
  const rightHand = buildPresetButtons('right_hand');
  const leftHand = buildPresetButtons('left_hand');
  const required14 = [
    'prone',
    'crouch',
    'jump',
    'sprint',
    'aim',
    'weaponSwitch',
    'glooWall',
    'grenade',
    'fire',
    'reload',
    'interact',
    'inventory',
    'map',
    'settings',
  ] as const;

  for (const id of required14) {
    assert.equal(rightHand[id].visible, true, `${id} must be visible by default`);
    assert.equal(rightHand[id].mode, 'on_foot');
    assert.equal(leftHand[id].xPct, 100 - rightHand[id].xPct);
  }
});

test('Weapon Carry Cap (max 3), Duplicate Ammo Conversion & Active Swap', () => {
  assert.equal(MAX_CARRIED_WEAPONS, 3);

  const equipThird = resolveWeaponPickupDecision(['pistol', 'melee'], 'rifle', 'pistol');
  assert.deepEqual(equipThird, { action: 'equip_new', weaponId: 'rifle' });

  const dupAmmo = resolveWeaponPickupDecision(['pistol', 'melee', 'rifle'], 'rifle', 'pistol');
  assert.deepEqual(dupAmmo, { action: 'add_ammo', weaponId: 'rifle' });

  const swapActive = resolveWeaponPickupDecision(['pistol', 'melee', 'rifle'], 'sniper', 'rifle');
  assert.deepEqual(swapActive, {
    action: 'swap',
    weaponId: 'sniper',
    dropWeaponId: 'rifle',
    replaceIdx: 2,
  });
});

test('Graphics Profiles: 4 tiers (Low, Medium, High, Ultra) + legacy normalization', () => {
  assert.equal(normalizeGraphicsProfile('compatibility'), 'low');
  assert.equal(normalizeGraphicsProfile('balanced'), 'medium');
  assert.equal(normalizeGraphicsProfile('high'), 'high');
  assert.equal(normalizeGraphicsProfile('ultra'), 'ultra');
  assert.equal(GRAPHICS_PROFILES.low.shadowsEnabled, false);
  assert.equal(GRAPHICS_PROFILES.ultra.shadowsEnabled, true);
  assert(GRAPHICS_PROFILES.ultra.maxDrawDistance > GRAPHICS_PROFILES.low.maxDrawDistance);
});
