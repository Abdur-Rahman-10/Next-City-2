export type HudButtonId =
  | 'joystick'
  | 'sprint'
  | 'jump'
  | 'crouch'
  | 'prone'
  | 'fire'
  | 'aim'
  | 'scope'
  | 'reload'
  | 'weaponSwitch'
  | 'holster'
  | 'melee'
  | 'medkit'
  | 'glooWall'
  | 'grenade'
  | 'inventory'
  | 'map'
  | 'settings'
  | 'interact'
  | 'vehSteer'
  | 'vehAccel'
  | 'vehBrake'
  | 'vehBoost'
  | 'vehHorn'
  | 'vehExit';

export type HudLayoutMode = 'on_foot' | 'vehicle';
export type HudHandPreset = 'right_hand' | 'left_hand' | 'compact_pro';

export interface HudButtonConfig {
  id: HudButtonId;
  label: string;
  mode: HudLayoutMode;
  xPct: number; // 4..96 viewport width %
  yPct: number; // 12..86 viewport height %
  scale: number; // 0.65..1.55
  opacity: number; // 0.25..1.0
  rotationDeg: number; // -45..45
  visible: boolean;
}

export interface CustomHudProfile {
  slotId: 1 | 2 | 3;
  preset: HudHandPreset;
  locked: boolean;
  buttons: Record<HudButtonId, HudButtonConfig>;
}

const STORAGE_KEY_PREFIX = 'next_city_hud_layout_v1_slot_';

