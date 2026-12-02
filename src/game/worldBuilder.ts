import * as THREE from 'three';
import {
  BRIDGE_HALF_WIDTH,
  BRIDGE_X_CENTERS,
  buildEnterableBuildingWallColliders,
  CANAL_HALF_WIDTH,
  CANAL_Z_CENTER,
  CITY_MAP_HALF_SPAN,
  CITY_PLAYABLE_BOUND,
  CITY_RING_HIGHWAY,
  CITY_ROAD_AVENUES,
  ENTERABLE_BUILDINGS,
  EnterableBuildingDef,
  getDoorPlacementsForBuilding,
  getTerrainHeightAt,
  MOUNTAIN_PEAKS,
  POND_ZONES,
  RICE_PADDIES,
  RURAL_ROAD_SEGMENTS,
} from '../../shared/cityMap';
import {
  WAITING_AREA_CENTER,
  WAITING_AREA_HALF_EXTENT,
} from '../../shared/brProtocol';
import {
  BuildingMaterials,
  createCompositeTower,
  createEnterableServiceBay,
} from './models';
import { createProceduralTextures } from './textures';
import { SERVICE_LANDMARKS } from './worldSystems';

export interface WorldColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  active?: boolean;
  group?: THREE.Group;
  cx: number;
  cz: number;
}

export interface WalkableSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Constant Y height when slope is undefined */
  y: number;
  /** Optional linear slope height from z0 -> z1 or x0 -> x1 */
  slopeAxis?: 'x' | 'z';
  slopeStart?: number;
  slopeEnd?: number;
  yStart?: number;
  yEnd?: number;
  /** Minimum character Y needed to snap onto this surface (e.g. 2nd floor vs ground) */
  minAccessY?: number;
}

export interface InteriorZone {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface LootSpawnSlot {
  x: number;
  y: number;
  z: number;
  category: 'weapon' | 'gear' | 'consumable';
}

export interface DoorAgent {
  id: string;
  buildingId: string;
  buildingName: string;
  pivot: THREE.Group;
  baseYaw: number;
  isOpen: boolean;
  openProgress: number;
  hingeX: number;
  hingeZ: number;
  collider: WorldColliderBox;
}

export interface BuiltCityWorld {
  colliders: WorldColliderBox[];
  colliderGrid: SpatialGrid<WorldColliderBox>;
  walkableSurfaces: WalkableSurface[];
  interiorZones: InteriorZone[];
  lootSlots: LootSpawnSlot[];
  doors: DoorAgent[];
  buildingMeshesForRay: THREE.Object3D[];
  cullableGroups: { group: THREE.Group; cx: number; cz: number }[];
  lodObjects: THREE.LOD[];
  facadeMatRef: THREE.MeshStandardMaterial;
  roadMats: THREE.MeshStandardMaterial[];
  partitionGridMesh: THREE.Mesh;
  treeTrunkInstanced: THREE.InstancedMesh;
  treeCanopyInstanced: THREE.InstancedMesh;
  baseTreeCount: number;
  grassInstanced: THREE.InstancedMesh;
  baseGrassCount: number;
  bushInstanced: THREE.InstancedMesh;
  baseBushCount: number;
}

export class SpatialGrid<T> {
  private readonly cellSize: number;
  private readonly cells = new Map<string, T[]>();

  constructor(cellSize = 180) {
    this.cellSize = cellSize;
  }

  private key(ix: number, iz: number): string {
    return `${ix},${iz}`;
  }

  public insertBox(minX: number, maxX: number, minZ: number, maxZ: number, item: T) {
    const x0 = Math.floor(minX / this.cellSize);
    const x1 = Math.floor(maxX / this.cellSize);
    const z0 = Math.floor(minZ / this.cellSize);
    const z1 = Math.floor(maxZ / this.cellSize);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = this.key(ix, iz);
        let arr = this.cells.get(k);
        if (!arr) {
          arr = [];
          this.cells.set(k, arr);
        }
        arr.push(item);
      }
    }
  }

  public queryNear(x: number, z: number, radius = 6): T[] {
    const x0 = Math.floor((x - radius) / this.cellSize);
    const x1 = Math.floor((x + radius) / this.cellSize);
    const z0 = Math.floor((z - radius) / this.cellSize);
    const z1 = Math.floor((z + radius) / this.cellSize);
    const out: T[] = [];
    const seen = new Set<T>();
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const arr = this.cells.get(this.key(ix, iz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const it = arr[i];
          if (!seen.has(it)) {
            seen.add(it);
            out.push(it);
          }
        }
      }
    }
    return out;
  }
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function transformLocalPoint(
  b: EnterableBuildingDef,
  lx: number,
  lz: number
): [number, number] {
  if (b.facing === 1) return [b.x + lz, b.z - lx];
  if (b.facing === 2) return [b.x - lx, b.z - lz];
  if (b.facing === 3) return [b.x - lz, b.z + lx];
  return [b.x + lx, b.z + lz];
}

function transformLocalBox(
  b: EnterableBuildingDef,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const corners = [
    transformLocalPoint(b, minX, minZ),
    transformLocalPoint(b, maxX, minZ),
    transformLocalPoint(b, minX, maxZ),
    transformLocalPoint(b, maxX, maxZ),
  ];
  return {
    minX: Math.min(...corners.map((c) => c[0])),
    maxX: Math.max(...corners.map((c) => c[0])),
    minZ: Math.min(...corners.map((c) => c[1])),
    maxZ: Math.max(...corners.map((c) => c[1])),
  };
}

function getBuildingPalette(kind: EnterableBuildingDef['kind']): {
  extHex: number;
  intHex: number;
  floorHex: number;
  accentHex: number;
  trimHex: number;
  doorHex: number;
} {
  switch (kind) {
    case 'downtown_atrium':
      return { extHex: 0x334155, intHex: 0x94a3b8, floorHex: 0x1e293b, accentHex: 0x38bdf8, trimHex: 0x0f172a, doorHex: 0x1e293b };
    case 'suburban_house':
      return { extHex: 0xd6c7b2, intHex: 0xf1e8dc, floorHex: 0x6b4f3b, accentHex: 0x10b981, trimHex: 0x7c2d12, doorHex: 0x78350f };
    case 'commercial_store':
      return { extHex: 0x475569, intHex: 0xe2e8f0, floorHex: 0x334155, accentHex: 0xf59e0b, trimHex: 0x0ea5e9, doorHex: 0x334155 };
    case 'industrial_warehouse':
      return { extHex: 0x52525b, intHex: 0x71717a, floorHex: 0x27272a, accentHex: 0xf97316, trimHex: 0x3f3f46, doorHex: 0x52525b };
    case 'harbor_warehouse':
      return { extHex: 0x1e3a5f, intHex: 0x64748b, floorHex: 0x1e293b, accentHex: 0x06b6d4, trimHex: 0x0f172a, doorHex: 0x334155 };
    case 'military_bunker':
    case 'military_barracks':
      return { extHex: 0x4b5340, intHex: 0x78826b, floorHex: 0x2b3026, accentHex: 0xef4444, trimHex: 0x363d2f, doorHex: 0x3f4738 };
    case 'village_tin_house':
      return { extHex: 0xc2b29b, intHex: 0xe7dfd1, floorHex: 0x5c4433, accentHex: 0x0284c7, trimHex: 0x475569, doorHex: 0x7c2d12 };
    case 'village_brick_house':
      return { extHex: 0x9a4c3a, intHex: 0xf1e6d8, floorHex: 0x6b4f3b, accentHex: 0xf59e0b, trimHex: 0x5c2e20, doorHex: 0x6b3a1f };
    case 'village_tea_stall':
      return { extHex: 0x855836, intHex: 0xd6bfa3, floorHex: 0x4a3525, accentHex: 0x22c55e, trimHex: 0x573b24, doorHex: 0x78350f };
    case 'farm_shed':
      return { extHex: 0x7c3f2c, intHex: 0xb08968, floorHex: 0x4a3423, accentHex: 0x84cc16, trimHex: 0x475569, doorHex: 0x78350f };
    case 'forest_cabin':
    default:
      return { extHex: 0x6b4423, intHex: 0xb08968, floorHex: 0x4a2f18, accentHex: 0x22c55e, trimHex: 0x3b2410, doorHex: 0x5c3619 };
  }
}

