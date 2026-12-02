export type DistrictId =
  | 'downtown'
  | 'residential'
  | 'industrial'
  | 'commercial'
  | 'military'
  | 'harbor'
  | 'forest'
  | 'highways'
  | 'village_north'
  | 'village_west'
  | 'village_east'
  | 'agriculture'
  | 'countryside'
  | 'mountains';

export interface DistrictDef {
  id: DistrictId;
  name: string;
  shortName: string;
  centerX: number;
  centerZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  colorHex: string;
  description: string;
}

export interface CityColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY: number;
}

export interface CitySpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export type EnterableBuildingKind =
  | 'downtown_atrium'
  | 'suburban_house'
  | 'commercial_store'
  | 'industrial_warehouse'
  | 'harbor_warehouse'
  | 'military_bunker'
  | 'military_barracks'
  | 'forest_cabin'
  | 'village_tin_house'
  | 'village_brick_house'
  | 'village_tea_stall'
  | 'farm_shed';

export interface EnterableBuildingDef {
  id: string;
  name: string;
  district: DistrictId;
  kind: EnterableBuildingKind;
  x: number;
  z: number;
  width: number;
  depth: number;
  stories: 1 | 2;
  /** Orientation in multiples of 90 deg (0 = +Z front, 1 = +X, 2 = -Z, 3 = -X) */
  facing: 0 | 1 | 2 | 3;
}

export interface RuralRoadSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  paved: boolean;
}

export interface PondZoneDef {
  id: string;
  name: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export interface RicePaddyDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  terraces: number;
}

