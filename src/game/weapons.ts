import * as THREE from 'three';

export type EquippedWeaponId =
  | 'pistol'
  | 'rifle'
  | 'shotgun'
  | 'revolver'
  | 'smg'
  | 'sniper'
  | 'melee';
export type WeaponId = 'unarmed' | EquippedWeaponId;

export const MAX_CARRIED_WEAPONS = 3;

export function resolveWeaponPickupDecision(
  carried: EquippedWeaponId[],
  incoming: EquippedWeaponId,
  active: WeaponId
):
  | { action: 'add_ammo'; weaponId: EquippedWeaponId }
  | { action: 'equip_new'; weaponId: EquippedWeaponId }
  | { action: 'swap'; weaponId: EquippedWeaponId; dropWeaponId: EquippedWeaponId; replaceIdx: number } {
  if (carried.includes(incoming)) {
    return { action: 'add_ammo', weaponId: incoming };
  }
  if (carried.length < MAX_CARRIED_WEAPONS) {
    return { action: 'equip_new', weaponId: incoming };
  }
  const activeIdx = carried.indexOf(active as EquippedWeaponId);
  const replaceIdx = activeIdx >= 0 ? activeIdx : 0;
  return {
    action: 'swap',
    weaponId: incoming,
    dropWeaponId: carried[replaceIdx],
    replaceIdx,
  };
}

export interface WeaponSpec {
  id: EquippedWeaponId;
  name: string;
  shortLabel: string;
  slot: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  magSize: number;
  reserveMax: number;
  fireIntervalSec: number;
  reloadSec: number;
  damage: number;
  headshotMult: number;
  pellets: number;
  hipSpread: number;
  aimSpread: number;
  recoilPitch: number;
  recoilYaw: number;
  weaponKick: number;
  range: number;
  automatic: boolean;
  isTwoHanded: boolean;
  isMelee: boolean;
  hasScope: boolean;
  scopeFov?: number;
}

export const WEAPON_SLOT_ORDER: EquippedWeaponId[] = [
  'pistol',
  'rifle',
  'shotgun',
  'revolver',
  'smg',
  'sniper',
  'melee',
];

export const WEAPON_SPECS: Record<EquippedWeaponId, WeaponSpec> = {
  pistol: {
    id: 'pistol',
    name: '9mm Tactical Pistol',
    shortLabel: 'Pistol',
    slot: 1,
    magSize: 12,
    reserveMax: 60,
    fireIntervalSec: 0.2,
    reloadSec: 1.25,
    damage: 34,
    headshotMult: 2.0,
    pellets: 1,
    hipSpread: 0.014,
    aimSpread: 0.003,
    recoilPitch: 0.022,
    recoilYaw: 0.008,
    weaponKick: 0.09,
    range: 135,
    automatic: false,
    isTwoHanded: false,
    isMelee: false,
    hasScope: false,
  },
  rifle: {
    id: 'rifle',
    name: 'M4-Spec Assault Rifle',
    shortLabel: 'Rifle',
    slot: 2,
    magSize: 30,
    reserveMax: 150,
    fireIntervalSec: 0.105,
    reloadSec: 1.75,
    damage: 25,
    headshotMult: 1.85,
    pellets: 1,
    hipSpread: 0.024,
    aimSpread: 0.005,
    recoilPitch: 0.016,
    recoilYaw: 0.011,
    weaponKick: 0.065,
    range: 175,
    automatic: true,
    isTwoHanded: true,
    isMelee: false,
    hasScope: false,
  },
  shotgun: {
    id: 'shotgun',
    name: '12G Combat Shotgun',
    shortLabel: 'Shotgun',
    slot: 3,
    magSize: 8,
    reserveMax: 40,
    fireIntervalSec: 0.72,
    reloadSec: 1.95,
    damage: 18,
    headshotMult: 1.5,
    pellets: 8,
    hipSpread: 0.068,
    aimSpread: 0.042,
    recoilPitch: 0.055,
    recoilYaw: 0.022,
    weaponKick: 0.18,
    range: 70,
    automatic: false,
    isTwoHanded: true,
    isMelee: false,
    hasScope: false,
  },
  revolver: {
    id: 'revolver',
    name: '.44 Heavy Revolver',
    shortLabel: 'Revolver',
    slot: 4,
    magSize: 6,
    reserveMax: 36,
    fireIntervalSec: 0.44,
    reloadSec: 1.55,
    damage: 62,
    headshotMult: 2.25,
    pellets: 1,
    hipSpread: 0.016,
    aimSpread: 0.002,
    recoilPitch: 0.048,
    recoilYaw: 0.014,
    weaponKick: 0.15,
    range: 155,
    automatic: false,
    isTwoHanded: false,
    isMelee: false,
    hasScope: false,
  },
  smg: {
    id: 'smg',
    name: 'MP9 Compact SMG',
    shortLabel: 'SMG',
    slot: 5,
    magSize: 32,
    reserveMax: 160,
    fireIntervalSec: 0.078,
    reloadSec: 1.4,
    damage: 17,
    headshotMult: 1.7,
    pellets: 1,
    hipSpread: 0.032,
    aimSpread: 0.012,
    recoilPitch: 0.012,
    recoilYaw: 0.013,
    weaponKick: 0.052,
    range: 110,
    automatic: true,
    isTwoHanded: true,
    isMelee: false,
    hasScope: false,
  },
  sniper: {
    id: 'sniper',
    name: 'MK-14 Marksman Sniper',
    shortLabel: 'Sniper',
    slot: 6,
    magSize: 5,
    reserveMax: 25,
    fireIntervalSec: 0.92,
    reloadSec: 2.15,
    damage: 98,
    headshotMult: 2.5,
    pellets: 1,
    hipSpread: 0.055,
    aimSpread: 0.0006,
    recoilPitch: 0.068,
    recoilYaw: 0.012,
    weaponKick: 0.2,
    range: 290,
    automatic: false,
    isTwoHanded: true,
    isMelee: false,
    hasScope: true,
    scopeFov: 22,
  },
  melee: {
    id: 'melee',
    name: 'Carbon Combat Blade',
    shortLabel: 'Blade',
    slot: 7,
    magSize: 0,
    reserveMax: 0,
    fireIntervalSec: 0.42,
    reloadSec: 0,
    damage: 45,
    headshotMult: 1.6,
    pellets: 1,
    hipSpread: 0,
    aimSpread: 0,
    recoilPitch: 0.01,
    recoilYaw: 0.02,
    weaponKick: 0.14,
    range: 2.75,
    automatic: false,
    isTwoHanded: false,
    isMelee: true,
    hasScope: false,
  },
};

