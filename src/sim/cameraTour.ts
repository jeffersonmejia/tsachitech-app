import { clampCameraAboveGround, clampTargetToCorridor } from './waterSceneMath';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraTourStop {
  id: string;
  label: string;
  subtitle: string;
  pos: [number, number, number];
  target: [number, number, number];
  dwellSec: number;
  travelSec: number;
}

export interface CameraTourPose {
  pos: Vec3Tuple;
  target: Vec3Tuple;
  stopIndex: number;
  stopId: string;
  label: string;
  subtitle: string;
  isDwelling: boolean;
}

/**
 * Curated cinematic auto-tour of Santo Domingo's Barrio Zaracay & Río Pove Digital Twin.
 * Starts directly at the Edificio Municipal (GAD Municipal) and glides seamlessly through
 * every major civic landmark, commercial corridor, bridges, river channel, and safe zone.
 */
export const AUTO_TOUR_STOPS: CameraTourStop[] = [
  {
    id: 'municipio',
    label: 'Edificio Municipal (GAD)',
    subtitle: 'Palacio Municipal, mural del colibrí y Plaza Cívica',
    pos: [-12.65, 5.55, 0.55],
    target: [-9.25, 4.35, -0.88],
    dwellSec: 4.5,
    travelSec: 3.4,
  },
  {
    id: 'zaracay',
    label: 'Parque Zaracay y Paseo de las Banderas',
    subtitle: 'Fuente escalonada con chorros, Monumento a Joaquín Zaracay, Iglesia Matriz y Peatonal 3 de Julio',
    pos: [-10.05, 5.75, -0.35],
    target: [-13.25, 4.05, -0.88],
    dwellSec: 4.5,
    travelSec: 3.6,
  },
  {
    id: 'puente_galapagos',
    label: 'Puente Av. Galápagos, Plaza El Colono y Mirador',
    subtitle: 'Cajón de hormigón sobre Río Pove, Espacio Artesanal El Colono y Plaza del Artista',
    pos: [-4.6, 5.1, 9.6],
    target: [-4.8, 1.85, 3.3],
    dwellSec: 4.6,
    travelSec: 3.6,
  },
  {
    id: 'zaracay_5_ribera',
    label: 'Barrio Zaracay 5 y Sendero Ecológico Río Pove',
    subtitle: 'Pasarela elevada de madera y bambú, viviendas en talud y cancha comunitaria Zaracay 2',
    pos: [-2.2, 5.4, 11.4],
    target: [-1.8, 1.75, 5.1],
    dwellSec: 4.4,
    travelSec: 3.6,
  },
  {
    id: 'av_quito',
    label: 'Corredor Comercial Av. Quito y Supermaxi',
    subtitle: 'Supermaxi Santo Domingo, Fybeca, Comandato, Banco del Pacífico y buses Ejecutrans',
    pos: [-5.6, 7.2, 1.2],
    target: [-2.6, 3.1, -6.2],
    dwellSec: 4.2,
    travelSec: 3.6,
  },
  {
    id: 'estadio_marista',
    label: 'Estadio Obando y Pacheco y U.E. Marista Pío XII',
    subtitle: 'Graderíos rojo y blanco, cancha cubierta abovedada Marista y zona segura sur',
    pos: [5.4, 6.4, 15.2],
    target: [7.8, 2.2, 9.8],
    dwellSec: 4.4,
    travelSec: 3.8,
  },
  {
    id: 'puente_toachi',
    label: 'Puente Av. Río Toachi y Ribera',
    subtitle: 'Puente vehicular, Sendero Ecológico Río Pove y Grand Hotel Santo Domingo',
    pos: [2.4, 6.6, 10.1],
    target: [0.3, 1.85, 0.85],
    dwellSec: 4.5,
    travelSec: 3.8,
  },
  {
    id: 'rio_calazacon',
    label: 'Río Pove y Puente Calazacón',
    subtitle: 'Cauce principal, Barrio Zaracay Sur y Tienda TuTi',
    pos: [12.4, 7.9, 9.6],
    target: [10.6, 2.4, -1.2],
    dwellSec: 4.2,
    travelSec: 4.0,
  },
  {
    id: 'panoramica',
    label: 'Panorámica Barrio Zaracay',
    subtitle: 'Cuenca del Río Pove y refugios seguros en cota alta',
    pos: [0.0, 14.5, 22.2],
    target: [0.0, 1.4, -0.5],
    dwellSec: 4.5,
    travelSec: 4.2,
  },
];