export interface MountainPeakDef {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface DoorPlacementDef {
  id: string;
  buildingId: string;
  side: 'front' | 'rear';
  hingeX: number;
  hingeZ: number;
  baseYaw: number;
  leafWidth: number;
  closedCollider: CityColliderBox;
}

export const CITY_MAP_HALF_SPAN = 1600; // 3200m x 3200m (3.2 km x 3.2 km)
export const CITY_PLAYABLE_BOUND = 1580;
export const CITY_ROAD_AVENUES = [-540, -240, 0, 240, 540] as const;
export const CITY_RING_HIGHWAY = 820;

export const CANAL_Z_CENTER = 205;
export const CANAL_HALF_WIDTH = 17;
export const BRIDGE_X_CENTERS = [-540, 0, 540] as const;
export const BRIDGE_HALF_WIDTH = 9.5;

export const RURAL_ROAD_SEGMENTS: RuralRoadSegment[] = [
  // North Ring -> Northbrook Village & Agriculture Valley
  { id: 'road-north-village', x1: -240, z1: -820, x2: -360, z2: -1180, width: 11, paved: true },
  { id: 'road-north-cross', x1: -560, z1: -1140, x2: 560, z2: -1140, width: 9.5, paved: false },
  { id: 'road-agri-east', x1: 540, z1: -820, x2: 460, z2: -1140, width: 10, paved: false },
  // West Ring -> Westvale Creek Village
  { id: 'road-west-village', x1: -820, z1: -240, x2: -1240, z2: -180, width: 11, paved: true },
  { id: 'road-west-trail', x1: -1180, z1: -440, x2: -1180, z2: 260, width: 8.5, paved: false },
  // East Ring -> Suncrest Lakeside Village
  { id: 'road-east-village', x1: 820, z1: 240, x2: 1240, z2: 180, width: 11, paved: true },
  { id: 'road-east-trail', x1: 1180, z1: -160, x2: 1180, z2: 520, width: 8.5, paved: false },
  // South Countryside & Mountain Foothill Scenic Connectors
  { id: 'road-south-west', x1: -540, z1: 820, x2: -860, z2: 1240, width: 10, paved: true },
  { id: 'road-south-east', x1: 540, z1: 820, x2: 920, z2: 1200, width: 10, paved: false },
  { id: 'road-mountain-pass', x1: 560, z1: -1140, x2: 980, z2: -940, width: 8.5, paved: false },
];

export const POND_ZONES: PondZoneDef[] = [
  { id: 'pond-north', name: 'Northbrook Lotus Pond', x: -435, z: -1245, rx: 34, rz: 24 },
  { id: 'pond-west', name: 'Westvale Creek Basin', x: -1275, z: 40, rx: 32, rz: 44 },
  { id: 'pond-east', name: 'Suncrest Village Pond', x: 1265, z: 315, rx: 38, rz: 30 },
];

export const RICE_PADDIES: RicePaddyDef[] = [
  { id: 'paddy-north-1', x: -210, z: -1235, width: 88, depth: 56, terraces: 3 },
  { id: 'paddy-agri-1', x: 355, z: -1045, width: 108, depth: 66, terraces: 4 },
  { id: 'paddy-agri-2', x: 545, z: -1240, width: 104, depth: 62, terraces: 3 },
  { id: 'paddy-east-1', x: 1055, z: 335, width: 84, depth: 58, terraces: 3 },
];

export const MOUNTAIN_PEAKS: MountainPeakDef[] = [
  { id: 'peak-nw-crag', name: 'Ironspire Crag', x: -1340, z: -1260, radius: 340, height: 112 },
  { id: 'peak-n-ridge', name: 'Northwatch Peak', x: -780, z: -1450, radius: 290, height: 94 },
  { id: 'peak-ne-summit', name: 'Cloudcrest Summit', x: 1160, z: -1260, radius: 390, height: 128 },
  { id: 'peak-ne-spur', name: 'Emerald Ridge', x: 1410, z: -880, radius: 300, height: 96 },
  { id: 'peak-e-bluff', name: 'Suncrest Highland', x: 1450, z: -360, radius: 260, height: 74 },
  { id: 'peak-se-hill', name: 'Timberline Tor', x: 1380, z: 980, radius: 310, height: 82 },
  { id: 'peak-sw-hill', name: 'Misty Valley Knob', x: -1360, z: 1280, radius: 320, height: 86 },
];

export const CITY_DISTRICTS: DistrictDef[] = [
  {
    id: 'downtown',
    name: 'Downtown Skyscraper District',
    shortName: 'Downtown',
    centerX: 0,
    centerZ: -20,
    minX: -250,
    maxX: 250,
    minZ: -250,
    maxZ: 185,
    colorHex: '#38bdf8',
    description: 'High-rise glass towers, Civic Bank, Metro Precinct, Hospital & 2-story Atrium HQ.',
  },
  {
    id: 'residential',
    name: 'Residential Neighborhood',
    shortName: 'Residential',
    centerX: -540,
    centerZ: -490,
    minX: -880,
    maxX: -250,
    minZ: -860,
    maxZ: -120,
    colorHex: '#10b981',
    description: 'Two-story suburban homes with porches, interior rooms, staircases & neighborhood lanes.',
  },
  {
    id: 'commercial',
    name: 'Shopping & Commercial District',
    shortName: 'Commercial',
    centerX: 540,
    centerZ: -490,
    minX: 250,
    maxX: 880,
    minZ: -860,
    maxZ: -120,
    colorHex: '#f59e0b',
    description: 'Retail supermarkets, corner plazas, neon storefronts & open parking concourses.',
  },
  {
    id: 'military',
    name: 'Military Restricted Compound',
    shortName: 'Military Base',
    centerX: 0,
    centerZ: -580,
    minX: -250,
    maxX: 250,
    minZ: -880,
    maxZ: -250,
    colorHex: '#ef4444',
    description: 'Perimeter blast walls, helipad, radar array, enterable command bunker & 2-story barracks.',
  },
  {
    id: 'industrial',
    name: 'Industrial Zone',
    shortName: 'Industrial',
    centerX: -540,
    centerZ: 540,
    minX: -880,
    maxX: -250,
    minZ: 225,
    maxZ: 860,
    colorHex: '#f97316',
    description: 'Heavy steel plants, silos, fuel depots & catwalk freight warehouses.',
  },
  {
    id: 'harbor',
    name: 'Harbor & Warehouse Area',
    shortName: 'Harbor',
    centerX: 560,
    centerZ: 540,
    minX: 250,
    maxX: 900,
    minZ: 225,
    maxZ: 880,
    colorHex: '#06b6d4',
    description: 'Canal piers, stacked cargo containers, port warehouses & Harbor Respray Garage.',
  },
  {
    id: 'highways',
    name: 'Highways, Bridges & Interchanges',
    shortName: 'Highways',
    centerX: 0,
    centerZ: 205,
    minX: -250,
    maxX: 250,
    minZ: 185,
    maxZ: 520,
    colorHex: '#94a3b8',
    description: 'Multi-lane expressway grid, canal crossing bridges & fast vehicle corridors.',
  },
  {
    id: 'forest',
    name: 'Open Fields & Forest Outskirts',
    shortName: 'Forest & Hills',
    centerX: 0,
    centerZ: 740,
    minX: -900,
    maxX: 900,
    minZ: 520,
    maxZ: 960,
    colorHex: '#22c55e',
    description: 'Rolling hills, pine clearings, dirt trails, sniper overlooks & ranger cabins.',
  },
  {
    id: 'village_north',
    name: 'Northbrook Paddy Village',
    shortName: 'North Village',
    centerX: -360,
    centerZ: -1160,
    minX: -660,
    maxX: -40,
    minZ: -1360,
    maxZ: -920,
    colorHex: '#84cc16',
    description: 'Tin-roof & brick village homes, bamboo groves, lotus pond & roadside tea stall.',
  },
  {
    id: 'village_west',
    name: 'Westvale Creek Village',
    shortName: 'West Village',
    centerX: -1180,
    centerZ: -140,
    minX: -1460,
    maxX: -910,
    minZ: -460,
    maxZ: 240,
    colorHex: '#14b8a6',
    description: 'Creekside homesteads, wooden fences, market shop & timber bridge trail.',
  },
  {
    id: 'village_east',
    name: 'Suncrest Lakeside Village',
    shortName: 'East Village',
    centerX: 1180,
    centerZ: 180,
    minX: 910,
    maxX: 1460,
    minZ: -180,
    maxZ: 520,
    colorHex: '#eab308',
    description: 'Traditional pitched-roof homes, open tea veranda, irrigated fields & quiet pond.',
  },
  {
    id: 'agriculture',
    name: 'Golden Terrace Farmlands',
    shortName: 'Farmlands',
    centerX: 460,
    centerZ: -1120,
    minX: 40,
    maxX: 860,
    minZ: -1360,
    maxZ: -890,
    colorHex: '#a3e635',
    description: 'Terraced irrigated rice paddies, tractor sheds, grain barns & dusty farm roads.',
  },
  {
    id: 'countryside',
    name: 'Countryside Groves & Valleys',
    shortName: 'Countryside',
    centerX: 0,
    centerZ: 1220,
    minX: -1580,
    maxX: 1580,
    minZ: 960,
    maxZ: 1580,
    colorHex: '#16a34a',
    description: 'Lush meadows, winding country highways, bamboo clusters & scenic viewpoints.',
  },
  {
    id: 'mountains',
    name: 'Cloudcrest Mountain Range',
    shortName: 'Mountains',
    centerX: 1160,
    centerZ: -1200,
    minX: 860,
    maxX: 1580,
    minZ: -1580,
    maxZ: -580,
    colorHex: '#a8a29e',
    description: 'High granite ridges, rocky cliffs, alpine pine forests & mountain pass trails.',
  },
];

export const ENTERABLE_BUILDINGS: EnterableBuildingDef[] = [
  // Downtown (including right next to player start for immediate interior testing)
  { id: 'dt-atrium-east', name: 'Downtown Atrium HQ', district: 'downtown', kind: 'downtown_atrium', x: 26, z: 16, width: 18, depth: 18, stories: 2, facing: 3 },
  { id: 'dt-atrium-west', name: 'Civic Security Office', district: 'downtown', kind: 'downtown_atrium', x: -26, z: -18, width: 18, depth: 18, stories: 2, facing: 1 },
  { id: 'dt-exchange', name: 'Metro Trade Annex', district: 'downtown', kind: 'commercial_store', x: 118, z: -116, width: 18, depth: 16, stories: 1, facing: 0 },
  { id: 'dt-clinic', name: 'Downtown Field Clinic', district: 'downtown', kind: 'downtown_atrium', x: -118, z: 116, width: 18, depth: 18, stories: 2, facing: 2 },

  // Residential NW
  { id: 'res-villa-1', name: 'Oakridge 2-Story House', district: 'residential', kind: 'suburban_house', x: -512, z: -488, width: 16, depth: 16, stories: 2, facing: 0 },
  { id: 'res-villa-2', name: 'Maple Court Residence', district: 'residential', kind: 'suburban_house', x: -572, z: -488, width: 16, depth: 16, stories: 2, facing: 0 },
  { id: 'res-villa-3', name: 'Pineview Townhouse', district: 'residential', kind: 'suburban_house', x: -492, z: -560, width: 16, depth: 16, stories: 2, facing: 2 },
  { id: 'res-villa-4', name: 'Cedar Duplex', district: 'residential', kind: 'suburban_house', x: -640, z: -380, width: 16, depth: 16, stories: 2, facing: 1 },

  // Commercial NE
  { id: 'com-mart-1', name: 'HyperMart Superstore', district: 'commercial', kind: 'commercial_store', x: 510, z: -488, width: 22, depth: 18, stories: 1, facing: 0 },
  { id: 'com-arcade', name: 'Eastside Plaza Mall', district: 'commercial', kind: 'downtown_atrium', x: 576, z: -488, width: 18, depth: 18, stories: 2, facing: 0 },
  { id: 'com-cafe', name: 'Sunburst Corner Market', district: 'commercial', kind: 'commercial_store', x: 472, z: -320, width: 18, depth: 16, stories: 1, facing: 1 },

  // Military North
  { id: 'mil-bunker-hq', name: 'Military Command Bunker', district: 'military', kind: 'military_bunker', x: 0, z: -595, width: 22, depth: 18, stories: 1, facing: 0 },
  { id: 'mil-barracks-w', name: 'West Armory Barracks', district: 'military', kind: 'military_barracks', x: -72, z: -555, width: 18, depth: 16, stories: 2, facing: 1 },
  { id: 'mil-barracks-e', name: 'East Alpha Barracks', district: 'military', kind: 'military_barracks', x: 72, z: -555, width: 18, depth: 16, stories: 2, facing: 3 },

  // Industrial SW
  { id: 'ind-foundry', name: 'West Steel Foundry', district: 'industrial', kind: 'industrial_warehouse', x: -508, z: 505, width: 24, depth: 20, stories: 2, facing: 0 },
  { id: 'ind-plant', name: 'Turbine Assembly Hall', district: 'industrial', kind: 'industrial_warehouse', x: -582, z: 580, width: 24, depth: 20, stories: 2, facing: 2 },
  { id: 'ind-office', name: 'Dispatch Control Building', district: 'industrial', kind: 'downtown_atrium', x: -410, z: 420, width: 18, depth: 18, stories: 2, facing: 0 },

  // Harbor SE
  { id: 'har-warehouse-1', name: 'Pier 4 Freight Warehouse', district: 'harbor', kind: 'harbor_warehouse', x: 512, z: 495, width: 24, depth: 20, stories: 2, facing: 0 },
  { id: 'har-warehouse-2', name: 'Container Customs Bay', district: 'harbor', kind: 'harbor_warehouse', x: 585, z: 585, width: 24, depth: 20, stories: 2, facing: 2 },
  { id: 'har-port-hq', name: 'Harbor Master 2F Office', district: 'harbor', kind: 'downtown_atrium', x: 420, z: 360, width: 18, depth: 18, stories: 2, facing: 0 },

  // Forest & Outskirts
  { id: 'for-cabin-south', name: 'South Ridge Ranger Cabin', district: 'forest', kind: 'forest_cabin', x: 80, z: 720, width: 14, depth: 14, stories: 1, facing: 2 },
  { id: 'for-cabin-west', name: 'West Pines Lookout Lodge', district: 'forest', kind: 'forest_cabin', x: -890, z: -80, width: 14, depth: 14, stories: 1, facing: 1 },
  { id: 'for-cabin-east', name: 'East Valley Boathouse', district: 'forest', kind: 'forest_cabin', x: 890, z: 60, width: 14, depth: 14, stories: 1, facing: 3 },

  // Village North (Northbrook Paddy Village)
  { id: 'vn-house-1', name: 'Northbrook Tin Homestead', district: 'village_north', kind: 'village_tin_house', x: -395, z: -1105, width: 14, depth: 12, stories: 1, facing: 0 },
  { id: 'vn-house-2', name: 'Northbrook Brick Cottage', district: 'village_north', kind: 'village_brick_house', x: -315, z: -1195, width: 14, depth: 14, stories: 2, facing: 2 },
  { id: 'vn-tea-stall', name: 'Lotus Road Tea Stall', district: 'village_north', kind: 'village_tea_stall', x: -355, z: -1158, width: 10, depth: 8, stories: 1, facing: 0 },

  // Village West (Westvale Creek Village)
  { id: 'vw-house-1', name: 'Westvale Stone Farmhouse', district: 'village_west', kind: 'village_brick_house', x: -1140, z: -215, width: 14, depth: 14, stories: 2, facing: 1 },
  { id: 'vw-house-2', name: 'Westvale Tin Storefront', district: 'village_west', kind: 'village_tin_house', x: -1225, z: -120, width: 14, depth: 12, stories: 1, facing: 0 },
  { id: 'vw-tea-stall', name: 'Creekside Chai Veranda', district: 'village_west', kind: 'village_tea_stall', x: -1185, z: -155, width: 10, depth: 8, stories: 1, facing: 1 },

  // Village East (Suncrest Lakeside Village)
  { id: 've-house-1', name: 'Suncrest Pitched Residence', district: 'village_east', kind: 'village_brick_house', x: 1140, z: 145, width: 14, depth: 14, stories: 2, facing: 3 },
  { id: 've-house-2', name: 'Suncrest Tin Cottage', district: 'village_east', kind: 'village_tin_house', x: 1225, z: 225, width: 14, depth: 12, stories: 1, facing: 2 },
  { id: 've-tea-stall', name: 'Suncrest Village Tea Shop', district: 'village_east', kind: 'village_tea_stall', x: 1175, z: 185, width: 10, depth: 8, stories: 1, facing: 3 },

  // Agriculture & Countryside
  { id: 'agr-barn-1', name: 'Golden Terrace Farm Barn', district: 'agriculture', kind: 'farm_shed', x: 460, z: -1105, width: 18, depth: 14, stories: 1, facing: 0 },
  { id: 'cnt-roadhouse', name: 'Southern Valley Roadhouse', district: 'countryside', kind: 'village_brick_house', x: -720, z: 1140, width: 16, depth: 14, stories: 2, facing: 2 },
];

export function isOnBridgeSpan(x: number, z: number): boolean {
  if (z < CANAL_Z_CENTER - 24 || z > CANAL_Z_CENTER + 24) return false;
  for (let i = 0; i < BRIDGE_X_CENTERS.length; i++) {
    if (Math.abs(x - BRIDGE_X_CENTERS[i]) <= BRIDGE_HALF_WIDTH) return true;
  }
  return false;
}

export function isInCanalWater(x: number, z: number): boolean {
  return Math.abs(z - CANAL_Z_CENTER) <= CANAL_HALF_WIDTH && !isOnBridgeSpan(x, z);
}

function distanceToSegmentSq(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const wx = px - x1;
  const wz = pz - z1;
  const c1 = vx * wx + vz * wz;
  if (c1 <= 0) return wx * wx + wz * wz;
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) {
    const dx = px - x2;
    const dz = pz - z2;
    return dx * dx + dz * dz;
  }
  const b = c1 / c2;
  const bx = x1 + b * vx;
  const bz = z1 + b * vz;
  const dx = px - bx;
  const dz = pz - bz;
  return dx * dx + dz * dz;
}

