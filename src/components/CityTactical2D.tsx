import { useState } from 'react';
import type {
  CrisisEvent,
  SafeLocation,
  RescueTeam,
  VirtualRobot,
  RoadSegment,
} from '../types/resqtrix.ts';

export type TwinSelection =
  | { kind: 'crisis'; data: CrisisEvent }
  | { kind: 'location'; data: SafeLocation }
  | { kind: 'team'; data: RescueTeam }
  | { kind: 'robot'; data: VirtualRobot }
  | { kind: 'road'; data: RoadSegment };

export interface TwinLayers {
  buildings: boolean;
  crisis: boolean;
  safeZones: boolean;
  roads: boolean;
  teams: boolean;
  robots: boolean;
}

interface Props {
  crisisEvents: CrisisEvent[];
  safeLocations: SafeLocation[];
  rescueTeams: RescueTeam[];
  virtualRobots: VirtualRobot[];
  roadSegments: RoadSegment[];
  layers: TwinLayers;
  selected: TwinSelection | null;
  onSelect: (sel: TwinSelection | null) => void;
  selectedCity?: string;
}

const mapX = (x: number) => 400 + x * 8.2;
const mapY = (z: number) => 270 + z * 6.8;

export default function CityTactical2D({
  crisisEvents,
  safeLocations,
  rescueTeams,
  virtualRobots,
  roadSegments,
  layers,
  selected,
  onSelect,
  selectedCity,
}: Props) {
  const [zoom, setZoom] = useState(1);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#F5F2EE]">
      <div className="absolute right-4 top-4 z-10 flex items-center gap-1 rounded-lg border border-[#E5E4E2] bg-white/95 p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
          className="px-2.5 py-1 text-xs font-medium text-[#292522] hover:text-[#8B6F5C]"
        >
          -
        </button>
        <span className="px-2 font-mono text-xs text-[#77716C] tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}
          className="px-2.5 py-1 text-xs font-medium text-[#292522] hover:text-[#8B6F5C]"
        >
          +
        </button>
      </div>

      <svg
        viewBox="0 0 800 540"
        className="h-full w-full cursor-pointer select-none"
        style={{ transform: `scale(${zoom})`, transformOrigin: 'center center', transition: 'transform 160ms ease-out' }}
        onClick={() => onSelect(null)}
      >
        <defs>
          <pattern id="grid2d" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(139,111,92,0.12)" strokeWidth="1" />
          </pattern>
          <radialGradient id="canalGrad" cx="85%" cy="85%" r="55%">
            <stop offset="0%" stopColor="rgba(180,154,134,0.34)" />
            <stop offset="100%" stopColor="rgba(230,224,240,0.45)" />
          </radialGradient>
        </defs>

        <rect width="800" height="540" fill="#F5F2EE" />
        <rect width="800" height="540" fill="url(#grid2d)" />

        {/* East Canal Waterway */}
        <path
          d="M 590 540 L 660 280 Q 690 210 800 185 L 800 540 Z"
          fill="url(#canalGrad)"
          stroke="rgba(139,111,92,0.32)"
          strokeWidth="1.5"
        />

        {/* Road grid */}
        <g stroke="#D9D5CE" strokeWidth="10" strokeLinecap="round">
          <line x1="80" y1={mapY(-18)} x2="720" y2={mapY(-18)} />
          <line x1="80" y1={mapY(0)} x2="720" y2={mapY(0)} />
          <line x1="80" y1={mapY(14)} x2="700" y2={mapY(14)} />
          <line x1={mapX(-20)} y1="40" x2={mapX(-20)} y2="500" />
          <line x1={mapX(0)} y1="40" x2={mapX(0)} y2="500" />
          <line x1={mapX(20)} y1="40" x2={mapX(20)} y2="500" />
        </g>

        {/* Sector labels */}
        <g fill="#77716C" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="600">
          <text x={mapX(-26)} y={mapY(-28)}>Zone W (Sample)</text>
          <text x={mapX(-4)} y={mapY(-30)}>Medical Zone (Sample)</text>
          <text x={mapX(-6)} y={mapY(4)}>{selectedCity ? `${selectedCity} Center (Demo)` : 'Central Zone (Sample)'}</text>
          <text x={mapX(19)} y={mapY(26)}>East Canal (Sample)</text>
          <text x={mapX(-27)} y={mapY(30)}>South Zone (Sample)</text>
        </g>

        {/* City blocks */}
        {layers.buildings && (
          <g fill="#E5E4E2" stroke="#C8C2BA" strokeWidth="1">
            {[
              [-28, -22, 42, 26],
              [-14, -12, 34, 24],
              [10, -12, 44, 28],
              [22, -4, 36, 20],
              [-14, 8, 40, 26],
              [6, 6, 36, 22],
              [-30, 8, 42, 24],
            ].map(([x, z, w, h], idx) => (
              <rect key={idx} x={mapX(x)} y={mapY(z)} width={w} height={h} rx="3" />
            ))}
          </g>
        )}

        {/* Road segments */}
        {layers.roads &&
          roadSegments.map((road) => {
            const color =
              road.status === 'blocked'
                ? '#D9534F'
                : road.status === 'congested'
                  ? '#D69A42'
                  : '#36856A';
            return (
              <g
                key={road.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: 'road', data: road });
                }}
              >
                <line
                  x1={mapX(road.startX)}
                  y1={mapY(road.startZ)}
                  x2={mapX(road.endX)}
                  y2={mapY(road.endZ)}
                  stroke={color}
                  strokeWidth={road.status === 'blocked' ? 6 : 4}
                  strokeDasharray={road.status === 'blocked' ? '8 5' : undefined}
                />
                <text
                  x={(mapX(road.startX) + mapX(road.endX)) / 2}
                  y={(mapY(road.startZ) + mapY(road.endZ)) / 2 - 8}
                  textAnchor="middle"
                  fill={color}
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {road.roadCode}
                </text>
              </g>
            );
          })}

        {/* Crisis zones */}
        {layers.crisis &&
          crisisEvents.map((ev) => {
            const cx = mapX(ev.xCoord);
            const cy = mapY(ev.zCoord);
            const r = Math.max(24, ev.radius * 3.1);
            const col = ev.severity === 'critical' ? '#D9534F' : ev.severity === 'high' ? '#D69A42' : '#8B6F5C';
            const isSel = selected?.kind === 'crisis' && selected.data.id === ev.id;
            return (
              <g
                key={ev.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: 'crisis', data: ev });
                }}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={`${col}24`}
                  stroke={col}
                  strokeWidth={isSel ? 3 : 1.8}
                />
                <circle cx={cx} cy={cy} r={6} fill={col} />
                <text x={cx} y={cy + 18} textAnchor="middle" fill="#292522" fontSize="10" fontWeight="700">
                  {ev.code}
                </text>
              </g>
            );
          })}

        {/* Safe locations */}
        {layers.safeZones &&
          safeLocations.map((loc) => {
            const cx = mapX(loc.xCoord);
            const cy = mapY(loc.zCoord);
            const col =
              loc.locationType === 'hospital'
                ? '#8B6F5C'
                : loc.status === 'unverified'
                  ? '#D69A42'
                  : '#36856A';
            const isSel = selected?.kind === 'location' && selected.data.id === loc.id;
            return (
              <g
                key={loc.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: 'location', data: loc });
                }}
              >
                <rect
                  x={cx - 9}
                  y={cy - 9}
                  width="18"
                  height="18"
                  rx="4"
                  fill="#FFFFFF"
                  stroke={col}
                  strokeWidth={isSel ? 3 : 2}
                />
                <text x={cx} y={cy + 4} textAnchor="middle" fill={col} fontSize="10" fontWeight="700">
                  {loc.locationType === 'hospital' ? 'H' : loc.locationType === 'shelter' ? 'S' : 'A'}
                </text>
                <text x={cx} y={cy - 14} textAnchor="middle" fill="#292522" fontSize="9" fontWeight="600">
                  {loc.code}
                </text>
              </g>
            );
          })}

        {/* Rescue teams */}
        {layers.teams &&
          rescueTeams.map((team) => {
            const cx = mapX(team.xCoord);
            const cy = mapY(team.zCoord);
            const isSel = selected?.kind === 'team' && selected.data.id === team.id;
            return (
              <g
                key={team.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: 'team', data: team });
                }}
              >
                <polygon
                  points={`${cx},${cy - 9} ${cx + 9},${cy + 7} ${cx - 9},${cy + 7}`}
                  fill="#8B6F5C"
                  stroke={isSel ? '#292522' : '#FFFFFF'}
                  strokeWidth={isSel ? 2.5 : 1.5}
                />
                <text x={cx} y={cy + 20} textAnchor="middle" fill="#5A4638" fontSize="9" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                  {team.code}
                </text>
              </g>
            );
          })}

        {/* Virtual robots */}
        {layers.robots &&
          virtualRobots.map((bot) => {
            const cx = mapX(bot.xCoord);
            const cy = mapY(bot.zCoord);
            const isSel = selected?.kind === 'robot' && selected.data.id === bot.id;
            return (
              <g
                key={bot.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: 'robot', data: bot });
                }}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSel ? 9 : 6.5}
                  fill="#6E5C93"
                  stroke="#E6E0F0"
                  strokeWidth={isSel ? 2.5 : 1.5}
                />
                <line
                  x1={cx}
                  y1={cy}
                  x2={mapX(bot.targetX)}
                  y2={mapY(bot.targetZ)}
                  stroke="rgba(110,92,147,0.45)"
                  strokeDasharray="3 3"
                  strokeWidth="1.2"
                />
                <text x={cx} y={cy - 11} textAnchor="middle" fill="#5A4638" fontSize="9" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                  {bot.robotCode}
                </text>
              </g>
            );
          })}
      </svg>

      <div className="pointer-events-none absolute left-4 top-20 text-[11px] font-medium text-[#8B6F5C]">
        2D Tactical Map · Simulated overlay
      </div>
    </div>
  );
}
