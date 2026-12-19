export type BusScenarioMode = 'colapso_bus' | 'alerta_1km' | 'frenado_preventivo';

export type BusScenarioPhase =
  | 'idle'
  | 'approaching'
  | 'collapsing'
  | 'fallen_in_hole'
  | 'alert_braking'
  | 'stopped_safe';

export interface SocavonScenarioCorridor {
  socavonId: string;
  socavonName: string;
  streetName: string;
  startLat: number;
  startLon: number;
  holeLat: number;
  holeLon: number;
  /** Optional explicit 3D world start & hole positions for extended metro landmarks (Redondel Sueño de Bolívar) */
  worldStart?: [number, number, number];
  worldHole?: [number, number, number];
  /** Unobstructed 3D camera offset [dx, dy, dz] from scene target (avoiding buildings) */
  camApproachOffset: [number, number, number];
  camCloseOffset: [number, number, number];
}

export interface BusSocavonTelemetry {
  active: boolean;
  mode: BusScenarioMode;
  phase: BusScenarioPhase;
  elapsedSec: number;
  /** 0 = start of visible 3D corridor, 1 = final position */
  progress01: number;
  /** 0 = completely intact road (no sinkhole yet), 0..1 = expanding millimeter by millimeter, 1 = full open crater */
  holeFormation01: number;
  /** True when the sinkhole has freshly collapsed (hide pre-existing cones/barricades) */
  hideBarricades: boolean;
  /** Live bus speed in km/h */
  speedKmh: number;
  /** Live distance to sinkhole in meters (1000 m early alert in alerta_1km, 350 m in frenado_preventivo) */
  distanceToHoleM: number;
  /** True once the full-screen phone alert + loud alarm triggers */
  alertTriggered: boolean;
  /** Current GPS coordinates for 3D bus & Earth radar pin */
  lat: number;
  lon: number;
  /** Brake pedal engagement 0..1 */
  brakeIntensity: number;
  /** Bus pitch angle (rad): rear-axle-anchored nose dive into hollow crater */
  busPitchRad: number;
  /** Bus roll angle (rad) when tipping into collapsed crater */
  busRollRad: number;
  /** Exact vertical center drop (world units) keeping rear axle planted on intact asphalt lip */
  busDropY: number;
  /** Target sinkhole metadata */
  socavonId: string;
  socavonName: string;
  streetName: string;
  startLat: number;
  startLon: number;
  holeLat: number;
  holeLon: number;
  /** Optional explicit 3D world start & hole coordinates for extended metro landmarks */
  worldStart?: [number, number, number];
  worldHole?: [number, number, number];
  /** Visual fraction [0..1] along the 3D approach corridor from start -> hole */
  corridorFrac: number;
  camApproachOffset: [number, number, number];
  camCloseOffset: [number, number, number];
}

/**
 * Exact 3D scenario bus wheelbase in world units (VEHICLE_SCALE * 1.12 * 0.46 = 0.402).
 * Used for millimeter-exact rigid-body rear-axle pivot kinematics when the front wheels fall into the pit:
 *   busDropY = -0.5 * SCENARIO_BUS_WHEELBASE * sin(pitch)
 * guarantees the rear tires stay glued at 0.000 mm on the intact asphalt lip while the front plunges inside the cavity!
 */
export const SCENARIO_BUS_WHEELBASE = 0.402;