/**
 * Deterministic terrain & bridge elevation across the 3.2 km x 3.2 km map.
 * Urban grid & building pads remain flat at 0.0; canal & ponds dip smoothly;
 * bridges arch cleanly over the canal up to +2.1m; rural roads & village pads flatten smoothly;
 * outer countryside rolls gently while outer Mountain Range ridges tower up to ~128m.
 */
export function getTerrainHeightAt(x: number, z: number): number {
  // 1. Canal bridges & canal waterbed
  if (z >= CANAL_Z_CENTER - 24 && z <= CANAL_Z_CENTER + 24 && Math.abs(x) <= 980) {
    for (let i = 0; i < BRIDGE_X_CENTERS.length; i++) {
      if (Math.abs(x - BRIDGE_X_CENTERS[i]) <= BRIDGE_HALF_WIDTH) {
        const norm = Math.abs(z - CANAL_Z_CENTER) / 24;
        return Number((2.1 * Math.cos(norm * Math.PI * 0.5)).toFixed(3));
      }
    }
    if (Math.abs(z - CANAL_Z_CENTER) <= CANAL_HALF_WIDTH) {
      return -2.2;
    }
  }

  // 2. Keep inner major city avenues & ring highway flat at 0.0
  if (Math.abs(x) <= 860 && Math.abs(z) <= 860) {
    for (let i = 0; i < CITY_ROAD_AVENUES.length; i++) {
      if (Math.abs(x - CITY_ROAD_AVENUES[i]) <= 12 || Math.abs(z - CITY_ROAD_AVENUES[i]) <= 12) {
        return 0;
      }
    }
    if (Math.abs(Math.abs(x) - CITY_RING_HIGHWAY) <= 13 || Math.abs(Math.abs(z) - CITY_RING_HIGHWAY) <= 13) {
      return 0;
    }
  }

  // 3. Village ponds dip smoothly below water level
  for (let i = 0; i < POND_ZONES.length; i++) {
    const p = POND_ZONES[i];
    const nx = (x - p.x) / p.rx;
    const nz = (z - p.z) / p.rz;
    const d2 = nx * nx + nz * nz;
    if (d2 < 1.25) {
      if (d2 < 0.72) return -1.55;
      const t = (d2 - 0.72) / 0.53;
      return Number((-1.55 * (1 - t)).toFixed(3));
    }
  }

  // 4. Rice paddy irrigated terrace flats (gentle stepped levels ~0.15m - 0.75m)
  for (let i = 0; i < RICE_PADDIES.length; i++) {
    const rp = RICE_PADDIES[i];
    if (Math.abs(x - rp.x) <= rp.width * 0.5 + 4 && Math.abs(z - rp.z) <= rp.depth * 0.5 + 4) {
      const normZ = Math.max(0, Math.min(0.999, (z - (rp.z - rp.depth * 0.5)) / rp.depth));
      const step = Math.floor(normZ * rp.terraces);
      return Number((0.12 + step * 0.35).toFixed(3));
    }
  }

  // 5. Keep all enterable building footprints flat at 0.0 (or local pad height)
  for (let i = 0; i < ENTERABLE_BUILDINGS.length; i++) {
    const b = ENTERABLE_BUILDINGS[i];
    if (Math.abs(x - b.x) <= b.width + 6 && Math.abs(z - b.z) <= b.depth + 6) {
      return 0;
    }
  }

  // 6. Compute natural countryside + mountain elevation
  const absX = Math.abs(x);
  const absZ = Math.abs(z);
  const outerRatio = Math.max(0, (Math.max(absX, absZ) - 760) / 220);
  const southMeadow = absX < 210 && z > 560 ? Math.min(1, (z - 560) / 140) : 0;
  const hillMask = Math.min(1, Math.max(outerRatio, southMeadow * 0.8));

  let elev = 0;
  if (hillMask > 0.01) {
    const wave =
      Math.sin(x * 0.011) * Math.cos(z * 0.011) * 5.6 +
      Math.sin(x * 0.027 + 1.1) * Math.sin(z * 0.023) * 2.5 +
      3.8;
    elev = Math.max(0, wave * hillMask);
  }

  // Mountain Range peaks & ridged foothills (outside villages & main ring)
  for (let i = 0; i < MOUNTAIN_PEAKS.length; i++) {
    const m = MOUNTAIN_PEAKS[i];
    const dist = Math.hypot(x - m.x, z - m.z);
    if (dist < m.radius) {
      const t = 1 - dist / m.radius;
      const ridge = 0.82 + 0.18 * Math.sin(x * 0.038 + i) * Math.cos(z * 0.034 - i);
      const peakH = Math.pow(t, 1.55) * m.height * ridge;
      if (peakH > elev) elev = peakH;
    }
  }

  // 7. Smoothly grade rural connector roads & village plazas toward traversable heights
  let minRoadDist = 999;
  for (let i = 0; i < RURAL_ROAD_SEGMENTS.length; i++) {
    const r = RURAL_ROAD_SEGMENTS[i];
    const d = Math.sqrt(distanceToSegmentSq(x, z, r.x1, r.z1, r.x2, r.z2));
    if (d < r.width * 0.5 + 8) {
      minRoadDist = Math.min(minRoadDist, Math.max(0, d - r.width * 0.5) / 8);
    }
  }
  if (minRoadDist < 1) {
    // Keep rural roads gentle (near flat 0.0 - 2.5m) so vehicles glide cleanly
    const roadGrade = Math.min(elev * 0.12, 2.2);
    elev = roadGrade + (elev - roadGrade) * minRoadDist;
  }

  return Number(Math.max(-2.2, elev).toFixed(3));
}

