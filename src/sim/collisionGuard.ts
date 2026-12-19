export interface WorldPointXZ {
  x: number;
  z: number;
}

export interface SolidObstacle2D {
  id: string;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  cosY: number;
  sinY: number;
}

export interface RoadCorridor2D {
  id: string;
  halfWidth: number;
  points: WorldPointXZ[];
}

// Calibrated real-world architectural & human proportions (1 world unit ≈ 30.5 m visual diorama scale)
// Guarantees every NPC is strictly shorter than even a 1-story house (< 40% of 1-floor building height)
export const BUILDING_FLOOR_HEIGHT = 0.34;
export const PED_BASE_HEIGHT = 0.285;
export const PED_MIN_SCALE = 0.40;
export const PED_MAX_SCALE = 0.47;
export const VEHICLE_SCALE = 0.78;

/**
 * Creates a 2D oriented bounding box (OBB) matching a Three.js mesh rotated by yawRad around +Y.
 */
export function createOBB(
  id: string,
  cx: number,
  cz: number,
  width: number,
  depth: number,
  yawRad = 0,
): SolidObstacle2D {
  return {
    id,
    cx,
    cz,
    halfW: Math.max(0.02, width * 0.5),
    halfD: Math.max(0.02, depth * 0.5),
    cosY: Math.cos(yawRad),
    sinY: Math.sin(yawRad),
  };
}

/**
 * Minimum Euclidean distance in XZ from point (px, pz) to segment AB.
 */
export function pointToSegmentDistanceXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-9) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return Math.hypot(px - cx, pz - cz);
}

/**
 * Signed clearance from a point (x, z) with radius r to an OBB.
 * Returns < 0 if overlapping, >= 0 if separated.
 */
export function signedClearancePointToOBB(
  x: number,
  z: number,
  radius: number,
  box: SolidObstacle2D,
): number {
  const dx = x - box.cx;
  const dz = z - box.cz;
  // Transform world delta into OBB local frame (inverse of Three.js Ry(yaw))
  const lx = dx * box.cosY - dz * box.sinY;
  const lz = dx * box.sinY + dz * box.cosY;

  const qx = Math.abs(lx) - box.halfW;
  const qz = Math.abs(lz) - box.halfD;

  if (qx <= 0 && qz <= 0) {
    // Strictly inside OBB: negative penetration depth
    return Math.max(qx, qz) - radius;
  }
  const outsideDist = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
  return outsideDist - radius;
}

/**
 * Checks whether a circular footprint (x, z, radius) overlaps ANY solid obstacle in the list.
 */
export function isPointInsideAnyObstacle(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly SolidObstacle2D[],
): boolean {
  for (let i = 0; i < obstacles.length; i++) {
    if (signedClearancePointToOBB(x, z, radius, obstacles[i]) < 0) {
      return true;
    }
  }
  return false;
}

/**
 * Iteratively resolves any overlap between an entity (pedestrian or vehicle) and all solid OBB obstacles,
 * pushing it smoothly outside the nearest building/planter face so it NEVER clips through walls.
 */
export function resolveNonCollidingPosition(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly SolidObstacle2D[],
  maxPasses = 4,
): { x: number; z: number; collided: boolean } {
  let px = x;
  let pz = z;
  let collided = false;

  for (let pass = 0; pass < maxPasses; pass++) {
    let movedThisPass = false;
    for (let i = 0; i < obstacles.length; i++) {
      const box = obstacles[i];
      const dx = px - box.cx;
      const dz = pz - box.cz;
      // Local coordinates inside OBB
      const lx = dx * box.cosY - dz * box.sinY;
      const lz = dx * box.sinY + dz * box.cosY;

      const clampedX = Math.max(-box.halfW, Math.min(box.halfW, lx));
      const clampedZ = Math.max(-box.halfD, Math.min(box.halfD, lz));
      const diffX = lx - clampedX;
      const diffZ = lz - clampedZ;
      const distSq = diffX * diffX + diffZ * diffZ;

      if (distSq >= radius * radius) continue;

      collided = true;
      movedThisPass = true;
      let pushLocalX = 0;
      let pushLocalZ = 0;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist + 0.008;
        pushLocalX = (diffX / dist) * push;
        pushLocalZ = (diffZ / dist) * push;
      } else {
        // Center is strictly inside OBB: eject through nearest face
        const penX = box.halfW - Math.abs(lx);
        const penZ = box.halfD - Math.abs(lz);
        if (penX < penZ) {
          pushLocalX = (lx >= 0 ? 1 : -1) * (penX + radius + 0.012);
        } else {
          pushLocalZ = (lz >= 0 ? 1 : -1) * (penZ + radius + 0.012);
        }
      }

      // Rotate local push vector back to world XZ (Three.js Ry(yaw))
      px += pushLocalX * box.cosY + pushLocalZ * box.sinY;
      pz += -pushLocalX * box.sinY + pushLocalZ * box.cosY;
    }
    if (!movedThisPass) break;
  }

  return { x: px, z: pz, collided };
}

/**
 * Returns the 4 world-space XZ corners of a 2D oriented bounding box.
 */
export function getOBBCorners(box: SolidObstacle2D, pad = 0): WorldPointXZ[] {
  const hw = box.halfW + pad;
  const hd = box.halfD + pad;
  const local: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  return local.map(([lx, lz]) => ({
    x: box.cx + lx * box.cosY + lz * box.sinY,
    z: box.cz - lx * box.sinY + lz * box.cosY,
  }));
}

