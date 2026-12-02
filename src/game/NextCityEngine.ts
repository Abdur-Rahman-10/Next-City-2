import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CITY_PLAYABLE_BOUND,
  getDistrictAt,
  getTerrainHeightAt,
} from '../../shared/cityMap';
import {
  AirDropPhase,
  AirplaneState,
  BotAiProfile,
  BrMatchMode,
  BrMatchPhase,
  MAX_HEALTH,
  WAITING_AREA_CENTER,
  WAITING_AREA_DURATION_SEC,
  WAITING_AREA_HALF_EXTENT,
} from '../../shared/brProtocol';
import {
  computeAirplaneFlightRoute,
  createSeededRng,
  deriveSubSeed,
} from '../../shared/brMath';
import {
  AuthoritativePlayerState,
  MultiplayerClient,
  MultiplayerSnapshotEvent,
  RemoteCombatEvent,
} from '../network/multiplayerClient';
import {
  ANDROID_DEVICE_TARGETS,
  GRAPHICS_PROFILES,
  GraphicsApiBackend,
  GraphicsProfileId,
  LiveTelemetrySnapshot,
  MultiplayerLoad,
  ResolutionScaleMode,
  TargetFpsCap,
} from '../spec/androidSpec';
import { soundEngine } from './audio';
import { CharacterOutfitId } from './characterTextures';
import {
  loadPcControls,
  matchesAction,
  PcControlSettings,
  savePcControls,
} from './controls';
import {
  createPatrolInterceptor,
  createPolicePursuitUnit,
  createStreetSupercar,
  createTelemetryBeacon,
  PatrolVehicleRig,
  PolicePursuitRig,
} from './models';
import {
  CharacterBaseAnimState,
  CharacterRig,
  createPlayableCharacter,
  WeaponUpperAnimState,
} from './playerCharacter';
import { createProceduralTextures } from './textures';
import {
  CombatTargetRig,
  createCombatTargetRig,
  EquippedWeaponId,
  MAX_CARRIED_WEAPONS,
  resolveWeaponPickupDecision,
  WEAPON_SLOT_ORDER,
  WEAPON_SPECS,
  WeaponHudState,
  WeaponId,
} from './weapons';
import {
  buildExpandedCityWorld,
  DoorAgent,
  InteriorZone,
  SpatialGrid,
  WalkableSurface,
  WorldColliderBox,
} from './worldBuilder';
import {
  ENVIRONMENT_LIGHTING,
  MISSION_ROTATION,
  MissionDef,
  PickupKind,
  SERVICE_LANDMARKS,
  ServiceLandmarkDef,
  TimeOfDayPreset,
  VEHICLE_RESPRAY_COLORS,
  WeatherMode,
} from './worldSystems';

export type GamePhase = 'title' | 'playing' | 'paused';
export type CameraMode = 'chase' | 'orbit' | 'aerial';
export type CharacterCameraMode = 'third_person' | 'first_person';
export type PlayerControlMode = 'character' | 'vehicle';

export interface EngineSettings {
  profile: GraphicsProfileId;
  fpsCap: TargetFpsCap;
  multiplayerLoad: MultiplayerLoad;
  apiBackend: GraphicsApiBackend;
  resolutionScale: ResolutionScaleMode;
  deviceTargetId: string;
  showPartitionGrid: boolean;
  cameraMode: CameraMode;
  characterCameraMode: CharacterCameraMode;
  outfit: CharacterOutfitId;
}

export interface VirtualTouchInput {
  moveX: number; // -1..1
  moveY: number; // -1..1 (+1 forward)
  sprint: boolean;
  crouch: boolean;
}

interface BeaconItem {
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  respawnTimer: number;
}

interface BoostPadItem {
  x: number;
  z: number;
  mesh: THREE.Mesh;
}

interface TrafficAgent {
  axis: 'x' | 'z';
  laneCoord: number;
  pos: number;
  speed: number;
  dir: 1 | -1;
  isDrone: boolean;
  altitude: number;
  hp: number;
  respawnTimer: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface BulletTracer {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface CombatTargetItem {
  rig: CombatTargetRig;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  hitFlashTimer: number;
  wobbleVel: number;
}

interface AmmoCrateItem {
  mesh: THREE.Group;
  x: number;
  z: number;
  cooldownTimer: number;
}

export interface WeaponAmmoStore {
  mag: number;
  reserve: number;
}

interface DriveableVehicleInstance {
  id: string;
  name: string;
  rig: PatrolVehicleRig;
  pos: THREE.Vector3;
  spawnPos: THREE.Vector3;
  spawnYaw: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  boostSpeed: number;
  accel: number;
  hp: number;
  fuel: number;
  colorIdx: number;
  hitFlashTimer: number;
}

interface PoliceOfficerDismount {
  rig: CharacterRig;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  alive: boolean;
  fireCooldown: number;
  patrolAngle: number;
}

interface PoliceUnitAgent {
  rig: PolicePursuitRig;
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  state: 'idle' | 'pursuing' | 'stopped_dismounted' | 'wrecked';
  hasExited: boolean;
  fireActive: boolean;
  hp: number;
  attackCooldown: number;
  wreckSmokeTimer: number;
  officers: PoliceOfficerDismount[];
}

interface WorldLootItem {
  id: string;
  label: string;
  category: 'gear' | 'consumable' | 'ammo' | 'weapon';
  kind: PickupKind;
  weaponId?: EquippedWeaponId;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  amount: number;
  ttl: number; // -1 = permanent floor spawn
}

interface GlooWallBarrier {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  ttl: number;
  colliders: WorldColliderBox[];
}

interface ActiveGrenade {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuseSec: number;
}

interface EnemyBotAgent {
  id: string;
  teamId: string;
  isTeammate: boolean;
  aiProfile: BotAiProfile;
  airPhase: AirDropPhase;
  rig: CharacterRig;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  patrolCenterX: number;
  patrolCenterZ: number;
  patrolAngle: number;
  waitTargetX: number;
  waitTargetZ: number;
  waitPauseTimer: number;
  fireCooldown: number;
  weapon: EquippedWeaponId;
}

interface RemotePlayerVisual {
  rig: CharacterRig;
  outfit: CharacterOutfitId;
  targetPos: THREE.Vector3;
  targetYaw: number;
  aimPitch: number;
  baseAnimState: CharacterBaseAnimState;
  weaponUpperAnim: WeaponUpperAnimState;
  weaponId: WeaponId;
  aiming: boolean;
}

export { MAX_CARRIED_WEAPONS, resolveWeaponPickupDecision };

const SAFE_ZONE_PHASES = [
  { waitSec: 32, shrinkSec: 22, targetRadius: 1020, dps: 2 },
  { waitSec: 28, shrinkSec: 20, targetRadius: 640, dps: 4 },
  { waitSec: 24, shrinkSec: 18, targetRadius: 360, dps: 7 },
  { waitSec: 20, shrinkSec: 16, targetRadius: 170, dps: 12 },
  { waitSec: 16, shrinkSec: 14, targetRadius: 65, dps: 18 },
  { waitSec: 14, shrinkSec: 12, targetRadius: 24, dps: 25 },
];

// Pre-allocated scratch math helpers (Zero GC in tick)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _muzzlePos = new THREE.Vector3();
const _aimPoint = new THREE.Vector3();
const _shotDir = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class NextCityEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private maxAniso: number;

  private phase: GamePhase = 'title';
  private modalOpen = false;
  private settings: EngineSettings;
  private pcControls: PcControlSettings;
  private onTelemetry: (snapshot: LiveTelemetrySnapshot) => void;
  private onBeaconEvent?: (collected: number, total: number) => void;
  private onMultiplayerEvent?: (snap: MultiplayerSnapshotEvent) => void;

  private frameId = 0;
  private destroyed = false;
  private lastTimeMs = performance.now();
  private elapsedTime = 0;
  private lastCapRenderMs = 0;

  // Input & Pointer Lock state
  private heldKeys = new Set<string>();
  private justPressedSpace = false;
  private justPressedInteract = false;
  private isPointerLocked = false;
  private virtualTouch: VirtualTouchInput = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    crouch: false,
  };
  private isPointerLooking = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Player Mode & Vehicle Enter/Exit State Machine
  private controlMode: PlayerControlMode = 'character';
  private transitionTimer = 0;
  private transitionDuration = 0;
  private transitionType: 'none' | 'entering' | 'exiting' = 'none';
  private exitStartPos = new THREE.Vector3();
  private exitTargetPos = new THREE.Vector3();
  private exitDoorAmount = 0;

  // Character kinematics & smoothed camera state (0 yaw = looking North -Z, character faces North = PI)
  private characterRig: CharacterRig;
  private charPos = new THREE.Vector3(3.8, 0.16, 22);
  private charVel = new THREE.Vector3(0, 0, 0);
  private charYaw = Math.PI;
  private camYaw = 0;
  private camPitch = 0.16;
  private smoothCamYaw = 0;
  private smoothCamPitch = 0.16;
  private isGrounded = true;
  private isCrouching = false;
  private isProne = false;
  private landTimer = 0;
  private footstepTimer = 0;
  private currentBaseAnim: CharacterBaseAnimState = 'pistolIdle';
  private currentUpperAnim: WeaponUpperAnimState = 'pistolIdle';

  // Indoor / Outdoor acoustic & visual state
  private isIndoors = false;
  private interiorBuildingName: string | null = null;
  private interiorZones: InteriorZone[] = [];

  // Battle Royale Match Flow, Survival, Gear (Lv 0-3), Economy & Wanted Level
  private matchMode: BrMatchMode = 'squad';
  private matchPhase: BrMatchPhase = 'lobby';
  private matchSeed = 133742;
  private fillAiTeammates = true;
  private waitingRemainingSec = WAITING_AREA_DURATION_SEC;
  private airDropPhase: AirDropPhase = 'lobby';
  private airplaneState: AirplaneState | null = null;
  private squadShowcaseRigs: { rig: CharacterRig; outfit: CharacterOutfitId; offsetX: number; offsetZ: number; yaw: number }[] = [];

  private health = MAX_HEALTH;
  private maxHealth = MAX_HEALTH;
  private bandages = 2;
  private juices = 1;
  private mushrooms = 0;
  private coconuts = 0;
  private activeHotTimerSec = 0;
  private helmetLevel: 0 | 1 | 2 | 3 = 1;
  private helmetHp = 60;
  private maxHelmetHp = 60;
  private armorLevel: 0 | 1 | 2 | 3 = 1;
  private armor = 65;
  private maxArmor = 100;
  private backpackLevel: 0 | 1 | 2 | 3 = 1;
  private stamina = 100;
  private sprintExhausted = false;
  private medkits = 2;
  private glooWallsCount = 2;
  private grenadesCount = 2;
  private walletCash = 500;
  private wantedStars = 0;
  private crimeHeat = 0;
  private wantedCooldownSec = 0;
  private activeBannerToast: string | null = null;
  private bannerToastTimer = 0;

  // Match State, Safe Zone & Map Ping
  private matchTimerSec = 0;
  private matchOutcome: 'active' | 'victory' | 'eliminated' = 'active';
  private kills = 0;
  private safeZonePhase = 0;
  private safeZoneCenterX = 0;
  private safeZoneCenterZ = 0;
  private safeZoneRadius = 1500;
  private safeZoneStartCenterX = 0;
  private safeZoneStartCenterZ = 0;
  private safeZoneStartRadius = 1500;
  private safeZoneNextCenterX = 40;
  private safeZoneNextCenterZ = -35;
  private safeZoneNextRadius = 1020;
  private safeZoneTimerSec = SAFE_ZONE_PHASES[0].waitSec;
  private safeZoneShrinking = false;
  private safeZoneDamageAccum = 0;
  private stormCylinderMesh!: THREE.Mesh;
  private mapPing: { x: number; z: number } | null = null;
  private mapPingMesh!: THREE.Group;

  // Weapon & Combat State (Strict Max 3 Carried Weapons + Ammo Store)
  private carriedWeapons: EquippedWeaponId[] = ['pistol', 'melee'];
  private activeWeapon: WeaponId = 'pistol';
  private lastSelectedWeapon: EquippedWeaponId = 'pistol';
  private holstered = false;
  private ammoInventory: Record<EquippedWeaponId, WeaponAmmoStore> = {
    pistol: { mag: WEAPON_SPECS.pistol.magSize, reserve: 60 },
    revolver: { mag: WEAPON_SPECS.revolver.magSize, reserve: 36 },
    rifle: { mag: WEAPON_SPECS.rifle.magSize, reserve: 150 },
    smg: { mag: WEAPON_SPECS.smg.magSize, reserve: 160 },
    shotgun: { mag: WEAPON_SPECS.shotgun.magSize, reserve: 40 },
    sniper: { mag: WEAPON_SPECS.sniper.magSize, reserve: 25 },
    melee: { mag: 1, reserve: 0 },
  };
  private rmbAiming = false;
  private touchAiming = false;
  private scopeForcedToggle = false;
  private isSniperScoped = false;
  private lmbFiring = false;
  private touchFiring = false;
  private justPressedFire = false;
  private justPressedMelee = false;
  private fireCooldown = 0;
  private reloadTimer = 0;
  private shootAnimTimer = 0;
  private meleeAnimTimer = 0;
  private drawHolsterTimer = 0;
  private recoilAnimTimer = 0;
  private crosshairSpread = 0.25;
  private hitMarkerTimer = 0;
  private hitMarkerKill = false;
  private hitMarkerHeadshot = false;
  private targetsDestroyed = 0;
  private lastThirdPersonDist = 3.85;

  // Gloo Walls, Frag Grenades, Enemy Bots & Loot
  private glooWalls: GlooWallBarrier[] = [];
  private activeGrenades: ActiveGrenade[] = [];
  private enemyBots: EnemyBotAgent[] = [];
  private worldLoot: WorldLootItem[] = [];

  // Vehicles
  private vehicles: DriveableVehicleInstance[] = [];
  private activeVehicleIdx = 0;
  private headlightsOn = true;
  private boostTimer = 0;
  private boostCooldown = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private beaconsCollected = 0;

  // Police Pursuit AI, Environment & Missions
  private policeUnits: PoliceUnitAgent[] = [];
  private timeOfDay: TimeOfDayPreset = 'day';
  private weatherMode: WeatherMode = 'clear';
  private rainInstanced!: THREE.InstancedMesh;
  private rainDrops: { x: number; y: number; z: number; speed: number }[] = [];
  private facadeMatRef!: THREE.MeshStandardMaterial;
  private roadMats: THREE.MeshStandardMaterial[] = [];
  private missionIndex = 0;
  private activeMission: MissionDef | null = null;
  private missionCompletedCount = 0;
  private missionBeaconMesh!: THREE.Group;

  // Scene objects & spatial structures
  private envRT: THREE.WebGLRenderTarget | null = null;
  private textures: ReturnType<typeof createProceduralTextures>;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private partitionGridMesh!: THREE.Mesh;

  private colliders: WorldColliderBox[] = [];
  private colliderGrid!: SpatialGrid<WorldColliderBox>;
  private walkableSurfaces: WalkableSurface[] = [];
  private doors: DoorAgent[] = [];
  private lodObjects: THREE.LOD[] = [];
  private cullableGroups: { group: THREE.Group; cx: number; cz: number }[] = [];
  private buildingMeshesForRay: THREE.Object3D[] = [];
  private camRaycaster = new THREE.Raycaster();
  private shotRaycaster = new THREE.Raycaster();
  private beacons: BeaconItem[] = [];
  private boostPads: BoostPadItem[] = [];
  private combatTargets: CombatTargetItem[] = [];
  private targetHitMeshes: THREE.Object3D[] = [];
  private ammoCrates: AmmoCrateItem[] = [];
  private tracers: BulletTracer[] = [];
  private tracerGeo!: THREE.CylinderGeometry;
  private tracerMat!: THREE.MeshBasicMaterial;
  private trafficAgents: TrafficAgent[] = [];
  private trafficInstanced!: THREE.InstancedMesh;
  private droneInstanced!: THREE.InstancedMesh;
  private treeCanopyInstanced!: THREE.InstancedMesh;
  private treeTrunkInstanced!: THREE.InstancedMesh;
  private baseTreeCount = 0;
  private grassInstanced!: THREE.InstancedMesh;
  private baseGrassCount = 0;
  private bushInstanced!: THREE.InstancedMesh;
  private baseBushCount = 0;
  private sparkPool: SparkParticle[] = [];
  private sparkInstanced!: THREE.InstancedMesh;
  private firePool: SparkParticle[] = [];
  private fireInstanced!: THREE.InstancedMesh;
  private smokePool: SparkParticle[] = [];
  private smokeInstanced!: THREE.InstancedMesh;

  private trackedGeos: THREE.BufferGeometry[] = [];
  private trackedMats: THREE.Material[] = [];

  // Real Multiplayer Client & Remote Players
  public readonly multiplayer: MultiplayerClient;
  private remoteVisuals = new Map<string, RemotePlayerVisual>();
  private mpSendAccumulator = 0;

  // Rolling performance telemetry
  private frameWindow: number[] = [];
  private spikeCount = 0;
  private totalSamples = 0;
  private telemetryEmitTimer = 0;
  private adaptiveScale = 1.0;
  private adaptiveCooldown = 0;
  private manualOrbitOverride = false;

  constructor(
    container: HTMLElement,
    initialSettings: EngineSettings,
    onTelemetry: (snapshot: LiveTelemetrySnapshot) => void,
    onBeaconEvent?: (collected: number, total: number) => void,
    onMultiplayerEvent?: (snap: MultiplayerSnapshotEvent) => void
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.pcControls = loadPcControls();
    this.onTelemetry = onTelemetry;
    this.onBeaconEvent = onBeaconEvent;
    this.onMultiplayerEvent = onMultiplayerEvent;

    this.multiplayer = new MultiplayerClient(
      'Operator-01',
      initialSettings.outfit,
      (snap) => {
        this.syncRemotePlayers(snap.remotePlayers);
        this.onMultiplayerEvent?.(snap);
      },
      (selfAuth) => {
        if (this.controlMode === 'character' && this.transitionType === 'none') {
          const dx = selfAuth.x - this.charPos.x;
          const dz = selfAuth.z - this.charPos.z;
          const distSq = dx * dx + dz * dz;
          if (distSq > 4.0) {
            this.charPos.set(selfAuth.x, selfAuth.y, selfAuth.z);
          } else if (distSq > 0.12) {
            this.charPos.x = THREE.MathUtils.lerp(this.charPos.x, selfAuth.x, 0.25);
            this.charPos.z = THREE.MathUtils.lerp(this.charPos.z, selfAuth.z, 0.25);
          }
        }
      },
      (evt) => {
        this.handleRemoteCombatEvent(evt);
      }
    );

    // 1. Software WebGL detection
    this.isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer initialization
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 3. Scene, Camera & Horizon Fog (extended far plane for 2 km x 2 km map)
    this.scene = new THREE.Scene();
    const horizonHex = 0x6296c8;
    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.FogExp2(horizonHex, 0.0011);

    const aspect =
      (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(this.pcControls.thirdPersonFov, aspect, 0.14, 2200);
    this.camera.position.set(16, 8, 34);

    // 4. Studio Environment Map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // 5. OrbitControls (for Vehicle Orbit Mode only)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 160;
    this.controls.enabled = false;
    this.controls.addEventListener('start', () => {
      this.manualOrbitOverride = true;
    });

    // 6. Procedural Textures & 3.2 km x 3.2 km Expanded World
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(this.maxAniso);

    this.setupLighting();
    this.buildWorld();
    this.spawnVehiclesAcrossDistricts();
    this.spawnEnemyBots();

    // 7. Police Pursuit Units (seated officers inside cabin + single-exit dismount rigs)
    for (let i = 0; i < 3; i++) {
      const pRig = createPolicePursuitUnit(this.textures.contactShadowMap);
      pRig.group.visible = false;
      this.scene.add(pRig.group);

      const officers: PoliceOfficerDismount[] = [0, 1].map(() => {
        const oRig = createPlayableCharacter(this.maxAniso, this.textures.contactShadowMap, 'street_overshirt');
        oRig.root.visible = false;
        oRig.setWeaponState('pistol', false, 0, false);
        oRig.transitionTo('pistolIdle', 0.05);
        oRig.transitionUpperTo('pistolIdle', 0.05);
        this.scene.add(oRig.root);
        return {
          rig: oRig,
          pos: new THREE.Vector3(-46, 0, -46),
          yaw: 0,
          hp: 90,
          alive: false,
          fireCooldown: 1.2,
          patrolAngle: 0,
        };
      });

      this.policeUnits.push({
        rig: pRig,
        pos: new THREE.Vector3(-46, 0, -46),
        yaw: 0,
        speed: 0,
        state: 'idle',
        hasExited: false,
        fireActive: false,
        hp: 160,
        attackCooldown: 0,
        wreckSmokeTimer: 0,
        officers,
      });
    }

    // 8. Playable Character & 3D Lobby Squad Showcase Formation
    this.charPos.set(3.8, this.getGroundHeightAt(3.8, 22, 0.5), 22);
    this.charYaw = 0.25;
    this.characterRig = createPlayableCharacter(
      this.maxAniso,
      this.textures.contactShadowMap,
      this.settings.outfit
    );
    this.characterRig.root.position.copy(this.charPos);
    this.characterRig.root.rotation.y = this.charYaw;
    this.characterRig.setWeaponState(this.activeWeapon, false, 0, false);
    this.characterRig.transitionTo('pistolIdle', 0.05);
    this.characterRig.transitionUpperTo('pistolIdle', 0.05);
    this.scene.add(this.characterRig.root);

    const showcaseDefs: { outfit: CharacterOutfitId; offsetX: number; offsetZ: number; yaw: number; weapon: EquippedWeaponId }[] = [
      { outfit: 'coastal_aloha', offsetX: -1.45, offsetZ: -0.95, yaw: 0.12, weapon: 'rifle' },
      { outfit: 'street_overshirt', offsetX: 1.5, offsetZ: -1.1, yaw: -0.22, weapon: 'smg' },
      { outfit: 'grove_classic', offsetX: -2.75, offsetZ: -1.75, yaw: 0.35, weapon: 'sniper' },
    ];
    for (const sd of showcaseDefs) {
      const sRig = createPlayableCharacter(this.maxAniso, this.textures.contactShadowMap, sd.outfit);
      const sx = this.charPos.x + sd.offsetX;
      const sz = this.charPos.z + sd.offsetZ;
      sRig.root.position.set(sx, this.getGroundHeightAt(sx, sz, 0.5), sz);
      sRig.root.rotation.y = sd.yaw;
      sRig.setWeaponState(sd.weapon, false, 0, false);
      sRig.transitionTo('rifleIdle', 0.05);
      sRig.transitionUpperTo('rifleIdle', 0.05);
      this.scene.add(sRig.root);
      this.squadShowcaseRigs.push({
        rig: sRig,
        outfit: sd.outfit,
        offsetX: sd.offsetX,
        offsetZ: sd.offsetZ,
        yaw: sd.yaw,
      });
    }

    this.applyEnvironmentPreset();
    this.applySettings(this.settings);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xcbeafe, 0x334155, 1.05);
    this.hemiLight.position.set(0, 120, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff3db, 2.55);
    this.keyLight.position.set(76, 118, 52);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 110;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 300;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    this.rimLight.position.set(-70, 48, -65);
    this.scene.add(this.rimLight);
  }