export function getDistrictAt(x: number, z: number): DistrictDef {
  if (isOnBridgeSpan(x, z)) {
    return CITY_DISTRICTS.find((d) => d.id === 'highways')!;
  }
  // Core City Districts (unchanged exact coordinates)
  if (Math.abs(x) <= 250 && Math.abs(z - -20) <= 220 && z < 185) {
    return CITY_DISTRICTS.find((d) => d.id === 'downtown')!;
  }
  if (x >= -250 && x <= 250 && z >= -880 && z <= -250) {
    return CITY_DISTRICTS.find((d) => d.id === 'military')!;
  }
  if (x < -250 && x >= -880 && z < 188 && z >= -860) {
    return CITY_DISTRICTS.find((d) => d.id === 'residential')!;
  }
  if (x > 250 && x <= 880 && z < 188 && z >= -860) {
    return CITY_DISTRICTS.find((d) => d.id === 'commercial')!;
  }
  if (x < -250 && x >= -880 && z >= 222 && z <= 860) {
    return CITY_DISTRICTS.find((d) => d.id === 'industrial')!;
  }
  if (x > 250 && x <= 900 && z >= 222 && z <= 880) {
    return CITY_DISTRICTS.find((d) => d.id === 'harbor')!;
  }
  if (x >= -250 && x <= 250 && z >= 185 && z <= 520) {
    return CITY_DISTRICTS.find((d) => d.id === 'highways')!;
  }
  if (Math.abs(x) <= 900 && z >= 520 && z <= 960) {
    return CITY_DISTRICTS.find((d) => d.id === 'forest')!;
  }
  // Outer Villages, Agriculture, Countryside & Mountains
  if (x >= -680 && x <= -40 && z >= -1380 && z <= -900) {
    return CITY_DISTRICTS.find((d) => d.id === 'village_north')!;
  }
  if (x >= 40 && x <= 840 && z >= -1380 && z <= -890) {
    return CITY_DISTRICTS.find((d) => d.id === 'agriculture')!;
  }
  if (x <= -900 && z >= -520 && z <= 280) {
    return CITY_DISTRICTS.find((d) => d.id === 'village_west')!;
  }
  if (x >= 900 && z >= -220 && z <= 560) {
    return CITY_DISTRICTS.find((d) => d.id === 'village_east')!;
  }
  const h = getTerrainHeightAt(x, z);
  if (h >= 16 || (x >= 840 && z <= -540) || (x <= -900 && z <= -900)) {
    return CITY_DISTRICTS.find((d) => d.id === 'mountains')!;
  }
  return CITY_DISTRICTS.find((d) => d.id === 'countryside')!;
}