export function buildPresetButtons(preset: HudHandPreset): Record<HudButtonId, HudButtonConfig> {
  const mirrorX = (x: number) => (preset === 'left_hand' ? 100 - x : x);
  const compactScale = preset === 'compact_pro' ? 0.9 : 1.0;

  return {
    joystick: {
      id: 'joystick',
      label: 'Move Joystick',
      mode: 'on_foot',
      xPct: mirrorX(12),
      yPct: 71,
      scale: compactScale,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    sprint: {
      id: 'sprint',
      label: 'Sprint',
      mode: 'on_foot',
      xPct: mirrorX(12),
      yPct: 50,
      scale: compactScale,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    fire: {
      id: 'fire',
      label: 'Fire',
      mode: 'on_foot',
      xPct: mirrorX(88),
      yPct: 68,
      scale: compactScale * 1.05,
      opacity: 0.95,
      rotationDeg: 0,
      visible: true,
    },
    aim: {
      id: 'aim',
      label: 'Aim',
      mode: 'on_foot',
      xPct: mirrorX(77),
      yPct: 60,
      scale: compactScale,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    scope: {
      id: 'scope',
      label: 'Scope',
      mode: 'on_foot',
      xPct: mirrorX(77),
      yPct: 48,
      scale: compactScale * 0.92,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    reload: {
      id: 'reload',
      label: 'Reload',
      mode: 'on_foot',
      xPct: mirrorX(77),
      yPct: 73,
      scale: compactScale,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    jump: {
      id: 'jump',
      label: 'Jump',
      mode: 'on_foot',
      xPct: mirrorX(90),
      yPct: 52,
      scale: compactScale,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    crouch: {
      id: 'crouch',
      label: 'Crouch',
      mode: 'on_foot',
      xPct: mirrorX(67),
      yPct: 75,
      scale: compactScale * 0.95,
      opacity: 0.88,
      rotationDeg: 0,
      visible: true,
    },
    prone: {
      id: 'prone',
      label: 'Prone',
      mode: 'on_foot',
      xPct: mirrorX(58),
      yPct: 75,
      scale: compactScale * 0.92,
      opacity: 0.88,
      rotationDeg: 0,
      visible: true,
    },
    melee: {
      id: 'melee',
      label: 'Melee',
      mode: 'on_foot',
      xPct: mirrorX(67),
      yPct: 62,
      scale: compactScale * 0.92,
      opacity: 0.88,
      rotationDeg: 0,
      visible: true,
    },
    medkit: {
      id: 'medkit',
      label: 'Medkit',
      mode: 'on_foot',
      xPct: mirrorX(22),
      yPct: 76,
      scale: compactScale * 0.92,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    glooWall: {
      id: 'glooWall',
      label: 'Gloo Wall',
      mode: 'on_foot',
      xPct: mirrorX(22),
      yPct: 63,
      scale: compactScale * 0.94,
      opacity: 0.92,
      rotationDeg: 0,
      visible: true,
    },
    grenade: {
      id: 'grenade',
      label: 'Grenade',
      mode: 'on_foot',
      xPct: mirrorX(31),
      yPct: 76,
      scale: compactScale * 0.92,
      opacity: 0.92,
      rotationDeg: 0,
      visible: true,
    },
    inventory: {
      id: 'inventory',
      label: 'Backpack',
      mode: 'on_foot',
      xPct: mirrorX(31),
      yPct: 63,
      scale: compactScale * 0.9,
      opacity: 0.88,
      rotationDeg: 0,
      visible: true,
    },
    map: {
      id: 'map',
      label: 'Map',
      mode: 'on_foot',
      xPct: mirrorX(14),
      yPct: 36,
      scale: compactScale * 0.9,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    settings: {
      id: 'settings',
      label: 'Settings',
      mode: 'on_foot',
      xPct: mirrorX(24),
      yPct: 36,
      scale: compactScale * 0.9,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    weaponSwitch: {
      id: 'weaponSwitch',
      label: 'Weapon Switch',
      mode: 'on_foot',
      xPct: mirrorX(88),
      yPct: 37,
      scale: compactScale,
      opacity: 0.92,
      rotationDeg: 0,
      visible: true,
    },
    holster: {
      id: 'holster',
      label: 'Holster / Draw',
      mode: 'on_foot',
      xPct: mirrorX(76),
      yPct: 37,
      scale: compactScale * 0.92,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    interact: {
      id: 'interact',
      label: 'Interact / Loot / Door',
      mode: 'on_foot',
      xPct: mirrorX(50),
      yPct: 68,
      scale: compactScale,
      opacity: 0.95,
      rotationDeg: 0,
      visible: true,
    },
    // VEHICLE MODE LAYOUT
    vehSteer: {
      id: 'vehSteer',
      label: 'Steer Pad',
      mode: 'vehicle',
      xPct: mirrorX(14),
      yPct: 71,
      scale: compactScale,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    vehAccel: {
      id: 'vehAccel',
      label: 'Accelerate',
      mode: 'vehicle',
      xPct: mirrorX(88),
      yPct: 68,
      scale: compactScale * 1.08,
      opacity: 0.94,
      rotationDeg: 0,
      visible: true,
    },
    vehBrake: {
      id: 'vehBrake',
      label: 'Brake / Reverse',
      mode: 'vehicle',
      xPct: mirrorX(76),
      yPct: 71,
      scale: compactScale,
      opacity: 0.9,
      rotationDeg: 0,
      visible: true,
    },
    vehBoost: {
      id: 'vehBoost',
      label: 'Nitro Boost',
      mode: 'vehicle',
      xPct: mirrorX(88),
      yPct: 50,
      scale: compactScale,
      opacity: 0.92,
      rotationDeg: 0,
      visible: true,
    },
    vehHorn: {
      id: 'vehHorn',
      label: 'Horn',
      mode: 'vehicle',
      xPct: mirrorX(76),
      yPct: 53,
      scale: compactScale * 0.92,
      opacity: 0.88,
      rotationDeg: 0,
      visible: true,
    },
    vehExit: {
      id: 'vehExit',
      label: 'Exit Vehicle',
      mode: 'vehicle',
      xPct: mirrorX(87),
      yPct: 37,
      scale: compactScale,
      opacity: 0.95,
      rotationDeg: 0,
      visible: true,
    },
  };
}

export function loadHudProfile(slotId: 1 | 2 | 3 = 1): CustomHudProfile {
  const fallback: CustomHudProfile = {
    slotId,
    preset: 'right_hand',
    locked: false,
    buttons: buildPresetButtons('right_hand'),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${slotId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CustomHudProfile>;
    const defaults = buildPresetButtons(parsed.preset ?? 'right_hand');
    return {
      slotId,
      preset: parsed.preset ?? 'right_hand',
      locked: Boolean(parsed.locked),
      buttons: { ...defaults, ...(parsed.buttons ?? {}) },
    };
  } catch {
    return fallback;
  }
}

export function saveHudProfile(profile: CustomHudProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${profile.slotId}`,
      JSON.stringify(profile)
    );
  } catch {
    // Ignore storage quota errors
  }
}
