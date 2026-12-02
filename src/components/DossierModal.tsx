import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudUpload,
  FileText,
  FolderOpen,
  Globe,
  HardDrive,
  LogOut,
  MapPin,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  ANDROID_DEVICE_TARGETS,
  BenchmarkRunResult,
  ChecklistItem,
  GRAPHICS_PROFILES,
  LiveTelemetrySnapshot,
  normalizeGraphicsProfile,
} from '../spec/androidSpec';
import {
  DriveFileSummary,
  NextCityReportPayload,
} from '../services/googleDrive';
import { EngineSettings } from '../game/NextCityEngine';
import { MultiplayerSnapshotEvent } from '../network/multiplayerClient';
import { GoogleSignInButton } from './GoogleSignInButton';

export type DossierTab = 'benchmark' | 'spec' | 'multiplayer' | 'drive';

interface PendingConfirmAction {
  type: 'delete' | 'overwrite';
  file: DriveFileSummary;
}

interface DossierModalProps {
  open: boolean;
  activeTab: DossierTab;
  onChangeTab: (tab: DossierTab) => void;
  onClose: () => void;
  telemetry: LiveTelemetrySnapshot;
  settings: EngineSettings;
  onUpdateSettings: (patch: Partial<EngineSettings>) => void;
  benchmarkRunning: boolean;
  benchmarkProgressPct: number;
  latestBenchmark: BenchmarkRunResult | null;
  onStartBenchmark: () => void;
  checklist: ChecklistItem[];
  onToggleChecklist: (id: string) => void;
  unsupportedNotes: string;
  onChangeUnsupportedNotes: (text: string) => void;
  // Google Drive props
  driveUser: User | null;
  needsDriveAuth: boolean;
  driveAuthLoading: boolean;
  driveBusy: boolean;
  driveError: string | null;
  driveFiles: DriveFileSummary[];
  loadedReport: NextCityReportPayload | null;
  onDriveSignIn: () => void;
  onDriveSignOut: () => void;
  onDriveRefresh: () => void;
  onDriveSaveNew: (title: string) => void;
  onDriveOverwrite: (file: DriveFileSummary) => void;
  onDriveLoadFile: (file: DriveFileSummary) => void;
  onDriveDeleteFile: (file: DriveFileSummary) => void;
  onApplyLoadedReportSettings: (report: NextCityReportPayload) => void;
  // Real Multiplayer props
  multiplayerState: MultiplayerSnapshotEvent;
  onConnectMultiplayer: (url: string) => void;
  onDisconnectMultiplayer: () => void;
  onSendChatMessage: (text: string) => void;
  onSendWorldPing: () => void;
}

