import React, { useRef, useState } from 'react';
import { Lock, RotateCcw, Save, Sliders, Unlock, X } from 'lucide-react';
import {
  buildPresetButtons,
  CustomHudProfile,
  HudButtonConfig,
  HudButtonId,
  HudHandPreset,
  HudLayoutMode,
  loadHudProfile,
  saveHudProfile,
} from '../game/hudLayout';

interface HudEditorModalProps {
  open: boolean;
  profile: CustomHudProfile;
  onChangeProfile: (next: CustomHudProfile) => void;
  onClose: () => void;
}

export const HudEditorModal: React.FC<HudEditorModalProps> = ({
  open,
  profile,
  onChangeProfile,
  onClose,
}) => {
  const [editMode, setEditMode] = useState<HudLayoutMode>('on_foot');
  const [selectedId, setSelectedId] = useState<HudButtonId>('fire');
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{ id: HudButtonId; pointerId: number } | null>(null);

  if (!open) return null;

  const modeButtons = (Object.values(profile.buttons) as HudButtonConfig[]).filter(
    (b) => b.mode === editMode
  );

  const selectedBtn =
    profile.buttons[selectedId]?.mode === editMode
      ? profile.buttons[selectedId]
      : modeButtons[0];

  const updateButton = (id: HudButtonId, patch: Partial<HudButtonConfig>) => {
    const next: CustomHudProfile = {
      ...profile,
      buttons: {
        ...profile.buttons,
        [id]: { ...profile.buttons[id], ...patch },
      },
    };
    onChangeProfile(next);
    saveHudProfile(next);
  };

  const handleSelectSlot = (slotId: 1 | 2 | 3) => {
    const loaded = loadHudProfile(slotId);
    onChangeProfile(loaded);
  };

  const handleApplyPreset = (preset: HudHandPreset) => {
    const next: CustomHudProfile = {
      ...profile,
      preset,
      buttons: buildPresetButtons(preset),
    };
    onChangeProfile(next);
    saveHudProfile(next);
  };

  const handleToggleLock = () => {
    const next: CustomHudProfile = { ...profile, locked: !profile.locked };
    onChangeProfile(next);
    saveHudProfile(next);
  };

  const handlePointerDownBtn = (
    e: React.PointerEvent<HTMLButtonElement>,
    id: HudButtonId
  ) => {
    e.stopPropagation();
    setSelectedId(id);
    if (profile.locked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = { id, pointerId: e.pointerId };
  };

  const handlePointerMoveCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!drag || !box || profile.locked) return;
    const rawX = ((e.clientX - box.left) / box.width) * 100;
    const rawY = ((e.clientY - box.top) / box.height) * 100;
    const xPct = Math.round(Math.max(5, Math.min(95, rawX)) * 10) / 10;
    const yPct = Math.round(Math.max(10, Math.min(90, rawY)) * 10) / 10;
    updateButton(drag.id, { xPct, yPct });
  };

  const handlePointerUpCanvas = () => {
    draggingRef.current = null;
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060910]/90 p-3 sm:p-6"
    >
      <div className="flex h-[min(92vh,760px)] w-[min(1060px,96vw)] flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0b1019] shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Custom Touch HUD Editor
              </h2>
              <p className="text-[11px] text-slate-400">
                Drag any button, adjust scale, opacity, rotation &amp; save to 3 layout slots
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Profile Slots 1-3 */}
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
              {([1, 2, 3] as const).map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => handleSelectSlot(slot)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    profile.slotId === slot
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Slot {slot}
                </button>
              ))}
            </div>

            {/* Layout Mode Switch */}
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setEditMode('on_foot');
                  setSelectedId('fire');
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  editMode === 'on_foot'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                On-Foot HUD
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditMode('vehicle');
                  setSelectedId('vehAccel');
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  editMode === 'vehicle'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Vehicle HUD
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleLock}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                profile.locked
                  ? 'border-amber-500/70 bg-amber-500/20 text-amber-300'
                  : 'border-slate-700 bg-slate-900 text-slate-200'
              }`}
            >
              {profile.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              <span>{profile.locked ? 'Locked' : 'Unlocked'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                saveHudProfile(profile);
                onClose();
              }}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save &amp; Apply</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close HUD Editor"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Presets Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0d1421] px-5 py-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-400">Handedness Preset:</span>
            {([
              { id: 'right_hand', label: 'Right-Hand Standard' },
              { id: 'left_hand', label: 'Left-Hand Mirrored' },
              { id: 'compact_pro', label: 'Compact 4-Finger Pro' },
            ] as { id: HudHandPreset; label: string }[]).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleApplyPreset(p.id)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                  profile.preset === p.id
                    ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleApplyPreset(profile.preset)}
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Current Preset</span>
          </button>
        </div>

        {/* Interactive Drag Canvas + Button Properties Inspector */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_280px]">
          {/* Simulated Viewport Canvas */}
          <div
            ref={canvasRef}
            onPointerMove={handlePointerMoveCanvas}
            onPointerUp={handlePointerUpCanvas}
            onPointerCancel={handlePointerUpCanvas}
            className="relative m-3 overflow-hidden rounded-xl border border-slate-700/80 bg-[#070b12] select-none touch-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(51,65,85,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(51,65,85,0.22) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          >
            <div className="pointer-events-none absolute top-3 left-3 rounded bg-slate-900/90 px-2 py-1 text-[10px] font-medium text-slate-400">
              {editMode === 'on_foot' ? 'ON-FOOT PREVIEW SAFE ZONE' : 'VEHICLE PREVIEW SAFE ZONE'}
            </div>

            {modeButtons.map((btn) => {
              const isSelected = selectedBtn?.id === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onPointerDown={(e) => handlePointerDownBtn(e, btn.id)}
                  className={`absolute flex items-center justify-center rounded-xl border px-3 py-2 text-[11px] font-bold transition-shadow ${
                    btn.id === 'fire' || btn.id === 'vehAccel'
                      ? 'border-rose-400 bg-rose-500/80 text-white'
                      : 'border-sky-400/70 bg-slate-900/90 text-slate-100'
                  } ${isSelected ? 'ring-2 ring-amber-400 shadow-lg' : ''} ${
                    !btn.visible ? 'border-dashed opacity-35' : ''
                  }`}
                  style={{
                    left: `${btn.xPct}%`,
                    top: `${btn.yPct}%`,
                    opacity: btn.visible ? btn.opacity : 0.25,
                    transform: `translate(-50%, -50%) scale(${btn.scale}) rotate(${btn.rotationDeg}deg)`,
                    minWidth: btn.id === 'joystick' || btn.id === 'vehSteer' ? '88px' : '64px',
                    minHeight: btn.id === 'joystick' || btn.id === 'vehSteer' ? '88px' : '42px',
                    borderRadius: btn.id === 'joystick' || btn.id === 'vehSteer' ? '9999px' : '12px',
                  }}
                >
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right Inspector Panel */}
          {selectedBtn && (
            <div className="flex flex-col justify-between border-t border-slate-800 bg-[#0d1421] p-4 lg:border-t-0 lg:border-l">
              <div className="space-y-4">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                    Selected Control
                  </div>
                  <div className="mt-0.5 font-display text-base font-bold text-white">
                    {selectedBtn.label}
                  </div>
                  <div className="mt-1 font-mono-tabular text-[11px] text-slate-400">
                    Position: X {selectedBtn.xPct.toFixed(1)}% · Y {selectedBtn.yPct.toFixed(1)}%
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-300">
                    <span>Button Scale</span>
                    <span className="font-mono-tabular">{selectedBtn.scale.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.65}
                    max={1.55}
                    step={0.05}
                    value={selectedBtn.scale}
                    onChange={(e) =>
                      updateButton(selectedBtn.id, { scale: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-300">
                    <span>Opacity</span>
                    <span className="font-mono-tabular">{Math.round(selectedBtn.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1}
                    step={0.05}
                    value={selectedBtn.opacity}
                    onChange={(e) =>
                      updateButton(selectedBtn.id, { opacity: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-300">
                    <span>Rotation</span>
                    <span className="font-mono-tabular">{selectedBtn.rotationDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={-45}
                    max={45}
                    step={5}
                    value={selectedBtn.rotationDeg}
                    onChange={(e) =>
                      updateButton(selectedBtn.id, { rotationDeg: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </div>

                <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-slate-200">
                  <span>Show Button on Touch HUD</span>
                  <input
                    type="checkbox"
                    checked={selectedBtn.visible}
                    onChange={(e) =>
                      updateButton(selectedBtn.id, { visible: e.target.checked })
                    }
                    className="h-4 w-4 accent-sky-500"
                  />
                </label>
              </div>

              <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-[11px] leading-relaxed text-slate-400">
                Changes auto-save to <span className="font-semibold text-slate-200">Slot {profile.slotId}</span> in browser storage and immediately update multi-touch button placement.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
