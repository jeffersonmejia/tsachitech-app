import { ZARACAY_SOCAVONES, type SocavonRecord } from '../data/socavonesAndMaterials.ts';

export interface GeoPoint {
  lat: number;
  lon: number;
}

// Simulation clearance beyond the mapped edge of each sinkhole, in meters.
const CLEARANCE_M = { critico: 40, alto: 25, medio: 15 };
export const METERS_PER_DEGREE = Math.PI * 6371000 / 180;

export interface SocavonExclusion extends GeoPoint {
  id: string;
  radiusM: number;
  severity: SocavonRecord['severity'];
}

export function getSocavonSafetyRadiusM(socavon: SocavonRecord): number {
  return socavon.diameterM / 2 + CLEARANCE_M[socavon.severity];
}

export function getActiveSocavonExclusions(
  repairedIds: readonly string[] = [],
  socavones: readonly SocavonRecord[] = ZARACAY_SOCAVONES,
): SocavonExclusion[] {
  const repaired = new Set(repairedIds);
  return socavones.filter((socavon) => !repaired.has(socavon.id)).map((socavon) => ({
    id: socavon.id,
    lat: socavon.lat,
    lon: socavon.lon,
    radiusM: getSocavonSafetyRadiusM(socavon),
    severity: socavon.severity,
  }));
}

function offsetMeters(point: GeoPoint, center: GeoPoint): [number, number] {
  return [
    (point.lon - center.lon) * METERS_PER_DEGREE * Math.cos(center.lat * Math.PI / 180),
    (point.lat - center.lat) * METERS_PER_DEGREE,
  ];
}

export function isInsideSocavonExclusion(point: GeoPoint, zone: SocavonExclusion): boolean {
  return Math.hypot(...offsetMeters(point, zone)) <= zone.radiusM;
}

// Check the entire segment, including diagonal edges whose endpoints are outside the circle.
// An origin already inside may only move radially outward until it leaves the exclusion.
export function canTraverseSocavonSegment(
  from: GeoPoint,
  to: GeoPoint,
  exclusions: readonly SocavonExclusion[],
): boolean {
  return exclusions.every((zone) => {
    const [x, y] = offsetMeters(from, zone);
    const [endX, endY] = offsetMeters(to, zone);
    const dx = endX - x;
    const dy = endY - y;
    const lengthSquared = dx * dx + dy * dy;
    const dot = x * dx + y * dy;
    const radiusSquared = zone.radiusM * zone.radiusM;
    if (x * x + y * y <= radiusSquared) {
      return dot >= 0 && endX * endX + endY * endY > x * x + y * y;
    }
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -dot / lengthSquared));
    return (x + t * dx) ** 2 + (y + t * dy) ** 2 > radiusSquared;
  });
}
