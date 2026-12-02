import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudRain,
  Cpu,
  Eye,
  Flag,
  Gamepad2,
  Grid3X3,
  Shirt,
  Sliders,
  Sun,
  Users,
  Video,
} from 'lucide-react';
import { CharacterOutfitId } from '../game/characterTextures';
import { CameraMode, CharacterCameraMode, EngineSettings, PlayerControlMode } from '../game/NextCityEngine';
import { TimeOfDayPreset, WeatherMode } from '../game/worldSystems';
import {
  GRAPHICS_PROFILES,
  GraphicsApiBackend,
  GraphicsProfileId,
  MultiplayerLoad,
  ResolutionScaleMode,
  TargetFpsCap,
} from '../spec/androidSpec';

interface BottomControlDockProps {
  settings: EngineSettings;
  controlMode: PlayerControlMode;
  timeOfDay: TimeOfDayPreset;
  weatherMode: WeatherMode;
  missionActive: boolean;
  touchHudEnabled: boolean;
  onToggleTouchHud: () => void;
  onCycleTimeOfDay: () => void;
  onToggleWeather: () => void;
  onStartOrCycleMission: () => void;
  onOpenHudEditor: () => void;
  onOpenSettings: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onUpdateSettings: (patch: Partial<EngineSettings>) => void;
}

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  settings,
  controlMode,
  timeOfDay,
  weatherMode,
  missionActive,
  touchHudEnabled,
  onToggleTouchHud,
  onCycleTimeOfDay,
  onToggleWeather,
  onStartOrCycleMission,
  onOpenHudEditor,
  onOpenSettings,
  collapsed,
  onToggleCollapse,
  onUpdateSettings,
}) => {
  const profiles: GraphicsProfileId[] = ['low', 'medium', 'high', 'ultra'];
  const vehicleCameras: { id: CameraMode; label: string }[] = [
    { id: 'chase', label: 'Chase' },
    { id: 'orbit', label: 'Orbit' },
    { id: 'aerial', label: 'Aerial' },
  ];
  const charCameras: { id: CharacterCameraMode; label: string }[] = [
    { id: 'third_person', label: '3rd Person' },
    { id: 'first_person', label: '1st Person' },
  ];

  const timeLabel = timeOfDay === 'day' ? 'Day' : timeOfDay === 'sunset' ? 'Sunset' : 'Night';

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-none fixed bottom-3 left-1/2 z-20 flex w-[min(1220px,97vw)] -translate-x-1/2 flex-col items-center transition-transform duration-200"
      style={{
        transform: collapsed ? 'translate(-50%, calc(100% - 34px))' : 'translate(-50%, 0)',
      }}
    >
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700/80 bg-[#0c121d]/95 px-3.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:text-white whitespace-nowrap shrink-0"
      >
        {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        <span>{collapsed ? 'Show Controls (F1)' : 'Hide Controls (F1)'}</span>
      </button>

      <div className="pointer-events-auto flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-[#0b1019]/95 px-3 py-2 shadow-xl">
        {/* Graphics Profile Selector */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">Profile</span>
          <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5 border border-slate-800">
            {profiles.map((pid) => {
              const active = settings.profile === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      profile: pid,
                      fpsCap: GRAPHICS_PROFILES[pid].recommendedFps,
                      apiBackend: GRAPHICS_PROFILES[pid].preferredApi,
                    })
                  }
                  className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {GRAPHICS_PROFILES[pid].label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Character Outfit Switcher */}
        <div className="flex items-center gap-1">
          <Shirt className="h-3.5 w-3.5 text-slate-400" />
          <select
            aria-label="Character Outfit"
            value={settings.outfit}
            onChange={(e) => onUpdateSettings({ outfit: e.target.value as CharacterOutfitId })}
            className="rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-xs text-slate-200 outline-none focus:border-sky-500"
          >
            <option value="grove_classic">Grove Tank &amp; Denim</option>
            <option value="coastal_aloha">Coastal Aloha &amp; Cap</option>
            <option value="street_overshirt">Street Green Overshirt</option>
          </select>
        </div>

        {/* FPS Cap & API */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5 border border-slate-800">
            {([30, 60] as TargetFpsCap[]).map((fps) => (
              <button
                key={fps}
                type="button"
                onClick={() => onUpdateSettings({ fpsCap: fps })}
                className={`rounded-md px-2 py-1 text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap shrink-0 ${
                  settings.fpsCap === fps
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {fps} FPS
              </button>
            ))}
          </div>

          <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5 border border-slate-800">
            {([
              { id: 'vulkan', label: 'Vulkan' },
              { id: 'gles32', label: 'GLES 3.2' },
            ] as { id: GraphicsApiBackend; label: string }[]).map((api) => (
              <button
                key={api.id}
                type="button"
                onClick={() => onUpdateSettings({ apiBackend: api.id })}
                className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  settings.apiBackend === api.id
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Cpu className="h-3 w-3" />
                <span>{api.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* World Time, Weather, Mission + Traffic Load + Adaptive Res + HLOD + Touch/HUD + Camera */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onCycleTimeOfDay}
            title="Cycle Time of Day (T)"
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-xs font-medium text-amber-300 transition-colors hover:border-slate-600 whitespace-nowrap shrink-0"
          >
            <Sun className="h-3.5 w-3.5" />
            <span>{timeLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleWeather}
            title="Toggle Rain Weather (Y)"
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              weatherMode === 'rain'
                ? 'border-sky-500/70 bg-sky-500/20 text-sky-300'
                : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:text-white'
            }`}
          >
            <CloudRain className="h-3.5 w-3.5" />
            <span>{weatherMode === 'rain' ? 'Rain' : 'Clear'}</span>
          </button>

          <button
            type="button"
            onClick={onStartOrCycleMission}
            title="Start or Cycle Mission Contract (N)"
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              missionActive
                ? 'border-amber-500/70 bg-amber-500/20 text-amber-300'
                : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:text-white'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            <span>{missionActive ? 'Next Mission' : 'Mission (N)'}</span>
          </button>

          <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5 border border-slate-800">
            {([32, 64] as MultiplayerLoad[]).map((load) => (
              <button
                key={load}
                type="button"
                onClick={() => onUpdateSettings({ multiplayerLoad: load })}
                title="Simulated city traffic & agent benchmark load"
                className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap shrink-0 ${
                  settings.multiplayerLoad === load
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Users className="h-3 w-3" />
                <span>{load}A</span>
              </button>
            ))}
          </div>

          <select
            aria-label="Adaptive Resolution Scale"
            value={String(settings.resolutionScale)}
            onChange={(e) => {
              const val = e.target.value;
              onUpdateSettings({
                resolutionScale: (val === 'auto' ? 'auto' : Number(val)) as ResolutionScaleMode,
              });
            }}
            className="rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-xs font-mono-tabular text-slate-200 outline-none focus:border-sky-500"
          >
            <option value="auto">Res: Auto</option>
            <option value="0.65">Res: 0.65x</option>
            <option value="0.75">Res: 0.75x</option>
            <option value="0.85">Res: 0.85x</option>
            <option value="1">Res: 1.0x</option>
          </select>

          <button
            type="button"
            onClick={() => onUpdateSettings({ showPartitionGrid: !settings.showPartitionGrid })}
            title="Toggle World Partition Sector Grid"
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              settings.showPartitionGrid
                ? 'border-sky-500/70 bg-sky-500/20 text-sky-300'
                : 'border-slate-800 bg-slate-900/90 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            <span>HLOD</span>
          </button>

          <button
            type="button"
            onClick={onToggleTouchHud}
            title="Toggle Android Virtual Touch Controls"
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              touchHudEnabled
                ? 'border-amber-500/70 bg-amber-500/20 text-amber-300'
                : 'border-slate-800 bg-slate-900/90 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            <span>Touch</span>
          </button>

          <button
            type="button"
            onClick={onOpenHudEditor}
            title="Open Custom Mobile HUD Layout Editor"
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0"
          >
            <Sliders className="h-3.5 w-3.5 text-sky-400" />
            <span>HUD</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Open PC Controls & Camera Settings (F2)"
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0"
          >
            <Sliders className="h-3.5 w-3.5 text-amber-400" />
            <span>Controls</span>
          </button>

          {controlMode === 'character' ? (
            <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5 border border-slate-800">
              {charCameras.map((cm) => (
                <button
                  key={cm.id}
                  type="button"
                  onClick={() => onUpdateSettings({ characterCameraMode: cm.id })}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settings.characterCameraMode === cm.id
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  <span>{cm.label}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5 border border-slate-800">
              {vehicleCameras.map((cm) => (
                <button
                  key={cm.id}
                  type="button"
                  onClick={() => onUpdateSettings({ cameraMode: cm.id })}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settings.cameraMode === cm.id
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cm.id === 'chase' && <Video className="h-3 w-3" />}
                  <span>{cm.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
