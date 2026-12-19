export type VehicleKind = 'taxi' | 'bus' | 'suv' | 'sedan';
export type TrafficLightColor = 'green' | 'yellow' | 'red';
export type TrafficRoadAxis = 'ew' | 'ns';

export interface TrafficSignalIntersection {
  id: string;
  x: number;
  z: number;
  phaseOffsetSec: number;
}

export interface TrafficRoadPath {
  id: string;
  length: number;
  isBridge: boolean;
  axis?: TrafficRoadAxis;
  sample: (t: number) => { x: number; z: number; tx: number; tz: number };
}

export interface TrafficVehicleState {
  id: number;
  roadIdx: number;
  t: number; // 0..1 normalized position along road
  dir: 1 | -1; // lane direction
  maxSpeedWorld: number; // world units / sec
  currentSpeedWorld: number; // smoothed world units / sec
  laneOffset: number; // lateral right-hand offset in world units
  halfLength: number; // half bounding length in world units
  halfWidth: number; // half bounding width in world units
  kind: VehicleKind;
  bodyHex: number;
  isBridge: boolean;
  // Computed world pose updated every tick
  x: number;
  z: number;
  yaw: number;
  wheelAngle: number;
  braking: boolean;
  floodStopped: boolean;
  signalStopped: boolean;
}

export interface TrafficInitConfig {
  id: number;
  roadIdx: number;
  dir: 1 | -1;
  slotIndexInLane: number;
  totalInLane: number;
  kind: VehicleKind;
  bodyHex: number;
  isBridge: boolean;
}

export const SIGNAL_CYCLE_SEC = 18.0;
const LANE_SEPARATION = 0.22; // Clear physical separation between opposing lanes
const MIN_BUMPER_GAP = 0.56; // Minimum safe space between bumpers in the same lane
const INTERSECTION_LOOKAHEAD = 1.15; // Forward yield distance at cross-streets
const STOP_LINE_OFFSET = 0.65; // Stop cleanly BEFORE the zebra crosswalk

/**
 * Deterministic traffic light phase controller for EW (Av. Quito) vs NS (Av. Tsáchilas / Río Toachi) axes.
 * 18s cycle: 7s green + 2s yellow for EW, then 7s green + 2s yellow for NS.
 */
export function evaluateSignalState(
  elapsedSec: number,
  phaseOffsetSec = 0,
): { ew: TrafficLightColor; ns: TrafficLightColor } {
  const cycleT = (((elapsedSec + phaseOffsetSec) % SIGNAL_CYCLE_SEC) + SIGNAL_CYCLE_SEC) % SIGNAL_CYCLE_SEC;
  if (cycleT < 7.0) return { ew: 'green', ns: 'red' };
  if (cycleT < 9.0) return { ew: 'yellow', ns: 'red' };
  if (cycleT < 16.0) return { ew: 'red', ns: 'green' };
  return { ew: 'red', ns: 'yellow' };
}

export function createTrafficVehicles(
  configs: TrafficInitConfig[],
  roads: TrafficRoadPath[],
): TrafficVehicleState[] {
  return configs.map((cfg) => {
    const isBus = cfg.kind === 'bus';
    const isSuv = cfg.kind === 'suv';
    const halfLength = isBus ? 0.34 : isSuv ? 0.23 : 0.21;
    const halfWidth = isBus ? 0.12 : 0.105;
    const maxSpeedWorld = isBus ? 1.38 : isSuv ? 1.56 : 1.72;

    // Evenly distribute vehicles along their lane so they start well-spaced and never spawn colliding
    const spacing = 1 / Math.max(1, cfg.totalInLane);
    const baseT = ((cfg.slotIndexInLane + 0.32) * spacing) % 1;
    const road = roads[cfg.roadIdx];
    const pose = evaluatePoseOnRoad(road, baseT, cfg.dir, cfg.dir * LANE_SEPARATION);

    return {
      id: cfg.id,
      roadIdx: cfg.roadIdx,
      t: baseT,
      dir: cfg.dir,
      maxSpeedWorld,
      currentSpeedWorld: maxSpeedWorld * 0.8,
      laneOffset: cfg.dir * LANE_SEPARATION,
      halfLength,
      halfWidth,
      kind: cfg.kind,
      bodyHex: cfg.bodyHex,
      isBridge: cfg.isBridge,
      x: pose.x,
      z: pose.z,
      yaw: pose.yaw,
      wheelAngle: 0,
      braking: false,
      floodStopped: false,
      signalStopped: false,
    };
  });
}

