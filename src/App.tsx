/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Backpack,
  Bomb,
  Building2,
  Car,
  Compass,
  Cross,
  Crosshair,
  DoorOpen,
  Flag,
  Fuel,
  HardDrive,
  Lightbulb,
  Map as MapIcon,
  Mouse,
  PackageOpen,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Sliders,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { BrMatchMode, MAX_HEALTH, WAITING_AREA_DURATION_SEC } from '../shared/brProtocol';
import { BottomControlDock } from './components/BottomControlDock';
import { DossierModal, DossierTab } from './components/DossierModal';
import { FullMapModal } from './components/FullMapModal';
import { HudEditorModal } from './components/HudEditorModal';
import { InventoryModal } from './components/InventoryModal';
import { LobbyModal } from './components/LobbyModal';
import { MiniMapRadar } from './components/MiniMapRadar';
import { MobileTouchControls } from './components/MobileTouchControls';
import { SettingsControlsModal } from './components/SettingsControlsModal';
import { soundEngine } from './game/audio';
import { CharacterOutfitId } from './game/characterTextures';
import {
  loadPcControls,
  matchesAction,
  PcControlSettings,
} from './game/controls';
import { CustomHudProfile, loadHudProfile } from './game/hudLayout';
import {
  CameraMode,
  CharacterCameraMode,
  EngineSettings,
  GamePhase,
  NextCityEngine,
  WeaponAmmoStore,
} from './game/NextCityEngine';
import {
  EquippedWeaponId,
  WEAPON_SLOT_ORDER,
  WEAPON_SPECS,
} from './game/weapons';
import { SERVICE_LANDMARKS } from './game/worldSystems';
import { MultiplayerSnapshotEvent } from './network/multiplayerClient';
import {
  createCityReport,
  deleteCityReport,
  DriveFileSummary,
  getAccessToken,
  googleSignIn,
  initAuth,
  listCityReports,
  logoutGoogle,
  NextCityReportPayload,
  readCityReport,
  updateCityReport,
} from './services/googleDrive';
import {
  ANDROID_DEVICE_TARGETS,
  BenchmarkRunResult,
  ChecklistItem,
  detectDefaultGraphicsProfile,
  evaluateReleaseGate,
  GRAPHICS_PROFILES,
  GraphicsProfileId,
  INITIAL_SPEC_CHECKLIST,
  LiveTelemetrySnapshot,
  normalizeGraphicsProfile,
} from './spec/androidSpec';

const INITIAL_SETTINGS: EngineSettings = {
  profile: 'medium',
  fpsCap: 60,
  multiplayerLoad: 32,
  apiBackend: 'vulkan',
  resolutionScale: 'auto',
  deviceTargetId: 'mid-8gb-vulkan',
  showPartitionGrid: false,
  cameraMode: 'chase',
  characterCameraMode: 'third_person',
  outfit: 'grove_classic',
};

const INITIAL_TELEMETRY: LiveTelemetrySnapshot = {
  fps: 60,
  avgFps: 60,
  frameTimeMs: 16.6,
  p99SpikeMs: 18.2,
  spikeCount: 0,
  drawCalls: 0,
  triangles: 0,
  activeInstances: 0,
  activeResolutionScale: 0.9,
  estimatedRamMb: 2510,
  gpuLoadPct: 58,
  thermalTempC: 38.4,
  batteryDrainPctPerHr: 16.2,
  networkRttMs: 31,
  profile: 'medium',
  fpsCap: 60,
  multiplayerLoad: 32,
  apiBackend: 'vulkan',
  deviceTargetId: 'mid-8gb-vulkan',
  districtName: 'Sector A · Civic Core',
  beaconsCollected: 0,
  totalBeacons: 12,
  speedKmh: 0,
  sampleCount: 0,
  controlMode: 'character',
  characterAnimState: 'pistolIdle',
  characterCameraMode: 'third_person',
  canInteractVehicle: true,
  nearVehicleButTooFarForDoor: false,
  isVehicleTransitioning: false,
  playerId: 'local-init',
  multiplayerStatus: 'disconnected',
  remotePlayerCount: 0,
  weaponHud: {
    activeWeapon: 'pistol',
    lastSelectedWeapon: 'pistol',
    holstered: false,
    magAmmo: WEAPON_SPECS.pistol.magSize,
    reserveAmmo: 48,
    magSize: WEAPON_SPECS.pistol.magSize,
    isReloading: false,
    reloadProgress: 0,
    isAiming: false,
    scopeZoomActive: false,
    crosshairSpread: 0.25,
    hitMarkerActive: false,
    hitMarkerKill: false,
    hitMarkerHeadshot: false,
    targetsDestroyed: 0,
  },
  carriedWeapons: ['pistol', 'melee'],
  nearbyWeaponLoot: null,
  nearbyDoorPrompt: null,
  health: MAX_HEALTH,
  maxHealth: MAX_HEALTH,
  armor: 50,
  maxArmor: 100,
  stamina: 100,
  medkits: 2,
  bandages: 2,
  juices: 1,
  mushrooms: 0,
  coconuts: 0,
  activeHotTimerSec: 0,
  walletCash: 500,
  isProne: false,
  isSniperScoped: false,
  wantedStars: 0,
  wantedCooldownSec: 0,
  activePursuitUnits: 0,
  activeVehicleName: 'Patrol Interceptor',
  nearbyVehicleName: 'Patrol Interceptor',
  vehicleHp: 100,
  vehicleFuel: 100,
  headlightsOn: true,
  timeOfDay: 'day',
  weatherMode: 'clear',
  nearbyLandmarkPrompt: null,
  activeBannerToast: null,
  matchPhase: 'lobby',
  matchMode: 'squad',
  matchSeed: 133742,
  fillAiTeammates: true,
  waitingRemainingSec: WAITING_AREA_DURATION_SEC,
  waitingPlayerCount: 50,
  airDropPhase: 'lobby',
  airplane: null,
  teamAliveCount: 4,
  isPointerLocked: false,
  isIndoors: false,
  interiorBuildingName: null,
  helmetLevel: 0,
  helmetHp: 0,
  maxHelmetHp: 0,
  armorLevel: 1,
  backpackLevel: 1,
  backpackCapacity: 8,
  glooWalls: 3,
  grenades: 2,
  aliveCount: 50,
  kills: 0,
  matchTimerSec: 0,
  matchOutcome: 'active',
  nearbyLootPrompt: null,
  nearbyLootItems: [],
  safeZone: {
    phase: 1,
    centerX: 0,
    centerZ: 0,
    radius: 1480,
    nextCenterX: 0,
    nextCenterZ: 0,
    nextRadius: 960,
    shrinkTimerSec: 600,
    isShrinking: false,
    outsideZone: false,
    damagePerSec: 1,
  },
  mapPing: null,
  mission: {
    active: false,
    title: 'Military Compound Recon',
    objective: 'Press N to start a city contract',
    distanceM: 0,
    rewardCash: 450,
    completedCount: 0,
  },
  radar: {
    playerX: -4,
    playerZ: 22,
    playerYaw: 0,
    missionX: null,
    missionZ: null,
    policeBlips: [],
    enemyBlips: [],
    vehicleBlips: [],
    landmarkBlips: SERVICE_LANDMARKS.map((lm) => ({
      x: lm.x,
      z: lm.z,
      kind: lm.kind,
      name: lm.name,
    })),
    glooBlips: [],
    lootBlips: [],
  },
};

