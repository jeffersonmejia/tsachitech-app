export interface BridgeDeckSpan {
  id: string;
  centerX: number;
  centerZ: number;
  yawRad: number;
  sinY: number;
  cosY: number;
  deckLength: number; // horizontal projection length along local Z
  slopedLength: number; // true 3D length along inclined deck
  halfLength: number;
  roadHalfWidth: number;
  totalHalfWidth: number;
  northTopY: number; // top-of-asphalt elevation at localZ = -halfLength
  southTopY: number; // top-of-asphalt elevation at localZ = +halfLength
  centerTopY: number;
  pitchRad: number; // Three.js rotation.x with rotation.order = 'YXZ'
  approachLen: number;
}

export interface BridgeSurfaceSample {
  y: number;
  onDeck: boolean;
  inApproach: boolean;
  /** Signed vertical slope dy/ds along the bridge's local +Z axis (negative when descending South). */
  slopeDZ: number;
  span: BridgeDeckSpan | null;
}

/**
 * Transforms world XZ into a bridge's local frame (local +X = right, local +Z = South along span).
 */
export function worldToBridgeLocal(
  wx: number,
  wz: number,
  span: Pick<BridgeDeckSpan, 'centerX' | 'centerZ' | 'sinY' | 'cosY'>,
): { lx: number; lz: number } {
  const dx = wx - span.centerX;
  const dz = wz - span.centerZ;
  return {
    lx: dx * span.cosY - dz * span.sinY,
    lz: dx * span.sinY + dz * span.cosY,
  };
}

/**
 * Transforms a bridge local (lx, lz) point back into world XZ.
 */
export function bridgeLocalToWorld(
  lx: number,
  lz: number,
  span: Pick<BridgeDeckSpan, 'centerX' | 'centerZ' | 'sinY' | 'cosY'>,
): { x: number; z: number } {
  return {
    x: span.centerX + lx * span.cosY + lz * span.sinY,
    z: span.centerZ - lx * span.sinY + lz * span.cosY,
  };
}

/**
 * Computes an exact, bank-matched graded bridge span whose North & South abutments meet
 * the incoming street asphalt seamlessly at exact terrain grade while guaranteeing clear
 * vertical hydraulic headroom over the Río Pove riverbed.
 */
export function computeBridgeDeckSpan(opts: {
  id: string;
  centerX: number;
  centerZ: number;
  yawRad: number;
  deckLength: number;
  roadHalfWidth: number;
  totalHalfWidth: number;
  sampleGroundY: (x: number, z: number) => number;
  minRiverClearance?: number;
  roadSurfaceOffset?: number;
  approachLen?: number;
}): BridgeDeckSpan {
  const {
    id,
    centerX,
    centerZ,
    yawRad,
    deckLength,
    roadHalfWidth,
    totalHalfWidth,
    sampleGroundY,
    minRiverClearance = 0.56,
    roadSurfaceOffset = 0.066,
    approachLen = 0.85,
  } = opts;

  const sinY = Math.sin(yawRad);
  const cosY = Math.cos(yawRad);
  const halfLength = deckLength * 0.5;
  const basis = { centerX, centerZ, sinY, cosY };

  const sampleBankAvg = (lz: number): number => {
    const pC = bridgeLocalToWorld(0, lz, basis);
    const pL = bridgeLocalToWorld(-roadHalfWidth * 0.75, lz, basis);
    const pR = bridgeLocalToWorld(roadHalfWidth * 0.75, lz, basis);
    const yC = sampleGroundY(pC.x, pC.z);
    const yL = sampleGroundY(pL.x, pL.z);
    const yR = sampleGroundY(pR.x, pR.z);
    return Math.max(yC, (yL + yR) * 0.5);
  };

  let northTopY = sampleBankAvg(-halfLength) + roadSurfaceOffset;
  let southTopY = sampleBankAvg(halfLength) + roadSurfaceOffset;

  // Enforce authentic urban civil-engineering bridge grade (<= ~9.6°) over asymmetric riverbanks:
  // when one riverbank terrace is much higher than the opposite floodplain, lift the lower abutment
  // onto concrete piers + graded approach embankment instead of tilting the bridge deck steeply.
  const maxDeltaY = deckLength * 0.17;
  if (Math.abs(northTopY - southTopY) > maxDeltaY) {
    if (northTopY > southTopY) {
      southTopY = northTopY - maxDeltaY;
    } else {
      northTopY = southTopY - maxDeltaY;
    }
  }

  // Guarantee adequate hydraulic clearance above river channel center
  const riverY = sampleGroundY(centerX, centerZ);
  const midY = (northTopY + southTopY) * 0.5;
  if (midY < riverY + minRiverClearance) {
    const lift = riverY + minRiverClearance - midY;
    northTopY += lift;
    southTopY += lift;
  }

  const centerTopY = (northTopY + southTopY) * 0.5;
  const deltaY = northTopY - southTopY;
  const slopedLength = Math.hypot(deckLength, deltaY);
  // Three.js Rx(pitch): y = -z * sin(pitch) -> positive pitch lifts local -Z (North) to northTopY
  const pitchRad = Math.atan2(deltaY, deckLength);

  return {
    id,
    centerX,
    centerZ,
    yawRad,
    sinY,
    cosY,
    deckLength,
    slopedLength,
    halfLength,
    roadHalfWidth,
    totalHalfWidth,
    northTopY,
    southTopY,
    centerTopY,
    pitchRad,
    approachLen,
  };
}

