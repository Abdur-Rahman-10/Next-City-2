export type PcControlAction =
  | 'moveForward'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'sprint'
  | 'crouch'
  | 'prone'
  | 'reload'
  | 'interact'
  | 'glooWall'
  | 'grenade'
  | 'melee'
  | 'holster'
  | 'medkit'
  | 'inventory'
  | 'map'
  | 'cameraToggle'
  | 'horn'
  | 'headlights'
  | 'timeOfDay'
  | 'weather';

export interface PcControlSettings {
  bindings: Record<PcControlAction, string>;
  mouseSensitivity: number; // 0.25 .. 3.0
  aimSensitivityMultiplier: number; // 0.3 .. 1.2
  invertY: boolean;
  cameraSmoothing: number; // 0 .. 1
  thirdPersonFov: number; // 55 .. 85
}

export const PC_ACTION_META: {
  action: PcControlAction;
  label: string;
  category: 'Movement' | 'Combat & Survival' | 'HUD & World' | 'Vehicle';
}[] = [
  { action: 'moveForward', label: 'Move Forward', category: 'Movement' },
  { action: 'moveBackward', label: 'Move Backward', category: 'Movement' },
  { action: 'moveLeft', label: 'Strafe Left', category: 'Movement' },
  { action: 'moveRight', label: 'Strafe Right', category: 'Movement' },
  { action: 'jump', label: 'Jump / Nitro Boost', category: 'Movement' },
  { action: 'sprint', label: 'Sprint', category: 'Movement' },
  { action: 'crouch', label: 'Crouch', category: 'Movement' },
  { action: 'prone', label: 'Prone', category: 'Movement' },
  { action: 'reload', label: 'Reload Weapon', category: 'Combat & Survival' },
  { action: 'interact', label: 'Interact / Loot / Enter Vehicle', category: 'Combat & Survival' },
  { action: 'glooWall', label: 'Deploy Gloo Wall', category: 'Combat & Survival' },
  { action: 'grenade', label: 'Throw Frag Grenade', category: 'Combat & Survival' },
  { action: 'melee', label: 'Quick Melee Strike', category: 'Combat & Survival' },
  { action: 'holster', label: 'Holster / Draw Weapon', category: 'Combat & Survival' },
  { action: 'medkit', label: 'Use Medkit', category: 'Combat & Survival' },
  { action: 'inventory', label: 'Open Backpack / Inventory', category: 'HUD & World' },
  { action: 'map', label: 'Toggle Full Tactical Map', category: 'HUD & World' },
  { action: 'cameraToggle', label: 'Switch Camera Perspective', category: 'HUD & World' },
  { action: 'timeOfDay', label: 'Cycle Time of Day', category: 'HUD & World' },
  { action: 'weather', label: 'Toggle Weather', category: 'HUD & World' },
  { action: 'horn', label: 'Vehicle Horn / Garage Service', category: 'Vehicle' },
  { action: 'headlights', label: 'Vehicle Headlights', category: 'Vehicle' },
];

export const DEFAULT_PC_CONTROLS: PcControlSettings = {
  bindings: {
    moveForward: 'KeyW',
    moveBackward: 'KeyS',
    moveLeft: 'KeyA',
    moveRight: 'KeyD',
    jump: 'Space',
    sprint: 'ShiftLeft',
    crouch: 'KeyC',
    prone: 'KeyZ',
    reload: 'KeyR',
    interact: 'KeyE',
    glooWall: 'KeyG',
    grenade: 'KeyQ',
    melee: 'KeyF',
    holster: 'KeyX',
    medkit: 'KeyH',
    inventory: 'Tab',
    map: 'KeyM',
    cameraToggle: 'KeyV',
    horn: 'KeyB',
    headlights: 'KeyL',
    timeOfDay: 'KeyT',
    weather: 'KeyY',
  },
  mouseSensitivity: 1.0,
  aimSensitivityMultiplier: 0.65,
  invertY: false,
  cameraSmoothing: 0.35,
  thirdPersonFov: 62,
};

const STORAGE_KEY = 'next_city_pc_controls_v1';

export function cloneDefaultPcControls(): PcControlSettings {
  return {
    ...DEFAULT_PC_CONTROLS,
    bindings: { ...DEFAULT_PC_CONTROLS.bindings },
  };
}

export function loadPcControls(): PcControlSettings {
  const fallback = cloneDefaultPcControls();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PcControlSettings>;
    return {
      bindings: { ...fallback.bindings, ...(parsed.bindings ?? {}) },
      mouseSensitivity:
        typeof parsed.mouseSensitivity === 'number'
          ? Math.max(0.25, Math.min(3.0, parsed.mouseSensitivity))
          : fallback.mouseSensitivity,
      aimSensitivityMultiplier:
        typeof parsed.aimSensitivityMultiplier === 'number'
          ? Math.max(0.3, Math.min(1.2, parsed.aimSensitivityMultiplier))
          : fallback.aimSensitivityMultiplier,
      invertY: Boolean(parsed.invertY),
      cameraSmoothing:
        typeof parsed.cameraSmoothing === 'number'
          ? Math.max(0, Math.min(1, parsed.cameraSmoothing))
          : fallback.cameraSmoothing,
      thirdPersonFov:
        typeof parsed.thirdPersonFov === 'number'
          ? Math.max(55, Math.min(85, parsed.thirdPersonFov))
          : fallback.thirdPersonFov,
    };
  } catch {
    return fallback;
  }
}

export function savePcControls(settings: PcControlSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function findDuplicateBindings(
  bindings: Record<PcControlAction, string>
): Record<string, PcControlAction[]> {
  const map = new Map<string, PcControlAction[]>();
  for (const [action, code] of Object.entries(bindings) as [PcControlAction, string][]) {
    if (!code) continue;
    const arr = map.get(code) ?? [];
    arr.push(action);
    map.set(code, arr);
  }
  const duplicates: Record<string, PcControlAction[]> = {};
  for (const [code, actions] of map.entries()) {
    if (actions.length > 1) {
      duplicates[code] = actions;
    }
  }
  return duplicates;
}

export function formatKeyCodeLabel(code: string): string {
  if (!code) return 'Unbound';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'SPACE';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'SHIFT';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'CTRL';
  if (code === 'AltLeft' || code === 'AltRight') return 'ALT';
  if (code === 'Tab') return 'TAB';
  if (code === 'ArrowUp') return 'UP';
  if (code === 'ArrowDown') return 'DOWN';
  if (code === 'ArrowLeft') return 'LEFT';
  if (code === 'ArrowRight') return 'RIGHT';
  return code.toUpperCase();
}

export function matchesAction(
  settings: PcControlSettings,
  action: PcControlAction,
  code: string
): boolean {
  return settings.bindings[action] === code;
}

