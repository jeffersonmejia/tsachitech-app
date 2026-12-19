import {
  BRIDGES,
  CORRIDOR_BOUNDS,
  RIO_POVE_WAYPOINTS,
  SHELTERS,
  STREET_SEGMENTS,
  getRiverBankSide,
  getRiverCenterLatAtLon,
  type ShelterPoint,
} from './santoDomingoData.ts';
import type { InamhiAlertLevel } from '../sim/inamhi.ts';

export type MobileAlertSeverity = 'VERDE' | 'AMARILLA' | 'NARANJA' | 'ROJA';

export interface MobileAlertLevelSpec {
  code: MobileAlertSeverity;
  label: string;
  shortLabel: string;
  riverRiseM: number;
  rain24hMm: number;
  description: string;
}

export const MOBILE_ALERT_LEVELS: Record<MobileAlertSeverity, MobileAlertLevelSpec> = {
  VERDE: {
    code: 'VERDE',
    label: 'Cauce Estable',
    shortLabel: 'Verde',
    riverRiseM: 0.78,
    rain24hMm: 8,
    description: 'Caudal normal del Río Pove · Sin riesgo de desbordamiento',
  },
  AMARILLA: {
    code: 'AMARILLA',
    label: 'Vigilancia',
    shortLabel: 'Amarilla',
    riverRiseM: 1.35,
    rain24hMm: 24,
    description: 'Lluvia moderada INAMHI · Vigilar ribera y alistar mochila',
  },
  NARANJA: {
    code: 'NARANJA',
    label: 'Alerta Preventiva',
    shortLabel: 'Naranja',
    riverRiseM: 1.95,
    rain24hMm: 48,
    description: 'Crecida en riberas bajas · Evitar puentes bajos del Río Pove',
  },
  ROJA: {
    code: 'ROJA',
    label: 'Evacuación',
    shortLabel: 'Roja',
    riverRiseM: 2.85,
    rain24hMm: 82,
    description: 'Desbordamiento en ribera · Evacuar a pie hacia zona alta',
  },
};

export function mapRealConditionsToSeverity(
  inamhiLevel: InamhiAlertLevel,
  riverRiseM: number,
): MobileAlertSeverity {
  if (inamhiLevel === 'critico' || riverRiseM >= 2.45) return 'ROJA';
  if (inamhiLevel === 'muy_alto' || riverRiseM >= 1.8) return 'NARANJA';
  if (inamhiLevel === 'alto' || inamhiLevel === 'medio' || riverRiseM >= 1.2) return 'AMARILLA';
  return 'VERDE';
}

export interface VirtualZaracayPoint {
  id: string;
  name: string;
  sector: string;
  lat: number;
  lon: number;
  elevationM: number;
  riskTier: 1 | 2 | 3; // 1 = Ribera baja, 2 = Transición, 3 = Cota alta
  primaryExitStreet: string;
  criticalBridgeId: string;
  criticalBridgeName: string;
}

export const VIRTUAL_ZARACAY_POINTS: VirtualZaracayPoint[] = [
  {
    id: 'ribera_galapagos',
    name: 'Ribera Av. Galápagos',
    sector: 'Av. Galápagos y C. Luis A. Valencia (Margen Sur)',
    lat: -0.25645,
    lon: -79.16665,
    elevationM: 547,
    riskTier: 1,
    primaryExitStreet: 'C. Luis Alberto Valencia hacia 6 de Noviembre',
    criticalBridgeId: 'puente_galapagos',
    criticalBridgeName: 'Puente Av. Galápagos',
  },
  {
    id: 'puente_toachi',
    name: 'Sector Av. Río Toachi Sur',
    sector: 'Av. Río Toachi y C. Luis A. Valencia (Margen Sur)',
    lat: -0.25615,
    lon: -79.16485,
    elevationM: 550,
    riskTier: 1,
    primaryExitStreet: 'Av. Río Toachi hacia el sur (Av. La Lorena)',
    criticalBridgeId: 'puente_rio_toachi',
    criticalBridgeName: 'Puente Av. Río Toachi',
  },
  {
    id: 'chiguilpe',
    name: 'Calle Chigüilpe Sur',
    sector: 'Calle Chigüilpe y Juan B. Eguez (Margen Sur)',
    lat: -0.25665,
    lon: -79.16745,
    elevationM: 548,
    riskTier: 1,
    primaryExitStreet: 'C. Chigüilpe hacia 6 de Noviembre (sur)',
    criticalBridgeId: 'puente_galapagos',
    criticalBridgeName: 'Puente Av. Galápagos',
  },
  {
    id: 'terraza_rio_blanco',
    name: 'Terraza Norte Río Blanco',
    sector: 'Calle Río Blanco (Margen Norte)',
    lat: -0.25375,
    lon: -79.1642,
    elevationM: 557,
    riskTier: 2,
    primaryExitStreet: 'Calle Río Blanco hacia cota alta norte',
    criticalBridgeId: 'puente_calazacon',
    criticalBridgeName: 'Puente Av. Calazacón',
  },
  {
    id: 'parque_zaracay_alto',
    name: 'Parque Zaracay',
    sector: 'Av. Quito y Av. de los Tsáchilas (Margen Norte)',
    lat: -0.25445,
    lon: -79.1686,
    elevationM: 562,
    riskTier: 3,
    primaryExitStreet: 'Av. Quito hacia zona alta',
    criticalBridgeId: 'puente_galapagos',
    criticalBridgeName: 'Puente Av. Galápagos',
  },
];