/**
 * Evaluates exact surface elevation at world (wx, wz) across all graded bridge decks
 * and their smooth Hermite bank approach aprons.
 */
export function sampleBridgeSurfaceAt(
  wx: number,
  wz: number,
  spans: readonly BridgeDeckSpan[],
  sampleGroundY: (x: number, z: number) => number,
  roadSurfaceOffset = 0.064,
): BridgeSurfaceSample {
  const groundY = sampleGroundY(wx, wz);

  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    const { lx, lz } = worldToBridgeLocal(wx, wz, span);
    if (Math.abs(lx) > span.totalHalfWidth + 0.24) continue;

    if (Math.abs(lz) <= span.halfLength + 1e-5) {
      const u = Math.max(0, Math.min(1, (lz + span.halfLength) / span.deckLength)); // 0 at North (-halfLength), 1 at South (+halfLength)
      const deckY = span.northTopY * (1 - u) + span.southTopY * u;
      return {
        y: deckY,
        onDeck: true,
        inApproach: false,
        slopeDZ: (span.southTopY - span.northTopY) / span.deckLength,
        span,
      };
    }

    const beyond = Math.abs(lz) - span.halfLength;
    if (beyond <= span.approachLen) {
      const t = 1 - beyond / span.approachLen; // 1 at abutment joint, 0 at far approach end
      const smooth = t * t * (3 - 2 * t);
      const abutmentY = lz < 0 ? span.northTopY : span.southTopY;
      const roadY = groundY + roadSurfaceOffset;
      const blendedY = roadY * (1 - smooth) + abutmentY * smooth;
      // Never bury the approach road underneath a rising riverbank embankment
      return {
        y: Math.max(blendedY, roadY),
        onDeck: false,
        inApproach: true,
        slopeDZ: ((span.southTopY - span.northTopY) / span.deckLength) * smooth,
        span,
      };
    }
  }

  return {
    y: groundY + roadSurfaceOffset,
    onDeck: false,
    inApproach: false,
    slopeDZ: 0,
    span: null,
  };
}

/**
 * Returns true if world point (wx, wz) lies strictly inside a bridge structural deck span
 * (used by the street ribbon builder to omit redundant road asphalt underneath bridge decks).
 */
export function isInsideBridgeDeckInterior(
  wx: number,
  wz: number,
  spans: readonly BridgeDeckSpan[],
  insetFromJoint = 0.06,
): boolean {
  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    const { lx, lz } = worldToBridgeLocal(wx, wz, span);
    if (
      Math.abs(lx) <= span.totalHalfWidth + 0.12 &&
      Math.abs(lz) < Math.max(0.1, span.halfLength - insetFromJoint)
    ) {
      return true;
    }
  }
  return false;
}
