import React, { useRef } from 'react';
import { Compass, Map as MapIcon, MapPin, Navigation, Trash2, X } from 'lucide-react';
import {
  BRIDGE_X_CENTERS,
  CANAL_HALF_WIDTH,
  CANAL_Z_CENTER,
  CITY_DISTRICTS,
  CITY_MAP_HALF_SPAN,
  CITY_RING_HIGHWAY,
  CITY_ROAD_AVENUES,
  ENTERABLE_BUILDINGS,
  MOUNTAIN_PEAKS,
  POND_ZONES,
  RICE_PADDIES,
  RURAL_ROAD_SEGMENTS,
} from '../../shared/cityMap';
import { LiveTelemetrySnapshot } from '../spec/androidSpec';

interface FullMapModalProps {
  open: boolean;
  telemetry: LiveTelemetrySnapshot;
  onSetPing: (x: number, z: number) => void;
  onClearPing: () => void;
  onClose: () => void;
}

const SVG_SIZE = 640;

const toSvg = (val: number) =>
  ((val + CITY_MAP_HALF_SPAN) / (CITY_MAP_HALF_SPAN * 2)) * SVG_SIZE;

const toSpan = (meters: number) =>
  (meters / (CITY_MAP_HALF_SPAN * 2)) * SVG_SIZE;

