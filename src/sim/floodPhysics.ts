import { VehicleKind } from './trafficSim';
import { SimulationConditions } from './inamhi';

export interface HydrodynamicMetrics {
  depthM: number;
  velocityMs: number;
  unitDischargeDv: number; // d * v (m²/s) — primary vehicle/pedestrian hazard metric (Cox/Shand/FEMA)
  dragIndexDv2: number; // d * v² (m³/s²) — hydrodynamic momentum flux for tree uprooting & bridge piers
  dynamicPressureKPa: number; // 0.5 * rho * v² in kPa
}

export interface BridgeHydraulicDamage {
  damage: number; // 0 = intact, 0.01..0.99 = fracturing/tilting, 1 = swept downstream
  status: 'intact' | 'stressed' | 'collapsed';
  dropY: number;
  downstreamShift: number;
  rollRad: number;
  pitchRad: number;
  yawTwistRad: number;
}

export interface TreeHydraulicResponse {
  leanRad: number;
  uprooted: boolean;
}

/**
 * Computes realistic flash-flood channel velocity using Manning's open-channel equation
 * calibrated for Andean piedmont rivers like Río Pove in Santo Domingo (slope ~1.8%, n ~0.040).
 *
 * v = (1 / n) * R^(2/3) * S^(1/2)
 */
export function computeManningVelocityMs(
  depthM: number,
  channelSlope = 0.018,
  manningN = 0.04,
): number {
  if (depthM <= 0.01) return 0;
  const v = (1 / manningN) * Math.pow(depthM, 2 / 3) * Math.sqrt(channelSlope);
  return Math.min(9.5, v);
}

/**
 * Computes full physical hydrodynamic metrics at a given local flood depth & optional river stage boost.
 */
export function computeHydrodynamicMetrics(
  depthM: number,
  riverRiseM = 1.0,
): HydrodynamicMetrics {
  if (depthM <= 0.01) {
    return {
      depthM: 0,
      velocityMs: 0,
      unitDischargeDv: 0,
      dragIndexDv2: 0,
      dynamicPressureKPa: 0,
    };
  }
  // High river stages increase hydraulic energy slope slightly during flash-flood surges
  const surgeFactor = 1 + Math.max(0, riverRiseM - 2.0) * 0.14;
  const velocityMs = computeManningVelocityMs(depthM) * surgeFactor;
  const unitDischargeDv = depthM * velocityMs;
  const dragIndexDv2 = depthM * velocityMs * velocityMs;
  // Water + tropical silt density ~1060 kg/m³ during El Niño sediment flash floods
  const dynamicPressureKPa = (0.5 * 1060 * velocityMs * velocityMs) / 1000;

  return {
    depthM,
    velocityMs,
    unitDischargeDv,
    dragIndexDv2,
    dynamicPressureKPa,
  };
}

/**
 * Evaluates whether a vehicle loses traction/buoyancy and is swept away by flood current.
 * Thresholds grounded in Australian Rainfall & Runoff / Cox et al. (2010) & FEMA stability curves:
 * - Sedan / Taxi: swept when depth >= 0.45 m OR d*v >= 0.60 m²/s
 * - SUV: swept when depth >= 0.65 m OR d*v >= 0.90 m²/s
 * - Urban Bus (heavy 12t Hino/Ejecutrans): resists moderate water, swept at depth >= 1.15 m OR d*v >= 2.20 m²/s
 */
export function isVehicleSweptByFlood(
  kind: VehicleKind,
  depthM: number,
  riverRiseM: number,
  onCollapsedBridge = false,
): { swept: boolean; metrics: HydrodynamicMetrics; buoyancyLift: number } {
  const metrics = computeHydrodynamicMetrics(depthM, riverRiseM);
  if (onCollapsedBridge) {
    return { swept: true, metrics, buoyancyLift: 0.14 };
  }

  let depthThresh = 0.45;
  let dvThresh = 0.6;
  if (kind === 'suv') {
    depthThresh = 0.65;
    dvThresh = 0.9;
  } else if (kind === 'bus') {
    depthThresh = 1.15;
    dvThresh = 2.2;
  }

  const swept = depthM >= depthThresh || metrics.unitDischargeDv >= dvThresh;
  const buoyancyLift = swept ? Math.min(0.18, 0.04 + (depthM - depthThresh * 0.5) * 0.08) : 0;
  return { swept, metrics, buoyancyLift };
}

/**
 * Evaluates gentle elastic bending of rooted riverbank trees under floodwater flow.
 * Mature riparian trees remain firmly rooted (never uprooted or swept away) and exhibit
 * only subtle elastic sway when water reaches their lower trunks.
 */
