import { useMemo } from 'react';
import {
  AlertTriangle,
  LocateFixed,
  ShieldCheck,
  Siren,
  Waves,
} from 'lucide-react';
import {
  BRIDGES,
  CORRIDOR_BOUNDS,
  RIO_POVE_WAYPOINTS,
  SHELTERS,
  STREET_SEGMENTS,
  type BridgePoint,
  type ShelterPoint,
} from '../data/santoDomingoData';
import {
  MOBILE_ALERT_LEVELS,
  isBridgeClosedAtSeverity,
  type MobileAlertSeverity,
  type MobileRoutePlan,
  type VirtualZaracayPoint,
} from '../data/mobileAlertData';
import { METERS_PER_DEGREE } from '../sim/socavonRouting';

interface ZaracayOfflineMap2DProps {
  dark: boolean;
  severity: MobileAlertSeverity;
  riverRiseM: number;
  activePoint: VirtualZaracayPoint;
  route: MobileRoutePlan;
  offlineReady: boolean;
  onSelectPointByLatLon: (lat: number, lon: number) => void;
  onSelectShelter: (shelter: ShelterPoint) => void;
  onSelectBridge: (bridge: BridgePoint) => void;
  onRequestGps: () => void;
}

const VIEW_W = 360;
const VIEW_H = 310;
const PAD = 18;

function project(lat: number, lon: number): { x: number; y: number } {
  const nx = (lon - CORRIDOR_BOUNDS.lonMin) / (CORRIDOR_BOUNDS.lonMax - CORRIDOR_BOUNDS.lonMin);
  const ny = 1 - (lat - CORRIDOR_BOUNDS.latMin) / (CORRIDOR_BOUNDS.latMax - CORRIDOR_BOUNDS.latMin);
  return {
    x: PAD + nx * (VIEW_W - PAD * 2),
    y: PAD + ny * (VIEW_H - PAD * 2),
  };
}

function unproject(x: number, y: number): { lat: number; lon: number } {
  const nx = Math.max(0, Math.min(1, (x - PAD) / (VIEW_W - PAD * 2)));
  const ny = Math.max(0, Math.min(1, (y - PAD) / (VIEW_H - PAD * 2)));
  return {
    lon: CORRIDOR_BOUNDS.lonMin + nx * (CORRIDOR_BOUNDS.lonMax - CORRIDOR_BOUNDS.lonMin),
    lat: CORRIDOR_BOUNDS.latMin + (1 - ny) * (CORRIDOR_BOUNDS.latMax - CORRIDOR_BOUNDS.latMin),
  };
}