function evaluatePoseOnRoad(
  road: TrafficRoadPath,
  t: number,
  dir: 1 | -1,
  laneOffset: number,
): { x: number; z: number; fx: number; fz: number; yaw: number } {
  const clampedT = ((t % 1) + 1) % 1;
  const s = road.sample(clampedT);
  const tLen = Math.hypot(s.tx, s.tz) || 1;
  const ntx = s.tx / tLen;
  const ntz = s.tz / tLen;

  // Right-hand side perpendicular normal
  const latX = -ntz;
  const latZ = ntx;

  const fx = ntx * dir;
  const fz = ntz * dir;

  return {
    x: s.x + latX * laneOffset,
    z: s.z + latZ * laneOffset,
    fx,
    fz,
    yaw: Math.atan2(fx, fz),
  };
}

/**
 * Steps all traffic vehicles with strict collision avoidance and real traffic-light obeying:
 * 1) Opposing lanes are physically separated by +/- 0.22 units.
 * 2) Vehicles smoothly brake and wait behind the crosswalk stop line whenever their axis has RED or YELLOW.
 * 3) Same-lane car-following maintains >= MIN_BUMPER_GAP between bumpers (forming realistic queues at red lights).
 * 4) 2D cross-street intersection yielding prevents cross-traffic collisions without deadlock.
 * 5) Vehicles smoothly brake to a halt before flooded non-bridge road sections.
 */
