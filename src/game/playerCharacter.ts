import * as THREE from 'three';
import { CharacterOutfitId, createCharacterTextures } from './characterTextures';
import { createWeaponVisualRig, WeaponId, WeaponVisualRig } from './weapons';

export type CharacterBaseAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'land'
  | 'crouchIdle'
  | 'crouchWalk'
  | 'proneIdle'
  | 'proneCrawl'
  | 'turn'
  | 'enterVehicle'
  | 'exitVehicle'
  | 'sitDrive'
  | 'pistolIdle'
  | 'rifleIdle'
  | 'walkWeapon'
  | 'runWeapon';

export type WeaponUpperAnimState =
  | 'none'
  | 'drawWeapon'
  | 'holsterWeapon'
  | 'pistolIdle'
  | 'rifleIdle'
  | 'aimPistol'
  | 'aimRifle'
  | 'aimSniper'
  | 'pistolShoot'
  | 'rifleShoot'
  | 'shotgunShoot'
  | 'meleeSlash'
  | 'recoil'
  | 'reloadPistol'
  | 'reloadRifle'
  | 'reloadShotgun';

export type CharacterAnimState = CharacterBaseAnimState | WeaponUpperAnimState;

export interface CharacterBoneMap {
  hips: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  leftUpperArm: THREE.Bone;
  leftForearm: THREE.Bone;
  leftHand: THREE.Bone;
  rightUpperArm: THREE.Bone;
  rightForearm: THREE.Bone;
  rightHand: THREE.Bone;
  leftThigh: THREE.Bone;
  leftShin: THREE.Bone;
  leftFoot: THREE.Bone;
  rightThigh: THREE.Bone;
  rightShin: THREE.Bone;
  rightFoot: THREE.Bone;
}

export interface CharacterRig {
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: CharacterBoneMap;
  mixer: THREE.AnimationMixer;
  upperMixer: THREE.AnimationMixer;
  actions: Record<CharacterBaseAnimState, THREE.AnimationAction>;
  upperActions: Record<Exclude<WeaponUpperAnimState, 'none'>, THREE.AnimationAction>;
  weaponRig: WeaponVisualRig;
  headMeshGroup: THREE.Group;
  setOutfit: (outfit: CharacterOutfitId) => void;
  setFirstPersonView: (isFirstPerson: boolean) => void;
  setScopeView: (scoped: boolean) => void;
  setDetailLevel: (lod: 'high' | 'low') => void;
  transitionTo: (nextState: CharacterBaseAnimState, fadeSec?: number) => void;
  transitionUpperTo: (nextState: WeaponUpperAnimState, fadeSec?: number) => void;
  setWeaponState: (
    weapon: WeaponId,
    isAiming: boolean,
    aimPitch: number,
    isFirstPerson: boolean
  ) => void;
  addRecoilKick: (amount: number) => void;
  triggerMuzzleFlash: (scale?: number) => void;
  getWeaponMuzzleWorldPosition: (weapon: WeaponId, out: THREE.Vector3) => THREE.Vector3;
  update: (dt: number, turnRate?: number) => void;
  getEyeWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

function makeQuatTrack(
  boneName: string,
  times: number[],
  eulers: [number, number, number][]
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'XYZ');
  for (let i = 0; i < eulers.length; i++) {
    e.set(eulers[i][0], eulers[i][1], eulers[i][2]);
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function buildBaseAnimationClips(): Record<CharacterBaseAnimState, THREE.AnimationClip> {
  // 1. IDLE (subtle breathing & natural stance)
  const idle = new THREE.AnimationClip('idle', 2.4, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.2, 2.4], [0, 0.96, 0, 0, 0.975, 0, 0, 0.96, 0]),
    makeQuatTrack('Hips', [0, 1.2, 2.4], [[0.02, 0.03, 0], [0.01, -0.02, 0], [0.02, 0.03, 0]]),
    makeQuatTrack('Chest', [0, 1.2, 2.4], [[0.02, 0, 0], [-0.02, 0, 0], [0.02, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 1.2, 2.4], [[0.04, 0, -0.11], [0.07, 0, -0.14], [0.04, 0, -0.11]]),
    makeQuatTrack('RightUpperArm', [0, 1.2, 2.4], [[0.04, 0, 0.11], [0.07, 0, 0.14], [0.04, 0, 0.11]]),
    makeQuatTrack('LeftForearm', [0, 1.2, 2.4], [[-0.22, 0, 0], [-0.26, 0, 0], [-0.22, 0, 0]]),
    makeQuatTrack('RightForearm', [0, 1.2, 2.4], [[-0.22, 0, 0], [-0.26, 0, 0], [-0.22, 0, 0]]),
    makeQuatTrack('LeftHand', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    makeQuatTrack('RightHand', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    makeQuatTrack('LeftThigh', [0, 2.4], [[-0.03, 0, 0.03], [-0.03, 0, 0.03]]),
    makeQuatTrack('RightThigh', [0, 2.4], [[0.03, 0, -0.03], [0.03, 0, -0.03]]),
    makeQuatTrack('LeftShin', [0, 2.4], [[0.05, 0, 0], [0.05, 0, 0]]),
    makeQuatTrack('RightShin', [0, 2.4], [[0.04, 0, 0], [0.04, 0, 0]]),
  ]);

  const makeGait = (
    name: string,
    dur: number,
    hipBaseY: number,
    hipBob: number,
    thighAmp: number,
    shinPeak: number,
    armAmp: number,
    elbowBend: number,
    leanX: number,
    weaponCarry = false
  ) => {
    const t0 = 0;
    const t1 = dur * 0.25;
    const t2 = dur * 0.5;
    const t3 = dur * 0.75;
    const t4 = dur;
    const times = [t0, t1, t2, t3, t4];

    const leftArmTrack = weaponCarry
      ? makeQuatTrack('LeftUpperArm', times, [
          [-0.65 + armAmp * 0.18, -0.35, -0.14],
          [-0.68, -0.35, -0.14],
          [-0.65 - armAmp * 0.18, -0.35, -0.14],
          [-0.62, -0.35, -0.14],
          [-0.65 + armAmp * 0.18, -0.35, -0.14],
        ])
      : makeQuatTrack('LeftUpperArm', times, [
          [armAmp, 0, -0.12],
          [0, 0, -0.12],
          [-armAmp, 0, -0.12],
          [0, 0, -0.12],
          [armAmp, 0, -0.12],
        ]);

    const rightArmTrack = weaponCarry
      ? makeQuatTrack('RightUpperArm', times, [
          [-0.86 + armAmp * 0.1, 0.16, 0.08],
          [-0.89, 0.16, 0.08],
          [-0.86 - armAmp * 0.1, 0.16, 0.08],
          [-0.83, 0.16, 0.08],
          [-0.86 + armAmp * 0.1, 0.16, 0.08],
        ])
      : makeQuatTrack('RightUpperArm', times, [
          [-armAmp, 0, 0.12],
          [0, 0, 0.12],
          [armAmp, 0, 0.12],
          [0, 0, 0.12],
          [-armAmp, 0, 0.12],
        ]);

    return new THREE.AnimationClip(name, dur, [
      new THREE.VectorKeyframeTrack('Hips.position', times, [
        0, hipBaseY, 0,
        0, hipBaseY + hipBob, 0,
        0, hipBaseY, 0,
        0, hipBaseY + hipBob, 0,
        0, hipBaseY, 0,
      ]),
      makeQuatTrack('Hips', times, [
        [0, 0.06, 0],
        [0, 0, 0.025],
        [0, -0.06, 0],
        [0, 0, -0.025],
        [0, 0.06, 0],
      ]),
      makeQuatTrack('Chest', times, [
        [leanX, weaponCarry ? 0.04 : -0.09, 0],
        [leanX, 0, 0],
        [leanX, weaponCarry ? -0.04 : 0.09, 0],
        [leanX, 0, 0],
        [leanX, weaponCarry ? 0.04 : -0.09, 0],
      ]),
      makeQuatTrack('LeftThigh', times, [
        [-thighAmp, 0, 0],
        [0, 0, 0],
        [thighAmp * 0.85, 0, 0],
        [-thighAmp * 0.4, 0, 0],
        [-thighAmp, 0, 0],
      ]),
      makeQuatTrack('RightThigh', times, [
        [thighAmp * 0.85, 0, 0],
        [-thighAmp * 0.4, 0, 0],
        [-thighAmp, 0, 0],
        [0, 0, 0],
        [thighAmp * 0.85, 0, 0],
      ]),
      makeQuatTrack('LeftShin', times, [
        [0.18, 0, 0],
        [0.12, 0, 0],
        [shinPeak, 0, 0],
        [shinPeak * 0.75, 0, 0],
        [0.18, 0, 0],
      ]),
      makeQuatTrack('RightShin', times, [
        [shinPeak, 0, 0],
        [shinPeak * 0.75, 0, 0],
        [0.18, 0, 0],
        [0.12, 0, 0],
        [shinPeak, 0, 0],
      ]),
      leftArmTrack,
      rightArmTrack,
      makeQuatTrack('LeftForearm', [t0, t4], [[weaponCarry ? -0.68 : elbowBend, 0, 0], [weaponCarry ? -0.68 : elbowBend, 0, 0]]),
      makeQuatTrack('RightForearm', [t0, t4], [[weaponCarry ? -0.54 : elbowBend, 0, 0], [weaponCarry ? -0.54 : elbowBend, 0, 0]]),
    ]);
  };

  const walk = makeGait('walk', 0.96, 0.95, 0.03, 0.44, 0.65, 0.38, -0.35, 0.05, false);
  const run = makeGait('run', 0.68, 0.92, 0.055, 0.75, 1.05, 0.72, -0.92, 0.14, false);
  const sprint = makeGait('sprint', 0.5, 0.89, 0.075, 0.98, 1.25, 0.95, -1.25, 0.26, false);
  const walkWeapon = makeGait('walkWeapon', 0.92, 0.95, 0.025, 0.42, 0.62, 0.24, -0.55, 0.07, true);
  const runWeapon = makeGait('runWeapon', 0.62, 0.91, 0.05, 0.74, 1.02, 0.32, -0.6, 0.16, true);

  const pistolIdle = new THREE.AnimationClip('pistolIdle', 2.2, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.1, 2.2], [0, 0.95, 0, 0, 0.965, 0, 0, 0.95, 0]),
    makeQuatTrack('Hips', [0, 2.2], [[0.03, -0.08, 0], [0.03, -0.08, 0]]),
    makeQuatTrack('Chest', [0, 1.1, 2.2], [[0.04, 0.08, 0], [0.02, 0.08, 0], [0.04, 0.08, 0]]),
    makeQuatTrack('RightUpperArm', [0, 1.1, 2.2], [[-0.78, 0.14, 0.12], [-0.82, 0.14, 0.12], [-0.78, 0.14, 0.12]]),
    makeQuatTrack('RightForearm', [0, 2.2], [[-0.58, 0, 0], [-0.58, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 1.1, 2.2], [[-0.55, -0.22, -0.15], [-0.58, -0.22, -0.15], [-0.55, -0.22, -0.15]]),
    makeQuatTrack('LeftForearm', [0, 2.2], [[-0.75, 0, 0], [-0.75, 0, 0]]),
    makeQuatTrack('LeftThigh', [0, 2.2], [[-0.08, 0, 0.05], [-0.08, 0, 0.05]]),
    makeQuatTrack('RightThigh', [0, 2.2], [[0.08, 0, -0.05], [0.08, 0, -0.05]]),
    makeQuatTrack('LeftShin', [0, 2.2], [[0.14, 0, 0], [0.14, 0, 0]]),
    makeQuatTrack('RightShin', [0, 2.2], [[0.1, 0, 0], [0.1, 0, 0]]),
  ]);