function rotateLocalPoint(lx: number, lz: number, facing: 0 | 1 | 2 | 3): [number, number] {
  if (facing === 1) return [lz, -lx];
  if (facing === 2) return [-lx, -lz];
  if (facing === 3) return [-lz, lx];
  return [lx, lz];
}

/**
 * Computes front & rear hinged doorway definitions for an enterable building.
 * Open tea stalls and industrial wide bays can remain open; enclosed structures get interactive doors.
 */
export function getDoorPlacementsForBuilding(b: EnterableBuildingDef): DoorPlacementDef[] {
  if (b.kind === 'village_tea_stall' || b.kind === 'farm_shed') return [];
  const hd = b.depth / 2;
  const wallT = 0.65;
  const frontHalf = b.kind === 'industrial_warehouse' || b.kind === 'harbor_warehouse' ? 2.1 : 1.5;
  const rearHalf = 1.4;
  const hTotal = b.stories === 2 ? 3.5 : 3.2;

  const buildDoor = (side: 'front' | 'rear', localZ: number, doorHalf: number, extraYaw: number): DoorPlacementDef => {
    const [hx, hz] = rotateLocalPoint(-doorHalf, localZ, b.facing);
    const [cx, cz] = rotateLocalPoint(0, localZ, b.facing);
    const sx = b.facing === 1 || b.facing === 3 ? wallT + 0.15 : doorHalf * 2;
    const sz = b.facing === 1 || b.facing === 3 ? doorHalf * 2 : wallT + 0.15;
    return {
      id: `${b.id}-door-${side}`,
      buildingId: b.id,
      side,
      hingeX: b.x + hx,
      hingeZ: b.z + hz,
      baseYaw: b.facing * (Math.PI / 2) + extraYaw,
      leafWidth: doorHalf * 2,
      closedCollider: {
        minX: b.x + cx - sx * 0.5,
        maxX: b.x + cx + sx * 0.5,
        minZ: b.z + cz - sz * 0.5,
        maxZ: b.z + cz + sz * 0.5,
        minY: 0,
        maxY: hTotal,
      },
    };
  };

  return [
    buildDoor('front', hd - wallT * 0.5, frontHalf, 0),
    buildDoor('rear', -hd + wallT * 0.5, rearHalf, Math.PI),
  ];
}