export function evaluateTreeHydraulicResponse(
  depthM: number,
  riverRiseM: number,
  rootResistance = 1.0,
): TreeHydraulicResponse {
  if (depthM <= 0.12 || riverRiseM < 1.55) {
    return { leanRad: 0, uprooted: false };
  }
  const metrics = computeHydrodynamicMetrics(depthM, riverRiseM);
  const stiffness = 12.0 * Math.max(0.75, rootResistance);
  const ratio = Math.min(1, metrics.dragIndexDv2 / stiffness);

  // Subtle realistic elastic sway only (~10 deg max), never uprooted or carried downstream
  const leanRad = Math.min(0.18, ratio * 0.16);
  return { leanRad, uprooted: false };
}

/**
 * Evaluates structural scour & hydrodynamic deck failure for Río Pove bridges.
 * - Normal & El Niño Moderado (riverRiseM < 3.25 m): bridges remain 100% intact!
 * - Extreme El Niño Fuerte (riverRiseM >= 3.25 m): torrential surge + floating tree debris slams
 *   low-clearance girders, fracturing and sweeping bridge spans downstream progressively!
 */
export function evaluateBridgeHydraulicDamage(
  bridgeId: string,
  riverRiseM: number,
): BridgeHydraulicDamage {
  // Lower bridges fail earlier under extreme surge; tall 4-lane Calazacón viaduct resists longer
  let onsetRiseM = 3.28;
  let fullFailureRiseM = 4.02;
  let maxDrop = 0.62;
  let maxShift = 1.55;
  let maxRoll = 0.24;

  if (bridgeId === 'puente_galapagos') {
    onsetRiseM = 2.95;
    fullFailureRiseM = 3.72;
    maxDrop = 0.54;
    maxShift = 1.35;
    maxRoll = 0.28;
  } else if (bridgeId === 'puente_calazacon') {
    onsetRiseM = 3.72;
    fullFailureRiseM = 4.55;
    maxDrop = 0.42;
    maxShift = 0.95;
    maxRoll = 0.16;
  }

  if (riverRiseM <= onsetRiseM) {
    return {
      damage: 0,
      status: 'intact',
      dropY: 0,
      downstreamShift: 0,
      rollRad: 0,
      pitchRad: 0,
      yawTwistRad: 0,
    };
  }

  const rawT = Math.max(0, Math.min(1, (riverRiseM - onsetRiseM) / (fullFailureRiseM - onsetRiseM)));
  // Smooth progressive structural failure curve
  const damage = rawT * rawT * (3 - 2 * rawT);
  const status: BridgeHydraulicDamage['status'] =
    damage >= 0.55 ? 'collapsed' : 'stressed';

  return {
    damage,
    status,
    dropY: damage * maxDrop,
    downstreamShift: damage * maxShift,
    rollRad: damage * maxRoll,
    pitchRad: damage * 0.14,
    yawTwistRad: damage * 0.19,
  };
}

/**
 * Computes the normalized downstream flow vector (fx, fz) along Río Pove nearest to (wx, wz).
 * Río Pove flows roughly East-Northeast -> West-Southwest across Barrio Zaracay.
 */
export function computeRiverFlowVectorXZ(
  wx: number,
  wz: number,
  riverWorldPts: readonly { x: number; z: number }[],
): { fx: number; fz: number; distToChannel: number } {
  if (riverWorldPts.length < 2) {
    return { fx: -0.94, fz: 0.34, distToChannel: 0 };
  }

  let bestDistSq = Infinity;
  let bestFx = -0.94;
  let bestFz = 0.34;

  for (let i = 0; i < riverWorldPts.length - 1; i++) {
    const a = riverWorldPts[i];
    const b = riverWorldPts[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((wx - a.x) * abx + (wz - a.z) * abz) / lenSq));
    const cx = a.x + abx * t;
    const cz = a.z + abz * t;
    const dSq = (wx - cx) * (wx - cx) + (wz - cz) * (wz - cz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      const len = Math.sqrt(lenSq);
      bestFx = abx / len;
      bestFz = abz / len;
    }
  }

  return { fx: bestFx, fz: bestFz, distToChannel: Math.sqrt(bestDistSq) };
}

/**
 * Progressively ramps simulation hydrometeorological conditions toward a selected scenario
 * (Normal -> El Niño Mod -> El Niño Fuerte) so storms develop naturally over ~4.5 seconds
 * instead of snapping instantaneously.
 */