  const rifleIdle = new THREE.AnimationClip('rifleIdle', 2.2, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.1, 2.2], [0, 0.94, 0, 0, 0.955, 0, 0, 0.94, 0]),
    makeQuatTrack('Hips', [0, 2.2], [[0.04, -0.14, 0], [0.04, -0.14, 0]]),
    makeQuatTrack('Chest', [0, 1.1, 2.2], [[0.06, 0.14, 0], [0.04, 0.14, 0], [0.06, 0.14, 0]]),
    makeQuatTrack('RightUpperArm', [0, 1.1, 2.2], [[-0.86, 0.24, 0.08], [-0.9, 0.24, 0.08], [-0.86, 0.24, 0.08]]),
    makeQuatTrack('RightForearm', [0, 2.2], [[-0.64, 0.12, 0], [-0.64, 0.12, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 1.1, 2.2], [[-0.88, -0.58, -0.1], [-0.91, -0.58, -0.1], [-0.88, -0.58, -0.1]]),
    makeQuatTrack('LeftForearm', [0, 2.2], [[-0.72, -0.22, 0], [-0.72, -0.22, 0]]),
    makeQuatTrack('LeftThigh', [0, 2.2], [[-0.1, 0, 0.06], [-0.1, 0, 0.06]]),
    makeQuatTrack('RightThigh', [0, 2.2], [[0.1, 0, -0.06], [0.1, 0, -0.06]]),
    makeQuatTrack('LeftShin', [0, 2.2], [[0.18, 0, 0], [0.18, 0, 0]]),
    makeQuatTrack('RightShin', [0, 2.2], [[0.12, 0, 0], [0.12, 0, 0]]),
  ]);

  const jump = new THREE.AnimationClip('jump', 0.5, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.25, 0.5], [0, 0.92, 0, 0, 1.02, 0, 0, 0.99, 0]),
    makeQuatTrack('Chest', [0, 0.5], [[-0.08, 0, 0], [0.06, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.35, 0.5], [[-0.65, 0, -0.35], [-1.35, 0, -0.42], [-1.1, 0, -0.38]]),
    makeQuatTrack('RightUpperArm', [0, 0.35, 0.5], [[-0.65, 0, 0.35], [-1.35, 0, 0.42], [-1.1, 0, 0.38]]),
    makeQuatTrack('LeftThigh', [0, 0.35, 0.5], [[-0.3, 0, 0], [-0.72, 0, 0], [-0.55, 0, 0]]),
    makeQuatTrack('RightThigh', [0, 0.35, 0.5], [[0.15, 0, 0], [-0.32, 0, 0], [-0.25, 0, 0]]),
    makeQuatTrack('LeftShin', [0, 0.5], [[0.45, 0, 0], [0.95, 0, 0]]),
    makeQuatTrack('RightShin', [0, 0.5], [[0.3, 0, 0], [0.65, 0, 0]]),
  ]);

  const fall = new THREE.AnimationClip('fall', 0.6, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.6], [0, 0.95, 0, 0, 0.95, 0]),
    makeQuatTrack('Chest', [0, 0.6], [[0.12, 0, 0], [0.15, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.3, 0.6], [[-0.9, 0, -0.55], [-1.05, 0, -0.62], [-0.9, 0, -0.55]]),
    makeQuatTrack('RightUpperArm', [0, 0.3, 0.6], [[-0.9, 0, 0.55], [-1.05, 0, 0.62], [-0.9, 0, 0.55]]),
    makeQuatTrack('LeftThigh', [0, 0.6], [[-0.38, 0, 0], [-0.32, 0, 0]]),
    makeQuatTrack('RightThigh', [0, 0.6], [[-0.18, 0, 0], [-0.24, 0, 0]]),
    makeQuatTrack('LeftShin', [0, 0.6], [[0.55, 0, 0], [0.48, 0, 0]]),
    makeQuatTrack('RightShin', [0, 0.6], [[0.35, 0, 0], [0.42, 0, 0]]),
  ]);

  const land = new THREE.AnimationClip('land', 0.32, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.14, 0.32], [0, 0.92, 0, 0, 0.68, 0, 0, 0.95, 0]),
    makeQuatTrack('Chest', [0, 0.14, 0.32], [[0.12, 0, 0], [0.34, 0, 0], [0.05, 0, 0]]),
    makeQuatTrack('LeftThigh', [0, 0.14, 0.32], [[-0.3, 0, 0], [-0.95, 0, 0], [-0.1, 0, 0]]),
    makeQuatTrack('RightThigh', [0, 0.14, 0.32], [[-0.3, 0, 0], [-0.95, 0, 0], [-0.1, 0, 0]]),
    makeQuatTrack('LeftShin', [0, 0.14, 0.32], [[0.45, 0, 0], [1.35, 0, 0], [0.1, 0, 0]]),
    makeQuatTrack('RightShin', [0, 0.14, 0.32], [[0.45, 0, 0], [1.35, 0, 0], [0.1, 0, 0]]),
  ]);

  const crouchIdle = new THREE.AnimationClip('crouchIdle', 2.0, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.0, 2.0], [0, 0.66, 0, 0, 0.64, 0, 0, 0.66, 0]),
    makeQuatTrack('Chest', [0, 1.0, 2.0], [[0.28, 0, 0], [0.31, 0, 0], [0.28, 0, 0]]),
    makeQuatTrack('LeftThigh', [0, 2.0], [[-0.95, 0, 0.08], [-0.95, 0, 0.08]]),
    makeQuatTrack('RightThigh', [0, 2.0], [[-0.82, 0, -0.08], [-0.82, 0, -0.08]]),
    makeQuatTrack('LeftShin', [0, 2.0], [[1.42, 0, 0], [1.42, 0, 0]]),
    makeQuatTrack('RightShin', [0, 2.0], [[1.28, 0, 0], [1.28, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 2.0], [[-0.25, 0, -0.18], [-0.25, 0, -0.18]]),
    makeQuatTrack('RightUpperArm', [0, 2.0], [[-0.25, 0, 0.18], [-0.25, 0, 0.18]]),
    makeQuatTrack('LeftForearm', [0, 2.0], [[-0.7, 0, 0], [-0.7, 0, 0]]),
    makeQuatTrack('RightForearm', [0, 2.0], [[-0.7, 0, 0], [-0.7, 0, 0]]),
  ]);

  const crouchWalk = makeGait('crouchWalk', 0.85, 0.65, 0.025, 0.38, 1.25, 0.25, -0.8, 0.3, false);

  const proneIdle = new THREE.AnimationClip('proneIdle', 2.2, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.1, 2.2], [0, 0.22, 0, 0, 0.23, 0, 0, 0.22, 0]),
    makeQuatTrack('Hips', [0, 2.2], [[1.42, 0, 0], [1.42, 0, 0]]),
    makeQuatTrack('Chest', [0, 1.1, 2.2], [[-0.36, 0, 0], [-0.38, 0, 0], [-0.36, 0, 0]]),
    makeQuatTrack('Neck', [0, 2.2], [[-0.55, 0, 0], [-0.55, 0, 0]]),
    makeQuatTrack('LeftThigh', [0, 2.2], [[0.06, 0, 0.14], [0.06, 0, 0.14]]),
    makeQuatTrack('RightThigh', [0, 2.2], [[0.06, 0, -0.14], [0.06, 0, -0.14]]),
    makeQuatTrack('LeftShin', [0, 2.2], [[0.22, 0, 0], [0.22, 0, 0]]),
    makeQuatTrack('RightShin', [0, 2.2], [[0.22, 0, 0], [0.22, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 2.2], [[-1.15, -0.22, -0.12], [-1.15, -0.22, -0.12]]),
    makeQuatTrack('RightUpperArm', [0, 2.2], [[-1.15, 0.22, 0.12], [-1.15, 0.22, 0.12]]),
    makeQuatTrack('LeftForearm', [0, 2.2], [[-0.78, 0, 0], [-0.78, 0, 0]]),
    makeQuatTrack('RightForearm', [0, 2.2], [[-0.78, 0, 0], [-0.78, 0, 0]]),
  ]);

  const proneCrawl = new THREE.AnimationClip('proneCrawl', 1.0, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.25, 0.5, 0.75, 1.0], [0, 0.22, 0, 0, 0.24, 0, 0, 0.22, 0, 0, 0.24, 0, 0, 0.22, 0]),
    makeQuatTrack('Hips', [0, 0.25, 0.5, 0.75, 1.0], [
      [1.42, 0.08, 0],
      [1.42, 0, 0.06],
      [1.42, -0.08, 0],
      [1.42, 0, -0.06],
      [1.42, 0.08, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.5, 1.0], [[-0.36, -0.06, 0], [-0.36, 0.06, 0], [-0.36, -0.06, 0]]),
    makeQuatTrack('Neck', [0, 1.0], [[-0.55, 0, 0], [-0.55, 0, 0]]),
    makeQuatTrack('LeftThigh', [0, 0.5, 1.0], [[-0.32, 0, 0.22], [0.1, 0, 0.12], [-0.32, 0, 0.22]]),
    makeQuatTrack('RightThigh', [0, 0.5, 1.0], [[0.1, 0, -0.12], [-0.32, 0, -0.22], [0.1, 0, -0.12]]),
    makeQuatTrack('LeftShin', [0, 0.5, 1.0], [[0.65, 0, 0], [0.16, 0, 0], [0.65, 0, 0]]),
    makeQuatTrack('RightShin', [0, 0.5, 1.0], [[0.16, 0, 0], [0.65, 0, 0], [0.16, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.5, 1.0], [[-1.45, -0.18, -0.22], [-0.85, -0.28, -0.12], [-1.45, -0.18, -0.22]]),
    makeQuatTrack('RightUpperArm', [0, 0.5, 1.0], [[-0.85, 0.28, 0.12], [-1.45, 0.18, 0.22], [-0.85, 0.28, 0.12]]),
    makeQuatTrack('LeftForearm', [0, 0.5, 1.0], [[-0.9, 0, 0], [-0.55, 0, 0], [-0.9, 0, 0]]),
    makeQuatTrack('RightForearm', [0, 0.5, 1.0], [[-0.55, 0, 0], [-0.9, 0, 0], [-0.55, 0, 0]]),
  ]);

  const turn = makeGait('turn', 0.6, 0.95, 0.02, 0.22, 0.35, 0.18, -0.32, 0.04, false);

  // Vehicle Entry: Reach out for door handle, bend knees, step smoothly into driver seat
  const enterVehicle = new THREE.AnimationClip('enterVehicle', 0.72, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.28, 0.52, 0.72], [0, 0.95, 0, 0, 0.86, 0.08, 0, 0.66, 0.16, 0, 0.58, 0.04]),
    makeQuatTrack('Chest', [0, 0.28, 0.52, 0.72], [[0.06, 0, 0], [0.22, -0.35, 0], [0.18, -0.1, 0], [0.08, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.22, 0.52, 0.72], [[0, 0, -0.12], [-0.95, 0.28, -0.22], [-0.75, 0.1, -0.18], [-0.88, -0.18, -0.1]]),
    makeQuatTrack('RightUpperArm', [0, 0.35, 0.72], [[0, 0, 0.12], [-0.55, 0.1, 0.12], [-0.88, 0.18, 0.1]]),
    makeQuatTrack('LeftForearm', [0, 0.72], [[-0.3, 0, 0], [-0.55, 0, 0]]),
    makeQuatTrack('RightForearm', [0, 0.72], [[-0.3, 0, 0], [-0.55, 0, 0]]),
    makeQuatTrack('LeftThigh', [0, 0.35, 0.72], [[0, 0, 0], [-0.85, 0, 0.1], [-1.32, 0, 0.05]]),
    makeQuatTrack('RightThigh', [0, 0.35, 0.72], [[0, 0, 0], [-0.65, 0, -0.1], [-1.32, 0, -0.05]]),
    makeQuatTrack('LeftShin', [0, 0.72], [[0.1, 0, 0], [1.28, 0, 0]]),
    makeQuatTrack('RightShin', [0, 0.72], [[0.1, 0, 0], [1.28, 0, 0]]),
  ]);

  // Seated Driving Pose (hands on steering wheel, legs bent in footwell)
  const sitDrive = new THREE.AnimationClip('sitDrive', 2.0, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 2.0], [0, 0.56, 0.02, 0, 0.56, 0.02]),
    makeQuatTrack('Chest', [0, 2.0], [[0.08, 0, 0], [0.08, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 2.0], [[-0.86, -0.22, -0.08], [-0.86, -0.22, -0.08]]),
    makeQuatTrack('RightUpperArm', [0, 2.0], [[-0.86, 0.22, 0.08], [-0.86, 0.22, 0.08]]),
    makeQuatTrack('LeftForearm', [0, 2.0], [[-0.48, 0, 0], [-0.48, 0, 0]]),
    makeQuatTrack('RightForearm', [0, 2.0], [[-0.48, 0, 0], [-0.48, 0, 0]]),
    makeQuatTrack('LeftThigh', [0, 2.0], [[-1.34, 0, 0.06], [-1.34, 0, 0.06]]),
    makeQuatTrack('RightThigh', [0, 2.0], [[-1.34, 0, -0.06], [-1.34, 0, -0.06]]),
    makeQuatTrack('LeftShin', [0, 2.0], [[1.28, 0, 0], [1.28, 0, 0]]),
    makeQuatTrack('RightShin', [0, 2.0], [[1.28, 0, 0], [1.28, 0, 0]]),
  ]);

  // Vehicle Exit: Step out onto pavement and straighten posture
  const exitVehicle = new THREE.AnimationClip('exitVehicle', 0.62, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.28, 0.62], [0, 0.58, 0, 0, 0.8, 0.05, 0, 0.96, 0]),
    makeQuatTrack('Chest', [0, 0.28, 0.62], [[0.14, 0, 0], [0.18, 0.22, 0], [0.02, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.62], [[-0.75, -0.15, -0.1], [0.04, 0, -0.11]]),
    makeQuatTrack('RightUpperArm', [0, 0.62], [[-0.75, 0.15, 0.1], [0.04, 0, 0.11]]),
    makeQuatTrack('LeftThigh', [0, 0.3, 0.62], [[-1.28, 0, 0], [-0.55, 0, 0], [-0.04, 0, 0]]),
    makeQuatTrack('RightThigh', [0, 0.3, 0.62], [[-1.28, 0, 0], [-0.4, 0, 0], [0.04, 0, 0]]),
    makeQuatTrack('LeftShin', [0, 0.62], [[1.26, 0, 0], [0.06, 0, 0]]),
    makeQuatTrack('RightShin', [0, 0.62], [[1.26, 0, 0], [0.06, 0, 0]]),
  ]);

  const all: Record<CharacterBaseAnimState, THREE.AnimationClip> = {
    idle,
    walk,
    run,
    sprint,
    jump,
    fall,
    land,
    crouchIdle,
    crouchWalk,
    proneIdle,
    proneCrawl,
    turn,
    enterVehicle,
    exitVehicle,
    sitDrive,
    pistolIdle,
    rifleIdle,
    walkWeapon,
    runWeapon,
  };
  Object.values(all).forEach((clip) => clip.optimize());
  return all;
}