/**
 * Generates exact wall collider segments for an enterable building leaving wide doorways (>= 2.8m)
 * so both Three.js geometry and server/client collision share identical doorway openings.
 */
export function buildEnterableBuildingWallColliders(
  b: EnterableBuildingDef
): CityColliderBox[] {
  const hw = b.width / 2;
  const hd = b.depth / 2;
  const wallT = 0.65;
  const doorHalf = b.kind === 'industrial_warehouse' || b.kind === 'harbor_warehouse' ? 2.1 : 1.5;
  const hTotal = b.stories === 2 ? 7.8 : 4.2;
  const boxes: CityColliderBox[] = [];

  const pushLocalBox = (lx1: number, lx2: number, lz1: number, lz2: number, minY: number, maxY: number) => {
    const cx = (lx1 + lx2) * 0.5;
    const cz = (lz1 + lz2) * 0.5;
    const sx = Math.abs(lx2 - lx1);
    const sz = Math.abs(lz2 - lz1);
    const rot = b.facing;
    let rx = cx;
    let rz = cz;
    let rsx = sx;
    let rsz = sz;
    if (rot === 1) {
      rx = cz;
      rz = -cx;
      rsx = sz;
      rsz = sx;
    } else if (rot === 2) {
      rx = -cx;
      rz = -cz;
    } else if (rot === 3) {
      rx = -cz;
      rz = cx;
      rsx = sz;
      rsz = sx;
    }
    boxes.push({
      minX: b.x + rx - rsx * 0.5,
      maxX: b.x + rx + rsx * 0.5,
      minZ: b.z + rz - rsz * 0.5,
      maxZ: b.z + rz + rsz * 0.5,
      minY,
      maxY,
    });
  };

  if (b.kind === 'village_tea_stall' || b.kind === 'farm_shed') {
    // Open-front pavilion / barn (open +Z front, solid back & partial side walls)
    pushLocalBox(-hw, hw, -hd, -hd + wallT, 0, 3.6);
    pushLocalBox(-hw, -hw + wallT, -hd, hd * 0.4, 0, 3.6);
    pushLocalBox(hw - wallT, hw, -hd, hd * 0.4, 0, 3.6);
    return boxes;
  }

  // Front wall (+Z local) split by central wide doorway
  pushLocalBox(-hw, -doorHalf, hd - wallT, hd, 0, hTotal);
  pushLocalBox(doorHalf, hw, hd - wallT, hd, 0, hTotal);
  // Back wall (-Z local): secondary rear doorway for flow-through looting
  pushLocalBox(-hw, -1.4, -hd, -hd + wallT, 0, hTotal);
  pushLocalBox(1.4, hw, -hd, -hd + wallT, 0, hTotal);
  // Left & Right outer walls
  pushLocalBox(-hw, -hw + wallT, -hd, hd, 0, hTotal);
  pushLocalBox(hw - wallT, hw, -hd, hd, 0, hTotal);

  // Interior partition wall on Ground Floor (leaves wide center corridor)
  if (b.width >= 14) {
    pushLocalBox(-hw + wallT, -1.7, -0.35, 0.35, 0, 3.6);
    pushLocalBox(1.7, hw - wallT, -0.35, 0.35, 0, 3.6);
  }

  return boxes;
}

