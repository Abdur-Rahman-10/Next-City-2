export type TimeOfDayPreset = 'day' | 'sunset' | 'night';
export type WeatherMode = 'clear' | 'rain';
export type MissionType = 'recon_run' | 'harbor_courier' | 'vigilante';
export type PickupKind =
  | 'medkit'
  | 'armor'
  | 'cash'
  | 'ammo'
  | 'gloo_wall'
  | 'grenade'
  | 'helmet_1'
  | 'helmet_2'
  | 'helmet_3'
  | 'vest_1'
  | 'vest_2'
  | 'vest_3'
  | 'backpack_1'
  | 'backpack_2'
  | 'backpack_3';

export interface EnvironmentLightingConfig {
  label: string;
  skyHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyHex: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  rimHex: number;
  rimIntensity: number;
  fogBaseDensity: number;
  facadeEmissive: number;
}

export const ENVIRONMENT_LIGHTING: Record<TimeOfDayPreset, EnvironmentLightingConfig> = {
  day: {
    label: 'Coastal Day',
    skyHex: 0x6296c8,
    hemiSkyHex: 0xcbeafe,
    hemiGroundHex: 0x334155,
    hemiIntensity: 1.05,
    keyHex: 0xfff3db,
    keyIntensity: 2.55,
    keyPos: [76, 118, 52],
    rimHex: 0x7dd3fc,
    rimIntensity: 0.55,
    fogBaseDensity: 0.0011,
    facadeEmissive: 0.25,
  },
  sunset: {
    label: 'Golden Sunset',
    skyHex: 0x7c3e32,
    hemiSkyHex: 0xfdba74,
    hemiGroundHex: 0x1e293b,
    hemiIntensity: 0.88,
    keyHex: 0xffa45b,
    keyIntensity: 2.4,
    keyPos: [110, 42, -68],
    rimHex: 0x38bdf8,
    rimIntensity: 0.68,
    fogBaseDensity: 0.0014,
    facadeEmissive: 0.55,
  },
  night: {
    label: 'Neon Night',
    skyHex: 0x0b1322,
    hemiSkyHex: 0x4b749f,
    hemiGroundHex: 0x0f172a,
    hemiIntensity: 0.68,
    keyHex: 0x93c5fd,
    keyIntensity: 1.38,
    keyPos: [-60, 88, 60],
    rimHex: 0x38bdf8,
    rimIntensity: 0.9,
    fogBaseDensity: 0.0016,
    facadeEmissive: 1.15,
  },
};

export interface ServiceLandmarkDef {
  id: 'harbor_garage' | 'central_hospital' | 'metro_precinct' | 'civic_bank' | 'harbor_port_garage';
  kind: 'garage' | 'hospital' | 'precinct' | 'bank';
  name: string;
  x: number;
  z: number;
  actionPrompt: string;
}

export const SERVICE_LANDMARKS: ServiceLandmarkDef[] = [
  {
    id: 'harbor_garage',
    kind: 'garage',
    name: 'Downtown Respray & Repair Garage',
    x: 46,
    z: -46,
    actionPrompt: 'Press E · Repair, Refuel & Respray ($100)',
  },
  {
    id: 'central_hospital',
    kind: 'hospital',
    name: 'Central Hospital Medical Bay',
    x: -46,
    z: 46,
    actionPrompt: 'Press E · Full Medical Restore + Medkit ($75)',
  },
  {
    id: 'metro_precinct',
    kind: 'precinct',
    name: 'Metro Police Precinct',
    x: -46,
    z: -46,
    actionPrompt: 'Press E · Clear Wanted Record ($150)',
  },
  {
    id: 'civic_bank',
    kind: 'bank',
    name: 'Civic Bank & Armory Plaza',
    x: 46,
    z: 46,
    actionPrompt: 'Press E · Collect Armored Vest & Reserve Ammo ($120)',
  },
  {
    id: 'harbor_port_garage',
    kind: 'garage',
    name: 'Harbor Port Repair & Service Bay',
    x: 520,
    z: 480,
    actionPrompt: 'Press E · Harbor Repair, Refuel & Respray ($100)',
  },
];

export const RESPAWN_HOSPITAL_POS: [number, number, number] = [-46, 0.25, 36];

export const VEHICLE_RESPRAY_COLORS: number[] = [
  0xe2e8f0, // Silver
  0xdc2626, // Crimson Red
  0x0284c7, // Electric Cobalt
  0xf59e0b, // Sunset Gold
  0x10b981, // Emerald Metallic
  0x1e293b, // Stealth Obsidian
];

export interface MissionDef {
  type: MissionType;
  title: string;
  objective: string;
  targetX: number;
  targetZ: number;
  rewardCash: number;
}

export const MISSION_ROTATION: MissionDef[] = [
  {
    type: 'recon_run',
    title: 'Military Compound Recon',
    objective: 'Scout the Military Command Bunker in the North Sector',
    targetX: 0,
    targetZ: -595,
    rewardCash: 450,
  },
  {
    type: 'harbor_courier',
    title: 'Harbor Freight Delivery',
    objective: 'Cross the Canal Bridge to Harbor Port Service Bay',
    targetX: 520,
    targetZ: 480,
    rewardCash: 550,
  },
  {
    type: 'vigilante',
    title: 'Industrial Foundry Sweep',
    objective: 'Secure the West Steel Foundry perimeter',
    targetX: -508,
    targetZ: 505,
    rewardCash: 500,
  },
  {
    type: 'harbor_courier',
    title: 'Commercial Plaza Run',
    objective: 'Reach HyperMart Superstore in the Commercial District',
    targetX: 510,
    targetZ: -488,
    rewardCash: 400,
  },
  {
    type: 'recon_run',
    title: 'South Ridge Lookout',
    objective: 'Investigate the South Ridge Ranger Cabin',
    targetX: 80,
    targetZ: 720,
    rewardCash: 475,
  },
];