export function ZaracayOfflineMap2D({
  dark,
  severity,
  riverRiseM,
  activePoint,
  route,
  offlineReady,
  onSelectPointByLatLon,
  onSelectShelter,
  onSelectBridge,
  onRequestGps,
}: ZaracayOfflineMap2DProps) {
  const level = MOBILE_ALERT_LEVELS[severity];
  const isRedAlert = severity === 'ROJA' || severity === 'NARANJA';

  const riverPath = useMemo(() => {
    return RIO_POVE_WAYPOINTS.map(([lat, lon], i) => {
      const p = project(lat, lon);
      return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');
  }, []);

  const routePath = useMemo(() => {
    return route.waypoints
      .map(([lat, lon], i) => {
        const p = project(lat, lon);
        return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
  }, [route]);

  const floodWidth =
    severity === 'VERDE' ? 11 : severity === 'AMARILLA' ? 20 : severity === 'NARANJA' ? 32 : 44;
  const floodStroke =
    severity === 'VERDE'
      ? 'rgba(14, 116, 144, 0.14)'
      : severity === 'AMARILLA'
        ? 'rgba(217, 119, 6, 0.25)'
        : severity === 'NARANJA'
          ? 'rgba(239, 68, 68, 0.32)'
          : 'rgba(220, 38, 38, 0.44)';

  const badgeTone =
    severity === 'VERDE'
      ? { bg: '#DCFCE7', fg: '#14532D', Icon: ShieldCheck }
      : severity === 'AMARILLA'
        ? { bg: '#FEF3C7', fg: '#78350F', Icon: AlertTriangle }
        : severity === 'NARANJA'
          ? { bg: '#FFEDD5', fg: '#9A3412', Icon: Waves }
          : { bg: '#FEE2E2', fg: '#991B1B', Icon: Siren };

  const StatusIcon = badgeTone.Icon;
  const userPos = project(activePoint.lat, activePoint.lon);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
    const { lat, lon } = unproject(x, y);
    onSelectPointByLatLon(lat, lon);
  };

  return (
    <div
      className={`relative w-full h-[300px] rounded-2xl overflow-hidden border transition-colors ${
        isRedAlert
          ? 'border-rose-500/80 ring-2 ring-rose-500/20'
          : dark
            ? 'border-zinc-800'
            : 'border-black/10'
      } ${dark ? 'bg-[#12161E]' : 'bg-[#EEF3F8]'}`}
    >
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        onClick={handleSvgClick}
        className="w-full h-full cursor-crosshair select-none"
        role="img"
        aria-label="Mapa del Barrio Zaracay, Río Pove y refugios seguros"
      >
        <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill={dark ? '#11161F' : '#F2F5F9'} />

        {/* Safe elevated north and south terraces */}
        <path
          d={`M0,0 L${VIEW_W},0 L${VIEW_W},78 Q220,100 95,126 L0,118 Z`}
          fill={dark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.09)'}
        />
        <path
          d={`M0,${VIEW_H} L${VIEW_W},${VIEW_H} L${VIEW_W},202 Q210,234 0,260 Z`}
          fill={dark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.09)'}
        />

        {/* Street network */}
        {STREET_SEGMENTS.map((street) => {
          const d = street.points
            .map(([lat, lon], idx) => {
              const p = project(lat, lon);
              return `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <path
              key={street.id}
              d={d}
              fill="none"
              stroke={
                street.kind === 'avenida'
                  ? dark
                    ? '#2F3B4D'
                    : '#C5D0DF'
                  : dark
                    ? '#1F2937'
                    : '#DCE4EE'
              }
              strokeWidth={street.kind === 'avenida' ? 2.8 : 1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {/* Flood corridor band */}
        <path
          d={riverPath}
          fill="none"
          stroke={floodStroke}
          strokeWidth={floodWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="transition-all duration-300"
        />

        {/* Río Pove channel — turns vivid red on high/critical alert */}
        <path
          d={riverPath}
          fill="none"
          stroke={severity === 'ROJA' ? '#DC2626' : severity === 'NARANJA' ? '#EF4444' : '#0284C7'}
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={riverPath}
          fill="none"
          stroke={isRedAlert ? 'rgba(254, 202, 202, 0.72)' : 'rgba(186, 230, 253, 0.55)'}
          strokeWidth={1.6}
          strokeDasharray="6 8"
          strokeLinecap="round"
        />

        {/* Evacuation route */}
        {route.exclusions.map((zone) => {
          const center = project(zone.lat, zone.lon);
          const east = project(zone.lat, zone.lon + zone.radiusM / (METERS_PER_DEGREE * Math.cos(zone.lat * Math.PI / 180)));
          const north = project(zone.lat + zone.radiusM / METERS_PER_DEGREE, zone.lon);
          return (
            <ellipse key={zone.id} cx={center.x} cy={center.y}
              rx={east.x - center.x} ry={center.y - north.y}
              fill={zone.severity === 'critico' ? '#DC262640' : '#F59E0B40'}
              stroke={zone.severity === 'critico' ? '#DC2626' : '#D97706'} strokeDasharray="3 2">
              <title>{`Socavón activo · radio simulado ${zone.radiusM.toFixed(1)} m`}</title>
            </ellipse>
          );
        })}
        <path
          d={routePath}
          fill="none"
          stroke="#059669"
          strokeWidth={4}
          strokeDasharray="7 5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Bridges */}
        {BRIDGES.map((bridge) => {
          const pos = project(bridge.lat, bridge.lon);
          const closed = isBridgeClosedAtSeverity(bridge.id, severity);
          return (
            <g
              key={bridge.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              onClick={(ev) => {
                ev.stopPropagation();
                onSelectBridge(bridge);
              }}
              className="cursor-pointer"
            >
              <circle
                r={closed ? 8.5 : 6.5}
                fill={closed ? '#DC2626' : dark ? '#475569' : '#64748B'}
                stroke="#FFFFFF"
                strokeWidth={1.8}
              />
              <text
                y={3}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={closed ? '8.5' : '7.2'}
                fontWeight="700"
              >
                {closed ? '!' : 'P'}
              </text>
            </g>
          );
        })}

        {/* Shelters */}
        {SHELTERS.map((shelter) => {
          const pos = project(shelter.lat, shelter.lon);
          const isTarget = shelter.id === route.shelter?.id;
          return (
            <g
              key={shelter.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              onClick={(ev) => {
                ev.stopPropagation();
                onSelectShelter(shelter);
              }}
              className="cursor-pointer"
            >
              {isTarget && <circle r={14} fill="rgba(5, 150, 105, 0.22)" />}
              <circle
                r={isTarget ? 9 : 6.5}
                fill={isTarget ? '#059669' : '#0F766E'}
                stroke="#FFFFFF"
                strokeWidth={1.8}
              />
              <text y={3} textAnchor="middle" fill="#FFFFFF" fontSize="7.5" fontWeight="700">
                R
              </text>
              {isTarget && (
                <g transform="translate(0, -15)">
                  <rect
                    x={-56}
                    y={-12}
                    width={112}
                    height={15}
                    rx={6}
                    fill={dark ? '#064E3B' : '#FFFFFF'}
                    stroke="#059669"
                    strokeWidth={1}
                  />
                  <text
                    y={-1.5}
                    textAnchor="middle"
                    fill={dark ? '#D1FAE5' : '#065F46'}
                    fontSize="7.5"
                    fontWeight="700"
                  >
                    {shelter.name.length > 20 ? `${shelter.name.slice(0, 19)}…` : shelter.name}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* User marker */}
        <g transform={`translate(${userPos.x}, ${userPos.y})`}>
          <circle
            r={15}
            fill={isRedAlert ? 'rgba(220, 38, 38, 0.25)' : 'rgba(0, 122, 255, 0.22)'}
          />
          <circle r={7.5} fill="#FFFFFF" />
          <circle r={5} fill={isRedAlert ? '#DC2626' : '#007AFF'} />
        </g>

        <text
          x={178}
          y={160}
          fill={isRedAlert ? '#DC2626' : dark ? '#93C5FD' : '#0369A1'}
          fontSize="8.5"
          fontWeight="700"
          transform="rotate(-17 178 160)"
        >
          RÍO POVE
        </text>
      </svg>

      {/* Top-left compact alert badge */}
      <div
        className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full shadow-sm text-[11px] font-semibold"
        style={{ backgroundColor: badgeTone.bg, color: badgeTone.fg }}
      >
        <StatusIcon className="w-3.5 h-3.5 shrink-0" />
        <span>{level.label}</span>
        <span className="opacity-60">·</span>
        <span className="font-mono-tabular">+{riverRiseM.toFixed(1)}m</span>
      </div>

      {/* Top-right compact offline chip */}
      {offlineReady && (
        <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-600 text-white shadow-sm">
          Offline listo
        </div>
      )}

      {/* Bottom-right iOS locate button */}
      <button
        type="button"
        onClick={onRequestGps}
        aria-label="Ubicarme en Barrio Zaracay"
        title="Ubicarme en Barrio Zaracay"
        className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full shadow-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer border ${
          dark
            ? 'bg-zinc-900/95 text-emerald-400 border-zinc-700'
            : 'bg-white/95 text-emerald-600 border-black/10'
        }`}
      >
        <LocateFixed className="w-4 h-4" />
      </button>
    </div>
  );
}