function createDefaultAmmoSnapshot(): Record<EquippedWeaponId, WeaponAmmoStore> {
  return {
    pistol: { mag: WEAPON_SPECS.pistol.magSize, reserve: 48 },
    rifle: { mag: WEAPON_SPECS.rifle.magSize, reserve: 120 },
    shotgun: { mag: WEAPON_SPECS.shotgun.magSize, reserve: 32 },
    revolver: { mag: WEAPON_SPECS.revolver.magSize, reserve: 30 },
    smg: { mag: WEAPON_SPECS.smg.magSize, reserve: 120 },
    sniper: { mag: WEAPON_SPECS.sniper.magSize, reserve: 20 },
    melee: { mag: 0, reserve: 0 },
  };
}

function getCompassCardinal(yawRad: number): { label: string; deg: number } {
  const deg = Math.round(((((-yawRad * 180) / Math.PI) % 360) + 360) % 360);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(deg / 45) % 8;
  return { label: dirs[idx], deg };
}

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NextCityEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [settings, setSettings] = useState<EngineSettings>(() => {
    const det = detectDefaultGraphicsProfile();
    return {
      ...INITIAL_SETTINGS,
      profile: det.profile,
      fpsCap: det.fpsCap,
      deviceTargetId: det.deviceTargetId,
      apiBackend: GRAPHICS_PROFILES[det.profile].preferredApi,
    };
  });
  const [telemetry, setTelemetry] = useState<LiveTelemetrySnapshot>(INITIAL_TELEMETRY);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [touchHudEnabled, setTouchHudEnabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches;
  });

  // PC Controls, Sensitivity & BR Modals
  const [pcControls, setPcControls] = useState<PcControlSettings>(() => loadPcControls());
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ammoSnapshot, setAmmoSnapshot] = useState<Record<EquippedWeaponId, WeaponAmmoStore>>(
    createDefaultAmmoSnapshot
  );

  // Custom Free Fire-style Touch HUD Layout state (persisted in 3 slots)
  const [hudProfile, setHudProfile] = useState<CustomHudProfile>(() => loadHudProfile(1));
  const [hudEditorOpen, setHudEditorOpen] = useState(false);

  // Dossier / Benchmark / Spec / Multiplayer / Drive modal
  const [dossierOpen, setDossierOpen] = useState(false);
  const [dossierTab, setDossierTab] = useState<DossierTab>('benchmark');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(INITIAL_SPEC_CHECKLIST);
  const [unsupportedNotes, setUnsupportedNotes] = useState(
    'Log unsupported GPUs, drivers, or rendering features verified during compatibility testing.'
  );

  const [matchMode, setMatchMode] = useState<BrMatchMode>('squad');
  const [fillAiTeammates, setFillAiTeammates] = useState(true);
  const [showcaseWeapon, setShowcaseWeapon] = useState<EquippedWeaponId>('pistol');

  const [multiplayerState, setMultiplayerState] = useState<MultiplayerSnapshotEvent>({
    status: 'disconnected',
    playerId: 'local-init',
    callsign: 'Operator-01',
    serverUrl: '',
    rttMs: null,
    remotePlayers: [],
    chatMessages: [],
    worldPings: [],
    killFeed: [],
    safeZone: null,
    match: null,
    matchSeed: null,
    matchPhase: null,
    waitingRemainingSec: WAITING_AREA_DURATION_SEC,
    airplane: null,
    squad: null,
    friends: [],
    incomingRequests: [],
    squadInvites: [],
    lastError: null,
  });

  // 12-Second Automated Benchmark Audit State
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [benchmarkProgressPct, setBenchmarkProgressPct] = useState(0);
  const [latestBenchmark, setLatestBenchmark] = useState<BenchmarkRunResult | null>(null);
  const benchmarkSamplesRef = useRef<LiveTelemetrySnapshot[]>([]);
  const latestTelemetryRef = useRef<LiveTelemetrySnapshot>(INITIAL_TELEMETRY);
  const settingsRef = useRef<EngineSettings>(settings);

  // Google Drive Auth & Files State
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [needsDriveAuth, setNeedsDriveAuth] = useState(true);
  const [driveAuthLoading, setDriveAuthLoading] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [loadedReport, setLoadedReport] = useState<NextCityReportPayload | null>(null);

  // Mount isolated 3D WebGL engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new NextCityEngine(
      mount,
      settingsRef.current,
      (snap) => {
        latestTelemetryRef.current = snap;
        setTelemetry(snap);
      },
      undefined,
      (mpSnap) => {
        setMultiplayerState(mpSnap);
      }
    );
    engineRef.current = engine;
    setMultiplayerState(engine.multiplayer.getSnapshot());

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Sync Firebase Auth state listener
  useEffect(() => {
    const unsub = initAuth(
      (user) => {
        setDriveUser(user);
        setNeedsDriveAuth(false);
      },
      () => {
        setDriveUser(null);
        setNeedsDriveAuth(true);
      }
    );
    return () => unsub();
  }, []);

  const updateSettings = useCallback((patch: Partial<EngineSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      settingsRef.current = next;
      engineRef.current?.applySettings(next);
      return next;
    });
  }, []);

  const handleSetPhase = useCallback((nextPhase: GamePhase) => {
    setPhase(nextPhase);
    engineRef.current?.setPhase(nextPhase);
    engineRef.current?.applySettings({});
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const openDossier = useCallback(
    (tab: DossierTab) => {
      setDossierTab(tab);
      setDossierOpen(true);
      if (phase === 'playing') {
        handleSetPhase('paused');
      }
    },
    [phase, handleSetPhase]
  );

  const anyModalOpen =
    dossierOpen ||
    hudEditorOpen ||
    fullMapOpen ||
    inventoryOpen ||
    settingsOpen ||
    telemetry.matchOutcome !== 'active';

  useEffect(() => {
    engineRef.current?.setModalOpen(anyModalOpen);
  }, [anyModalOpen]);

  const refreshAmmoSnapshot = useCallback(() => {
    if (engineRef.current) {
      setAmmoSnapshot(engineRef.current.getAmmoSnapshot());
    }
  }, []);

  const handleChangePcControls = useCallback((next: PcControlSettings) => {
    setPcControls(next);
    engineRef.current?.setPcControls(next);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (phase === 'title' && !anyModalOpen && e.code === 'Enter') {
        e.preventDefault();
        soundEngine.playUiTick();
        setPhase('playing');
        void engineRef.current?.startMatchFlow({
          mode: matchMode,
          fillAiTeammates,
          online: multiplayerState.status === 'connected',
        });
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (hudEditorOpen) {
          setHudEditorOpen(false);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (fullMapOpen) {
          setFullMapOpen(false);
          return;
        }
        if (inventoryOpen) {
          setInventoryOpen(false);
          return;
        }
        if (dossierOpen) {
          setDossierOpen(false);
          return;
        }
        if (phase === 'playing') {
          handleSetPhase('paused');
        } else if (phase === 'paused') {
          handleSetPhase('playing');
        }
        return;
      }

      if (e.code === 'F1') {
        e.preventDefault();
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'F2') {
        e.preventDefault();
        setSettingsOpen((prev) => !prev);
      } else if (e.code === 'F8') {
        e.preventDefault();
        handleToggleMute();
      } else if (e.code === 'KeyB' && !matchesAction(pcControls, 'horn', e.code)) {
        if (dossierOpen) {
          setDossierOpen(false);
        } else {
          openDossier('benchmark');
        }
      } else if (phase === 'playing' && !hudEditorOpen && !settingsOpen && !dossierOpen) {
        if (matchesAction(pcControls, 'inventory', e.code) || e.code === 'Tab') {
          e.preventDefault();
          refreshAmmoSnapshot();
          setFullMapOpen(false);
          setInventoryOpen((prev) => !prev);
        } else if (matchesAction(pcControls, 'map', e.code)) {
          e.preventDefault();
          setInventoryOpen(false);
          setFullMapOpen((prev) => !prev);
        } else if (matchesAction(pcControls, 'cameraToggle', e.code) && !anyModalOpen) {
          if (latestTelemetryRef.current.controlMode === 'character') {
            const nextCharCam: CharacterCameraMode =
              settingsRef.current.characterCameraMode === 'third_person'
                ? 'first_person'
                : 'third_person';
            updateSettings({ characterCameraMode: nextCharCam });
          } else {
            const order: CameraMode[] = ['chase', 'orbit', 'aerial'];
            const idx = order.indexOf(settingsRef.current.cameraMode);
            updateSettings({ cameraMode: order[(idx + 1) % order.length] });
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    anyModalOpen,
    dossierOpen,
    hudEditorOpen,
    fullMapOpen,
    inventoryOpen,
    settingsOpen,
    pcControls,
    handleSetPhase,
    handleToggleMute,
    openDossier,
    refreshAmmoSnapshot,
    updateSettings,
    matchMode,
    fillAiTeammates,
    multiplayerState.status,
  ]);

  // 12-Second Compatibility Benchmark Audit Loop
  useEffect(() => {
    if (!benchmarkRunning) return;
    benchmarkSamplesRef.current = [latestTelemetryRef.current];
    const startMs = performance.now();
    const durationMs = 12000;

    const timer = window.setInterval(() => {
      const elapsed = performance.now() - startMs;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setBenchmarkProgressPct(pct);
      benchmarkSamplesRef.current.push(latestTelemetryRef.current);

      if (elapsed >= durationMs) {
        window.clearInterval(timer);
        setBenchmarkRunning(false);
        setBenchmarkProgressPct(100);

        const samples = benchmarkSamplesRef.current;
        const n = samples.length || 1;
        const avgFps = samples.reduce((s, x) => s + x.avgFps, 0) / n;
        const minFps = samples.reduce((m, x) => Math.min(m, x.fps), 999);
        const avgFrameTimeMs = samples.reduce((s, x) => s + x.frameTimeMs, 0) / n;
        const maxSpikeMs = samples.reduce((m, x) => Math.max(m, x.p99SpikeMs), 0);
        const spikeCount = Math.max(0, samples[n - 1].spikeCount - samples[0].spikeCount);
        const peakRamMb = samples.reduce((m, x) => Math.max(m, x.estimatedRamMb), 0);
        const avgDrawCalls = Math.round(samples.reduce((s, x) => s + x.drawCalls, 0) / n);
        const peakThermalC = samples.reduce((m, x) => Math.max(m, x.thermalTempC), 0);

        const cur = settingsRef.current;
        const device =
          ANDROID_DEVICE_TARGETS.find((d) => d.id === cur.deviceTargetId) ??
          ANDROID_DEVICE_TARGETS[1];
        const gate = evaluateReleaseGate(
          avgFps,
          maxSpikeMs,
          spikeCount,
          peakRamMb,
          device,
          cur.fpsCap
        );

        setLatestBenchmark({
          id: `run-${Date.now()}`,
          timestampIso: new Date().toISOString(),
          durationSec: 12,
          profile: cur.profile,
          fpsCap: cur.fpsCap,
          multiplayerLoad: cur.multiplayerLoad,
          apiBackend: cur.apiBackend,
          deviceTargetId: device.id,
          deviceTargetName: device.name,
          avgFps: Number(avgFps.toFixed(1)),
          minFps: Number(minFps.toFixed(1)),
          avgFrameTimeMs: Number(avgFrameTimeMs.toFixed(1)),
          maxSpikeMs: Number(maxSpikeMs.toFixed(1)),
          spikeCount,
          peakRamMb,
          avgDrawCalls,
          peakThermalC: Number(peakThermalC.toFixed(1)),
          ...gate,
        });
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [benchmarkRunning]);

  // Google Drive Actions
  const refreshDriveFiles = useCallback(async () => {
    if (!getAccessToken()) {
      setNeedsDriveAuth(true);
      return;
    }
    setDriveBusy(true);
    setDriveError(null);
    try {
      const files = await listCityReports();
      setDriveFiles(files);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to list Google Drive files.';
      if (msg === 'AUTH_REQUIRED' || msg === 'AUTH_EXPIRED') {
        setNeedsDriveAuth(true);
      } else {
        setDriveError(msg);
      }
    } finally {
      setDriveBusy(false);
    }
  }, []);

  const handleDriveSignIn = async () => {
    setDriveAuthLoading(true);
    setDriveError(null);
    try {
      const { user } = await googleSignIn();
      setDriveUser(user);
      setNeedsDriveAuth(false);
      await refreshDriveFiles();
    } catch (err: unknown) {
      setDriveError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setDriveAuthLoading(false);
    }
  };

  const handleDriveSignOut = async () => {
    await logoutGoogle();
    setDriveUser(null);
    setNeedsDriveAuth(true);
    setDriveFiles([]);
    setLoadedReport(null);
  };

  const buildReportPayload = (title: string): NextCityReportPayload => ({
    schemaVersion: '1.0',
    app: 'NEXT CITY',
    reportTitle: title,
    exportedAtIso: new Date().toISOString(),
    authorEmail: driveUser?.email ?? null,
    unsupportedNotes,
    liveTelemetry: telemetry,
    latestBenchmark,
    checklist,
  });

  const handleDriveSaveNew = async (title: string) => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const payload = buildReportPayload(title);
      await createCityReport(
        title,
        `NEXT CITY ${GRAPHICS_PROFILES[telemetry.profile].label} compatibility report`,
        payload
      );
      await refreshDriveFiles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save report to Google Drive.';
      if (msg === 'AUTH_REQUIRED' || msg === 'AUTH_EXPIRED') {
        setNeedsDriveAuth(true);
      } else {
        setDriveError(msg);
      }
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDriveOverwrite = async (file: DriveFileSummary) => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const payload = buildReportPayload(file.name.replace(/\.json$/i, ''));
      await updateCityReport(file.id, payload);
      await refreshDriveFiles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update Google Drive file.';
      if (msg === 'AUTH_REQUIRED' || msg === 'AUTH_EXPIRED') {
        setNeedsDriveAuth(true);
      } else {
        setDriveError(msg);
      }
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDriveLoadFile = async (file: DriveFileSummary) => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const data = await readCityReport(file.id);
      setLoadedReport(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to open Google Drive report.';
      if (msg === 'AUTH_REQUIRED' || msg === 'AUTH_EXPIRED') {
        setNeedsDriveAuth(true);
      } else {
        setDriveError(msg);
      }
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDriveDeleteFile = async (file: DriveFileSummary) => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      await deleteCityReport(file.id);
      setLoadedReport((prev) =>
        prev && prev.reportTitle === file.name.replace(/\.json$/i, '') ? null : prev
      );
      await refreshDriveFiles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete Google Drive file.';
      if (msg === 'AUTH_REQUIRED' || msg === 'AUTH_EXPIRED') {
        setNeedsDriveAuth(true);
      } else {
        setDriveError(msg);
      }
    } finally {
      setDriveBusy(false);
    }
  };

  const handleApplyLoadedReportSettings = (report: NextCityReportPayload) => {
    updateSettings({
      profile: normalizeGraphicsProfile(report.liveTelemetry.profile),
      fpsCap: report.liveTelemetry.fpsCap,
      multiplayerLoad: report.liveTelemetry.multiplayerLoad,
      apiBackend: report.liveTelemetry.apiBackend,
      deviceTargetId: report.liveTelemetry.deviceTargetId,
    });
    if (report.checklist?.length) {
      setChecklist(report.checklist);
    }
    if (typeof report.unsupportedNotes === 'string') {
      setUnsupportedNotes(report.unsupportedNotes);
    }
  };

  const profiles: GraphicsProfileId[] = ['low', 'medium', 'high', 'ultra'];
  const outfits: { id: CharacterOutfitId; label: string }[] = [
    { id: 'grove_classic', label: 'Grove Tank' },
    { id: 'coastal_aloha', label: 'Coastal Aloha' },
    { id: 'street_overshirt', label: 'Street Green' },
  ];

  const activeSpec = WEAPON_SPECS[telemetry.weaponHud.lastSelectedWeapon];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090d14]">
      {/* Isolated WebGL Mount Container */}
      <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

      {/* 3D BATTLE ROYALE LOBBY OVERLAY */}
      {phase === 'title' && (
        <LobbyModal
          settings={settings}
          matchMode={matchMode}
          fillAiTeammates={fillAiTeammates}
          showcaseWeapon={showcaseWeapon}
          multiplayerState={multiplayerState}
          driveSynced={Boolean(driveUser && !needsDriveAuth)}
          onChangeMode={(mode) => {
            setMatchMode(mode);
            engineRef.current?.setMatchLobbyConfig(mode, fillAiTeammates);
          }}
          onToggleFillAi={(fill) => {
            setFillAiTeammates(fill);
            engineRef.current?.setMatchLobbyConfig(matchMode, fill);
          }}
          onPreviewWeapon={(w) => {
            setShowcaseWeapon(w);
            engineRef.current?.previewWeapon(w);
          }}
          onUpdateSettings={updateSettings}
          onStartMatch={(online) => {
            soundEngine.playUiTick();
            setPhase('playing');
            void engineRef.current?.startMatchFlow({
              mode: matchMode,
              fillAiTeammates,
              online,
            });
          }}
          onOpenControls={() => setSettingsOpen(true)}
          onOpenHudEditor={() => setHudEditorOpen(true)}
          onOpenBenchmark={() => openDossier('benchmark')}
          onOpenDrive={() => openDossier('drive')}
          onConnectOnline={async (callsign) => {
            engineRef.current?.multiplayer.setProfile(callsign, settings.outfit);
            await engineRef.current?.multiplayer.connectSameOrigin();
          }}
          onSendFriendRequest={(target) =>
            engineRef.current
              ? engineRef.current.multiplayer.sendFriendRequest(target)
              : Promise.resolve({ ok: false, error: 'Engine initializing' })
          }
          onRespondFriendRequest={async (reqId, accept) => {
            await engineRef.current?.multiplayer.respondFriendRequest(reqId, accept);
          }}
          onCreateSquad={async (mode) => {
            await engineRef.current?.multiplayer.createSquad(mode);
          }}
          onJoinSquad={(code) =>
            engineRef.current
              ? engineRef.current.multiplayer.joinSquadByCode(code)
              : Promise.resolve({ ok: false, error: 'Engine initializing' })
          }
          onInviteFriend={(fid) =>
            engineRef.current
              ? engineRef.current.multiplayer.inviteFriendToSquad(fid)
              : Promise.resolve({ ok: false, error: 'Engine initializing' })
          }
          onRespondSquadInvite={async (invId, accept) => {
            await engineRef.current?.multiplayer.respondSquadInvite(invId, accept);
          }}
          onSetSquadReady={async (ready) => {
            await engineRef.current?.multiplayer.setSquadReady(ready);
          }}
          onLeaveSquad={async () => {
            await engineRef.current?.multiplayer.leaveSquad();
          }}
        />
      )}

      {/* PLAYING HUD */}
      {phase !== 'title' && (
        <>
          <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-4 p-4">
            {/* Top-Left Perimeter Telemetry Cluster + Active Mission Tracker */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-700/80 bg-[#0b1019]/92 px-4 py-2.5 shadow-lg">
                <div>
                  <div className="text-[11px] text-slate-400">{telemetry.districtName}</div>
                  <div className="font-display text-sm font-semibold text-white">
                    Beacons{' '}
                    <span className="font-mono-tabular text-sky-400">
                      {telemetry.beaconsCollected} / {telemetry.totalBeacons}
                    </span>
                  </div>
                </div>

                <div className="h-7 w-px bg-slate-800" />

                <div className="flex items-baseline gap-4">
                  <div>
                    <div className="text-[10px] text-slate-400">
                      {telemetry.controlMode === 'vehicle' ? telemetry.activeVehicleName : 'On Foot'}
                    </div>
                    <div className="font-mono-tabular text-sm font-semibold text-white">
                      {telemetry.speedKmh} <span className="text-[11px] text-slate-400">km/h</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">State</div>
                    <div className="font-mono-tabular text-xs font-medium text-sky-300">
                      {telemetry.controlMode === 'vehicle' ? 'driving' : telemetry.characterAnimState}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">FPS / Frame</div>
                    <div className="font-mono-tabular text-sm font-semibold text-white">
                      {telemetry.avgFps.toFixed(0)}{' '}
                      <span className="text-[11px] text-slate-400">
                        ({telemetry.frameTimeMs.toFixed(1)} ms)
                      </span>
                    </div>
                  </div>
                  <div className="hidden sm:block">
                    <div className="text-[10px] text-slate-400">RAM / Traffic</div>
                    <div className="font-mono-tabular text-sm font-semibold text-slate-200">
                      {telemetry.estimatedRamMb} MB · {telemetry.multiplayerLoad}A
                    </div>
                  </div>
                </div>
              </div>

              {/* Active Mission Contract Card */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto flex max-w-sm items-center justify-between gap-3 rounded-lg border border-slate-700/80 bg-[#0b1019]/92 px-3 py-1.5 text-xs shadow"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Flag
                    className={`h-3.5 w-3.5 shrink-0 ${
                      telemetry.mission.active ? 'text-amber-400' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-white">
                      {telemetry.mission.active
                        ? telemetry.mission.title
                        : `Contracts Completed: ${telemetry.mission.completedCount}`}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {telemetry.mission.active
                        ? `${telemetry.mission.objective} · ${telemetry.mission.distanceM}m (+$${telemetry.mission.rewardCash})`
                        : 'Press N or click Start to accept next contract'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.startOrCycleMission()}
                  className="shrink-0 rounded border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/25"
                >
                  {telemetry.mission.active ? 'Cycle' : 'Start (N)'}
                </button>
              </div>
            </div>

            {/* Top-Center Battle Royale Match / Waiting Area / Compass & Safe Zone Bar */}
            {phase === 'playing' && telemetry.matchPhase === 'waiting' && (
              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-3 rounded-xl border border-sky-500/60 bg-[#0b1019]/95 px-4 py-2 text-xs shadow-xl">
                  <span className="font-display font-bold tracking-wider text-sky-300">
                    PRE-MATCH WAITING AREA
                  </span>
                  <div className="h-4 w-px bg-slate-800" />
                  <span className="flex items-center gap-1.5 font-mono-tabular font-semibold text-white">
                    <Users className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{telemetry.waitingPlayerCount} Players</span>
                  </span>
                  <div className="h-4 w-px bg-slate-800" />
                  <span className="font-mono-tabular text-sm font-bold text-amber-300">
                    LAUNCH IN {telemetry.waitingRemainingSec}s
                  </span>
                </div>
                <div className="rounded bg-[#0b1019]/85 px-3 py-0.5 text-[11px] text-slate-300">
                  Offshore Staging Deck · Walk, sprint, jump &amp; warm up before boarding aircraft
                </div>
              </div>
            )}

            {phase === 'playing' && telemetry.matchPhase !== 'waiting' && (() => {
              const compass = getCompassCardinal(telemetry.radar.playerYaw);
              return (
                <div className="hidden flex-col items-center gap-1.5 xl:flex">
                  <div className="flex items-center gap-3 rounded-lg border border-slate-700/80 bg-[#0b1019]/92 px-3.5 py-2 text-xs shadow-lg">
                    <div className="flex items-center gap-1.5 font-mono-tabular font-bold text-sky-300">
                      <Compass className="h-3.5 w-3.5 text-sky-400" />
                      <span>
                        {compass.label} {compass.deg}°
                      </span>
                    </div>

                    <div className="h-4 w-px bg-slate-800" />

                    <div className="flex items-center gap-1.5 font-mono-tabular font-semibold text-white">
                      <Users className="h-3.5 w-3.5 text-emerald-400" />
                      <span>{telemetry.aliveCount} Alive</span>
                    </div>

                    <div className="flex items-center gap-1.5 font-mono-tabular font-semibold text-amber-300">
                      <Skull className="h-3.5 w-3.5 text-rose-400" />
                      <span>{telemetry.kills} Kills</span>
                    </div>

                    <div className="h-4 w-px bg-slate-800" />

                    <div className="font-mono-tabular text-slate-300">
                      {formatClock(telemetry.matchTimerSec)}
                    </div>

                    <div className="h-4 w-px bg-slate-800" />

                    <div
                      className={`font-mono-tabular font-semibold ${
                        telemetry.safeZone.isShrinking ? 'text-rose-400' : 'text-sky-300'
                      }`}
                    >
                      Zone {telemetry.safeZone.phase} · {Math.ceil(telemetry.safeZone.shrinkTimerSec)}s
                    </div>

                    {telemetry.isIndoors && telemetry.interiorBuildingName && (
                      <>
                        <div className="h-4 w-px bg-slate-800" />
                        <div className="flex items-center gap-1 font-semibold text-emerald-300">
                          <DoorOpen className="h-3.5 w-3.5" />
                          <span>{telemetry.interiorBuildingName}</span>
                        </div>
                      </>
                    )}
                  </div>

                  {telemetry.safeZone.outsideZone && (
                    <div className="flex items-center gap-1.5 rounded-md border border-rose-500/80 bg-rose-950/90 px-3 py-1 text-[11px] font-bold text-rose-200 shadow">
                      <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                      <span>
                        OUTSIDE SAFE ZONE ({telemetry.safeZone.damagePerSec} HP/s) — MOVE INSIDE BLUE CIRCLE
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Top-Right Compact Action Buttons */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => {
                  setInventoryOpen(false);
                  setFullMapOpen((v) => !v);
                }}
                title="Open 3.2 km Tactical Map (M)"
                className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0b1019]/92 px-2.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <MapIcon className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">Map</span>
              </button>

              {!touchHudEnabled && phase === 'playing' && (
                <button
                  type="button"
                  onClick={() => {
                    if (telemetry.isPointerLocked) {
                      document.exitPointerLock?.();
                    } else {
                      engineRef.current?.requestPointerLockFromUi();
                    }
                  }}
                  title={
                    telemetry.isPointerLocked
                      ? 'Mouse Look Locked (Press ESC or Click to Release)'
                      : 'Click to Lock Mouse Look for Shooter Camera'
                  }
                  className={`hidden items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap lg:flex ${
                    telemetry.isPointerLocked
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700/80 bg-[#0b1019]/92 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <Mouse className="h-3.5 w-3.5" />
                  <span>{telemetry.isPointerLocked ? 'Mouse Locked (ESC)' : 'Lock Look'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  refreshAmmoSnapshot();
                  setFullMapOpen(false);
                  setInventoryOpen((v) => !v);
                }}
                title="Open Backpack & Loadout (Tab)"
                className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0b1019]/92 px-2.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <Backpack className="h-3.5 w-3.5 text-amber-400" />
                <span className="hidden sm:inline">Bag</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="PC Controls & Keybindings (F2)"
                className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0b1019]/92 px-2.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <Sliders className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden md:inline">Controls</span>
              </button>

              <button
                type="button"
                onClick={() => openDossier('benchmark')}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0b1019]/92 px-2.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <Activity className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">Spec &amp; Drive</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                title="Mute / Unmute Audio (F8)"
                className="rounded-lg border border-slate-700/80 bg-[#0b1019]/92 p-2 text-slate-300 transition-colors hover:text-white"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => handleSetPhase(phase === 'playing' ? 'paused' : 'playing')}
                aria-label="Pause simulation"
                className="rounded-lg border border-slate-700/80 bg-[#0b1019]/92 p-2 text-slate-300 transition-colors hover:text-white"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* World Toast Banner (Evac / Mission Rewards / Garage Respray / Pickups) */}
          {phase === 'playing' && telemetry.activeBannerToast && (
            <div className="pointer-events-none fixed left-1/2 top-24 z-20 -translate-x-1/2 rounded-lg border border-amber-400/60 bg-[#0b1019]/95 px-4 py-1.5 text-xs font-semibold text-amber-300 shadow-xl">
              {telemetry.activeBannerToast}
            </div>
          )}

          {/* Pointer Lock Status & Toggle Pill (Desktop only, when unlocked and playing) */}
          {phase === 'playing' &&
            !touchHudEnabled &&
            !telemetry.isPointerLocked &&
            !anyModalOpen && (
              <button
                type="button"
                onClick={() => engineRef.current?.requestPointerLockFromUi()}
                className="pointer-events-auto fixed bottom-24 right-4 z-20 hidden items-center gap-1.5 rounded-lg border border-sky-500/50 bg-[#0b1019]/92 px-3 py-1.5 text-[11px] font-medium text-slate-200 shadow hover:bg-slate-800 lg:flex"
              >
                <Mouse className="h-3.5 w-3.5 text-sky-400" />
                <span>Click viewport or here to Lock Mouse Look · ESC unlocks</span>
              </button>
            )}

          {/* Top-Right 7-Weapon Arsenal & Ammo HUD (On Foot) */}
          {phase === 'playing' && telemetry.controlMode === 'character' && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto fixed right-4 top-16 z-20 w-72 rounded-xl border border-slate-700/80 bg-[#0b1019]/92 p-3 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                  <Crosshair className="h-3.5 w-3.5 text-sky-400" />
                  <span className="truncate">
                    {telemetry.weaponHud.holstered
                      ? 'Holstered (Unarmed)'
                      : activeSpec.name}
                  </span>
                </div>
                <span className="font-mono-tabular text-[10px] text-amber-400 shrink-0">
                  {telemetry.weaponHud.targetsDestroyed} Hits
                </span>
              </div>

              {/* Ammo Counter + Quick Actions */}
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <div className="font-mono-tabular text-2xl font-bold leading-none text-white">
                  {telemetry.weaponHud.holstered
                    ? '--'
                    : activeSpec.isMelee
                    ? 'BLADE'
                    : telemetry.weaponHud.magAmmo}
                  {!activeSpec.isMelee && (
                    <span className="ml-1 text-sm font-normal text-slate-400">
                      / {telemetry.weaponHud.reserveAmmo}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {activeSpec.hasScope && !telemetry.weaponHud.holstered && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleScope()}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                        telemetry.isSniperScoped
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                      }`}
                    >
                      Scope
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerMelee()}
                    className="flex items-center gap-0.5 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:text-white"
                  >
                    <Swords className="h-2.5 w-2.5" />
                    <span>F</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerReload()}
                    className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:text-white"
                  >
                    R
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleHolsterWeapon()}
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                      telemetry.weaponHud.holstered
                        ? 'border-amber-500/70 bg-amber-500/20 text-amber-300'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    {telemetry.weaponHud.holstered ? 'X Draw' : 'X'}
                  </button>
                </div>
              </div>

              {/* Reload Progress Bar */}
              {telemetry.weaponHud.isReloading && (
                <div className="mt-2">
                  <div className="mb-0.5 flex justify-between text-[10px] text-sky-300">
                    <span>Reloading...</span>
                    <span className="font-mono-tabular">
                      {Math.round(telemetry.weaponHud.reloadProgress * 100)}%
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-sky-400 transition-all duration-75"
                      style={{ width: `${Math.round(telemetry.weaponHud.reloadProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* 3 Carried Weapon Slots [1..3] */}
              <div className="mt-2.5 grid grid-cols-3 gap-1">
                {[0, 1, 2].map((slotIdx) => {
                  const wid = telemetry.carriedWeapons[slotIdx];
                  if (!wid) {
                    return (
                      <div
                        key={`empty-slot-${slotIdx}`}
                        className="rounded-md border border-dashed border-slate-800 bg-slate-900/40 px-1 py-1 text-center text-[10px] text-slate-500"
                      >
                        {slotIdx + 1}·Empty
                      </div>
                    );
                  }
                  const spec = WEAPON_SPECS[wid];
                  const selected =
                    !telemetry.weaponHud.holstered &&
                    telemetry.weaponHud.activeWeapon === wid;
                  return (
                    <button
                      key={`${wid}-${slotIdx}`}
                      type="button"
                      onClick={() => engineRef.current?.equipWeaponSlot(wid)}
                      className={`rounded-md border px-1 py-1 text-center text-[10px] font-medium transition-colors ${
                        selected
                          ? 'border-sky-400 bg-sky-500 font-semibold text-slate-950'
                          : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {slotIdx + 1}·{spec.shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* BR Utility Quick-Slots: Gloo Wall (G), Frag Grenade (Q), Medkit (H) */}
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.deployGlooWall()}
                  disabled={telemetry.glooWalls <= 0}
                  title="Deploy Gloo Wall Shield (G)"
                  className="flex items-center justify-center gap-1 rounded-md border border-cyan-500/50 bg-cyan-500/15 py-1 font-mono-tabular text-[10px] font-semibold text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-40"
                >
                  <Shield className="h-3 w-3" />
                  <span>G · {telemetry.glooWalls}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.throwGrenade()}
                  disabled={telemetry.grenades <= 0}
                  title="Throw Frag Grenade (Q)"
                  className="flex items-center justify-center gap-1 rounded-md border border-amber-500/50 bg-amber-500/15 py-1 font-mono-tabular text-[10px] font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-40"
                >
                  <Bomb className="h-3 w-3" />
                  <span>Q · {telemetry.grenades}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.useMedkit()}
                  disabled={telemetry.medkits <= 0 || telemetry.health >= telemetry.maxHealth}
                  title="Use Medkit (H)"
                  className="flex items-center justify-center gap-1 rounded-md border border-emerald-500/50 bg-emerald-500/15 py-1 font-mono-tabular text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
                >
                  <Cross className="h-3 w-3" />
                  <span>H · {telemetry.medkits}</span>
                </button>
              </div>
            </div>
          )}

          {/* Top-Right Vehicle Status HUD (When Driving) */}
          {phase === 'playing' && telemetry.controlMode === 'vehicle' && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto fixed right-4 top-16 z-20 w-64 rounded-xl border border-slate-700/80 bg-[#0b1019]/92 p-3 shadow-xl"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span className="flex items-center gap-1.5">
                  <Car className="h-3.5 w-3.5 text-sky-400" />
                  <span>{telemetry.activeVehicleName}</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-amber-300">
                  {telemetry.speedKmh} km/h
                </span>
              </div>

              <div className="mt-2 space-y-1.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <Wrench className="h-3 w-3 text-emerald-400" />
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${Math.max(0, Math.min(100, telemetry.vehicleHp))}%` }}
                    />
                  </div>
                  <span className="w-8 text-right font-mono-tabular text-slate-200">
                    {Math.round(telemetry.vehicleHp)}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Fuel className="h-3 w-3 text-amber-400" />
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.max(0, Math.min(100, telemetry.vehicleFuel))}%` }}
                    />
                  </div>
                  <span className="w-8 text-right font-mono-tabular text-slate-200">
                    {Math.round(telemetry.vehicleFuel)}%
                  </span>
                </div>
              </div>

              <div className="mt-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerCarHorn()}
                  className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-200 hover:bg-slate-800"
                >
                  G · Horn / Respray
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleHeadlights()}
                  className={`flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium ${
                    telemetry.headlightsOn
                      ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  <Lightbulb className="h-3 w-3" />
                  <span>L</span>
                </button>
              </div>
            </div>
          )}

          {/* Sniper Scope Vignette + Mil-Dot Crosshair Overlay */}
          {phase === 'playing' && telemetry.isSniperScoped && (
            <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at center, transparent 22%, rgba(4, 7, 12, 0.96) 36%)',
                }}
              />
              <div className="relative h-[46vmin] w-[46vmin] rounded-full border-2 border-slate-700/90">
                <div className="absolute inset-x-0 top-1/2 h-px bg-emerald-400/70" />
                <div className="absolute inset-y-0 left-1/2 w-px bg-emerald-400/70" />
                <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500" />
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 font-mono-tabular text-[10px] font-semibold text-emerald-300">
                  MK-14 · 8x OPTIC
                </span>
              </div>
            </div>
          )}

          {/* Dynamic Center Crosshair & Headshot/Kill Hit-Marker */}
          {phase === 'playing' &&
            telemetry.controlMode === 'character' &&
            !telemetry.isVehicleTransitioning &&
            !telemetry.isSniperScoped &&
            (!telemetry.weaponHud.holstered || settings.characterCameraMode === 'first_person') && (() => {
              const gapPx = Math.round(
                telemetry.weaponHud.isAiming
                  ? 4 + telemetry.weaponHud.crosshairSpread * 6
                  : 7 + telemetry.weaponHud.crosshairSpread * 14
              );
              const colorClass = telemetry.weaponHud.isAiming ? 'bg-amber-300' : 'bg-white/90';
              return (
                <div className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
                  <div className="h-1 w-1 rounded-full bg-white/95 shadow" />

                  {!telemetry.weaponHud.holstered && (
                    <>
                      <div
                        className={`absolute left-1/2 w-[2px] h-2 -translate-x-1/2 ${colorClass}`}
                        style={{ bottom: `${gapPx}px` }}
                      />
                      <div
                        className={`absolute left-1/2 w-[2px] h-2 -translate-x-1/2 ${colorClass}`}
                        style={{ top: `${gapPx}px` }}
                      />
                      <div
                        className={`absolute top-1/2 h-[2px] w-2 -translate-y-1/2 ${colorClass}`}
                        style={{ right: `${gapPx}px` }}
                      />
                      <div
                        className={`absolute top-1/2 h-[2px] w-2 -translate-y-1/2 ${colorClass}`}
                        style={{ left: `${gapPx}px` }}
                      />
                    </>
                  )}

                  {telemetry.weaponHud.hitMarkerActive && (
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                      {[45, 135, 225, 315].map((deg) => (
                        <div
                          key={deg}
                          className={`absolute h-2.5 w-[2px] origin-bottom ${
                            telemetry.weaponHud.hitMarkerHeadshot
                              ? 'bg-amber-300'
                              : telemetry.weaponHud.hitMarkerKill
                              ? 'bg-rose-500'
                              : 'bg-white'
                          }`}
                          style={{
                            transform: `translate(-50%, -100%) rotate(${deg}deg) translateY(-5px)`,
                          }}
                        />
                      ))}
                      {telemetry.weaponHud.hitMarkerHeadshot && (
                        <span className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono-tabular text-[10px] font-bold text-amber-300">
                          HEADSHOT
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

          {/* Contextual Prompts: Weapon Pickup Card, Doors, Ground Loot, Service Bays & Vehicle Driver Door */}
          {phase === 'playing' &&
            (telemetry.isVehicleTransitioning ||
              telemetry.canInteractVehicle ||
              telemetry.nearVehicleButTooFarForDoor ||
              telemetry.controlMode === 'vehicle' ||
              telemetry.nearbyLandmarkPrompt ||
              telemetry.nearbyDoorPrompt ||
              telemetry.nearbyWeaponLoot ||
              telemetry.nearbyLootPrompt) && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-none fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5"
              >
                {telemetry.nearbyWeaponLoot && (
                  <button
                    type="button"
                    onClick={() =>
                      telemetry.nearbyWeaponLoot &&
                      engineRef.current?.pickupLootById(telemetry.nearbyWeaponLoot.id)
                    }
                    className="pointer-events-auto flex items-center gap-3 rounded-xl border border-amber-400/75 bg-[#0b1019]/95 px-4 py-2 text-left shadow-xl hover:bg-slate-900"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/50 bg-amber-500/20 text-amber-300">
                      <Crosshair className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold text-white">
                        <span>{telemetry.nearbyWeaponLoot.name}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-tabular text-[10px] text-sky-300">
                          {telemetry.nearbyWeaponLoot.slotsUsed}/3 Slots
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-amber-300">
                        {telemetry.nearbyWeaponLoot.willDuplicate
                          ? 'E · Collect Reserve Ammo (Already Equipped)'
                          : telemetry.nearbyWeaponLoot.willSwapWith
                          ? `E · Swap with ${WEAPON_SPECS[telemetry.nearbyWeaponLoot.willSwapWith].shortLabel} (${telemetry.nearbyWeaponLoot.damage} DMG)`
                          : `E · Pick Up Weapon (${telemetry.nearbyWeaponLoot.damage} DMG)`}
                      </div>
                    </div>
                  </button>
                )}

                {telemetry.nearbyLootPrompt && !telemetry.nearbyWeaponLoot && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerTouchInteract()}
                    className="pointer-events-auto flex items-center gap-2 rounded-lg border border-cyan-500/60 bg-[#0b1019]/92 px-3.5 py-1.5 text-xs font-medium text-cyan-200 shadow-lg hover:bg-slate-800"
                  >
                    <PackageOpen className="h-3.5 w-3.5 text-cyan-400" />
                    <span>{telemetry.nearbyLootPrompt}</span>
                  </button>
                )}

                {telemetry.nearbyDoorPrompt && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerTouchInteract()}
                    className="pointer-events-auto flex items-center gap-2 rounded-lg border border-sky-500/60 bg-[#0b1019]/92 px-3.5 py-1.5 text-xs font-medium text-sky-200 shadow-lg hover:bg-slate-800"
                  >
                    <DoorOpen className="h-3.5 w-3.5 text-sky-400" />
                    <span>{telemetry.nearbyDoorPrompt}</span>
                  </button>
                )}

                {telemetry.nearbyLandmarkPrompt && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerTouchInteract()}
                    className="pointer-events-auto flex items-center gap-2 rounded-lg border border-emerald-500/60 bg-[#0b1019]/92 px-3.5 py-1.5 text-xs font-medium text-emerald-200 shadow-lg hover:bg-slate-800"
                  >
                    <Building2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{telemetry.nearbyLandmarkPrompt}</span>
                  </button>
                )}

                {telemetry.isVehicleTransitioning ? (
                  <div className="rounded-lg border border-sky-500/50 bg-[#0b1019]/92 px-3.5 py-1.5 text-xs font-medium text-sky-200 shadow-lg">
                    {telemetry.characterAnimState.includes('enter')
                      ? `Entering ${telemetry.activeVehicleName}...`
                      : `Exiting ${telemetry.activeVehicleName}...`}
                  </div>
                ) : telemetry.canInteractVehicle || telemetry.controlMode === 'vehicle' ? (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerTouchInteract()}
                    className="pointer-events-auto flex items-center gap-2 rounded-lg border border-amber-500/60 bg-[#0b1019]/92 px-3.5 py-1.5 text-xs font-medium text-amber-200 shadow-lg hover:bg-slate-800"
                  >
                    <Car className="h-3.5 w-3.5 text-amber-400" />
                    <span>
                      {telemetry.controlMode === 'vehicle'
                        ? `Press E · Exit ${telemetry.activeVehicleName}`
                        : `Press E · Enter ${telemetry.nearbyVehicleName ?? 'Vehicle'}`}
                    </span>
                  </button>
                ) : telemetry.nearVehicleButTooFarForDoor ? (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0b1019]/90 px-3.5 py-1.5 text-xs text-slate-300 shadow-lg">
                    <Car className="h-3.5 w-3.5 text-slate-400" />
                    <span>Move to Driver&apos;s Door (Left Side) to Enter</span>
                  </div>
                ) : null}
              </div>
            )}

          {/* GTA-Style Mini-Map Radar & Survival Bars */}
          {phase === 'playing' && (
            <MiniMapRadar
              telemetry={telemetry}
              dockCollapsed={dockCollapsed}
              onUseMedkit={() => engineRef.current?.useMedkit()}
              onOpenFullMap={() => {
                setInventoryOpen(false);
                setFullMapOpen(true);
              }}
            />
          )}

          {/* Customizable Free Fire-Style Simultaneous Multi-Touch Android Controls */}
          {phase === 'playing' && touchHudEnabled && (
            <MobileTouchControls
              controlMode={telemetry.controlMode}
              canInteractVehicle={telemetry.canInteractVehicle}
              canInteractDoor={Boolean(telemetry.nearbyDoorPrompt)}
              canInteractPrompt={Boolean(
                telemetry.nearbyLootPrompt ||
                  telemetry.nearbyWeaponLoot ||
                  telemetry.nearbyLandmarkPrompt
              )}
              isVehicleTransitioning={telemetry.isVehicleTransitioning}
              isCrouching={telemetry.characterAnimState.toLowerCase().includes('crouch')}
              isProne={telemetry.isProne}
              isSniperScoped={telemetry.isSniperScoped}
              medkits={telemetry.medkits}
              glooWalls={telemetry.glooWalls}
              grenades={telemetry.grenades}
              weaponHud={telemetry.weaponHud}
              carriedCount={telemetry.carriedWeapons.length}
              hudProfile={hudProfile}
              onJoystickChange={(patch) => engineRef.current?.setVirtualTouch(patch)}
              onLookDelta={(dx, dy) => engineRef.current?.applyLookDelta(dx, dy)}
              onJumpOrBoost={() => engineRef.current?.triggerTouchJumpOrBoost()}
              onToggleCrouch={() => engineRef.current?.toggleTouchCrouch()}
              onToggleProne={() => engineRef.current?.toggleProne()}
              onToggleScope={() => engineRef.current?.toggleScope()}
              onMelee={() => engineRef.current?.triggerMelee()}
              onUseMedkit={() => engineRef.current?.useMedkit()}
              onDeployGlooWall={() => engineRef.current?.deployGlooWall()}
              onThrowGrenade={() => engineRef.current?.throwGrenade()}
              onOpenInventory={() => {
                refreshAmmoSnapshot();
                setFullMapOpen(false);
                setInventoryOpen(true);
              }}
              onOpenMap={() => {
                setInventoryOpen(false);
                setFullMapOpen(true);
              }}
              onOpenSettings={() => setSettingsOpen(true)}
              onHorn={() => engineRef.current?.triggerCarHorn()}
              onInteract={() => engineRef.current?.triggerTouchInteract()}
              onCycleWeapon={() => engineRef.current?.cycleWeapon()}
              onToggleHolster={() => engineRef.current?.toggleHolsterWeapon()}
              onToggleAim={() => engineRef.current?.toggleTouchAim()}
              onSetFiring={(firing) => engineRef.current?.setTouchFiring(firing)}
              onReload={() => engineRef.current?.triggerReload()}
              onOpenHudEditor={() => setHudEditorOpen(true)}
            />
          )}

          {/* Collapsible Bottom Scalability, Environment, Mission & Camera Dock */}
          <BottomControlDock
            settings={settings}
            controlMode={telemetry.controlMode}
            timeOfDay={telemetry.timeOfDay}
            weatherMode={telemetry.weatherMode}
            missionActive={telemetry.mission.active}
            touchHudEnabled={touchHudEnabled}
            onToggleTouchHud={() => setTouchHudEnabled((v) => !v)}
            onCycleTimeOfDay={() => engineRef.current?.cycleTimeOfDay()}
            onToggleWeather={() => engineRef.current?.toggleWeather()}
            onStartOrCycleMission={() => engineRef.current?.startOrCycleMission()}
            onOpenHudEditor={() => setHudEditorOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            collapsed={dockCollapsed}
            onToggleCollapse={() => setDockCollapsed((p) => !p)}
            onUpdateSettings={updateSettings}
          />
        </>
      )}

      {/* MATCH VICTORY / ELIMINATION OVERLAY */}
      {phase === 'playing' && telemetry.matchOutcome !== 'active' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#060910]/85 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0b1019] p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-slate-700 bg-slate-900">
              {telemetry.matchOutcome === 'victory' ? (
                <Trophy className="h-6 w-6 text-amber-400" />
              ) : (
                <Skull className="h-6 w-6 text-rose-400" />
              )}
            </div>
            <h2 className="mt-3 font-display text-2xl font-bold text-white">
              {telemetry.matchOutcome === 'victory' ? 'VICTORY ROYALE' : 'ELIMINATED'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {telemetry.matchOutcome === 'victory'
                ? 'Last survivor standing in the 3.2 km NEXT CITY arena.'
                : `Finished at #${Math.max(2, telemetry.aliveCount)} remaining in ${telemetry.districtName}.`}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs">
              <div>
                <div className="text-slate-400">Kills</div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-amber-300">
                  {telemetry.kills}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Survived</div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-sky-300">
                  {formatClock(telemetry.matchTimerSec)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Safe Zone</div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-emerald-300">
                  Phase {telemetry.safeZone.phase}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() =>
                  void engineRef.current?.startMatchFlow({
                    mode: matchMode,
                    fillAiTeammates,
                    online: multiplayerState.status === 'connected',
                  })
                }
                className="flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Play Next Match</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.returnToLobby();
                  setPhase('title');
                }}
                className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 hover:text-white"
              >
                Return to 3D Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2 KM FULL TACTICAL MAP MODAL */}
      <FullMapModal
        open={fullMapOpen}
        telemetry={telemetry}
        onSetPing={(x, z) => engineRef.current?.setMapPing(x, z)}
        onClearPing={() => engineRef.current?.clearMapPing()}
        onClose={() => setFullMapOpen(false)}
      />

      {/* BACKPACK & INVENTORY MODAL */}
      <InventoryModal
        open={inventoryOpen}
        telemetry={telemetry}
        ammoSnapshot={ammoSnapshot}
        onEquipWeapon={(id) => {
          engineRef.current?.equipWeaponSlot(id);
          refreshAmmoSnapshot();
        }}
        onUseMedkit={() => {
          engineRef.current?.useMedkit();
          refreshAmmoSnapshot();
        }}
        onDropSupply={(kind) => {
          engineRef.current?.dropSupplyItem(kind);
          refreshAmmoSnapshot();
        }}
        onPickupLoot={(id) => {
          engineRef.current?.pickupLootById(id);
          refreshAmmoSnapshot();
        }}
        onClose={() => setInventoryOpen(false)}
      />

      {/* PC CONTROLS & CAMERA SETTINGS MODAL */}
      <SettingsControlsModal
        open={settingsOpen}
        pcControls={pcControls}
        onChangeControls={handleChangePcControls}
        onClose={() => setSettingsOpen(false)}
      />

      {/* CUSTOM MOBILE HUD LAYOUT EDITOR MODAL */}
      <HudEditorModal
        open={hudEditorOpen}
        profile={hudProfile}
        onChangeProfile={setHudProfile}
        onClose={() => setHudEditorOpen(false)}
      />

      {/* PAUSE MODAL */}
      {phase === 'paused' && !dossierOpen && !hudEditorOpen && !settingsOpen && !fullMapOpen && !inventoryOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060910]/80 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#0b1019] p-6 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white">Simulation Paused</h2>
            <p className="mt-1 text-xs text-slate-400">
              {GRAPHICS_PROFILES[settings.profile].label} Profile · {settings.fpsCap} FPS Target ·{' '}
              {telemetry.controlMode === 'vehicle' ? 'Driving' : 'On Foot'}
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => handleSetPhase('playing')}
                className="flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Resume City</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Sliders className="h-3.5 w-3.5 text-emerald-400" />
                <span>PC Controls &amp; Sensitivity</span>
              </button>

              <button
                type="button"
                onClick={() => openDossier('benchmark')}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Activity className="h-3.5 w-3.5 text-sky-400" />
                <span>Benchmark, Multiplayer &amp; Drive</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHudEditorOpen(true);
                }}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <span>Customize Touch HUD Layout</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.resetPlayerPosition();
                  handleSetPhase('playing');
                }}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Character &amp; Vehicle</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.returnToLobby();
                  setPhase('title');
                }}
                className="rounded-lg border border-slate-800 bg-transparent px-4 py-2 text-xs font-medium text-slate-400 hover:text-white"
              >
                Return to 3D Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HARDWARE BENCHMARK, SPEC, MULTIPLAYER & GOOGLE DRIVE CONSOLE MODAL */}
      <DossierModal
        open={dossierOpen}
        activeTab={dossierTab}
        onChangeTab={(tab) => {
          setDossierTab(tab);
          if (tab === 'drive' && getAccessToken()) {
            refreshDriveFiles();
          }
        }}
        onClose={() => setDossierOpen(false)}
        telemetry={telemetry}
        settings={settings}
        onUpdateSettings={updateSettings}
        benchmarkRunning={benchmarkRunning}
        benchmarkProgressPct={benchmarkProgressPct}
        latestBenchmark={latestBenchmark}
        onStartBenchmark={() => {
          setBenchmarkProgressPct(0);
          setBenchmarkRunning(true);
        }}
        checklist={checklist}
        onToggleChecklist={(id) =>
          setChecklist((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, completed: !item.completed } : item
            )
          )
        }
        unsupportedNotes={unsupportedNotes}
        onChangeUnsupportedNotes={setUnsupportedNotes}
        driveUser={driveUser}
        needsDriveAuth={needsDriveAuth}
        driveAuthLoading={driveAuthLoading}
        driveBusy={driveBusy}
        driveError={driveError}
        driveFiles={driveFiles}
        loadedReport={loadedReport}
        onDriveSignIn={handleDriveSignIn}
        onDriveSignOut={handleDriveSignOut}
        onDriveRefresh={refreshDriveFiles}
        onDriveSaveNew={handleDriveSaveNew}
        onDriveOverwrite={handleDriveOverwrite}
        onDriveLoadFile={handleDriveLoadFile}
        onDriveDeleteFile={handleDriveDeleteFile}
        onApplyLoadedReportSettings={handleApplyLoadedReportSettings}
        multiplayerState={multiplayerState}
        onConnectMultiplayer={(url) => engineRef.current?.multiplayer.connect(url)}
        onDisconnectMultiplayer={() => engineRef.current?.multiplayer.disconnect()}
        onSendChatMessage={(text) => engineRef.current?.multiplayer.sendChatMessage(text)}
        onSendWorldPing={() =>
          engineRef.current?.multiplayer.sendWorldPing(
            latestTelemetryRef.current.radar.playerX,
            latestTelemetryRef.current.radar.playerZ,
            'Squad Ping'
          )
        }
      />
    </div>
  );
}
