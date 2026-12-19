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
/**
 * Clear physical two-way lane offset (+/- 0.28 = 0.56 center-to-center separation):
 * Strictly one dedicated lane per direction so opposing buses NEVER touch or clip mirrors.
 */
export const LANE_SEPARATION = 0.28;
const MIN_BUMPER_GAP = 0.72; // Generous safe space between bumpers in the same lane
const INTERSECTION_LOOKAHEAD = 1.65; // Early yield distance at cross-streets
const STOP_LINE_OFFSET = 0.68; // Stop cleanly BEFORE the zebra crosswalk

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
    const halfLength = isBus ? 0.36 : isSuv ? 0.23 : 0.21;
    const halfWidth = isBus ? 0.13 : 0.105;
    const maxSpeedWorld = isBus ? 1.32 : isSuv ? 1.54 : 1.7;

    // Evenly distribute vehicles along their dedicated directional lane so they never spawn colliding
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
      currentSpeedWorld: maxSpeedWorld * 0.78,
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

  // Right-hand side perpendicular normal (dir=+1 stays strictly right of centerline, dir=-1 stays strictly opposite)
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
 * Checks exact 2D oriented bounding-box overlap (Separating Axis Theorem) between two vehicles
 * with an extra safety margin so buses/cars NEVER clip bumpers or sides.
 */
function wouldVehiclesOverlap2D(
  ax: number,
  az: number,
  afx: number,
  afz: number,
  aHalfLen: number,
  aHalfW: number,
  bx: number,
  bz: number,
  bfx: number,
  bfz: number,
  bHalfLen: number,
  bHalfW: number,
  pad = 0.08,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const maxR = aHalfLen + bHalfLen + aHalfW + bHalfW + pad * 2;
  if (dx * dx + dz * dz > maxR * maxR) return false;

  const alx = -afz;
  const alz = afx;
  const blx = -bfz;
  const blz = bfx;

  const aL = aHalfLen + pad;
  const aW = aHalfW + pad;
  const bL = bHalfLen + pad;
  const bW = bHalfW + pad;

  // Test the 4 SAT axes (vehicle A forward/lateral, vehicle B forward/lateral)
  const axes: Array<[number, number]> = [
    [afx, afz],
    [alx, alz],
    [bfx, bfz],
    [blx, blz],
  ];
  for (let k = 0; k < 4; k++) {
    const ux = axes[k][0];
    const uz = axes[k][1];
    const centerProj = Math.abs(dx * ux + dz * uz);
    const rA = Math.abs(afx * ux + afz * uz) * aL + Math.abs(alx * ux + alz * uz) * aW;
    const rB = Math.abs(bfx * ux + bfz * uz) * bL + Math.abs(blx * ux + blz * uz) * bW;
    if (centerProj > rA + rB) {
      return false;
    }
  }
  return true;
}