export function buildExpandedCityWorld(
  scene: THREE.Scene,
  textures: ReturnType<typeof createProceduralTextures>,
  isSoftwareGl: boolean,
  showPartitionGrid: boolean,
  trackedGeos: THREE.BufferGeometry[],
  trackedMats: THREE.Material[]
): BuiltCityWorld {
  const colliders: WorldColliderBox[] = [];
  const colliderGrid = new SpatialGrid<WorldColliderBox>(180);
  const walkableSurfaces: WalkableSurface[] = [];
  const interiorZones: InteriorZone[] = [];
  const lootSlots: LootSpawnSlot[] = [];
  const doors: DoorAgent[] = [];
  const buildingMeshesForRay: THREE.Object3D[] = [];
  const cullableGroups: { group: THREE.Group; cx: number; cz: number }[] = [];
  const lodObjects: THREE.LOD[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMats.push(m);
    return m;
  };
  const registerCollider = (box: WorldColliderBox) => {
    if (box.active === undefined) box.active = true;
    colliders.push(box);
    colliderGrid.insertBox(box.minX, box.maxX, box.minZ, box.maxZ, box);
  };

  // 1. Coastal, Canal & Village Pond Water Plane (5600m x 5600m covering main island + offshore waiting deck)
  const waterGeo = trackGeo(new THREE.PlaneGeometry(5600, 5600));
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b3954,
      roughness: 0.16,
      metalness: 0.65,
    })
  );
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = -1.15;
  scene.add(water);

  // 2. 3.2 km x 3.2 km Vertex-Colored Sculpted Terrain Mesh (176 x 176 grid)
  const terrainSpan = 3300;
  const segs = 176;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSpan, terrainSpan, segs, segs));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = getTerrainHeightAt(vx, vz);
    const clampedY =
      Math.abs(vz - CANAL_Z_CENTER) <= CANAL_HALF_WIDTH && Math.abs(vx) <= 980 ? -2.2 : vy;
    posAttr.setY(i, clampedY);

    const absX = Math.abs(vx);
    const absZ = Math.abs(vz);
    const inPaddy = RICE_PADDIES.some(
      (rp) => Math.abs(vx - rp.x) <= rp.width * 0.5 + 4 && Math.abs(vz - rp.z) <= rp.depth * 0.5 + 4
    );
    const nearPond = POND_ZONES.some((p) => {
      const nx = (vx - p.x) / p.rx;
      const nz = (vz - p.z) / p.rz;
      return nx * nx + nz * nz < 1.3;
    });

    if (vy > 70) {
      // High snow-dusted granite peaks
      _color.setHex(0xcbd5e1);
    } else if (vy > 34) {
      // Exposed slate & alpine granite mountain slopes
      _color.setHex(0x64748b);
    } else if (vy > 13) {
      // Forested mountain foothills
      _color.setHex(0x365336);
    } else if (Math.abs(vz - CANAL_Z_CENTER) <= CANAL_HALF_WIDTH + 3 && absX <= 980) {
      _color.setHex(0x334155);
    } else if (nearPond) {
      _color.setHex(0x6d5c42);
    } else if (inPaddy) {
      _color.setHex(0x326b3d);
    } else if (absX < 250 && absZ < 240) {
      _color.setHex(0x273244);
    } else if (vx >= -250 && vx <= 250 && vz <= -250 && vz >= -880) {
      _color.setHex(0x2e352b);
    } else if (absX > 760 || absZ > 760 || vz > 560) {
      _color.setHex(vy > 2.2 ? 0x2e5837 : 0x254c30);
    } else if (vx < -250 && vz > 220) {
      _color.setHex(0x2d2d34);
    } else if (vx > 250 && vz > 220) {
      _color.setHex(0x273445);
    } else if (vx < -250 && vz < 190) {
      _color.setHex(0x26482f);
    } else {
      _color.setHex(0x2b3446);
    }
    colors[i * 3] = _color.r;
    colors[i * 3 + 1] = _color.g;
    colors[i * 3 + 2] = _color.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.plazaMap,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  textures.plazaMap.repeat.set(96, 96);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 3. Outer Playable Boundary Retaining Walls (+/- 1590m)
  const boundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.72,
      metalness: 0.3,
    })
  );
  const boundNSGeo = trackGeo(new THREE.BoxGeometry(CITY_MAP_HALF_SPAN * 2 + 12, 4.5, 4));
  const boundEWGeo = trackGeo(new THREE.BoxGeometry(4, 4.5, CITY_MAP_HALF_SPAN * 2 + 12));
  [-CITY_PLAYABLE_BOUND - 6, CITY_PLAYABLE_BOUND + 6].forEach((coord) => {
    const wNS = new THREE.Mesh(boundNSGeo, boundMat);
    wNS.position.set(0, 1.5, coord);
    scene.add(wNS);
    const wEW = new THREE.Mesh(boundEWGeo, boundMat);
    wEW.position.set(coord, 1.5, 0);
    scene.add(wEW);
  });

  // 4. Expressway Grid + Outer Ring Highway + Rural Village Roads
  const roadTexNS = textures.asphaltMap.clone();
  roadTexNS.needsUpdate = true;
  roadTexNS.repeat.set(1, 110);
  const roadTexEW = textures.asphaltMap.clone();
  roadTexEW.needsUpdate = true;
  roadTexEW.repeat.set(1, 110);

  const roadMatNS = trackMat(
    new THREE.MeshStandardMaterial({ map: roadTexNS, roughness: 0.72, metalness: 0.06 })
  );
  const roadMatEW = trackMat(
    new THREE.MeshStandardMaterial({ map: roadTexEW, roughness: 0.72, metalness: 0.06 })
  );
  const dirtRoadMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c6244, roughness: 0.94, metalness: 0.02 })
  );
  const roadMats = [roadMatNS, roadMatEW];

  const roadSpan = 1680;
  const roadGeoNS = trackGeo(new THREE.PlaneGeometry(14, roadSpan));
  roadGeoNS.rotateX(-Math.PI / 2);
  const roadGeoEW = trackGeo(new THREE.PlaneGeometry(14, roadSpan));
  roadGeoEW.rotateX(-Math.PI / 2);
  roadGeoEW.rotateY(Math.PI / 2);

  CITY_ROAD_AVENUES.forEach((coord) => {
    const segLenN = CANAL_Z_CENTER - 24 + 840;
    const segGeoN = trackGeo(new THREE.PlaneGeometry(14, segLenN));
    segGeoN.rotateX(-Math.PI / 2);
    const rN = new THREE.Mesh(segGeoN, roadMatNS);
    rN.position.set(coord, 0.03, -840 + segLenN * 0.5);
    rN.receiveShadow = true;
    scene.add(rN);

    const segLenS = 840 - (CANAL_Z_CENTER + 24);
    const segGeoS = trackGeo(new THREE.PlaneGeometry(14, segLenS));
    segGeoS.rotateX(-Math.PI / 2);
    const rS = new THREE.Mesh(segGeoS, roadMatNS);
    rS.position.set(coord, 0.03, CANAL_Z_CENTER + 24 + segLenS * 0.5);
    rS.receiveShadow = true;
    scene.add(rS);

    const rEW = new THREE.Mesh(roadGeoEW, roadMatEW);
    rEW.position.set(0, 0.032, coord);
    rEW.receiveShadow = true;
    scene.add(rEW);
  });

  // Ring highway at +/- 820
  [-CITY_RING_HIGHWAY, CITY_RING_HIGHWAY].forEach((rc) => {
    const rNS = new THREE.Mesh(roadGeoNS, roadMatNS);
    rNS.position.set(rc, 0.035, 0);
    rNS.receiveShadow = true;
    const rEW = new THREE.Mesh(roadGeoEW, roadMatEW);
    rEW.position.set(0, 0.037, rc);
    rEW.receiveShadow = true;
    scene.add(rNS, rEW);
  });

  // Rural Connector Roads & Dirt Village Trails segmented cleanly to follow terrain
  RURAL_ROAD_SEGMENTS.forEach((seg) => {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const totalLen = Math.hypot(dx, dz);
    const steps = Math.max(4, Math.ceil(totalLen / 35));
    const yaw = Math.atan2(dx, dz);
    const stepLen = totalLen / steps;
    const stripGeo = trackGeo(new THREE.PlaneGeometry(seg.width, stepLen + 0.6));
    stripGeo.rotateX(-Math.PI / 2);

    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const sx0 = seg.x1 + dx * t0;
      const sz0 = seg.z1 + dz * t0;
      const sx1 = seg.x1 + dx * t1;
      const sz1 = seg.z1 + dz * t1;
      const y0 = getTerrainHeightAt(sx0, sz0);
      const y1 = getTerrainHeightAt(sx1, sz1);
      const midX = (sx0 + sx1) * 0.5;
      const midZ = (sz0 + sz1) * 0.5;
      const midY = (y0 + y1) * 0.5 + 0.06;
      const pitch = Math.atan2(y1 - y0, stepLen);

      const m = new THREE.Mesh(stripGeo, seg.paved ? roadMatNS : dirtRoadMat);
      m.position.set(midX, midY, midZ);
      m.rotation.order = 'YXZ';
      m.rotation.y = yaw;
      m.rotation.x = -pitch;
      m.receiveShadow = true;
      scene.add(m);
    }
  });

  // 5. Three Driveable Arched Bridges Crossing the Canal (z = 181 .. 229)
  const bridgeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.62, metalness: 0.35 })
  );
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.7,
    })
  );
  const bridgeSegGeo = trackGeo(new THREE.BoxGeometry(BRIDGE_HALF_WIDTH * 2, 0.45, 6.4));
  const railPostGeo = trackGeo(new THREE.BoxGeometry(0.45, 1.15, 6.2));

  BRIDGE_X_CENTERS.forEach((bx) => {
    const bGroup = new THREE.Group();
    const zSteps = 8;
    const zMin = CANAL_Z_CENTER - 24;
    const zMax = CANAL_Z_CENTER + 24;
    for (let s = 0; s < zSteps; s++) {
      const z0 = zMin + (s / zSteps) * (zMax - z0Span(zMin, zMax));
      const z1 = zMin + ((s + 1) / zSteps) * (zMax - zMin);
      const zMid = (z0 + z1) * 0.5;
      const y0 = getTerrainHeightAt(bx, z0);
      const y1 = getTerrainHeightAt(bx, z1);
      const yMid = (y0 + y1) * 0.5;
      const pitch = Math.atan2(y1 - y0, z1 - z0);

      const deck = new THREE.Mesh(bridgeSegGeo, bridgeMat);
      deck.position.set(bx, yMid - 0.18, zMid);
      deck.rotation.x = -pitch;
      deck.receiveShadow = true;
      deck.castShadow = true;
      bGroup.add(deck);

      [-BRIDGE_HALF_WIDTH + 0.35, BRIDGE_HALF_WIDTH - 0.35].forEach((rx) => {
        const rail = new THREE.Mesh(railPostGeo, railMat);
        rail.position.set(bx + rx, yMid + 0.55, zMid);
        rail.rotation.x = -pitch;
        bGroup.add(rail);
      });

      walkableSurfaces.push({
        minX: bx - BRIDGE_HALF_WIDTH + 0.5,
        maxX: bx + BRIDGE_HALF_WIDTH - 0.5,
        minZ: z0,
        maxZ: z1,
        y: yMid,
        slopeAxis: 'z',
        slopeStart: z0,
        slopeEnd: z1,
        yStart: y0,
        yEnd: y1,
      });
    }

    registerCollider({
      minX: bx - BRIDGE_HALF_WIDTH - 0.3,
      maxX: bx - BRIDGE_HALF_WIDTH + 0.6,
      minZ: CANAL_Z_CENTER - 24,
      maxZ: CANAL_Z_CENTER + 24,
      minY: 0,
      maxY: 4.5,
      cx: bx - BRIDGE_HALF_WIDTH,
      cz: CANAL_Z_CENTER,
    });
    registerCollider({
      minX: bx + BRIDGE_HALF_WIDTH - 0.6,
      maxX: bx + BRIDGE_HALF_WIDTH + 0.3,
      minZ: CANAL_Z_CENTER - 24,
      maxZ: CANAL_Z_CENTER + 24,
      minY: 0,
      maxY: 4.5,
      cx: bx + BRIDGE_HALF_WIDTH,
      cz: CANAL_Z_CENTER,
    });

    scene.add(bGroup);
    buildingMeshesForRay.push(bGroup);
  });

  // 6. World Partition Grid Overlay (covers full 3.2 km arena)
  const partGeo = trackGeo(new THREE.PlaneGeometry(3160, 3160));
  partGeo.rotateX(-Math.PI / 2);
  textures.partitionGridMap.repeat.set(13, 13);
  const partMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.partitionGridMap,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const partitionGridMesh = new THREE.Mesh(partGeo, partMat);
  partitionGridMesh.position.y = 0.055;
  partitionGridMesh.visible = showPartitionGrid;
  scene.add(partitionGridMesh);

  // 7. Central Spawn Sidewalk Pad & Downtown Composite Towers
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.plazaMap,
      color: 0x94a3b8,
      roughness: 0.85,
      metalness: 0.05,
    })
  );
  const centralPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, 0.16, 52)), sidewalkMat);
  centralPad.position.set(14, 0.08, 20);
  centralPad.receiveShadow = true;
  scene.add(centralPad);
  walkableSurfaces.push({ minX: -1, maxX: 29, minZ: -6, maxZ: 46, y: 0.16 });

  const bMats: BuildingMaterials = {
    podiumMat: trackMat(new THREE.MeshStandardMaterial({ color: 0x2b3445, roughness: 0.82, metalness: 0.12 })),
    facadeMat: trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.facadeMap,
        emissiveMap: textures.facadeEmissiveMap,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.85,
        roughness: 0.28,
        metalness: 0.65,
      })
    ),
    crownMetalMat: trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.24, metalness: 0.88 })),
    accentAmberMat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.4,
        roughness: 0.3,
        metalness: 0.2,
      })
    ),
    accentCyanMat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.4,
        roughness: 0.3,
        metalness: 0.2,
      })
    ),
  };

  const landmarkSet = new Set(SERVICE_LANDMARKS.map((l) => `${l.x},${l.z}`));
  const downtownBlocks = [-165, -105, -46, 46, 105, 165];
  downtownBlocks.forEach((bx, ix) => {
    downtownBlocks.forEach((bz, iz) => {
      if (Math.abs(bx) <= 36 && Math.abs(bz) <= 44) return;
      if (landmarkSet.has(`${bx},${bz}`)) return;
      if (ENTERABLE_BUILDINGS.some((eb) => Math.hypot(eb.x - bx, eb.z - bz) < 28)) return;

      const seed = Math.abs(Math.sin(ix * 13.7 + iz * 29.3));
      const w = 14 + seed * 7;
      const d = 14 + ((seed * 17) % 1) * 7;
      const h = 34 + seed * 48;
      const accent = (ix + iz) % 2 === 0 ? 'cyan' : 'amber';
      const tower = createCompositeTower(w, d, h, bMats, accent, trackedGeos);
      tower.position.set(bx, 0, bz);
      scene.add(tower);
      buildingMeshesForRay.push(tower);
      cullableGroups.push({ group: tower, cx: bx, cz: bz });

      const halfW = (w + 2.2) / 2;
      const halfD = (d + 2.2) / 2;
      registerCollider({
        minX: bx - halfW,
        maxX: bx + halfW,
        minZ: bz - halfD,
        maxZ: bz + halfD,
        minY: 0,
        maxY: h + 8,
        group: tower,
        cx: bx,
        cz: bz,
      });
    });
  });

  // 8. Open-Bay Service Landmarks (Downtown + Harbor Garage)
  SERVICE_LANDMARKS.forEach((lm) => {
    const bay = createEnterableServiceBay(lm.kind, trackedGeos, trackedMats);
    bay.position.set(lm.x, 0.08, lm.z);
    scene.add(bay);
    buildingMeshesForRay.push(bay);
    cullableGroups.push({ group: bay, cx: lm.x, cz: lm.z });
    walkableSurfaces.push({
      minX: lm.x - 7.5,
      maxX: lm.x + 7.5,
      minZ: lm.z - 7.2,
      maxZ: lm.z + 7.5,
      y: 0.22,
    });
    interiorZones.push({
      id: lm.id,
      name: lm.name,
      minX: lm.x - 7.2,
      maxX: lm.x + 7.2,
      minZ: lm.z - 7.2,
      maxZ: lm.z + 7.2,
      maxY: 6.4,
    });

    const bayWalls = [
      { minX: lm.x - 8, maxX: lm.x + 8, minZ: lm.z - 8.1, maxZ: lm.z - 7.1 },
      { minX: lm.x - 8.1, maxX: lm.x - 7.1, minZ: lm.z - 8, maxZ: lm.z + 8 },
      { minX: lm.x + 7.1, maxX: lm.x + 8.1, minZ: lm.z - 8, maxZ: lm.z + 8 },
    ];
    bayWalls.forEach((bw) =>
      registerCollider({ ...bw, minY: 0, maxY: 6.5, cx: (bw.minX + bw.maxX) * 0.5, cz: (bw.minZ + bw.maxZ) * 0.5 })
    );
  });

  // 9. Enterable Multi-Room City & Village Buildings + Interactive Hinged Doors!
  const glassPaneMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.32,
      roughness: 0.1,
      metalness: 0.15,
    })
  );
  const cratePropMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x785636, roughness: 0.85, metalness: 0.08 })
  );
  const tablePropMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.25 })
  );
  const bedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.85 })
  );
  const handleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 })
  );

  ENTERABLE_BUILDINGS.forEach((b) => {
    const pal = getBuildingPalette(b.kind);
    const extWallMat = trackMat(new THREE.MeshStandardMaterial({ color: pal.extHex, roughness: 0.78, metalness: 0.12 }));
    const intWallMat = trackMat(new THREE.MeshStandardMaterial({ color: pal.intHex, roughness: 0.86, metalness: 0.05 }));
    const floorMat = trackMat(new THREE.MeshStandardMaterial({ color: pal.floorHex, roughness: 0.68, metalness: 0.15 }));
    const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: pal.trimHex, roughness: 0.6, metalness: 0.28 }));
    const doorLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: pal.doorHex, roughness: 0.55, metalness: 0.18 }));
    const interiorLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff7ed,
        emissive: 0xfef3c7,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      })
    );
    const accentSignMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: pal.accentHex,
        emissive: pal.accentHex,
        emissiveIntensity: 1.35,
        roughness: 0.25,
      })
    );

    const group = new THREE.Group();
    group.position.set(b.x, 0, b.z);
    group.rotation.y = (b.facing * Math.PI) / 2;

    const hw = b.width / 2;
    const hd = b.depth / 2;
    const wallT = 0.65;
    const storyH = 3.8;
    const totalH = b.stories === 2 ? storyH * 2 : 4.2;
    const doorHalf = b.kind === 'industrial_warehouse' || b.kind === 'harbor_warehouse' ? 2.1 : 1.5;

    const addBox = (
      x1: number,
      x2: number,
      y1: number,
      y2: number,
      z1: number,
      z2: number,
      mat: THREE.Material,
      cast = true
    ) => {
      const sx = Math.max(0.05, Math.abs(x2 - x1));
      const sy = Math.max(0.05, Math.abs(y2 - y1));
      const sz = Math.max(0.05, Math.abs(z2 - z1));
      const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(sx, sy, sz)), mat);
      mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    // Ground Floor Slab + Entry Porch Threshold
    addBox(-hw, hw, 0, 0.24, -hd, hd, floorMat, false);
    addBox(-doorHalf - 0.6, doorHalf + 0.6, 0, 0.22, hd, hd + 1.8, trimMat, false);

    if (b.kind === 'village_tea_stall' || b.kind === 'farm_shed') {
      // Open-front veranda / farm shed with pillars, counter & pitched overhang roof
      addBox(-hw, hw, 0.24, 3.6, -hd, -hd + wallT, extWallMat);
      addBox(-hw, -hw + wallT, 0.24, 3.6, -hd, hd * 0.4, extWallMat);
      addBox(hw - wallT, hw, 0.24, 3.6, -hd, hd * 0.4, extWallMat);
      // Front corner support posts
      addBox(-hw + 0.15, -hw + 0.55, 0.24, 3.6, hd - 0.55, hd - 0.15, trimMat);
      addBox(hw - 0.55, hw - 0.15, 0.24, 3.6, hd - 0.55, hd - 0.15, trimMat);
      // Serving counter / workbench & sign
      addBox(-hw * 0.6, hw * 0.6, 0.24, 1.1, 0.2, 1.15, tablePropMat);
      addBox(-hw * 0.55, hw * 0.55, 3.1, 3.4, hd - 0.15, hd + 0.15, accentSignMat, false);
      addBox(-1.6, 1.6, 3.45, 3.55, -0.5, 0.5, interiorLightMat, false);
      // Pitched Roof
      addBox(-hw - 0.7, hw + 0.7, 3.6, 4.15, -hd - 0.7, hd + 1.1, trimMat);
      addBox(-hw * 0.85, hw * 0.85, 4.15, 4.65, -hd * 0.85, hd * 0.85, extWallMat);
    } else {
      // Glowing Exterior Entry Sign & Interior Ceiling Lights
      addBox(-doorHalf - 0.4, doorHalf + 0.4, 3.05, 3.35, hd + 0.05, hd + 0.28, accentSignMat, false);
      addBox(-2.2, 2.2, storyH - 0.18, storyH - 0.06, -hd * 0.45 - 0.5, -hd * 0.45 + 0.5, interiorLightMat, false);
      addBox(-2.2, 2.2, storyH - 0.18, storyH - 0.06, hd * 0.45 - 0.5, hd * 0.45 + 0.5, interiorLightMat, false);

      // Front Wall (+Z) with wide Doorway & Lintel
      addBox(-hw, -doorHalf, 0.24, totalH, hd - wallT, hd, extWallMat);
      addBox(doorHalf, hw, 0.24, totalH, hd - wallT, hd, extWallMat);
      addBox(-doorHalf, doorHalf, 2.9, totalH, hd - wallT, hd, extWallMat);

      // Back Wall (-Z) with Rear Doorway & Lintel
      addBox(-hw, -1.4, 0.24, totalH, -hd, -hd + wallT, extWallMat);
      addBox(1.4, hw, 0.24, totalH, -hd, -hd + wallT, extWallMat);
      addBox(-1.4, 1.4, 2.85, totalH, -hd, -hd + wallT, extWallMat);

      // Left & Right Side Walls with Window Openings
      [-hw, hw - wallT].forEach((sx1) => {
        const sx2 = sx1 + wallT;
        addBox(sx1, sx2, 0.24, 1.15, -hd, hd, extWallMat);
        addBox(sx1, sx2, 2.55, totalH, -hd, hd, extWallMat);
        addBox(sx1, sx2, 1.15, 2.55, -hd, -hd + 2.4, extWallMat);
        addBox(sx1, sx2, 1.15, 2.55, -1.2, 1.2, extWallMat);
        addBox(sx1, sx2, 1.15, 2.55, hd - 2.4, hd, extWallMat);
        addBox(sx1 + wallT * 0.35, sx2 - wallT * 0.35, 1.15, 2.55, -hd + 2.4, -1.2, glassPaneMat, false);
        addBox(sx1 + wallT * 0.35, sx2 - wallT * 0.35, 1.15, 2.55, 1.2, hd - 2.4, glassPaneMat, false);
      });

      // Ground Floor Interior Partition Wall
      if (b.width >= 14) {
        addBox(-hw + wallT, -1.7, 0.24, 3.6, -0.35, 0.35, intWallMat);
        addBox(1.7, hw - wallT, 0.24, 3.6, -0.35, 0.35, intWallMat);
        addBox(-1.7, 1.7, 2.75, 3.6, -0.35, 0.35, intWallMat);
      }

      // Interior Furniture: Desk, Storage Crates & Bed/Cot
      addBox(-hw + 1.4, -hw + 2.8, 0.24, 1.05, hd - 3.6, hd - 1.4, tablePropMat);
      addBox(hw - 2.8, hw - 1.4, 0.24, 1.1, -hd + 1.4, -hd + 3.2, cratePropMat);
      if (b.kind === 'suburban_house' || b.kind === 'village_tin_house' || b.kind === 'village_brick_house') {
        addBox(hw - 3.4, hw - 1.3, 0.24, 0.72, hd - 4.4, hd - 2.2, bedMat);
      }

      if (b.stories === 2) {
        const stairX1 = -hw + wallT + 0.1;
        const stairX2 = -hw + wallT + 2.5;
        const stairZStart = hd - 1.6;
        const stairZEnd = -hd + 2.2;
        addBox(stairX2, hw - wallT, storyH, storyH + 0.24, -hd + wallT, hd - wallT, floorMat);
        addBox(stairX1, stairX2, storyH, storyH + 0.24, -hd + wallT, stairZEnd, floorMat);
        addBox(stairX2, stairX2 + 0.16, storyH + 0.24, storyH + 1.1, stairZEnd, stairZStart - 0.5, trimMat);

        const numSteps = 12;
        for (let s = 0; s < numSteps; s++) {
          const t0 = s / numSteps;
          const t1 = (s + 1) / numSteps;
          const sz1 = stairZStart + (stairZEnd - stairZStart) * t0;
          const sz2 = stairZStart + (stairZEnd - stairZStart) * t1;
          const syTop = 0.24 + (storyH + 0.24 - 0.24) * t1;
          addBox(stairX1, stairX2, Math.max(0.24, syTop - 0.35), syTop, Math.min(sz1, sz2), Math.max(sz1, sz2), trimMat);
        }

        const f2Right = transformLocalBox(b, stairX2 - 0.2, hw - wallT, -hd + wallT, hd - wallT);
        walkableSurfaces.push({ ...f2Right, y: storyH + 0.24, minAccessY: 2.3 });
        const f2Landing = transformLocalBox(b, stairX1, stairX2, -hd + wallT, stairZEnd + 0.3);
        walkableSurfaces.push({ ...f2Landing, y: storyH + 0.24, minAccessY: 2.3 });

        const [sxA, szA] = transformLocalPoint(b, (stairX1 + stairX2) * 0.5, stairZStart);
        const [sxB, szB] = transformLocalPoint(b, (stairX1 + stairX2) * 0.5, stairZEnd);
        const stairBox = transformLocalBox(b, stairX1 - 0.25, stairX2 + 0.25, stairZEnd, stairZStart);
        if (Math.abs(szB - szA) > Math.abs(sxB - sxA)) {
          walkableSurfaces.push({
            ...stairBox,
            y: (0.24 + storyH + 0.24) * 0.5,
            slopeAxis: 'z',
            slopeStart: szA,
            slopeEnd: szB,
            yStart: 0.24,
            yEnd: storyH + 0.24,
          });
        } else {
          walkableSurfaces.push({
            ...stairBox,
            y: (0.24 + storyH + 0.24) * 0.5,
            slopeAxis: 'x',
            slopeStart: sxA,
            slopeEnd: sxB,
            yStart: 0.24,
            yEnd: storyH + 0.24,
          });
        }

        addBox(-2.2, 2.2, totalH - 0.4, totalH - 0.28, -0.6, 0.6, interiorLightMat, false);
        addBox(hw - 3.0, hw - 1.4, storyH + 0.24, storyH + 1.05, -2.0, 2.0, tablePropMat);

        const [l2x, l2z] = transformLocalPoint(b, hw - 3.6, 0);
        lootSlots.push({ x: l2x, y: storyH + 0.24, z: l2z, category: 'weapon' });
        const [l3x, l3z] = transformLocalPoint(b, 0.8, -hd + 3.0);
        lootSlots.push({ x: l3x, y: storyH + 0.24, z: l3z, category: 'gear' });
      }

      // Roof Cap + Gable Ridge on Village Houses
      addBox(-hw - 0.45, hw + 0.45, totalH, totalH + 0.55, -hd - 0.45, hd + 0.45, trimMat);
      if (b.kind === 'village_tin_house' || b.kind === 'village_brick_house' || b.kind === 'forest_cabin') {
        addBox(-hw * 0.78, hw * 0.78, totalH + 0.55, totalH + 1.35, -hd * 0.78, hd * 0.78, extWallMat);
      }

      // Build Interactive Hinged Front & Rear Door Leaves
      const doorDefs = getDoorPlacementsForBuilding(b);
      doorDefs.forEach((dp) => {
        const pivot = new THREE.Group();
        pivot.position.set(dp.hingeX, 0.24, dp.hingeZ);
        pivot.rotation.y = dp.baseYaw;

        const leafGeo = trackGeo(new THREE.BoxGeometry(dp.leafWidth - 0.12, 2.6, 0.14));
        const leafMesh = new THREE.Mesh(leafGeo, doorLeafMat);
        leafMesh.position.set((dp.leafWidth - 0.12) * 0.5 + 0.04, 1.3, 0);
        leafMesh.castShadow = !isSoftwareGl;

        const handleGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.08, 0.24));
        const handleMesh = new THREE.Mesh(handleGeo, handleMat);
        handleMesh.position.set(dp.leafWidth - 0.34, 1.15, 0);
        pivot.add(leafMesh, handleMesh);
        scene.add(pivot);
        buildingMeshesForRay.push(pivot);

        const doorCollider: WorldColliderBox = {
          minX: dp.closedCollider.minX,
          maxX: dp.closedCollider.maxX,
          minZ: dp.closedCollider.minZ,
          maxZ: dp.closedCollider.maxZ,
          minY: dp.closedCollider.minY ?? 0,
          maxY: dp.closedCollider.maxY,
          active: true,
          cx: (dp.closedCollider.minX + dp.closedCollider.maxX) * 0.5,
          cz: (dp.closedCollider.minZ + dp.closedCollider.maxZ) * 0.5,
        };
        registerCollider(doorCollider);

        doors.push({
          id: dp.id,
          buildingId: b.id,
          buildingName: b.name,
          pivot,
          baseYaw: dp.baseYaw,
          isOpen: false,
          openProgress: 0,
          hingeX: dp.hingeX,
          hingeZ: dp.hingeZ,
          collider: doorCollider,
        });
      });
    }

    // Ground Floor Walkable Surface
    const gBox = transformLocalBox(b, -hw + 0.3, hw - 0.3, -hd + 0.3, hd - 0.3);
    walkableSurfaces.push({ ...gBox, y: 0.24 });

    // Loot on Ground Floor rooms
    const [lg1x, lg1z] = transformLocalPoint(b, Math.min(3.0, hw * 0.45), hd * 0.45);
    lootSlots.push({ x: lg1x, y: 0.24, z: lg1z, category: b.district.startsWith('village_') ? 'weapon' : 'gear' });
    const [lg2x, lg2z] = transformLocalPoint(b, -Math.min(2.2, hw * 0.35), -hd * 0.45);
    lootSlots.push({ x: lg2x, y: 0.24, z: lg2z, category: 'consumable' });

    scene.add(group);
    buildingMeshesForRay.push(group);
    cullableGroups.push({ group, cx: b.x, cz: b.z });

    const zoneBounds = transformLocalBox(b, -hw, hw, -hd, hd);
    interiorZones.push({
      id: b.id,
      name: b.name,
      ...zoneBounds,
      maxY: totalH + 0.5,
    });

    const wallBoxes = buildEnterableBuildingWallColliders(b);
    wallBoxes.forEach((wb) =>
      registerCollider({
        minX: wb.minX,
        maxX: wb.maxX,
        minZ: wb.minZ,
        maxZ: wb.maxZ,
        minY: wb.minY ?? 0,
        maxY: wb.maxY,
        cx: b.x,
        cz: b.z,
      })
    );
  });

  // 10. District Props & Landmarks
  // 10a. Military Compound Blast Walls, Helipad & Radar Tower
  const milMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3f4738, roughness: 0.85, metalness: 0.2 }));
  const milAccent = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.2 })
  );
  const milGroup = new THREE.Group();
  const milWalls: [number, number, number, number][] = [
    [-76, -668, 128, 3.5],
    [76, -668, 128, 3.5],
    [-76, -488, 128, 3.5],
    [76, -488, 128, 3.5],
  ];
  milWalls.forEach(([wx, wz, len, t]) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, 5.2, t)), milMat);
    m.position.set(wx, 2.6, wz);
    m.castShadow = true;
    milGroup.add(m);
  });
  [-140, 140].forEach((wx) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.5, 5.2, 184)), milMat);
    m.position.set(wx, 2.6, -578);
    m.castShadow = true;
    milGroup.add(m);
  });
  const heliPad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(11, 11.5, 0.25, 24)), milMat);
  heliPad.position.set(0, 0.13, -535);
  const heliRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(8.5, 9.4, 24)), milAccent);
  heliRing.rotation.x = -Math.PI / 2;
  heliRing.position.set(0, 0.27, -535);
  const radarTower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 2.6, 18, 8)), milMat);
  radarTower.position.set(-48, 9, -630);
  const radarDish = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(4.2, 12, 8, 0, Math.PI)), milAccent);
  radarDish.position.set(-48, 18.5, -630);
  milGroup.add(heliPad, heliRing, radarTower, radarDish);
  scene.add(milGroup);
  buildingMeshesForRay.push(milGroup);

  [
    { minX: -140, maxX: -12, minZ: -670, maxZ: -666, minY: 0, maxY: 5.5, cx: -76, cz: -668 },
    { minX: 12, maxX: 140, minZ: -670, maxZ: -666, minY: 0, maxY: 5.5, cx: 76, cz: -668 },
    { minX: -140, maxX: -12, minZ: -490, maxZ: -486, minY: 0, maxY: 5.5, cx: -76, cz: -488 },
    { minX: 12, maxX: 140, minZ: -490, maxZ: -486, minY: 0, maxY: 5.5, cx: 76, cz: -488 },
    { minX: -142, maxX: -138, minZ: -670, maxZ: -486, minY: 0, maxY: 5.5, cx: -140, cz: -578 },
    { minX: 138, maxX: 142, minZ: -670, maxZ: -486, minY: 0, maxY: 5.5, cx: 140, cz: -578 },
  ].forEach(registerCollider);

  // 10b. Harbor Shipping Containers
  const contGeo = trackGeo(new THREE.BoxGeometry(3.2, 3.0, 8.2));
  contGeo.translate(0, 1.5, 0);
  const contMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.35 }));
  const containerCoords: [number, number, number][] = [];
  for (let i = 0; i < 18; i++) {
    const cx = 440 + (i % 6) * 26;
    const cz = 410 + Math.floor(i / 6) * 32;
    if (Math.hypot(cx - 520, cz - 480) < 22 || Math.hypot(cx - 512, cz - 495) < 22) continue;
    containerCoords.push([cx, cz, i % 2 === 0 ? 0 : Math.PI * 0.5]);
  }
  const contMesh = new THREE.InstancedMesh(contGeo, contMat, Math.max(1, containerCoords.length));
  const contPalette = [0x0284c7, 0xdc2626, 0xd97706, 0x059669];
  containerCoords.forEach(([cx, cz, rot], i) => {
    _dummy.position.set(cx, 0, cz);
    _dummy.rotation.set(0, rot, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    contMesh.setMatrixAt(i, _dummy.matrix);
    _color.setHex(contPalette[i % contPalette.length]);
    contMesh.setColorAt(i, _color);
    const hw = rot === 0 ? 1.65 : 4.15;
    const hd = rot === 0 ? 4.15 : 1.65;
    registerCollider({
      minX: cx - hw,
      maxX: cx + hw,
      minZ: cz - hd,
      maxZ: cz + hd,
      minY: 0,
      maxY: 3.1,
      cx,
      cz,
    });
  });
  contMesh.instanceMatrix.needsUpdate = true;
  if (contMesh.instanceColor) contMesh.instanceColor.needsUpdate = true;
  scene.add(contMesh);

  // 10c. Industrial Zone Storage Silos
  const siloGeo = trackGeo(new THREE.CylinderGeometry(5.5, 5.5, 16, 16));
  const siloMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.72 }));
  const siloCoords: [number, number][] = [
    [-465, 455],
    [-485, 455],
    [-610, 495],
    [-610, 525],
    [-455, 595],
  ];
  siloCoords.forEach(([sx, sz]) => {
    const m = new THREE.Mesh(siloGeo, siloMat);
    m.position.set(sx, 8, sz);
    m.castShadow = !isSoftwareGl;
    scene.add(m);
    buildingMeshesForRay.push(m);
    registerCollider({
      minX: sx - 5.6,
      maxX: sx + 5.6,
      minZ: sz - 5.6,
      maxZ: sz + 5.6,
      minY: 0,
      maxY: 16,
      cx: sx,
      cz: sz,
    });
  });

  // 10d. Commercial & Residential Scenic Blocks
  const skylineGeo = trackGeo(new THREE.BoxGeometry(16, 1, 16));
  skylineGeo.translate(0, 0.5, 0);
  const skylineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.52,
    })
  );
  const skylineCoords: [number, number, number, number][] = [];
  const sampleGrid = [-720, -630, -450, -340, 340, 450, 630, 720];
  sampleGrid.forEach((sx, ix) => {
    sampleGrid.forEach((sz, iz) => {
      if (Math.abs(sz - CANAL_Z_CENTER) < 38) return;
      if (CITY_ROAD_AVENUES.some((r) => Math.abs(sx - r) < 22 || Math.abs(sz - r) < 22)) return;
      if (ENTERABLE_BUILDINGS.some((eb) => Math.hypot(eb.x - sx, eb.z - sz) < 34)) return;
      if (SERVICE_LANDMARKS.some((lm) => Math.hypot(lm.x - sx, lm.z - sz) < 30)) return;
      if (siloCoords.some(([rx, rz]) => Math.hypot(rx - sx, rz - sz) < 24)) return;
      const h = sz > 240 ? 12 + ((ix + iz) % 3) * 6 : sx < 0 ? 7 + ((ix * 3 + iz) % 3) * 2.5 : 14 + ((ix + iz * 2) % 4) * 5;
      skylineCoords.push([sx, sz, h, sx < 0 && sz < 190 ? 0x64748b : sx > 0 && sz < 190 ? 0x3b485e : 0x334155]);
    });
  });
  const skylineInst = new THREE.InstancedMesh(skylineGeo, skylineMat, Math.max(1, skylineCoords.length));
  skylineCoords.forEach(([sx, sz, h, hex], i) => {
    const sy = getTerrainHeightAt(sx, sz);
    _dummy.position.set(sx, sy, sz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, h, 1);
    _dummy.updateMatrix();
    skylineInst.setMatrixAt(i, _dummy.matrix);
    _color.setHex(hex);
    skylineInst.setColorAt(i, _color);
    registerCollider({
      minX: sx - 8.1,
      maxX: sx + 8.1,
      minZ: sz - 8.1,
      maxZ: sz + 8.1,
      minY: sy,
      maxY: sy + h,
      cx: sx,
      cz: sz,
    });
  });
  skylineInst.instanceMatrix.needsUpdate = true;
  if (skylineInst.instanceColor) skylineInst.instanceColor.needsUpdate = true;
  scene.add(skylineInst);

  // 10e. Rice Paddies, Wooden Village Fences, Park Benches & Street Props
  const paddyWaterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x155e75,
      roughness: 0.14,
      metalness: 0.55,
      transparent: true,
      opacity: 0.82,
    })
  );
  const bundMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4731, roughness: 0.92 }));
  const riceShootGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.72, 4));
  riceShootGeo.translate(0, 0.36, 0);
  const riceShootMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.75 }));
  const riceShootCoords: [number, number, number][] = [];

  RICE_PADDIES.forEach((rp) => {
    const tW = rp.width;
    const tD = rp.depth / rp.terraces;
    for (let t = 0; t < rp.terraces; t++) {
      const cz = rp.z - rp.depth * 0.5 + tD * (t + 0.5);
      const y = 0.14 + t * 0.35;
      const sheet = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(tW - 1.5, tD - 1.4)), paddyWaterMat);
      sheet.rotation.x = -Math.PI / 2;
      sheet.position.set(rp.x, y + 0.04, cz);
      scene.add(sheet);

      const bund = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tW, 0.32, 0.9)), bundMat);
      bund.position.set(rp.x, y + 0.12, cz + tD * 0.5 - 0.4);
      scene.add(bund);

      for (let gx = -tW * 0.42; gx <= tW * 0.42; gx += 7.5) {
        for (let gz = -tD * 0.35; gz <= tD * 0.35; gz += 7.5) {
          riceShootCoords.push([rp.x + gx, y, cz + gz]);
        }
      }
    }
  });
  if (riceShootCoords.length > 0) {
    const shootInst = new THREE.InstancedMesh(riceShootGeo, riceShootMat, riceShootCoords.length);
    riceShootCoords.forEach(([sx, sy, sz], i) => {
      _dummy.position.set(sx, sy, sz);
      _dummy.rotation.set(0, i * 0.9, 0);
      _dummy.scale.set(1.2, 0.85 + (i % 3) * 0.25, 1.2);
      _dummy.updateMatrix();
      shootInst.setMatrixAt(i, _dummy.matrix);
    });
    shootInst.instanceMatrix.needsUpdate = true;
    scene.add(shootInst);
  }

  // Wooden Village Fences & Park Benches (InstancedMesh)
  const fenceGeo = trackGeo(new THREE.BoxGeometry(4.2, 1.05, 0.22));
  fenceGeo.translate(0, 0.525, 0);
  const fenceMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x78502e, roughness: 0.88 }));
  const fenceSpecs: [number, number, number][] = [
    // Northbrook Village yards
    [-405, -1118, 0], [-400, -1118, 0], [-302, -1185, Math.PI / 2], [-302, -1192, Math.PI / 2],
    // Westvale Village yards
    [-1126, -215, Math.PI / 2], [-1126, -222, Math.PI / 2], [-1218, -106, 0], [-1226, -106, 0],
    // Suncrest Village yards
    [1126, 145, Math.PI / 2], [1126, 152, Math.PI / 2], [1220, 238, 0], [1228, 238, 0],
    // Agriculture Barn corral
    [442, -1120, Math.PI / 2], [442, -1112, Math.PI / 2], [478, -1120, Math.PI / 2], [478, -1112, Math.PI / 2],
  ];
  const fenceInst = new THREE.InstancedMesh(fenceGeo, fenceMat, fenceSpecs.length);
  fenceSpecs.forEach(([fx, fz, frot], i) => {
    const fy = getTerrainHeightAt(fx, fz);
    _dummy.position.set(fx, fy, fz);
    _dummy.rotation.set(0, frot, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    fenceInst.setMatrixAt(i, _dummy.matrix);
    const hw = frot === 0 ? 2.1 : 0.2;
    const hd = frot === 0 ? 0.2 : 2.1;
    registerCollider({
      minX: fx - hw,
      maxX: fx + hw,
      minZ: fz - hd,
      maxZ: fz + hd,
      minY: fy,
      maxY: fy + 1.2,
      cx: fx,
      cz: fz,
    });
  });
  fenceInst.instanceMatrix.needsUpdate = true;
  scene.add(fenceInst);

  // City Park Benches & Outdoor Cafe Tables near Downtown Plazas
  const benchGeo = trackGeo(new THREE.BoxGeometry(2.1, 0.55, 0.72));
  benchGeo.translate(0, 0.28, 0);
  const benchMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 }));
  const benchCoords: [number, number, number][] = [
    [16, 4, 0], [16, 36, 0], [-12, 16, Math.PI / 2], [462, -310, 0], [-360, -1148, 0], [1170, 178, 0],
  ];
  const benchInst = new THREE.InstancedMesh(benchGeo, benchMat, benchCoords.length);
  benchCoords.forEach(([bx, bz, rot], i) => {
    const by = getTerrainHeightAt(bx, bz);
    _dummy.position.set(bx, by, bz);
    _dummy.rotation.set(0, rot, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    benchInst.setMatrixAt(i, _dummy.matrix);
  });
  benchInst.instanceMatrix.needsUpdate = true;
  scene.add(benchInst);

  // 11. Mountain Range Rock Monoliths with THREE.LOD (Granite Cliffs + Foothill Boulders)
  const cliffHighGeo = trackGeo(new THREE.DodecahedronGeometry(9.5, 1));
  const cliffMedGeo = trackGeo(new THREE.DodecahedronGeometry(9.5, 0));
  const cliffMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92, flatShading: true }));

  MOUNTAIN_PEAKS.forEach((peak, pIdx) => {
    for (let k = 0; k < 5; k++) {
      const ang = k * 1.26 + pIdx * 0.7;
      const dist = 35 + k * 42;
      const rx = peak.x + Math.cos(ang) * dist;
      const rz = peak.z + Math.sin(ang) * dist;
      const ry = getTerrainHeightAt(rx, rz);
      const lod = new THREE.LOD();
      const mHigh = new THREE.Mesh(cliffHighGeo, cliffMat);
      const mMed = new THREE.Mesh(cliffMedGeo, cliffMat);
      lod.addLevel(mHigh, 0);
      lod.addLevel(mMed, 240);
      lod.position.set(rx, ry + 3.2, rz);
      lod.scale.set(1.1 + (k % 3) * 0.45, 0.8 + (k % 2) * 0.5, 1.0 + ((k + 1) % 3) * 0.35);
      lod.rotation.set(k * 0.3, ang, 0);
      scene.add(lod);
      lodObjects.push(lod);

      if (dist < 140) {
        registerCollider({
          minX: rx - 7.5,
          maxX: rx + 7.5,
          minZ: rz - 7.5,
          maxZ: rz + 7.5,
          minY: ry - 2,
          maxY: ry + 14,
          cx: rx,
          cz: rz,
        });
      }
    }
  });

  // 12. Instanced Trees Across City, Villages, Countryside, Bamboo Groves & Mountains (~950 trees)
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.38, 6.4, 7));
  trunkGeo.translate(0, 3.2, 0);
  const canopyGeo = trackGeo(new THREE.ConeGeometry(2.6, 4.4, 7));
  canopyGeo.translate(0, 7.2, 0);
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c402c, roughness: 0.9, metalness: 0.02 }));
  const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.04 }));

  const treePositions: [number, number][] = [];
  [-195, -135, -75, -15, 15, 75, 135, 195].forEach((tx) => {
    [-195, -75, 75, 145].forEach((tz) => {
      if (Math.abs(tx) < 20 && Math.abs(tz) < 50) return;
      treePositions.push([tx, tz]);
    });
  });

  for (let i = 0; i < 1250; i++) {
    const a = Math.sin(i * 19.31 + 0.5) * 43758.5453;
    const b = Math.cos(i * 41.73 + 0.8) * 24634.6345;
    const rx = ((a - Math.floor(a)) * 2 - 1) * 1540;
    const rz = ((b - Math.floor(b)) * 2 - 1) * 1540;
    const inInnerCore = Math.abs(rx) < 760 && Math.abs(rz) < 760;
    const inResidential = rx < -260 && rx > -800 && rz < 150 && rz > -800;
    const inForestSouth = rz > 540 && Math.abs(rx) < 940;
    if (inInnerCore && !inResidential && !inForestSouth) continue;
    if (Math.abs(rz - CANAL_Z_CENTER) < 30 && Math.abs(rx) < 960) continue;
    if (Math.abs(rx) <= 860 && CITY_ROAD_AVENUES.some((r) => Math.abs(rx - r) < 15 || Math.abs(rz - r) < 15)) continue;
    if (Math.abs(Math.abs(rx) - CITY_RING_HIGHWAY) < 16 || Math.abs(Math.abs(rz) - CITY_RING_HIGHWAY) < 16) continue;
    if (ENTERABLE_BUILDINGS.some((eb) => Math.hypot(eb.x - rx, eb.z - rz) < 22)) continue;
    if (POND_ZONES.some((p) => Math.hypot((rx - p.x) / p.rx, (rz - p.z) / p.rz) < 1.18)) continue;
    if (RICE_PADDIES.some((rp) => Math.abs(rx - rp.x) < rp.width * 0.55 && Math.abs(rz - rp.z) < rp.depth * 0.55)) continue;
    const h = getTerrainHeightAt(rx, rz);
    if (h > 58 || h < -0.2) continue;
    treePositions.push([rx, rz]);
    if (treePositions.length >= 960) break;
  }

  const baseTreeCount = treePositions.length;
  const treeTrunkInstanced = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, baseTreeCount));
  const treeCanopyInstanced = new THREE.InstancedMesh(canopyGeo, canopyMat, Math.max(1, baseTreeCount));
  treeCanopyInstanced.castShadow = !isSoftwareGl;

  treePositions.forEach(([tx, tz], i) => {
    const ty = getTerrainHeightAt(tx, tz);
    const scaleVar = 0.85 + ((i * 37) % 35) / 100;
    _dummy.position.set(tx, ty, tz);
    _dummy.rotation.set(0, i * 1.1, 0);
    _dummy.scale.set(scaleVar, scaleVar * (0.95 + (i % 3) * 0.12), scaleVar);
    _dummy.updateMatrix();
    treeTrunkInstanced.setMatrixAt(i, _dummy.matrix);
    treeCanopyInstanced.setMatrixAt(i, _dummy.matrix);
    const isBambooZone = tx < -920 && tz > -420 && tz < 220;
    _color.setHSL(isBambooZone ? 0.28 + (i % 3) * 0.02 : 0.34 + (i % 5) * 0.015, 0.46, 0.24 + (i % 4) * 0.04);
    treeCanopyInstanced.setColorAt(i, _color);
    registerCollider({
      minX: tx - 0.5,
      maxX: tx + 0.5,
      minZ: tz - 0.5,
      maxZ: tz + 0.5,
      minY: ty,
      maxY: ty + 6,
      cx: tx,
      cz: tz,
    });
  });
  treeTrunkInstanced.instanceMatrix.needsUpdate = true;
  treeCanopyInstanced.instanceMatrix.needsUpdate = true;
  if (treeCanopyInstanced.instanceColor) treeCanopyInstanced.instanceColor.needsUpdate = true;
  treeTrunkInstanced.computeBoundingSphere();
  treeCanopyInstanced.computeBoundingSphere();
  scene.add(treeTrunkInstanced, treeCanopyInstanced);

  // 13. Instanced Grass Tufts & Countryside Bushes + Wildflowers (LOD / Graphics tier scalable)
  const grassGeo = trackGeo(new THREE.ConeGeometry(0.45, 0.85, 4));
  grassGeo.translate(0, 0.42, 0);
  const grassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
  const grassCoords: [number, number][] = [];
  for (let i = 0; i < 950; i++) {
    const a = Math.sin(i * 27.9) * 31415.92;
    const b = Math.cos(i * 17.3) * 27182.81;
    const gx = ((a - Math.floor(a)) * 2 - 1) * 1480;
    const gz = ((b - Math.floor(b)) * 2 - 1) * 1480;
    if (Math.abs(gx) < 280 && Math.abs(gz) < 280) continue;
    const gy = getTerrainHeightAt(gx, gz);
    if (gy < 0 || gy > 24) continue;
    grassCoords.push([gx, gz]);
  }
  const baseGrassCount = grassCoords.length;
  const grassInstanced = new THREE.InstancedMesh(grassGeo, grassMat, Math.max(1, baseGrassCount));
  grassCoords.forEach(([gx, gz], i) => {
    const gy = getTerrainHeightAt(gx, gz);
    _dummy.position.set(gx, gy, gz);
    _dummy.rotation.set(0, i * 0.7, 0);
    _dummy.scale.setScalar(0.8 + (i % 4) * 0.22);
    _dummy.updateMatrix();
    grassInstanced.setMatrixAt(i, _dummy.matrix);
    _color.setHex(i % 9 === 0 ? 0xfacc15 : i % 3 === 0 ? 0x4ade80 : 0x22c55e);
    grassInstanced.setColorAt(i, _color);
  });
  grassInstanced.instanceMatrix.needsUpdate = true;
  if (grassInstanced.instanceColor) grassInstanced.instanceColor.needsUpdate = true;
  scene.add(grassInstanced);

  const bushGeo = trackGeo(new THREE.DodecahedronGeometry(0.95, 0));
  bushGeo.translate(0, 0.6, 0);
  const bushMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 }));
  const bushCoords: [number, number][] = [];
  for (let i = 0; i < 360; i++) {
    const a = Math.sin(i * 13.17) * 51324.1;
    const b = Math.cos(i * 31.71) * 19482.3;
    const bx = ((a - Math.floor(a)) * 2 - 1) * 1450;
    const bz = ((b - Math.floor(b)) * 2 - 1) * 1450;
    if (Math.abs(bx) < 740 && Math.abs(bz) < 740) continue;
    const by = getTerrainHeightAt(bx, bz);
    if (by < 0 || by > 28) continue;
    bushCoords.push([bx, bz]);
  }
  const baseBushCount = bushCoords.length;
  const bushInstanced = new THREE.InstancedMesh(bushGeo, bushMat, Math.max(1, baseBushCount));
  bushCoords.forEach(([bx, bz], i) => {
    const by = getTerrainHeightAt(bx, bz);
    const sc = 0.75 + (i % 4) * 0.2;
    _dummy.position.set(bx, by, bz);
    _dummy.rotation.set(0, i, 0);
    _dummy.scale.set(sc * 1.25, sc * 0.85, sc * 1.1);
    _dummy.updateMatrix();
    bushInstanced.setMatrixAt(i, _dummy.matrix);
  });
  bushInstanced.instanceMatrix.needsUpdate = true;
  scene.add(bushInstanced);

  // Forest & Mountain Foothill Tactical Cover Boulders
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.7, 0));
  rockGeo.translate(0, 0.9, 0);
  const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92, flatShading: true }));
  const rockPositions: [number, number][] = [];
  for (let i = 0; i < 160; i++) {
    const rx = Math.sin(i * 11.7) * 1380;
    const rz = i % 2 === 0 ? 560 + Math.abs(Math.cos(i * 23.3)) * 840 : -900 - Math.abs(Math.cos(i * 19.1)) * 520;
    if (Math.abs(rx) <= 860 && CITY_ROAD_AVENUES.some((r) => Math.abs(rx - r) < 16)) continue;
    if (ENTERABLE_BUILDINGS.some((eb) => Math.hypot(eb.x - rx, eb.z - rz) < 22)) continue;
    rockPositions.push([rx, rz]);
  }
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, rockPositions.length));
  rockPositions.forEach(([rx, rz], i) => {
    const ry = getTerrainHeightAt(rx, rz);
    const sc = 0.8 + (i % 4) * 0.35;
    _dummy.position.set(rx, ry, rz);
    _dummy.rotation.set(i * 0.4, i * 1.3, 0);
    _dummy.scale.set(sc * 1.2, sc * 0.85, sc);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(i, _dummy.matrix);
    registerCollider({
      minX: rx - 1.3 * sc,
      maxX: rx + 1.3 * sc,
      minZ: rz - 1.3 * sc,
      maxZ: rz + 1.3 * sc,
      minY: ry,
      maxY: ry + 2.1 * sc,
      cx: rx,
      cz: rz,
    });
  });
  rockInst.instanceMatrix.needsUpdate = true;
  scene.add(rockInst);

  // 14. Streetlights along Primary Avenues & Village Centers
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.16, 6.2, 6));
  poleGeo.translate(0, 3.1, 0);
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.85, 0.2, 0.45));
  lampHeadGeo.translate(0, 6.2, 0);
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.7 }));
  const lampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    })
  );
  const lampCoords: [number, number][] = [];
  for (const ax of [-240, 0, 240]) {
    for (let z = -720; z <= 720; z += 90) {
      if (Math.abs(z - CANAL_Z_CENTER) < 32) continue;
      lampCoords.push([ax + 8.5, z]);
      lampCoords.push([ax - 8.5, z]);
    }
  }
  // Village square lamps
  lampCoords.push([-360, -1148], [-320, -1175], [-1185, -165], [-1160, -120], [1175, 175], [1200, 210]);

  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
  const lampHeadInst = new THREE.InstancedMesh(lampHeadGeo, lampMat, lampCoords.length);
  lampCoords.forEach(([lx, lz], i) => {
    const ly = getTerrainHeightAt(lx, lz);
    _dummy.position.set(lx, ly, lz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    poleInst.setMatrixAt(i, _dummy.matrix);
    lampHeadInst.setMatrixAt(i, _dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  lampHeadInst.instanceMatrix.needsUpdate = true;
  scene.add(poleInst, lampHeadInst);

  // 15. Offshore Pre-Match Waiting Area Staging Deck (x = 2200, y = 2.0, z = 0)
  {
    const wx = WAITING_AREA_CENTER.x;
    const wy = WAITING_AREA_CENTER.y;
    const wz = WAITING_AREA_CENTER.z;
    const wh = WAITING_AREA_HALF_EXTENT;
    const deckSpan = wh * 2;
    const waitGroup = new THREE.Group();
    waitGroup.position.set(wx, 0, wz);

    const deckMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.plazaMap,
        color: 0x1e293b,
        roughness: 0.78,
        metalness: 0.25,
      })
    );
    const deckGeo = trackGeo(new THREE.BoxGeometry(deckSpan, 3.2, deckSpan));
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.position.set(0, wy - 1.6, 0);
    deckMesh.receiveShadow = true;
    waitGroup.add(deckMesh);

    // Center Dropzone Ring & Cross Stripes
    const ringGeo = trackGeo(new THREE.RingGeometry(10.5, 11.4, 48));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.35,
      })
    );
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.set(0, wy + 0.02, 0);
    waitGroup.add(ringMesh);

    const innerPadGeo = trackGeo(new THREE.RingGeometry(4.2, 4.7, 36));
    innerPadGeo.rotateX(-Math.PI / 2);
    const amberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.5,
        roughness: 0.4,
      })
    );
    const innerPad = new THREE.Mesh(innerPadGeo, amberMat);
    innerPad.position.set(0, wy + 0.02, 0);
    waitGroup.add(innerPad);

    // Register main walkable deck surface
    walkableSurfaces.push({
      minX: wx - wh,
      maxX: wx + wh,
      minZ: wz - wh,
      maxZ: wz + wh,
      y: wy,
    });

    // Perimeter Safety Barriers (all 4 edges)
    const railMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.45,
        metalness: 0.7,
      })
    );
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        roughness: 0.15,
      })
    );
    const railH = 1.6;
    const wallSpecs: [number, number, number, number][] = [
      [0, -(wh - 0.35), deckSpan, 0.7],
      [0, wh - 0.35, deckSpan, 0.7],
      [-(wh - 0.35), 0, 0.7, deckSpan],
      [wh - 0.35, 0, 0.7, deckSpan],
    ];
    for (const [lx, lz, w, d] of wallSpecs) {
      const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.45, d)), railMat);
      curb.position.set(lx, wy + 0.225, lz);
      const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.98, 1.0, d * 0.6)), glassMat);
      panel.position.set(lx, wy + 0.95, lz);
      const topRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.14, d)), amberMat);
      topRail.position.set(lx, wy + 1.52, lz);
      waitGroup.add(curb, panel, topRail);
      registerCollider({
        minX: wx + lx - w * 0.5,
        maxX: wx + lx + w * 0.5,
        minZ: wz + lz - d * 0.5,
        maxZ: wz + lz + d * 0.5,
        minY: wy,
        maxY: wy + railH + 1.0,
        cx: wx + lx,
        cz: wz + lz,
      });
    }

    // Corner Floodlight Towers
    const towerCorners: [number, number][] = [
      [-wh + 3.5, -wh + 3.5],
      [wh - 3.5, -wh + 3.5],
      [-wh + 3.5, wh - 3.5],
      [wh - 3.5, wh - 3.5],
    ];
    const towerPoleGeo = trackGeo(new THREE.BoxGeometry(0.85, 8.5, 0.85));
    const towerHeadGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.8, 1.2));
    for (const [tx, tz] of towerCorners) {
      const pMesh = new THREE.Mesh(towerPoleGeo, railMat);
      pMesh.position.set(tx, wy + 4.25, tz);
      const hMesh = new THREE.Mesh(towerHeadGeo, lampMat);
      hMesh.position.set(tx, wy + 8.6, tz);
      waitGroup.add(pMesh, hMesh);
      registerCollider({
        minX: wx + tx - 0.55,
        maxX: wx + tx + 0.55,
        minZ: wz + tz - 0.55,
        maxZ: wz + tz + 0.55,
        minY: wy,
        maxY: wy + 8.5,
        cx: wx + tx,
        cz: wz + tz,
      });
    }

    // Tactical Shipping Containers & Cover Crates for pre-match warm-up traversal
    const containerDefs: [number, number, number, number, number, number][] = [
      [-16, -15, 6.2, 2.7, 2.5, 0x0369a1],
      [17, -14, 2.5, 2.7, 6.2, 0xb45309],
      [-18, 15, 2.6, 2.7, 5.8, 0x334155],
      [16, 16, 5.8, 2.7, 2.5, 0x15803d],
      [0, -21, 7.5, 3.0, 2.6, 0x1e293b],
    ];
    for (const [cxOff, czOff, cw, ch, cd, cHex] of containerDefs) {
      const cMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: cHex,
          roughness: 0.55,
          metalness: 0.35,
        })
      );
      const cMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw, ch, cd)), cMat);
      cMesh.position.set(cxOff, wy + ch * 0.5, czOff);
      cMesh.castShadow = !isSoftwareGl;
      cMesh.receiveShadow = true;
      waitGroup.add(cMesh);
      registerCollider({
        minX: wx + cxOff - cw * 0.5,
        maxX: wx + cxOff + cw * 0.5,
        minZ: wz + czOff - cd * 0.5,
        maxZ: wz + czOff + cd * 0.5,
        minY: wy,
        maxY: wy + ch,
        cx: wx + cxOff,
        cz: wz + czOff,
      });
      walkableSurfaces.push({
        minX: wx + cxOff - cw * 0.5,
        maxX: wx + cxOff + cw * 0.5,
        minZ: wz + czOff - cd * 0.5,
        maxZ: wz + czOff + cd * 0.5,
        y: wy + ch,
        minAccessY: wy + ch - 0.6,
      });
    }

    scene.add(waitGroup);
    buildingMeshesForRay.push(waitGroup);
  }

  return {
    colliders,
    colliderGrid,
    walkableSurfaces,
    interiorZones,
    lootSlots,
    doors,
    buildingMeshesForRay,
    cullableGroups,
    lodObjects,
    facadeMatRef: bMats.facadeMat,
    roadMats,
    partitionGridMesh,
    treeTrunkInstanced,
    treeCanopyInstanced,
    baseTreeCount,
    grassInstanced,
    baseGrassCount,
    bushInstanced,
    baseBushCount,
  };
}

function z0Span(zMin: number, zMax: number): number {
  return zMax - zMin;
}
