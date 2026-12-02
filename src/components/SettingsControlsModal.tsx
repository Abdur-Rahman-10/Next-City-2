import React, { useEffect, useState } from 'react';
import { Keyboard, Mouse, RotateCcw, Sliders, X } from 'lucide-react';
import {
  cloneDefaultPcControls,
  findDuplicateBindings,
  formatKeyCodeLabel,
  PC_ACTION_META,
  PcControlAction,
  PcControlSettings,
} from '../game/controls';

interface SettingsControlsModalProps {
  open: boolean;
  pcControls: PcControlSettings;
  onChangeControls: (next: PcControlSettings) => void;
  onClose: () => void;
}

export const SettingsControlsModal: React.FC<SettingsControlsModalProps> = ({
  open,
  pcControls,
  onChangeControls,
  onClose,
}) => {
  const [listeningAction, setListeningAction] = useState<PcControlAction | null>(null);

  useEffect(() => {
    if (!open || !listeningAction) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningAction(null);
        return;
      }
      onChangeControls({
        ...pcControls,
        bindings: {
          ...pcControls.bindings,
          [listeningAction]: e.code,
        },
      });
      setListeningAction(null);
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [open, listeningAction, pcControls, onChangeControls]);

  if (!open) return null;

  const duplicates = findDuplicateBindings(pcControls.bindings);
  const categories = ['Movement', 'Combat & Survival', 'HUD & World', 'Vehicle'] as const;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060910]/88 p-3 sm:p-6"
    >
      <div className="flex h-[min(90vh,760px)] w-[min(960px,96vw)] flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0b1019] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="font-display text-base font-bold text-white">
                PC Controls, Camera &amp; Keybindings
              </h2>
              <p className="text-[11px] text-slate-400">
                Tune third-person sensitivity, FOV, smoothing, and click any binding to remap
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setListeningAction(null);
                onChangeControls(cloneDefaultPcControls());
              }}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Controls Modal"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[310px_1fr]">
          {/* Left Column: Camera & Mouse Look */}
          <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0d1421] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
              <Mouse className="h-3.5 w-3.5" />
              <span>Mouse Look &amp; Camera</span>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-300">
                <span>Mouse Sensitivity</span>
                <span className="font-mono-tabular font-semibold text-white">
                  {pcControls.mouseSensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={3.0}
                step={0.05}
                value={pcControls.mouseSensitivity}
                onChange={(e) =>
                  onChangeControls({ ...pcControls, mouseSensitivity: Number(e.target.value) })
                }
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-300">
                <span>ADS / Scope Sensitivity</span>
                <span className="font-mono-tabular font-semibold text-white">
                  {pcControls.aimSensitivityMultiplier.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.2}
                step={0.05}
                value={pcControls.aimSensitivityMultiplier}
                onChange={(e) =>
                  onChangeControls({
                    ...pcControls,
                    aimSensitivityMultiplier: Number(e.target.value),
                  })
                }
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-300">
                <span>Camera Smoothing</span>
                <span className="font-mono-tabular font-semibold text-white">
                  {Math.round(pcControls.cameraSmoothing * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={pcControls.cameraSmoothing}
                onChange={(e) =>
                  onChangeControls({ ...pcControls, cameraSmoothing: Number(e.target.value) })
                }
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-300">
                <span>3rd-Person FOV</span>
                <span className="font-mono-tabular font-semibold text-white">
                  {pcControls.thirdPersonFov}°
                </span>
              </div>
              <input
                type="range"
                min={55}
                max={85}
                step={1}
                value={pcControls.thirdPersonFov}
                onChange={(e) =>
                  onChangeControls({ ...pcControls, thirdPersonFov: Number(e.target.value) })
                }
                className="w-full accent-sky-400"
              />
            </div>

            <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-slate-200">
              <span>Invert Mouse Y-Axis</span>
              <input
                type="checkbox"
                checked={pcControls.invertY}
                onChange={(e) => onChangeControls({ ...pcControls, invertY: e.target.checked })}
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-[11px] leading-relaxed text-slate-400">
              Click the 3D game viewport while playing to activate full mouse-look Pointer Lock. Press <span className="font-semibold text-slate-200">ESC</span> anytime to release cursor.
            </div>
          </div>

          {/* Right Column: Remappable Keybindings */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
                <Keyboard className="h-3.5 w-3.5" />
                <span>Keyboard Bindings</span>
              </div>
              {Object.keys(duplicates).length > 0 && (
                <span className="rounded border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                  Duplicate key binding detected
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {categories.map((cat) => (
                <div
                  key={cat}
                  className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5"
                >
                  <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {cat}
                  </div>
                  <div className="space-y-1.5">
                    {PC_ACTION_META.filter((m) => m.category === cat).map((meta) => {
                      const code = pcControls.bindings[meta.action];
                      const isListening = listeningAction === meta.action;
                      const isDup = Boolean(duplicates[code]?.length);
                      return (
                        <div
                          key={meta.action}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate text-slate-200">{meta.label}</span>
                          <button
                            type="button"
                            onClick={() => setListeningAction(meta.action)}
                            className={`min-w-[74px] rounded-md border px-2.5 py-1 font-mono-tabular text-[11px] font-semibold transition-colors ${
                              isListening
                                ? 'border-sky-400 bg-sky-500 text-slate-950'
                                : isDup
                                ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                                : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                            }`}
                          >
                            {isListening ? 'KEY...' : formatKeyCodeLabel(code)}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
