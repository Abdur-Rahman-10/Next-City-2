import React from 'react';
import { Cross, DollarSign, HardHat, Maximize2, Package, Shield, Star } from 'lucide-react';
import {
  BRIDGE_X_CENTERS,
  CANAL_HALF_WIDTH,
  CANAL_Z_CENTER,
  CITY_RING_HIGHWAY,
  CITY_ROAD_AVENUES,
  MOUNTAIN_PEAKS,
  POND_ZONES,
  RICE_PADDIES,
  RURAL_ROAD_SEGMENTS,
} from '../../shared/cityMap';
import { LiveTelemetrySnapshot } from '../spec/androidSpec';

interface MiniMapRadarProps {
  telemetry: LiveTelemetrySnapshot;
  dockCollapsed: boolean;
  onUseMedkit: () => void;
  onOpenFullMap: () => void;
}

const WORLD_SPAN_M = 175; // Radar radius in world meters
const RADAR_SIZE_PX = 156;
const CENTER = RADAR_SIZE_PX / 2;

export const MiniMapRadar: React.FC<MiniMapRadarProps> = ({
  telemetry,
  dockCollapsed,
  onUseMedkit,
  onOpenFullMap,
}) => {
  const {
    radar,
    mission,
    health,
    maxHealth,
    armor,
    maxArmor,
    helmetLevel,
    armorLevel,
    backpackLevel,
    stamina,
    medkits,
    walletCash,
    wantedStars,
    wantedCooldownSec,
    safeZone,
    mapPing,
  } = telemetry;

  const scale = (RADAR_SIZE_PX * 0.45) / WORLD_SPAN_M;

  const projectUnclamped = (wx: number, wz: number) => {
    const dx = wx - radar.playerX;
    const dz = wz - radar.playerZ;
    const cos = Math.cos(radar.playerYaw);
    const sin = Math.sin(radar.playerYaw);
    // Rotate world delta by camera/heading yaw so Up on radar = forward (-sin(yaw), -cos(yaw))
    const rx = dx * cos - dz * sin;
    const ry = dx * sin + dz * cos;
    return {
      x: CENTER + rx * scale,
      y: CENTER + ry * scale,
    };
  };

  const projectBlip = (wx: number, wz: number) => {
    const raw = projectUnclamped(wx, wz);
    let px = raw.x;
    let py = raw.y;
    const distPx = Math.hypot(px - CENTER, py - CENTER);
    const maxR = RADAR_SIZE_PX * 0.44;
    const clamped = distPx > maxR;
    if (clamped && distPx > 0.001) {
      px = CENTER + ((px - CENTER) / distPx) * maxR;
      py = CENTER + ((py - CENTER) / distPx) * maxR;
    }
    return { x: px, y: py, clamped };
  };

  const healthPct = Math.max(0, Math.min(100, (health / Math.max(1, maxHealth)) * 100));
  const armorPct = Math.max(0, Math.min(100, (armor / Math.max(1, maxArmor)) * 100));
  const staminaPct = Math.max(0, Math.min(100, stamina));

  const missionBlip =
    mission.active && radar.missionX !== null && radar.missionZ !== null
      ? projectBlip(radar.missionX, radar.missionZ)
      : null;
  const pingBlip = mapPing ? projectBlip(mapPing.x, mapPing.z) : null;

  const zoneCenter = projectUnclamped(safeZone.centerX, safeZone.centerZ);
  const nextZoneCenter = projectUnclamped(safeZone.nextCenterX, safeZone.nextCenterZ);

  const canalStart = projectUnclamped(-1580, CANAL_Z_CENTER);
  const canalEnd = projectUnclamped(1580, CANAL_Z_CENTER);

  const landmarkGlyph = (kind: string) => {
    if (kind === 'garage') return { letter: 'G', fill: '#f59e0b' };
    if (kind === 'hospital') return { letter: 'H', fill: '#10b981' };
    if (kind === 'police') return { letter: 'P', fill: '#38bdf8' };
    return { letter: 'B', fill: '#a855f7' };
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className={`pointer-events-auto fixed left-4 z-20 flex flex-col gap-1.5 transition-all duration-200 ${
        dockCollapsed ? 'bottom-12' : 'bottom-20'
      }`}
    >
      {/* Wanted Stars & Cash Row */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/80 bg-[#0b1019]/92 px-2.5 py-1 shadow-lg">
        <div className="flex items-center gap-0.5" title="Wanted Level">
          {[1, 2, 3, 4, 5].map((starIdx) => {
            const active = starIdx <= wantedStars;
            return (
              <Star
                key={starIdx}
                className={`h-3 w-3 ${
                  active ? 'fill-amber-400 text-amber-400' : 'text-slate-700'
                }`}
              />
            );
          })}
          {wantedStars > 0 && (
            <span className="ml-1 font-mono-tabular text-[10px] font-semibold text-rose-400">
              {Math.ceil(wantedCooldownSec)}s
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 font-mono-tabular text-[11px] font-bold text-emerald-400">
          <DollarSign className="h-3 w-3" />
          <span>{walletCash.toLocaleString()}</span>
        </div>
      </div>

      {/* Tactical 2 km Battle Royale Radar */}
      <div className="overflow-hidden rounded-xl border border-slate-700/90 bg-[#080d16] p-1.5 shadow-2xl">
        <div className="relative" style={{ width: RADAR_SIZE_PX, height: RADAR_SIZE_PX }}>
          <svg
            width={RADAR_SIZE_PX}
            height={RADAR_SIZE_PX}
            viewBox={`0 0 ${RADAR_SIZE_PX} ${RADAR_SIZE_PX}`}
            className="rounded-lg bg-[#0d1522]"
          >
            {/* Canal Water Band */}
            <line
              x1={canalStart.x}
              y1={canalStart.y}
              x2={canalEnd.x}
              y2={canalEnd.y}
              stroke="#0ea5e9"
              strokeOpacity={0.28}
              strokeWidth={CANAL_HALF_WIDTH * 2 * scale}
            />

            {/* Ring Highway */}
            {(() => {
              const p1 = projectUnclamped(-CITY_RING_HIGHWAY, -CITY_RING_HIGHWAY);
              const p2 = projectUnclamped(CITY_RING_HIGHWAY, -CITY_RING_HIGHWAY);
              const p3 = projectUnclamped(CITY_RING_HIGHWAY, CITY_RING_HIGHWAY);
              const p4 = projectUnclamped(-CITY_RING_HIGHWAY, CITY_RING_HIGHWAY);
              return (
                <polygon
                  points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y} ${p4.x},${p4.y}`}
                  fill="none"
                  stroke="#475569"
                  strokeOpacity={0.5}
                  strokeWidth="2"
                />
              );
            })()}

            {/* Major 2 km City Avenues */}
            {CITY_ROAD_AVENUES.map((coord) => {
              const p1 = projectUnclamped(coord, -980);
              const p2 = projectUnclamped(coord, 980);
              const q1 = projectUnclamped(-980, coord);
              const q2 = projectUnclamped(980, coord);
              return (
                <g key={coord} opacity={0.48}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#334155"
                    strokeWidth="2.2"
                  />
                  <line
                    x1={q1.x}
                    y1={q1.y}
                    x2={q2.x}
                    y2={q2.y}
                    stroke="#334155"
                    strokeWidth="2.2"
                  />
                </g>
              );
            })}

            {/* Rural Village & Mountain Connector Roads */}
            {RURAL_ROAD_SEGMENTS.map((seg) => {
              const s1 = projectUnclamped(seg.x1, seg.z1);
              const s2 = projectUnclamped(seg.x2, seg.z2);
              return (
                <line
                  key={seg.id}
                  x1={s1.x}
                  y1={s1.y}
                  x2={s2.x}
                  y2={s2.y}
                  stroke={seg.paved ? '#475569' : '#785a3a'}
                  strokeOpacity={0.6}
                  strokeWidth={Math.max(1.5, seg.width * scale * 0.7)}
                />
              );
            })}

            {/* Ponds & Rice Paddies */}
            {POND_ZONES.map((p) => {
              const c = projectUnclamped(p.x, p.z);
              return (
                <circle
                  key={p.id}
                  cx={c.x}
                  cy={c.y}
                  r={Math.max(2, ((p.rx + p.rz) * 0.5) * scale)}
                  fill="#0ea5e9"
                  fillOpacity={0.35}
                />
              );
            })}
            {RICE_PADDIES.map((rp) => {
              const p1 = projectUnclamped(rp.x - rp.width * 0.5, rp.z - rp.depth * 0.5);
              const p2 = projectUnclamped(rp.x + rp.width * 0.5, rp.z - rp.depth * 0.5);
              const p3 = projectUnclamped(rp.x + rp.width * 0.5, rp.z + rp.depth * 0.5);
              const p4 = projectUnclamped(rp.x - rp.width * 0.5, rp.z + rp.depth * 0.5);
              return (
                <polygon
                  key={rp.id}
                  points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y} ${p4.x},${p4.y}`}
                  fill="#65a30d"
                  fillOpacity={0.28}
                  stroke="#84cc16"
                  strokeOpacity={0.45}
                  strokeWidth="0.7"
                />
              );
            })}

            {/* Mountain Ridge Contours */}
            {MOUNTAIN_PEAKS.map((pk) => {
              const c = projectUnclamped(pk.x, pk.z);
              return (
                <circle
                  key={pk.id}
                  cx={c.x}
                  cy={c.y}
                  r={Math.max(4, pk.radius * 0.55 * scale)}
                  fill="#78716c"
                  fillOpacity={0.2}
                  stroke="#a8a29e"
                  strokeOpacity={0.35}
                  strokeWidth="0.8"
                  strokeDasharray="2 2"
                />
              );
            })}

            {/* Canal Bridges */}
            {BRIDGE_X_CENTERS.map((bx) => {
              const b1 = projectUnclamped(bx, CANAL_Z_CENTER - 24);
              const b2 = projectUnclamped(bx, CANAL_Z_CENTER + 24);
              return (
                <line
                  key={`br-${bx}`}
                  x1={b1.x}
                  y1={b1.y}
                  x2={b2.x}
                  y2={b2.y}
                  stroke="#94a3b8"
                  strokeWidth="3.5"
                />
              );
            })}

            {/* Outer Ring & Inner Range Ring */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADAR_SIZE_PX * 0.45}
              fill="none"
              stroke="#1e293b"
              strokeWidth="1"
            />
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADAR_SIZE_PX * 0.24}
              fill="none"
              stroke="#1e293b"
              strokeWidth="0.75"
              strokeDasharray="3 3"
            />

            {/* Safe Zone & Next Zone */}
            <circle
              cx={zoneCenter.x}
              cy={zoneCenter.y}
              r={Math.max(4, safeZone.radius * scale)}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeOpacity={0.8}
            />
            <circle
              cx={nextZoneCenter.x}
              cy={nextZoneCenter.y}
              r={Math.max(3, safeZone.nextRadius * scale)}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="1.1"
              strokeDasharray="3 3"
              strokeOpacity={0.75}
            />

            {/* Nearby Ground Loot Blips */}
            {radar.lootBlips.slice(0, 24).map((lb, idx) => {
              const pos = projectUnclamped(lb.x, lb.z);
              if (pos.x < 4 || pos.x > RADAR_SIZE_PX - 4 || pos.y < 4 || pos.y > RADAR_SIZE_PX - 4) {
                return null;
              }
              return (
                <circle
                  key={`loot-${idx}`}
                  cx={pos.x}
                  cy={pos.y}
                  r={1.7}
                  fill="#34d399"
                  fillOpacity={0.75}
                />
              );
            })}

            {/* Deployed Gloo Walls */}
            {radar.glooBlips.map((gb, idx) => {
              const pos = projectUnclamped(gb.x, gb.z);
              return (
                <rect
                  key={`gloo-${idx}`}
                  x={pos.x - 2.5}
                  y={pos.y - 2.5}
                  width={5}
                  height={5}
                  rx={1}
                  fill="#22d3ee"
                />
              );
            })}

            {/* Landmark Blips */}
            {radar.landmarkBlips.map((lm, idx) => {
              const pos = projectBlip(lm.x, lm.z);
              const g = landmarkGlyph(lm.kind);
              return (
                <g key={`${lm.kind}-${idx}`}>
                  <rect
                    x={pos.x - 5.5}
                    y={pos.y - 5.5}
                    width={11}
                    height={11}
                    rx={2.5}
                    fill="#090d14"
                    stroke={g.fill}
                    strokeWidth={1.1}
                  />
                  <text
                    x={pos.x}
                    y={pos.y + 3}
                    textAnchor="middle"
                    fill={g.fill}
                    fontSize="7.5"
                    fontWeight="700"
                  >
                    {g.letter}
                  </text>
                </g>
              );
            })}

            {/* Vehicles */}
            {radar.vehicleBlips.map((v, idx) => {
              const pos = projectBlip(v.x, v.z);
              return (
                <rect
                  key={`${v.name}-${idx}`}
                  x={pos.x - 2.5}
                  y={pos.y - 2.5}
                  width={5}
                  height={5}
                  rx={1}
                  fill={v.name.includes('Supercar') ? '#fb7185' : '#38bdf8'}
                  stroke="#090d14"
                  strokeWidth={0.8}
                />
              );
            })}

            {/* Hostile BR Combatants (visible when firing/close) */}
            {radar.enemyBlips.map((eb, idx) => {
              const pos = projectBlip(eb.x, eb.z);
              return (
                <circle
                  key={`en-${idx}`}
                  cx={pos.x}
                  cy={pos.y}
                  r={3}
                  fill="#f43f5e"
                  stroke="#090d14"
                  strokeWidth={0.9}
                />
              );
            })}

            {/* Police Pursuit Cruisers */}
            {radar.policeBlips.map((pb, idx) => {
              const pos = projectBlip(pb.x, pb.z);
              return (
                <g key={`pol-${idx}`}>
                  <circle cx={pos.x - 1.5} cy={pos.y} r={2.8} fill="#ef4444" />
                  <circle cx={pos.x + 1.5} cy={pos.y} r={2.8} fill="#3b82f6" />
                </g>
              );
            })}

            {/* Mission Beacon */}
            {missionBlip && (
              <g>
                <circle cx={missionBlip.x} cy={missionBlip.y} r={5} fill="#f59e0b" fillOpacity={0.28} />
                <circle
                  cx={missionBlip.x}
                  cy={missionBlip.y}
                  r={3.2}
                  fill="#fbbf24"
                  stroke="#090d14"
                  strokeWidth={1}
                />
              </g>
            )}

            {/* Player Map Ping */}
            {pingBlip && (
              <g>
                <circle cx={pingBlip.x} cy={pingBlip.y} r={5} fill="#22d3ee" fillOpacity={0.3} />
                <circle
                  cx={pingBlip.x}
                  cy={pingBlip.y}
                  r={3}
                  fill="#22d3ee"
                  stroke="#090d14"
                  strokeWidth={1}
                />
              </g>
            )}

            {/* Player Arrow at Center */}
            <polygon
              points={`${CENTER},${CENTER - 6} ${CENTER + 4.5},${CENTER + 5} ${CENTER},${CENTER + 2.5} ${CENTER - 4.5},${CENTER + 5}`}
              fill="#ffffff"
              stroke="#0284c7"
              strokeWidth={1}
            />
          </svg>

          {/* Radar Forward Stamp & Expand Map Button */}
          <div className="pointer-events-none absolute top-1 left-1.5 rounded bg-[#090d14]/85 px-1 text-[9px] font-bold text-slate-300">
            FWD
          </div>
          <button
            type="button"
            onClick={onOpenFullMap}
            title="Open Full 3.2 km Tactical Map (M)"
            className="absolute top-1 right-1 flex items-center gap-0.5 rounded border border-slate-700/80 bg-[#090d14]/90 px-1 py-0.5 text-[9px] font-semibold text-sky-300 hover:bg-slate-800"
          >
            <Maximize2 className="h-2.5 w-2.5" />
            <span>M</span>
          </button>

          {mission.active && (
            <div className="pointer-events-none absolute bottom-1 right-1.5 rounded bg-[#090d14]/90 px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold text-amber-300">
              {mission.distanceM}m
            </div>
          )}
        </div>

        {/* Gear Tiers Row (Helmet / Vest / Backpack) */}
        <div className="mt-1.5 grid grid-cols-3 gap-1 text-[9px] font-semibold">
          <div
            className={`flex items-center justify-center gap-1 rounded border px-1 py-0.5 ${
              helmetLevel > 0
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                : 'border-slate-800 bg-slate-900/80 text-slate-500'
            }`}
          >
            <HardHat className="h-2.5 w-2.5" />
            <span>Lv.{helmetLevel}</span>
          </div>
          <div
            className={`flex items-center justify-center gap-1 rounded border px-1 py-0.5 ${
              armorLevel > 0
                ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-300'
                : 'border-slate-800 bg-slate-900/80 text-slate-500'
            }`}
          >
            <Shield className="h-2.5 w-2.5" />
            <span>Lv.{armorLevel}</span>
          </div>
          <div
            className={`flex items-center justify-center gap-1 rounded border px-1 py-0.5 ${
              backpackLevel > 0
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-slate-800 bg-slate-900/80 text-slate-500'
            }`}
          >
            <Package className="h-2.5 w-2.5" />
            <span>Lv.{backpackLevel}</span>
          </div>
        </div>

        {/* Survival Bars: Health, Armor, Stamina + Medkit */}
        <div className="mt-1.5 space-y-1">
          <div className="flex items-center gap-1.5">
            <div className="h-2 flex-1 overflow-hidden rounded-sm bg-slate-900">
              <div
                className={`h-full transition-all duration-150 ${
                  healthPct <= 30 ? 'bg-rose-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${healthPct}%` }}
              />
            </div>
            <span className="w-7 text-right font-mono-tabular text-[10px] font-semibold text-slate-200">
              {Math.ceil(health)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-900">
              <div
                className="h-full bg-sky-400 transition-all duration-150"
                style={{ width: `${armorPct}%` }}
              />
            </div>
            <span className="flex w-7 items-center justify-end gap-0.5 font-mono-tabular text-[9px] text-sky-300">
              <Shield className="h-2.5 w-2.5" />
              {Math.ceil(armor)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <div className="h-1 flex-1 overflow-hidden rounded-sm bg-slate-900">
              <div
                className="h-full bg-amber-400 transition-all duration-100"
                style={{ width: `${staminaPct}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onUseMedkit}
              disabled={medkits <= 0 || health >= maxHealth}
              title="Use Medkit (H)"
              className="flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
            >
              <Cross className="h-2.5 w-2.5" />
              <span>H · {medkits}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