export interface WeaponHudState {
  activeWeapon: WeaponId;
  lastSelectedWeapon: EquippedWeaponId;
  holstered: boolean;
  magAmmo: number;
  reserveAmmo: number;
  magSize: number;
  isReloading: boolean;
  reloadProgress: number;
  isAiming: boolean;
  scopeZoomActive: boolean;
  crosshairSpread: number;
  hitMarkerActive: boolean;
  hitMarkerKill: boolean;
  hitMarkerHeadshot: boolean;
  targetsDestroyed: number;
}

export interface WeaponVisualRig {
  root: THREE.Group;
  pistolGroup: THREE.Group;
  revolverGroup: THREE.Group;
  rifleGroup: THREE.Group;
  smgGroup: THREE.Group;
  shotgunGroup: THREE.Group;
  sniperGroup: THREE.Group;
  meleeGroup: THREE.Group;
  muzzleFlash: THREE.Group;
  setActiveWeapon: (weapon: WeaponId) => void;
  setRecoilOffset: (kick: number) => void;
  triggerMuzzleFlash: (scale?: number) => void;
  updateMuzzleFlash: (dt: number) => void;
  getMuzzleWorldPosition: (weapon: WeaponId, out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

/**
 * Builds composite multi-part PBR 3D weapon models for all 7 weapons
 * (Pistol, Revolver, Assault Rifle, SMG, Shotgun, Sniper, Combat Blade)
 * oriented along local +Z barrel forward when held in RightHand socket.
 */
export function createWeaponVisualRig(): WeaponVisualRig {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const gunMetalMat = new THREE.MeshStandardMaterial({
    color: 0x222834,
    roughness: 0.28,
    metalness: 0.86,
  });
  const darkPolymerMat = new THREE.MeshStandardMaterial({
    color: 0x11151c,
    roughness: 0.78,
    metalness: 0.1,
  });
  const woodGripMat = new THREE.MeshStandardMaterial({
    color: 0x5c3621,
    roughness: 0.72,
    metalness: 0.06,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x74859c,
    roughness: 0.2,
    metalness: 0.94,
  });
  const sightGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.1,
  });
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  disposables.push(gunMetalMat, darkPolymerMat, woodGripMat, steelMat, sightGlowMat, flashMat);

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // 1. PISTOL
  const pistolGroup = new THREE.Group();
  const pGrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.105, 0.044)), darkPolymerMat);
  pGrip.position.set(0, -0.045, -0.015);
  pGrip.rotation.x = 0.22;
  const pFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.026, 0.185)), darkPolymerMat);
  pFrame.position.set(0, 0.008, 0.055);
  const pSlide = new THREE.Mesh(track(new THREE.BoxGeometry(0.034, 0.032, 0.195)), gunMetalMat);
  pSlide.position.set(0, 0.032, 0.052);
  pSlide.castShadow = true;
  const pBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.009, 0.009, 0.055, 10)).rotateX(Math.PI / 2),
    steelMat
  );
  pBarrel.position.set(0, 0.03, 0.16);
  const pTriggerGuard = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.026, 0.042)), darkPolymerMat);
  pTriggerGuard.position.set(0, -0.012, 0.032);
  const pSight = new THREE.Mesh(track(new THREE.BoxGeometry(0.008, 0.008, 0.01)), sightGlowMat);
  pSight.position.set(0, 0.051, 0.138);
  const pistolMuzzle = new THREE.Object3D();
  pistolMuzzle.position.set(0, 0.03, 0.195);
  pistolGroup.add(pGrip, pFrame, pSlide, pBarrel, pTriggerGuard, pSight, pistolMuzzle);
  root.add(pistolGroup);

  // 2. .44 HEAVY REVOLVER
  const revolverGroup = new THREE.Group();
  const revGrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.108, 0.048)), woodGripMat);
  revGrip.position.set(0, -0.044, -0.026);
  revGrip.rotation.x = 0.38;
  const revFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.045, 0.125)), steelMat);
  revFrame.position.set(0, 0.02, 0.035);
  const revCylinder = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.024, 0.024, 0.068, 12)).rotateX(Math.PI / 2),
    gunMetalMat
  );
  revCylinder.position.set(0, 0.028, 0.042);
  const revBarrel = new THREE.Mesh(track(new THREE.BoxGeometry(0.024, 0.034, 0.17)), steelMat);
  revBarrel.position.set(0, 0.034, 0.165);
  revBarrel.castShadow = true;
  const revSight = new THREE.Mesh(track(new THREE.BoxGeometry(0.008, 0.01, 0.012)), sightGlowMat);
  revSight.position.set(0, 0.055, 0.242);
  const revolverMuzzle = new THREE.Object3D();
  revolverMuzzle.position.set(0, 0.035, 0.26);
  revolverGroup.add(revGrip, revFrame, revCylinder, revBarrel, revSight, revolverMuzzle);
  root.add(revolverGroup);

  // 3. ASSAULT RIFLE
  const rifleGroup = new THREE.Group();
  const rReceiver = new THREE.Mesh(track(new THREE.BoxGeometry(0.044, 0.068, 0.24)), gunMetalMat);
  rReceiver.position.set(0, 0.028, 0.05);
  rReceiver.castShadow = true;
  const rGrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.034, 0.105, 0.045)), darkPolymerMat);
  rGrip.position.set(0, -0.042, -0.015);
  rGrip.rotation.x = 0.25;
  const rStock = new THREE.Mesh(track(new THREE.BoxGeometry(0.038, 0.092, 0.2)), darkPolymerMat);
  rStock.position.set(0, 0.014, -0.17);
  const rHandguard = new THREE.Mesh(track(new THREE.BoxGeometry(0.048, 0.054, 0.24)), darkPolymerMat);
  rHandguard.position.set(0, 0.032, 0.28);
  rHandguard.castShadow = true;
  const rBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.012, 0.013, 0.22, 12)).rotateX(Math.PI / 2),
    steelMat
  );
  rBarrel.position.set(0, 0.036, 0.48);
  const rFlashHider = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.016, 0.015, 0.055, 10)).rotateX(Math.PI / 2),
    gunMetalMat
  );
  rFlashHider.position.set(0, 0.036, 0.59);
  const rMag = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.155, 0.064)), darkPolymerMat);
  rMag.position.set(0, -0.072, 0.095);
  rMag.rotation.x = -0.18;
  const rOptic = new THREE.Mesh(track(new THREE.BoxGeometry(0.034, 0.036, 0.075)), gunMetalMat);
  rOptic.position.set(0, 0.078, 0.055);
  const rOpticLens = new THREE.Mesh(track(new THREE.BoxGeometry(0.022, 0.022, 0.01)), sightGlowMat);
  rOpticLens.position.set(0, 0.08, 0.093);
  const rifleMuzzle = new THREE.Object3D();
  rifleMuzzle.position.set(0, 0.036, 0.63);
  rifleGroup.add(
    rReceiver,
    rGrip,
    rStock,
    rHandguard,
    rBarrel,
    rFlashHider,
    rMag,
    rOptic,
    rOpticLens,
    rifleMuzzle
  );
  root.add(rifleGroup);

  // 4. MP9 COMPACT SMG
  const smgGroup = new THREE.Group();
  const smgBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.042, 0.062, 0.24)), darkPolymerMat);
  smgBody.position.set(0, 0.026, 0.075);
  smgBody.castShadow = true;
  const smgGrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.102, 0.042)), darkPolymerMat);
  smgGrip.position.set(0, -0.04, 0.02);
  smgGrip.rotation.x = 0.2;
  const smgMag = new THREE.Mesh(track(new THREE.BoxGeometry(0.024, 0.18, 0.034)), gunMetalMat);
  smgMag.position.set(0, -0.085, 0.024);
  smgMag.rotation.x = 0.16;
  const smgForegrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.078, 0.032)), darkPolymerMat);
  smgForegrip.position.set(0, -0.032, 0.145);
  const smgBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 10)).rotateX(Math.PI / 2),
    gunMetalMat
  );
  smgBarrel.position.set(0, 0.03, 0.255);
  const smgStock = new THREE.Mesh(track(new THREE.BoxGeometry(0.024, 0.042, 0.14)), steelMat);
  smgStock.position.set(0, 0.024, -0.1);
  const smgSight = new THREE.Mesh(track(new THREE.BoxGeometry(0.022, 0.02, 0.035)), sightGlowMat);
  smgSight.position.set(0, 0.066, 0.075);
  const smgMuzzle = new THREE.Object3D();
  smgMuzzle.position.set(0, 0.03, 0.34);
  smgGroup.add(smgBody, smgGrip, smgMag, smgForegrip, smgBarrel, smgStock, smgSight, smgMuzzle);
  root.add(smgGroup);

  // 5. SHOTGUN
  const shotgunGroup = new THREE.Group();
  const sReceiver = new THREE.Mesh(track(new THREE.BoxGeometry(0.048, 0.066, 0.22)), gunMetalMat);
  sReceiver.position.set(0, 0.026, 0.04);
  sReceiver.castShadow = true;
  const sGrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.036, 0.08, 0.048)), darkPolymerMat);
  sGrip.position.set(0, -0.028, -0.045);
  sGrip.rotation.x = 0.52;
  const sStock = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.096, 0.24)), darkPolymerMat);
  sStock.position.set(0, 0.008, -0.19);
  const sBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.016, 0.017, 0.46, 12)).rotateX(Math.PI / 2),
    steelMat
  );
  sBarrel.position.set(0, 0.044, 0.37);
  const sTubeMag = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.013, 0.013, 0.38, 10)).rotateX(Math.PI / 2),
    gunMetalMat
  );
  sTubeMag.position.set(0, 0.014, 0.33);
  const sPump = new THREE.Mesh(track(new THREE.BoxGeometry(0.046, 0.046, 0.16)), darkPolymerMat);
  sPump.position.set(0, 0.012, 0.27);
  sPump.castShadow = true;
  const sBead = new THREE.Mesh(track(new THREE.SphereGeometry(0.006, 8, 8)), sightGlowMat);
  sBead.position.set(0, 0.063, 0.585);
  const shotgunMuzzle = new THREE.Object3D();
  shotgunMuzzle.position.set(0, 0.044, 0.61);
  shotgunGroup.add(sReceiver, sGrip, sStock, sBarrel, sTubeMag, sPump, sBead, shotgunMuzzle);
  root.add(shotgunGroup);

  // 6. MK-14 MARKSMAN SNIPER RIFLE
  const sniperGroup = new THREE.Group();
  const snChassis = new THREE.Mesh(track(new THREE.BoxGeometry(0.044, 0.072, 0.34)), gunMetalMat);
  snChassis.position.set(0, 0.026, 0.09);
  snChassis.castShadow = true;
  const snStock = new THREE.Mesh(track(new THREE.BoxGeometry(0.038, 0.105, 0.26)), darkPolymerMat);
  snStock.position.set(0, 0.01, -0.19);
  const snGrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.105, 0.044)), darkPolymerMat);
  snGrip.position.set(0, -0.044, -0.02);
  snGrip.rotation.x = 0.24;
  const snBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.012, 0.015, 0.54, 12)).rotateX(Math.PI / 2),
    steelMat
  );
  snBarrel.position.set(0, 0.036, 0.52);
  const snBrake = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.028, 0.07)), gunMetalMat);
  snBrake.position.set(0, 0.036, 0.81);
  const snScopeTube = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.02, 0.02, 0.25, 12)).rotateX(Math.PI / 2),
    darkPolymerMat
  );
  snScopeTube.position.set(0, 0.092, 0.09);
  const snScopeLens = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.024, 0.02, 0.05, 12)).rotateX(Math.PI / 2),
    sightGlowMat
  );
  snScopeLens.position.set(0, 0.092, 0.22);
  const snMag = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.095, 0.068)), gunMetalMat);
  snMag.position.set(0, -0.045, 0.12);
  const sniperMuzzle = new THREE.Object3D();
  sniperMuzzle.position.set(0, 0.036, 0.855);
  sniperGroup.add(
    snChassis,
    snStock,
    snGrip,
    snBarrel,
    snBrake,
    snScopeTube,
    snScopeLens,
    snMag,
    sniperMuzzle
  );
  root.add(sniperGroup);

  // 7. CARBON COMBAT BLADE (Melee)
  const meleeGroup = new THREE.Group();
  const mHandle = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.017, 0.019, 0.14, 10)).rotateX(Math.PI / 2),
    darkPolymerMat
  );
  mHandle.position.set(0, 0, 0.01);
  const mGuard = new THREE.Mesh(track(new THREE.BoxGeometry(0.056, 0.022, 0.016)), steelMat);
  mGuard.position.set(0, 0, 0.085);
  const mBlade = new THREE.Mesh(track(new THREE.BoxGeometry(0.012, 0.042, 0.24)), steelMat);
  mBlade.position.set(0, 0.008, 0.21);
  mBlade.castShadow = true;
  const mEdgeGlow = new THREE.Mesh(track(new THREE.BoxGeometry(0.005, 0.008, 0.22)), sightGlowMat);
  mEdgeGlow.position.set(0, -0.012, 0.21);
  meleeGroup.add(mHandle, mGuard, mBlade, mEdgeGlow);
  root.add(meleeGroup);

  // 8. MUZZLE FLASH COMPOSITE
  const muzzleFlash = new THREE.Group();
  const flashConeGeo = track(new THREE.ConeGeometry(0.065, 0.22, 6));
  flashConeGeo.rotateX(Math.PI / 2);
  const flashCone = new THREE.Mesh(flashConeGeo, flashMat);
  flashCone.position.z = 0.09;
  const starGeo = track(new THREE.PlaneGeometry(0.22, 0.22));
  const star1 = new THREE.Mesh(starGeo, flashMat);
  const star2 = new THREE.Mesh(starGeo, flashMat);
  star2.rotation.z = Math.PI / 4;
  muzzleFlash.add(flashCone, star1, star2);
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  let flashTimer = 0;

  const setActiveWeapon = (weapon: WeaponId) => {
    pistolGroup.visible = weapon === 'pistol';
    revolverGroup.visible = weapon === 'revolver';
    rifleGroup.visible = weapon === 'rifle';
    smgGroup.visible = weapon === 'smg';
    shotgunGroup.visible = weapon === 'shotgun';
    sniperGroup.visible = weapon === 'sniper';
    meleeGroup.visible = weapon === 'melee';
    root.visible = weapon !== 'unarmed';
    if (weapon === 'pistol') muzzleFlash.position.copy(pistolMuzzle.position);
    else if (weapon === 'revolver') muzzleFlash.position.copy(revolverMuzzle.position);
    else if (weapon === 'rifle') muzzleFlash.position.copy(rifleMuzzle.position);
    else if (weapon === 'smg') muzzleFlash.position.copy(smgMuzzle.position);
    else if (weapon === 'shotgun') muzzleFlash.position.copy(shotgunMuzzle.position);
    else if (weapon === 'sniper') muzzleFlash.position.copy(sniperMuzzle.position);
  };

  setActiveWeapon('unarmed');

  const setRecoilOffset = (kick: number) => {
    pSlide.position.z = 0.052 - kick * 0.28;
    root.position.z = -kick * 0.16;
    root.rotation.x = -kick * 1.1;
  };

  const triggerMuzzleFlash = (scale = 1.0) => {
    flashTimer = 0.055;
    muzzleFlash.visible = true;
    muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    muzzleFlash.scale.setScalar(scale);
  };

  const updateMuzzleFlash = (dt: number) => {
    if (flashTimer > 0) {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        muzzleFlash.visible = false;
      }
    }
  };

  const getMuzzleWorldPosition = (weapon: WeaponId, out: THREE.Vector3) => {
    if (weapon === 'pistol') return pistolMuzzle.getWorldPosition(out);
    if (weapon === 'revolver') return revolverMuzzle.getWorldPosition(out);
    if (weapon === 'rifle') return rifleMuzzle.getWorldPosition(out);
    if (weapon === 'smg') return smgMuzzle.getWorldPosition(out);
    if (weapon === 'shotgun') return shotgunMuzzle.getWorldPosition(out);
    if (weapon === 'sniper') return sniperMuzzle.getWorldPosition(out);
    return root.getWorldPosition(out);
  };

  return {
    root,
    pistolGroup,
    revolverGroup,
    rifleGroup,
    smgGroup,
    shotgunGroup,
    sniperGroup,
    meleeGroup,
    muzzleFlash,
    setActiveWeapon,
    setRecoilOffset,
    triggerMuzzleFlash,
    updateMuzzleFlash,
    getMuzzleWorldPosition,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export interface CombatTargetRig {
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  coreMesh: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  setHpRatio: (ratio: number) => void;
  setHitFlash: (amount: number) => void;
  dispose: () => void;
}

/**
 * Builds a composite 5-part Armored Range Target Drone with floating health bar
 * and Headshot critical sensor pod for live ballistic hit detection.
 */
export function createCombatTargetRig(contactShadowMap: THREE.CanvasTexture): CombatTargetRig {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.35,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.32,
    metalness: 0.82,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.2,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.55,
  });
  const hpBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const hpFillMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.5,
  });
  disposables.push(baseMat, armorMat, coreMat, headMat, hpBgMat, hpFillMat, shadowMat);

  const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.62, 0.26, 12)), baseMat);
  base.position.y = 0.13;
  base.castShadow = true;
  group.add(base);

  const column = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.18, 0.95, 10)), armorMat);
  column.position.y = 0.68;
  column.castShadow = true;
  group.add(column);

  const torso = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.78, 0.28)), armorMat);
  torso.position.y = 1.48;
  torso.castShadow = true;
  group.add(torso);

  const coreMesh = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.22, 1)), coreMat);
  coreMesh.position.set(0, 1.48, 0.14);
  group.add(coreMesh);

  // Head Sensor Pod (marked isHeadshot = true for 2x-2.5x critical hits)
  const headPod = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.3, 0.28)), headMat);
  headPod.position.y = 2.04;
  headPod.castShadow = true;
  headPod.userData.isHeadshot = true;
  group.add(headPod);

  const hpBg = new THREE.Mesh(track(new THREE.PlaneGeometry(0.92, 0.1)), hpBgMat);
  hpBg.position.set(0, 2.38, 0);
  const hpBarFill = new THREE.Mesh(track(new THREE.PlaneGeometry(0.86, 0.065)), hpFillMat);
  hpBarFill.position.set(0, 2.38, 0.01);
  group.add(hpBg, hpBarFill);

  const shadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.6, 1.6)).rotateX(-Math.PI / 2),
    shadowMat
  );
  shadow.position.y = 0.02;
  group.add(shadow);

  const hitMeshes = [torso, coreMesh, headPod, column];

  return {
    group,
    hitMeshes,
    coreMesh,
    hpBarFill,
    coreMat,
    setHpRatio: (ratio: number) => {
      const clamped = Math.max(0.001, Math.min(1, ratio));
      hpBarFill.scale.x = clamped;
      hpBarFill.position.x = -(1 - clamped) * 0.43;
      hpFillMat.color.setHex(clamped > 0.5 ? 0x10b981 : clamped > 0.25 ? 0xf59e0b : 0xef4444);
    },
    setHitFlash: (amount: number) => {
      if (amount > 0) {
        coreMat.emissive.setHex(0xffffff);
        coreMat.emissiveIntensity = 1.4 + amount * 2.2;
      } else {
        coreMat.emissive.setHex(0xe11d48);
        coreMat.emissiveIntensity = 1.4;
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