/**
 * Cinematic Cerro Bombolí (-0.24672, -79.19203 | 620 msnm) -> Barrio Zaracay (550 msnm)
 * intro camera poses and 3.2-second cubic fly-over curve (heading 106° ESE).
 */
export const BOMBOLI_FLYOVER_DURATION_SEC = 3.2;

export const BOMBOLI_INTRO_POSE = {
  pos: [-78.5, 20.5, -23.5] as readonly [number, number, number],
  target: [-28.0, 5.5, -8.5] as readonly [number, number, number],
};

export const ZARACAY_LANDING_POSE = {
  pos: [0.0, 14.5, 22.2] as readonly [number, number, number],
  target: [0.0, 1.4, -0.5] as readonly [number, number, number],
};

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Evaluates the 3.2s sweeping fly-over descending from Cerro Bombolí (620 msnm)
 * along azimuth 106.8° ESE over urban Santo Domingo & Av. Quito to the oblique landing angle
 * over Barrio Zaracay (~42° pitch). Pure position/target interpolation for 60 FPS.
 */
export function evaluateBomboliFlyoverPose(rawProgress: number): {
  pos: Vec3Tuple;
  target: Vec3Tuple;
  done: boolean;
} {
  const clamped = Math.max(0, Math.min(1, rawProgress));
  const e = easeInOutCubic(clamped);

  const p0 = BOMBOLI_INTRO_POSE.pos;
  const p2 = ZARACAY_LANDING_POSE.pos;
  // Midpoint control point sweeping across Av. Quito & the Santo Domingo urban plain along 106.8° ESE
  const p1x = -34.0;
  const p1y = 22.5;
  const p1z = 6.5;

  const omt = 1 - e;
  const pos: Vec3Tuple = {
    x: omt * omt * p0[0] + 2 * omt * e * p1x + e * e * p2[0],
    y: omt * omt * p0[1] + 2 * omt * e * p1y + e * e * p2[1],
    z: omt * omt * p0[2] + 2 * omt * e * p1z + e * e * p2[2],
  };

  const t0 = BOMBOLI_INTRO_POSE.target;
  const t2 = ZARACAY_LANDING_POSE.target;
  const target: Vec3Tuple = {
    x: t0[0] + (t2[0] - t0[0]) * e,
    y: t0[1] + (t2[1] - t0[1]) * e,
    z: t0[2] + (t2[2] - t0[2]) * e,
  };

  return { pos, target, done: clamped >= 1 };
}

/**
 * C²-continuous Ken Perlin smootherstep curve (0 velocity & 0 acceleration at both ends)
 * eliminating all abrupt starts, stops, or micro-jitters during camera transitions.
 */
export function smootherstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Pre-validates and clamps a camera preset or tour keyframe against terrain clearance
 * and OrbitControls minimum distance so animations ALWAYS converge cleanly with zero jitter.
 */
export function sanitizeCameraGoal(
  rawPos: readonly [number, number, number],
  rawTarget: readonly [number, number, number],
  sampleGroundY: (x: number, z: number) => number,
  minGroundClearance = 1.25,
  minOrbitDistance = 2.6,
  allowExtendedMetro = false,
): { pos: Vec3Tuple; target: Vec3Tuple } {
  const tGround = sampleGroundY(rawTarget[0], rawTarget[2]);
  const target = clampTargetToCorridor(
    rawTarget[0],
    rawTarget[1],
    rawTarget[2],
    tGround,
    allowExtendedMetro,
  );

  let px = rawPos[0];
  let py = rawPos[1];
  let pz = rawPos[2];

  // Guarantee minimum distance from target so OrbitControls never fights the camera goal
  const dx = px - target.x;
  const dy = py - target.y;
  const dz = pz - target.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < minOrbitDistance) {
    const safeDist = Math.max(dist, 0.001);
    const scale = minOrbitDistance / safeDist;
    px = target.x + dx * scale;
    py = target.y + dy * scale;
    pz = target.z + dz * scale;
  }

  const pGround = sampleGroundY(px, pz);
  py = clampCameraAboveGround(py, pGround, minGroundClearance);

  return {
    pos: { x: px, y: py, z: pz },
    target,
  };
}

/**
 * Interpolates smoothly between two sanitized camera poses using C² smootherstep easing.
 */
