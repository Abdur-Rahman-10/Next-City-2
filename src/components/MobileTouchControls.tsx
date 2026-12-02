import React, { useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUp,
  Backpack,
  Bomb,
  Car,
  ChevronsDown,
  Crosshair,
  DoorOpen,
  Flame,
  Footprints,
  Hand,
  LogOut,
  Map as MapIcon,
  Repeat,
  RotateCw,
  Settings,
  Shield,
  Sliders,
} from 'lucide-react';
import { CustomHudProfile, HudButtonId } from '../game/hudLayout';
import { VirtualTouchInput } from '../game/NextCityEngine';
import { WEAPON_SPECS, WeaponHudState } from '../game/weapons';

interface MobileTouchControlsProps {
  controlMode: 'character' | 'vehicle';
  canInteractVehicle: boolean;
  canInteractDoor: boolean;
  canInteractPrompt: boolean;
  isVehicleTransitioning: boolean;
  isCrouching?: boolean;
  isProne: boolean;
  isSniperScoped: boolean;
  medkits: number;
  glooWalls: number;
  grenades: number;
  weaponHud: WeaponHudState;
  carriedCount: number;
  hudProfile: CustomHudProfile;
  onJoystickChange: (patch: Partial<VirtualTouchInput>) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onJumpOrBoost: () => void;
  onToggleCrouch: () => void;
  onToggleProne: () => void;
  onToggleScope: () => void;
  onMelee: () => void;
  onUseMedkit: () => void;
  onDeployGlooWall: () => void;
  onThrowGrenade: () => void;
  onOpenInventory: () => void;
  onOpenMap: () => void;
  onOpenSettings: () => void;
  onHorn: () => void;
  onInteract: () => void;
  onCycleWeapon: () => void;
  onToggleHolster: () => void;
  onToggleAim: () => void;
  onSetFiring: (firing: boolean) => void;
  onReload: () => void;
  onOpenHudEditor: () => void;
}

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  controlMode,
  canInteractVehicle,
  canInteractDoor,
  canInteractPrompt,
  isVehicleTransitioning,
  isCrouching = false,
  isProne,
  isSniperScoped,
  medkits,
  glooWalls,
  grenades,
  weaponHud,
  carriedCount,
  hudProfile,
  onJoystickChange,
  onLookDelta,
  onJumpOrBoost,
  onToggleCrouch,
  onToggleProne,
  onToggleScope,
  onMelee,
  onUseMedkit,
  onDeployGlooWall,
  onThrowGrenade,
  onOpenInventory,
  onOpenMap,
  onOpenSettings,
  onHorn,
  onInteract,
  onCycleWeapon,
  onToggleHolster,
  onToggleAim,
  onSetFiring,
  onReload,
  onOpenHudEditor,
}) => {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const firePointerId = useRef<number | null>(null);
  const steerPointerId = useRef<number | null>(null);
  const accelPointerId = useRef<number | null>(null);
  const brakePointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastFirePos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [steerKnobX, setSteerKnobX] = useState(0);
  const [sprintActive, setSprintActive] = useState(false);

  const maxRadius = 42;

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onJoystickChange({
      moveX: Number((dx / maxRadius).toFixed(2)),
      moveY: Number((-dy / maxRadius).toFixed(2)),
    });
  };

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onJoystickChange({ moveX: 0, moveY: 0 });
  };

  const updateSteerPad = (el: HTMLDivElement, clientX: number) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const half = Math.max(24, rect.width / 2 - 12);
    const dx = Math.max(-half, Math.min(half, clientX - cx));
    setSteerKnobX(dx);
    onJoystickChange({ moveX: Number((dx / half).toFixed(2)) });
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx * 1.45, dy * 1.45);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    lookPointerId.current = null;
  };

  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    firePointerId.current = e.pointerId;
    lastFirePos.current = { x: e.clientX, y: e.clientY };
    onSetFiring(true);
  };

  const handleFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - lastFirePos.current.x;
    const dy = e.clientY - lastFirePos.current.y;
    lastFirePos.current = { x: e.clientX, y: e.clientY };
    if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
      onLookDelta(dx * 1.2, dy * 1.2);
    }
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    firePointerId.current = null;
    onSetFiring(false);
  };

  const activeSpec = WEAPON_SPECS[weaponHud.lastSelectedWeapon];

  const getBtnStyle = (id: HudButtonId): React.CSSProperties | null => {
    const cfg = hudProfile.buttons[id];
    if (!cfg || !cfg.visible) return null;
    return {
      left: `${cfg.xPct}%`,
      top: `${cfg.yPct}%`,
      opacity: cfg.opacity,
      transform: `translate(-50%, -50%) scale(${cfg.scale}) rotate(${cfg.rotationDeg}deg)`,
    };
  };

  const joyStyle = getBtnStyle('joystick');
  const sprintStyle = getBtnStyle('sprint');
  const fireStyle = getBtnStyle('fire');
  const aimStyle = getBtnStyle('aim');
  const scopeStyle = getBtnStyle('scope');
  const reloadStyle = getBtnStyle('reload');
  const jumpStyle = getBtnStyle('jump');
  const crouchStyle = getBtnStyle('crouch');
  const proneStyle = getBtnStyle('prone');
  const meleeStyle = getBtnStyle('melee');
  const medkitStyle = getBtnStyle('medkit');
  const glooStyle = getBtnStyle('glooWall');
  const grenadeStyle = getBtnStyle('grenade');
  const inventoryStyle = getBtnStyle('inventory');
  const mapStyle = getBtnStyle('map');
  const settingsStyle = getBtnStyle('settings');
  const switchStyle = getBtnStyle('weaponSwitch');
  const holsterStyle = getBtnStyle('holster');
  const interactStyle = getBtnStyle('interact');

  const steerStyle = getBtnStyle('vehSteer');
  const accelStyle = getBtnStyle('vehAccel');
  const brakeStyle = getBtnStyle('vehBrake');
  const boostStyle = getBtnStyle('vehBoost');
  const hornStyle = getBtnStyle('vehHorn');
  const exitStyle = getBtnStyle('vehExit');

  const interactHasTarget =
    (canInteractVehicle || canInteractDoor || canInteractPrompt) && !isVehicleTransitioning;
  const interactLabel = canInteractVehicle
    ? 'ENTER'
    : canInteractDoor
    ? 'DOOR'
    : canInteractPrompt
    ? 'LOOT'
    : 'USE';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none touch-none">
      {/* Right-Half Multi-Touch Camera Look Pad (independent pointerId; does not block left joystick) */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        aria-label="Touch camera look area"
        className="pointer-events-auto fixed right-0 top-14 bottom-16 left-[36%] touch-none"
      />

      {/* Quick HUD Customizer Trigger */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onOpenHudEditor();
        }}
        title="Customize Touch HUD Layout"
        className="pointer-events-auto fixed left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0b1019]/90 px-2.5 py-1 text-[10px] font-semibold text-slate-200 shadow hover:bg-slate-800"
      >
        <Sliders className="h-3 w-3 text-sky-400" />
        <span>Customize HUD</span>
      </button>

      {/* ON-FOOT 14 ALWAYS-VISIBLE GAMEPLAY BUTTONS + JOYSTICK */}
      {controlMode === 'character' && (
        <>
          {joyStyle && (
            <div
              ref={joyBaseRef}
              onPointerDown={handleJoyPointerDown}
              onPointerMove={handleJoyPointerMove}
              onPointerUp={handleJoyPointerUp}
              onPointerCancel={handleJoyPointerUp}
              aria-label="Virtual movement joystick"
              style={joyStyle}
              className="pointer-events-auto fixed flex h-28 w-28 touch-none items-center justify-center rounded-full border border-slate-600/80 bg-[#0b1019]/78 shadow-lg"
            >
              <div
                className="h-12 w-12 rounded-full border border-sky-400/80 bg-sky-500/85 shadow"
                style={{
                  transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
                }}
              />
            </div>
          )}

          {/* 4. Sprint / Run */}
          {sprintStyle && (
            <button
              type="button"
              style={sprintStyle}
              aria-label="Sprint"
              onPointerDown={(e) => {
                e.stopPropagation();
                const next = !sprintActive;
                setSprintActive(next);
                onJoystickChange({ sprint: next });
              }}
              className={`pointer-events-auto fixed flex h-11 min-w-[66px] touch-none items-center justify-center gap-1 rounded-xl border px-2 text-[10px] font-bold active:scale-95 ${
                sprintActive
                  ? 'border-sky-400 bg-sky-500 text-slate-950'
                  : 'border-slate-600 bg-[#0b1019]/88 text-slate-100'
              }`}
            >
              <Footprints className="h-3.5 w-3.5" />
              <span>RUN</span>
            </button>
          )}

          {medkitStyle && (
            <button
              type="button"
              style={medkitStyle}
              aria-label="Use Medkit"
              onPointerDown={(e) => {
                e.stopPropagation();
                onUseMedkit();
              }}
              className="pointer-events-auto fixed flex h-11 min-w-[64px] touch-none items-center justify-center rounded-xl border border-emerald-500/70 bg-[#0b1019]/90 px-2 text-[10px] font-semibold text-emerald-300 active:scale-95"
            >
              MED ({medkits})
            </button>
          )}

          {/* 7. Gloo Wall */}
          {glooStyle && (
            <button
              type="button"
              style={glooStyle}
              aria-label="Deploy Gloo Wall"
              onPointerDown={(e) => {
                e.stopPropagation();
                onDeployGlooWall();
              }}
              className="pointer-events-auto fixed flex h-11 min-w-[68px] touch-none items-center justify-center gap-1 rounded-xl border border-cyan-400/70 bg-[#0b1019]/90 px-2 text-[10px] font-bold text-cyan-300 active:scale-95"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>GLOO {glooWalls}</span>
            </button>
          )}

          {/* 8. Grenade */}
          {grenadeStyle && (
            <button
              type="button"
              style={grenadeStyle}
              aria-label="Throw Grenade"
              onPointerDown={(e) => {
                e.stopPropagation();
                onThrowGrenade();
              }}
              className="pointer-events-auto fixed flex h-11 min-w-[66px] touch-none items-center justify-center gap-1 rounded-xl border border-amber-400/70 bg-[#0b1019]/90 px-2 text-[10px] font-bold text-amber-300 active:scale-95"
            >
              <Bomb className="h-3.5 w-3.5" />
              <span>FRAG {grenades}</span>
            </button>
          )}

          {/* 12. Backpack / Inventory */}
          {inventoryStyle && (
            <button
              type="button"
              style={inventoryStyle}
              aria-label="Open Backpack"
              onPointerDown={(e) => {
                e.stopPropagation();
                onOpenInventory();
              }}
              className="pointer-events-auto fixed flex h-10 min-w-[62px] touch-none items-center justify-center gap-1 rounded-xl border border-slate-600 bg-[#0b1019]/88 px-2 text-[10px] font-semibold text-slate-200 active:scale-95"
            >
              <Backpack className="h-3.5 w-3.5 text-amber-400" />
              <span>BAG</span>
            </button>
          )}

          {/* 13. Map */}
          {mapStyle && (
            <button
              type="button"
              style={mapStyle}
              aria-label="Open Map"
              onPointerDown={(e) => {
                e.stopPropagation();
                onOpenMap();
              }}
              className="pointer-events-auto fixed flex h-10 min-w-[60px] touch-none items-center justify-center gap-1 rounded-xl border border-slate-600 bg-[#0b1019]/88 px-2 text-[10px] font-semibold text-slate-200 active:scale-95"
            >
              <MapIcon className="h-3.5 w-3.5 text-sky-400" />
              <span>MAP</span>
            </button>
          )}

          {/* 14. Settings */}
          {settingsStyle && (
            <button
              type="button"
              style={settingsStyle}
              aria-label="Open Settings"
              onPointerDown={(e) => {
                e.stopPropagation();
                onOpenSettings();
              }}
              className="pointer-events-auto fixed flex h-10 min-w-[64px] touch-none items-center justify-center gap-1 rounded-xl border border-slate-600 bg-[#0b1019]/88 px-2 text-[10px] font-semibold text-slate-200 active:scale-95"
            >
              <Settings className="h-3.5 w-3.5 text-emerald-400" />
              <span>SET</span>
            </button>
          )}

          {/* 11. Interact (Always Visible; highlights when near vehicle, door, or loot) */}
          {interactStyle && (
            <button
              type="button"
              style={interactStyle}
              aria-label="Interact"
              onPointerDown={(e) => {
                e.stopPropagation();
                onInteract();
              }}
              className={`pointer-events-auto fixed flex h-11 min-w-[74px] touch-none items-center justify-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold shadow-lg active:scale-95 ${
                interactHasTarget
                  ? 'border-amber-400/90 bg-amber-500 text-slate-950'
                  : 'border-slate-600 bg-[#0b1019]/86 text-slate-200'
              }`}
            >
              {canInteractVehicle ? (
                <Car className="h-3.5 w-3.5" />
              ) : canInteractDoor ? (
                <DoorOpen className="h-3.5 w-3.5" />
              ) : (
                <Hand className="h-3.5 w-3.5" />
              )}
              <span>{interactLabel}</span>
            </button>
          )}

          {holsterStyle && (
            <button
              type="button"
              style={holsterStyle}
              aria-label="Holster or Draw Weapon"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleHolster();
              }}
              className={`pointer-events-auto fixed flex h-11 min-w-[66px] touch-none items-center justify-center rounded-xl border px-2 text-[10px] font-semibold active:scale-95 ${
                weaponHud.holstered
                  ? 'border-slate-500 bg-slate-800/95 text-slate-200'
                  : 'border-slate-600 bg-[#0b1019]/88 text-slate-200'
              }`}
            >
              {weaponHud.holstered ? 'DRAW' : 'HOLSTER'}
            </button>
          )}

          {/* 6. Switch Weapon */}
          {switchStyle && (
            <button
              type="button"
              style={switchStyle}
              aria-label="Switch Weapon"
              onPointerDown={(e) => {
                e.stopPropagation();
                onCycleWeapon();
              }}
              className="pointer-events-auto fixed flex h-11 min-w-[88px] touch-none flex-col items-center justify-center rounded-xl border border-sky-500/70 bg-[#0b1019]/90 px-2.5 text-slate-100 shadow-lg active:scale-95"
            >
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-sky-400">
                <Repeat className="h-2.5 w-2.5" />
                <span>
                  {weaponHud.holstered ? 'Unarmed' : activeSpec.shortLabel} ({carriedCount}/3)
                </span>
              </span>
              <span className="font-mono-tabular text-[10px] text-slate-300">
                {activeSpec.isMelee ? 'MELEE' : `${weaponHud.magAmmo}/${weaponHud.reserveAmmo}`}
              </span>
            </button>
          )}

          {/* 5. Aim / Zoom */}
          {aimStyle && (
            <button
              type="button"
              style={aimStyle}
              aria-label="Aim"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleAim();
              }}
              className={`pointer-events-auto fixed flex h-12 min-w-[58px] touch-none items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold active:scale-95 ${
                weaponHud.isAiming
                  ? 'border-amber-400 bg-amber-500 text-slate-950 font-bold'
                  : 'border-slate-600 bg-[#0b1019]/88 text-slate-100'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>AIM</span>
            </button>
          )}

          {activeSpec.hasScope && scopeStyle && (
            <button
              type="button"
              style={scopeStyle}
              aria-label="Toggle Scope"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleScope();
              }}
              className={`pointer-events-auto fixed flex h-11 w-14 touch-none items-center justify-center rounded-xl border text-[11px] font-semibold active:scale-95 ${
                isSniperScoped
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950 font-bold'
                  : 'border-slate-600 bg-[#0b1019]/88 text-slate-100'
              }`}
            >
              8x
            </button>
          )}

          {/* 10. Reload */}
          {reloadStyle && (
            <button
              type="button"
              style={reloadStyle}
              aria-label="Reload Weapon"
              onPointerDown={(e) => {
                e.stopPropagation();
                onReload();
              }}
              className={`pointer-events-auto fixed flex h-12 min-w-[66px] touch-none items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold active:scale-95 ${
                weaponHud.isReloading
                  ? 'border-sky-400 bg-sky-500/25 text-sky-300'
                  : 'border-slate-600 bg-[#0b1019]/88 text-slate-100'
              }`}
            >
              <RotateCw className={`h-3.5 w-3.5 ${weaponHud.isReloading ? 'animate-spin' : ''}`} />
              <span>
                {weaponHud.isReloading
                  ? `${Math.round(weaponHud.reloadProgress * 100)}%`
                  : 'RELOAD'}
              </span>
            </button>
          )}

          {/* 9. Fire (Supports multi-touch drag-aim while firing) */}
          {fireStyle && (
            <button
              type="button"
              style={fireStyle}
              aria-label="Fire Weapon"
              onPointerDown={handleFireDown}
              onPointerMove={handleFireMove}
              onPointerUp={handleFireUp}
              onPointerCancel={handleFireUp}
              className="pointer-events-auto fixed flex h-16 w-16 touch-none flex-col items-center justify-center gap-0.5 rounded-2xl border border-rose-400/90 bg-rose-500/92 text-[11px] font-extrabold tracking-wide text-white shadow-lg active:scale-95"
            >
              <Flame className="h-4 w-4" />
              <span>FIRE</span>
            </button>
          )}

          {meleeStyle && (
            <button
              type="button"
              style={meleeStyle}
              aria-label="Melee Strike"
              onPointerDown={(e) => {
                e.stopPropagation();
                onMelee();
              }}
              className="pointer-events-auto fixed flex h-11 w-14 touch-none items-center justify-center rounded-xl border border-slate-600 bg-[#0b1019]/88 text-[10px] font-semibold text-slate-100 active:scale-95"
            >
              MELEE
            </button>
          )}

          {/* 2. Sit / Crouch */}
          {crouchStyle && (
            <button
              type="button"
              style={crouchStyle}
              aria-label="Crouch"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleCrouch();
              }}
              className={`pointer-events-auto fixed flex h-11 min-w-[66px] touch-none items-center justify-center gap-1 rounded-xl border px-2 text-[10px] font-semibold active:scale-95 ${
                isCrouching
                  ? 'border-amber-400 bg-amber-500 text-slate-950 font-bold'
                  : 'border-slate-600 bg-[#0b1019]/88 text-slate-100'
              }`}
            >
              <ChevronsDown className="h-3.5 w-3.5" />
              <span>CROUCH</span>
            </button>
          )}

          {/* 1. Lie down / Prone */}
          {proneStyle && (
            <button
              type="button"
              style={proneStyle}
              aria-label="Prone"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleProne();
              }}
              className={`pointer-events-auto fixed flex h-11 min-w-[62px] touch-none items-center justify-center gap-1 rounded-xl border px-2 text-[10px] font-semibold active:scale-95 ${
                isProne
                  ? 'border-amber-400 bg-amber-500 text-slate-950 font-bold'
                  : 'border-slate-600 bg-[#0b1019]/88 text-slate-100'
              }`}
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              <span>PRONE</span>
            </button>
          )}

          {/* 3. Jump */}
          {jumpStyle && (
            <button
              type="button"
              style={jumpStyle}
              aria-label="Jump"
              onPointerDown={(e) => {
                e.stopPropagation();
                onJumpOrBoost();
              }}
              className="pointer-events-auto fixed flex h-12 min-w-[64px] touch-none items-center justify-center gap-1 rounded-xl border border-sky-400 bg-sky-500 px-2 text-[11px] font-bold text-slate-950 shadow-lg active:scale-95"
            >
              <ArrowUp className="h-4 w-4" />
              <span>JUMP</span>
            </button>
          )}
        </>
      )}

      {/* VEHICLE MODE CONTROLS (Including Exit Vehicle, Map, Settings) */}
      {controlMode === 'vehicle' && (
        <>
          {steerStyle && (
            <div
              style={steerStyle}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                steerPointerId.current = e.pointerId;
                updateSteerPad(e.currentTarget, e.clientX);
              }}
              onPointerMove={(e) => {
                if (steerPointerId.current !== e.pointerId) return;
                e.stopPropagation();
                updateSteerPad(e.currentTarget, e.clientX);
              }}
              onPointerUp={(e) => {
                if (steerPointerId.current !== e.pointerId) return;
                e.stopPropagation();
                steerPointerId.current = null;
                setSteerKnobX(0);
                onJoystickChange({ moveX: 0 });
              }}
              onPointerCancel={(e) => {
                if (steerPointerId.current !== e.pointerId) return;
                e.stopPropagation();
                steerPointerId.current = null;
                setSteerKnobX(0);
                onJoystickChange({ moveX: 0 });
              }}
              className="pointer-events-auto fixed flex h-20 w-36 touch-none items-center justify-center rounded-2xl border border-slate-600/80 bg-[#0b1019]/82 shadow-lg"
            >
              <div
                className="flex h-11 w-14 items-center justify-center rounded-xl border border-sky-400/80 bg-sky-500/85 text-[10px] font-bold text-slate-950"
                style={{ transform: `translateX(${steerKnobX}px)` }}
              >
                STEER
              </div>
            </div>
          )}

          {accelStyle && (
            <button
              type="button"
              style={accelStyle}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                accelPointerId.current = e.pointerId;
                onJoystickChange({ moveY: 1 });
              }}
              onPointerUp={(e) => {
                if (accelPointerId.current !== e.pointerId) return;
                e.stopPropagation();
                accelPointerId.current = null;
                onJoystickChange({ moveY: 0 });
              }}
              onPointerCancel={(e) => {
                if (accelPointerId.current !== e.pointerId) return;
                e.stopPropagation();
                accelPointerId.current = null;
                onJoystickChange({ moveY: 0 });
              }}
              className="pointer-events-auto fixed flex h-16 w-16 touch-none items-center justify-center rounded-2xl border border-emerald-400 bg-emerald-500/90 text-xs font-bold text-slate-950 shadow-lg active:scale-95"
            >
              GAS
            </button>
          )}

          {brakeStyle && (
            <button
              type="button"
              style={brakeStyle}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                brakePointerId.current = e.pointerId;
                onJoystickChange({ moveY: -1 });
              }}
              onPointerUp={(e) => {
                if (brakePointerId.current !== e.pointerId) return;
                e.stopPropagation();
                brakePointerId.current = null;
                onJoystickChange({ moveY: 0 });
              }}
              onPointerCancel={(e) => {
                if (brakePointerId.current !== e.pointerId) return;
                e.stopPropagation();
                brakePointerId.current = null;
                onJoystickChange({ moveY: 0 });
              }}
              className="pointer-events-auto fixed flex h-14 w-16 touch-none items-center justify-center rounded-xl border border-rose-400/80 bg-[#0b1019]/90 text-xs font-semibold text-rose-300 active:scale-95"
            >
              BRAKE
            </button>
          )}

          {boostStyle && (
            <button
              type="button"
              style={boostStyle}
              onPointerDown={(e) => {
                e.stopPropagation();
                onJumpOrBoost();
              }}
              className="pointer-events-auto fixed flex h-12 w-16 touch-none items-center justify-center rounded-xl border border-sky-400 bg-sky-500 text-xs font-bold text-slate-950 shadow-lg active:scale-95"
            >
              BOOST
            </button>
          )}

          {hornStyle && (
            <button
              type="button"
              style={hornStyle}
              onPointerDown={(e) => {
                e.stopPropagation();
                onHorn();
              }}
              className="pointer-events-auto fixed flex h-11 w-14 touch-none items-center justify-center rounded-xl border border-slate-600 bg-[#0b1019]/88 text-xs font-semibold text-slate-200 active:scale-95"
            >
              HORN
            </button>
          )}

          {!isVehicleTransitioning && exitStyle && (
            <button
              type="button"
              style={exitStyle}
              onPointerDown={(e) => {
                e.stopPropagation();
                onInteract();
              }}
              className="pointer-events-auto fixed flex h-11 min-w-[78px] touch-none items-center justify-center gap-1 rounded-xl border border-amber-400/90 bg-amber-500 px-3 text-xs font-bold text-slate-950 shadow-lg active:scale-95"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>EXIT</span>
            </button>
          )}
        </>
      )}
    </div>
  );
};