  private buildWorld() {
    const built = buildExpandedCityWorld(
      this.scene,
      this.textures,
      this.isSoftwareGl,
      this.settings.showPartitionGrid,
      this.trackedGeos,
      this.trackedMats
    );
    this.colliders = built.colliders;
    this.colliderGrid = built.colliderGrid;
    this.walkableSurfaces = built.walkableSurfaces;
    this.interiorZones = built.interiorZones;
    this.doors = built.doors;
    this.buildingMeshesForRay = built.buildingMeshesForRay;
    this.cullableGroups = built.cullableGroups;
    this.lodObjects = built.lodObjects;
    this.facadeMatRef = built.facadeMatRef;
    this.roadMats = built.roadMats;
    this.partitionGridMesh = built.partitionGridMesh;
    this.treeTrunkInstanced = built.treeTrunkInstanced;
    this.treeCanopyInstanced = built.treeCanopyInstanced;
    this.baseTreeCount = built.baseTreeCount;
    this.grassInstanced = built.grassInstanced;
    this.baseGrassCount = built.baseGrassCount;
    this.bushInstanced = built.bushInstanced;
    this.baseBushCount = built.baseBushCount;

    // 1. Spawn Battle Royale Loot Inside Enterable Buildings & Key Plaza Spots
    const gearCycle: PickupKind[] = [
      'helmet_2',
      'vest_2',
      'backpack_2',
      'gloo_wall',
      'grenade',
      'medkit',
      'helmet_3',
      'vest_3',
      'backpack_3',
      'ammo',
    ];
    const weaponCycle: EquippedWeaponId[] = ['rifle', 'smg', 'shotgun', 'sniper', 'revolver'];

    built.lootSlots.forEach((slot, idx) => {
      if (slot.category === 'weapon') {
        const wid = weaponCycle[idx % weaponCycle.length];
        this.spawnWorldLootItem(slot.x, slot.y, slot.z, 'ammo', WEAPON_SPECS[wid].name, 'weapon', 1, -1, wid);
      } else {
        const kind = gearCycle[idx % gearCycle.length];
        this.spawnWorldLootItem(slot.x, slot.y, slot.z, kind, this.formatLootLabel(kind), this.lootCategoryOf(kind), 1, -1);
      }
    });

    // Immediate tactical starter loot beside spawn plaza & Atrium HQ entrance
    const starterSpots: [number, number, PickupKind][] = [
      [12, 18, 'gloo_wall'],
      [14, 15, 'grenade'],
      [9, 25, 'vest_2'],
      [-6, 18, 'helmet_2'],
      [15, 21, 'backpack_2'],
    ];
    starterSpots.forEach(([lx, lz, kind]) => {
      const ly = this.getGroundHeightAt(lx, lz, 0.5);
      this.spawnWorldLootItem(lx, ly, lz, kind, this.formatLootLabel(kind), this.lootCategoryOf(kind), 1, -1);
    });
    // Also place an immediate ground rifle right on the spawn sidewalk for fast weapon pickup/swap testing
    this.spawnWorldLootItem(
      6.2,
      this.getGroundHeightAt(6.2, 16, 0.5),
      16,
      'ammo',
      WEAPON_SPECS.rifle.name,
      'weapon',
      1,
      -1,
      'rifle'
    );

    // 2. Collectible Telemetry Beacons Distributed Across City, Villages & Mountain Foothills (16 total)
    const beaconCoords: [number, number][] = [
      [0, -14],
      [0, -120],
      [-540, -470],
      [540, -470],
      [0, -560],
      [-540, 520],
      [540, 520],
      [0, 205],
      [-540, 205],
      [540, 205],
      [80, 700],
      [-240, 0],
      [-360, -1140], // Northbrook Village
      [-1180, -150], // Westvale Village
      [1180, 180], // Suncrest Village
      [460, -1120], // Golden Farmlands
    ];
    beaconCoords.forEach(([bx, bz]) => {
      const by = this.getGroundHeightAt(bx, bz, 3.0);
      const rig = createTelemetryBeacon(
        this.textures.contactShadowMap,
        this.trackedGeos,
        this.trackedMats
      );
      rig.group.position.set(bx, by, bz);
      this.scene.add(rig.group);
      this.beacons.push({
        ...rig,
        x: bx,
        y: by,
        z: bz,
        collected: false,
        respawnTimer: 0,
      });
    });

    // 3. Tactical Combat Target Drones (Downtown Shooting Range + Military Base)
    const targetCoords: [number, number][] = [
      [11, 14],
      [16, 10],
      [21, 16],
      [13, 30],
      [-10, 6],
      [12, -8],
      [-12, -8],
      [0, -520],
      [-24, -520],
      [24, -520],
    ];
    targetCoords.forEach(([tx, tz], idx) => {
      const ty = this.getGroundHeightAt(tx, tz, 1.0);
      const rig = createCombatTargetRig(this.textures.contactShadowMap);
      rig.group.position.set(tx, ty, tz);
      rig.group.rotation.y = Math.atan2(3.8 - tx, 22 - tz);
      this.scene.add(rig.group);
      const item: CombatTargetItem = {
        rig,
        x: tx,
        y: ty,
        z: tz,
        hp: 100,
        maxHp: 100,
        alive: true,
        respawnTimer: 0,
        hitFlashTimer: 0,
        wobbleVel: 0,
      };
      rig.hitMeshes.forEach((m) => {
        m.userData.targetIdx = idx;
        this.targetHitMeshes.push(m);
      });
      this.combatTargets.push(item);
    });

    // 4. Tactical Ammo Supply Crates
    const crateGeo = new THREE.BoxGeometry(0.85, 0.55, 0.65);
    const crateTrimGeo = new THREE.BoxGeometry(0.9, 0.1, 0.7);
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.35 });
    const crateGlowMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.15,
    });
    this.trackedGeos.push(crateGeo, crateTrimGeo);
    this.trackedMats.push(crateMat, crateGlowMat);

    const crateCoords: [number, number][] = [
      [7.5, 22],
      [18, 22],
      [-10, 22],
      [0, -4],
      [0, -545],
      [520, 495],
      [-520, -490],
      [-520, 520],
    ];
    crateCoords.forEach(([cx, cz]) => {
      const cy = this.getGroundHeightAt(cx, cz, 1.0);
      const grp = new THREE.Group();
      const body = new THREE.Mesh(crateGeo, crateMat);
      body.position.y = 0.275;
      body.castShadow = true;
      const band = new THREE.Mesh(crateTrimGeo, crateGlowMat);
      band.position.y = 0.45;
      grp.add(body, band);
      grp.position.set(cx, cy, cz);
      this.scene.add(grp);
      this.ammoCrates.push({ mesh: grp, x: cx, z: cz, cooldownTimer: 0 });
    });

    // 5. Bullet Tracer Shared Geometry & Material
    this.tracerGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
    this.tracerGeo.rotateX(Math.PI / 2);
    this.tracerMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.trackedGeos.push(this.tracerGeo);
    this.trackedMats.push(this.tracerMat);

    // 6. Highway Boost Pads across the 2 km Network
    const padGeo = new THREE.BoxGeometry(5.8, 0.08, 7.8);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.6,
    });
    this.trackedGeos.push(padGeo);
    this.trackedMats.push(padMat);
    const padLocs: [number, number][] = [
      [0, -80],
      [0, 120],
      [0, 320],
      [-240, 0],
      [240, 0],
      [-540, 0],
      [540, 0],
      [0, -380],
    ];
    padLocs.forEach(([px, pz]) => {
      const m = new THREE.Mesh(padGeo, padMat);
      m.position.set(px, 0.05, pz);
      this.scene.add(m);
      this.boostPads.push({ x: px, z: pz, mesh: m });
    });

    // 7. Traffic & Drone Benchmark Load Units across Major Highways
    const roverBodyGeo = new THREE.BoxGeometry(1.7, 0.82, 3.6);
    roverBodyGeo.translate(0, 0.6, 0);
    const roverBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.72 });
    const droneGeo = new THREE.OctahedronGeometry(0.95, 0);
    const droneMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 1.1,
      roughness: 0.25,
      metalness: 0.75,
    });
    this.trackedGeos.push(roverBodyGeo, droneGeo);
    this.trackedMats.push(roverBodyMat, droneMat);

    this.trafficInstanced = new THREE.InstancedMesh(roverBodyGeo, roverBodyMat, 44);
    this.trafficInstanced.frustumCulled = false;
    this.trafficInstanced.castShadow = !this.isSoftwareGl;

    this.droneInstanced = new THREE.InstancedMesh(droneGeo, droneMat, 20);
    this.droneInstanced.frustumCulled = false;

    const lanes = [-540, -240, 0, 240, 540];
    for (let i = 0; i < 64; i++) {
      const isDrone = i >= 44;
      const axis = i % 2 === 0 ? 'z' : 'x';
      const laneIdx = i % lanes.length;
      const dir: 1 | -1 = i % 3 === 0 ? 1 : -1;
      const laneOffset = dir * 3.1;
      this.trafficAgents.push({
        axis,
        laneCoord: lanes[laneIdx] + laneOffset,
        pos: -760 + ((i * 73) % 1520),
        speed: isDrone ? 22 + (i % 5) * 4 : 14 + (i % 4) * 3.2,
        dir,
        isDrone,
        altitude: isDrone ? 18 + (i % 6) * 5.0 : 0,
        hp: 100,
        respawnTimer: 0,
      });

      if (!isDrone) {
        _color.setHex(i % 4 === 0 ? 0xf59e0b : i % 2 === 0 ? 0x94a3b8 : 0x38bdf8);
        this.trafficInstanced.setColorAt(i, _color);
      }
    }
    if (this.trafficInstanced.instanceColor) this.trafficInstanced.instanceColor.needsUpdate = true;
    this.scene.add(this.trafficInstanced, this.droneInstanced);

    // 8. Pooled Spark Particles
    const sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.trackedGeos.push(sparkGeo);
    this.trackedMats.push(sparkMat);
    const sparkCount = 64;
    this.sparkInstanced = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    this.sparkInstanced.frustumCulled = false;
    for (let i = 0; i < sparkCount; i++) {
      this.sparkPool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.sparkInstanced.setMatrixAt(i, _dummy.matrix);
    }
    this.sparkInstanced.instanceMatrix.needsUpdate = true;
    this.scene.add(this.sparkInstanced);

    // 8b. Pooled Fire & Smoke Particles (for wrecked police vehicles)
    const fireGeo = new THREE.DodecahedronGeometry(0.42, 0);
    const fireMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const smokeGeo = new THREE.DodecahedronGeometry(0.65, 0);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0x27272a,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.trackedGeos.push(fireGeo, smokeGeo);
    this.trackedMats.push(fireMat, smokeMat);
    this.fireInstanced = new THREE.InstancedMesh(fireGeo, fireMat, 64);
    this.smokeInstanced = new THREE.InstancedMesh(smokeGeo, smokeMat, 64);
    this.fireInstanced.frustumCulled = false;
    this.smokeInstanced.frustumCulled = false;
    for (let i = 0; i < 64; i++) {
      this.firePool.push({ active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.6 });
      this.smokePool.push({ active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1.8 });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.fireInstanced.setMatrixAt(i, _dummy.matrix);
      this.smokeInstanced.setMatrixAt(i, _dummy.matrix);
    }
    this.fireInstanced.instanceMatrix.needsUpdate = true;
    this.smokeInstanced.instanceMatrix.needsUpdate = true;
    this.scene.add(this.fireInstanced, this.smokeInstanced);

    // 9. Rain Streaks (instanced around player, suppressed inside buildings)
    const rainGeo = new THREE.BoxGeometry(0.025, 0.85, 0.025);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.trackedGeos.push(rainGeo);
    this.trackedMats.push(rainMat);
    const rainCount = 180;
    this.rainInstanced = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    this.rainInstanced.frustumCulled = false;
    this.rainInstanced.visible = false;
    for (let i = 0; i < rainCount; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 32,
        y: Math.random() * 14,
        z: (Math.random() - 0.5) * 32,
        speed: 19 + Math.random() * 7,
      });
    }
    this.scene.add(this.rainInstanced);

    // 10. Open-World Mission Beacon
    this.missionBeaconMesh = new THREE.Group();
    const beamGeo = new THREE.CylinderGeometry(0.55, 0.55, 36, 12, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mRingGeo = new THREE.TorusGeometry(2.8, 0.16, 8, 28);
    mRingGeo.rotateX(Math.PI / 2);
    const mRingMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.trackedGeos.push(beamGeo, mRingGeo);
    this.trackedMats.push(beamMat, mRingMat);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 18;
    const mRing = new THREE.Mesh(mRingGeo, mRingMat);
    mRing.position.y = 0.25;
    this.missionBeaconMesh.add(beam, mRing);
    this.missionBeaconMesh.visible = false;
    this.scene.add(this.missionBeaconMesh);

    // 11. 3D Shrinking Safe Zone Storm Cylinder Wall
    const stormGeo = new THREE.CylinderGeometry(1, 1, 90, 64, 1, true);
    const stormMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.trackedGeos.push(stormGeo);
    this.trackedMats.push(stormMat);
    this.stormCylinderMesh = new THREE.Mesh(stormGeo, stormMat);
    this.stormCylinderMesh.position.set(this.safeZoneCenterX, 40, this.safeZoneCenterZ);
    this.stormCylinderMesh.scale.set(this.safeZoneRadius, 1, this.safeZoneRadius);
    this.scene.add(this.stormCylinderMesh);

    // 12. Tactical Map Waypoint Ping Marker
    this.mapPingMesh = new THREE.Group();
    const pingBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 42, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pingBeam.position.y = 21;
    this.trackedGeos.push(pingBeam.geometry);
    this.trackedMats.push(pingBeam.material as THREE.Material);
    this.mapPingMesh.add(pingBeam);
    this.mapPingMesh.visible = false;
    this.scene.add(this.mapPingMesh);
  }

  private spawnVehiclesAcrossDistricts() {
    const vehicleSpecs: {
      id: string;
      name: string;
      kind: 'interceptor' | 'supercar';
      x: number;
      z: number;
      yaw: number;
      colorIdx: number;
    }[] = [
      { id: 'patrol_interceptor', name: 'Patrol Interceptor', kind: 'interceptor', x: 0, z: 22, yaw: Math.PI, colorIdx: 0 },
      { id: 'apex_supercar', name: 'Apex GT Supercar', kind: 'supercar', x: -4.8, z: 32, yaw: Math.PI, colorIdx: 1 },
      { id: 'downtown_west_gt', name: 'Apex GT West', kind: 'supercar', x: -165, z: -8, yaw: 0, colorIdx: 2 },
      { id: 'res_cruiser', name: 'Residential Interceptor', kind: 'interceptor', x: -535, z: -468, yaw: 0, colorIdx: 4 },
      { id: 'com_supercar', name: 'Commercial Apex GT', kind: 'supercar', x: 540, z: -468, yaw: Math.PI, colorIdx: 3 },
      { id: 'mil_interceptor', name: 'Military Recon Interceptor', kind: 'interceptor', x: 18, z: -512, yaw: 0, colorIdx: 5 },
      { id: 'ind_interceptor', name: 'Foundry Heavy Interceptor', kind: 'interceptor', x: -536, z: 480, yaw: 0, colorIdx: 3 },
      { id: 'har_supercar', name: 'Harbor Port Apex GT', kind: 'supercar', x: 542, z: 465, yaw: Math.PI, colorIdx: 2 },
      { id: 'hwy_interceptor', name: 'Bridge Highway Interceptor', kind: 'interceptor', x: 0, z: 265, yaw: Math.PI, colorIdx: 0 },
      { id: 'for_interceptor', name: 'South Ridge Interceptor', kind: 'interceptor', x: 64, z: 705, yaw: Math.PI, colorIdx: 4 },
      { id: 'vn_interceptor', name: 'Northbrook Village Cruiser', kind: 'interceptor', x: -348, z: -1132, yaw: 0.4, colorIdx: 0 },
      { id: 'vw_supercar', name: 'Westvale Valley Apex GT', kind: 'supercar', x: -1172, z: -180, yaw: Math.PI * 0.5, colorIdx: 1 },
      { id: 've_interceptor', name: 'Suncrest Creek Interceptor', kind: 'interceptor', x: 1168, z: 162, yaw: -Math.PI * 0.5, colorIdx: 3 },
    ];

    vehicleSpecs.forEach((vs) => {
      const rig =
        vs.kind === 'interceptor'
          ? createPatrolInterceptor(this.textures.contactShadowMap)
          : createStreetSupercar(this.textures.contactShadowMap);
      const y = this.getGroundHeightAt(vs.x, vs.z, 1.5);
      const pos = new THREE.Vector3(vs.x, y, vs.z);
      rig.group.position.copy(pos);
      rig.group.rotation.y = vs.yaw;
      rig.hullMaterial.color.setHex(VEHICLE_RESPRAY_COLORS[vs.colorIdx]);
      this.scene.add(rig.group);
      this.vehicles.push({
        id: vs.id,
        name: vs.name,
        rig,
        pos,
        spawnPos: pos.clone(),
        spawnYaw: vs.yaw,
        yaw: vs.yaw,
        speed: 0,
        maxSpeed: vs.kind === 'supercar' ? 38 : 32,
        boostSpeed: vs.kind === 'supercar' ? 58 : 50,
        accel: vs.kind === 'supercar' ? 35 : 29,
        hp: 100,
        fuel: 100,
        colorIdx: vs.colorIdx,
        hitFlashTimer: 0,
      });
    });
  }

  private spawnEnemyBots() {
    const baseLocations: [number, number, CharacterOutfitId, EquippedWeaponId, BotAiProfile][] = [
      [-18, -32, 'street_overshirt', 'rifle', 'aggressive'],
      [34, -22, 'coastal_aloha', 'smg', 'defensive'],
      [-55, 12, 'grove_classic', 'pistol', 'loot_focused'],
      [88, 62, 'street_overshirt', 'shotgun', 'aggressive'],
      [-110, -108, 'coastal_aloha', 'rifle', 'defensive'],
      [-520, -515, 'grove_classic', 'smg', 'loot_focused'],
      [-565, -455, 'street_overshirt', 'rifle', 'aggressive'],
      [525, -515, 'coastal_aloha', 'smg', 'defensive'],
      [580, -450, 'grove_classic', 'shotgun', 'aggressive'],
      [-28, -560, 'street_overshirt', 'rifle', 'defensive'],
      [32, -560, 'street_overshirt', 'sniper', 'defensive'],
      [0, -630, 'grove_classic', 'rifle', 'aggressive'],
      [-520, 535, 'coastal_aloha', 'shotgun', 'loot_focused'],
      [-565, 560, 'street_overshirt', 'rifle', 'aggressive'],
      [525, 520, 'grove_classic', 'smg', 'defensive'],
      [575, 560, 'coastal_aloha', 'rifle', 'loot_focused'],
      [0, 290, 'street_overshirt', 'smg', 'aggressive'],
      [68, 745, 'grove_classic', 'sniper', 'defensive'],
      [-120, 680, 'coastal_aloha', 'rifle', 'loot_focused'],
      [-370, -1145, 'grove_classic', 'smg', 'loot_focused'],
      [-1185, -165, 'coastal_aloha', 'rifle', 'defensive'],
      [1185, 195, 'street_overshirt', 'shotgun', 'aggressive'],
      [445, -1130, 'grove_classic', 'sniper', 'defensive'],
      [-700, 1110, 'coastal_aloha', 'rifle', 'loot_focused'],
    ];

    const outfits: CharacterOutfitId[] = ['grove_classic', 'coastal_aloha', 'street_overshirt'];
    const weapons: EquippedWeaponId[] = ['rifle', 'smg', 'shotgun', 'sniper', 'pistol'];
    const profiles: BotAiProfile[] = ['aggressive', 'defensive', 'loot_focused'];

    // Expand to 49 bots total (50 total survivors with player)
    for (let idx = 0; idx < 49; idx++) {
      let bx: number;
      let bz: number;
      let outfit: CharacterOutfitId;
      let weapon: EquippedWeaponId;
      let aiProfile: BotAiProfile;
      if (idx < baseLocations.length) {
        [bx, bz, outfit, weapon, aiProfile] = baseLocations[idx];
      } else {
        const angle = (idx - baseLocations.length) * 0.85 + 0.3;
        const rad = 180 + ((idx * 137) % 1050);
        bx = Math.round(Math.cos(angle) * rad);
        bz = Math.round(Math.sin(angle) * rad);
        outfit = outfits[idx % outfits.length];
        weapon = weapons[idx % weapons.length];
        aiProfile = profiles[idx % profiles.length];
      }

      const by = this.getGroundHeightAt(bx, bz, 1.0);
      const rig = createPlayableCharacter(this.maxAniso, this.textures.contactShadowMap, outfit);
      rig.root.position.set(bx, by, bz);
      rig.setWeaponState(weapon, false, 0, false);
      rig.transitionTo('rifleIdle', 0.05);
      rig.transitionUpperTo('rifleIdle', 0.05);
      this.scene.add(rig.root);

      this.enemyBots.push({
        id: `bot-${idx + 1}`,
        teamId: `bot-team-${idx + 1}`,
        isTeammate: false,
        aiProfile,
        airPhase: 'landed',
        rig,
        pos: new THREE.Vector3(bx, by, bz),
        yaw: idx * 0.7,
        hp: MAX_HEALTH,
        maxHp: MAX_HEALTH,
        alive: true,
        patrolCenterX: bx,
        patrolCenterZ: bz,
        patrolAngle: idx * 1.1,
        waitTargetX: WAITING_AREA_CENTER.x,
        waitTargetZ: WAITING_AREA_CENTER.z,
        waitPauseTimer: 0.4 + (idx % 5) * 0.4,
        fireCooldown: 1.5 + (idx % 4) * 0.5,
        weapon,
      });
    }
  }

  private handleRemoteCombatEvent(evt: RemoteCombatEvent) {
    const vis = this.remoteVisuals.get(evt.playerId);
    if (!vis) return;
    if (evt.type === 'fire' && evt.weaponId && evt.weaponId !== 'unarmed') {
      vis.rig.triggerMuzzleFlash(evt.weaponId === 'shotgun' ? 1.45 : 1.0);
      if (evt.origin && evt.dir) {
        _v1.set(evt.origin[0], evt.origin[1], evt.origin[2]);
        _v2.set(
          evt.origin[0] + evt.dir[0] * 45,
          evt.origin[1] + evt.dir[1] * 45,
          evt.origin[2] + evt.dir[2] * 45
        );
        this.spawnTracer(_v1, _v2);
      }
    }
  }

  private syncRemotePlayers(remoteList: AuthoritativePlayerState[]) {
    const activeIds = new Set(remoteList.map((r) => r.playerId));

    for (const [id, vis] of this.remoteVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.rig.root);
        vis.rig.dispose();
        this.remoteVisuals.delete(id);
      }
    }

    for (const p of remoteList) {
      let vis = this.remoteVisuals.get(p.playerId);
      const nextBase: CharacterBaseAnimState = p.baseAnimState ?? 'idle';
      const nextUpper: WeaponUpperAnimState = p.weaponUpperAnim ?? 'none';
      const nextWeapon: WeaponId = p.weaponId ?? 'unarmed';
      if (!vis) {
        const rig = createPlayableCharacter(
          this.maxAniso,
          this.textures.contactShadowMap,
          p.outfit
        );
        rig.root.position.set(p.x, p.y, p.z);
        rig.root.rotation.y = p.yaw;
        rig.setWeaponState(nextWeapon, Boolean(p.aiming), p.aimPitch ?? 0, false);
        rig.transitionTo(nextBase, 0.1);
        rig.transitionUpperTo(nextUpper, 0.1);
        this.scene.add(rig.root);
        vis = {
          rig,
          outfit: p.outfit,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: p.yaw,
          aimPitch: p.aimPitch ?? 0,
          baseAnimState: nextBase,
          weaponUpperAnim: nextUpper,
          weaponId: nextWeapon,
          aiming: Boolean(p.aiming),
        };
        this.remoteVisuals.set(p.playerId, vis);
      } else {
        vis.targetPos.set(p.x, p.y, p.z);
        vis.targetYaw = p.yaw;
        vis.aimPitch = p.aimPitch ?? 0;
        vis.weaponId = nextWeapon;
        vis.aiming = Boolean(p.aiming);
        if (vis.outfit !== p.outfit) {
          vis.outfit = p.outfit;
          vis.rig.setOutfit(p.outfit);
        }
        if (vis.baseAnimState !== nextBase) {
          vis.baseAnimState = nextBase;
          vis.rig.transitionTo(nextBase, 0.16);
        }
        if (vis.weaponUpperAnim !== nextUpper) {
          vis.weaponUpperAnim = nextUpper;
          vis.rig.transitionUpperTo(nextUpper, 0.12);
        }
        vis.rig.setWeaponState(nextWeapon, vis.aiming, vis.aimPitch, false);
        vis.rig.root.visible = !p.inVehicle;
      }
    }
  }

  public getPcControls(): PcControlSettings {
    return { ...this.pcControls, bindings: { ...this.pcControls.bindings } };
  }

  public setPcControls(next: PcControlSettings) {
    this.pcControls = { ...next, bindings: { ...next.bindings } };
    savePcControls(this.pcControls);
    if (
      this.controlMode === 'character' &&
      this.settings.characterCameraMode === 'third_person' &&
      !this.isAimingActive()
    ) {
      this.camera.fov = this.pcControls.thirdPersonFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public setModalOpen(open: boolean) {
    this.modalOpen = open;
    if (open) {
      this.heldKeys.clear();
      this.lmbFiring = false;
      this.rmbAiming = false;
      this.isPointerLooking = false;
      this.exitPointerLock();
    }
  }

  public exitPointerLock() {
    if (typeof document !== 'undefined' && document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore browser exit errors
      }
    }
  }

  public setPhase(nextPhase: GamePhase) {
    this.phase = nextPhase;
    if (nextPhase !== 'playing') {
      this.heldKeys.clear();
      this.isPointerLooking = false;
      this.lmbFiring = false;
      this.rmbAiming = false;
      this.touchFiring = false;
      this.touchAiming = false;
      this.virtualTouch.moveX = 0;
      this.virtualTouch.moveY = 0;
      soundEngine.updateEngineHum(0, false);
      this.exitPointerLock();
    }
    if (nextPhase === 'title') {
      this.matchPhase = 'lobby';
      this.airDropPhase = 'lobby';
      this.charPos.set(3.8, this.getGroundHeightAt(3.8, 22, 0.5), 22);
      this.charYaw = 0.25;
      this.characterRig.root.position.copy(this.charPos);
      this.characterRig.root.rotation.y = this.charYaw;
      this.characterRig.root.visible = true;
    }
    this.controls.enabled =
      nextPhase === 'playing' &&
      this.controlMode === 'vehicle' &&
      this.settings.cameraMode === 'orbit';
  }

  public setMatchLobbyConfig(mode: BrMatchMode, fillAiTeammates: boolean) {
    this.matchMode = mode;
    this.fillAiTeammates = fillAiTeammates;
  }

  public previewWeapon(weapon: EquippedWeaponId) {
    this.lastSelectedWeapon = weapon;
    this.activeWeapon = weapon;
    this.holstered = false;
    const isSmall = weapon === 'pistol' || weapon === 'revolver' || weapon === 'melee';
    this.characterRig.setWeaponState(weapon, false, 0, false);
    this.characterRig.transitionTo(isSmall ? 'pistolIdle' : 'rifleIdle', 0.08);
    this.characterRig.transitionUpperTo(isSmall ? 'pistolIdle' : 'rifleIdle', 0.08);
    soundEngine.playWeaponSwitch();
  }

  public async startMatchFlow(options?: {
    mode?: BrMatchMode;
    fillAiTeammates?: boolean;
    online?: boolean;
    waitingDurationSec?: number;
    matchSeed?: number;
  }) {
    const mode = options?.mode ?? this.matchMode;
    const fillAi = options?.fillAiTeammates ?? this.fillAiTeammates;
    this.matchMode = mode;
    this.fillAiTeammates = fillAi;
    this.matchSeed =
      options?.matchSeed ??
      ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);

    if (options?.online) {
      const match = await this.multiplayer.startMatch(mode, fillAi);
      if (match) {
        this.matchSeed = match.matchSeed;
      }
    }

    this.restartMatch(false);
    this.matchPhase = 'waiting';
    this.airDropPhase = 'waiting';
    this.waitingRemainingSec = options?.waitingDurationSec ?? WAITING_AREA_DURATION_SEC;

    // Place player on isolated offshore Waiting Area Staging Deck
    const rng = createSeededRng(deriveSubSeed(this.matchSeed, 'waiting-spawn'));
    const px = WAITING_AREA_CENTER.x + (rng() - 0.5) * 14;
    const pz = WAITING_AREA_CENTER.z + (rng() - 0.5) * 14;
    this.controlMode = 'character';
    this.transitionType = 'none';
    this.charPos.set(px, WAITING_AREA_CENTER.y, pz);
    this.charVel.set(0, 0, 0);
    this.camYaw = 0;
    this.camPitch = 0.14;
    this.charYaw = Math.PI;
    this.characterRig.root.position.copy(this.charPos);
    this.characterRig.root.rotation.y = this.charYaw;

    // Assign AI teammates and scatter all 49 bots on Waiting Area Deck
    const desiredTeammates =
      fillAi && mode === 'squad' ? 3 : fillAi && mode === 'duo' ? 1 : 0;
    for (let i = 0; i < this.enemyBots.length; i++) {
      const b = this.enemyBots[i];
      b.alive = true;
      b.hp = MAX_HEALTH;
      b.maxHp = MAX_HEALTH;
      b.isTeammate = i < desiredTeammates;
      b.teamId = b.isTeammate ? 'player-squad' : `bot-team-${i + 1}`;
      if (b.isTeammate) {
        b.aiProfile = 'squad_support';
      }
      b.airPhase = 'waiting';
      const angle = (i / this.enemyBots.length) * Math.PI * 2;
      const rad = 6 + rng() * 21;
      const bx = WAITING_AREA_CENTER.x + Math.cos(angle) * rad;
      const bz = WAITING_AREA_CENTER.z + Math.sin(angle) * rad;
      b.pos.set(bx, WAITING_AREA_CENTER.y, bz);
      b.yaw = rng() * Math.PI * 2;
      b.waitTargetX = WAITING_AREA_CENTER.x + (rng() - 0.5) * 44;
      b.waitTargetZ = WAITING_AREA_CENTER.z + (rng() - 0.5) * 44;
      b.waitPauseTimer = rng() * 1.5;
      b.rig.root.position.copy(b.pos);
      b.rig.root.rotation.y = b.yaw;
      b.rig.root.visible = true;
    }

    const route = computeAirplaneFlightRoute(this.matchSeed);
    this.airplaneState = {
      active: false,
      x: route.startX,
      y: route.altitude,
      z: route.startZ,
      yaw: route.yaw,
      startX: route.startX,
      startZ: route.startZ,
      endX: route.endX,
      endZ: route.endZ,
      progress: 0,
    };

    this.setPhase('playing');
    this.showBannerToast(
      `Waiting Area · ${1 + this.enemyBots.length} Survivors · Launch in ${Math.ceil(this.waitingRemainingSec)}s`,
      3.0
    );
  }

  public returnToLobby() {
    if (this.multiplayer.getSnapshot().status === 'connected') {
      void this.multiplayer.leaveMatch();
    }
    this.restartMatch(false);
    this.setPhase('title');
  }

  private launchFromWaitingArea() {
    this.matchPhase = 'active';
    this.airDropPhase = 'landed';
    this.waitingRemainingSec = 0;

    // Move player & bots back to main island spawn positions cleanly (upgraded to 3D Airplane drop in next milestone)
    this.charPos.set(3.8, this.getGroundHeightAt(3.8, 22, 0.5), 22);
    this.charVel.set(0, 0, 0);
    this.characterRig.root.position.copy(this.charPos);
    const rng = createSeededRng(deriveSubSeed(this.matchSeed, 'island-drop'));
    this.enemyBots.forEach((b) => {
      b.airPhase = 'landed';
      if (b.isTeammate) {
        const ox = (rng() - 0.5) * 10;
        const oz = (rng() - 0.5) * 10;
        const bx = 3.8 + ox;
        const bz = 22 + oz;
        b.pos.set(bx, this.getGroundHeightAt(bx, bz, 1.0), bz);
      } else {
        b.pos.set(
          b.patrolCenterX,
          this.getGroundHeightAt(b.patrolCenterX, b.patrolCenterZ, 1.0),
          b.patrolCenterZ
        );
      }
      b.rig.root.position.copy(b.pos);
    });
    soundEngine.playMissionComplete();
    this.showBannerToast('Match Live · Survive & Secure the Safe Zone', 3.2);
  }

  public setMapPing(x: number, z: number) {
    this.mapPing = { x, z };
    const py = this.getGroundHeightAt(x, z, 4.0);
    this.mapPingMesh.position.set(x, py, z);
    this.mapPingMesh.visible = true;
    soundEngine.playUiTick();
  }

  public clearMapPing() {
    this.mapPing = null;
    this.mapPingMesh.visible = false;
  }

  public setVirtualTouch(patch: Partial<VirtualTouchInput>) {
    this.virtualTouch = { ...this.virtualTouch, ...patch };
  }

  public triggerTouchJumpOrBoost() {
    this.justPressedSpace = true;
  }

  public triggerTouchInteract() {
    this.justPressedInteract = true;
  }

  public toggleTouchCrouch() {
    if (this.controlMode === 'character' && this.transitionType === 'none') {
      this.isCrouching = !this.isCrouching;
      if (this.isCrouching) this.isProne = false;
    }
  }

  public toggleProne() {
    if (this.controlMode === 'character' && this.transitionType === 'none') {
      this.isProne = !this.isProne;
      if (this.isProne) this.isCrouching = false;
    }
  }

  public useMedkit() {
    if (this.phase !== 'playing' || this.medkits <= 0 || this.health >= this.maxHealth) return;
    this.medkits--;
    this.health = Math.min(this.maxHealth, this.health + 55);
    soundEngine.playPickup();
    this.showBannerToast('Medkit Applied (+55 HP)');
  }

  public deployGlooWall() {
    if (this.phase !== 'playing' || this.controlMode === 'vehicle' || this.matchOutcome !== 'active') return;
    if (this.glooWallsCount <= 0) {
      this.showBannerToast('No Gloo Walls Remaining');
      return;
    }
    this.glooWallsCount--;

    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const gx = THREE.MathUtils.clamp(this.charPos.x + fwdX * 2.8, -CITY_PLAYABLE_BOUND + 3, CITY_PLAYABLE_BOUND - 3);
    const gz = THREE.MathUtils.clamp(this.charPos.z + fwdZ * 2.8, -CITY_PLAYABLE_BOUND + 3, CITY_PLAYABLE_BOUND - 3);
    const gy = this.getGroundHeightAt(gx, gz, this.charPos.y + 0.4);
    const yaw = this.camYaw + Math.PI;

    const grp = new THREE.Group();
    const glooMat = new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.86,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });

    // Curved 3-panel Gloo Shield
    const centerGeo = new THREE.BoxGeometry(1.75, 2.45, 0.34);
    const wingGeo = new THREE.BoxGeometry(1.15, 2.35, 0.32);
    const capGeo = new THREE.BoxGeometry(1.8, 0.14, 0.42);
    const centerMesh = new THREE.Mesh(centerGeo, glooMat);
    centerMesh.position.y = 1.225;
    centerMesh.castShadow = true;

    const leftWing = new THREE.Mesh(wingGeo, glooMat);
    leftWing.position.set(-1.25, 1.18, 0.24);
    leftWing.rotation.y = 0.42;
    leftWing.castShadow = true;

    const rightWing = new THREE.Mesh(wingGeo, glooMat);
    rightWing.position.set(1.25, 1.18, 0.24);
    rightWing.rotation.y = -0.42;
    rightWing.castShadow = true;

    const crest = new THREE.Mesh(capGeo, ribMat);
    crest.position.y = 2.48;

    grp.add(centerMesh, leftWing, rightWing, crest);
    grp.position.set(gx, gy, gz);
    grp.rotation.y = yaw;
    this.scene.add(grp);

    // Axis-aligned wall approximation segments for collision
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    const barColliders: WorldColliderBox[] = [];
    for (const offset of [-1.2, 0, 1.2]) {
      const px = gx + rightX * offset;
      const pz = gz + rightZ * offset;
      barColliders.push({
        minX: px - 0.65,
        maxX: px + 0.65,
        minZ: pz - 0.65,
        maxZ: pz + 0.65,
        minY: gy,
        maxY: gy + 2.55,
        cx: px,
        cz: pz,
      });
    }

    this.glooWalls.push({
      id: `gloo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      mesh: grp,
      x: gx,
      y: gy,
      z: gz,
      yaw,
      hp: 320,
      ttl: 35,
      colliders: barColliders,
    });

    this.spawnSparks(gx, gy + 1.0, gz, 12);
    soundEngine.playGlooDeploy();
    this.showBannerToast(`Gloo Wall Deployed (${this.glooWallsCount} left)`, 1.6);
  }

  public throwGrenade() {
    if (this.phase !== 'playing' || this.controlMode === 'vehicle' || this.matchOutcome !== 'active') return;
    if (this.grenadesCount <= 0) {
      this.showBannerToast('No Frag Grenades Remaining');
      return;
    }
    this.grenadesCount--;

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const cosP = Math.cos(this.camPitch);
    const sinP = Math.sin(this.camPitch);

    const throwDir = new THREE.Vector3(-sinY * cosP, Math.max(-0.2, -sinP + 0.24), -cosY * cosP).normalize();
    const startPos = new THREE.Vector3(
      this.charPos.x - sinY * 0.6,
      this.charPos.y + 1.48,
      this.charPos.z - cosY * 0.6
    );
    const vel = throwDir.multiplyScalar(21);

    const gGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const gMat = new THREE.MeshStandardMaterial({
      color: 0x365314,
      emissive: 0xef4444,
      emissiveIntensity: 0.9,
      roughness: 0.4,
      metalness: 0.5,
    });
    const mesh = new THREE.Mesh(gGeo, gMat);
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    this.activeGrenades.push({
      mesh,
      pos: startPos,
      vel,
      fuseSec: 2.0,
    });

    soundEngine.playGrenadeThrow();
    this.showBannerToast(`Frag Grenade Out (${this.grenadesCount} left)`, 1.5);
  }

  public toggleScope() {
    if (this.phase !== 'playing' || this.controlMode !== 'character') return;
    if (this.activeWeapon === 'sniper' && !this.holstered) {
      this.scopeForcedToggle = !this.scopeForcedToggle;
      if (this.scopeForcedToggle) {
        this.touchAiming = true;
      } else {
        this.touchAiming = false;
        this.rmbAiming = false;
      }
    }
  }

  public triggerMelee() {
    if (this.phase !== 'playing' || this.controlMode !== 'character') return;
    if (this.transitionType !== 'none') return;
    this.justPressedMelee = true;
  }

  public triggerCarHorn() {
    if (this.phase !== 'playing' || this.controlMode !== 'vehicle') return;
    soundEngine.playCarHorn();
    const v = this.vehicles[this.activeVehicleIdx];
    const lm = this.getNearbyLandmark(v.pos.x, v.pos.z);
    if (lm?.kind === 'garage') {
      this.activateLandmarkService(lm);
    }
  }

  public toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    this.vehicles.forEach((v) => v.rig.setHeadlights?.(this.headlightsOn));
    soundEngine.playUiTick();
    this.showBannerToast(`Vehicle Headlights ${this.headlightsOn ? 'ON' : 'OFF'}`);
  }

  public cycleTimeOfDay() {
    const order: TimeOfDayPreset[] = ['day', 'sunset', 'night'];
    const idx = order.indexOf(this.timeOfDay);
    this.timeOfDay = order[(idx + 1) % order.length];
    this.applyEnvironmentPreset();
    soundEngine.playUiTick();
    this.showBannerToast(`Environment: ${ENVIRONMENT_LIGHTING[this.timeOfDay].label}`);
  }

  public toggleWeather() {
    this.weatherMode = this.weatherMode === 'clear' ? 'rain' : 'clear';
    this.applyEnvironmentPreset();
    soundEngine.playUiTick();
    this.showBannerToast(`Weather: ${this.weatherMode === 'rain' ? 'Coastal Rain' : 'Clear Skies'}`);
  }

  public startOrCycleMission() {
    const m = MISSION_ROTATION[this.missionIndex % MISSION_ROTATION.length];
    this.missionIndex++;
    this.activeMission = m;
    const my = this.getGroundHeightAt(m.targetX, m.targetZ, 2.0);
    this.missionBeaconMesh.position.set(m.targetX, my, m.targetZ);
    this.missionBeaconMesh.visible = true;
    soundEngine.playUiTick();
    this.showBannerToast(`Contract: ${m.title}`);
  }

  public requestPointerLockFromUi() {
    if (this.phase !== 'playing' || this.modalOpen) return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.exitPointerLock();
      return;
    }
    if (typeof this.renderer.domElement.requestPointerLock === 'function') {
      try {
        const res = this.renderer.domElement.requestPointerLock() as unknown;
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore if environment denies pointer lock
      }
    }
  }

  public equipWeaponSlot(weapon: EquippedWeaponId) {
    if (this.phase !== 'playing' || this.controlMode !== 'character') return;
    if (this.transitionType !== 'none') return;
    if (!this.carriedWeapons.includes(weapon)) return;
    if (this.activeWeapon === weapon && !this.holstered) return;

    this.lastSelectedWeapon = weapon;
    this.holstered = false;
    this.activeWeapon = weapon;
    this.scopeForcedToggle = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.25;
    this.drawHolsterTimer = 0.34;
    this.characterRig.transitionUpperTo('drawWeapon', 0.08);
    soundEngine.playWeaponSwitch();
    this.multiplayer.sendCombatEvent('equip', { weaponId: this.activeWeapon });
    this.telemetryEmitTimer = 0.1;
  }

  public cycleWeapon() {
    if (this.carriedWeapons.length === 0) return;
    if (this.holstered || this.activeWeapon === 'unarmed') {
      this.equipWeaponSlot(this.lastSelectedWeapon);
      return;
    }
    const idx = this.carriedWeapons.indexOf(this.lastSelectedWeapon);
    const nextIdx = idx >= 0 ? (idx + 1) % this.carriedWeapons.length : 0;
    this.equipWeaponSlot(this.carriedWeapons[nextIdx]);
  }

  public toggleHolsterWeapon() {
    if (this.phase !== 'playing' || this.controlMode !== 'character') return;
    if (this.transitionType !== 'none') return;

    if (this.holstered || this.activeWeapon === 'unarmed') {
      this.equipWeaponSlot(this.lastSelectedWeapon);
    } else {
      this.holstered = true;
      this.scopeForcedToggle = false;
      this.reloadTimer = 0;
      this.rmbAiming = false;
      this.touchAiming = false;
      this.lmbFiring = false;
      this.touchFiring = false;
      this.drawHolsterTimer = 0.32;
      this.characterRig.transitionUpperTo('holsterWeapon', 0.08);
      soundEngine.playWeaponSwitch();
      this.multiplayer.sendCombatEvent('equip', { weaponId: 'unarmed' });
      this.telemetryEmitTimer = 0.1;
    }
  }

  public triggerReload() {
    if (this.phase !== 'playing' || this.controlMode !== 'character') return;
    if (this.transitionType !== 'none') return;
    if (this.holstered || this.activeWeapon === 'unarmed' || this.activeWeapon === 'melee') return;
    if (this.reloadTimer > 0) return;

    const spec = WEAPON_SPECS[this.activeWeapon];
    const store = this.ammoInventory[this.activeWeapon];
    if (store.mag >= spec.magSize || store.reserve <= 0) return;

    this.reloadTimer = spec.reloadSec;
    this.lmbFiring = false;
    this.touchFiring = false;
    const reloadClip: WeaponUpperAnimState =
      this.activeWeapon === 'pistol' || this.activeWeapon === 'revolver'
        ? 'reloadPistol'
        : this.activeWeapon === 'shotgun'
        ? 'reloadShotgun'
        : 'reloadRifle';
    this.currentUpperAnim = reloadClip;
    this.characterRig.transitionUpperTo(reloadClip, 0.1);
    soundEngine.playReloadStart();
    this.multiplayer.sendCombatEvent('reload', { weaponId: this.activeWeapon });
    this.telemetryEmitTimer = 0.1;
  }

  public setTouchAiming(aiming: boolean) {
    this.touchAiming = aiming;
  }

  public toggleTouchAim() {
    this.touchAiming = !this.touchAiming;
    if (!this.touchAiming) this.scopeForcedToggle = false;
  }

  public setTouchFiring(firing: boolean) {
    if (firing && !this.touchFiring) {
      this.justPressedFire = true;
    }
    this.touchFiring = firing;
  }

  public getAmmoSnapshot(): Record<EquippedWeaponId, WeaponAmmoStore> {
    return {
      pistol: { ...this.ammoInventory.pistol },
      revolver: { ...this.ammoInventory.revolver },
      rifle: { ...this.ammoInventory.rifle },
      smg: { ...this.ammoInventory.smg },
      shotgun: { ...this.ammoInventory.shotgun },
      sniper: { ...this.ammoInventory.sniper },
      melee: { ...this.ammoInventory.melee },
    };
  }

  public pickupLootById(id: string) {
    const idx = this.worldLoot.findIndex((item) => item.id === id);
    if (idx < 0) return;
    const item = this.worldLoot[idx];
    this.collectLootItem(item);
    this.disposeMeshGroup(item.mesh);
    this.scene.remove(item.mesh);
    this.worldLoot.splice(idx, 1);
  }

  public dropSupplyItem(kind: 'medkit' | 'gloo' | 'grenade') {
    const dropX = this.charPos.x + Math.sin(this.charYaw) * 1.1;
    const dropZ = this.charPos.z + Math.cos(this.charYaw) * 1.1;
    const dropY = this.getGroundHeightAt(dropX, dropZ, this.charPos.y + 0.3);
    if (kind === 'medkit' && this.medkits > 0) {
      this.medkits--;
      this.spawnWorldLootItem(dropX, dropY, dropZ, 'medkit', 'Medkit', 'consumable', 1, 90);
    } else if (kind === 'gloo' && this.glooWallsCount > 0) {
      this.glooWallsCount--;
      this.spawnWorldLootItem(dropX, dropY, dropZ, 'gloo_wall', 'Gloo Wall', 'consumable', 1, 90);
    } else if (kind === 'grenade' && this.grenadesCount > 0) {
      this.grenadesCount--;
      this.spawnWorldLootItem(dropX, dropY, dropZ, 'grenade', 'Frag Grenade', 'consumable', 1, 90);
    }
  }

  public applyLookDelta(dx: number, dy: number) {
    // Clamp mouse jump spikes when locking/unlocking pointer
    const cdx = THREE.MathUtils.clamp(dx, -140, 140);
    const cdy = THREE.MathUtils.clamp(dy, -140, 140);
    const baseSens = 0.0026 * this.pcControls.mouseSensitivity;
    const aimMul = this.isSniperScoped
      ? this.pcControls.aimSensitivityMultiplier * 0.38
      : this.isAimingActive()
      ? this.pcControls.aimSensitivityMultiplier
      : 1.0;
    const sens = baseSens * aimMul;
    const ySign = this.pcControls.invertY ? -1 : 1;

    this.camYaw -= cdx * sens;
    this.camPitch = THREE.MathUtils.clamp(
      this.camPitch + cdy * sens * ySign,
      this.settings.characterCameraMode === 'first_person' || this.isSniperScoped ? -1.15 : -0.52,
      this.settings.characterCameraMode === 'first_person' || this.isSniperScoped ? 1.15 : 1.05
    );
  }

  private showBannerToast(msg: string, durationSec = 2.6) {
    this.activeBannerToast = msg;
    this.bannerToastTimer = durationSec;
  }

  private applyEnvironmentPreset() {
    const cfg = ENVIRONMENT_LIGHTING[this.timeOfDay];
    this.scene.background = new THREE.Color(cfg.skyHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(cfg.skyHex);
      const profMul =
        this.settings.profile === 'low'
          ? 1.35
          : this.settings.profile === 'medium'
          ? 0.95
          : this.settings.profile === 'high'
          ? 0.72
          : 0.55;
      const rainBoost = this.weatherMode === 'rain' ? 1.35 : 1.0;
      this.scene.fog.density = cfg.fogBaseDensity * profMul * rainBoost;
    }

    if (this.hemiLight) {
      this.hemiLight.color.setHex(cfg.hemiSkyHex);
      this.hemiLight.groundColor.setHex(cfg.hemiGroundHex);
      this.hemiLight.intensity = this.weatherMode === 'rain' ? cfg.hemiIntensity * 0.78 : cfg.hemiIntensity;
    }
    if (this.keyLight) {
      this.keyLight.color.setHex(cfg.keyHex);
      this.keyLight.intensity = this.weatherMode === 'rain' ? cfg.keyIntensity * 0.62 : cfg.keyIntensity;
      this.keyLight.position.set(cfg.keyPos[0], cfg.keyPos[1], cfg.keyPos[2]);
    }
    if (this.rimLight) {
      this.rimLight.color.setHex(cfg.rimHex);
      this.rimLight.intensity = cfg.rimIntensity;
    }
    if (this.facadeMatRef) {
      this.facadeMatRef.emissiveIntensity = cfg.facadeEmissive;
    }
    const wetRoughness = this.weatherMode === 'rain' ? 0.25 : 0.72;
    this.roadMats.forEach((m) => {
      m.roughness = wetRoughness;
      m.metalness = this.weatherMode === 'rain' ? 0.22 : 0.06;
    });
    if (this.rainInstanced) {
      this.rainInstanced.visible = this.weatherMode === 'rain' && !this.isIndoors;
      this.rainInstanced.count = this.settings.profile === 'low' ? 75 : 180;
    }
  }

  public applySettings(next: Partial<EngineSettings>) {
    this.settings = { ...this.settings, ...next };
    const profile = GRAPHICS_PROFILES[this.settings.profile];

    if (this.partitionGridMesh) {
      this.partitionGridMesh.visible = this.settings.showPartitionGrid;
    }

    this.scene.environmentIntensity = profile.envIntensity;
    this.applyEnvironmentPreset();

    const allowShadows = !this.isSoftwareGl && profile.shadowsEnabled;
    this.renderer.shadowMap.enabled = allowShadows;
    this.keyLight.castShadow = allowShadows;
    if (allowShadows && this.keyLight.shadow.mapSize.width !== profile.shadowMapSize) {
      this.keyLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
    }

    if (this.characterRig) {
      this.characterRig.setOutfit(this.settings.outfit);
      this.characterRig.setDetailLevel(
        this.settings.profile === 'low' ? 'low' : 'high'
      );
      this.characterRig.setFirstPersonView(
        this.phase === 'playing' &&
          this.controlMode === 'character' &&
          this.transitionType === 'none' &&
          (this.settings.characterCameraMode === 'first_person' || this.isSniperScoped)
      );
      this.characterRig.setScopeView(this.isSniperScoped);
      this.multiplayer.setProfile('Operator-01', this.settings.outfit);
    }

    if (this.settings.resolutionScale !== 'auto') {
      this.adaptiveScale = this.settings.resolutionScale;
    } else {
      this.adaptiveScale = profile.defaultResScale;
    }
    this.updatePixelRatio();

    const targetGround = this.settings.multiplayerLoad === 32 ? 22 : 44;
    const targetDrones = this.settings.multiplayerLoad === 32 ? 10 : 20;
    this.trafficInstanced.count = targetGround;
    this.droneInstanced.count = targetDrones;

    const visibleTrees = Math.max(12, Math.round(this.baseTreeCount * profile.foliageDensity));
    this.treeCanopyInstanced.count = visibleTrees;
    this.treeTrunkInstanced.count = visibleTrees;
    if (this.grassInstanced) {
      this.grassInstanced.count =
        this.settings.profile === 'low'
          ? Math.round(this.baseGrassCount * 0.2)
          : Math.round(this.baseGrassCount * profile.foliageDensity);
    }
    if (this.bushInstanced) {
      this.bushInstanced.count = Math.round(this.baseBushCount * profile.foliageDensity);
    }

    const isOrbit =
      this.phase === 'playing' &&
      this.controlMode === 'vehicle' &&
      this.settings.cameraMode === 'orbit';
    this.controls.enabled = isOrbit;
    if (!isOrbit) {
      this.manualOrbitOverride = false;
    }
  }

  public resetPlayerPosition() {
    this.controlMode = 'character';
    this.transitionType = 'none';
    this.transitionTimer = 0;
    this.exitDoorAmount = 0;
    this.vehicles.forEach((v) => {
      v.pos.copy(v.spawnPos);
      v.yaw = v.spawnYaw;
      v.speed = 0;
      v.hp = 100;
      v.fuel = 100;
      v.rig.group.position.copy(v.pos);
      v.rig.group.rotation.y = v.yaw;
      v.rig.setDoorOpenAmount(0);
    });

    this.charPos.set(3.8, this.getGroundHeightAt(3.8, 22, 0.5), 22);
    this.charVel.set(0, 0, 0);
    this.charYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.16;
    this.smoothCamYaw = 0;
    this.smoothCamPitch = 0.16;
    this.isGrounded = true;
    this.isCrouching = false;
    this.isProne = false;
    this.health = MAX_HEALTH;
    this.maxHealth = MAX_HEALTH;
    this.bandages = 2;
    this.juices = 1;
    this.mushrooms = 0;
    this.coconuts = 0;
    this.activeHotTimerSec = 0;
    this.helmetLevel = 1;
    this.helmetHp = 60;
    this.maxHelmetHp = 60;
    this.armorLevel = 1;
    this.armor = 65;
    this.maxArmor = 100;
    this.stamina = 100;
    this.matchOutcome = 'active';
    this.clearWantedLevel();
    this.rmbAiming = false;
    this.touchAiming = false;
    this.scopeForcedToggle = false;
    this.isSniperScoped = false;
    this.lmbFiring = false;
    this.touchFiring = false;
    this.reloadTimer = 0;
    this.characterRig.root.visible = true;
    this.characterRig.root.position.copy(this.charPos);
    this.characterRig.root.rotation.y = this.charYaw;
    const baseStance: CharacterBaseAnimState = this.holstered
      ? 'idle'
      : this.activeWeapon === 'pistol' || this.activeWeapon === 'revolver' || this.activeWeapon === 'melee'
      ? 'pistolIdle'
      : 'rifleIdle';
    this.characterRig.transitionTo(baseStance, 0.1);
    this.characterRig.setScopeView(false);
    this.characterRig.setFirstPersonView(
      this.settings.characterCameraMode === 'first_person'
    );
  }

  public restartMatch(announce = true) {
    this.resetPlayerPosition();
    this.carriedWeapons = ['pistol', 'melee'];
    this.lastSelectedWeapon = 'pistol';
    this.activeWeapon = 'pistol';
    this.holstered = false;
    this.matchTimerSec = 0;
    this.kills = 0;
    this.medkits = 2;
    this.bandages = 2;
    this.juices = 1;
    this.mushrooms = 0;
    this.coconuts = 0;
    this.activeHotTimerSec = 0;
    this.glooWallsCount = 2;
    this.grenadesCount = 2;
    this.backpackLevel = 1;
    this.safeZonePhase = 0;
    this.safeZoneCenterX = 0;
    this.safeZoneCenterZ = 0;
    this.safeZoneRadius = 1500;
    this.safeZoneStartCenterX = 0;
    this.safeZoneStartCenterZ = 0;
    this.safeZoneStartRadius = 1500;
    this.safeZoneNextCenterX = 40;
    this.safeZoneNextCenterZ = -35;
    this.safeZoneNextRadius = SAFE_ZONE_PHASES[0].targetRadius;
    this.safeZoneTimerSec = SAFE_ZONE_PHASES[0].waitSec;
    this.safeZoneShrinking = false;
    this.stormCylinderMesh.position.set(0, 40, 0);
    this.stormCylinderMesh.scale.set(this.safeZoneRadius, 1, this.safeZoneRadius);

    // Reset police units (clears permanent wrecks on fresh match start only)
    this.policeUnits.forEach((u) => {
      u.state = 'idle';
      u.hasExited = false;
      u.fireActive = false;
      u.hp = 160;
      u.rig.setWrecked(false);
      u.rig.cabinOfficers.visible = true;
      u.rig.group.visible = false;
      u.officers.forEach((o) => {
        o.alive = false;
        o.rig.root.visible = false;
      });
    });

    // Respawn bots
    this.enemyBots.forEach((b) => {
      b.alive = true;
      b.hp = MAX_HEALTH;
      b.maxHp = MAX_HEALTH;
      b.airPhase = 'landed';
      b.pos.set(b.patrolCenterX, this.getGroundHeightAt(b.patrolCenterX, b.patrolCenterZ, 1.0), b.patrolCenterZ);
      b.rig.root.position.copy(b.pos);
      b.rig.root.visible = true;
    });

    // Clear active gloo walls & grenades
    this.glooWalls.forEach((g) => {
      this.disposeMeshGroup(g.mesh);
      this.scene.remove(g.mesh);
    });
    this.glooWalls = [];
    this.activeGrenades.forEach((gr) => {
      gr.mesh.geometry.dispose();
      (gr.mesh.material as THREE.Material).dispose();
      this.scene.remove(gr.mesh);
    });
    this.activeGrenades = [];

    if (announce) {
      this.matchPhase = 'active';
      this.airDropPhase = 'landed';
      this.showBannerToast('New Battle Royale Match Started', 2.8);
    }
  }

  private updatePixelRatio() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(0.42);
      return;
    }
    const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
    const effective = Math.max(0.55, Math.min(2, baseDpr * this.adaptiveScale));
    this.renderer.setPixelRatio(effective);
  }

  private bindEvents() {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private handlePointerLockChange = () => {
    const locked =
      typeof document !== 'undefined' && document.pointerLockElement === this.renderer.domElement;
    this.isPointerLocked = locked;
    if (!locked) {
      this.isPointerLooking = false;
      this.lmbFiring = false;
      this.rmbAiming = false;
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.destroyed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.updatePixelRatio();
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing' || this.modalOpen) return;
    if (this.controlMode === 'vehicle' && this.settings.cameraMode === 'orbit') return;

    // Request Pointer Lock on non-touch desktop click so mouse look behaves like a true 3rd-person BR shooter
    if (
      e.pointerType !== 'touch' &&
      document.pointerLockElement !== this.renderer.domElement &&
      typeof this.renderer.domElement.requestPointerLock === 'function'
    ) {
      try {
        const res = this.renderer.domElement.requestPointerLock() as unknown;
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore if environment denies pointer lock
      }
    }

    if (
      e.pointerType !== 'touch' &&
      this.controlMode === 'character' &&
      this.transitionType === 'none'
    ) {
      if (e.button === 2) {
        this.rmbAiming = true;
      } else if (e.button === 0) {
        this.lmbFiring = true;
        this.justPressedFire = true;
      }
    }

    this.isPointerLooking = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.phase !== 'playing' || this.modalOpen) return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.applyLookDelta(e.movementX, e.movementY);
      return;
    }
    if (!this.isPointerLooking) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.applyLookDelta(dx, dy);
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.button === 2) {
      this.rmbAiming = false;
    } else if (e.button === 0) {
      this.lmbFiring = false;
    }
    if (e.buttons === 0) {
      this.isPointerLooking = false;
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (this.modalOpen) return;

    const firstPress = !this.heldKeys.has(e.code);
    if (this.phase === 'playing') {
      if (matchesAction(this.pcControls, 'jump', e.code) && firstPress) {
        e.preventDefault();
        this.justPressedSpace = true;
      }
      if (matchesAction(this.pcControls, 'interact', e.code) && firstPress) {
        this.justPressedInteract = true;
      }
      if (
        matchesAction(this.pcControls, 'crouch', e.code) &&
        firstPress &&
        this.controlMode === 'character'
      ) {
        this.isCrouching = !this.isCrouching;
        if (this.isCrouching) this.isProne = false;
      }
      if (
        matchesAction(this.pcControls, 'prone', e.code) &&
        firstPress &&
        this.controlMode === 'character'
      ) {
        this.toggleProne();
      }
      if (matchesAction(this.pcControls, 'timeOfDay', e.code) && firstPress) this.cycleTimeOfDay();
      else if (matchesAction(this.pcControls, 'weather', e.code) && firstPress) this.toggleWeather();
      else if (e.code === 'KeyN' && firstPress) this.startOrCycleMission();
      else if (matchesAction(this.pcControls, 'medkit', e.code) && firstPress) this.useMedkit();
      else if (matchesAction(this.pcControls, 'glooWall', e.code) && firstPress) {
        if (this.controlMode === 'vehicle') this.triggerCarHorn();
        else this.deployGlooWall();
      } else if (matchesAction(this.pcControls, 'grenade', e.code) && firstPress) {
        this.throwGrenade();
      } else if (matchesAction(this.pcControls, 'headlights', e.code) && firstPress) {
        this.toggleHeadlights();
      } else if (matchesAction(this.pcControls, 'horn', e.code) && firstPress && this.controlMode === 'vehicle') {
        this.triggerCarHorn();
      }

      if (this.controlMode === 'character') {
        if (e.code === 'Digit1' && this.carriedWeapons[0]) this.equipWeaponSlot(this.carriedWeapons[0]);
        else if (e.code === 'Digit2' && this.carriedWeapons[1]) this.equipWeaponSlot(this.carriedWeapons[1]);
        else if (e.code === 'Digit3' && this.carriedWeapons[2]) this.equipWeaponSlot(this.carriedWeapons[2]);
        else if (matchesAction(this.pcControls, 'melee', e.code) && firstPress) this.triggerMelee();
        else if (matchesAction(this.pcControls, 'reload', e.code) && firstPress) this.triggerReload();
        else if (matchesAction(this.pcControls, 'holster', e.code) && firstPress) this.toggleHolsterWeapon();
      }
    }
    this.heldKeys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private handleWindowBlur = () => {
    this.heldKeys.clear();
    this.isPointerLooking = false;
    this.lmbFiring = false;
    this.rmbAiming = false;
  };

  private getGroundHeightAt(x: number, z: number, curY = 0): number {
    let bestY = getTerrainHeightAt(x, z);
    // Keep canal water wadeable rather than dropping completely underwater
    if (bestY < -1.15) bestY = -1.15;

    for (let i = 0; i < this.walkableSurfaces.length; i++) {
      const s = this.walkableSurfaces[i];
      if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
      if (s.minAccessY !== undefined && curY < s.minAccessY) continue;

      let sy = s.y;
      if (
        s.slopeAxis &&
        s.slopeStart !== undefined &&
        s.slopeEnd !== undefined &&
        s.yStart !== undefined &&
        s.yEnd !== undefined
      ) {
        const span = s.slopeEnd - s.slopeStart;
        const coord = s.slopeAxis === 'z' ? z : x;
        const t = Math.abs(span) > 0.001 ? THREE.MathUtils.clamp((coord - s.slopeStart) / span, 0, 1) : 0;
        sy = s.yStart + (s.yEnd - s.yStart) * t;
      }
      if (sy > bestY) {
        bestY = sy;
      }
    }
    return bestY;
  }

  private checkCollidersNear(
    x: number,
    z: number,
    y: number,
    radius: number,
    height = 1.65
  ): { x: number; z: number; collided: boolean } {
    let rx: number;
    let rz: number;
    if (this.matchPhase === 'waiting') {
      const bound = WAITING_AREA_HALF_EXTENT - 0.9;
      rx = THREE.MathUtils.clamp(x, WAITING_AREA_CENTER.x - bound, WAITING_AREA_CENTER.x + bound);
      rz = THREE.MathUtils.clamp(z, WAITING_AREA_CENTER.z - bound, WAITING_AREA_CENTER.z + bound);
    } else {
      rx = THREE.MathUtils.clamp(x, -CITY_PLAYABLE_BOUND, CITY_PLAYABLE_BOUND);
      rz = THREE.MathUtils.clamp(z, -CITY_PLAYABLE_BOUND, CITY_PLAYABLE_BOUND);
    }
    let collided = rx !== x || rz !== z;

    const nearby = this.colliderGrid.queryNear(rx, rz, radius + 3);
    const resolveList = (boxes: WorldColliderBox[]) => {
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (b.active === false) continue;
        if (y + height <= b.minY || y >= b.maxY) continue;
        if (
          rx + radius > b.minX &&
          rx - radius < b.maxX &&
          rz + radius > b.minZ &&
          rz - radius < b.maxZ
        ) {
          const pL = rx + radius - b.minX;
          const pR = b.maxX - (rx - radius);
          const pT = rz + radius - b.minZ;
          const pB = b.maxZ - (rz - radius);
          const minP = Math.min(pL, pR, pT, pB);
          if (minP === pL) rx = b.minX - radius;
          else if (minP === pR) rx = b.maxX + radius;
          else if (minP === pT) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
          collided = true;
        }
      }
    };

    resolveList(nearby);
    for (let g = 0; g < this.glooWalls.length; g++) {
      resolveList(this.glooWalls[g].colliders);
    }

    return { x: rx, z: rz, collided };
  }

  private isPositionSafeOnFoot(x: number, z: number, y = 0, radius = 0.5): boolean {
    if (this.matchPhase === 'waiting') {
      const bound = WAITING_AREA_HALF_EXTENT - 1.0;
      if (
        Math.abs(x - WAITING_AREA_CENTER.x) > bound ||
        Math.abs(z - WAITING_AREA_CENTER.z) > bound
      ) {
        return false;
      }
    } else if (Math.abs(x) > CITY_PLAYABLE_BOUND - 1 || Math.abs(z) > CITY_PLAYABLE_BOUND - 1) {
      return false;
    }
    const nearby = this.colliderGrid.queryNear(x, z, radius + 2);
    for (let i = 0; i < nearby.length; i++) {
      const b = nearby[i];
      if (b.active === false) continue;
      if (y + 1.65 <= b.minY || y >= b.maxY) continue;
      if (
        x + radius > b.minX &&
        x - radius < b.maxX &&
        z + radius > b.minZ &&
        z - radius < b.maxZ
      ) {
        return false;
      }
    }
    return true;
  }

  private getDriverDoorStandWorld(idx: number, out: THREE.Vector3): THREE.Vector3 {
    const v = this.vehicles[idx];
    v.rig.group.updateMatrixWorld();
    return v.rig.driverDoorStandAnchor.getWorldPosition(out);
  }

  private getDriverSeatWorld(idx: number, out: THREE.Vector3): THREE.Vector3 {
    const v = this.vehicles[idx];
    v.rig.group.updateMatrixWorld();
    return v.rig.driverSeatAnchor.getWorldPosition(out);
  }

  private findNearestDriverDoorIdx(): number {
    let bestIdx = -1;
    let bestDistSq = 8.4;
    for (let i = 0; i < this.vehicles.length; i++) {
      this.getDriverDoorStandWorld(i, _v1);
      const dx = this.charPos.x - _v1.x;
      const dz = this.charPos.z - _v1.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private isNearVehicleShell(): boolean {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const dx = this.charPos.x - v.pos.x;
      const dz = this.charPos.z - v.pos.z;
      if (dx * dx + dz * dz <= 25) return true;
    }
    return false;
  }

  private getNearbyLandmark(x: number, z: number): ServiceLandmarkDef | null {
    for (let i = 0; i < SERVICE_LANDMARKS.length; i++) {
      const lm = SERVICE_LANDMARKS[i];
      const dx = x - lm.x;
      const dz = z - lm.z;
      if (dx * dx + dz * dz <= 42) return lm;
    }
    return null;
  }

  private findNearestLootItem(x: number, y: number, z: number, maxDist = 2.8): WorldLootItem | null {
    let best: WorldLootItem | null = null;
    let bestD = maxDist * maxDist;
    for (let i = 0; i < this.worldLoot.length; i++) {
      const l = this.worldLoot[i];
      if (Math.abs(l.y - y) > 2.2) continue;
      const dSq = (l.x - x) * (l.x - x) + (l.z - z) * (l.z - z);
      if (dSq <= bestD) {
        bestD = dSq;
        best = l;
      }
    }
    return best;
  }

  private findNearestDoor(maxDist = 2.75): DoorAgent | null {
    if (Math.abs(this.charPos.y) > 2.2) return null;
    let best: DoorAgent | null = null;
    let bestD = maxDist * maxDist;
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      const cx = (d.collider.minX + d.collider.maxX) * 0.5;
      const cz = (d.collider.minZ + d.collider.maxZ) * 0.5;
      const dCenterSq =
        (cx - this.charPos.x) * (cx - this.charPos.x) +
        (cz - this.charPos.z) * (cz - this.charPos.z);
      const dHingeSq =
        (d.hingeX - this.charPos.x) * (d.hingeX - this.charPos.x) +
        (d.hingeZ - this.charPos.z) * (d.hingeZ - this.charPos.z);
      const dSq = Math.min(dCenterSq, dHingeSq);
      if (dSq <= bestD) {
        bestD = dSq;
        best = d;
      }
    }
    return best;
  }

  private isAimingActive(): boolean {
    return (
      this.controlMode === 'character' &&
      this.transitionType === 'none' &&
      !this.holstered &&
      this.activeWeapon !== 'unarmed' &&
      this.activeWeapon !== 'melee' &&
      this.reloadTimer <= 0 &&
      (this.rmbAiming || this.touchAiming || this.scopeForcedToggle)
    );
  }

  private spawnSparks(x: number, y: number, z: number, count = 16) {
    let spawned = 0;
    for (let i = 0; i < this.sparkPool.length && spawned < count; i++) {
      const p = this.sparkPool[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y + 0.15;
        p.z = z;
        const angle = Math.random() * Math.PI * 2;
        const speed = 5 + Math.random() * 11;
        p.vx = Math.cos(angle) * speed;
        p.vy = 3.5 + Math.random() * 7;
        p.vz = Math.sin(angle) * speed;
        p.life = 0;
        p.maxLife = 0.25 + Math.random() * 0.2;
        spawned++;
      }
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3) {
    const dist = start.distanceTo(end);
    if (dist < 0.25) return;
    const mesh = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    mesh.scale.set(1, 1, Math.min(dist, 75));
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0, maxLife: 0.065 });
  }

  private startLoop() {
    const tick = () => {
      if (this.destroyed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;

      if (!this.isSoftwareGl && this.settings.fpsCap === 30) {
        const sinceLastCap = now - this.lastCapRenderMs;
        if (sinceLastCap < 32.0) {
          this.frameId = requestAnimationFrame(tick);
          return;
        }
        this.lastCapRenderMs = now;
      }

      this.lastTimeMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      const measuredMs = Math.max(1, rawDt * 1000);

      this.stepSimulation(dt);
      this.recordTelemetry(measuredMs, dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    if (this.destroyed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 24);
      return;
    }
    gl.flush();
    let polls = 0;
    const poll = () => {
      if (this.destroyed) {
        gl.deleteSync(sync);
        return;
      }
      polls++;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED && polls < 4) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 20);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  private stepSimulation(dt: number) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.elapsedTime += dt;
    const profile = GRAPHICS_PROFILES[this.settings.profile];

    // 1. Update Traffic & Aerial Drones
    const groundCount = this.trafficInstanced.count;
    const droneCount = this.droneInstanced.count;
    let gIdx = 0;
    let dIdx = 0;

    for (let i = 0; i < this.trafficAgents.length; i++) {
      const a = this.trafficAgents[i];
      if (a.respawnTimer > 0) {
        a.respawnTimer -= dt;
        if (a.respawnTimer <= 0) a.hp = 100;
      }

      a.pos += a.speed * a.dir * dt;
      if (a.pos > 820) a.pos = -820;
      if (a.pos < -820) a.pos = 820;

      const x = a.axis === 'x' ? a.pos : a.laneCoord;
      const z = a.axis === 'z' ? a.pos : a.laneCoord;
      const aliveScale = a.respawnTimer > 0 ? 0.001 : 1;

      if (!a.isDrone && gIdx < groundCount) {
        const ty = this.getGroundHeightAt(x, z, 2.5);
        _dummy.position.set(x, ty, z);
        _dummy.rotation.set(
          0,
          a.axis === 'z' ? (a.dir > 0 ? 0 : Math.PI) : a.dir > 0 ? Math.PI / 2 : -Math.PI / 2,
          0
        );
        _dummy.scale.setScalar(aliveScale);
        _dummy.updateMatrix();
        this.trafficInstanced.setMatrixAt(gIdx++, _dummy.matrix);
      } else if (a.isDrone && dIdx < droneCount) {
        _dummy.position.set(x, a.altitude + Math.sin(this.elapsedTime * 2 + i) * 0.6, z);
        _dummy.rotation.set(0, this.elapsedTime * 1.4 + i, 0);
        _dummy.scale.setScalar(aliveScale);
        _dummy.updateMatrix();
        this.droneInstanced.setMatrixAt(dIdx++, _dummy.matrix);
      }
    }
    this.trafficInstanced.instanceMatrix.needsUpdate = true;
    this.droneInstanced.instanceMatrix.needsUpdate = true;

    // 2. World Partition Distance Culling for Buildings
    const activeV = this.vehicles[this.activeVehicleIdx];
    const focusPos =
      this.phase === 'title'
        ? _v3.set(0, 0, 0)
        : this.controlMode === 'vehicle' && activeV
        ? activeV.pos
        : this.charPos;
    const maxDistSq = Math.max(profile.maxDrawDistance, 360) ** 2;
    for (let i = 0; i < this.cullableGroups.length; i++) {
      const cg = this.cullableGroups[i];
      const dx = cg.cx - focusPos.x;
      const dz = cg.cz - focusPos.z;
      cg.group.visible = dx * dx + dz * dz <= maxDistSq;
    }

    // 2a. Update Mountain LODs & Smooth Door Animations
    for (let i = 0; i < this.lodObjects.length; i++) {
      this.lodObjects[i].update(this.camera);
    }
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      const target = d.isOpen ? 1 : 0;
      if (Math.abs(d.openProgress - target) > 0.004) {
        d.openProgress = THREE.MathUtils.damp(d.openProgress, target, 10, dt);
        d.pivot.rotation.y = d.baseYaw - d.openProgress * (Math.PI * 0.52);
        d.collider.active = d.openProgress < 0.55;
      }
    }

    // 2b. Indoor / Outdoor Detection (updates Web Audio acoustic low-pass + rain visibility)
    let nowIndoors = false;
    let bName: string | null = null;
    if (this.controlMode === 'character') {
      for (let i = 0; i < this.interiorZones.length; i++) {
        const iz = this.interiorZones[i];
        if (
          this.charPos.x >= iz.minX &&
          this.charPos.x <= iz.maxX &&
          this.charPos.z >= iz.minZ &&
          this.charPos.z <= iz.maxZ &&
          this.charPos.y <= iz.maxY
        ) {
          nowIndoors = true;
          bName = iz.name;
          break;
        }
      }
    }
    if (nowIndoors !== this.isIndoors) {
      this.isIndoors = nowIndoors;
      soundEngine.setIndoor(nowIndoors);
      if (this.rainInstanced) {
        this.rainInstanced.visible = this.weatherMode === 'rain' && !nowIndoors;
      }
    }
    this.interiorBuildingName = bName;

    // 2c. Rain Particle Update
    if (this.weatherMode === 'rain' && this.rainInstanced && !this.isIndoors) {
      const rCount = this.rainInstanced.count;
      for (let i = 0; i < rCount; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * dt;
        if (drop.y < 0) {
          drop.y = 14 + Math.random() * 4;
          drop.x = (Math.random() - 0.5) * 32;
          drop.z = (Math.random() - 0.5) * 32;
        }
        _dummy.position.set(focusPos.x + drop.x, focusPos.y + drop.y, focusPos.z + drop.z);
        _dummy.rotation.set(0, 0, 0.08);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        this.rainInstanced.setMatrixAt(i, _dummy.matrix);
      }
      this.rainInstanced.instanceMatrix.needsUpdate = true;
    }

    // 3. Spin & Animate Beacons, Targets, Ammo Crates, Loot & Mission Marker
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      if (b.collected) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.collected = false;
          b.core.visible = true;
          b.ring.visible = true;
        }
      } else {
        b.core.rotation.y += dt * 1.8;
        b.core.position.y = 1.65 + Math.sin(this.elapsedTime * 2.6 + i) * 0.18;
        b.ring.rotation.x = Math.sin(this.elapsedTime * 1.5 + i) * 0.5;
        b.ring.rotation.y -= dt * 2.2;
      }
    }

    for (let i = 0; i < this.combatTargets.length; i++) {
      const t = this.combatTargets[i];
      if (!t.alive) {
        t.respawnTimer -= dt;
        if (t.respawnTimer <= 0) {
          t.alive = true;
          t.hp = t.maxHp;
          t.rig.setHpRatio(1);
          t.rig.group.visible = true;
        }
      } else {
        t.rig.coreMesh.rotation.y += dt * 1.6;
        if (t.hitFlashTimer > 0) {
          t.hitFlashTimer -= dt;
          t.rig.setHitFlash(Math.max(0, t.hitFlashTimer / 0.12));
        }
        if (Math.abs(t.wobbleVel) > 0.001 || Math.abs(t.rig.group.rotation.x) > 0.001) {
          t.rig.group.rotation.x = THREE.MathUtils.damp(t.rig.group.rotation.x, 0, 14, dt);
          t.rig.group.rotation.x += t.wobbleVel * dt;
          t.wobbleVel *= Math.exp(-12 * dt);
        }
      }
    }

    for (let i = 0; i < this.ammoCrates.length; i++) {
      const c = this.ammoCrates[i];
      if (c.cooldownTimer > 0) {
        c.cooldownTimer -= dt;
        c.mesh.visible = false;
      } else {
        c.mesh.visible = true;
        c.mesh.rotation.y += dt * 0.8;
      }
    }

    for (let i = this.worldLoot.length - 1; i >= 0; i--) {
      const p = this.worldLoot[i];
      p.mesh.rotation.y += dt * 2.0;
      if (p.ttl > 0) {
        p.ttl -= dt;
        if (p.ttl <= 0) {
          this.disposeMeshGroup(p.mesh);
          this.scene.remove(p.mesh);
          this.worldLoot.splice(i, 1);
        }
      }
    }

    if (this.activeMission && this.missionBeaconMesh.visible) {
      this.missionBeaconMesh.rotation.y += dt * 1.4;
      const dx = focusPos.x - this.activeMission.targetX;
      const dz = focusPos.z - this.activeMission.targetZ;
      if (dx * dx + dz * dz <= 48) {
        this.walletCash += this.activeMission.rewardCash;
        this.missionCompletedCount++;
        const doneTitle = this.activeMission.title;
        const reward = this.activeMission.rewardCash;
        this.activeMission = null;
        this.missionBeaconMesh.visible = false;
        soundEngine.playMissionComplete();
        this.showBannerToast(`${doneTitle} Complete (+$${reward})`, 3.4);
      }
    }

    if (this.mapPing && this.mapPingMesh.visible) {
      this.mapPingMesh.rotation.y += dt * 1.8;
      if (Math.hypot(focusPos.x - this.mapPing.x, focusPos.z - this.mapPing.z) < 8) {
        this.clearMapPing();
        this.showBannerToast('Waypoint Reached', 1.8);
      }
    }

    // 4. Update Gloo Walls, Active Grenades, Tracers & Banner Toast
    for (let i = this.glooWalls.length - 1; i >= 0; i--) {
      const gw = this.glooWalls[i];
      gw.ttl -= dt;
      if (gw.ttl <= 0 || gw.hp <= 0) {
        this.spawnSparks(gw.x, gw.y + 1.0, gw.z, 14);
        this.disposeMeshGroup(gw.mesh);
        this.scene.remove(gw.mesh);
        this.glooWalls.splice(i, 1);
      }
    }

    this.stepGrenades(dt);

    if (this.bannerToastTimer > 0) {
      this.bannerToastTimer -= dt;
      if (this.bannerToastTimer <= 0) this.activeBannerToast = null;
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life += dt;
      if (tr.life >= tr.maxLife) {
        this.scene.remove(tr.mesh);
        this.tracers.splice(i, 1);
      }
    }

    // 5. Update Lobby Showcase, Waiting Area, or Active Match
    const showSquadCount =
      this.phase === 'title'
        ? this.matchMode === 'squad'
          ? 3
          : this.matchMode === 'duo'
          ? 1
          : 0
        : 0;
    const mpSquadMembers = this.multiplayer.getSnapshot().squad?.members ?? [];
    for (let i = 0; i < this.squadShowcaseRigs.length; i++) {
      const sr = this.squadShowcaseRigs[i];
      const vis = i < showSquadCount;
      sr.rig.root.visible = vis;
      if (vis) {
        const remoteMate = mpSquadMembers[i + 1];
        if (remoteMate && remoteMate.outfit !== sr.outfit) {
          sr.outfit = remoteMate.outfit;
          sr.rig.setOutfit(remoteMate.outfit);
        }
        sr.rig.update(dt, 0);
      }
    }

    if (this.phase === 'playing') {
      if (this.matchPhase === 'waiting') {
        const mpSnap = this.multiplayer.getSnapshot();
        if (mpSnap.status === 'connected' && mpSnap.matchPhase) {
          this.waitingRemainingSec = mpSnap.waitingRemainingSec;
          if (mpSnap.matchPhase !== 'waiting' && mpSnap.matchPhase !== 'lobby') {
            this.launchFromWaitingArea();
          }
        } else {
          this.waitingRemainingSec = Math.max(0, this.waitingRemainingSec - dt);
          if (this.waitingRemainingSec <= 0) {
            this.launchFromWaitingArea();
          }
        }
        this.stepCharacterPhysics(dt);
        this.stepWaitingAreaBots(dt);
      } else if (this.matchOutcome === 'active') {
        this.matchTimerSec += dt;
        this.stepSafeZone(dt, focusPos);
        this.handleInteractTransitions(dt);
        if (this.transitionType === 'none') {
          if (this.controlMode === 'character') {
            this.stepCharacterPhysics(dt);
            this.stepWeaponSystem(dt);
          } else {
            this.stepVehiclePhysics(dt);
          }
        }
        this.stepEnemyBots(dt, focusPos);
        this.stepPolicePursuit(dt, focusPos);

        const aliveHostiles = this.enemyBots.filter((b) => b.alive && !b.isTeammate).length;
        if (aliveHostiles === 0 && this.matchOutcome === 'active') {
          this.matchOutcome = 'victory';
          this.matchPhase = 'ended';
          soundEngine.playMissionComplete();
          this.showBannerToast('BOOYAH · VICTORY! Last Survivor Standing', 5.0);
        }
      }
    } else {
      this.characterRig.update(dt, 0);
      this.vehicles.forEach((v) => {
        v.rig.lidarSpinner.rotation.y += dt * 2.5;
      });
    }

    // 6. Update Remote Real Multiplayer Characters
    for (const vis of this.remoteVisuals.values()) {
      vis.rig.root.position.lerp(vis.targetPos, 1 - Math.exp(-12 * dt));
      const dYaw = Math.atan2(
        Math.sin(vis.targetYaw - vis.rig.root.rotation.y),
        Math.cos(vis.targetYaw - vis.rig.root.rotation.y)
      );
      vis.rig.root.rotation.y += dYaw * (1 - Math.exp(-12 * dt));
      vis.rig.update(dt, 0);
    }

    // 7. Spark, Fire & Smoke Particles Update (Zero GC)
    let sparksMoved = false;
    for (let i = 0; i < this.sparkPool.length; i++) {
      const p = this.sparkPool[i];
      if (!p.active) continue;
      sparksMoved = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0);
      } else {
        p.vy -= 22 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.1, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const s = 1 - p.life / p.maxLife;
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.life * 8, p.life * 6, 0);
        _dummy.scale.setScalar(s);
      }
      _dummy.updateMatrix();
      this.sparkInstanced.setMatrixAt(i, _dummy.matrix);
    }
    if (sparksMoved) {
      this.sparkInstanced.instanceMatrix.needsUpdate = true;
    }

    let fireMoved = false;
    for (let i = 0; i < this.firePool.length; i++) {
      const f = this.firePool[i];
      if (!f.active) continue;
      fireMoved = true;
      f.life += dt;
      if (f.life >= f.maxLife) {
        f.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0);
      } else {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.z += f.vz * dt;
        const t = f.life / f.maxLife;
        const sc = (1 - t * 0.7) * 1.15;
        _dummy.position.set(f.x, f.y, f.z);
        _dummy.rotation.set(f.life * 3, f.life * 4, 0);
        _dummy.scale.setScalar(sc);
      }
      _dummy.updateMatrix();
      this.fireInstanced.setMatrixAt(i, _dummy.matrix);
    }
    if (fireMoved) {
      this.fireInstanced.instanceMatrix.needsUpdate = true;
    }

    let smokeMoved = false;
    for (let i = 0; i < this.smokePool.length; i++) {
      const s = this.smokePool[i];
      if (!s.active) continue;
      smokeMoved = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0);
      } else {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        const t = s.life / s.maxLife;
        const sc = 0.7 + t * 1.45;
        _dummy.position.set(s.x, s.y, s.z);
        _dummy.rotation.set(s.life * 1.2, s.life * 1.6, 0);
        _dummy.scale.setScalar(sc);
      }
      _dummy.updateMatrix();
      this.smokeInstanced.setMatrixAt(i, _dummy.matrix);
    }
    if (smokeMoved) {
      this.smokeInstanced.instanceMatrix.needsUpdate = true;
    }

    // 8. Vehicle Hit Flash & Camera Choreography
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.hitFlashTimer > 0) {
        v.hitFlashTimer -= dt;
        v.rig.hullMaterial.emissive.setHex(0xf59e0b);
        v.rig.hullMaterial.emissiveIntensity = 0.65 * (v.hitFlashTimer / 0.14);
      } else {
        v.rig.hullMaterial.emissive.setHex(0x000000);
        v.rig.hullMaterial.emissiveIntensity = 0;
      }
    }

    this.stepCamera(dt);
  }

  private stepSafeZone(dt: number, focusPos: THREE.Vector3) {
    const mpSnap = this.multiplayer.getSnapshot();
    const serverZone = mpSnap.status === 'connected' ? mpSnap.safeZone : null;
    if (serverZone) {
      this.safeZonePhase = Math.max(0, serverZone.phase - 1);
      this.safeZoneCenterX = serverZone.centerX;
      this.safeZoneCenterZ = serverZone.centerZ;
      this.safeZoneRadius = serverZone.currentRadius;
      this.safeZoneNextCenterX = serverZone.targetCenterX;
      this.safeZoneNextCenterZ = serverZone.targetCenterZ;
      this.safeZoneNextRadius = serverZone.targetRadius;
      this.safeZoneTimerSec = serverZone.phaseRemainingSec;
      this.safeZoneShrinking = true;
    } else {
      const phaseCfg = SAFE_ZONE_PHASES[Math.min(this.safeZonePhase, SAFE_ZONE_PHASES.length - 1)];
      this.safeZoneTimerSec -= dt;

      if (!this.safeZoneShrinking) {
        if (this.safeZoneTimerSec <= 0) {
          this.safeZoneShrinking = true;
          this.safeZoneTimerSec = phaseCfg.shrinkSec;
          this.safeZoneStartCenterX = this.safeZoneCenterX;
          this.safeZoneStartCenterZ = this.safeZoneCenterZ;
          this.safeZoneStartRadius = this.safeZoneRadius;
          this.showBannerToast(`Safe Zone Phase ${this.safeZonePhase + 1} Shrinking!`, 2.6);
        }
      } else {
        const t = 1 - Math.max(0, this.safeZoneTimerSec / phaseCfg.shrinkSec);
        this.safeZoneCenterX = THREE.MathUtils.lerp(this.safeZoneStartCenterX, this.safeZoneNextCenterX, t);
        this.safeZoneCenterZ = THREE.MathUtils.lerp(this.safeZoneStartCenterZ, this.safeZoneNextCenterZ, t);
        this.safeZoneRadius = THREE.MathUtils.lerp(this.safeZoneStartRadius, this.safeZoneNextRadius, t);

        if (this.safeZoneTimerSec <= 0) {
          this.safeZoneShrinking = false;
          this.safeZonePhase = Math.min(SAFE_ZONE_PHASES.length - 1, this.safeZonePhase + 1);
          const nextCfg = SAFE_ZONE_PHASES[this.safeZonePhase];
          this.safeZoneTimerSec = nextCfg.waitSec;
          this.safeZoneNextRadius = nextCfg.targetRadius;
          const angle = this.safeZonePhase * 2.1 + 0.6;
          const maxShift = Math.max(0, this.safeZoneRadius - nextCfg.targetRadius) * 0.45;
          this.safeZoneNextCenterX = THREE.MathUtils.clamp(this.safeZoneCenterX + Math.cos(angle) * maxShift, -580, 580);
          this.safeZoneNextCenterZ = THREE.MathUtils.clamp(this.safeZoneCenterZ + Math.sin(angle) * maxShift, -580, 580);
        }
      }
    }

    this.stormCylinderMesh.position.set(this.safeZoneCenterX, 40, this.safeZoneCenterZ);
    this.stormCylinderMesh.scale.set(Math.max(10, this.safeZoneRadius), 1, Math.max(10, this.safeZoneRadius));

    const dps = serverZone
      ? serverZone.damagePerSec
      : SAFE_ZONE_PHASES[Math.min(this.safeZonePhase, SAFE_ZONE_PHASES.length - 1)].dps;
    const dist = Math.hypot(focusPos.x - this.safeZoneCenterX, focusPos.z - this.safeZoneCenterZ);
    if (dist > this.safeZoneRadius) {
      this.safeZoneDamageAccum += dps * dt;
      if (this.safeZoneDamageAccum >= 1) {
        const dmg = Math.floor(this.safeZoneDamageAccum);
        this.safeZoneDamageAccum -= dmg;
        this.applyPlayerDamage(dmg, true);
      }
    } else {
      this.safeZoneDamageAccum = 0;
    }
  }

  private stepGrenades(dt: number) {
    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      const g = this.activeGrenades[i];
      g.fuseSec -= dt;
      g.vel.y -= 21 * dt;
      const nx = g.pos.x + g.vel.x * dt;
      const ny = g.pos.y + g.vel.y * dt;
      const nz = g.pos.z + g.vel.z * dt;

      const resolved = this.checkCollidersNear(nx, nz, ny, 0.2, 0.3);
      if (resolved.collided) {
        g.vel.x *= -0.45;
        g.vel.z *= -0.45;
      }
      const gy = this.getGroundHeightAt(resolved.x, resolved.z, ny);
      if (ny <= gy + 0.16) {
        g.pos.set(resolved.x, gy + 0.16, resolved.z);
        g.vel.y = Math.abs(g.vel.y) * 0.42;
        g.vel.x *= 0.68;
        g.vel.z *= 0.68;
      } else {
        g.pos.set(resolved.x, ny, resolved.z);
      }
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 8;
      g.mesh.rotation.z += dt * 6;

      if (g.fuseSec <= 0) {
        this.detonateGrenade(g.pos);
        g.mesh.geometry.dispose();
        (g.mesh.material as THREE.Material).dispose();
        this.scene.remove(g.mesh);
        this.activeGrenades.splice(i, 1);
      }
    }
  }

  private detonateGrenade(pos: THREE.Vector3) {
    soundEngine.playExplosion();
    this.spawnSparks(pos.x, pos.y + 0.3, pos.z, 40);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
    const blastRadius = 9.0;

    // Damage enemy bots
    let anyKill = false;
    this.enemyBots.forEach((b) => {
      if (!b.alive) return;
      const d = b.pos.distanceTo(pos);
      if (d <= blastRadius) {
        const dmg = Math.round(135 * (1 - d / (blastRadius + 1.5)));
        b.hp -= dmg;
        if (b.hp <= 0) {
          this.eliminateEnemyBot(b);
          anyKill = true;
        }
      }
    });

    // Damage combat targets
    this.combatTargets.forEach((t) => {
      if (!t.alive) return;
      const d = Math.hypot(t.x - pos.x, t.z - pos.z);
      if (d <= blastRadius) {
        t.hp -= Math.round(120 * (1 - d / (blastRadius + 1.5)));
        t.rig.setHpRatio(t.hp / t.maxHp);
        if (t.hp <= 0) {
          t.alive = false;
          t.respawnTimer = 10;
          t.rig.group.visible = false;
          this.targetsDestroyed++;
          anyKill = true;
        }
      }
    });

    // Damage gloo walls
    this.glooWalls.forEach((gw) => {
      const d = Math.hypot(gw.x - pos.x, gw.z - pos.z);
      if (d <= blastRadius) gw.hp -= 240;
    });

    // Damage police units & dismounted officers
    this.policeUnits.forEach((u) => {
      if (u.state === 'pursuing' || u.state === 'stopped_dismounted') {
        const d = u.pos.distanceTo(pos);
        if (d <= blastRadius) {
          u.hp -= Math.round(145 * (1 - d / (blastRadius + 1.5)));
          if (u.hp <= 0) {
            this.wreckPoliceUnit(u);
            anyKill = true;
          }
        }
      }
      u.officers.forEach((o) => {
        if (!o.alive) return;
        const d = o.pos.distanceTo(pos);
        if (d <= blastRadius) {
          o.hp -= Math.round(135 * (1 - d / (blastRadius + 1.5)));
          if (o.hp <= 0) {
            o.alive = false;
            o.rig.root.visible = false;
            this.kills++;
            anyKill = true;
          }
        }
      });
    });

    // Damage player if close
    const playerD = this.charPos.distanceTo(pos);
    if (playerD <= blastRadius * 0.8) {
      this.applyPlayerDamage(Math.round(65 * (1 - playerD / blastRadius)));
    }

    if (anyKill) {
      this.hitMarkerTimer = 0.25;
      this.hitMarkerKill = true;
    }
  }

  private eliminateEnemyBot(b: EnemyBotAgent) {
    b.alive = false;
    b.rig.root.visible = false;
    this.kills++;
    this.targetsDestroyed++;
    this.walletCash += 160;
    this.spawnSparks(b.pos.x, b.pos.y + 1.1, b.pos.z, 24);
    const kind: PickupKind =
      Math.random() < 0.35 ? 'gloo_wall' : Math.random() < 0.65 ? 'medkit' : 'grenade';
    this.spawnWorldLootItem(
      b.pos.x,
      b.pos.y,
      b.pos.z,
      kind,
      this.formatLootLabel(kind),
      this.lootCategoryOf(kind),
      1,
      60
    );
    this.showBannerToast(`Eliminated ${b.id.toUpperCase()} (${this.kills} Kills)`, 2.2);
  }

  private stepWaitingAreaBots(dt: number) {
    const bound = WAITING_AREA_HALF_EXTENT - 3.2;
    for (let i = 0; i < this.enemyBots.length; i++) {
      const b = this.enemyBots[i];
      if (!b.alive) continue;
      if (b.waitPauseTimer > 0) {
        b.waitPauseTimer -= dt;
        b.rig.transitionTo('rifleIdle', 0.16);
        b.rig.update(dt, 0);
        if (b.waitPauseTimer <= 0) {
          b.waitTargetX = WAITING_AREA_CENTER.x + (Math.random() - 0.5) * bound * 2;
          b.waitTargetZ = WAITING_AREA_CENTER.z + (Math.random() - 0.5) * bound * 2;
        }
        continue;
      }

      const dx = b.waitTargetX - b.pos.x;
      const dz = b.waitTargetZ - b.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.6) {
        b.waitPauseTimer = 1.0 + Math.random() * 2.4;
        b.rig.transitionTo('rifleIdle', 0.16);
        b.rig.update(dt, 0);
        continue;
      }

      const desiredYaw = Math.atan2(dx, dz);
      const dYaw = Math.atan2(Math.sin(desiredYaw - b.yaw), Math.cos(desiredYaw - b.yaw));
      b.yaw += dYaw * (1 - Math.exp(-7 * dt));
      const spd = 3.6;
      const nx = b.pos.x + Math.sin(b.yaw) * spd * dt;
      const nz = b.pos.z + Math.cos(b.yaw) * spd * dt;
      const res = this.checkCollidersNear(nx, nz, b.pos.y, 0.44);
      b.pos.x = res.x;
      b.pos.z = res.z;
      b.pos.y = this.getGroundHeightAt(b.pos.x, b.pos.z, b.pos.y + 0.4);
      if (res.collided) {
        b.waitPauseTimer = 0.6;
      }
      b.rig.transitionTo('walkWeapon', 0.16);
      b.rig.root.position.copy(b.pos);
      b.rig.root.rotation.y = b.yaw;
      b.rig.update(dt, 0);
    }
  }

  private stepEnemyBots(dt: number, focusPos: THREE.Vector3) {
    const glooMeshes = this.glooWalls.map((g) => g.mesh);
    const losObstacles: THREE.Object3D[] = [...this.buildingMeshesForRay, ...glooMeshes];

    for (let i = 0; i < this.enemyBots.length; i++) {
      const b = this.enemyBots[i];
      if (!b.alive) continue;
      if (b.isTeammate) {
        // AI Teammates follow near leader peacefully until full combat AI step
        const tdx = focusPos.x + (i - 1) * 2.4 - b.pos.x;
        const tdz = focusPos.z + 2.5 - b.pos.z;
        const tdist = Math.hypot(tdx, tdz);
        if (tdist > 3.2) {
          const desiredYaw = Math.atan2(tdx, tdz);
          b.yaw += Math.atan2(Math.sin(desiredYaw - b.yaw), Math.cos(desiredYaw - b.yaw)) * (1 - Math.exp(-7 * dt));
          const spd = tdist > 10 ? 7.2 : 3.8;
          const res = this.checkCollidersNear(
            b.pos.x + Math.sin(b.yaw) * spd * dt,
            b.pos.z + Math.cos(b.yaw) * spd * dt,
            b.pos.y,
            0.44
          );
          b.pos.set(res.x, this.getGroundHeightAt(res.x, res.z, b.pos.y + 0.4), res.z);
          b.rig.transitionTo(tdist > 10 ? 'runWeapon' : 'walkWeapon', 0.16);
        } else {
          b.rig.transitionTo('rifleIdle', 0.16);
        }
        b.rig.root.position.copy(b.pos);
        b.rig.root.rotation.y = b.yaw;
        b.rig.update(dt, 0);
        continue;
      }

      const dx = focusPos.x - b.pos.x;
      const dz = focusPos.z - b.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 58 && this.phase === 'playing' && this.matchPhase === 'active') {
        const desiredYaw = Math.atan2(dx, dz);
        const dYaw = Math.atan2(Math.sin(desiredYaw - b.yaw), Math.cos(desiredYaw - b.yaw));
        b.yaw += dYaw * (1 - Math.exp(-6 * dt));

        if (dist > 16) {
          const stepSpd = 3.2;
          const nx = b.pos.x + Math.sin(b.yaw) * stepSpd * dt;
          const nz = b.pos.z + Math.cos(b.yaw) * stepSpd * dt;
          const res = this.checkCollidersNear(nx, nz, b.pos.y, 0.45);
          b.pos.x = res.x;
          b.pos.z = res.z;
          b.pos.y = this.getGroundHeightAt(b.pos.x, b.pos.z, b.pos.y + 0.4);
          b.rig.transitionTo('walkWeapon', 0.16);
        } else {
          b.rig.transitionTo('rifleIdle', 0.16);
        }

        b.fireCooldown -= dt;
        if (b.fireCooldown <= 0 && dist < 48) {
          b.fireCooldown = 1.45 + Math.random() * 0.9;
          _v1.set(b.pos.x, b.pos.y + 1.4, b.pos.z);
          _v2.set(focusPos.x, focusPos.y + 1.25, focusPos.z);
          _rayDir.subVectors(_v2, _v1).normalize();
          this.shotRaycaster.set(_v1, _rayDir);
          this.shotRaycaster.near = 0.2;
          this.shotRaycaster.far = dist;
          const blocked = this.shotRaycaster.intersectObjects(losObstacles, true);
          if (blocked.length > 0) {
            this.spawnTracer(_v1, blocked[0].point);
            // If bot hit a player's Gloo Wall, damage the Gloo Wall instead of player
            const hitMesh = blocked[0].object;
            const hitGloo = this.glooWalls.find((gw) => gw.mesh === hitMesh || gw.mesh.children.includes(hitMesh));
            if (hitGloo) hitGloo.hp -= 24;
          } else {
            this.spawnTracer(_v1, _v2);
            if (Math.random() < 0.42) {
              this.applyPlayerDamage(7 + (this.safeZonePhase * 1.5), false, Math.random() < 0.18);
            }
          }
        }
      } else {
        b.patrolAngle += dt * 0.45;
        const tx = b.patrolCenterX + Math.cos(b.patrolAngle) * 7;
        const tz = b.patrolCenterZ + Math.sin(b.patrolAngle) * 7;
        const pdx = tx - b.pos.x;
        const pdz = tz - b.pos.z;
        b.yaw = Math.atan2(pdx, pdz);
        const res = this.checkCollidersNear(
          b.pos.x + Math.sin(b.yaw) * 2.1 * dt,
          b.pos.z + Math.cos(b.yaw) * 2.1 * dt,
          b.pos.y,
          0.45
        );
        b.pos.x = res.x;
        b.pos.z = res.z;
        b.pos.y = this.getGroundHeightAt(b.pos.x, b.pos.z, b.pos.y + 0.4);
        b.rig.transitionTo('walkWeapon', 0.2);
      }

      b.rig.root.position.copy(b.pos);
      b.rig.root.rotation.y = b.yaw;
      b.rig.update(dt, 0);
    }
  }

  private computeSafeExitPosition(vehicleIdx: number, out: THREE.Vector3): THREE.Vector3 {
    const v = this.vehicles[vehicleIdx];
    v.rig.group.updateMatrixWorld();

    v.rig.driverDoorStandAnchor.getWorldPosition(_v1);
    const y1 = this.getGroundHeightAt(_v1.x, _v1.z, v.pos.y + 0.5);
    if (this.isPositionSafeOnFoot(_v1.x, _v1.z, y1, 0.52)) {
      return out.set(_v1.x, y1, _v1.z);
    }

    v.rig.passengerDoorStandAnchor.getWorldPosition(_v1);
    const y2 = this.getGroundHeightAt(_v1.x, _v1.z, v.pos.y + 0.5);
    if (this.isPositionSafeOnFoot(_v1.x, _v1.z, y2, 0.52)) {
      return out.set(_v1.x, y2, _v1.z);
    }

    const backX = THREE.MathUtils.clamp(v.pos.x - Math.sin(v.yaw) * 3.1, -CITY_PLAYABLE_BOUND + 3, CITY_PLAYABLE_BOUND - 3);
    const backZ = THREE.MathUtils.clamp(v.pos.z - Math.cos(v.yaw) * 3.1, -CITY_PLAYABLE_BOUND + 3, CITY_PLAYABLE_BOUND - 3);
    return out.set(backX, this.getGroundHeightAt(backX, backZ, v.pos.y + 0.5), backZ);
  }

  private activateLandmarkService(lm: ServiceLandmarkDef) {
    if (lm.kind === 'hospital') {
      if (this.walletCash >= 75) this.walletCash -= 75;
      this.health = this.maxHealth;
      this.medkits = Math.min(this.getMaxConsumablesPerType(), this.medkits + 1);
      soundEngine.playPickup();
      this.showBannerToast(`${lm.name}: Full Health + 1 Medkit`);
    } else if (lm.kind === 'precinct') {
      if (this.walletCash >= 150) this.walletCash -= 150;
      this.clearWantedLevel();
      soundEngine.playPickup();
      this.showBannerToast('Metro Precinct: Wanted Record Cleared');
    } else if (lm.kind === 'bank') {
      if (this.walletCash >= 120) this.walletCash -= 120;
      this.armorLevel = Math.max(this.armorLevel, 2) as 0 | 1 | 2 | 3;
      this.maxArmor = this.armorLevel === 3 ? 150 : 120;
      this.armor = this.maxArmor;
      WEAPON_SLOT_ORDER.forEach((wid) => {
        if (wid !== 'melee') this.ammoInventory[wid].reserve = WEAPON_SPECS[wid].reserveMax;
      });
      soundEngine.playPickup();
      this.showBannerToast('Civic Armory: Lv.2 Vest + Full Ammo');
    } else if (lm.kind === 'garage') {
      if (this.walletCash >= 100) this.walletCash -= 100;
      const targetV =
        this.controlMode === 'vehicle'
          ? this.vehicles[this.activeVehicleIdx]
          : this.vehicles.reduce((best, cur) =>
              cur.pos.distanceToSquared(this.charPos) < best.pos.distanceToSquared(this.charPos)
                ? cur
                : best
            );
      targetV.hp = 100;
      targetV.fuel = 100;
      targetV.colorIdx = (targetV.colorIdx + 1) % VEHICLE_RESPRAY_COLORS.length;
      targetV.rig.hullMaterial.color.setHex(VEHICLE_RESPRAY_COLORS[targetV.colorIdx]);
      soundEngine.playMissionComplete();
      this.showBannerToast(`${targetV.name}: Repaired, Refueled & Resprayed`);
    }
  }

  private handleInteractTransitions(dt: number) {
    if (this.justPressedInteract) {
      this.justPressedInteract = false;
      if (this.transitionType === 'none') {
        const doorIdx = this.findNearestDriverDoorIdx();
        if (this.controlMode === 'character' && doorIdx >= 0) {
          this.activeVehicleIdx = doorIdx;
          this.transitionType = 'entering';
          this.transitionDuration = 0.82;
          this.transitionTimer = 0.82;
          this.charVel.set(0, 0, 0);
          this.isCrouching = false;
          this.isProne = false;
          this.rmbAiming = false;
          this.touchAiming = false;
          this.scopeForcedToggle = false;
          this.isSniperScoped = false;
          this.lmbFiring = false;
          this.touchFiring = false;
          this.reloadTimer = 0;
          this.characterRig.setScopeView(false);
          this.characterRig.setFirstPersonView(false);
          this.characterRig.setWeaponState('unarmed', false, 0, false);
          this.characterRig.transitionUpperTo('none', 0.08);
          this.currentBaseAnim = 'enterVehicle';
          this.characterRig.transitionTo('enterVehicle', 0.1);
          soundEngine.playVehicleDoor();
          this.multiplayer.sendCombatEvent('vehicle_enter');
        } else if (this.controlMode === 'character') {
          const nearLoot = this.findNearestLootItem(this.charPos.x, this.charPos.y, this.charPos.z, 2.8);
          if (nearLoot) {
            this.pickupLootById(nearLoot.id);
          } else {
            const nearDoor = this.findNearestDoor(2.75);
            if (nearDoor) {
              nearDoor.isOpen = !nearDoor.isOpen;
              soundEngine.playVehicleDoor();
              this.showBannerToast(nearDoor.isOpen ? 'Door Opened' : 'Door Closed', 1.4);
            } else {
              const lm = this.getNearbyLandmark(this.charPos.x, this.charPos.z);
              if (lm) this.activateLandmarkService(lm);
            }
          }
        } else if (this.controlMode === 'vehicle') {
          const v = this.vehicles[this.activeVehicleIdx];
          this.transitionType = 'exiting';
          this.transitionDuration = 0.7;
          this.transitionTimer = 0.7;
          v.speed *= 0.1;
          this.controls.enabled = false;

          this.getDriverSeatWorld(this.activeVehicleIdx, this.exitStartPos);
          this.computeSafeExitPosition(this.activeVehicleIdx, this.exitTargetPos);
          this.charPos.copy(this.exitStartPos);
          this.charYaw = v.yaw;
          this.characterRig.root.visible = true;
          this.characterRig.root.position.copy(this.charPos);
          this.characterRig.root.rotation.y = this.charYaw;
          this.characterRig.setScopeView(false);
          this.characterRig.setFirstPersonView(false);
          this.characterRig.setWeaponState('unarmed', false, 0, false);
          this.currentBaseAnim = 'exitVehicle';
          this.characterRig.transitionTo('exitVehicle', 0.08);
          soundEngine.updateEngineHum(0, false);
          soundEngine.playVehicleDoor();
          this.multiplayer.sendCombatEvent('vehicle_exit');
        }
      }
    }

    const activeV = this.vehicles[this.activeVehicleIdx];
    if (!activeV) return;

    if (this.transitionType === 'entering') {
      this.transitionTimer -= dt;
      const progress = 1 - Math.max(0, this.transitionTimer / this.transitionDuration);

      if (progress < 0.32) this.exitDoorAmount = progress / 0.32;
      else if (progress < 0.78) this.exitDoorAmount = 1;
      else this.exitDoorAmount = 1 - (progress - 0.78) / 0.22;
      activeV.rig.setDoorOpenAmount(this.exitDoorAmount);

      this.getDriverDoorStandWorld(this.activeVehicleIdx, _v1);
      this.getDriverSeatWorld(this.activeVehicleIdx, _v2);

      if (progress < 0.26) {
        const k = progress / 0.26;
        this.charPos.lerp(_v1, Math.min(1, k * 0.4 + 8 * dt));
        const faceDoorYaw = activeV.yaw - Math.PI / 2;
        const dy = Math.atan2(Math.sin(faceDoorYaw - this.charYaw), Math.cos(faceDoorYaw - this.charYaw));
        this.charYaw += dy * (1 - Math.exp(-12 * dt));
      } else {
        const k = Math.min(1, (progress - 0.26) / 0.56);
        this.charPos.lerpVectors(_v1, _v2, k);
        const dy = Math.atan2(Math.sin(activeV.yaw - this.charYaw), Math.cos(activeV.yaw - this.charYaw));
        this.charYaw += dy * (1 - Math.exp(-10 * dt));
        if (progress > 0.8 && this.currentBaseAnim !== 'sitDrive') {
          this.currentBaseAnim = 'sitDrive';
          this.characterRig.transitionTo('sitDrive', 0.14);
        }
      }

      this.characterRig.root.position.copy(this.charPos);
      this.characterRig.root.rotation.y = this.charYaw;
      this.characterRig.update(dt, 0);

      if (this.transitionTimer <= 0) {
        this.transitionType = 'none';
        activeV.rig.setDoorOpenAmount(0);
        this.controlMode = 'vehicle';
        this.currentBaseAnim = 'sitDrive';
        this.characterRig.transitionTo('sitDrive', 0.1);
        this.controls.enabled = this.settings.cameraMode === 'orbit';
      }
    } else if (this.transitionType === 'exiting') {
      this.transitionTimer -= dt;
      const progress = 1 - Math.max(0, this.transitionTimer / this.transitionDuration);

      if (progress < 0.28) this.exitDoorAmount = progress / 0.28;
      else if (progress < 0.72) this.exitDoorAmount = 1;
      else this.exitDoorAmount = 1 - (progress - 0.72) / 0.28;
      activeV.rig.setDoorOpenAmount(this.exitDoorAmount);

      const moveK = THREE.MathUtils.smoothstep(progress, 0.15, 0.85);
      this.charPos.lerpVectors(this.exitStartPos, this.exitTargetPos, moveK);
      this.characterRig.root.position.copy(this.charPos);
      this.characterRig.root.rotation.y = this.charYaw;
      this.characterRig.update(dt, 0);

      if (this.transitionTimer <= 0) {
        this.transitionType = 'none';
        activeV.rig.setDoorOpenAmount(0);
        this.controlMode = 'character';
        this.charPos.copy(this.exitTargetPos);
        this.charVel.set(0, 0, 0);
        this.isGrounded = true;
        this.camYaw = activeV.yaw + Math.PI;
        this.smoothCamYaw = this.camYaw;
        this.camPitch = 0.16;
        this.smoothCamPitch = 0.16;

        const drawnWeapon = this.holstered ? 'unarmed' : this.lastSelectedWeapon;
        this.activeWeapon = drawnWeapon;
        const isSidearm =
          drawnWeapon === 'pistol' || drawnWeapon === 'revolver' || drawnWeapon === 'melee';
        const standAnim: CharacterBaseAnimState =
          drawnWeapon === 'unarmed' ? 'idle' : isSidearm ? 'pistolIdle' : 'rifleIdle';
        this.currentBaseAnim = standAnim;
        this.characterRig.transitionTo(standAnim, 0.15);
        this.characterRig.transitionUpperTo(
          drawnWeapon === 'unarmed' ? 'none' : isSidearm ? 'pistolIdle' : 'rifleIdle',
          0.15
        );
        this.characterRig.setWeaponState(
          drawnWeapon,
          false,
          0,
          this.settings.characterCameraMode === 'first_person'
        );
        this.characterRig.setScopeView(false);
        this.characterRig.setFirstPersonView(
          this.settings.characterCameraMode === 'first_person'
        );
      }
    }
  }

  private stepWeaponSystem(dt: number) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.shootAnimTimer > 0) this.shootAnimTimer -= dt;
    if (this.meleeAnimTimer > 0) this.meleeAnimTimer -= dt;
    if (this.drawHolsterTimer > 0) this.drawHolsterTimer -= dt;
    if (this.recoilAnimTimer > 0) this.recoilAnimTimer -= dt;
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer -= dt;

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0 && !this.holstered && this.activeWeapon !== 'unarmed' && this.activeWeapon !== 'melee') {
        this.reloadTimer = 0;
        const spec = WEAPON_SPECS[this.activeWeapon];
        const store = this.ammoInventory[this.activeWeapon];
        const needed = Math.min(spec.magSize - store.mag, store.reserve);
        store.mag += needed;
        store.reserve -= needed;
        soundEngine.playReloadComplete();
      }
    }

    if (this.holstered && this.drawHolsterTimer <= 0 && this.activeWeapon !== 'unarmed') {
      this.activeWeapon = 'unarmed';
      this.characterRig.setWeaponState('unarmed', false, 0, false);
      this.characterRig.transitionUpperTo('none', 0.12);
    }

    const aiming = this.isAimingActive();
    const shouldScope =
      aiming && !this.holstered && this.activeWeapon === 'sniper' && this.reloadTimer <= 0;
    if (shouldScope !== this.isSniperScoped) {
      this.isSniperScoped = shouldScope;
      this.characterRig.setScopeView(shouldScope);
      if (!shouldScope) {
        this.characterRig.setFirstPersonView(
          this.settings.characterCameraMode === 'first_person'
        );
      }
    }

    const isFP = this.settings.characterCameraMode === 'first_person' || this.isSniperScoped;

    if (this.justPressedMelee && this.drawHolsterTimer <= 0 && this.fireCooldown <= 0) {
      this.justPressedMelee = false;
      this.executeMeleeAttack();
    }
    this.justPressedMelee = false;

    if (!this.holstered && this.activeWeapon !== 'unarmed' && this.reloadTimer <= 0 && this.drawHolsterTimer <= 0) {
      const spec = WEAPON_SPECS[this.activeWeapon];
      const wantsFire = spec.automatic
        ? this.lmbFiring || this.touchFiring || this.justPressedFire
        : this.justPressedFire;

      if (wantsFire && this.fireCooldown <= 0) {
        if (spec.isMelee) {
          this.executeMeleeAttack();
        } else {
          const store = this.ammoInventory[this.activeWeapon];
          if (store.mag > 0) {
            this.fireActiveWeapon(this.activeWeapon, aiming);
          } else if (store.reserve > 0) {
            this.triggerReload();
          } else {
            soundEngine.playEmptyClick();
            this.fireCooldown = 0.35;
          }
        }
      }
    }
    this.justPressedFire = false;

    const horizSpeed = Math.hypot(this.charVel.x, this.charVel.z);
    const targetSpread = this.isSniperScoped
      ? 0.02
      : aiming
      ? 0.08
      : (this.isProne ? 0.14 : 0.25) + Math.min(0.65, horizSpeed * 0.08);
    this.crosshairSpread = THREE.MathUtils.damp(this.crosshairSpread, targetSpread, 12, dt);

    let desiredUpper: WeaponUpperAnimState = 'none';
    if (this.drawHolsterTimer > 0) {
      desiredUpper = this.holstered ? 'holsterWeapon' : 'drawWeapon';
    } else if (this.meleeAnimTimer > 0) {
      desiredUpper = 'meleeSlash';
    } else if (!this.holstered && this.activeWeapon !== 'unarmed') {
      if (this.reloadTimer > 0) {
        desiredUpper =
          this.activeWeapon === 'pistol' || this.activeWeapon === 'revolver'
            ? 'reloadPistol'
            : this.activeWeapon === 'shotgun'
            ? 'reloadShotgun'
            : 'reloadRifle';
      } else if (this.shootAnimTimer > 0) {
        desiredUpper =
          this.activeWeapon === 'pistol' || this.activeWeapon === 'revolver'
            ? 'pistolShoot'
            : this.activeWeapon === 'shotgun' || this.activeWeapon === 'sniper'
            ? 'shotgunShoot'
            : 'rifleShoot';
      } else if (this.recoilAnimTimer > 0) {
        desiredUpper = 'recoil';
      } else if (aiming) {
        desiredUpper =
          this.activeWeapon === 'sniper'
            ? 'aimSniper'
            : this.activeWeapon === 'pistol' || this.activeWeapon === 'revolver'
            ? 'aimPistol'
            : 'aimRifle';
      } else {
        desiredUpper =
          this.activeWeapon === 'pistol' || this.activeWeapon === 'revolver' || this.activeWeapon === 'melee'
            ? 'pistolIdle'
            : 'rifleIdle';
      }
    }

    if (desiredUpper !== this.currentUpperAnim) {
      this.currentUpperAnim = desiredUpper;
      this.characterRig.transitionUpperTo(desiredUpper, 0.1);
    }

    const effectiveWeapon: WeaponId =
      this.holstered && this.drawHolsterTimer <= 0 ? 'unarmed' : this.activeWeapon;
    this.characterRig.setWeaponState(effectiveWeapon, aiming, this.camPitch, isFP);
  }

  private executeMeleeAttack() {
    const spec = WEAPON_SPECS.melee;
    this.fireCooldown = spec.fireIntervalSec;
    this.meleeAnimTimer = 0.36;
    this.currentUpperAnim = 'meleeSlash';
    this.characterRig.transitionUpperTo('meleeSlash', 0.04);
    soundEngine.playMeleeSwing();

    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    let anyHit = false;
    let anyKill = false;

    for (let i = 0; i < this.combatTargets.length; i++) {
      const t = this.combatTargets[i];
      if (!t.alive) continue;
      const dx = t.x - this.charPos.x;
      const dz = t.z - this.charPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= spec.range + 0.6 && (dx * fwdX + dz * fwdZ) / Math.max(0.1, dist) > 0.2) {
        t.hp -= spec.damage;
        t.hitFlashTimer = 0.14;
        t.wobbleVel = -4.5;
        t.rig.setHpRatio(t.hp / t.maxHp);
        anyHit = true;
        this.spawnSparks(t.x, t.y + 1.2, t.z, 10);
        if (t.hp <= 0) {
          t.alive = false;
          t.respawnTimer = 10;
          t.rig.group.visible = false;
          anyKill = true;
          this.targetsDestroyed++;
          this.walletCash += 60;
        }
      }
    }

    for (let i = 0; i < this.enemyBots.length; i++) {
      const b = this.enemyBots[i];
      if (!b.alive) continue;
      const dx = b.pos.x - this.charPos.x;
      const dz = b.pos.z - this.charPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= spec.range + 0.8 && (dx * fwdX + dz * fwdZ) / Math.max(0.1, dist) > 0.15) {
        b.hp -= spec.damage;
        anyHit = true;
        this.spawnSparks(b.pos.x, b.pos.y + 1.1, b.pos.z, 12);
        if (b.hp <= 0) {
          this.eliminateEnemyBot(b);
          anyKill = true;
        }
      }
    }

    if (anyHit) {
      this.hitMarkerTimer = 0.18;
      this.hitMarkerKill = anyKill;
      this.hitMarkerHeadshot = false;
      soundEngine.playHitImpact(anyKill);
    }
  }

  private fireActiveWeapon(weapon: EquippedWeaponId, aiming: boolean) {
    if (weapon === 'melee') return;
    const spec = WEAPON_SPECS[weapon];
    const store = this.ammoInventory[weapon];
    store.mag = Math.max(0, store.mag - 1);
    this.fireCooldown = spec.fireIntervalSec;
    this.shootAnimTimer = weapon === 'shotgun' || weapon === 'sniper' ? 0.48 : weapon === 'pistol' || weapon === 'revolver' ? 0.2 : 0.12;
    this.recoilAnimTimer = this.shootAnimTimer + 0.1;
    this.crosshairSpread = Math.min(1.4, this.crosshairSpread + spec.recoilPitch * 12);

    const shootState: WeaponUpperAnimState =
      weapon === 'pistol' || weapon === 'revolver'
        ? 'pistolShoot'
        : weapon === 'shotgun' || weapon === 'sniper'
        ? 'shotgunShoot'
        : 'rifleShoot';
    this.currentUpperAnim = shootState;
    this.characterRig.transitionUpperTo(shootState, 0.04);
    this.characterRig.addRecoilKick(spec.weaponKick);
    this.characterRig.triggerMuzzleFlash(
      weapon === 'shotgun' || weapon === 'sniper' ? 1.55 : weapon === 'rifle' || weapon === 'revolver' ? 1.15 : 0.85
    );
    soundEngine.playGunshot(weapon);

    this.addCrimeHeat(0.16);

    this.camPitch = THREE.MathUtils.clamp(
      this.camPitch - spec.recoilPitch * (aiming ? 0.72 : 1.0),
      -1.15,
      1.05
    );
    this.camYaw += (Math.random() - 0.5) * spec.recoilYaw * (aiming ? 0.6 : 1.0);

    this.camera.getWorldPosition(_rayOrigin);
    this.camera.getWorldDirection(_rayDir);
    this.shotRaycaster.set(_rayOrigin, _rayDir);
    this.shotRaycaster.near = 0.6;
    this.shotRaycaster.far = spec.range;

    const glooMeshes = this.glooWalls.map((g) => g.mesh);
    const botRoots = this.enemyBots.filter((b) => b.alive).map((b) => b.rig.root);
    const worldPickList = [...this.targetHitMeshes, ...this.buildingMeshesForRay, ...glooMeshes, ...botRoots];
    const camHits = this.shotRaycaster.intersectObjects(worldPickList, true);
    if (camHits.length > 0 && camHits[0].distance > 1.8) {
      _aimPoint.copy(camHits[0].point);
    } else {
      _aimPoint.copy(_rayOrigin).addScaledVector(_rayDir, spec.range);
    }

    this.characterRig.getWeaponMuzzleWorldPosition(weapon, _muzzlePos);

    const spreadRad = aiming ? spec.aimSpread : spec.hipSpread;
    let anyHit = false;
    let anyKill = false;
    let anyHeadshot = false;

    const vehicleGroups = this.vehicles.map((v) => v.rig.group);
    const policeGroups = this.policeUnits
      .filter((u) => u.state === 'pursuing' || u.state === 'stopped_dismounted')
      .map((u) => u.rig.group);
    const policeOfficerRoots: THREE.Object3D[] = [];
    this.policeUnits.forEach((u) =>
      u.officers.forEach((o) => {
        if (o.alive) policeOfficerRoots.push(o.rig.root);
      })
    );

    for (let p = 0; p < spec.pellets; p++) {
      _shotDir.subVectors(_aimPoint, _muzzlePos).normalize();
      if (spreadRad > 0) {
        _shotDir.x += (Math.random() - 0.5) * spreadRad * 2;
        _shotDir.y += (Math.random() - 0.5) * spreadRad * 2;
        _shotDir.z += (Math.random() - 0.5) * spreadRad * 2;
        _shotDir.normalize();
      }

      this.shotRaycaster.set(_muzzlePos, _shotDir);
      this.shotRaycaster.near = 0.05;
      this.shotRaycaster.far = spec.range;

      const hitObjects: THREE.Object3D[] = [
        ...this.targetHitMeshes,
        ...this.buildingMeshesForRay,
        ...glooMeshes,
        ...botRoots,
        ...vehicleGroups,
        ...policeGroups,
        ...policeOfficerRoots,
      ];
      const hits = this.shotRaycaster.intersectObjects(hitObjects, true);

      let bestDist = spec.range;
      let hitTargetIdx = -1;
      let hitIsHeadshot = false;
      let hitVehicleIdx = -1;
      let hitPoliceIdx = -1;
      let hitPoliceOfficer: PoliceOfficerDismount | null = null;
      let hitBotIdx = -1;
      let hitGlooIdx = -1;
      const hitPos = _v2.copy(_muzzlePos).addScaledVector(_shotDir, spec.range);

      if (hits.length > 0) {
        const first = hits[0];
        bestDist = first.distance;
        hitPos.copy(first.point);
        if (typeof first.object.userData?.targetIdx === 'number') {
          hitTargetIdx = first.object.userData.targetIdx;
          hitIsHeadshot = first.object.userData?.isHeadshot === true;
        } else {
          let cur: THREE.Object3D | null = first.object;
          while (cur) {
            const bIdx = this.enemyBots.findIndex((bb) => bb.alive && bb.rig.root === cur);
            if (bIdx >= 0) {
              hitBotIdx = bIdx;
              hitIsHeadshot = first.point.y > this.enemyBots[bIdx].pos.y + 1.42;
              break;
            }
            const gIdx = this.glooWalls.findIndex((gg) => gg.mesh === cur);
            if (gIdx >= 0) {
              hitGlooIdx = gIdx;
              break;
            }
            const vIdx = this.vehicles.findIndex((vv) => vv.rig.group === cur);
            if (vIdx >= 0) {
              hitVehicleIdx = vIdx;
              break;
            }
            const pIdx = this.policeUnits.findIndex(
              (uu) => (uu.state === 'pursuing' || uu.state === 'stopped_dismounted') && uu.rig.group === cur
            );
            if (pIdx >= 0) {
              hitPoliceIdx = pIdx;
              break;
            }
            let foundOfficer: PoliceOfficerDismount | null = null;
            for (const uu of this.policeUnits) {
              const off = uu.officers.find((o) => o.alive && o.rig.root === cur);
              if (off) {
                foundOfficer = off;
                break;
              }
            }
            if (foundOfficer) {
              hitPoliceOfficer = foundOfficer;
              hitIsHeadshot = first.point.y > foundOfficer.pos.y + 1.42;
              break;
            }
            cur = cur.parent;
          }
        }
      }

      if (_shotDir.y < -0.001) {
        const groundY = this.getGroundHeightAt(hitPos.x, hitPos.z, _muzzlePos.y);
        const tGround = (groundY - _muzzlePos.y) / _shotDir.y;
        if (tGround > 0.1 && tGround < bestDist) {
          bestDist = tGround;
          hitPos.copy(_muzzlePos).addScaledVector(_shotDir, tGround);
          hitTargetIdx = -1;
          hitBotIdx = -1;
          hitGlooIdx = -1;
          hitVehicleIdx = -1;
          hitPoliceIdx = -1;
          hitPoliceOfficer = null;
        }
      }

      if (hitBotIdx >= 0) {
        const bot = this.enemyBots[hitBotIdx];
        const dmg = hitIsHeadshot ? Math.round(spec.damage * spec.headshotMult) : spec.damage;
        if (hitIsHeadshot) anyHeadshot = true;
        bot.hp -= dmg;
        anyHit = true;
        this.spawnSparks(hitPos.x, hitPos.y, hitPos.z, hitIsHeadshot ? 16 : 9);
        if (bot.hp <= 0) {
          this.eliminateEnemyBot(bot);
          anyKill = true;
        }
      } else if (hitPoliceOfficer) {
        const off = hitPoliceOfficer as PoliceOfficerDismount;
        const dmg = hitIsHeadshot ? Math.round(spec.damage * spec.headshotMult) : spec.damage;
        if (hitIsHeadshot) anyHeadshot = true;
        off.hp -= dmg;
        anyHit = true;
        this.addCrimeHeat(1.1);
        this.spawnSparks(hitPos.x, hitPos.y, hitPos.z, hitIsHeadshot ? 14 : 8);
        if (off.hp <= 0) {
          off.alive = false;
          off.rig.root.visible = false;
          anyKill = true;
          this.kills++;
          this.walletCash += 120;
        }
      } else if (hitGlooIdx >= 0) {
        const gw = this.glooWalls[hitGlooIdx];
        gw.hp -= spec.damage;
        anyHit = true;
        this.spawnSparks(hitPos.x, hitPos.y, hitPos.z, 8);
      } else if (hitTargetIdx >= 0) {
        const target = this.combatTargets[hitTargetIdx];
        if (target && target.alive) {
          const dmg = hitIsHeadshot ? Math.round(spec.damage * spec.headshotMult) : spec.damage;
          if (hitIsHeadshot) anyHeadshot = true;
          target.hp -= dmg;
          target.hitFlashTimer = 0.14;
          target.wobbleVel = hitIsHeadshot ? -5.2 : -3.8;
          target.rig.setHpRatio(target.hp / target.maxHp);
          anyHit = true;
          this.spawnSparks(hitPos.x, hitPos.y, hitPos.z, hitIsHeadshot ? 14 : 8);
          if (target.hp <= 0) {
            target.alive = false;
            target.respawnTimer = 10.0;
            target.rig.group.visible = false;
            anyKill = true;
            this.targetsDestroyed++;
            this.walletCash += hitIsHeadshot ? 115 : 70;
            this.spawnSparks(target.x, target.y + 1.3, target.z, 24);
          }
        }
      } else if (hitPoliceIdx >= 0) {
        const pu = this.policeUnits[hitPoliceIdx];
        pu.hp -= spec.damage;
        anyHit = true;
        this.addCrimeHeat(1.3);
        this.spawnSparks(hitPos.x, hitPos.y, hitPos.z, 10);
        if (pu.hp <= 0) {
          this.wreckPoliceUnit(pu);
          anyKill = true;
          this.targetsDestroyed++;
          this.walletCash += 150;
        }
      } else if (hitVehicleIdx >= 0) {
        const v = this.vehicles[hitVehicleIdx];
        v.hitFlashTimer = 0.1;
        v.hp = Math.max(15, v.hp - spec.damage * 0.22);
        this.spawnSparks(hitPos.x, hitPos.y, hitPos.z, 7);
      } else if (bestDist < spec.range) {
        this.spawnSparks(hitPos.x, hitPos.y, hitPos.z, 5);
      }

      if (p === 0 || p % 2 === 0) {
        this.spawnTracer(_muzzlePos, hitPos);
      }
    }

    if (anyHit) {
      this.hitMarkerTimer = 0.18;
      this.hitMarkerKill = anyKill;
      this.hitMarkerHeadshot = anyHeadshot;
      soundEngine.playHitImpact(anyKill || anyHeadshot);
    }

    this.multiplayer.sendCombatEvent('fire', {
      weaponId: weapon,
      origin: [_muzzlePos.x, _muzzlePos.y, _muzzlePos.z],
      dir: [_shotDir.x, _shotDir.y, _shotDir.z],
    });
  }

  private addCrimeHeat(amount: number) {
    this.crimeHeat = Math.min(5.0, this.crimeHeat + amount);
    const nextStars = Math.min(5, Math.floor(this.crimeHeat));
    if (nextStars > this.wantedStars) {
      this.wantedStars = nextStars;
      this.wantedCooldownSec = 16 + nextStars * 4;
      soundEngine.playPoliceBlip();
      this.showBannerToast(`Wanted Level ${nextStars}`);
    } else if (this.wantedStars > 0) {
      this.wantedCooldownSec = Math.max(this.wantedCooldownSec, 12 + this.wantedStars * 3);
    }
  }

  private clearWantedLevel() {
    this.wantedStars = 0;
    this.crimeHeat = 0;
    this.wantedCooldownSec = 0;
    this.policeUnits.forEach((u) => {
      // Never remove or hide permanently destroyed burning wrecks!
      if (u.state === 'wrecked') return;
      u.state = 'idle';
      u.rig.group.visible = false;
      u.officers.forEach((o) => {
        o.alive = false;
        o.rig.root.visible = false;
      });
    });
  }

  private formatLootLabel(kind: PickupKind): string {
    switch (kind) {
      case 'helmet_1': return 'Helmet Lv.1';
      case 'helmet_2': return 'Helmet Lv.2';
      case 'helmet_3': return 'Helmet Lv.3';
      case 'vest_1': return 'Tactical Vest Lv.1';
      case 'vest_2': return 'Tactical Vest Lv.2';
      case 'vest_3': return 'Tactical Vest Lv.3';
      case 'backpack_1': return 'Backpack Lv.1';
      case 'backpack_2': return 'Backpack Lv.2';
      case 'backpack_3': return 'Backpack Lv.3';
      case 'gloo_wall': return 'Gloo Wall';
      case 'grenade': return 'Frag Grenade';
      case 'medkit': return 'Medkit';
      case 'armor': return 'Armor Plate';
      case 'ammo': return 'Ammo Crate';
      case 'cash': return 'Supply Credits';
    }
  }

  private lootCategoryOf(kind: PickupKind): 'gear' | 'consumable' | 'ammo' {
    if (kind.startsWith('helmet_') || kind.startsWith('vest_') || kind.startsWith('backpack_') || kind === 'armor') {
      return 'gear';
    }
    if (kind === 'ammo') return 'ammo';
    return 'consumable';
  }

  private getBackpackCapacity(): number {
    return this.backpackLevel === 3 ? 320 : this.backpackLevel === 2 ? 240 : this.backpackLevel === 1 ? 180 : 120;
  }

  private getMaxConsumablesPerType(): number {
    return this.backpackLevel === 3 ? 7 : this.backpackLevel === 2 ? 5 : this.backpackLevel === 1 ? 4 : 3;
  }

  private spawnWorldLootItem(
    x: number,
    y: number,
    z: number,
    kind: PickupKind,
    label: string,
    category: 'gear' | 'consumable' | 'ammo' | 'weapon',
    amount = 1,
    ttl = -1,
    weaponId?: EquippedWeaponId
  ) {
    const color =
      category === 'weapon'
        ? 0xf59e0b
        : kind === 'gloo_wall'
        ? 0x06b6d4
        : kind === 'grenade'
        ? 0xf97316
        : kind === 'medkit'
        ? 0x10b981
        : category === 'gear'
        ? 0x38bdf8
        : 0xeab308;

    const grp = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.15,
      roughness: 0.28,
      metalness: 0.35,
    });
    const geo =
      category === 'weapon'
        ? new THREE.BoxGeometry(0.75, 0.24, 0.24)
        : kind === 'gloo_wall'
        ? new THREE.BoxGeometry(0.45, 0.65, 0.2)
        : new THREE.OctahedronGeometry(0.36, 0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.52;
    grp.add(mesh);
    grp.position.set(x, y, z);
    this.scene.add(grp);

    this.worldLoot.push({
      id: `loot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      category,
      kind,
      weaponId,
      mesh: grp,
      x,
      y,
      z,
      amount,
      ttl,
    });
  }

  private disposeMeshGroup(grp: THREE.Group) {
    grp.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
        else m.material?.dispose();
      }
    });
  }

  private collectLootItem(item: WorldLootItem) {
    soundEngine.playPickup();
    if (item.category === 'weapon' && item.weaponId) {
      const wid = item.weaponId;
      const decision = resolveWeaponPickupDecision(
        this.carriedWeapons,
        wid,
        this.holstered ? this.lastSelectedWeapon : this.activeWeapon
      );
      if (decision.action === 'add_ammo') {
        if (wid !== 'melee') {
          this.ammoInventory[wid].reserve = Math.min(
            WEAPON_SPECS[wid].reserveMax,
            this.ammoInventory[wid].reserve + WEAPON_SPECS[wid].magSize * 2
          );
        }
        this.showBannerToast(`${item.label}: +Ammo Added`, 2.0);
        return;
      }

      if (decision.action === 'equip_new') {
        this.carriedWeapons.push(wid);
        if (wid !== 'melee') {
          this.ammoInventory[wid].mag = WEAPON_SPECS[wid].magSize;
          this.ammoInventory[wid].reserve = Math.min(
            WEAPON_SPECS[wid].reserveMax,
            this.ammoInventory[wid].reserve + WEAPON_SPECS[wid].magSize * 2
          );
        }
        this.equipWeaponSlot(wid);
        this.showBannerToast(`Equipped ${item.label} (${this.carriedWeapons.length}/3)`, 2.0);
        return;
      }

      // Swap when carrying maximum 3 weapons: drop replaced weapon to ground
      const droppedId = decision.dropWeaponId;
      this.carriedWeapons[decision.replaceIdx] = wid;
      if (wid !== 'melee') {
        this.ammoInventory[wid].mag = WEAPON_SPECS[wid].magSize;
        this.ammoInventory[wid].reserve = Math.min(
          WEAPON_SPECS[wid].reserveMax,
          this.ammoInventory[wid].reserve + WEAPON_SPECS[wid].magSize * 2
        );
      }
      this.spawnWorldLootItem(
        this.charPos.x + Math.sin(this.charYaw) * 0.9,
        this.charPos.y,
        this.charPos.z + Math.cos(this.charYaw) * 0.9,
        'ammo',
        WEAPON_SPECS[droppedId].name,
        'weapon',
        1,
        -1,
        droppedId
      );
      this.equipWeaponSlot(wid);
      this.showBannerToast(`Swapped ${WEAPON_SPECS[droppedId].name} for ${item.label}`, 2.2);
      return;
    }

    const cap = this.getMaxConsumablesPerType();
    const k = item.kind;
    if (k === 'cash') {
      this.walletCash += item.amount;
      this.showBannerToast(`+$${item.amount} Cash`, 1.8);
    } else if (k === 'medkit') {
      this.medkits = Math.min(cap, this.medkits + 1);
      this.showBannerToast(`+1 Medkit (${this.medkits}/${cap})`, 1.8);
    } else if (k === 'gloo_wall') {
      this.glooWallsCount = Math.min(cap, this.glooWallsCount + 1);
      this.showBannerToast(`+1 Gloo Wall (${this.glooWallsCount}/${cap})`, 1.8);
    } else if (k === 'grenade') {
      this.grenadesCount = Math.min(cap, this.grenadesCount + 1);
      this.showBannerToast(`+1 Frag Grenade (${this.grenadesCount}/${cap})`, 1.8);
    } else if (k === 'helmet_1' || k === 'helmet_2' || k === 'helmet_3') {
      const lvl = k === 'helmet_3' ? 3 : k === 'helmet_2' ? 2 : 1;
      const maxHp = lvl === 3 ? 130 : lvl === 2 ? 95 : 60;
      if (lvl >= this.helmetLevel) {
        this.helmetLevel = lvl;
        this.maxHelmetHp = maxHp;
        this.helmetHp = maxHp;
        this.showBannerToast(`Helmet Lv.${lvl} Equipped`, 1.9);
      } else {
        this.helmetHp = this.maxHelmetHp;
        this.showBannerToast(`Helmet Repaired (Lv.${this.helmetLevel})`, 1.6);
      }
    } else if (k === 'vest_1' || k === 'vest_2' || k === 'vest_3') {
      const lvl = k === 'vest_3' ? 3 : k === 'vest_2' ? 2 : 1;
      const maxArm = lvl === 3 ? 150 : lvl === 2 ? 120 : 100;
      if (lvl >= this.armorLevel) {
        this.armorLevel = lvl;
        this.maxArmor = maxArm;
        this.armor = maxArm;
        this.showBannerToast(`Tactical Vest Lv.${lvl} Equipped`, 1.9);
      } else {
        this.armor = this.maxArmor;
        this.showBannerToast(`Vest Armor Restored`, 1.6);
      }
    } else if (k === 'backpack_1' || k === 'backpack_2' || k === 'backpack_3') {
      const lvl = k === 'backpack_3' ? 3 : k === 'backpack_2' ? 2 : 1;
      if (lvl > this.backpackLevel) {
        this.backpackLevel = lvl;
        this.showBannerToast(`Backpack Lv.${lvl} (${this.getBackpackCapacity()} Cap)`, 2.0);
      }
    } else if (k === 'armor') {
      this.armor = Math.min(this.maxArmor, this.armor + 45);
      this.showBannerToast('+45 Vest Armor', 1.8);
    } else {
      WEAPON_SLOT_ORDER.forEach((wid) => {
        if (wid !== 'melee') {
          this.ammoInventory[wid].reserve = Math.min(
            WEAPON_SPECS[wid].reserveMax,
            this.ammoInventory[wid].reserve + 24
          );
        }
      });
      this.showBannerToast('All Weapon Ammo Replenished', 1.8);
    }
  }

  private applyPlayerDamage(amount: number, ignoreArmor = false, isHeadshot = false) {
    if (this.phase !== 'playing' || this.matchOutcome !== 'active') return;
    let rem = amount;
    if (!ignoreArmor) {
      if (isHeadshot && this.helmetHp > 0) {
        const hAbsorb = Math.min(this.helmetHp, rem * 0.55);
        this.helmetHp -= hAbsorb;
        rem -= hAbsorb;
      } else if (this.armor > 0) {
        const absorbed = Math.min(this.armor, rem * 0.65);
        this.armor -= absorbed;
        rem -= absorbed;
      }
    }
    this.health = Math.max(0, this.health - rem);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
    soundEngine.playDamageHurt();

    if (this.health <= 0) {
      this.matchOutcome = 'eliminated';
      this.lmbFiring = false;
      this.rmbAiming = false;
      this.exitPointerLock();
      soundEngine.updateEngineHum(0, false);
      this.showBannerToast('ELIMINATED — Click Play Again to Redeploy', 5.0);
    }
  }

  private spawnFireAndSmoke(x: number, y: number, z: number) {
    for (let i = 0; i < this.firePool.length; i++) {
      const f = this.firePool[i];
      if (!f.active) {
        f.active = true;
        f.x = x + (Math.random() - 0.5) * 0.9;
        f.y = y + 0.9;
        f.z = z + (Math.random() - 0.5) * 0.9;
        f.vx = (Math.random() - 0.5) * 0.6;
        f.vy = 2.2 + Math.random() * 1.4;
        f.vz = (Math.random() - 0.5) * 0.6;
        f.life = 0;
        f.maxLife = 0.45 + Math.random() * 0.25;
        break;
      }
    }
    for (let i = 0; i < this.smokePool.length; i++) {
      const s = this.smokePool[i];
      if (!s.active) {
        s.active = true;
        s.x = x + (Math.random() - 0.5) * 1.1;
        s.y = y + 1.35;
        s.z = z + (Math.random() - 0.5) * 1.1;
        s.vx = (Math.random() - 0.5) * 0.9;
        s.vy = 2.6 + Math.random() * 1.3;
        s.vz = (Math.random() - 0.5) * 0.9;
        s.life = 0;
        s.maxLife = 1.4 + Math.random() * 0.6;
        break;
      }
    }
  }

  private deployPoliceOfficersOnce(u: PoliceUnitAgent) {
    if (u.hasExited) return;
    u.hasExited = true;
    u.rig.cabinOfficers.visible = false;
    const perpX = Math.cos(u.yaw);
    const perpZ = -Math.sin(u.yaw);
    u.officers.forEach((off, idx) => {
      const side = idx === 0 ? 1.85 : -1.85;
      const ox = u.pos.x + perpX * side;
      const oz = u.pos.z + perpZ * side;
      const oy = this.getGroundHeightAt(ox, oz, u.pos.y + 0.6);
      off.pos.set(ox, oy, oz);
      off.yaw = u.yaw;
      off.hp = 90;
      off.alive = true;
      off.fireCooldown = 1.1 + idx * 0.45;
      off.patrolAngle = idx * Math.PI;
      off.rig.root.position.copy(off.pos);
      off.rig.root.rotation.y = off.yaw;
      off.rig.root.visible = true;
    });
  }

  private wreckPoliceUnit(u: PoliceUnitAgent) {
    if (u.state === 'wrecked') return;
    u.hp = 0;
    u.speed = 0;
    u.state = 'wrecked';
    u.fireActive = true;
    u.rig.setWrecked(true);
    u.rig.group.visible = true;
    soundEngine.playExplosion();
    this.spawnSparks(u.pos.x, u.pos.y + 1.1, u.pos.z, 26);
    this.deployPoliceOfficersOnce(u);
  }

  private stepPolicePursuit(dt: number, targetPos: THREE.Vector3) {
    const desiredUnits = Math.min(3, this.wantedStars > 0 ? Math.ceil(this.wantedStars / 2) : 0);
    let activeNearPlayer = false;

    for (let i = 0; i < this.policeUnits.length; i++) {
      const u = this.policeUnits[i];
      if (i < desiredUnits && u.state === 'idle') {
        const angle = i * Math.PI * 0.65 + 0.5;
        const spawnX = THREE.MathUtils.clamp(targetPos.x + Math.cos(angle) * 52, -CITY_PLAYABLE_BOUND + 10, CITY_PLAYABLE_BOUND - 10);
        const spawnZ = THREE.MathUtils.clamp(targetPos.z + Math.sin(angle) * 52, -CITY_PLAYABLE_BOUND + 10, CITY_PLAYABLE_BOUND - 10);
        u.pos.set(spawnX, this.getGroundHeightAt(spawnX, spawnZ, 2.5), spawnZ);
        u.hp = 160;
        u.speed = 18;
        u.attackCooldown = 1.5;
        u.state = 'pursuing';
        u.hasExited = false;
        u.fireActive = false;
        u.rig.setWrecked(false);
        u.rig.cabinOfficers.visible = true;
        u.rig.group.visible = true;
      } else if (i >= desiredUnits && u.state === 'pursuing') {
        u.state = 'idle';
        u.rig.group.visible = false;
      }

      if (u.state === 'idle') continue;

      if (u.fireActive) {
        u.wreckSmokeTimer += dt;
        if (u.wreckSmokeTimer >= 0.14) {
          u.wreckSmokeTimer = 0;
          this.spawnFireAndSmoke(u.pos.x, u.pos.y, u.pos.z);
        }
      }

      if (u.state === 'pursuing') {
        u.rig.setSirenPhase(this.elapsedTime + i * 0.7);
        const dx = targetPos.x - u.pos.x;
        const dz = targetPos.z - u.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 46) activeNearPlayer = true;

        const desiredYaw = Math.atan2(dx, dz);
        const yawDiff = Math.atan2(Math.sin(desiredYaw - u.yaw), Math.cos(desiredYaw - u.yaw));
        u.yaw += yawDiff * (1 - Math.exp(-3.5 * dt));

        const targetSpd = dist > 12 ? 21 + this.wantedStars * 2.0 : 0;
        u.speed = THREE.MathUtils.damp(u.speed, targetSpd, 4.5, dt);
        const nx = u.pos.x + Math.sin(u.yaw) * u.speed * dt;
        const nz = u.pos.z + Math.cos(u.yaw) * u.speed * dt;

        const res = this.checkCollidersNear(nx, nz, u.pos.y, 1.8, 1.8);
        if (res.collided) u.yaw += 1.5 * dt;

        u.pos.x = res.x;
        u.pos.z = res.z;
        u.pos.y = this.getGroundHeightAt(u.pos.x, u.pos.z, u.pos.y + 1.5);
        u.rig.group.position.copy(u.pos);
        u.rig.group.rotation.y = u.yaw;
        u.rig.wheels.forEach((w) => (w.rotation.x += (u.speed / 0.38) * dt));

        // Once cruiser stops near player, officers exit ONCE (never repeat!)
        if (dist <= 13.5 && u.speed < 2.2 && !u.hasExited) {
          u.speed = 0;
          u.state = 'stopped_dismounted';
          this.deployPoliceOfficersOnce(u);
        }
      } else if (u.state === 'stopped_dismounted') {
        u.rig.setSirenPhase(this.elapsedTime + i * 0.7);
        const dist = Math.hypot(targetPos.x - u.pos.x, targetPos.z - u.pos.z);
        if (dist < 52) activeNearPlayer = true;
      }

      // Step any exited police officers guarding near this cruiser/wreck
      for (let oi = 0; oi < u.officers.length; oi++) {
        const off = u.officers[oi];
        if (!off.alive) continue;
        const dx = targetPos.x - off.pos.x;
        const dz = targetPos.z - off.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 50) activeNearPlayer = true;

        const desiredYaw = Math.atan2(dx, dz);
        const dYaw = Math.atan2(Math.sin(desiredYaw - off.yaw), Math.cos(desiredYaw - off.yaw));
        off.yaw += dYaw * (1 - Math.exp(-6 * dt));

        // Stay near vehicle / wreck while engaging player
        const anchorDist = Math.hypot(off.pos.x - u.pos.x, off.pos.z - u.pos.z);
        if (dist > 14 && anchorDist < 9 && this.phase === 'playing') {
          const res = this.checkCollidersNear(
            off.pos.x + Math.sin(off.yaw) * 2.8 * dt,
            off.pos.z + Math.cos(off.yaw) * 2.8 * dt,
            off.pos.y,
            0.42
          );
          off.pos.x = res.x;
          off.pos.z = res.z;
          off.pos.y = this.getGroundHeightAt(off.pos.x, off.pos.z, off.pos.y + 0.5);
          off.rig.transitionTo('walkWeapon', 0.16);
        } else {
          off.rig.transitionTo('pistolIdle', 0.16);
        }

        off.rig.root.position.copy(off.pos);
        off.rig.root.rotation.y = off.yaw;
        off.rig.update(dt, 0);

        off.fireCooldown -= dt;
        if (off.fireCooldown <= 0 && dist < 40 && this.phase === 'playing') {
          off.fireCooldown = 1.65 + oi * 0.35;
          _v1.set(off.pos.x, off.pos.y + 1.35, off.pos.z);
          _v2.set(targetPos.x, targetPos.y + 1.25, targetPos.z);
          this.spawnTracer(_v1, _v2);
          if (Math.random() < 0.45) {
            this.applyPlayerDamage(5 + this.wantedStars * 1.1);
          }
        }
      }
    }

    if (this.wantedStars > 0) {
      if (!activeNearPlayer) {
        this.wantedCooldownSec -= dt;
        if (this.wantedCooldownSec <= 0) {
          this.clearWantedLevel();
          this.showBannerToast('Police Pursuit Evaded');
        }
      } else {
        this.wantedCooldownSec = Math.max(this.wantedCooldownSec, 10 + this.wantedStars * 2);
      }
    } else if (this.crimeHeat > 0) {
      this.crimeHeat = Math.max(0, this.crimeHeat - dt * 0.12);
    }
  }

  private stepCharacterPhysics(dt: number) {
    const b = this.pcControls.bindings;
    const moveRight = this.heldKeys.has(b.moveRight) || this.heldKeys.has('ArrowRight');
    const moveLeft = this.heldKeys.has(b.moveLeft) || this.heldKeys.has('ArrowLeft');
    const moveFwd = this.heldKeys.has(b.moveForward) || this.heldKeys.has('ArrowUp');
    const moveBack = this.heldKeys.has(b.moveBackward) || this.heldKeys.has('ArrowDown');

    let rawX = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
    let rawZ = (moveFwd ? 1 : 0) - (moveBack ? 1 : 0);

    rawX += this.virtualTouch.moveX;
    rawZ += this.virtualTouch.moveY;
    const inputMag = Math.min(1, Math.hypot(rawX, rawZ));
    if (inputMag > 1) {
      rawX /= inputMag;
      rawZ /= inputMag;
    }

    const aiming = this.isAimingActive();
    const wantsSprint =
      !aiming &&
      (this.heldKeys.has(b.sprint) ||
        this.heldKeys.has('ShiftRight') ||
        this.virtualTouch.sprint) &&
      inputMag > 0.25;

    if (this.sprintExhausted && this.stamina >= 22) {
      this.sprintExhausted = false;
    }
    const sprinting = wantsSprint && !this.sprintExhausted && this.stamina > 0.5;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - 17 * dt);
      if (this.stamina <= 0.5) this.sprintExhausted = true;
      this.isCrouching = false;
      this.isProne = false;
    } else {
      this.stamina = Math.min(100, this.stamina + 13 * dt);
    }

    if (this.justPressedSpace) {
      this.justPressedSpace = false;
      if (this.isProne) {
        this.isProne = false;
      } else if (this.isGrounded) {
        this.isGrounded = false;
        this.isCrouching = false;
        this.charVel.y = 7.4;
        soundEngine.playJump();
      }
    }

    // Camera-relative movement axes (at camYaw=0: fwd=(0,-1) North, right=(1,0) East)
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const worldMoveX = fwdX * rawZ + rightX * rawX;
    const worldMoveZ = fwdZ * rawZ + rightZ * rawX;

    let maxSpeed = 6.4;
    if (this.isProne) maxSpeed = 2.0;
    else if (aiming) maxSpeed = 3.3;
    else if (this.isCrouching) maxSpeed = 3.2;
    else if (sprinting) maxSpeed = 10.8;
    else if (inputMag > 0 && inputMag < 0.55) maxSpeed = 3.4;

    const targetVx = worldMoveX * maxSpeed;
    const targetVz = worldMoveZ * maxSpeed;
    const accelRate = this.isGrounded ? 14 : 5;
    this.charVel.x = THREE.MathUtils.damp(this.charVel.x, targetVx, accelRate, dt);
    this.charVel.z = THREE.MathUtils.damp(this.charVel.z, targetVz, accelRate, dt);

    if (!this.isGrounded) {
      this.charVel.y -= 20.5 * dt;
    }

    let nextX = this.charPos.x + this.charVel.x * dt;
    let nextY = this.charPos.y + this.charVel.y * dt;
    let nextZ = this.charPos.z + this.charVel.z * dt;

    const resolved = this.checkCollidersNear(nextX, nextZ, this.charPos.y + 0.1, 0.44, 1.65);
    nextX = resolved.x;
    nextZ = resolved.z;

    // Parked Vehicles Collision
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const vdx = nextX - v.pos.x;
      const vdz = nextZ - v.pos.z;
      const vDist = Math.hypot(vdx, vdz);
      if (vDist < 2.05 && vDist > 0.001) {
        const push = 2.05 / vDist;
        nextX = v.pos.x + vdx * push;
        nextZ = v.pos.z + vdz * push;
      }
    }

    const groundY = this.getGroundHeightAt(nextX, nextZ, this.charPos.y + 0.45);
    if (nextY <= groundY) {
      if (!this.isGrounded && this.charVel.y < -3.5) {
        this.landTimer = 0.22;
        soundEngine.playLand();
      }
      nextY = groundY;
      this.charVel.y = 0;
      this.isGrounded = true;
    } else if (nextY > groundY + 0.12) {
      this.isGrounded = false;
    }

    this.charPos.set(nextX, nextY, nextZ);

    const horizSpeed = Math.hypot(this.charVel.x, this.charVel.z);
    let turnRate = 0;
    const combatLookLocked =
      this.settings.characterCameraMode === 'first_person' ||
      this.isSniperScoped ||
      aiming ||
      this.shootAnimTimer > 0 ||
      this.meleeAnimTimer > 0 ||
      this.recoilAnimTimer > 0;

    if (combatLookLocked) {
      // CharacterRig faces +Z at yaw=0, so facing North (-Z, camYaw=0) is camYaw + PI
      const targetYaw = this.camYaw + Math.PI;
      const diff = Math.atan2(Math.sin(targetYaw - this.charYaw), Math.cos(targetYaw - this.charYaw));
      turnRate = diff * 10;
      this.charYaw += diff * (1 - Math.exp(-18 * dt));
    } else if (horizSpeed > 0.45) {
      const targetYaw = Math.atan2(this.charVel.x, this.charVel.z);
      const diff = Math.atan2(Math.sin(targetYaw - this.charYaw), Math.cos(targetYaw - this.charYaw));
      turnRate = diff * 6;
      this.charYaw += diff * (1 - Math.exp(-12 * dt));
    }

    this.characterRig.root.position.copy(this.charPos);
    this.characterRig.root.rotation.y = this.charYaw;

    if (this.landTimer > 0) this.landTimer -= dt;

    const hasWeaponReady = !this.holstered && this.activeWeapon !== 'unarmed';
    let desiredBase: CharacterBaseAnimState = 'idle';

    if (!this.isGrounded) {
      desiredBase = this.charVel.y > 0.8 ? 'jump' : 'fall';
    } else if (this.landTimer > 0 && horizSpeed < 1.2) {
      desiredBase = 'land';
    } else if (this.isProne) {
      desiredBase = horizSpeed > 0.35 ? 'proneCrawl' : 'proneIdle';
    } else if (this.isCrouching) {
      desiredBase = horizSpeed > 0.45 ? 'crouchWalk' : 'crouchIdle';
    } else if (horizSpeed > 8.2) {
      desiredBase = hasWeaponReady ? 'runWeapon' : 'sprint';
    } else if (horizSpeed > 4.2) {
      desiredBase = hasWeaponReady ? 'runWeapon' : 'run';
    } else if (horizSpeed > 0.45) {
      desiredBase = hasWeaponReady ? 'walkWeapon' : 'walk';
    } else if (Math.abs(turnRate) > 1.2) {
      desiredBase = 'turn';
    } else if (hasWeaponReady) {
      const sidearm =
        this.activeWeapon === 'pistol' || this.activeWeapon === 'revolver' || this.activeWeapon === 'melee';
      desiredBase = sidearm ? 'pistolIdle' : 'rifleIdle';
    }

    if (desiredBase !== this.currentBaseAnim) {
      this.currentBaseAnim = desiredBase;
      this.characterRig.transitionTo(desiredBase, desiredBase === 'jump' ? 0.08 : 0.16);
    }

    this.characterRig.update(dt, turnRate);

    if (this.isGrounded && horizSpeed > 0.8 && !this.isProne) {
      const stepPeriod =
        desiredBase === 'sprint' ? 0.25 : desiredBase === 'run' || desiredBase === 'runWeapon' ? 0.34 : 0.48;
      this.footstepTimer += dt;
      if (this.footstepTimer >= stepPeriod) {
        this.footstepTimer = 0;
        soundEngine.playFootstep(desiredBase === 'sprint' || desiredBase === 'runWeapon');
      }
    }

    // Collect Telemetry Beacons
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      if (!b.collected) {
        const dx = this.charPos.x - b.x;
        const dz = this.charPos.z - b.z;
        if (dx * dx + dz * dz < 6.5) {
          b.collected = true;
          b.respawnTimer = 28;
          b.core.visible = false;
          b.ring.visible = false;
          this.beaconsCollected++;
          this.walletCash += 100;
          this.spawnSparks(b.x, b.y + 1.2, b.z);
          soundEngine.playBeaconCollect();
          this.onBeaconEvent?.(this.beaconsCollected, this.beacons.length);
        }
      }
    }

    // Collect Ammo Supply Crates
    for (let i = 0; i < this.ammoCrates.length; i++) {
      const crate = this.ammoCrates[i];
      if (crate.cooldownTimer <= 0) {
        const dx = this.charPos.x - crate.x;
        const dz = this.charPos.z - crate.z;
        if (dx * dx + dz * dz < 3.6) {
          crate.cooldownTimer = 14;
          WEAPON_SLOT_ORDER.forEach((wid) => {
            if (wid !== 'melee') this.ammoInventory[wid].reserve = WEAPON_SPECS[wid].reserveMax;
          });
          soundEngine.playReloadComplete();
          this.showBannerToast('All Weapon Ammo Replenished', 1.8);
        }
      }
    }

    this.mpSendAccumulator += dt;
    if (this.mpSendAccumulator >= 0.05) {
      this.mpSendAccumulator = 0;
      this.multiplayer.sendInput({
        dt,
        moveX: rawX,
        moveZ: rawZ,
        cameraYaw: this.camYaw,
        cameraPitch: this.camPitch,
        sprint: sprinting,
        crouch: this.isCrouching || this.isProne,
        jump: !this.isGrounded && this.charVel.y > 0,
        inVehicle: false,
        weaponId: this.holstered ? 'unarmed' : this.activeWeapon,
        aiming,
        firing: this.lmbFiring || this.touchFiring,
        reloading: this.reloadTimer > 0,
      });
    }
  }

  private stepVehiclePhysics(dt: number) {
    const v = this.vehicles[this.activeVehicleIdx];
    if (!v) return;

    const b = this.pcControls.bindings;
    const forwardInput =
      (this.heldKeys.has(b.moveForward) || this.heldKeys.has('ArrowUp') ? 1 : 0) -
      (this.heldKeys.has(b.moveBackward) || this.heldKeys.has('ArrowDown') ? 1 : 0) +
      this.virtualTouch.moveY;
    const steerInput =
      (this.heldKeys.has(b.moveLeft) || this.heldKeys.has('ArrowLeft') ? 1 : 0) -
      (this.heldKeys.has(b.moveRight) || this.heldKeys.has('ArrowRight') ? 1 : 0) -
      this.virtualTouch.moveX;

    if (this.boostCooldown > 0) this.boostCooldown -= dt;
    if (this.boostTimer > 0) this.boostTimer -= dt;

    if (this.justPressedSpace) {
      this.justPressedSpace = false;
      if (this.boostCooldown <= 0 && v.fuel > 2) {
        this.boostTimer = 1.1;
        this.boostCooldown = 2.6;
        v.speed = Math.max(v.speed, v.boostSpeed * 0.72);
        soundEngine.playBoost();
      }
    }

    const fuelEmpty = v.fuel <= 0.1;
    const maxSpeed = fuelEmpty ? 8 : this.boostTimer > 0 ? v.boostSpeed : v.maxSpeed;
    const accel = fuelEmpty ? 6 : this.boostTimer > 0 ? v.accel * 1.75 : v.accel;

    if (forwardInput > 0.1) {
      v.speed += accel * Math.min(1, forwardInput) * dt;
      v.fuel = Math.max(0, v.fuel - dt * (this.boostTimer > 0 ? 1.5 : 0.35));
    } else if (forwardInput < -0.1) {
      v.speed -= 34 * Math.min(1, -forwardInput) * dt;
      v.fuel = Math.max(0, v.fuel - dt * 0.2);
    } else {
      v.speed *= Math.exp(-2.8 * dt);
    }
    v.speed = THREE.MathUtils.clamp(v.speed, -15, maxSpeed);

    const speedFactor = Math.min(1, Math.abs(v.speed) / 7 + 0.25);
    const turnDir = v.speed >= -0.5 ? 1 : -1;
    v.yaw += THREE.MathUtils.clamp(steerInput, -1, 1) * 2.15 * speedFactor * turnDir * dt;

    const sinY = Math.sin(v.yaw);
    const cosY = Math.cos(v.yaw);
    const rawNextX = v.pos.x + sinY * v.speed * dt;
    const rawNextZ = v.pos.z + cosY * v.speed * dt;

    const res = this.checkCollidersNear(rawNextX, rawNextZ, v.pos.y + 0.1, 1.65, 1.6);
    let resolvedX = res.x;
    let resolvedZ = res.z;
    let collided = res.collided;

    for (let i = 0; i < this.vehicles.length; i++) {
      if (i === this.activeVehicleIdx) continue;
      const other = this.vehicles[i];
      const dx = resolvedX - other.pos.x;
      const dz = resolvedZ - other.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 3.4 && d > 0.01) {
        const push = (3.4 - d) * 0.5;
        resolvedX += (dx / d) * push;
        resolvedZ += (dz / d) * push;
        other.pos.x -= (dx / d) * push;
        other.pos.z -= (dz / d) * push;
        other.rig.group.position.copy(other.pos);
        collided = true;
      }
    }

    if (collided && Math.abs(v.speed) > 9) {
      this.hitstopTimer = 0.045;
      this.shakeIntensity = Math.min(0.9, Math.abs(v.speed) / 36);
      v.hitFlashTimer = 0.14;
      v.hp = Math.max(10, v.hp - Math.round(Math.abs(v.speed) * 0.28));
      v.speed *= -0.38;
      this.spawnSparks(resolvedX, v.pos.y, resolvedZ);
      soundEngine.playCollision(Math.abs(v.speed) / 24);
    } else if (collided) {
      v.speed *= 0.25;
    }

    v.pos.x = resolvedX;
    v.pos.z = resolvedZ;
    // Follow terrain & canal bridge arches smoothly (minAccessY = 0 keeps cars on ground/bridges, never snapping to 2F slabs)
    const groundY = this.getGroundHeightAt(resolvedX, resolvedZ, 0.5);
    v.pos.y = THREE.MathUtils.damp(v.pos.y, groundY, 16, dt);

    for (let i = 0; i < this.boostPads.length; i++) {
      const p = this.boostPads[i];
      if (Math.abs(resolvedX - p.x) < 3.6 && Math.abs(resolvedZ - p.z) < 4.4) {
        if (this.boostTimer <= 0.2) {
          this.boostTimer = 0.95;
          v.speed = Math.max(v.speed, v.boostSpeed * 0.88);
          soundEngine.playBoost();
        }
      }
    }

    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      if (!b.collected) {
        const dx = resolvedX - b.x;
        const dz = resolvedZ - b.z;
        if (dx * dx + dz * dz < 10.5) {
          b.collected = true;
          b.respawnTimer = 28;
          b.core.visible = false;
          b.ring.visible = false;
          this.beaconsCollected++;
          this.walletCash += 100;
          this.spawnSparks(b.x, b.y + 1.2, b.z);
          soundEngine.playBeaconCollect();
          this.onBeaconEvent?.(this.beaconsCollected, this.beacons.length);
        }
      }
    }

    v.rig.group.position.copy(v.pos);
    v.rig.group.rotation.y = v.yaw;
    v.rig.group.rotation.z = THREE.MathUtils.damp(
      v.rig.group.rotation.z,
      THREE.MathUtils.clamp(steerInput, -1, 1) * 0.055 * speedFactor,
      10,
      dt
    );
    const wheelSpin = (v.speed / 0.42) * dt;
    for (let w = 0; w < v.rig.wheels.length; w++) {
      v.rig.wheels[w].rotation.x += wheelSpin;
    }
    v.rig.lidarSpinner.rotation.y += dt * 6;
    const thrustScale = this.boostTimer > 0 ? 1.55 : 0.8 + Math.abs(v.speed) / 50;
    v.rig.thrusterLeft.scale.setScalar(thrustScale);
    v.rig.thrusterRight.scale.setScalar(thrustScale);

    this.getDriverSeatWorld(this.activeVehicleIdx, this.charPos);
    this.charYaw = v.yaw;
    this.characterRig.root.position.copy(this.charPos);
    this.characterRig.root.rotation.y = v.yaw;
    this.characterRig.update(dt, steerInput * 2.5);

    soundEngine.updateEngineHum(Math.abs(v.speed) / 38, true);

    this.mpSendAccumulator += dt;
    if (this.mpSendAccumulator >= 0.05) {
      this.mpSendAccumulator = 0;
      this.multiplayer.sendInput({
        dt,
        moveX: steerInput,
        moveZ: forwardInput,
        cameraYaw: v.yaw,
        cameraPitch: 0,
        sprint: this.boostTimer > 0,
        crouch: false,
        jump: false,
        inVehicle: true,
        vehicleId: v.id,
        vehicleX: v.pos.x,
        vehicleZ: v.pos.z,
        vehicleYaw: v.yaw,
        weaponId: 'unarmed',
        aiming: false,
        firing: false,
        reloading: false,
      });
    }
  }

  private stepCamera(dt: number) {
    if (this.phase === 'title') {
      // Frame 3D character + squadmates cleanly on the right-center so the floating left Lobby panel leaves hero unobstructed
      const sway = Math.sin(this.elapsedTime * 0.35) * 0.65;
      _v1.set(2.1 + sway, 2.25, 28.2);
      this.camera.position.lerp(_v1, 1 - Math.exp(-4.0 * dt));
      _v2.set(2.2, 1.35, 21.8);
      this.camera.lookAt(_v2);
      return;
    }

    // Smooth yaw & pitch based on configurable cameraSmoothing (0 = instant, 1 = silky)
    const smoothRate = 34 - this.pcControls.cameraSmoothing * 20; // 14..34 rad/s damping
    this.smoothCamYaw = THREE.MathUtils.damp(this.smoothCamYaw, this.camYaw, smoothRate, dt);
    this.smoothCamPitch = THREE.MathUtils.damp(this.smoothCamPitch, this.camPitch, smoothRate, dt);

    if (this.controlMode === 'character') {
      const aiming = this.isAimingActive();
      if (
        (this.settings.characterCameraMode === 'first_person' || this.isSniperScoped) &&
        this.transitionType === 'none'
      ) {
        this.characterRig.getEyeWorldPosition(_v1);
        this.camera.position.copy(_v1);

        const lookDist = 14;
        const cosP = Math.cos(this.smoothCamPitch);
        _v2.set(
          _v1.x - Math.sin(this.smoothCamYaw) * cosP * lookDist,
          _v1.y - Math.sin(this.smoothCamPitch) * lookDist,
          _v1.z - Math.cos(this.smoothCamYaw) * cosP * lookDist
        );
        this.camera.lookAt(_v2);

        const targetFov = this.isSniperScoped ? (WEAPON_SPECS.sniper.scopeFov ?? 22) : aiming ? 48 : 66;
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
          this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
          this.camera.updateProjectionMatrix();
        }
        return;
      }

      // Over-the-shoulder BR 3rd-person camera (tightens slightly indoors)
      const shoulderHeight = this.isProne ? 0.62 : this.isCrouching ? 1.18 : aiming ? 1.56 : 1.54;
      const shoulderOffsetRight = aiming ? 0.56 : 0.44;
      const targetFollowDist = aiming ? 2.15 : this.isIndoors ? 2.95 : 3.85;
      this.lastThirdPersonDist = THREE.MathUtils.damp(
        this.lastThirdPersonDist,
        targetFollowDist,
        12,
        dt
      );

      const sinY = Math.sin(this.smoothCamYaw);
      const cosY = Math.cos(this.smoothCamYaw);
      const cosP = Math.cos(this.smoothCamPitch);
      const sinP = Math.sin(this.smoothCamPitch);

      _camTarget.set(
        this.charPos.x + cosY * shoulderOffsetRight,
        this.charPos.y + shoulderHeight,
        this.charPos.z - sinY * shoulderOffsetRight
      );

      const rawCamY = _camTarget.y + sinP * this.lastThirdPersonDist;
      const desiredX = _camTarget.x + sinY * cosP * this.lastThirdPersonDist;
      const desiredZ = _camTarget.z + cosY * cosP * this.lastThirdPersonDist;
      const camGroundFloor = this.getGroundHeightAt(desiredX, desiredZ, this.charPos.y) + 0.38;

      _camDesired.set(desiredX, Math.max(camGroundFloor, rawCamY), desiredZ);

      // Camera collision avoidance against buildings, interior walls, and gloo walls
      _rayOrigin.copy(_camTarget);
      _rayDir.subVectors(_camDesired, _camTarget);
      const desiredLen = _rayDir.length();
      if (desiredLen > 0.01) {
        _rayDir.divideScalar(desiredLen);
        this.camRaycaster.set(_rayOrigin, _rayDir);
        this.camRaycaster.near = 0.15;
        this.camRaycaster.far = desiredLen;
        const camObstacles: THREE.Object3D[] = [
          ...this.buildingMeshesForRay,
          ...this.glooWalls.map((g) => g.mesh),
        ];
        const hits = this.camRaycaster.intersectObjects(camObstacles, true);
        if (hits.length > 0 && hits[0].distance < desiredLen) {
          const safeDist = Math.max(0.55, hits[0].distance - 0.32);
          _camDesired.copy(_rayOrigin).addScaledVector(_rayDir, safeDist);
        }
      }

      if (this.shakeIntensity > 0.005) {
        _camDesired.x += (Math.random() - 0.5) * this.shakeIntensity * 0.5;
        _camDesired.y += (Math.random() - 0.5) * this.shakeIntensity * 0.4;
        this.shakeIntensity *= Math.exp(-9 * dt);
      } else {
        this.shakeIntensity = 0;
      }

      this.camera.position.lerp(_camDesired, 1 - Math.exp(-18 * dt));
      // Look straight down the over-the-shoulder aim ray so crosshair matches aim direction
      _v2.set(
        _camTarget.x - sinY * cosP * 36,
        _camTarget.y - sinP * 36,
        _camTarget.z - cosY * cosP * 36
      );
      this.camera.lookAt(_v2);

      const targetFov = aiming ? 48 : this.pcControls.thirdPersonFov;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 11, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Vehicle Camera Modes
    const activeV = this.vehicles[this.activeVehicleIdx];
    if (!activeV) return;

    if (this.settings.cameraMode === 'orbit') {
      if (!this.manualOrbitOverride) {
        this.controls.target.lerp(
          _v2.set(activeV.pos.x, activeV.pos.y + 1.8, activeV.pos.z),
          1 - Math.exp(-8 * dt)
        );
      }
      this.controls.update();
      return;
    }

    const isAerial = this.settings.cameraMode === 'aerial';
    const backDist = isAerial ? 26 : 11.5;
    const camHeight = activeV.pos.y + (isAerial ? 24 : 5.2);

    const sinY = Math.sin(activeV.yaw);
    const cosY = Math.cos(activeV.yaw);

    _v1.set(
      activeV.pos.x - sinY * backDist,
      camHeight,
      activeV.pos.z - cosY * backDist
    );

    if (this.shakeIntensity > 0.005) {
      _v1.x += (Math.random() - 0.5) * this.shakeIntensity;
      _v1.y += (Math.random() - 0.5) * this.shakeIntensity * 0.6;
      this.shakeIntensity *= Math.exp(-9 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.lerp(_v1, 1 - Math.exp(-8.5 * dt));

    const targetFov = this.boostTimer > 0 ? 74 : this.pcControls.thirdPersonFov + (Math.abs(activeV.speed) / 35) * 6;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    _v2.set(
      activeV.pos.x + sinY * 8,
      activeV.pos.y + (isAerial ? 1 : 2.1),
      activeV.pos.z + cosY * 8
    );
    this.camera.lookAt(_v2);
  }

  private getDistrictName(): string {
    const activeV = this.vehicles[this.activeVehicleIdx];
    const pos = this.controlMode === 'vehicle' && activeV ? activeV.pos : this.charPos;
    return getDistrictAt(pos.x, pos.z).name;
  }

  private buildWeaponHudState(): WeaponHudState {
    const spec = WEAPON_SPECS[this.lastSelectedWeapon];
    const store = this.ammoInventory[this.lastSelectedWeapon];
    const isReloading = this.reloadTimer > 0 && !this.holstered;
    return {
      activeWeapon: this.holstered ? 'unarmed' : this.activeWeapon,
      lastSelectedWeapon: this.lastSelectedWeapon,
      holstered: this.holstered,
      magAmmo: store.mag,
      reserveAmmo: store.reserve,
      magSize: spec.magSize,
      isReloading,
      reloadProgress: isReloading ? Math.max(0, Math.min(1, 1 - this.reloadTimer / spec.reloadSec)) : 0,
      isAiming: this.isAimingActive(),
      scopeZoomActive: this.isSniperScoped,
      crosshairSpread: Number(this.crosshairSpread.toFixed(2)),
      hitMarkerActive: this.hitMarkerTimer > 0,
      hitMarkerKill: this.hitMarkerKill,
      hitMarkerHeadshot: this.hitMarkerHeadshot,
      targetsDestroyed: this.targetsDestroyed,
    };
  }

  private recordTelemetry(measuredMs: number, dt: number) {
    this.frameWindow.push(measuredMs);
    if (this.frameWindow.length > 90) this.frameWindow.shift();
    this.totalSamples++;
    if (measuredMs > 28 && this.settings.fpsCap === 60) this.spikeCount++;
    else if (measuredMs > 42 && this.settings.fpsCap === 30) this.spikeCount++;

    this.adaptiveCooldown -= dt;
    if (
      this.settings.resolutionScale === 'auto' &&
      this.adaptiveCooldown <= 0 &&
      this.frameWindow.length >= 24
    ) {
      const avgMs = this.frameWindow.reduce((s, v) => s + v, 0) / this.frameWindow.length;
      const targetBudget = this.settings.fpsCap === 60 ? 17.5 : 34.0;
      if (avgMs > targetBudget && this.adaptiveScale > 0.65) {
        this.adaptiveScale = Math.max(0.65, this.adaptiveScale - 0.08);
        this.updatePixelRatio();
        this.adaptiveCooldown = 2.0;
      } else if (avgMs < targetBudget * 0.72 && this.adaptiveScale < 1.0) {
        this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.05);
        this.updatePixelRatio();
        this.adaptiveCooldown = 3.0;
      }
    }

    this.telemetryEmitTimer += dt;
    if (this.telemetryEmitTimer >= 0.08) {
      this.telemetryEmitTimer = 0;
      const len = this.frameWindow.length || 1;
      const sumMs = this.frameWindow.reduce((s, v) => s + v, 0);
      const avgMs = sumMs / len;
      const sorted = [...this.frameWindow].sort((a, b) => a - b);
      const p99 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.96))] || avgMs;
      const fps = Math.min(this.settings.fpsCap, Math.round(1000 / measuredMs));
      const avgFps = Math.min(this.settings.fpsCap, Number((1000 / avgMs).toFixed(1)));

      const device =
        ANDROID_DEVICE_TARGETS.find((d) => d.id === this.settings.deviceTargetId) ??
        ANDROID_DEVICE_TARGETS[1];
      const profile = GRAPHICS_PROFILES[this.settings.profile];
      const drawCalls = this.renderer.info.render.calls;
      const triangles = this.renderer.info.render.triangles;

      const profileRamMb =
        this.settings.profile === 'low'
          ? 1480
          : this.settings.profile === 'medium'
          ? 2150
          : this.settings.profile === 'high'
          ? 2780
          : 3180;
      const mpRamMb = this.settings.multiplayerLoad * 9.5;
      const resRamMb = this.adaptiveScale * 340;
      const estimatedRamMb = Math.round(profileRamMb + mpRamMb + resRamMb);

      const loadFactor =
        (this.settings.profile === 'ultra'
          ? 0.92
          : this.settings.profile === 'high'
          ? 0.8
          : this.settings.profile === 'medium'
          ? 0.62
          : 0.42) *
        (this.settings.multiplayerLoad === 64 ? 1.12 : 0.96) *
        (this.settings.apiBackend === 'gles32' ? 1.09 : 0.96);
      const gpuLoadPct = Math.min(99, Math.round(loadFactor * 88 * this.adaptiveScale));
      const thermalTempC = Number((33.5 + loadFactor * 9.8).toFixed(1));
      const batteryDrainPctPerHr = Number((10.5 + loadFactor * 11.4).toFixed(1));
      const mpSnap = this.multiplayer.getSnapshot();
      const networkRttMs = mpSnap.rttMs ?? (this.settings.multiplayerLoad === 64 ? 46 : 31);

      const activeV = this.vehicles[this.activeVehicleIdx];
      const speedKmh =
        this.controlMode === 'vehicle' && activeV
          ? Math.round(Math.abs(activeV.speed) * 4.2)
          : Math.round(Math.hypot(this.charVel.x, this.charVel.z) * 3.6);

      const nearDoorIdx =
        this.controlMode === 'character' && this.transitionType === 'none'
          ? this.findNearestDriverDoorIdx()
          : -1;
      const nearDoor = nearDoorIdx >= 0;
      const nearShellTooFar =
        this.controlMode === 'character' &&
        this.transitionType === 'none' &&
        !nearDoor &&
        this.isNearVehicleShell();

      const focusPos = this.controlMode === 'vehicle' && activeV ? activeV.pos : this.charPos;
      const lm = this.getNearbyLandmark(focusPos.x, focusPos.z);

      const nearbyLoot =
        this.controlMode === 'character'
          ? this.worldLoot
              .filter(
                (l) =>
                  Math.abs(l.y - this.charPos.y) <= 2.4 &&
                  Math.hypot(l.x - this.charPos.x, l.z - this.charPos.z) <= 5.5
              )
              .map((l) => ({ id: l.id, label: l.label, category: l.category }))
          : [];
      const closestLoot =
        this.controlMode === 'character'
          ? this.findNearestLootItem(this.charPos.x, this.charPos.y, this.charPos.z, 2.8)
          : null;
      const closestBuildingDoor =
        this.controlMode === 'character' && !nearDoor && !closestLoot
          ? this.findNearestDoor(2.75)
          : null;

      let nearbyWeaponLoot: LiveTelemetrySnapshot['nearbyWeaponLoot'] = null;
      if (closestLoot && closestLoot.category === 'weapon' && closestLoot.weaponId) {
        const decision = resolveWeaponPickupDecision(
          this.carriedWeapons,
          closestLoot.weaponId,
          this.holstered ? this.lastSelectedWeapon : this.activeWeapon
        );
        nearbyWeaponLoot = {
          id: closestLoot.id,
          weaponId: closestLoot.weaponId,
          name: WEAPON_SPECS[closestLoot.weaponId].name,
          damage: WEAPON_SPECS[closestLoot.weaponId].damage,
          slotsUsed: this.carriedWeapons.length,
          willDuplicate: decision.action === 'add_ammo',
          willSwapWith: decision.action === 'swap' ? decision.dropWeaponId : null,
        };
      }

      const animDisplay =
        this.currentUpperAnim !== 'none' && !this.holstered && this.transitionType === 'none'
          ? `${this.currentBaseAnim} + ${this.currentUpperAnim}`
          : this.currentBaseAnim;

      const missionDist = this.activeMission
        ? Math.round(Math.hypot(this.activeMission.targetX - focusPos.x, this.activeMission.targetZ - focusPos.z))
        : 0;

      const phaseCfg = SAFE_ZONE_PHASES[Math.min(this.safeZonePhase, SAFE_ZONE_PHASES.length - 1)];
      const outsideZone =
        Math.hypot(focusPos.x - this.safeZoneCenterX, focusPos.z - this.safeZoneCenterZ) >
        this.safeZoneRadius;

      const aliveHostileBots = this.enemyBots.filter((b) => b.alive && !b.isTeammate).length;
      const aliveTeammates = this.enemyBots.filter((b) => b.alive && b.isTeammate).length;
      const aliveCount =
        (this.matchOutcome === 'eliminated' ? 0 : 1) + aliveHostileBots + aliveTeammates;
      const teamAliveCount = (this.matchOutcome === 'eliminated' ? 0 : 1) + aliveTeammates;

      this.onTelemetry({
        fps,
        avgFps,
        frameTimeMs: Number(avgMs.toFixed(1)),
        p99SpikeMs: Number(p99.toFixed(1)),
        spikeCount: this.spikeCount,
        drawCalls,
        triangles,
        activeInstances:
          this.trafficInstanced.count +
          this.droneInstanced.count +
          this.treeCanopyInstanced.count,
        activeResolutionScale: Number(this.adaptiveScale.toFixed(2)),
        estimatedRamMb,
        gpuLoadPct,
        thermalTempC,
        batteryDrainPctPerHr,
        networkRttMs,
        profile: profile.id,
        fpsCap: this.settings.fpsCap,
        multiplayerLoad: this.settings.multiplayerLoad,
        apiBackend: this.settings.apiBackend,
        deviceTargetId: device.id,
        districtName:
          this.matchPhase === 'waiting'
            ? 'Offshore Staging Deck'
            : this.getDistrictName(),
        beaconsCollected: this.beaconsCollected,
        totalBeacons: this.beacons.length,
        speedKmh,
        sampleCount: this.totalSamples,
        controlMode: this.controlMode,
        characterAnimState: animDisplay,
        characterCameraMode: this.settings.characterCameraMode,
        canInteractVehicle: nearDoor,
        nearVehicleButTooFarForDoor: nearShellTooFar,
        isVehicleTransitioning: this.transitionType !== 'none',
        playerId: this.multiplayer.playerId,
        multiplayerStatus: mpSnap.status,
        remotePlayerCount: mpSnap.remotePlayers.length,
        weaponHud: this.buildWeaponHudState(),
        carriedWeapons: [...this.carriedWeapons],
        nearbyWeaponLoot,
        nearbyDoorPrompt: closestBuildingDoor
          ? `Press E · ${closestBuildingDoor.isOpen ? 'Close' : 'Open'} ${closestBuildingDoor.buildingName} Door`
          : null,
        health: Math.round(this.health),
        maxHealth: this.maxHealth,
        armor: Math.round(this.armor),
        maxArmor: this.maxArmor,
        stamina: Math.round(this.stamina),
        medkits: this.medkits,
        bandages: this.bandages,
        juices: this.juices,
        mushrooms: this.mushrooms,
        coconuts: this.coconuts,
        activeHotTimerSec: Number(this.activeHotTimerSec.toFixed(1)),
        walletCash: this.walletCash,
        isProne: this.isProne,
        isSniperScoped: this.isSniperScoped,
        wantedStars: this.wantedStars,
        wantedCooldownSec: Math.max(0, Math.round(this.wantedCooldownSec)),
        activePursuitUnits: this.policeUnits.filter((u) => u.state === 'pursuing' || u.state === 'stopped_dismounted').length,
        activeVehicleName: activeV?.name ?? 'Patrol Interceptor',
        nearbyVehicleName: nearDoorIdx >= 0 ? this.vehicles[nearDoorIdx].name : null,
        vehicleHp: Math.round(activeV?.hp ?? 100),
        vehicleFuel: Math.round(activeV?.fuel ?? 100),
        headlightsOn: this.headlightsOn,
        timeOfDay: this.timeOfDay,
        weatherMode: this.weatherMode,
        nearbyLandmarkPrompt: lm
          ? this.controlMode === 'vehicle' && lm.kind === 'garage'
            ? 'Press B/G (Horn) · Repair, Refuel & Respray ($100)'
            : this.controlMode === 'character' && !nearDoor && !closestLoot && !closestBuildingDoor
            ? lm.actionPrompt
            : null
          : null,
        activeBannerToast: this.activeBannerToast,
        matchPhase: this.matchPhase,
        matchMode: this.matchMode,
        matchSeed: this.matchSeed,
        fillAiTeammates: this.fillAiTeammates,
        waitingRemainingSec: Math.max(0, Math.ceil(this.waitingRemainingSec)),
        waitingPlayerCount:
          mpSnap.status === 'connected' && mpSnap.match
            ? mpSnap.match.playerCount
            : 1 + this.enemyBots.length,
        airDropPhase: this.airDropPhase,
        airplane: this.airplaneState ? { ...this.airplaneState } : null,
        teamAliveCount,
        isPointerLocked: this.isPointerLocked,
        isIndoors: this.isIndoors,
        interiorBuildingName: this.interiorBuildingName,
        helmetLevel: this.helmetLevel,
        helmetHp: Math.round(this.helmetHp),
        maxHelmetHp: this.maxHelmetHp,
        armorLevel: this.armorLevel,
        backpackLevel: this.backpackLevel,
        backpackCapacity: this.getBackpackCapacity(),
        glooWalls: this.glooWallsCount,
        grenades: this.grenadesCount,
        aliveCount,
        kills: this.kills,
        matchTimerSec: Math.round(this.matchTimerSec),
        matchOutcome: this.matchOutcome,
        nearbyLootPrompt:
          !nearDoor && closestLoot ? `Press E · Pick up ${closestLoot.label}` : null,
        nearbyLootItems: nearbyLoot,
        safeZone: {
          phase: this.safeZonePhase + 1,
          centerX: Math.round(this.safeZoneCenterX),
          centerZ: Math.round(this.safeZoneCenterZ),
          radius: Math.round(this.safeZoneRadius),
          nextCenterX: Math.round(this.safeZoneNextCenterX),
          nextCenterZ: Math.round(this.safeZoneNextCenterZ),
          nextRadius: Math.round(this.safeZoneNextRadius),
          shrinkTimerSec: Math.max(0, Math.round(this.safeZoneTimerSec)),
          isShrinking: this.safeZoneShrinking,
          outsideZone: this.matchPhase === 'active' ? outsideZone : false,
          damagePerSec: mpSnap.status === 'connected' && mpSnap.safeZone ? mpSnap.safeZone.damagePerSec : phaseCfg.dps,
        },
        mapPing: this.mapPing,
        mission: {
          active: this.activeMission !== null,
          title: this.activeMission?.title ?? 'No Active Contract',
          objective: this.activeMission?.objective ?? 'Press N or click Contract to start a mission',
          distanceM: missionDist,
          rewardCash: this.activeMission?.rewardCash ?? 0,
          completedCount: this.missionCompletedCount,
        },
        radar: {
          playerX: focusPos.x,
          playerZ: focusPos.z,
          playerYaw: this.controlMode === 'vehicle' && activeV ? activeV.yaw + Math.PI : this.camYaw,
          missionX: this.activeMission?.targetX ?? null,
          missionZ: this.activeMission?.targetZ ?? null,
          policeBlips: this.policeUnits
            .filter((u) => u.state === 'pursuing' || u.state === 'stopped_dismounted')
            .map((u) => ({ x: u.pos.x, z: u.pos.z })),
          enemyBlips: this.enemyBots
            .filter((b) => b.alive && Math.hypot(b.pos.x - focusPos.x, b.pos.z - focusPos.z) < 260)
            .map((b) => ({ x: b.pos.x, z: b.pos.z })),
          vehicleBlips: this.vehicles.map((vv) => ({ x: vv.pos.x, z: vv.pos.z, name: vv.name })),
          landmarkBlips: SERVICE_LANDMARKS.map((ll) => ({
            x: ll.x,
            z: ll.z,
            kind: ll.kind,
            name: ll.name,
          })),
          glooBlips: this.glooWalls.map((gg) => ({ x: gg.x, z: gg.z, yaw: gg.yaw })),
          lootBlips: this.worldLoot
            .filter((l) => Math.hypot(l.x - focusPos.x, l.z - focusPos.z) < 120)
            .slice(0, 24)
            .map((l) => ({ x: l.x, z: l.z, kind: l.kind })),
        },
      });
    }
  }

  public destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.exitPointerLock();
    this.multiplayer.disconnect();
    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    soundEngine.updateEngineHum(0, false);

    this.controls.dispose();
    this.vehicles.forEach((v) => v.rig.dispose());
    this.policeUnits.forEach((p) => {
      p.rig.dispose();
      p.officers.forEach((o) => o.rig.dispose());
    });
    this.enemyBots.forEach((b) => b.rig.dispose());
    this.squadShowcaseRigs.forEach((sr) => sr.rig.dispose());
    this.worldLoot.forEach((p) => this.disposeMeshGroup(p.mesh));
    this.glooWalls.forEach((g) => this.disposeMeshGroup(g.mesh));
    this.characterRig.dispose();
    this.combatTargets.forEach((t) => t.rig.dispose());
    for (const vis of this.remoteVisuals.values()) {
      vis.rig.dispose();
    }
    this.remoteVisuals.clear();
    this.textures.dispose();
    this.trackedGeos.forEach((g) => g.dispose());
    this.trackedMats.forEach((m) => m.dispose());
    if (this.envRT) this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