export function interpolateCameraPose(
  startPos: Vec3Tuple,
  startTarget: Vec3Tuple,
  goalPos: Vec3Tuple,
  goalTarget: Vec3Tuple,
  rawProgress: number,
): { pos: Vec3Tuple; target: Vec3Tuple; done: boolean } {
  const clamped = Math.max(0, Math.min(1, rawProgress));
  const e = smootherstep(clamped);
  return {
    pos: {
      x: startPos.x + (goalPos.x - startPos.x) * e,
      y: startPos.y + (goalPos.y - startPos.y) * e,
      z: startPos.z + (goalPos.z - startPos.z) * e,
    },
    target: {
      x: startTarget.x + (goalTarget.x - startTarget.x) * e,
      y: startTarget.y + (goalTarget.y - startTarget.y) * e,
      z: startTarget.z + (goalTarget.z - startTarget.z) * e,
    },
    done: clamped >= 1,
  };
}

/**
 * Computes total loop duration of the guided camera tour in seconds.
 */
export function getAutoTourCycleDuration(stops: readonly CameraTourStop[] = AUTO_TOUR_STOPS): number {
  let total = 0;
  for (let i = 0; i < stops.length; i++) {
    total += stops[i].dwellSec + stops[i].travelSec;
  }
  return Math.max(1, total);
}

/**
 * Evaluates exact smooth camera position & look-at target for the Automatic Guided Tour
 * at `elapsedTourSec` (t = 0 begins cleanly at stop 0: Edificio Municipal).
 */
export function evaluateAutoTourPose(
  elapsedTourSec: number,
  stops: readonly CameraTourStop[] = AUTO_TOUR_STOPS,
): CameraTourPose {
  if (stops.length === 0) {
    return {
      pos: { x: 0, y: 14.5, z: 22.5 },
      target: { x: 0, y: 1.3, z: -0.5 },
      stopIndex: 0,
      stopId: 'panoramica',
      label: 'Panorámica',
      subtitle: '',
      isDwelling: true,
    };
  }

  const cycle = getAutoTourCycleDuration(stops);
  let t = ((elapsedTourSec % cycle) + cycle) % cycle;

  for (let i = 0; i < stops.length; i++) {
    const cur = stops[i];
    const next = stops[(i + 1) % stops.length];

    if (t < cur.dwellSec) {
      // Gentle, barely-perceptible cinematic orbit drift during dwell (zero shake!)
      const u = cur.dwellSec > 0 ? t / cur.dwellSec : 0;
      const driftAngle = Math.sin(u * Math.PI) * 0.045;
      const dx = cur.pos[0] - cur.target[0];
      const dz = cur.pos[2] - cur.target[2];
      const cosA = Math.cos(driftAngle);
      const sinA = Math.sin(driftAngle);
      return {
        pos: {
          x: cur.target[0] + dx * cosA - dz * sinA,
          y: cur.pos[1] + Math.sin(u * Math.PI) * 0.14,
          z: cur.target[2] + dx * sinA + dz * cosA,
        },
        target: { x: cur.target[0], y: cur.target[1], z: cur.target[2] },
        stopIndex: i,
        stopId: cur.id,
        label: cur.label,
        subtitle: cur.subtitle,
        isDwelling: true,
      };
    }
    t -= cur.dwellSec;

    if (t < cur.travelSec) {
      const u = cur.travelSec > 0 ? t / cur.travelSec : 1;
      const e = smootherstep(u);
      // Slight gentle arc lift mid-flight so camera clears roofs and trees gracefully
      const arcLift = Math.sin(e * Math.PI) * 1.15;
      const pos: Vec3Tuple = {
        x: cur.pos[0] + (next.pos[0] - cur.pos[0]) * e,
        y: cur.pos[1] + (next.pos[1] - cur.pos[1]) * e + arcLift,
        z: cur.pos[2] + (next.pos[2] - cur.pos[2]) * e,
      };
      const target: Vec3Tuple = {
        x: cur.target[0] + (next.target[0] - cur.target[0]) * e,
        y: cur.target[1] + (next.target[1] - cur.target[1]) * e,
        z: cur.target[2] + (next.target[2] - cur.target[2]) * e,
      };
      const showNext = u > 0.55;
      const activeStop = showNext ? next : cur;
      return {
        pos,
        target,
        stopIndex: showNext ? (i + 1) % stops.length : i,
        stopId: activeStop.id,
        label: activeStop.label,
        subtitle: activeStop.subtitle,
        isDwelling: false,
      };
    }
    t -= cur.travelSec;
  }

  const first = stops[0];
  return {
    pos: { x: first.pos[0], y: first.pos[1], z: first.pos[2] },
    target: { x: first.target[0], y: first.target[1], z: first.target[2] },
    stopIndex: 0,
    stopId: first.id,
    label: first.label,
    subtitle: first.subtitle,
    isDwelling: true,
  };
}