/**
 * Steps all traffic vehicles with strict two-way lane separation, traffic-light obeying,
 * cross-street yielding, and hard 2D SAT anti-collision guards:
 * 1) Opposing lanes are physically separated by +/- 0.28 units (0.56 center-to-center; > 2.1x bus width).
 * 2) Vehicles smoothly brake and wait behind the crosswalk stop line whenever their axis has RED or YELLOW.
 * 3) Same-lane car-following maintains >= MIN_BUMPER_GAP between bumpers.
 * 4) Cross-street intersection yielding gives priority to the vehicle CLOSER to clearing the conflict zone.
 * 5) Hard 2D SAT anti-penetration step prevents any two vehicles from ever physically colliding.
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

        if (lateralDist > 1.05) continue;

        const stopLineDist = forwardDist - STOP_LINE_OFFSET - v.halfLength;
        if (stopLineDist > -0.04 && stopLineDist < 2.15) {
          const state = evaluateSignalState(elapsedSec, sig.phaseOffsetSec);
          const myLight = roadAxis === 'ew' ? state.ew : state.ns;
          if (myLight === 'red' || (myLight === 'yellow' && stopLineDist > 0.2)) {
            if (stopLineDist < 0.48) {
              targetSpeed = 0;
              shouldBrake = true;
              isSignalBlocked = true;
            } else {
              const slowFactor = Math.max(0.06, (stopLineDist - 0.38) / 1.65);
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
        const deltaT =
          v.dir === 1
            ? (other.t - v.t + 1) % 1
            : (v.t - other.t + 1) % 1;
        const centerDistWorld = deltaT * roadLen;
        const bumperGap = centerDistWorld - v.halfLength - other.halfLength;
        if (bumperGap < MIN_BUMPER_GAP) {
          targetSpeed = 0;
          shouldBrake = true;
        } else if (bumperGap < MIN_BUMPER_GAP * 2.5) {
          const factor = (bumperGap - MIN_BUMPER_GAP) / (MIN_BUMPER_GAP * 1.5);
          targetSpeed = Math.min(targetSpeed, v.maxSpeedWorld * Math.max(0.12, factor));
          shouldBrake = true;
        }
      }
    }

    // 3. 2D cross-street intersection collision avoidance (skip same-road vehicles:
    // same-lane following is handled above and opposing lanes are strictly separated by 2*LANE_SEPARATION = 0.56)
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
        const safeEnvelope = v.halfLength + other.halfLength + 0.85;
        if (dist > INTERSECTION_LOOKAHEAD + other.halfLength) continue;

        // Project relative vector into my forward/lateral frame
        const forwardProj = dx * myPose.fx + dz * myPose.fz;
        const lateralProj = Math.abs(-dx * myPose.fz + dz * myPose.fx);

        // Is the other vehicle ahead of me within my swept path?
        const sweptHalfWidth = v.halfWidth + other.halfWidth + 0.34;
        if (forwardProj > -0.1 && forwardProj < safeEnvelope && lateralProj < sweptHalfWidth) {
          // Check if the other vehicle also sees me ahead (symmetric approach -> closer one clears first!)
          const otherForwardProj = -dx * otherPose.fx - dz * otherPose.fz;
          const otherLateralProj = Math.abs(dx * otherPose.fz - dz * otherPose.fx);
          const otherSeesMe =
            otherForwardProj > 0.05 &&
            otherForwardProj < safeEnvelope &&
            otherLateralProj < sweptHalfWidth;

          // Priority goes to the vehicle CLOSER to clearing the conflict zone (or deterministic ID tie-break)
          const iHavePriority =
            otherSeesMe &&
            (forwardProj < otherForwardProj - 0.12 ||
              (Math.abs(forwardProj - otherForwardProj) <= 0.12 && v.id < other.id));

          if (!iHavePriority) {
            targetSpeed = 0;
            shouldBrake = true;
            break;
          }
        }
      }
    }

    // 4. Smooth acceleration & braking kinematics
    const accelRate = targetSpeed < v.currentSpeedWorld ? 8.2 : 3.2;
    const diff = targetSpeed - v.currentSpeedWorld;
    const maxStep = accelRate * dt;
    if (Math.abs(diff) <= maxStep) {
      v.currentSpeedWorld = targetSpeed;
    } else {
      v.currentSpeedWorld += Math.sign(diff) * maxStep;
    }

    let advanceWorld = v.currentSpeedWorld * dt;
    let candT = ((v.t + (v.dir * advanceWorld) / roadLen) % 1 + 1) % 1;
    let nextPose = evaluatePoseOnRoad(road, candT, v.dir, v.laneOffset);

    // 5. Hard 2D SAT anti-collision guard: never advance into physical contact with any other vehicle
    if (advanceWorld > 0.0001) {
      let blockedByOverlap = false;
      for (let j = 0; j < vehicles.length; j++) {
        if (i === j) continue;
        const other = vehicles[j];
        if (!busesActive && other.kind === 'bus') continue;
        // Opposing lane on same road is strictly divided; check same-lane & cross-street overlaps
        if (other.roadIdx === v.roadIdx && other.dir !== v.dir) continue;
        const otherPose = poses[j];
        const wouldHit = wouldVehiclesOverlap2D(
          nextPose.x,
          nextPose.z,
          nextPose.fx,
          nextPose.fz,
          v.halfLength,
          v.halfWidth,
          otherPose.x,
          otherPose.z,
          otherPose.fx,
          otherPose.fz,
          other.halfLength,
          other.halfWidth,
          0.08,
        );
        if (wouldHit) {
          // Only block if moving closer to the other vehicle
          const curDistSq = (otherPose.x - myPose.x) ** 2 + (otherPose.z - myPose.z) ** 2;
          const nextDistSq = (otherPose.x - nextPose.x) ** 2 + (otherPose.z - nextPose.z) ** 2;
          if (nextDistSq <= curDistSq + 1e-4) {
            blockedByOverlap = true;
            break;
          }
        }
      }
      if (blockedByOverlap) {
        advanceWorld = 0;
        v.currentSpeedWorld = 0;
        shouldBrake = true;
        candT = v.t;
        nextPose = myPose;
      }
    }

    v.t = candT;
    v.wheelAngle += advanceWorld / 0.042;
    v.braking = shouldBrake || v.currentSpeedWorld < 0.08;
    v.floodStopped = isFloodBlocked;
    v.signalStopped = isSignalBlocked && v.currentSpeedWorld < 0.1;

    v.x = nextPose.x;
    v.z = nextPose.z;
    v.yaw = nextPose.yaw;
    poses[i] = nextPose;
  }
}

/**
 * Helper for unit testing & verification: returns the minimum center-to-center clearance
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