const LANDMARK_COORDS = new Set([
  '46,-46',
  '-46,46',
  '-46,-46',
  '46,46',
  '520,480',
]);

export function buildCityColliders(): CityColliderBox[] {
  const colliders: CityColliderBox[] = [];

  // 1. Downtown core solid skyscrapers (outside central spawn avenue & enterable buildings)
  const downtownBlocks = [-165, -105, -46, 46, 105, 165];
  downtownBlocks.forEach((bx, ix) => {
    downtownBlocks.forEach((bz, iz) => {
      if (Math.abs(bx) <= 36 && Math.abs(bz) <= 44) return;
      if (LANDMARK_COORDS.has(`${bx},${bz}`)) return;
      if (ENTERABLE_BUILDINGS.some((eb) => Math.hypot(eb.x - bx, eb.z - bz) < 28)) return;
      const seed = Math.abs(Math.sin(ix * 13.7 + iz * 29.3));
      const w = 14 + seed * 7;
      const d = 14 + ((seed * 17) % 1) * 7;
      const h = 34 + seed * 48;
      const halfW = (w + 2.2) / 2;
      const halfD = (d + 2.2) / 2;
      colliders.push({
        minX: bx - halfW,
        maxX: bx + halfW,
        minZ: bz - halfD,
        maxZ: bz + halfD,
        minY: 0,
        maxY: h + 8,
      });
    });
  });

  // 2. Open-bay Service Landmarks (open +Z front)
  const landmarks: [number, number][] = [
    [46, -46],
    [-46, 46],
    [-46, -46],
    [46, 46],
    [520, 480],
  ];
  for (const [lx, lz] of landmarks) {
    colliders.push(
      { minX: lx - 8, maxX: lx + 8, minZ: lz - 8.1, maxZ: lz - 7.1, minY: 0, maxY: 6.5 },
      { minX: lx - 8.1, maxX: lx - 7.1, minZ: lz - 8, maxZ: lz + 8, minY: 0, maxY: 6.5 },
      { minX: lx + 7.1, maxX: lx + 8.1, minZ: lz - 8, maxZ: lz + 8, minY: 0, maxY: 6.5 }
    );
  }

  // 3. All enterable multi-room & 2-story buildings across city & villages
  for (const eb of ENTERABLE_BUILDINGS) {
    colliders.push(...buildEnterableBuildingWallColliders(eb));
  }

  // 4. Military Base perimeter blast walls (with 24m North/South/East/West vehicle gates)
  colliders.push(
    { minX: -140, maxX: -12, minZ: -670, maxZ: -666, minY: 0, maxY: 5.5 },
    { minX: 12, maxX: 140, minZ: -670, maxZ: -666, minY: 0, maxY: 5.5 },
    { minX: -140, maxX: -12, minZ: -490, maxZ: -486, minY: 0, maxY: 5.5 },
    { minX: 12, maxX: 140, minZ: -490, maxZ: -486, minY: 0, maxY: 5.5 },
    { minX: -142, maxX: -138, minZ: -670, maxZ: -486, minY: 0, maxY: 5.5 },
    { minX: 138, maxX: 142, minZ: -670, maxZ: -486, minY: 0, maxY: 5.5 }
  );

  // 5. Mountain sheer rocky summit monoliths (prevent clipping into steep peak rock faces)
  for (const peak of MOUNTAIN_PEAKS) {
    const coreHalf = Math.min(28, peak.radius * 0.1);
    colliders.push({
      minX: peak.x - coreHalf,
      maxX: peak.x + coreHalf,
      minZ: peak.z - coreHalf,
      maxZ: peak.z + coreHalf,
      minY: peak.height * 0.45,
      maxY: peak.height + 24,
    });
  }

  return colliders;
}