/**
 * Upper-body weapon animation clips (Chest + Arms + Hands) so they blend smoothly
 * on top of lower-body locomotion without interrupting legs.
 */
function buildUpperWeaponClips(): Record<Exclude<WeaponUpperAnimState, 'none'>, THREE.AnimationClip> {
  // Draw weapon from hip/back to ready stance
  const drawWeapon = new THREE.AnimationClip('drawWeapon', 0.36, [
    makeQuatTrack('Chest', [0, 0.18, 0.36], [[0.04, -0.18, 0], [0.06, 0.08, 0], [0.04, 0.05, 0]]),
    makeQuatTrack('RightUpperArm', [0, 0.16, 0.36], [[0.22, -0.1, 0.24], [-0.55, 0.12, 0.16], [-1.05, 0.18, 0.08]]),
    makeQuatTrack('RightForearm', [0, 0.16, 0.36], [[-0.4, 0, 0], [-1.05, 0, 0], [-0.5, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.36], [[0.05, 0, -0.14], [-0.85, -0.46, -0.1]]),
    makeQuatTrack('LeftForearm', [0, 0.36], [[-0.25, 0, 0], [-0.68, -0.16, 0]]),
    makeQuatTrack('RightHand', [0, 0.36], [[0, 0, 0], [0, 0, 0]]),
  ]);

  // Holster weapon cleanly back to hip/side
  const holsterWeapon = new THREE.AnimationClip('holsterWeapon', 0.34, [
    makeQuatTrack('Chest', [0, 0.18, 0.34], [[0.04, 0.05, 0], [0.05, -0.16, 0], [0.02, 0, 0]]),
    makeQuatTrack('RightUpperArm', [0, 0.18, 0.34], [[-1.05, 0.18, 0.08], [0.24, -0.08, 0.25], [0.05, 0, 0.12]]),
    makeQuatTrack('RightForearm', [0, 0.18, 0.34], [[-0.5, 0, 0], [-0.95, 0, 0], [-0.22, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.34], [[-0.85, -0.46, -0.1], [0.04, 0, -0.12]]),
    makeQuatTrack('LeftForearm', [0, 0.34], [[-0.68, -0.16, 0], [-0.22, 0, 0]]),
  ]);

  const pistolIdle = new THREE.AnimationClip('pistolIdleUpper', 2.0, [
    makeQuatTrack('Chest', [0, 1.0, 2.0], [[0.04, 0.06, 0], [0.02, 0.06, 0], [0.04, 0.06, 0]]),
    makeQuatTrack('RightUpperArm', [0, 1.0, 2.0], [[-0.84, 0.14, 0.1], [-0.88, 0.14, 0.1], [-0.84, 0.14, 0.1]]),
    makeQuatTrack('RightForearm', [0, 2.0], [[-0.54, 0, 0], [-0.54, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 1.0, 2.0], [[-0.58, -0.24, -0.14], [-0.62, -0.24, -0.14], [-0.58, -0.24, -0.14]]),
    makeQuatTrack('LeftForearm', [0, 2.0], [[-0.72, 0, 0], [-0.72, 0, 0]]),
    makeQuatTrack('RightHand', [0, 2.0], [[0, 0, 0], [0, 0, 0]]),
  ]);

  const rifleIdle = new THREE.AnimationClip('rifleIdleUpper', 2.0, [
    makeQuatTrack('Chest', [0, 1.0, 2.0], [[0.06, 0.14, 0], [0.04, 0.14, 0], [0.06, 0.14, 0]]),
    makeQuatTrack('RightUpperArm', [0, 1.0, 2.0], [[-0.9, 0.24, 0.08], [-0.94, 0.24, 0.08], [-0.9, 0.24, 0.08]]),
    makeQuatTrack('RightForearm', [0, 2.0], [[-0.62, 0.1, 0], [-0.62, 0.1, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 1.0, 2.0], [[-0.92, -0.58, -0.1], [-0.95, -0.58, -0.1], [-0.92, -0.58, -0.1]]),
    makeQuatTrack('LeftForearm', [0, 2.0], [[-0.68, -0.2, 0], [-0.68, -0.2, 0]]),
    makeQuatTrack('RightHand', [0, 2.0], [[0, 0, 0], [0, 0, 0]]),
  ]);

  // Aim Pistol (extended two-handed tactical sight alignment)
  const aimPistol = new THREE.AnimationClip('aimPistol', 1.6, [
    makeQuatTrack('Chest', [0, 1.6], [[0.03, 0.05, 0], [0.03, 0.05, 0]]),
    makeQuatTrack('RightUpperArm', [0, 1.6], [[-1.44, 0.12, 0.04], [-1.44, 0.12, 0.04]]),
    makeQuatTrack('RightForearm', [0, 1.6], [[-0.12, 0.04, 0], [-0.12, 0.04, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 1.6], [[-1.36, -0.44, -0.06], [-1.36, -0.44, -0.06]]),
    makeQuatTrack('LeftForearm', [0, 1.6], [[-0.28, -0.14, 0], [-0.28, -0.14, 0]]),
    makeQuatTrack('RightHand', [0, 1.6], [[0.02, -0.04, 0], [0.02, -0.04, 0]]),
  ]);

  // Aim Rifle / Shotgun (cheek-weld shouldered ADS two-hand grip)
  const aimRifle = new THREE.AnimationClip('aimRifle', 1.6, [
    makeQuatTrack('Chest', [0, 1.6], [[0.06, 0.16, 0], [0.06, 0.16, 0]]),
    makeQuatTrack('RightUpperArm', [0, 1.6], [[-1.36, 0.22, 0.12], [-1.36, 0.22, 0.12]]),
    makeQuatTrack('RightForearm', [0, 1.6], [[-0.36, 0.08, 0], [-0.36, 0.08, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 1.6], [[-1.34, -0.62, -0.08], [-1.34, -0.62, -0.08]]),
    makeQuatTrack('LeftForearm', [0, 1.6], [[-0.38, -0.18, 0], [-0.38, -0.18, 0]]),
    makeQuatTrack('RightHand', [0, 1.6], [[0.05, -0.06, 0], [0.05, -0.06, 0]]),
  ]);

  // Pistol Shooting (crisp upward muzzle flip & fast return)
  const pistolShoot = new THREE.AnimationClip('pistolShoot', 0.22, [
    makeQuatTrack('Chest', [0, 0.06, 0.22], [[0.03, 0.05, 0], [-0.04, 0.05, 0], [0.03, 0.05, 0]]),
    makeQuatTrack('RightUpperArm', [0, 0.06, 0.22], [[-1.44, 0.12, 0.04], [-1.62, 0.12, 0.04], [-1.44, 0.12, 0.04]]),
    makeQuatTrack('RightForearm', [0, 0.06, 0.22], [[-0.12, 0.04, 0], [-0.26, 0.04, 0], [-0.12, 0.04, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.06, 0.22], [[-1.36, -0.44, -0.06], [-1.52, -0.44, -0.06], [-1.36, -0.44, -0.06]]),
    makeQuatTrack('RightHand', [0, 0.06, 0.22], [[0, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
  ]);

  // Rifle Shooting (rapid crisp kickback cycling)
  const rifleShoot = new THREE.AnimationClip('rifleShoot', 0.13, [
    makeQuatTrack('Chest', [0, 0.04, 0.13], [[0.06, 0.16, 0], [0.01, 0.16, 0], [0.06, 0.16, 0]]),
    makeQuatTrack('RightUpperArm', [0, 0.04, 0.13], [[-1.36, 0.22, 0.12], [-1.45, 0.22, 0.12], [-1.36, 0.22, 0.12]]),
    makeQuatTrack('RightForearm', [0, 0.04, 0.13], [[-0.36, 0.08, 0], [-0.46, 0.08, 0], [-0.36, 0.08, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.04, 0.13], [[-1.34, -0.62, -0.08], [-1.42, -0.62, -0.08], [-1.34, -0.62, -0.08]]),
    makeQuatTrack('RightHand', [0, 0.04, 0.13], [[0.05, -0.06, 0], [-0.08, -0.06, 0], [0.05, -0.06, 0]]),
  ]);

  // Shotgun Shooting (heavy blast + pump rack motion)
  const shotgunShoot = new THREE.AnimationClip('shotgunShoot', 0.56, [
    makeQuatTrack('Chest', [0, 0.08, 0.28, 0.56], [[0.06, 0.16, 0], [-0.14, 0.18, 0], [0.08, 0.16, 0], [0.06, 0.16, 0]]),
    makeQuatTrack('RightUpperArm', [0, 0.08, 0.28, 0.56], [[-1.36, 0.22, 0.12], [-1.66, 0.22, 0.12], [-1.28, 0.22, 0.12], [-1.36, 0.22, 0.12]]),
    makeQuatTrack('RightForearm', [0, 0.08, 0.28, 0.56], [[-0.36, 0.08, 0], [-0.62, 0.08, 0], [-0.36, 0.08, 0], [-0.36, 0.08, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.08, 0.26, 0.4, 0.56], [
      [-1.34, -0.62, -0.08],
      [-1.58, -0.62, -0.08],
      [-1.12, -0.58, -0.08], // rack pump back
      [-1.38, -0.62, -0.08], // push pump forward
      [-1.34, -0.62, -0.08],
    ]),
    makeQuatTrack('LeftForearm', [0, 0.26, 0.4, 0.56], [
      [-0.38, -0.18, 0],
      [-0.86, -0.18, 0],
      [-0.34, -0.18, 0],
      [-0.38, -0.18, 0],
    ]),
  ]);

  // Dedicated Recoil Impulse Clip
  const recoil = new THREE.AnimationClip('recoil', 0.24, [
    makeQuatTrack('Chest', [0, 0.06, 0.24], [[0.04, 0.1, 0], [-0.1, 0.1, 0], [0.04, 0.1, 0]]),
    makeQuatTrack('RightUpperArm', [0, 0.06, 0.24], [[-1.36, 0.18, 0.08], [-1.58, 0.18, 0.08], [-1.36, 0.18, 0.08]]),
    makeQuatTrack('RightHand', [0, 0.06, 0.24], [[0, 0, 0], [-0.22, 0, 0], [0, 0, 0]]),
  ]);

  // Reload Pistol (drop mag -> left hand inserts mag -> rack slide)
  const reloadPistol = new THREE.AnimationClip('reloadPistol', 1.25, [
    makeQuatTrack('Chest', [0, 0.35, 0.85, 1.25], [[0.04, 0.06, 0], [0.14, 0.14, 0], [0.1, 0.08, 0], [0.04, 0.06, 0]]),
    makeQuatTrack('RightUpperArm', [0, 0.35, 0.9, 1.25], [[-0.95, 0.25, 0.1], [-0.95, 0.36, 0.14], [-1.15, 0.22, 0.1], [-1.1, 0.14, 0.08]]),
    makeQuatTrack('RightForearm', [0, 0.35, 0.9, 1.25], [[-0.85, 0.2, 0], [-1.12, 0.25, 0], [-0.9, 0.12, 0], [-0.55, 0, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.3, 0.65, 0.95, 1.25], [
      [-0.45, -0.2, -0.15],
      [0.12, -0.12, -0.22], // reach hip pouch
      [-0.85, -0.45, -0.08], // insert mag into grip
      [-1.08, -0.42, -0.08], // rack slide
      [-0.8, -0.35, -0.1],
    ]),
    makeQuatTrack('LeftForearm', [0, 0.3, 0.65, 0.95, 1.25], [
      [-0.65, 0, 0],
      [-1.1, 0, 0],
      [-0.92, -0.18, 0],
      [-0.78, -0.12, 0],
      [-0.68, 0, 0],
    ]),
  ]);

  // Reload Rifle (tilt carbine -> left hand swaps 30rd mag -> slap bolt release)
  const reloadRifle = new THREE.AnimationClip('reloadRifle', 1.75, [
    makeQuatTrack('Chest', [0, 0.4, 1.1, 1.75], [[0.06, 0.14, 0], [0.18, 0.2, 0], [0.14, 0.16, 0], [0.06, 0.14, 0]]),
    makeQuatTrack('RightUpperArm', [0, 0.4, 1.3, 1.75], [[-0.95, 0.24, 0.08], [-0.98, 0.34, 0.24], [-1.05, 0.28, 0.18], [-0.98, 0.22, 0.1]]),
    makeQuatTrack('RightForearm', [0, 0.4, 1.3, 1.75], [[-0.65, 0.1, 0], [-0.92, 0.22, 0], [-0.82, 0.16, 0], [-0.62, 0.1, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.42, 0.85, 1.25, 1.48, 1.75], [
      [-0.92, -0.58, -0.1],
      [-0.12, -0.18, -0.25], // reach chest/hip mag pouch
      [-0.96, -0.52, -0.08], // seat new mag
      [-1.08, -0.56, -0.08], // tap charging handle
      [-0.94, -0.58, -0.1],
      [-0.92, -0.58, -0.1],
    ]),
    makeQuatTrack('LeftForearm', [0, 0.42, 0.85, 1.25, 1.75], [
      [-0.68, -0.2, 0],
      [-1.25, 0, 0],
      [-0.88, -0.22, 0],
      [-0.78, -0.2, 0],
      [-0.68, -0.2, 0],
    ]),
  ]);

  // Reload Shotgun (cradle shotgun -> feed shells individually into underbarrel tube -> pump)
  const reloadShotgun = new THREE.AnimationClip('reloadShotgun', 1.95, [
    makeQuatTrack('Chest', [0, 0.4, 1.4, 1.95], [[0.06, 0.14, 0], [0.16, 0.24, 0], [0.14, 0.2, 0], [0.06, 0.14, 0]]),
    makeQuatTrack('RightUpperArm', [0, 0.35, 1.5, 1.95], [[-0.92, 0.24, 0.08], [-0.88, 0.36, 0.22], [-0.96, 0.28, 0.14], [-0.92, 0.24, 0.08]]),
    makeQuatTrack('RightForearm', [0, 0.35, 1.5, 1.95], [[-0.62, 0.1, 0], [-0.95, 0.2, 0], [-0.85, 0.14, 0], [-0.62, 0.1, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 0.32, 0.65, 0.98, 1.32, 1.62, 1.95], [
      [-0.92, -0.58, -0.1],
      [-0.1, -0.2, -0.24],  // grab shell 1
      [-0.92, -0.56, -0.08], // load shell 1
      [-0.12, -0.2, -0.24], // grab shell 2
      [-0.92, -0.56, -0.08], // load shell 2
      [-1.12, -0.58, -0.08], // pump forend
      [-0.92, -0.58, -0.1],
    ]),
    makeQuatTrack('LeftForearm', [0, 0.32, 0.65, 0.98, 1.32, 1.62, 1.95], [
      [-0.68, -0.2, 0],
      [-1.15, 0, 0],
      [-0.86, -0.22, 0],
      [-1.15, 0, 0],
      [-0.86, -0.22, 0],
      [-0.62, -0.18, 0],
      [-0.68, -0.2, 0],
    ]),
  ]);

  // Aim Sniper (precision cheek-weld long-rifle hold)
  const aimSniper = new THREE.AnimationClip('aimSniper', 1.6, [
    makeQuatTrack('Chest', [0, 1.6], [[0.04, 0.2, 0], [0.04, 0.2, 0]]),
    makeQuatTrack('RightUpperArm', [0, 1.6], [[-1.4, 0.26, 0.1], [-1.4, 0.26, 0.1]]),
    makeQuatTrack('RightForearm', [0, 1.6], [[-0.42, 0.1, 0], [-0.42, 0.1, 0]]),
    makeQuatTrack('LeftUpperArm', [0, 1.6], [[-1.38, -0.66, -0.06], [-1.38, -0.66, -0.06]]),
    makeQuatTrack('LeftForearm', [0, 1.6], [[-0.36, -0.22, 0], [-0.36, -0.22, 0]]),
    makeQuatTrack('RightHand', [0, 1.6], [[0.04, -0.04, 0], [0.04, -0.04, 0]]),
  ]);

  // Melee Combat Blade Slash (crisp wide diagonal arc + recovery)
  const meleeSlash = new THREE.AnimationClip('meleeSlash', 0.38, [
    makeQuatTrack('Chest', [0, 0.1, 0.24, 0.38], [
      [0.05, 0.22, 0],
      [0.14, -0.45, -0.08],
      [0.18, -0.58, -0.1],
      [0.05, 0.08, 0],
    ]),
    makeQuatTrack('RightUpperArm', [0, 0.1, 0.24, 0.38], [
      [-1.05, 0.35, 0.45],
      [-1.55, -0.55, 0.12],
      [-0.45, -0.45, -0.15],
      [-0.84, 0.14, 0.1],
    ]),
    makeQuatTrack('RightForearm', [0, 0.12, 0.28, 0.38], [
      [-0.75, 0, 0],
      [-0.18, 0, 0],
      [-0.32, 0, 0],
      [-0.55, 0, 0],
    ]),
    makeQuatTrack('LeftUpperArm', [0, 0.16, 0.38], [
      [-0.5, -0.2, -0.15],
      [-0.15, 0.18, -0.3],
      [-0.55, -0.22, -0.15],
    ]),
  ]);

  const all: Record<Exclude<WeaponUpperAnimState, 'none'>, THREE.AnimationClip> = {
    drawWeapon,
    holsterWeapon,
    pistolIdle,
    rifleIdle,
    aimPistol,
    aimRifle,
    aimSniper,
    pistolShoot,
    rifleShoot,
    shotgunShoot,
    meleeSlash,
    recoil,
    reloadPistol,
    reloadRifle,
    reloadShotgun,
  };
  Object.values(all).forEach((clip) => clip.optimize());
  return all;
}

const SHARED_BASE_CLIPS = buildBaseAnimationClips();
const SHARED_UPPER_CLIPS = buildUpperWeaponClips();

export function createPlayableCharacter(
  maxAnisotropy: number,
  contactShadowMap: THREE.CanvasTexture,
  initialOutfit: CharacterOutfitId = 'grove_classic'
): CharacterRig {
  const root = new THREE.Group();
  const textures = createCharacterTextures(maxAnisotropy);
  const disposables: { dispose: () => void }[] = [textures];

  // Materials
  const skinMat = new THREE.MeshStandardMaterial({
    map: textures.skinMap,
    roughness: 0.56,
    metalness: 0.04,
  });
  const rightArmMat = new THREE.MeshStandardMaterial({
    map: textures.skinMap,
    roughness: 0.56,
    metalness: 0.04,
  });
  const headMat = new THREE.MeshStandardMaterial({
    map: textures.faceMap,
    roughness: 0.54,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x151313,
    roughness: 0.88,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    map: textures.tankTopMap,
    roughness: 0.84,
    metalness: 0.03,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    map: textures.denimMap,
    roughness: 0.78,
    metalness: 0.06,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x1e1815,
    roughness: 0.46,
    metalness: 0.18,
  });
  const buckleMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.2,
    metalness: 0.9,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    map: textures.sneakerMap,
    roughness: 0.68,
    metalness: 0.08,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.82,
    metalness: 0.06,
  });
  const glassesMat = new THREE.MeshStandardMaterial({
    color: 0x090b10,
    roughness: 0.12,
    metalness: 0.8,
  });
  disposables.push(
    skinMat,
    rightArmMat,
    headMat,
    hairMat,
    shirtMat,
    pantsMat,
    beltMat,
    buckleMat,
    shoeMat,
    capMat,
    glassesMat
  );

  // Build 17-Bone Hierarchical Skeletal Rig
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 0.96, 0);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, 0.14, 0);
  hips.add(spine);

  const chest = new THREE.Bone();
  chest.name = 'Chest';
  chest.position.set(0, 0.22, 0);
  spine.add(chest);

  const neck = new THREE.Bone();
  neck.name = 'Neck';
  neck.position.set(0, 0.24, 0);
  chest.add(neck);

  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, 0.11, 0);
  neck.add(head);

  // Arms + Hands
  const leftUpperArm = new THREE.Bone();
  leftUpperArm.name = 'LeftUpperArm';
  leftUpperArm.position.set(0.225, 0.19, 0);
  chest.add(leftUpperArm);

  const leftForearm = new THREE.Bone();
  leftForearm.name = 'LeftForearm';
  leftForearm.position.set(0, -0.29, 0);
  leftUpperArm.add(leftForearm);

  const leftHand = new THREE.Bone();
  leftHand.name = 'LeftHand';
  leftHand.position.set(0, -0.26, 0);
  leftForearm.add(leftHand);

  const rightUpperArm = new THREE.Bone();
  rightUpperArm.name = 'RightUpperArm';
  rightUpperArm.position.set(-0.225, 0.19, 0);
  chest.add(rightUpperArm);

  const rightForearm = new THREE.Bone();
  rightForearm.name = 'RightForearm';
  rightForearm.position.set(0, -0.29, 0);
  rightUpperArm.add(rightForearm);

  const rightHand = new THREE.Bone();
  rightHand.name = 'RightHand';
  rightHand.position.set(0, -0.26, 0);
  rightForearm.add(rightHand);

  // Legs
  const leftThigh = new THREE.Bone();
  leftThigh.name = 'LeftThigh';
  leftThigh.position.set(0.1, -0.04, 0);
  hips.add(leftThigh);

  const leftShin = new THREE.Bone();
  leftShin.name = 'LeftShin';
  leftShin.position.set(0, -0.43, 0);
  leftThigh.add(leftShin);

  const leftFoot = new THREE.Bone();
  leftFoot.name = 'LeftFoot';
  leftFoot.position.set(0, -0.43, 0);
  leftShin.add(leftFoot);

  const rightThigh = new THREE.Bone();
  rightThigh.name = 'RightThigh';
  rightThigh.position.set(-0.1, -0.04, 0);
  hips.add(rightThigh);

  const rightShin = new THREE.Bone();
  rightShin.name = 'RightShin';
  rightShin.position.set(0, -0.43, 0);
  rightThigh.add(rightShin);

  const rightFoot = new THREE.Bone();
  rightFoot.name = 'RightFoot';
  rightFoot.position.set(0, -0.43, 0);
  rightShin.add(rightFoot);

  root.add(hips);

  const allBones = [
    hips,
    spine,
    chest,
    neck,
    head,
    leftUpperArm,
    leftForearm,
    leftHand,
    rightUpperArm,
    rightForearm,
    rightHand,
    leftThigh,
    leftShin,
    leftFoot,
    rightThigh,
    rightShin,
    rightFoot,
  ];
  const skeleton = new THREE.Skeleton(allBones);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // Pelvis + Denim Waist + Leather Belt
  const pelvisGeo = trackGeo(new THREE.CylinderGeometry(0.155, 0.165, 0.2, 14));
  pelvisGeo.scale(1.12, 1, 0.78);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvisMesh.position.y = 0.02;
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  const beltGeo = trackGeo(new THREE.CylinderGeometry(0.162, 0.162, 0.045, 14));
  beltGeo.scale(1.13, 1, 0.8);
  const beltMesh = new THREE.Mesh(beltGeo, beltMat);
  beltMesh.position.y = 0.095;
  hips.add(beltMesh);

  const buckleGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.042, 0.02));
  const buckleMesh = new THREE.Mesh(buckleGeo, buckleMat);
  buckleMesh.position.set(0, 0.095, 0.13);
  hips.add(buckleMesh);

  // Abdomen
  const waistGeo = trackGeo(new THREE.CylinderGeometry(0.175, 0.152, 0.22, 14));
  waistGeo.scale(1.08, 1, 0.76);
  const waistMesh = new THREE.Mesh(waistGeo, shirtMat);
  waistMesh.position.y = 0.08;
  waistMesh.castShadow = true;
  spine.add(waistMesh);

  // Chest
  const chestGeo = trackGeo(new THREE.CylinderGeometry(0.205, 0.172, 0.28, 16));
  chestGeo.scale(1.16, 1, 0.78);
  const chestMesh = new THREE.Mesh(chestGeo, shirtMat);
  chestMesh.position.y = 0.09;
  chestMesh.castShadow = true;
  chest.add(chestMesh);

  // Neck
  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.068, 0.12, 12));
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.y = 0.04;
  neck.add(neckMesh);

  // Head Group
  const headMeshGroup = new THREE.Group();
  head.add(headMeshGroup);

  const craniumGeo = trackGeo(new THREE.SphereGeometry(0.118, 18, 16));
  craniumGeo.scale(0.92, 1.08, 1.0);
  craniumGeo.rotateY(-Math.PI / 2);
  const craniumMesh = new THREE.Mesh(craniumGeo, headMat);
  craniumMesh.position.y = 0.11;
  craniumMesh.castShadow = true;
  headMeshGroup.add(craniumMesh);

  const jawGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.058, 0.09, 12));
  jawGeo.scale(0.94, 1, 1.04);
  const jawMesh = new THREE.Mesh(jawGeo, skinMat);
  jawMesh.position.set(0, 0.038, 0.014);
  headMeshGroup.add(jawMesh);

  const noseGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.042, 0.034));
  const noseMesh = new THREE.Mesh(noseGeo, skinMat);
  noseMesh.position.set(0, 0.105, 0.112);
  noseMesh.rotation.x = -0.2;
  headMeshGroup.add(noseMesh);

  const earGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.042, 0.026));
  [-0.108, 0.108].forEach((ex) => {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(ex, 0.105, -0.005);
    headMeshGroup.add(ear);
  });

  const hairCapGeo = trackGeo(
    new THREE.SphereGeometry(0.122, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)
  );
  hairCapGeo.scale(0.92, 1.06, 1.0);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.116, -0.006);
  hairCap.rotation.x = -0.18;
  headMeshGroup.add(hairCap);

  const capGroup = new THREE.Group();
  const capDomeGeo = trackGeo(
    new THREE.SphereGeometry(0.127, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)
  );
  capDomeGeo.scale(0.94, 0.98, 1.03);
  const capDome = new THREE.Mesh(capDomeGeo, capMat);
  capDome.position.set(0, 0.125, -0.004);
  const capBrimGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.015, 0.11));
  const capBrim = new THREE.Mesh(capBrimGeo, capMat);
  capBrim.position.set(0, 0.135, -0.13);
  capBrim.rotation.x = 0.18;
  capGroup.add(capDome, capBrim);
  headMeshGroup.add(capGroup);

  const sunglassesGroup = new THREE.Group();
  const lensGeo = trackGeo(new THREE.BoxGeometry(0.046, 0.026, 0.014));
  const bridgeGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.008, 0.012));
  const leftLens = new THREE.Mesh(lensGeo, glassesMat);
  leftLens.position.set(0.036, 0.124, 0.116);
  const rightLens = new THREE.Mesh(lensGeo, glassesMat);
  rightLens.position.set(-0.036, 0.124, 0.116);
  const bridge = new THREE.Mesh(bridgeGeo, glassesMat);
  bridge.position.set(0, 0.127, 0.118);
  sunglassesGroup.add(leftLens, rightLens, bridge);
  headMeshGroup.add(sunglassesGroup);

  // Arms & Hands
  const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.068, 12, 10));
  const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.048, 0.27, 12));
  const sleeveGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.064, 0.16, 12));
  const elbowGeo = trackGeo(new THREE.SphereGeometry(0.047, 10, 8));
  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.038, 0.25, 12));
  const handGeo = trackGeo(new THREE.BoxGeometry(0.046, 0.085, 0.065));

  const sleeveMeshes: THREE.Mesh[] = [];

  const attachArm = (
    upperBone: THREE.Bone,
    foreBone: THREE.Bone,
    handBone: THREE.Bone,
    mat: THREE.Material
  ) => {
    const sh = new THREE.Mesh(shoulderGeo, mat);
    sh.castShadow = true;
    const ua = new THREE.Mesh(upperArmGeo, mat);
    ua.position.y = -0.14;
    ua.castShadow = true;
    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.position.y = -0.06;
    sleeve.castShadow = true;
    sleeveMeshes.push(sleeve);

    const el = new THREE.Mesh(elbowGeo, mat);
    const fa = new THREE.Mesh(forearmGeo, mat);
    fa.position.y = -0.13;
    fa.castShadow = true;
    const hd = new THREE.Mesh(handGeo, mat);
    hd.position.y = -0.025;
    hd.castShadow = true;

    upperBone.add(sh, ua, sleeve);
    foreBone.add(el, fa);
    handBone.add(hd);
  };

  attachArm(leftUpperArm, leftForearm, leftHand, skinMat);
  attachArm(rightUpperArm, rightForearm, rightHand, rightArmMat);

  // Attach Composite 3D Weapon Rig directly to RightHand bone socket
  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(0, -0.045, 0.02);
  // Rotate +PI/2 around X so weapon barrel (+Z) points down along RightHand (-Y -> +Z when arm aimed forward)
  weaponSocket.rotation.x = Math.PI / 2;
  rightHand.add(weaponSocket);

  const weaponRig = createWeaponVisualRig();
  disposables.push(weaponRig);
  weaponSocket.add(weaponRig.root);

  // Legs
  const thighGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.072, 0.42, 12));
  const kneeGeo = trackGeo(new THREE.SphereGeometry(0.068, 10, 8));
  const shinGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.052, 0.42, 12));
  const shoeGeo = trackGeo(new THREE.BoxGeometry(0.105, 0.085, 0.24));

  const shinMeshes: THREE.Mesh[] = [];

  const attachLeg = (
    thighBone: THREE.Bone,
    shinBone: THREE.Bone,
    footBone: THREE.Bone
  ) => {
    const th = new THREE.Mesh(thighGeo, pantsMat);
    th.position.y = -0.21;
    th.castShadow = true;
    const kn = new THREE.Mesh(kneeGeo, pantsMat);
    const sh = new THREE.Mesh(shinGeo, pantsMat);
    sh.position.y = -0.21;
    sh.castShadow = true;
    shinMeshes.push(sh);
    const ft = new THREE.Mesh(shoeGeo, shoeMat);
    ft.position.set(0, -0.025, 0.055);
    ft.castShadow = true;

    thighBone.add(th);
    shinBone.add(kn, sh);
    footBone.add(ft);
  };

  attachLeg(leftThigh, leftShin, leftFoot);
  attachLeg(rightThigh, rightShin, rightFoot);

  // Contact shadow
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.15, 1.15));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
  });
  disposables.push(shadowMat);
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  // 1. Base AnimationMixer (full-body locomotion & vehicle transitions)
  const mixer = new THREE.AnimationMixer(root);
  const actions = {} as Record<CharacterBaseAnimState, THREE.AnimationAction>;
  (Object.keys(SHARED_BASE_CLIPS) as CharacterBaseAnimState[]).forEach((state) => {
    const action = mixer.clipAction(SHARED_BASE_CLIPS[state]);
    if (
      state === 'jump' ||
      state === 'land' ||
      state === 'enterVehicle' ||
      state === 'exitVehicle'
    ) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions[state] = action;
  });

  // 2. Upper-Body Weapon AnimationMixer (Chest, Arms, Hands overlay)
  const upperMixer = new THREE.AnimationMixer(root);
  const upperActions = {} as Record<Exclude<WeaponUpperAnimState, 'none'>, THREE.AnimationAction>;
  (Object.keys(SHARED_UPPER_CLIPS) as Exclude<WeaponUpperAnimState, 'none'>[]).forEach((state) => {
    const action = upperMixer.clipAction(SHARED_UPPER_CLIPS[state]);
    if (
      state === 'drawWeapon' ||
      state === 'holsterWeapon' ||
      state === 'pistolShoot' ||
      state === 'rifleShoot' ||
      state === 'shotgunShoot' ||
      state === 'meleeSlash' ||
      state === 'recoil' ||
      state === 'reloadPistol' ||
      state === 'reloadRifle' ||
      state === 'reloadShotgun'
    ) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    upperActions[state] = action;
  });

  let activeBaseState: CharacterBaseAnimState = 'idle';
  actions.idle.play();

  let activeUpperState: WeaponUpperAnimState = 'none';
  let currentWeapon: WeaponId = 'unarmed';
  let currentIsAiming = false;
  let currentAimPitch = 0;
  let currentIsFirstPerson = false;
  let recoilKick = 0;

  const setOutfit = (outfit: CharacterOutfitId) => {
    if (outfit === 'grove_classic') {
      shirtMat.map = textures.tankTopMap;
      pantsMat.map = textures.denimMap;
      rightArmMat.map = textures.skinMap;
      sleeveMeshes.forEach((m) => (m.visible = false));
      shinMeshes.forEach((m) => (m.material = pantsMat));
      capGroup.visible = false;
      sunglassesGroup.visible = false;
    } else if (outfit === 'coastal_aloha') {
      shirtMat.map = textures.alohaShirtMap;
      pantsMat.map = textures.khakiMap;
      rightArmMat.map = textures.skinTattooMap;
      sleeveMeshes.forEach((m) => (m.visible = true));
      shinMeshes.forEach((m) => (m.material = skinMat));
      capGroup.visible = true;
      sunglassesGroup.visible = false;
    } else {
      shirtMat.map = textures.oliveShirtMap;
      pantsMat.map = textures.charcoalPantsMap;
      rightArmMat.map = textures.skinMap;
      sleeveMeshes.forEach((m) => (m.visible = true));
      shinMeshes.forEach((m) => (m.material = pantsMat));
      capGroup.visible = true;
      sunglassesGroup.visible = true;
    }
    shirtMat.needsUpdate = true;
    pantsMat.needsUpdate = true;
    rightArmMat.needsUpdate = true;
  };

  setOutfit(initialOutfit);

  const setFirstPersonView = (isFirstPerson: boolean) => {
    currentIsFirstPerson = isFirstPerson;
    headMeshGroup.visible = !isFirstPerson;
    chestMesh.visible = !isFirstPerson;
    waistMesh.visible = !isFirstPerson;
    neckMesh.visible = !isFirstPerson;
    pelvisMesh.visible = !isFirstPerson;
    beltMesh.visible = !isFirstPerson;
    buckleMesh.visible = !isFirstPerson;
  };

  const setScopeView = (scoped: boolean) => {
    weaponSocket.visible = !scoped;
    leftUpperArm.visible = !scoped;
    rightUpperArm.visible = !scoped;
    if (scoped) {
      setFirstPersonView(true);
    }
  };

  const setDetailLevel = (lod: 'high' | 'low') => {
    const cast = lod === 'high';
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj !== contactShadow) {
        obj.castShadow = cast;
      }
    });
  };

  const transitionTo = (nextState: CharacterBaseAnimState, fadeSec = 0.16) => {
    if (nextState === activeBaseState) return;
    const prevAction = actions[activeBaseState];
    const nextAction = actions[nextState];
    nextAction.reset();
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);
    nextAction.play();
    prevAction.crossFadeTo(nextAction, fadeSec, false);
    activeBaseState = nextState;
  };

  const transitionUpperTo = (nextState: WeaponUpperAnimState, fadeSec = 0.12) => {
    if (nextState === 'none') {
      if (activeUpperState !== 'none') {
        upperActions[activeUpperState].fadeOut(fadeSec);
        activeUpperState = 'none';
      }
      return;
    }
    const nextAction = upperActions[nextState];
    if (activeUpperState === 'none') {
      nextAction.reset();
      nextAction.setEffectiveTimeScale(1);
      nextAction.setEffectiveWeight(1);
      nextAction.fadeIn(fadeSec).play();
    } else if (nextState !== activeUpperState || nextAction.loop === THREE.LoopOnce) {
      const prevAction = upperActions[activeUpperState];
      nextAction.reset();
      nextAction.setEffectiveTimeScale(1);
      nextAction.setEffectiveWeight(1);
      nextAction.play();
      if (prevAction !== nextAction) {
        prevAction.crossFadeTo(nextAction, fadeSec, false);
      }
    }
    activeUpperState = nextState;
  };

  const setWeaponState = (
    weapon: WeaponId,
    isAiming: boolean,
    aimPitch: number,
    isFirstPerson: boolean
  ) => {
    if (currentWeapon !== weapon) {
      currentWeapon = weapon;
      weaponRig.setActiveWeapon(weapon);
    }
    currentIsAiming = isAiming;
    currentAimPitch = aimPitch;
    currentIsFirstPerson = isFirstPerson;
  };

  const addRecoilKick = (amount: number) => {
    recoilKick = Math.min(0.42, recoilKick + amount);
  };

  const triggerMuzzleFlash = (scale = 1.0) => {
    weaponRig.triggerMuzzleFlash(scale);
  };

  const getWeaponMuzzleWorldPosition = (weapon: WeaponId, out: THREE.Vector3) => {
    return weaponRig.getMuzzleWorldPosition(weapon, out);
  };

  const update = (dt: number, turnRate = 0) => {
    mixer.update(dt);
    if (activeUpperState !== 'none') {
      upperMixer.update(dt);
    }

    recoilKick = THREE.MathUtils.damp(recoilKick, 0, 18, dt);
    weaponRig.setRecoilOffset(recoilKick);
    weaponRig.updateMuzzleFlash(dt);

    // Subtle procedural torso bank & head turn anticipation on top of blended clip
    const targetRoll = THREE.MathUtils.clamp(-turnRate * 0.06, -0.14, 0.14);
    spine.rotation.z = THREE.MathUtils.damp(spine.rotation.z, targetRoll, 10, dt);
    head.rotation.y = THREE.MathUtils.damp(
      head.rotation.y,
      THREE.MathUtils.clamp(turnRate * 0.12, -0.35, 0.35),
      10,
      dt
    );

    // Aim pitch tracking + First-Person sight alignment (keeping weapon anchored to RightHand)
    if (currentWeapon !== 'unarmed' && activeBaseState !== 'sitDrive' && activeBaseState !== 'enterVehicle') {
      const pitchOffset = THREE.MathUtils.clamp(currentAimPitch, -0.95, 0.95);
      if (currentIsFirstPerson) {
        // Frame arms + weapon neatly in front of camera eyes; center horizontally when ADS aiming
        const aimLift = currentIsAiming ? -0.16 : -0.06;
        rightUpperArm.rotation.x += pitchOffset * 0.85 + aimLift;
        rightUpperArm.rotation.y += currentIsAiming ? 0.22 : 0.08;
        leftUpperArm.rotation.x += pitchOffset * 0.85 + aimLift;
        weaponSocket.position.set(
          currentIsAiming ? 0.045 : 0.01,
          -0.045,
          currentIsAiming ? 0.035 : 0.02
        );
      } else {
        weaponSocket.position.set(0, -0.045, 0.02);
        if (currentIsAiming || activeUpperState.includes('Shoot') || activeUpperState === 'recoil') {
          chest.rotation.x += pitchOffset * 0.35;
          rightUpperArm.rotation.x += pitchOffset * 0.65;
          leftUpperArm.rotation.x += pitchOffset * 0.65;
        }
      }
      rightUpperArm.rotation.x -= recoilKick * 0.9;
    }
  };

  const getEyeWorldPosition = (out: THREE.Vector3) => {
    head.getWorldPosition(out);
    out.y += 0.11;
    return out;
  };

  return {
    root,
    skeleton,
    bones: {
      hips,
      spine,
      chest,
      neck,
      head,
      leftUpperArm,
      leftForearm,
      leftHand,
      rightUpperArm,
      rightForearm,
      rightHand,
      leftThigh,
      leftShin,
      leftFoot,
      rightThigh,
      rightShin,
      rightFoot,
    },
    mixer,
    upperMixer,
    actions,
    upperActions,
    weaponRig,
    headMeshGroup,
    setOutfit,
    setFirstPersonView,
    setScopeView,
    setDetailLevel,
    transitionTo,
    transitionUpperTo,
    setWeaponState,
    addRecoilKick,
    triggerMuzzleFlash,
    getWeaponMuzzleWorldPosition,
    update,
    getEyeWorldPosition,
    dispose: () => {
      mixer.stopAllAction();
      upperMixer.stopAllAction();
      disposables.forEach((d) => d.dispose());
    },
  };
}