export const SOCAVON_SCENARIO_CORRIDORS: Record<string, SocavonScenarioCorridor> = {
  socavon_sueno_bolivar: {
    socavonId: 'socavon_sueno_bolivar',
    socavonName: 'Redondel Sueño de Bolívar · Flota Imbabura',
    streetName: 'Av. Abraham Calazacón · Redondel Sueño de Bolívar',
    startLat: -0.25322,
    startLon: -79.19555,
    holeLat: -0.25352,
    holeLon: -79.19665,
    worldStart: [-55.6, 0.696, 1.52],
    worldHole: [-65.65, 0.696, -0.73],
    // Camera angled from SE over open avenue framing the giant chasm, pouring pipes, Flota Imbabura & Redondel Sueño de Bolívar
    camApproachOffset: [4.8, 4.2, 6.6],
    camCloseOffset: [3.4, 3.1, 4.9],
  },
  socavon_29_de_mayo: {
    socavonId: 'socavon_29_de_mayo',
    socavonName: 'Av. 29 de Mayo y Av. de los Tsáchilas',
    streetName: 'Av. de los Tsáchilas (Parque Zaracay)',
    startLat: -0.25525,
    startLon: -79.16834,
    holeLat: -0.25398,
    holeLon: -79.16838,
    // Camera strictly WEST (-X) over wide-open Parque Zaracay plaza (zero building occlusion)
    camApproachOffset: [-2.25, 2.35, 1.65],
    camCloseOffset: [-1.45, 1.85, 1.05],
  },
  socavon_puente_toachi: {
    socavonId: 'socavon_puente_toachi',
    socavonName: 'Acceso Sur Puente Av. Río Toachi',
    streetName: 'Av. Río Toachi',
    startLat: -0.25712,
    startLon: -79.16475,
    holeLat: -0.25578,
    holeLon: -79.16505,
    camApproachOffset: [-2.4, 2.55, 1.65],
    camCloseOffset: [-1.65, 2.05, 1.15],
  },
  socavon_galapagos_ribera: {
    socavonId: 'socavon_galapagos_ribera',
    socavonName: 'Descarga Ribera Sur · Av. Galápagos',
    streetName: 'Av. Galápagos',
    startLat: -0.25552,
    startLon: -79.16765,
    holeLat: -0.25586,
    holeLon: -79.16652,
    camApproachOffset: [-1.6, 2.55, 2.25],
    camCloseOffset: [-1.1, 2.05, 1.6],
  },
  socavon_3_de_julio: {
    socavonId: 'socavon_3_de_julio',
    socavonName: 'Peatonal 3 de Julio y Calle Tulcán',
    streetName: 'Peatonal 3 de Julio',
    startLat: -0.25525,
    startLon: -79.16958,
    holeLat: -0.25454,
    holeLon: -79.16958,
    // Camera EAST (+X) over open Parque Zaracay
    camApproachOffset: [2.25, 2.45, 1.55],
    camCloseOffset: [1.5, 1.95, 1.05],
  },
  socavon_calazacon_puente: {
    socavonId: 'socavon_calazacon_puente',
    socavonName: 'Acceso Sur Puente Av. Calazacón',
    streetName: 'Av. Abraham Calazacón',
    startLat: -0.25555,
    startLon: -79.16106,
    holeLat: -0.25412,
    holeLon: -79.1611,
    camApproachOffset: [-2.45, 2.55, 1.6],
    camCloseOffset: [-1.6, 2.05, 1.1],
  },
  socavon_valencia_colector: {
    socavonId: 'socavon_valencia_colector',
    socavonName: 'Colector Av. Luis A. Valencia',
    streetName: 'Av. Luis A. Valencia',
    startLat: -0.25638,
    startLon: -79.16465,
    holeLat: -0.25662,
    holeLon: -79.16552,
    camApproachOffset: [1.1, 2.55, 2.35],
    camCloseOffset: [0.85, 2.05, 1.6],
  },
};

export function getSocavonScenarioCorridor(socavonId?: string | null): SocavonScenarioCorridor {
  if (socavonId && SOCAVON_SCENARIO_CORRIDORS[socavonId]) {
    return SOCAVON_SCENARIO_CORRIDORS[socavonId];
  }
  return SOCAVON_SCENARIO_CORRIDORS.socavon_29_de_mayo;
}

export const BUS_SCENARIO_TARGET = {
  socavonId: 'socavon_29_de_mayo',
  socavonName: SOCAVON_SCENARIO_CORRIDORS.socavon_29_de_mayo.socavonName,
  streetName: SOCAVON_SCENARIO_CORRIDORS.socavon_29_de_mayo.streetName,
  startLat: SOCAVON_SCENARIO_CORRIDORS.socavon_29_de_mayo.startLat,
  startLon: SOCAVON_SCENARIO_CORRIDORS.socavon_29_de_mayo.startLon,
  holeLat: SOCAVON_SCENARIO_CORRIDORS.socavon_29_de_mayo.holeLat,
  holeLon: SOCAVON_SCENARIO_CORRIDORS.socavon_29_de_mayo.holeLon,
  cruiseSpeedKmh: 42,
  /** Alert trigger for preventive braking scenario (early warning at 350 m, NOT close to the rim) */
  alertTriggerSec: 1.6,
  /** Full stop reached cleanly */
  fullStopSec: 6.2,
  /** Max scenario duration across all 3 modes */
  maxScenarioSec: 7.4,
} as const;