export const CITY_COLLIDERS: CityColliderBox[] = buildCityColliders();

export function resolveCircleCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: CityColliderBox[] = CITY_COLLIDERS,
  y = 0
): { x: number; z: number; collided: boolean } {
  let rx = Math.max(-CITY_PLAYABLE_BOUND, Math.min(CITY_PLAYABLE_BOUND, x));
  let rz = Math.max(-CITY_PLAYABLE_BOUND, Math.min(CITY_PLAYABLE_BOUND, z));
  let collided = rx !== x || rz !== z;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const minY = b.minY ?? 0;
    if (y + 1.65 <= minY || y >= b.maxY) continue;
    if (
      rx + radius > b.minX &&
      rx - radius < b.maxX &&
      rz + radius > b.minZ &&
      rz - radius < b.maxZ
    ) {
      const penLeft = rx + radius - b.minX;
      const penRight = b.maxX - (rx - radius);
      const penTop = rz + radius - b.minZ;
      const penBottom = b.maxZ - (rz - radius);
      const minPen = Math.min(penLeft, penRight, penTop, penBottom);
      if (minPen === penLeft) rx = b.minX - radius;
      else if (minPen === penRight) rx = b.maxX + radius;
      else if (minPen === penTop) rz = b.minZ - radius;
      else rz = b.maxZ + radius;
      collided = true;
    }
  }

  return { x: rx, z: rz, collided };
}

export function buildFiftyPlayerSpawns(): CitySpawnPoint[] {
  const spawns: CitySpawnPoint[] = [];
  // 35 spawns distributed cleanly across city highways & bridges
  const coords = [-760, -540, -310, -140, 140, 340, 620];
  for (const road of CITY_ROAD_AVENUES) {
    for (const c of coords) {
      const resolved = resolveCircleCollisions(road + 5.0, c, 0.7);
      const y = getTerrainHeightAt(resolved.x, resolved.z);
      spawns.push({
        x: resolved.x,
        y,
        z: resolved.z,
        yaw: Math.atan2(-resolved.x, -resolved.z),
      });
    }
  }
  // 15 spawns across North Village, West Village, East Village, Agriculture & Countryside
  const outerSeeds: [number, number][] = [
    [-360, -1135],
    [-465, -1180],
    [-250, -1080],
    [410, -1120],
    [540, -1020],
    [-1165, -165],
    [-1250, -240],
    [-1120, 60],
    [1160, 165],
    [1255, 250],
    [1080, 30],
    [-680, 1110],
    [0, 1160],
    [760, 1120],
    [940, -820],
  ];
  for (const [ox, oz] of outerSeeds) {
    const resolved = resolveCircleCollisions(ox, oz, 0.7);
    const y = getTerrainHeightAt(resolved.x, resolved.z);
    spawns.push({
      x: resolved.x,
      y,
      z: resolved.z,
      yaw: Math.atan2(-resolved.x, -resolved.z),
    });
  }
  return spawns.slice(0, 50);
}

export const CITY_SPAWN_POINTS: CitySpawnPoint[] = buildFiftyPlayerSpawns();