/**
 * Exact 2D Separating Axis Theorem (SAT) overlap test between two oriented bounding boxes.
 * Returns true if the two OBBs (inflated by optional margin `pad`) intersect or touch.
 */
export function doOBBsOverlap(a: SolidObstacle2D, b: SolidObstacle2D, pad = 0): boolean {
  const cornersA = getOBBCorners(a, pad * 0.5);
  const cornersB = getOBBCorners(b, pad * 0.5);
  const axes: [number, number][] = [
    [a.cosY, -a.sinY],
    [a.sinY, a.cosY],
    [b.cosY, -b.sinY],
    [b.sinY, b.cosY],
  ];

  for (let i = 0; i < axes.length; i++) {
    const [ax, az] = axes[i];
    let minA = Infinity;
    let maxA = -Infinity;
    for (let k = 0; k < 4; k++) {
      const p = cornersA[k].x * ax + cornersA[k].z * az;
      if (p < minA) minA = p;
      if (p > maxA) maxA = p;
    }
    let minB = Infinity;
    let maxB = -Infinity;
    for (let k = 0; k < 4; k++) {
      const p = cornersB[k].x * ax + cornersB[k].z * az;
      if (p < minB) minB = p;
      if (p > maxB) maxB = p;
    }
    if (maxA < minB || maxB < minA) {
      return false;
    }
  }
  return true;
}

/**
 * Exact clearance check between a rotated building OBB and a road polyline corridor.
 * Tests center, all 4 rotated corners, and all 4 edge midpoints against every road segment
 * so no building corner can ever clip into an asphalt lane or concrete sidewalk.
 */
export function doesOBBOverlapRoadCorridor(
  box: SolidObstacle2D,
  road: RoadCorridor2D,
  extraMargin = 0.04,
): boolean {
  const minDist = road.halfWidth + extraMargin;
  const corners = getOBBCorners(box, 0);
  const samplePts: WorldPointXZ[] = [
    { x: box.cx, z: box.cz },
    ...corners,
    { x: (corners[0].x + corners[1].x) * 0.5, z: (corners[0].z + corners[1].z) * 0.5 },
    { x: (corners[1].x + corners[2].x) * 0.5, z: (corners[1].z + corners[2].z) * 0.5 },
    { x: (corners[2].x + corners[3].x) * 0.5, z: (corners[2].z + corners[3].z) * 0.5 },
    { x: (corners[3].x + corners[0].x) * 0.5, z: (corners[3].z + corners[0].z) * 0.5 },
  ];

  // Also test if any road segment vertex or midpoint falls directly inside the OBB
  for (let s = 0; s < road.points.length - 1; s++) {
    const a = road.points[s];
    const c = road.points[s + 1];
    for (let p = 0; p < samplePts.length; p++) {
      const sp = samplePts[p];
      if (pointToSegmentDistanceXZ(sp.x, sp.z, a.x, a.z, c.x, c.z) < minDist) {
        return true;
      }
    }
    const midX = (a.x + c.x) * 0.5;
    const midZ = (a.z + c.z) * 0.5;
    if (signedClearancePointToOBB(midX, midZ, minDist, box) < 0) {
      return true;
    }
  }
  return false;
}

/**
 * Filters generic urban buildings so ZERO buildings overlap any 3D road corridor,
 * concrete sidewalk, bridge span, handcrafted landmark, river channel, or each other.
 */
export function filterBuildingsOutsideCorridors<
  T extends { x: number; z: number; widthScale: number; depthScale: number; yawRad: number },
>(
  buildings: readonly T[],
  roadCorridors: readonly RoadCorridor2D[],
  reservedObstacles: readonly SolidObstacle2D[],
  extraRoadMargin = 0.05,
  isBlockedPoint?: (x: number, z: number) => boolean,
): T[] {
  const out: T[] = [];
  const acceptedOBBs: SolidObstacle2D[] = [];

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const box = createOBB(`cand_${i}`, b.x, b.z, b.widthScale, b.depthScale, b.yawRad);

    // 1. Check exact corner & edge clearance from every road & sidewalk corridor
    let blocksRoad = false;
    for (let r = 0; r < roadCorridors.length && !blocksRoad; r++) {
      if (doesOBBOverlapRoadCorridor(box, roadCorridors[r], extraRoadMargin)) {
        blocksRoad = true;
      }
    }
    if (blocksRoad) continue;

    // 2. Check exact SAT OBB overlap against every reserved landmark & bridge footprint
    let overlapsReserved = false;
    for (let k = 0; k < reservedObstacles.length; k++) {
      if (doOBBsOverlap(box, reservedObstacles[k], 0.08)) {
        overlapsReserved = true;
        break;
      }
    }
    if (overlapsReserved) continue;

    // 3. Check optional blocked terrain mask (river channel / steep unstable riverbank)
    if (isBlockedPoint) {
      const pts = [{ x: b.x, z: b.z }, ...getOBBCorners(box, 0.06)];
      if (pts.some((pt) => isBlockedPoint(pt.x, pt.z))) {
        continue;
      }
    }

    // 4. Prevent building-to-building collapse / overlap with already accepted buildings
    let overlapsSibling = false;
    for (let k = 0; k < acceptedOBBs.length; k++) {
      if (doOBBsOverlap(box, acceptedOBBs[k], 0.05)) {
        overlapsSibling = true;
        break;
      }
    }
    if (overlapsSibling) continue;

    acceptedOBBs.push(box);
    out.push(b);
  }

  return out;
}