export const FullMapModal: React.FC<FullMapModalProps> = ({
  open,
  telemetry,
  onSetPing,
  onClearPing,
  onClose,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  if (!open) return null;

  const { radar, safeZone, mission, mapPing } = telemetry;

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const nz = (e.clientY - rect.top) / Math.max(1, rect.height);
    const wx = Math.round((nx * 2 - 1) * CITY_MAP_HALF_SPAN);
    const wz = Math.round((nz * 2 - 1) * CITY_MAP_HALF_SPAN);
    onSetPing(wx, wz);
  };

  const px = toSvg(radar.playerX);
  const pz = toSvg(radar.playerZ);
  // playerYaw = 0 faces North (-Z => up on SVG = -90 deg / rotate 0 if triangle points up)
  const facingDeg = (-radar.playerYaw * 180) / Math.PI;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060910]/88 p-3 sm:p-6"
    >
      <div className="flex h-[min(92vh,800px)] w-[min(1040px,96vw)] flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0b1019] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <MapIcon className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="font-display text-base font-bold text-white">
                NEXT CITY — 3.2 km × 3.2 km Tactical Map
              </h2>
              <p className="text-[11px] text-slate-400">
                City, Villages, Farmlands &amp; Mountains · Click to place ping · Safe Zone Phase {safeZone.phase} ({Math.round(safeZone.radius)}m)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mapPing && (
              <button
                type="button"
                onClick={onClearPing}
                className="flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  Clear Ping ({mapPing.x}, {mapPing.z})
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Map"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_270px]">
          <div className="flex items-center justify-center bg-[#060a12] p-3">
            <svg
              ref={svgRef}
              onClick={handleMapClick}
              viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
              className="aspect-square h-full max-h-[min(74vh,640px)] w-auto max-w-full cursor-crosshair rounded-xl border border-slate-700/80 bg-[#0d1522] shadow-inner"
            >
              {/* 8 District Regions */}
              {CITY_DISTRICTS.map((d) => {
                const x = toSvg(d.minX);
                const y = toSvg(d.minZ);
                const w = toSpan(d.maxX - d.minX);
                const h = toSpan(d.maxZ - d.minZ);
                return (
                  <g key={d.id}>
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      fill={d.colorHex}
                      fillOpacity={0.08}
                      stroke={d.colorHex}
                      strokeOpacity={0.28}
                      strokeWidth={1}
                    />
                    <text
                      x={toSvg(d.centerX)}
                      y={toSvg(d.centerZ)}
                      textAnchor="middle"
                      fill={d.colorHex}
                      fillOpacity={0.78}
                      fontSize="11"
                      fontWeight="700"
                      letterSpacing="0.8"
                    >
                      {d.shortName.toUpperCase()}
                    </text>
                  </g>
                );
              })}

              {/* Canal */}
              <rect
                x={0}
                y={toSvg(CANAL_Z_CENTER - CANAL_HALF_WIDTH)}
                width={SVG_SIZE}
                height={toSpan(CANAL_HALF_WIDTH * 2)}
                fill="#0284c7"
                fillOpacity={0.42}
              />

              {/* Outer Ring Highway */}
              <rect
                x={toSvg(-CITY_RING_HIGHWAY)}
                y={toSvg(-CITY_RING_HIGHWAY)}
                width={toSpan(CITY_RING_HIGHWAY * 2)}
                height={toSpan(CITY_RING_HIGHWAY * 2)}
                fill="none"
                stroke="#475569"
                strokeWidth={3.5}
              />

              {/* Arterial Avenues (inner urban grid -960..960) */}
              {CITY_ROAD_AVENUES.map((coord) => (
                <g key={coord}>
                  <line
                    x1={toSvg(coord)}
                    y1={toSvg(-940)}
                    x2={toSvg(coord)}
                    y2={toSvg(940)}
                    stroke="#334155"
                    strokeWidth={2.8}
                  />
                  <line
                    x1={toSvg(-940)}
                    y1={toSvg(coord)}
                    x2={toSvg(940)}
                    y2={toSvg(coord)}
                    stroke="#334155"
                    strokeWidth={2.8}
                  />
                </g>
              ))}

              {/* Rural Village & Countryside Connector Roads */}
              {RURAL_ROAD_SEGMENTS.map((seg) => (
                <line
                  key={seg.id}
                  x1={toSvg(seg.x1)}
                  y1={toSvg(seg.z1)}
                  x2={toSvg(seg.x2)}
                  y2={toSvg(seg.z2)}
                  stroke={seg.paved ? '#475569' : '#785a3a'}
                  strokeWidth={seg.paved ? 2.4 : 2.0}
                  strokeDasharray={seg.paved ? undefined : '4 2'}
                />
              ))}

              {/* Village Ponds */}
              {POND_ZONES.map((p) => (
                <ellipse
                  key={p.id}
                  cx={toSvg(p.x)}
                  cy={toSvg(p.z)}
                  rx={Math.max(4, toSpan(p.rx))}
                  ry={Math.max(4, toSpan(p.rz))}
                  fill="#0284c7"
                  fillOpacity={0.45}
                  stroke="#38bdf8"
                  strokeOpacity={0.5}
                  strokeWidth={0.8}
                />
              ))}

              {/* Terraced Rice Paddies */}
              {RICE_PADDIES.map((rp) => (
                <rect
                  key={rp.id}
                  x={toSvg(rp.x - rp.width * 0.5)}
                  y={toSvg(rp.z - rp.depth * 0.5)}
                  width={Math.max(6, toSpan(rp.width))}
                  height={Math.max(6, toSpan(rp.depth))}
                  fill="#65a30d"
                  fillOpacity={0.34}
                  stroke="#84cc16"
                  strokeOpacity={0.6}
                  strokeWidth={0.9}
                />
              ))}

              {/* Mountain Range Peaks & Contours */}
              {MOUNTAIN_PEAKS.map((pk) => {
                const cx = toSvg(pk.x);
                const cy = toSvg(pk.z);
                const rOuter = toSpan(pk.radius * 0.65);
                return (
                  <g key={pk.id}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={rOuter}
                      fill="#57534e"
                      fillOpacity={0.18}
                      stroke="#a8a29e"
                      strokeOpacity={0.4}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <polygon
                      points={`${cx},${cy - 5} ${cx + 4.5},${cy + 3.5} ${cx - 4.5},${cy + 3.5}`}
                      fill="#d6d3d1"
                      fillOpacity={0.75}
                    />
                    <title>{`${pk.name} (${pk.height}m Summit)`}</title>
                  </g>
                );
              })}

              {/* Canal Bridges */}
              {BRIDGE_X_CENTERS.map((bx) => (
                <rect
                  key={bx}
                  x={toSvg(bx) - 5}
                  y={toSvg(CANAL_Z_CENTER - 24)}
                  width={10}
                  height={toSpan(48)}
                  fill="#cbd5e1"
                  stroke="#0f172a"
                  strokeWidth={1}
                />
              ))}

              {/* 23 Enterable Buildings */}
              {ENTERABLE_BUILDINGS.map((b) => {
                const bx = toSvg(b.x - b.width / 2);
                const bz = toSvg(b.z - b.depth / 2);
                return (
                  <rect
                    key={b.id}
                    x={bx}
                    y={bz}
                    width={Math.max(4, toSpan(b.width))}
                    height={Math.max(4, toSpan(b.depth))}
                    fill="#fbbf24"
                    fillOpacity={0.35}
                    stroke="#f59e0b"
                    strokeWidth={0.9}
                  >
                    <title>{`${b.name} (${b.stories}F Enterable)`}</title>
                  </rect>
                );
              })}

              {/* Service Landmarks */}
              {radar.landmarkBlips.map((lm, i) => (
                <circle
                  key={`lm-${i}`}
                  cx={toSvg(lm.x)}
                  cy={toSvg(lm.z)}
                  r={4.2}
                  fill={
                    lm.kind === 'garage'
                      ? '#f59e0b'
                      : lm.kind === 'hospital'
                      ? '#10b981'
                      : lm.kind === 'police'
                      ? '#38bdf8'
                      : '#a855f7'
                  }
                  stroke="#090d14"
                  strokeWidth={1}
                />
              ))}

              {/* Vehicles */}
              {radar.vehicleBlips.map((v, i) => (
                <rect
                  key={`veh-${i}`}
                  x={toSvg(v.x) - 2.5}
                  y={toSvg(v.z) - 2.5}
                  width={5}
                  height={5}
                  rx={1}
                  fill="#38bdf8"
                  stroke="#090d14"
                  strokeWidth={0.8}
                />
              ))}

              {/* Safe Zone & Next Zone */}
              <circle
                cx={toSvg(safeZone.centerX)}
                cy={toSvg(safeZone.centerZ)}
                r={toSpan(safeZone.radius)}
                fill="#38bdf8"
                fillOpacity={0.06}
                stroke="#38bdf8"
                strokeWidth={2}
              />
              <circle
                cx={toSvg(safeZone.nextCenterX)}
                cy={toSvg(safeZone.nextCenterZ)}
                r={toSpan(safeZone.nextRadius)}
                fill="none"
                stroke="#fbbf24"
                strokeWidth={1.6}
                strokeDasharray="6 4"
              />

              {/* Active Mission Target */}
              {mission.active && radar.missionX !== null && radar.missionZ !== null && (
                <g>
                  <circle
                    cx={toSvg(radar.missionX)}
                    cy={toSvg(radar.missionZ)}
                    r={9}
                    fill="#f59e0b"
                    fillOpacity={0.25}
                  />
                  <circle
                    cx={toSvg(radar.missionX)}
                    cy={toSvg(radar.missionZ)}
                    r={4.5}
                    fill="#fbbf24"
                    stroke="#090d14"
                    strokeWidth={1.2}
                  />
                </g>
              )}

              {/* User Ping Marker */}
              {mapPing && (
                <g>
                  <line
                    x1={px}
                    y1={pz}
                    x2={toSvg(mapPing.x)}
                    y2={toSvg(mapPing.z)}
                    stroke="#22d3ee"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                  <circle
                    cx={toSvg(mapPing.x)}
                    cy={toSvg(mapPing.z)}
                    r={7}
                    fill="#22d3ee"
                    fillOpacity={0.25}
                  />
                  <circle
                    cx={toSvg(mapPing.x)}
                    cy={toSvg(mapPing.z)}
                    r={4}
                    fill="#22d3ee"
                    stroke="#090d14"
                    strokeWidth={1.2}
                  />
                </g>
              )}

              {/* Player Position & Heading */}
              <g transform={`translate(${px}, ${pz}) rotate(${facingDeg})`}>
                <polygon
                  points="0,-9 6.5,7 0,3.5 -6.5,7"
                  fill="#ffffff"
                  stroke="#0284c7"
                  strokeWidth={1.4}
                />
              </g>
            </svg>
          </div>

          {/* Right Legend & Coordinates */}
          <div className="flex flex-col justify-between border-t border-slate-800 bg-[#0d1421] p-4 lg:border-t-0 lg:border-l">
            <div className="space-y-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                  Current Sector
                </div>
                <div className="mt-0.5 font-display text-sm font-bold text-white">
                  {telemetry.districtName}
                </div>
                <div className="mt-1 font-mono-tabular text-xs text-slate-400">
                  X {Math.round(radar.playerX)}m · Z {Math.round(radar.playerZ)}m
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Safe Zone Phase</span>
                  <span className="font-mono-tabular font-semibold text-sky-300">
                    Phase {safeZone.phase} / 5
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span>{safeZone.isShrinking ? 'Shrinking Now' : 'Next Shrink'}</span>
                  <span className="font-mono-tabular font-semibold text-amber-300">
                    {Math.ceil(safeZone.shrinkTimerSec)}s
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span>Zone Status</span>
                  <span
                    className={`font-semibold ${
                      safeZone.outsideZone ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {safeZone.outsideZone ? 'OUTSIDE ZONE' : 'Safe'}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-[11px] text-slate-300">
                <div className="font-semibold text-white">Map Legend</div>
                <div className="flex items-center gap-2">
                  <Navigation className="h-3.5 w-3.5 text-white" />
                  <span>Your Position &amp; Facing Direction</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm border border-amber-400 bg-amber-400/40" />
                  <span>Enterable Buildings ({ENTERABLE_BUILDINGS.length} Total)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full border-2 border-sky-400" />
                  <span>Current Safe Zone Boundary</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full border-2 border-dashed border-amber-400" />
                  <span>Next Zone Target</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Click Map to Place Custom Ping</span>
                </div>
                <div className="flex items-center gap-2">
                  <Compass className="h-3.5 w-3.5 text-sky-400" />
                  <span>3 Arched Canal Bridges (X = -540, 0, +540)</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full rounded-lg bg-sky-500 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              Return to Match (M / ESC)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