export const INITIAL_BUS_SCENARIO_TELEMETRY: BusSocavonTelemetry = {
  active: false,
  mode: 'colapso_bus',
  phase: 'idle',
  elapsedSec: 0,
  progress01: 0,
  holeFormation01: 1,
  hideBarricades: false,
  speedKmh: 0,
  distanceToHoleM: 1000,
  alertTriggered: false,
  lat: BUS_SCENARIO_TARGET.startLat,
  lon: BUS_SCENARIO_TARGET.startLon,
  brakeIntensity: 0,
  busPitchRad: 0,
  busRollRad: 0,
  busDropY: 0,
  socavonId: BUS_SCENARIO_TARGET.socavonId,
  socavonName: BUS_SCENARIO_TARGET.socavonName,
  streetName: BUS_SCENARIO_TARGET.streetName,
  startLat: BUS_SCENARIO_TARGET.startLat,
  startLon: BUS_SCENARIO_TARGET.startLon,
  holeLat: BUS_SCENARIO_TARGET.holeLat,
  holeLon: BUS_SCENARIO_TARGET.holeLon,
  worldStart: undefined,
  worldHole: undefined,
  corridorFrac: 0,
  camApproachOffset: SOCAVON_SCENARIO_CORRIDORS.socavon_29_de_mayo.camApproachOffset,
  camCloseOffset: SOCAVON_SCENARIO_CORRIDORS.socavon_29_de_mayo.camCloseOffset,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(u: number): number {
  const x = clamp01(u);
  return 1 - Math.pow(1 - x, 3);
}

/**
 * Pure deterministic rigid-body evaluator for all 3 Bus-vs-Socavón scenarios:
 *
 * 1. `colapso_bus` (Escenario 1 — Colapso milimétrico al paso exacto del bus):
 *    - 0.00 .. 2.40 s: Calzada 100% intacta (holeFormation01 = 0). El bus avanza a velocidad constante
 *                      hasta que el eje delantero pisa el borde exacto de la losa socavada.
 *    - 2.40 .. 3.05 s: El peso del eje delantero sobre la cavidad subterránea inicia microfracturas
 *                      milímetro a milímetro (holeFormation01: 0 -> 0.36) y un hundimiento incipiente.
 *    - 3.05 .. 4.35 s: La losa cede por completo (holeFormation01: 0.36 -> 1.00) justo bajo las ruedas
 *                      delanteras. Cinemática de cuerpo rígido pivotada en el eje trasero:
 *                      el eje trasero queda apoyado a 0.000 mm sobre el borde intacto mientras la nariz
 *                      cae por gravedad dentro del cráter con rebote amortiguado al tocar fondo.
 *    - >= 4.35 s:      Bus detenido e inclinado de nariz dentro del socavón recién formado + ECU 911.
 *
 * 2. `alerta_1km` (Escenario 2 — Alerta temprana a 1 km):
 *    - Socavón abierto (holeFormation01 = 1). Avisa a 1000 m exactos -> parada holgada a 42 m.
 *
 * 3. `frenado_preventivo` (Escenario 3 — Frenado preventivo a 350 m):
 *    - Socavón abierto (holeFormation01 = 1). Avisa temprano a 350 m -> parada segura a 18.5 m.
 */
export function evaluateBusSocavonScenario(
  elapsedSec: number,
  mode: BusScenarioMode = 'frenado_preventivo',
  socavonId?: string | null,
): BusSocavonTelemetry {
  const t = Math.max(0, elapsedSec);
  const cor = getSocavonScenarioCorridor(socavonId);

  let phase: BusScenarioPhase = 'approaching';
  let corridorFrac = 0;
  let progress01 = 0;
  let holeFormation01 = 1;
  let hideBarricades = false;
  let speedKmh = 42;
  let distanceToHoleM = 120;
  let alertTriggered = false;
  let brakeIntensity = 0;
  let busPitchRad = 0;
  let busRollRad = 0;
  let busDropY = 0;

  if (mode === 'colapso_bus') {
    hideBarricades = true;
    // 6-stage millimeter-calibrated timeline synchronized to heavy 3-axle coach crossing undermined void
    const wheelHitEdgeSec = 2.35; // Front steer tires cross south lip of undermined asphalt
    const slabFailSec = 2.95; // Spiderweb cracks widen & crust begins to sag under front axle load
    const shearBreakSec = 3.45; // Catastrophic asphalt shear failure right beneath front wheels
    const waterImpactSec = 4.2; // Nose plunges deep into churning muddy subterranean water & rubble
    const settleEndSec = 4.88; // Damped 14-ton chassis & suspension rebound settles to final rest
    const edgeFrac = 0.845; // Front axle reaches south crater edge
    const crackFrac = 0.905; // Front axle loads center of undermined pavement slab
    const shearFrac = 0.946; // Front wheels slip cleanly past torn black asphalt lip
    const finalFrac = 0.976; // Nose submerged in churning pit water, rear tandem planted at 0.000 mm on lip
    const maxPitchRad = 0.72; // ~41.3° realistic steep nose plunge matching real Flota Imbabura collapse
    const maxRollRad = -0.106; // Left-front tire drops slightly deeper against jagged broken asphalt edge

    if (t < wheelHitEdgeSec) {
      // Stage 1A: 100% intact wet asphalt — zero sinkhole visible yet
      const u = clamp01(t / wheelHitEdgeSec);
      corridorFrac = u * edgeFrac;
      progress01 = clamp01(corridorFrac / finalFrac);
      holeFormation01 = 0;
      speedKmh = 42;
      distanceToHoleM = Number(((1 - u) * 72 + 2.5).toFixed(1));
      phase = 'approaching';
      alertTriggered = false;
      brakeIntensity = 0;
      busPitchRad = 0;
      busRollRad = 0;
      busDropY = 0;
    } else if (t < slabFailSec) {
      // Stage 1B: Front axle rolls onto undermined slab -> millimeter spiderweb cracking + braking nose-dip
      const u = clamp01((t - wheelHitEdgeSec) / (slabFailSec - wheelHitEdgeSec));
      corridorFrac = edgeFrac + u * (crackFrac - edgeFrac);
      progress01 = clamp01(corridorFrac / finalFrac);
      holeFormation01 = Number((Math.pow(u, 1.3) * 0.3).toFixed(4));
      speedKmh = Number((42 - u * 8).toFixed(1));
      distanceToHoleM = 0;
      phase = 'collapsing';
      alertTriggered = u >= 0.4; // Alert fires the instant road subsidence sensors detect slab fracture
      brakeIntensity = Number((u * 0.88).toFixed(2));
      // Progressive front suspension dip + micro-sag under front steer tires
      busPitchRad = Number((Math.pow(u, 1.5) * 0.085).toFixed(4));
      busRollRad = Number((Math.pow(u, 1.5) * -0.02).toFixed(4));
      busDropY = Number((-0.5 * SCENARIO_BUS_WHEELBASE * Math.sin(busPitchRad)).toFixed(4));
    } else if (t < shearBreakSec) {
      // Stage 1C: Catastrophic asphalt shear failure right beneath front tires -> rapid angular drop
      const u = clamp01((t - slabFailSec) / (shearBreakSec - slabFailSec));
      const shearCurve = u * u * (3 - 2 * u);
      corridorFrac = crackFrac + easeOutCubic(u) * (shearFrac - crackFrac);
      progress01 = clamp01(corridorFrac / finalFrac);
      holeFormation01 = Number((0.3 + Math.pow(u, 0.82) * 0.54).toFixed(4));
      speedKmh = Number((34 - u * 18).toFixed(1));
      distanceToHoleM = 0;
      phase = 'collapsing';
      alertTriggered = true;
      brakeIntensity = 1.0;

      busPitchRad = Number((0.085 + shearCurve * (0.34 - 0.085)).toFixed(4));
      busRollRad = Number((-0.02 + shearCurve * (-0.068 + 0.02)).toFixed(4));
      busDropY = Number(
        (-0.5 * SCENARIO_BUS_WHEELBASE * Math.sin(busPitchRad) - shearCurve * 0.008).toFixed(4),
      );
    } else if (t < waterImpactSec) {
      // Stage 1D: Gravity-accelerated nose plunge into deep water-filled crater (rear tandem pivoting on rim)
      const u = clamp01((t - shearBreakSec) / (waterImpactSec - shearBreakSec));
      const gravityU = u * (0.45 + 0.55 * u); // Smooth initial angular velocity + downward gravity acceleration
      corridorFrac = shearFrac + easeOutCubic(u) * (finalFrac - shearFrac);
      progress01 = clamp01(corridorFrac / finalFrac);
      holeFormation01 = Number((0.84 + Math.pow(u, 0.65) * 0.16).toFixed(4));
      speedKmh = Number((16 * Math.pow(1 - u, 1.85)).toFixed(1));
      distanceToHoleM = 0;
      phase = 'collapsing';
      alertTriggered = true;
      brakeIntensity = 1.0;

      busPitchRad = Number((0.34 + gravityU * (maxPitchRad - 0.34)).toFixed(4));
      busRollRad = Number((-0.068 + gravityU * (maxRollRad + 0.068)).toFixed(4));
      busDropY = Number(
        (
          -0.5 * SCENARIO_BUS_WHEELBASE * Math.sin(busPitchRad) -
          (0.008 + gravityU * 0.01)
        ).toFixed(4),
      );
    } else if (t < settleEndSec) {
      // Stage 1E: Heavy 14-ton water & rubble impact with realistic damped harmonic chassis rebound
      const u = clamp01((t - waterImpactSec) / (settleEndSec - waterImpactSec));
      const dampedBounce = Math.sin(u * Math.PI * 2.5) * Math.exp(-3.8 * u);
      corridorFrac = finalFrac;
      progress01 = 1;
      holeFormation01 = 1;
      speedKmh = 0;
      distanceToHoleM = 0;
      phase = 'collapsing';
      alertTriggered = true;
      brakeIntensity = 0.92;

      busPitchRad = Number((maxPitchRad - dampedBounce * 0.056).toFixed(4));
      busRollRad = Number((maxRollRad + dampedBounce * 0.022).toFixed(4));
      busDropY = Number(
        (-0.5 * SCENARIO_BUS_WHEELBASE * Math.sin(busPitchRad) - 0.018).toFixed(4),
      );
    } else {
      // Stage 1F: Final settled resting state — rear tandem axles glued to asphalt lip, nose submerged in muddy water
      corridorFrac = finalFrac;
      progress01 = 1;
      holeFormation01 = 1;
      speedKmh = 0;
      distanceToHoleM = 0;
      phase = 'fallen_in_hole';
      alertTriggered = true;
      brakeIntensity = 0.85;
      busPitchRad = maxPitchRad;
      busRollRad = maxRollRad;
      busDropY = Number(
        (-0.5 * SCENARIO_BUS_WHEELBASE * Math.sin(maxPitchRad) - 0.018).toFixed(4),
      );
    }
  } else if (mode === 'alerta_1km') {
    // SCENARIO 2: Sinkhole ALREADY open + Early 1.0 km alert with realistic reaction time & progressive braking
    // Bus does NOT stop abruptly — decelerates smoothly and halts with wide open-asphalt clearance far from the rim!
    const isSueno = cor.socavonId === 'socavon_sueno_bolivar';
    holeFormation01 = 1;
    hideBarricades = false;
    const alertSec = 1.0;
    const reactionEndSec = 1.72; // 0.72 s driver perception-reaction + initial brake pedal touch (no instant stop!)
    const stopSec = 6.05; // 4.33 s smooth progressive hydraulic deceleration
    const alertFrac = isSueno ? 0.1 : 0.14;
    const reactionFrac = isSueno ? 0.185 : 0.235;
    const stopFrac = isSueno ? 0.44 : 0.56; // Leaves ~3.3 world units (~54 m) of open intact asphalt before giant Bolívar crater
    const finalSafeM = isSueno ? 54.0 : 42.0;
    const cruiseKmh = 52;
    const reactionEndKmh = 46.5;

    if (t < alertSec) {
      const u = clamp01(t / alertSec);
      corridorFrac = u * alertFrac;
      progress01 = clamp01(corridorFrac / stopFrac);
      speedKmh = cruiseKmh;
      distanceToHoleM = Number((1140 - u * 140).toFixed(0));
      phase = 'approaching';
      alertTriggered = false;
      brakeIntensity = 0;
    } else if (t < reactionEndSec) {
      // Driver hears early 1 km alert, lifts throttle and begins applying hydraulic brakes progressively
      const u = clamp01((t - alertSec) / (reactionEndSec - alertSec));
      const smoothU = u * u * (3 - 2 * u);
      corridorFrac = alertFrac + u * (reactionFrac - alertFrac);
      progress01 = clamp01(corridorFrac / stopFrac);
      speedKmh = Number((cruiseKmh - smoothU * (cruiseKmh - reactionEndKmh)).toFixed(1));
      distanceToHoleM = Number((1000 - u * 155).toFixed(1));
      phase = 'alert_braking';
      alertTriggered = true;
      brakeIntensity = Number((0.15 + smoothU * 0.45).toFixed(2));
      busPitchRad = Number((smoothU * 0.022).toFixed(4));
    } else if (t < stopSec) {
      // Smooth progressive deceleration with ample stopping distance (comfortable, non-abrupt halt)
      const u = clamp01((t - reactionEndSec) / (stopSec - reactionEndSec));
      const decelEase = 1 - Math.pow(1 - u, 2.15);
      corridorFrac = reactionFrac + decelEase * (stopFrac - reactionFrac);
      progress01 = clamp01(corridorFrac / stopFrac);
      speedKmh = Number((reactionEndKmh * Math.pow(1 - u, 1.15)).toFixed(1));
      distanceToHoleM = Number((845 - decelEase * (845 - finalSafeM)).toFixed(1));
      phase = 'alert_braking';
      alertTriggered = true;
      brakeIntensity = Number((0.6 + Math.sin(u * Math.PI) * 0.24).toFixed(2));
      busPitchRad = Number((0.022 + Math.sin(u * Math.PI) * 0.014 * (1 - u * 0.35)).toFixed(4));
    } else {
      corridorFrac = stopFrac;
      progress01 = 1;
      speedKmh = 0;
      distanceToHoleM = finalSafeM;
      phase = 'stopped_safe';
      alertTriggered = true;
      brakeIntensity = 0.55;
      busPitchRad = 0;
    }
  } else {
    // SCENARIO 3: Preventive early alert at 350 m (NOT dangerously close to the lip!) -> safe stop well before crater
    const isSueno = cor.socavonId === 'socavon_sueno_bolivar';
    holeFormation01 = 1;
    hideBarricades = false;
    const alertSec = BUS_SCENARIO_TARGET.alertTriggerSec;
    const reactionSec = 0.25;
    const stopSec = BUS_SCENARIO_TARGET.fullStopSec;
    const stopFrac = isSueno ? 0.56 : 0.7;
    const cruiseKmh = 46;

    if (t < alertSec) {
      const u = clamp01(t / alertSec);
      corridorFrac = u * 0.24;
      progress01 = clamp01(corridorFrac / stopFrac);
      speedKmh = cruiseKmh;
      distanceToHoleM = Number((480 - u * 130).toFixed(0));
      phase = 'approaching';
      alertTriggered = false;
      brakeIntensity = 0;
    } else if (t < alertSec + reactionSec) {
      const u = clamp01((t - alertSec) / reactionSec);
      corridorFrac = 0.24 + u * 0.05;
      progress01 = clamp01(corridorFrac / stopFrac);
      speedKmh = cruiseKmh;
      distanceToHoleM = Number((350 - u * 22).toFixed(1));
      phase = 'alert_braking';
      alertTriggered = true;
      brakeIntensity = 0.55;
      busPitchRad = 0.025;
    } else if (t < stopSec) {
      const u = clamp01((t - (alertSec + reactionSec)) / (stopSec - (alertSec + reactionSec)));
      const decelEase = 1 - Math.pow(1 - u, 2);
      corridorFrac = 0.29 + decelEase * (stopFrac - 0.29);
      progress01 = clamp01(corridorFrac / stopFrac);
      speedKmh = Number((cruiseKmh * (1 - u)).toFixed(1));
      distanceToHoleM = Number((328 - decelEase * (328 - 18.5)).toFixed(1));
      phase = 'alert_braking';
      alertTriggered = true;
      brakeIntensity = 1.0;
      busPitchRad = 0.048 * (1 - u * 0.4);
    } else {
      corridorFrac = stopFrac;
      progress01 = 1;
      speedKmh = 0;
      distanceToHoleM = 18.5;
      phase = 'stopped_safe';
      alertTriggered = true;
      brakeIntensity = 0.75;
    }
  }

  const lat = cor.startLat + (cor.holeLat - cor.startLat) * corridorFrac;
  const lon = cor.startLon + (cor.holeLon - cor.startLon) * corridorFrac;

  return {
    active: true,
    mode,
    phase,
    elapsedSec: Number(t.toFixed(2)),
    progress01: Number(progress01.toFixed(4)),
    holeFormation01: Number(holeFormation01.toFixed(4)),
    hideBarricades,
    speedKmh,
    distanceToHoleM,
    alertTriggered,
    lat,
    lon,
    brakeIntensity,
    busPitchRad,
    busRollRad,
    busDropY,
    socavonId: cor.socavonId,
    socavonName: cor.socavonName,
    streetName: cor.streetName,
    startLat: cor.startLat,
    startLon: cor.startLon,
    holeLat: cor.holeLat,
    holeLon: cor.holeLon,
    worldStart: cor.worldStart,
    worldHole: cor.worldHole,
    corridorFrac,
    camApproachOffset: cor.camApproachOffset,
    camCloseOffset: cor.camCloseOffset,
  };
}