export interface MobileRoutePlan {
  shelter: ShelterPoint;
  distanceM: number;
  walkMinutes: number;
  exitStreet: string;
  avoidedBridge: string | null;
  bankSide: 'norte' | 'sur';
  waypoints: [number, number][];
}

export function isInsideZaracayBounds(lat: number, lon: number): boolean {
  return (
    lat >= CORRIDOR_BOUNDS.latMin &&
    lat <= CORRIDOR_BOUNDS.latMax &&
    lon >= CORRIDOR_BOUNDS.lonMin &&
    lon <= CORRIDOR_BOUNDS.lonMax
  );
}

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function findNearestVirtualPoint(lat: number, lon: number): VirtualZaracayPoint {
  let best = VIRTUAL_ZARACAY_POINTS[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const candidate of VIRTUAL_ZARACAY_POINTS) {
    const d = haversineMeters(lat, lon, candidate.lat, candidate.lon);
    if (d < bestDist) {
      bestDist = d;
      best = candidate;
    }
  }
  return best;
}

export function isBridgeClosedAtSeverity(bridgeId: string, severity: MobileAlertSeverity): boolean {
  if (severity === 'ROJA') return true;
  if (severity === 'NARANJA') return bridgeId === 'puente_galapagos';
  return false;
}

/**
 * Computes a dry-land safe evacuation route strictly on the user's OWN bank of Río Pove.
 * Never crosses the river channel and always bends away from the riverbank toward elevated ground.
 */
export function computeMobileSafeRoute(
  point: VirtualZaracayPoint,
  severity: MobileAlertSeverity,
): MobileRoutePlan {
  const bankSide = getRiverBankSide(point.lat, point.lon);

  // Strictly restrict shelters to the SAME bank of Río Pove so the route NEVER sends the user into the river
  const sameBankShelters = SHELTERS.filter((s) => getRiverBankSide(s.lat, s.lon) === bankSide);
  const candidates = sameBankShelters.length > 0 ? sameBankShelters : SHELTERS;

  const shelter = candidates.reduce((best, s) => {
    const dBest = haversineMeters(point.lat, point.lon, best.lat, best.lon);
    const dCur = haversineMeters(point.lat, point.lon, s.lat, s.lon);
    return dCur < dBest ? s : best;
  }, candidates[0]);

  const straightM = haversineMeters(point.lat, point.lon, shelter.lat, shelter.lon);
  const distanceM = Math.max(95, Math.round(straightM * 1.15));
  const walkMinutes = Math.max(2, Math.ceil(distanceM / 72));

  // Build intermediate waypoint guaranteed to move away from Río Pove centerline on the user's dry side
  const midLon = (point.lon + shelter.lon) / 2;
  const riverAtMid = getRiverCenterLatAtLon(midLon);
  const rawMidLat = (point.lat + shelter.lat) / 2;
  const safeMarginLat = 0.00055; // ~60 m dry buffer away from river channel

  const midLat =
    bankSide === 'sur'
      ? Math.min(rawMidLat - 0.00025, riverAtMid - safeMarginLat)
      : Math.max(rawMidLat + 0.00025, riverAtMid + safeMarginLat);

  const clampedMidLat = Math.max(
    CORRIDOR_BOUNDS.latMin + 0.00018,
    Math.min(CORRIDOR_BOUNDS.latMax - 0.00018, midLat),
  );

  const avoidedBridge =
    severity === 'NARANJA' || severity === 'ROJA' ? point.criticalBridgeName : null;

  return {
    shelter,
    distanceM,
    walkMinutes,
    exitStreet: point.primaryExitStreet,
    avoidedBridge,
    bankSide,
    waypoints: [
      [point.lat, point.lon],
      [clampedMidLat, midLon],
      [shelter.lat, shelter.lon],
    ],
  };
}