export const DossierModal: React.FC<DossierModalProps> = ({
  open,
  activeTab,
  onChangeTab,
  onClose,
  telemetry,
  settings,
  onUpdateSettings,
  benchmarkRunning,
  benchmarkProgressPct,
  latestBenchmark,
  onStartBenchmark,
  checklist,
  onToggleChecklist,
  unsupportedNotes,
  onChangeUnsupportedNotes,
  driveUser,
  needsDriveAuth,
  driveAuthLoading,
  driveBusy,
  driveError,
  driveFiles,
  loadedReport,
  onDriveSignIn,
  onDriveSignOut,
  onDriveRefresh,
  onDriveSaveNew,
  onDriveOverwrite,
  onDriveLoadFile,
  onDriveDeleteFile,
  onApplyLoadedReportSettings,
  multiplayerState,
  onConnectMultiplayer,
  onDisconnectMultiplayer,
  onSendChatMessage,
  onSendWorldPing,
}) => {
  const [reportTitle, setReportTitle] = useState('next-city-compatibility-report');
  const [serverUrlInput, setServerUrlInput] = useState(
    multiplayerState.serverUrl || 'wss://example-next-city-server.invalid/ws'
  );
  const [chatInput, setChatInput] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  if (!open) return null;

  const selectedDevice =
    ANDROID_DEVICE_TARGETS.find((d) => d.id === settings.deviceTargetId) ??
    ANDROID_DEVICE_TARGETS[1];

  const completedCount = checklist.filter((c) => c.completed).length;

  const handleConfirmMutation = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.type === 'delete') {
      onDriveDeleteFile(pendingConfirm.file);
    } else {
      onDriveOverwrite(pendingConfirm.file);
    }
    setPendingConfirm(null);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060910]/85 p-4">
      <div className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#0b1019] shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              NEXT CITY Hardware &amp; Compatibility Console
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Android 10+ · 6 GB+ RAM · 64-bit ARM · Vulkan / OpenGL ES 3.2 · 32–64P Multiplayer
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-1">
              {(
                [
                  { id: 'benchmark', label: 'Live Benchmark', icon: Activity },
                  { id: 'spec', label: 'Android & UE Spec', icon: ShieldCheck },
                  { id: 'multiplayer', label: 'Multiplayer', icon: Globe },
                  { id: 'drive', label: 'Google Drive Reports', icon: HardDrive },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeTab(tab.id)}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close console"
              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-400 transition-colors hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="dossier-scroll flex-1 overflow-y-auto p-6">
          {activeTab === 'benchmark' && (
            <div className="space-y-6">
              {/* Target Device & Active Runtime Controls */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {ANDROID_DEVICE_TARGETS.map((dev) => {
                  const isSelected = settings.deviceTargetId === dev.id;
                  return (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          deviceTargetId: dev.id,
                          profile: dev.recommendedProfile,
                          fpsCap: GRAPHICS_PROFILES[dev.recommendedProfile].recommendedFps,
                          apiBackend: GRAPHICS_PROFILES[dev.recommendedProfile].preferredApi,
                        })
                      }
                      className={`flex flex-col items-start rounded-lg border p-4 text-left transition-colors ${
                        isSelected
                          ? 'border-sky-500 bg-sky-500/10'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-white">
                          {dev.name}
                        </span>
                        <span className="font-mono-tabular text-xs text-sky-400">
                          {dev.ramGb} GB RAM
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {dev.gpuFamily} · {dev.osVersion} · {dev.storageGb} GB
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">{dev.notes}</p>
                    </button>
                  );
                })}
              </div>

              {/* Live Measured Telemetry Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                  <div className="text-[11px] text-slate-400">Average FPS</div>
                  <div className="mt-1 font-mono-tabular text-xl font-semibold text-white">
                    {telemetry.avgFps.toFixed(1)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Cap {telemetry.fpsCap} FPS
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                  <div className="text-[11px] text-slate-400">Frame Time</div>
                  <div className="mt-1 font-mono-tabular text-xl font-semibold text-white">
                    {telemetry.frameTimeMs.toFixed(1)} ms
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                    P99 {telemetry.p99SpikeMs.toFixed(1)} ms
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                  <div className="text-[11px] text-slate-400">Frame Spikes</div>
                  <div className="mt-1 font-mono-tabular text-xl font-semibold text-amber-400">
                    {telemetry.spikeCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">Session total</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                  <div className="text-[11px] text-slate-400">Est. RAM Usage</div>
                  <div className="mt-1 font-mono-tabular text-xl font-semibold text-white">
                    {telemetry.estimatedRamMb} MB
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                    Target {selectedDevice.ramGb} GB
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                  <div className="text-[11px] text-slate-400">GPU Load / Temp</div>
                  <div className="mt-1 font-mono-tabular text-xl font-semibold text-white">
                    {telemetry.gpuLoadPct}%
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                    {telemetry.thermalTempC}°C · {telemetry.batteryDrainPctPerHr}%/hr
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                  <div className="text-[11px] text-slate-400">Multiplayer / Draw</div>
                  <div className="mt-1 font-mono-tabular text-xl font-semibold text-white">
                    {telemetry.multiplayerLoad}P
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                    {telemetry.drawCalls} calls · {telemetry.networkRttMs} ms RTT
                  </div>
                </div>
              </div>

              {/* Automated Compatibility Run & Release Gate */}
              <div className="flex flex-col justify-between gap-4 rounded-lg border border-slate-800 bg-slate-900/50 p-5 md:flex-row md:items-center">
                <div className="space-y-1">
                  <h3 className="font-display text-base font-semibold text-white">
                    12-Second Compatibility &amp; Release Rule Audit
                  </h3>
                  <p className="text-xs text-slate-300">
                    Measures live WebGL frame timing, spike stability, memory ceiling, and verifies whether 60 FPS or 30 FPS fallback is permitted on {selectedDevice.name}.
                  </p>
                  {benchmarkRunning && (
                    <div className="mt-2 w-full max-w-md">
                      <div className="mb-1 flex justify-between text-[11px] font-mono-tabular text-sky-300">
                        <span>Sampling live city frames...</span>
                        <span>{Math.round(benchmarkProgressPct)}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-sky-500 transition-all duration-150"
                          style={{ width: `${benchmarkProgressPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <button
                    type="button"
                    disabled={benchmarkRunning}
                    onClick={onStartBenchmark}
                    className="flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{benchmarkRunning ? 'Benchmark Running...' : 'Run 12s Audit'}</span>
                  </button>
                </div>
              </div>

              {/* Latest Measured Audit Verdict */}
              {latestBenchmark && (
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {latestBenchmark.verdict === 'FAIL_THERMAL_OR_SPIKE' ? (
                        <AlertTriangle className="h-5 w-5 text-amber-400" />
                      ) : (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      )}
                      <div>
                        <h4 className="font-display text-sm font-semibold text-white">
                          Release Gate Verdict:{' '}
                          {latestBenchmark.verdict === 'PASS_60FPS'
                            ? '60 FPS Target Verified'
                            : latestBenchmark.verdict === 'PASS_30FPS_FALLBACK'
                            ? '30 FPS Stable Fallback Verified'
                            : 'Requires Optimization / Lower Profile'}
                        </h4>
                        <p className="text-xs text-slate-400">
                          {latestBenchmark.deviceTargetName} · {GRAPHICS_PROFILES[normalizeGraphicsProfile(latestBenchmark.profile)].label} · {latestBenchmark.apiBackend.toUpperCase()} · {latestBenchmark.multiplayerLoad} Players
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onChangeTab('drive')}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-700 whitespace-nowrap"
                    >
                      <CloudUpload className="h-3.5 w-3.5 text-sky-400" />
                      <span>Archive to Google Drive</span>
                    </button>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-200">
                    {latestBenchmark.notes}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800 pt-3 sm:grid-cols-5">
                    <div>
                      <div className="text-[11px] text-slate-400">Measured Avg FPS</div>
                      <div className="font-mono-tabular text-sm font-semibold text-white">
                        {latestBenchmark.avgFps.toFixed(1)} FPS
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Min / Avg Frame</div>
                      <div className="font-mono-tabular text-sm font-semibold text-white">
                        {latestBenchmark.minFps.toFixed(1)} FPS · {latestBenchmark.avgFrameTimeMs.toFixed(1)} ms
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Max Spike / Count</div>
                      <div className="font-mono-tabular text-sm font-semibold text-white">
                        {latestBenchmark.maxSpikeMs.toFixed(1)} ms ({latestBenchmark.spikeCount})
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Peak RAM</div>
                      <div className="font-mono-tabular text-sm font-semibold text-white">
                        {latestBenchmark.peakRamMb} MB
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">60 FPS Claim Allowed</div>
                      <div className="font-mono-tabular text-sm font-semibold text-white">
                        {latestBenchmark.claimed60FpsAllowed ? 'Yes (Measured)' : 'No (30 FPS Fallback)'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'spec' && (
            <div className="space-y-6">
              {/* Target Hardware Baseline */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Target Android Hardware Baseline
                  </h3>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between border-b border-slate-800/80 pb-1.5">
                      <dt className="text-slate-400">Minimum RAM</dt>
                      <dd className="font-mono-tabular font-medium text-white">6 GB</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-800/80 pb-1.5">
                      <dt className="text-slate-400">Minimum Storage</dt>
                      <dd className="font-mono-tabular font-medium text-white">128 GB</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-800/80 pb-1.5">
                      <dt className="text-slate-400">Minimum OS</dt>
                      <dd className="font-mono-tabular font-medium text-white">Android 10+</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-800/80 pb-1.5">
                      <dt className="text-slate-400">CPU Architecture</dt>
                      <dd className="font-mono-tabular font-medium text-white">64-bit ARM</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Graphics API</dt>
                      <dd className="font-medium text-white">Vulkan preferred · OpenGL ES 3.2 fallback</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Graphics Priority &amp; Release Rules
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                    <li>• Prioritize highest sustainable visual quality without frame drops, overheating, or memory pressure.</li>
                    <li>• Target 60 FPS on suitable mid-range and flagship devices; provide a stable 30 FPS fallback with adaptive resolution.</li>
                    <li>• Keep PC Ultra settings independent from Android Device Profiles.</li>
                    <li>• Do not label any device supported or claim 60 FPS without measured real-device compatibility results.</li>
                    <li>• Produce and verify signed Android APK and AAB builds before release.</li>
                  </ul>
                </div>
              </div>

              {/* Unreal Engine & Compatibility Checklist */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Unreal Engine Implementation &amp; Release Sign-Off
                  </h3>
                  <span className="font-mono-tabular text-xs text-sky-400">
                    {completedCount} / {checklist.length} Verified
                  </span>
                </div>
                <div className="space-y-2">
                  {checklist.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onToggleChecklist(item.id)}
                      className="flex w-full items-start gap-3 rounded-lg border border-slate-800/90 bg-slate-950/50 p-3 text-left transition-colors hover:border-slate-700"
                    >
                      <div
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          item.completed
                            ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                            : 'border-slate-600 bg-transparent'
                        }`}
                      >
                        {item.completed && <Check className="h-3 w-3 stroke-[3]" />}
                      </div>
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-white">{item.title}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-400">{item.category}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{item.detail}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Unsupported GPUs / Drivers Log */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
                <label
                  htmlFor="unsupported-notes"
                  className="block font-display text-sm font-semibold text-white"
                >
                  Unsupported GPUs, Drivers &amp; Rendering Features Log
                </label>
                <p className="mt-0.5 text-xs text-slate-400">
                  Included in every compatibility dossier archived to Google Drive.
                </p>
                <textarea
                  id="unsupported-notes"
                  rows={3}
                  value={unsupportedNotes}
                  onChange={(e) => onChangeUnsupportedNotes(e.target.value)}
                  className="mt-2.5 w-full rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-xs text-slate-200 outline-none focus:border-sky-500"
                />
              </div>
            </div>
          )}

          {activeTab === 'multiplayer' && (
            <div className="space-y-5">
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-white">
                      Authoritative Online Multiplayer Synchronization
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Unique Player ID:{' '}
                      <span className="font-mono-tabular text-sky-400">
                        {multiplayerState.playerId}
                      </span>
                    </p>
                  </div>

                  <div className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono-tabular text-xs text-slate-200">
                    Status: {multiplayerState.status.toUpperCase()}
                    {multiplayerState.rttMs !== null ? ` · ${multiplayerState.rttMs} ms RTT` : ''}
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label
                      htmlFor="mp-server-url"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Authoritative WebSocket Server URL
                    </label>
                    <input
                      id="mp-server-url"
                      type="text"
                      value={serverUrlInput}
                      onChange={(e) => setServerUrlInput(e.target.value)}
                      placeholder="wss://your-next-city-server/ws"
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono-tabular text-white outline-none focus:border-sky-500"
                    />
                  </div>

                  {multiplayerState.status === 'connected' ||
                  multiplayerState.status === 'connecting' ||
                  multiplayerState.status === 'reconnecting' ? (
                    <button
                      type="button"
                      onClick={onDisconnectMultiplayer}
                      className="rounded-lg border border-rose-500/60 bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/30 whitespace-nowrap"
                    >
                      Disconnect
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onConnectMultiplayer(serverUrlInput)}
                      className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap"
                    >
                      Connect Server
                    </button>
                  )}
                </div>

                {multiplayerState.lastError && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>{multiplayerState.lastError}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display text-sm font-semibold text-white">
                      Squad Chat &amp; World Ping
                    </h4>
                    <button
                      type="button"
                      disabled={multiplayerState.status !== 'connected'}
                      onClick={onSendWorldPing}
                      className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-slate-700 disabled:opacity-40"
                    >
                      <MapPin className="h-3 w-3" />
                      <span>Ping Pos</span>
                    </button>
                  </div>

                  <div className="mt-2.5 h-32 space-y-1.5 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/75 p-2.5 text-xs">
                    {multiplayerState.chatMessages.length === 0 ? (
                      <div className="text-slate-500">
                        {multiplayerState.status === 'connected'
                          ? 'Connected. Send a tactical message to squadmates below.'
                          : 'Connect to a live WebSocket server to exchange real-time chat & pings.'}
                      </div>
                    ) : (
                      multiplayerState.chatMessages.map((msg) => (
                        <div key={msg.id} className="leading-snug text-slate-200">
                          <span className="font-semibold text-sky-400">{msg.callsign}: </span>
                          <span>{msg.text}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!chatInput.trim() || multiplayerState.status !== 'connected') return;
                      onSendChatMessage(chatInput.trim());
                      setChatInput('');
                    }}
                    className="mt-2 flex gap-2"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      disabled={multiplayerState.status !== 'connected'}
                      placeholder={
                        multiplayerState.status === 'connected'
                          ? 'Send squad message...'
                          : 'Offline — server required'
                      }
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-500 disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={multiplayerState.status !== 'connected' || !chatInput.trim()}
                      className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                    >
                      <Send className="h-3 w-3" />
                      <span>Send</span>
                    </button>
                  </form>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
                  <h4 className="font-display text-sm font-semibold text-white">
                    Connected Remote Players ({multiplayerState.remotePlayers.length})
                  </h4>
                  {multiplayerState.remotePlayers.length === 0 ? (
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
                      No live multiplayer server is currently connected. Remote players and world pings ({multiplayerState.worldPings.length} active) are only populated from real authoritative server snapshots.
                    </p>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      {multiplayerState.remotePlayers.map((rp) => (
                        <div
                          key={rp.playerId}
                          className="flex items-center justify-between rounded border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-white">{rp.callsign}</span>
                          <span className="font-mono-tabular text-slate-400">
                            {rp.animState} · {rp.inVehicle ? 'Driving' : 'On Foot'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'drive' && (
            <div className="space-y-5">
              {/* Google Drive Connection Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-900/60 p-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    Google Drive Compatibility Archive
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {driveUser && !needsDriveAuth
                      ? `Connected as ${driveUser.email ?? driveUser.displayName ?? 'Google User'} · Saving and managing Next City JSON reports`
                      : 'Sign in with Google to archive, inspect, overwrite, or delete Next City compatibility dossiers in your Drive.'}
                  </p>
                </div>

                {needsDriveAuth || !driveUser ? (
                  <GoogleSignInButton
                    onClick={onDriveSignIn}
                    disabled={driveAuthLoading}
                    label={driveAuthLoading ? 'Signing in...' : 'Sign in with Google'}
                  />
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={driveBusy}
                      onClick={onDriveRefresh}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${driveBusy ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                    <button
                      type="button"
                      onClick={onDriveSignOut}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:text-white"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>

              {driveError && (
                <div className="flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>{driveError}</span>
                </div>
              )}

              {driveUser && !needsDriveAuth && (
                <>
                  {/* Save New Report Form */}
                  <div className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-slate-900/50 p-4 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label
                        htmlFor="drive-report-name"
                        className="block text-xs font-medium text-slate-300"
                      >
                        New Google Drive Report Filename
                      </label>
                      <input
                        id="drive-report-name"
                        type="text"
                        value={reportTitle}
                        onChange={(e) => setReportTitle(e.target.value)}
                        placeholder="next-city-report-adreno750"
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-sky-500"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={driveBusy || !reportTitle.trim()}
                      onClick={() => onDriveSaveNew(reportTitle.trim())}
                      className="flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap"
                    >
                      <CloudUpload className="h-3.5 w-3.5" />
                      <span>Save Report to Drive</span>
                    </button>
                  </div>

                  {/* Drive File List + Loaded Preview Split */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="font-display text-sm font-semibold text-white">
                          Saved Drive Reports ({driveFiles.length})
                        </h4>
                      </div>

                      {driveFiles.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
                          No Next City compatibility reports found in Google Drive yet. Save your current telemetry snapshot above.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {driveFiles.map((file) => (
                            <div
                              key={file.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 text-xs font-medium text-white">
                                  <FileText className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                                  <span className="truncate">{file.name}</span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  {file.modifiedTime
                                    ? new Date(file.modifiedTime).toLocaleString()
                                    : 'Synced'}
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={driveBusy}
                                  onClick={() => onDriveLoadFile(file)}
                                  title="Open report"
                                  className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                                >
                                  <span className="flex items-center gap-1">
                                    <FolderOpen className="h-3 w-3" />
                                    Open
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={driveBusy}
                                  onClick={() =>
                                    setPendingConfirm({ type: 'overwrite', file })
                                  }
                                  title="Overwrite with current session"
                                  className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-slate-700"
                                >
                                  Update
                                </button>
                                <button
                                  type="button"
                                  disabled={driveBusy}
                                  onClick={() =>
                                    setPendingConfirm({ type: 'delete', file })
                                  }
                                  title="Delete from Google Drive"
                                  className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-rose-400 hover:bg-slate-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Loaded Report Inspector */}
                    <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                      <h4 className="mb-3 font-display text-sm font-semibold text-white">
                        Report Inspector
                      </h4>
                      {!loadedReport ? (
                        <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
                          Select Open on any saved Google Drive report to inspect its hardware metrics, release gate status, and restore its graphics profile.
                        </div>
                      ) : (
                        <div className="space-y-3 text-xs">
                          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
                            <div>
                              <div className="font-semibold text-white">
                                {loadedReport.reportTitle}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-400">
                                Exported {new Date(loadedReport.exportedAtIso).toLocaleString()}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onApplyLoadedReportSettings(loadedReport)}
                              className="rounded-md bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap"
                            >
                              Apply Profile
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="rounded bg-slate-950/70 p-2.5">
                              <div className="text-[11px] text-slate-400">Graphics Profile</div>
                              <div className="mt-0.5 font-medium text-white">
                                {GRAPHICS_PROFILES[normalizeGraphicsProfile(loadedReport.liveTelemetry.profile)].label} ·{' '}
                                {loadedReport.liveTelemetry.apiBackend.toUpperCase()}
                              </div>
                            </div>
                            <div className="rounded bg-slate-950/70 p-2.5">
                              <div className="text-[11px] text-slate-400">Measured Avg FPS</div>
                              <div className="mt-0.5 font-mono-tabular font-medium text-white">
                                {loadedReport.liveTelemetry.avgFps.toFixed(1)} FPS (
                                {loadedReport.liveTelemetry.frameTimeMs.toFixed(1)} ms)
                              </div>
                            </div>
                            <div className="rounded bg-slate-950/70 p-2.5">
                              <div className="text-[11px] text-slate-400">Multiplayer / RAM</div>
                              <div className="mt-0.5 font-mono-tabular font-medium text-white">
                                {loadedReport.liveTelemetry.multiplayerLoad}P ·{' '}
                                {loadedReport.liveTelemetry.estimatedRamMb} MB
                              </div>
                            </div>
                            <div className="rounded bg-slate-950/70 p-2.5">
                              <div className="text-[11px] text-slate-400">Audit Verdict</div>
                              <div className="mt-0.5 font-medium text-white">
                                {loadedReport.latestBenchmark?.verdict ?? 'Snapshot Only'}
                              </div>
                            </div>
                          </div>

                          {loadedReport.unsupportedNotes && (
                            <div className="rounded bg-slate-950/70 p-2.5">
                              <div className="text-[11px] text-slate-400">
                                Unsupported Drivers / Features
                              </div>
                              <div className="mt-1 text-slate-300">
                                {loadedReport.unsupportedNotes}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Mandatory Explicit Confirmation Modal for Overwrite or Delete */}
        {pendingConfirm && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0f1623] p-5 shadow-2xl">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                <div>
                  <h4 className="font-display text-base font-semibold text-white">
                    {pendingConfirm.type === 'delete'
                      ? 'Delete file from Google Drive?'
                      : 'Overwrite file in Google Drive?'}
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    {pendingConfirm.type === 'delete'
                      ? `Are you sure you want to permanently delete "${pendingConfirm.file.name}" from your Google Drive? This action cannot be undone.`
                      : `Are you sure you want to overwrite "${pendingConfirm.file.name}" in Google Drive with your current NEXT CITY session telemetry and specification checklist?`}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmMutation}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                    pendingConfirm.type === 'delete'
                      ? 'bg-rose-500 text-white hover:bg-rose-400'
                      : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  }`}
                >
                  {pendingConfirm.type === 'delete' ? 'Confirm Delete' : 'Confirm Overwrite'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