export function stepTrafficVehicles(
  vehicles: TrafficVehicleState[],
  roads: TrafficRoadPath[],
  dtSec: number,
  sampleFloodDepthAt: (x: number, z: number) => number,
  signals: readonly TrafficSignalIntersection[] = [],
  elapsedSec = 0,
  busesActive = true,
): void {
  const dt = Math.min(0.12, Math.max(0.001, dtSec));

  // Snapshot current poses so every vehicle evaluates against a consistent frame
  const poses = vehicles.map((v) =>
    evaluatePoseOnRoad(roads[v.roadIdx], v.t, v.dir, v.laneOffset),
  );

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (!busesActive && v.kind === 'bus') continue;
    const road = roads[v.roadIdx];
    const roadLen = Math.max(1.0, road.length);
    const myPose = poses[i];
    const roadAxis: TrafficRoadAxis =
      road.axis ?? (Math.abs(myPose.fx) >= Math.abs(myPose.fz) ? 'ew' : 'ns');

    let targetSpeed = v.maxSpeedWorld;
    let shouldBrake = false;
    let isFloodBlocked = false;
    let isSignalBlocked = false;

    // 1. Check road ahead for deep floodwater (non-bridge sections only)
    if (!v.isBridge) {
      const lookAheadT = ((v.t + (v.dir * 0.75) / roadLen) % 1 + 1) % 1;
      const aheadPose = evaluatePoseOnRoad(road, lookAheadT, v.dir, v.laneOffset);
      const curDepth = sampleFloodDepthAt(myPose.x, myPose.z);
      const aheadDepth = sampleFloodDepthAt(aheadPose.x, aheadPose.z);
      if (curDepth > 0.36 || aheadDepth > 0.36) {
        targetSpeed = 0;
        shouldBrake = true;
        isFloodBlocked = true;
      }
    }

    // 1b. Traffic light stop-line obedience: brake smoothly and WAIT behind zebra crosswalk on red/yellow
    if (targetSpeed > 0.01 && signals.length > 0) {
      for (let sIdx = 0; sIdx < signals.length; sIdx++) {
        const sig = signals[sIdx];
        const dx = sig.x - myPose.x;
        const dz = sig.z - myPose.z;
        const forwardDist = dx * myPose.fx + dz * myPose.fz;
        const lateralDist = Math.abs(-dx * myPose.fz + dz * myPose.fx);

        if (lateralDist > 0.96) continue;

        const stopLineDist = forwardDist - STOP_LINE_OFFSET - v.halfLength;
        // Only stop if our front bumper has NOT crossed the stop line yet (vehicles already inside clear smoothly)
        if (stopLineDist > -0.04 && stopLineDist < 2.05) {
          const state = evaluateSignalState(elapsedSec, sig.phaseOffsetSec);
          const myLight = roadAxis === 'ew' ? state.ew : state.ns;
          if (myLight === 'red' || (myLight === 'yellow' && stopLineDist > 0.2)) {
            if (stopLineDist < 0.48) {
              targetSpeed = 0;
              shouldBrake = true;
              isSignalBlocked = true;
            } else {
              const slowFactor = Math.max(0.06, (stopLineDist - 0.38) / 1.55);
              targetSpeed = Math.min(targetSpeed, v.maxSpeedWorld * slowFactor);
              shouldBrake = true;
              isSignalBlocked = true;
            }
          }
        }
      }
    }

    // 2. Same-lane car-following headway check
    for (let j = 0; j < vehicles.length; j++) {
      if (i === j) continue;
      const other = vehicles[j];
      if (!busesActive && other.kind === 'bus') continue;
      if (other.roadIdx === v.roadIdx && other.dir === v.dir) {
        // Forward wrapped parametric distance in [0, 1)
        const deltaT =
          v.dir === 1
            ? (other.t - v.t + 1) % 1
            : (v.t - other.t + 1) % 1;
        const centerDistWorld = deltaT * roadLen;
        const bumperGap = centerDistWorld - v.halfLength - other.halfLength;
        if (bumperGap < MIN_BUMPER_GAP) {
          targetSpeed = 0;
          shouldBrake = true;
        } else if (bumperGap < MIN_BUMPER_GAP * 2.4) {
          const factor = (bumperGap - MIN_BUMPER_GAP) / (MIN_BUMPER_GAP * 1.4);
          targetSpeed = Math.min(targetSpeed, v.maxSpeedWorld * Math.max(0.15, factor));
          shouldBrake = true;
        }
      }
    }

    // 3. 2D cross-street intersection collision avoidance (skip same-road vehicles:
    // same-lane following is handled above and opposing lanes are physically separated by 2*LANE_SEPARATION)
    if (targetSpeed > 0.01) {
      for (let j = 0; j < vehicles.length; j++) {
        if (i === j) continue;
        const other = vehicles[j];
        if (!busesActive && other.kind === 'bus') continue;
        if (other.roadIdx === v.roadIdx) continue;
        const otherPose = poses[j];

        const dx = otherPose.x - myPose.x;
        const dz = otherPose.z - myPose.z;
        const dist = Math.hypot(dx, dz);
        const safeEnvelope = v.halfLength + other.halfLength + 0.52;
        if (dist > INTERSECTION_LOOKAHEAD + other.halfLength) continue;

        // Project relative vector into my forward/lateral frame
        const forwardProj = dx * myPose.fx + dz * myPose.fz;
        const lateralProj = Math.abs(-dx * myPose.fz + dz * myPose.fx);

        // Is the other vehicle ahead of me within my swept path?
        const sweptHalfWidth = v.halfWidth + other.halfWidth + 0.22;
        if (forwardProj > -0.05 && forwardProj < safeEnvelope && lateralProj < sweptHalfWidth) {
          // Check if the other vehicle also sees me directly ahead (potential symmetric cross-deadlock)
          const otherForwardProj = -dx * otherPose.fx - dz * otherPose.fz;
          const otherSeesMe = otherForwardProj > 0.05 && otherForwardProj < safeEnvelope;

          // Yield unless we are closer to clearing the intersection OR win deterministic ID tie-break
          const iHavePriority =
            otherSeesMe &&
            (forwardProj > otherForwardProj + 0.14 ||
              (Math.abs(forwardProj - otherForwardProj) <= 0.14 && v.id < other.id));

          if (!iHavePriority) {
            targetSpeed = 0;
            shouldBrake = true;
            break;
          }
        }
      }
    }

    // 4. Smooth acceleration & braking kinematics
    const accelRate = targetSpeed < v.currentSpeedWorld ? 6.8 : 3.4;
    const diff = targetSpeed - v.currentSpeedWorld;
    const maxStep = accelRate * dt;
    if (Math.abs(diff) <= maxStep) {
      v.currentSpeedWorld = targetSpeed;
    } else {
      v.currentSpeedWorld += Math.sign(diff) * maxStep;
    }

    const advanceWorld = v.currentSpeedWorld * dt;
    v.t = ((v.t + (v.dir * advanceWorld) / roadLen) % 1 + 1) % 1;
    v.wheelAngle += advanceWorld / 0.042; // realistic wheel radius spin
    v.braking = shouldBrake || v.currentSpeedWorld < 0.08;
    v.floodStopped = isFloodBlocked;
    v.signalStopped = isSignalBlocked && v.currentSpeedWorld < 0.1;

    const nextPose = evaluatePoseOnRoad(road, v.t, v.dir, v.laneOffset);
    v.x = nextPose.x;
    v.z = nextPose.z;
    v.yaw = nextPose.yaw;
  }
}

/**
 * Helper for unit testing & verification: returns the minimum center-to-center distance
 * between any two vehicles in world units.
 */
export function computeMinVehicleClearance(vehicles: TrafficVehicleState[]): number {
  let minClearance = Infinity;
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      const a = vehicles[i];
      const b = vehicles[j];
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      const minRadius = Math.max(a.halfWidth, b.halfWidth) * 1.5;
      minClearance = Math.min(minClearance, dist - minRadius);
    }
  }
  return minClearance;
}