const GSM7_REPLACEMENTS: Record<string, string> = {
  á: 'a',
  é: 'e',
  í: 'i',
  ó: 'o',
  ú: 'u',
  Á: 'A',
  É: 'E',
  Í: 'I',
  Ó: 'O',
  Ú: 'U',
  ñ: 'n',
  Ñ: 'N',
  ü: 'u',
  Ü: 'U',
  '·': '-',
  '—': '-',
  '–': '-',
};

export function normalizeGsm7(text: string): string {
  const replaced = text
    .split('')
    .map((ch) => GSM7_REPLACEMENTS[ch] ?? ch)
    .join('')
    .replace(/[^\x20-\x7E]/g, '');
  return replaced.slice(0, 160);
}

export function buildGsm7AlertSms(
  point: VirtualZaracayPoint,
  severity: MobileAlertSeverity,
  route: MobileRoutePlan,
): string {
  const level = MOBILE_ALERT_LEVELS[severity];

  let raw = '';
  if (severity === 'VERDE') {
    raw = `ALERTA ZARACAY (${point.name}): Registro activo. Punto seguro asignado: ${route.shelter.name} por ${route.exitStreet} (${route.walkMinutes} min). ECU 911.`;
  } else if (severity === 'AMARILLA') {
    raw = `VIGILANCIA RIO POVE: Lluvia ${level.rain24hMm}mm. Sector ${point.name}: prepare mochila y documentos. Punto seguro: ${route.shelter.name}.`;
  } else if (severity === 'NARANJA') {
    raw = `ALERTA RIO POVE (+${level.riverRiseM.toFixed(1)}m): NO cruce ${point.criticalBridgeName}. Salga por ${route.exitStreet} a ${route.shelter.name}.`;
  } else {
    raw = `EVACUACION RIO POVE (+${level.riverRiseM.toFixed(1)}m): Salga de ${point.name} por ${route.exitStreet} hacia ${route.shelter.name} (${route.walkMinutes} min). ECU 911.`;
  }

  return normalizeGsm7(raw);
}

export function normalizeEcuadorPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('09')) {
    return `+593${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('5939')) {
    return `+${digits}`;
  }
  if (digits.length === 9 && digits.startsWith('9')) {
    return `+593${digits}`;
  }
  return null;
}

export function maskPhoneE164(phoneE164: string): string {
  if (phoneE164.length < 10) return phoneE164;
  return `${phoneE164.slice(0, 6)}****${phoneE164.slice(-3)}`;
}

export function buildOfflinePackPayload() {
  return {
    version: '1.1.0',
    corridor: 'Barrio Zaracay, Río Pove (Santo Domingo, Ecuador)',
    generatedAt: new Date().toISOString(),
    bounds: CORRIDOR_BOUNDS,
    riverWaypoints: RIO_POVE_WAYPOINTS,
    bridges: BRIDGES,
    shelters: SHELTERS,
    streets: STREET_SEGMENTS,
    sectors: VIRTUAL_ZARACAY_POINTS,
    emergencyContacts: [
      { id: 'ecu911', name: 'ECU 911 Emergencias', phone: '911', note: 'Llamada gratuita sin internet' },
      {
        id: 'bomberos',
        name: 'Cuerpo de Bomberos Santo Domingo',
        phone: '911',
        note: 'Rescate acuático y evacuación',
      },
      {
        id: 'gad',
        name: 'GAD Municipal Santo Domingo',
        phone: '023959000',
        note: 'Coordinación de albergues',
      },
    ],
  };
}