export function stepProgressiveConditions(
  current: SimulationConditions,
  target: SimulationConditions,
  dtSec: number,
  rampDurationSec = 4.5,
): { next: SimulationConditions; settled: boolean } {
  const safeDt = Math.max(0, Math.min(0.25, dtSec));
  // Rate-limited smooth step per field (max change proportional to typical full-range / rampDurationSec)
  const moveToward = (cur: number, dst: number, maxRatePerSec: number): number => {
    const diff = dst - cur;
    const step = maxRatePerSec * safeDt;
    if (Math.abs(diff) <= step) return dst;
    return cur + Math.sign(diff) * step;
  };

  const scale = 4.5 / Math.max(0.5, rampDurationSec);
  const rain24hMm = moveToward(current.rain24hMm, target.rain24hMm, 18 * scale);
  const soilSaturationPct = moveToward(current.soilSaturationPct, target.soilSaturationPct, 14 * scale);
  const culvertBlockagePct = moveToward(current.culvertBlockagePct, target.culvertBlockagePct, 13 * scale);
  const upstreamInflowPct = moveToward(current.upstreamInflowPct, target.upstreamInflowPct, 16 * scale);

  const settled =
    Math.abs(rain24hMm - target.rain24hMm) < 0.05 &&
    Math.abs(soilSaturationPct - target.soilSaturationPct) < 0.05 &&
    Math.abs(culvertBlockagePct - target.culvertBlockagePct) < 0.05 &&
    Math.abs(upstreamInflowPct - target.upstreamInflowPct) < 0.05;

  return {
    next: {
      scenarioId: target.scenarioId,
      rain24hMm: settled ? target.rain24hMm : rain24hMm,
      hourlyRainfallMm: target.hourlyRainfallMm,
      soilSaturationPct: settled ? target.soilSaturationPct : soilSaturationPct,
      culvertBlockagePct: settled ? target.culvertBlockagePct : culvertBlockagePct,
      upstreamInflowPct: settled ? target.upstreamInflowPct : upstreamInflowPct,
    },
    settled,
  };
}

/**
 * Evaluates effective Río Pove water level (riverRiseM) after hydraulic mitigation from
 * constructed 3D containment works along Barrio Zaracay.
 *
 * - Sin obra (stage 0 / ninguna): full natural overflow.
 * - Hormigón rígido: channels minor rains (< 1.85 m), but cracks/overtops under El Niño
 *   hydrostatic uplift & volcanic-clay scour (>= 1.85 m -> fails to retain surge).
 * - Gaviones PVC (stages 1–3): progressively absorbs basal scour & bypasses storm runoff.
 * - Sistema Integral (stages 4–5 / integral_5_etapas): gabion walls + stormwater bypass
 *   collectors + Waterplaza retention basin keep Río Pove strictly inside its channel
 *   (<= 1.18 m at stage 4, <= 1.05 m at stage 5) with ZERO neighborhood overflow.
 */
export function computeMitigatedRiverRiseM(
  rawRiverRiseM: number,
  containmentStage: number,
  structureMode: string = 'ninguna',
): number {
  const safeRaw = Math.max(0, rawRiverRiseM);

  if (structureMode === 'hormigon_rigido') {
    if (safeRaw >= 1.85) {
      // Rigid concrete wall fractures & is undermined/overtopped under strong El Niño surge
      return Number(safeRaw.toFixed(2));
    }
    return Number(Math.max(0.42, safeRaw - 0.35).toFixed(2));
  }

  if (structureMode === 'integral_5_etapas' || containmentStage >= 5) {
    return Number(Math.min(0.88, Math.max(0.42, safeRaw * 0.30)).toFixed(2));
  }

  if (containmentStage === 4) {
    return Number(Math.min(0.95, Math.max(0.45, safeRaw * 0.34)).toFixed(2));
  }

  if (containmentStage === 3) {
    return Number(Math.max(0.48, safeRaw - 1.35).toFixed(2));
  }

  if (containmentStage === 2 || structureMode === 'gaviones_pvc') {
    return Number(Math.max(0.48, safeRaw - 0.95).toFixed(2));
  }

  if (containmentStage === 1) {
    return Number(Math.max(0.5, safeRaw - 0.55).toFixed(2));
  }

  return Number(safeRaw.toFixed(2));
}

/**
 * Real urban public transit operating schedule in Santo Domingo de los Tsáchilas:
 * Urban buses (Ejecutrans / Rumiñahui / Tsáchila) circulate ONLY from 05:30 to 19:00 (7:00 PM).
 */
export function isSantoDomingoBusOperatingHour(localHour: number): boolean {
  const normalized = ((localHour % 24) + 24) % 24;
  return normalized >= 5.5 && normalized < 19.0;
}

