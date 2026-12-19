import * as THREE from 'three';

export interface GravityBridgePierAnchor {
  id: string;
  centerX: number;
  centerZ: number;
  centerTopY: number;
  totalHalfWidth: number;
  yawRad: number;
}

export interface GravitySocavonAnchor {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface GravityPhysicsUpdateParams {
  elapsedSec: number;
  dt: number;
  riverRiseM: number;
  rain24hMm: number;
  rigidConcreteDistress: number;
  isRigidConcreteActive: boolean;
  containmentStage: number;
  repairedSocavonIds: string[];
}

export interface GravityBodyState {
  active: boolean;
  kind: 'rubble' | 'clay' | 'log';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  ageSec: number;
  maxAgeSec: number;
  inWater: boolean;
  jammedAtBridgeIdx: number;
  splineT: number;
}

export interface GravityPhysicsHandle {
  group: THREE.Group;
  update: (params: GravityPhysicsUpdateParams) => void;
  dispose: () => void;
}

/** Real physical gravitational acceleration (m/s²), scaled gently into world units */
export const GRAVITY_ACCEL_M_S2 = 9.81;

/**
 * Pure deterministic single-body gravity, slope-sliding, buoyancy & river-current step.
 * Exported so unit tests can verify vertical freefall, terrain bounce/slope roll,
 * Archimedes water buoyancy, and bridge-pier debris jamming.
 */
export function stepGravityBody(
  body: GravityBodyState,
  dt: number,
  worldGravity: number,
  groundY: number,
  slopeGradX: number,
  slopeGradZ: number,
  waterSurfaceY: number | null,
  flowVx: number,
  flowVz: number,
  jammedPierTarget?: { x: number; z: number } | null,
): void {
  if (!body.active) return;
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  body.ageSec += safeDt;
  if (body.ageSec >= body.maxAgeSec) {
    body.active = false;
    return;
  }

  // 1. Gravity integration
  body.vy -= worldGravity * safeDt;

  // 2. Buoyancy & fluid drag when below the river water surface
  const isFloatingKind = body.kind === 'log';
  const submersion = waterSurfaceY !== null ? waterSurfaceY - body.y : -1;
  if (waterSurfaceY !== null && submersion > -0.02) {
    body.inWater = true;
    const depth = Math.max(0, submersion);
    // Archimedes upward buoyant acceleration (logs float strongly; heavy concrete rubble sinks slowly)
    const buoyancyRatio = isFloatingKind ? 1.85 : 0.42;
    const buoyantAccel = Math.min(worldGravity * 2.4, worldGravity * buoyancyRatio * (0.4 + depth * 6.5));
    body.vy += buoyantAccel * safeDt;
    // Vertical fluid damping
    body.vy *= Math.max(0, 1 - safeDt * (isFloatingKind ? 5.2 : 3.4));

    if (jammedPierTarget) {
      // Debris catches & bobs against upstream bridge pier
      const dx = jammedPierTarget.x - body.x;
      const dz = jammedPierTarget.z - body.z;
      body.vx += (dx * 4.2 - body.vx * 5.0) * safeDt;
      body.vz += (dz * 4.2 - body.vz * 5.0) * safeDt;
      body.vrx *= 0.9;
      body.vrz *= 0.9;
    } else {
      // Downstream Manning current drag
      const dragRate = isFloatingKind ? 3.2 : 1.15;
      body.vx += (flowVx - body.vx) * Math.min(1, safeDt * dragRate);
      body.vz += (flowVz - body.vz) * Math.min(1, safeDt * dragRate);
    }
  } else {
    body.inWater = false;
  }

  // 3. Integrate position & angular spin
  body.x += body.vx * safeDt;
  body.y += body.vy * safeDt;
  body.z += body.vz * safeDt;
  body.rx += body.vrx * safeDt;
  body.ry += body.vry * safeDt;
  body.rz += body.vrz * safeDt;

  // 4. Terrain surface collision, restitution bounce, and downhill slope gravity roll
  const contactRadius = body.scaleY * 0.048;
  const floorY = groundY + contactRadius;
  if (body.y < floorY) {
    body.y = floorY;
    if (body.vy < -0.18) {
      // Inelastic bounce on wet Santo Domingo volcanic clay
      body.vy = -body.vy * (body.kind === 'rubble' ? 0.24 : 0.14);
      body.vrx *= 0.65;
      body.vrz *= 0.65;
    } else {
      body.vy = 0;
    }

    // Downhill gravity component along terrain gradient (-∇h)
    const slopeAccel = worldGravity * 0.42;
    body.vx -= slopeGradX * slopeAccel * safeDt;
    body.vz -= slopeGradZ * slopeAccel * safeDt;

    // Ground rolling friction
    const friction = body.inWater ? 2.6 : 1.85;
    const damp = Math.max(0, 1 - friction * safeDt);
    body.vx *= damp;
    body.vz *= damp;
    body.vrx *= damp;
    body.vry *= damp;
    body.vrz *= damp;
  }
}

function hashSeed(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Lightweight 3D Gravity & Buoyancy Physics Subsystem:
 *  - Collapsing rigid-concrete rubble chunks falling & rolling down Río Pove banks when walls fail
 *  - Red-clay soil clods slumping into active (unrepaired) Barrio Zaracay sinkholes
 *  - Floating wooden debris logs riding El Niño currents and jamming against upstream bridge piers
 * Uses only 2 InstancedMeshes (~78 bodies max) with zero per-frame allocations for minimal RAM/CPU overhead.
 */
export function buildGravityPhysicsSystem(
  riverCurve: THREE.CatmullRomCurve3,
  sampleGroundY: (wx: number, wz: number) => number,
  sampleWaterSurfaceY: (wx: number, wz: number) => number | null,
  bridgeSpans: GravityBridgePierAnchor[],
  socavonAnchors: GravitySocavonAnchor[],
  elevScale: number,
): GravityPhysicsHandle {
  const group = new THREE.Group();
  group.name = 'ZaracayGravityPhysics';

  // Scaled world gravity (real 9.81 m/s² scaled to world coordinates with gentle visual cadence)
  const worldGravity = GRAVITY_ACCEL_M_S2 * Math.max(0.18, elevScale * 6.2);

  const RUBBLE_MAX = 42;
  const LOG_MAX = 36;

  // Shared lightweight geometries & materials (disposed cleanly on unmount)
  const rubbleGeo = new THREE.DodecahedronGeometry(0.09, 0);
  const rubbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.04,
  });

  const logGeo = new THREE.CylinderGeometry(0.028, 0.044, 0.42, 7);
  logGeo.rotateZ(Math.PI / 2);
  const logMat = new THREE.MeshStandardMaterial({
    color: 0x5c3d28,
    roughness: 0.92,
    metalness: 0.0,
  });

  const rubbleInst = new THREE.InstancedMesh(rubbleGeo, rubbleMat, RUBBLE_MAX);
  rubbleInst.castShadow = false;
  rubbleInst.receiveShadow = true;
  rubbleInst.frustumCulled = false;

  const logInst = new THREE.InstancedMesh(logGeo, logMat, LOG_MAX);
  logInst.castShadow = false;
  logInst.receiveShadow = true;
  logInst.frustumCulled = false;

  group.add(rubbleInst, logInst);

  const makeInactiveBody = (kind: GravityBodyState['kind']): GravityBodyState => ({
    active: false,
    kind,
    x: 0,
    y: -10,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    vrx: 0,
    vry: 0,
    vrz: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    ageSec: 0,
    maxAgeSec: 6,
    inWater: false,
    jammedAtBridgeIdx: -1,
    splineT: 0,
  });

  const rubbleBodies: GravityBodyState[] = Array.from({ length: RUBBLE_MAX }, () =>
    makeInactiveBody('rubble'),
  );
  const logBodies: GravityBodyState[] = Array.from({ length: LOG_MAX }, () =>
    makeInactiveBody('log'),
  );

  // Pre-allocated scratch helpers (zero GC inside tick)
  const dummy = new THREE.Object3D();
  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const lat = new THREE.Vector3();
  const color = new THREE.Color();

  // Initialize concrete / clay tint per rubble slot
  for (let i = 0; i < RUBBLE_MAX; i++) {
    color.setHex(i < 28 ? 0x94a3b8 : 0x7c3f24);
    rubbleInst.setColorAt(i, color);
  }
  if (rubbleInst.instanceColor) rubbleInst.instanceColor.needsUpdate = true;

  // Hide all instances initially
  const hideAll = () => {
    dummy.position.set(0, -20, 0);
    dummy.scale.set(0.0001, 0.0001, 0.0001);
    dummy.updateMatrix();
    for (let i = 0; i < RUBBLE_MAX; i++) rubbleInst.setMatrixAt(i, dummy.matrix);
    for (let i = 0; i < LOG_MAX; i++) logInst.setMatrixAt(i, dummy.matrix);
    rubbleInst.instanceMatrix.needsUpdate = true;
    logInst.instanceMatrix.needsUpdate = true;
  };
  hideAll();

  let rubbleSpawnAccum = 0;
  let claySpawnAccum = 0;
  let logSpawnAccum = 0;
  let seedCounter = 1;
  let isDisposed = false;

  const spawnConcreteRubble = (distress: number) => {
    // Slots 0..27 reserved for fractured rigid-concrete wall chunks
    const slotIdx = rubbleBodies.findIndex((b, idx) => idx < 28 && !b.active);
    if (slotIdx < 0) return;
    const b = rubbleBodies[slotIdx];
    const seed = seedCounter++;
    const t = 0.08 + hashSeed(seed * 7.3) * 0.84;
    const side: 1 | -1 = hashSeed(seed * 11.7) > 0.5 ? 1 : -1;
    riverCurve.getPointAt(t, pt);
    riverCurve.getTangentAt(t, tan);
    lat.set(-tan.z, 0, tan.x).normalize();

    const bx = pt.x + lat.x * 0.72 * side;
    const bz = pt.z + lat.z * 0.72 * side;
    const by = sampleGroundY(bx, bz) + 0.36 + hashSeed(seed * 3.1) * 0.16;

    b.active = true;
    b.kind = 'rubble';
    b.x = bx;
    b.y = by;
    b.z = bz;
    // Kick slightly outward toward river channel as concrete fractures under pore pressure
    const kick = (0.35 + distress * 0.55) * -side;
    b.vx = lat.x * kick + (hashSeed(seed * 13.1) - 0.5) * 0.15;
    b.vy = 0.12 + hashSeed(seed * 5.9) * 0.25;
    b.vz = lat.z * kick + (hashSeed(seed * 17.3) - 0.5) * 0.15;
    b.rx = hashSeed(seed * 2.1) * Math.PI;
    b.ry = hashSeed(seed * 4.3) * Math.PI;
    b.rz = hashSeed(seed * 6.7) * Math.PI;
    b.vrx = (hashSeed(seed * 8.9) - 0.5) * 4.5;
    b.vry = (hashSeed(seed * 9.3) - 0.5) * 3.0;
    b.vrz = (hashSeed(seed * 10.1) - 0.5) * 4.5;
    const s = 0.7 + hashSeed(seed * 14.9) * 0.85;
    b.scaleX = s * 1.15;
    b.scaleY = s * 0.82;
    b.scaleZ = s * 1.05;
    b.ageSec = 0;
    b.maxAgeSec = 6.5 + hashSeed(seed * 19.7) * 4.5;
    b.inWater = false;
    b.jammedAtBridgeIdx = -1;
    b.splineT = t;

    color.setHex(hashSeed(seed * 23.1) > 0.35 ? 0x9aa4b0 : 0x64748b);
    rubbleInst.setColorAt(slotIdx, color);
    if (rubbleInst.instanceColor) rubbleInst.instanceColor.needsUpdate = true;
  };

  const spawnSocavonClayClod = (repairedSet: Set<string>) => {
    const activeSocs = socavonAnchors.filter((s) => !repairedSet.has(s.id));
    if (activeSocs.length === 0) return;
    // Slots 28..41 reserved for active sinkhole rim slumping
    const slotIdx = rubbleBodies.findIndex((b, idx) => idx >= 28 && !b.active);
    if (slotIdx < 0) return;

    const b = rubbleBodies[slotIdx];
    const seed = seedCounter++;
    const soc = activeSocs[seed % activeSocs.length];
    const ang = hashSeed(seed * 15.7) * Math.PI * 2;
    const rad = 0.24 + hashSeed(seed * 9.1) * 0.08;

    b.active = true;
    b.kind = 'clay';
    b.x = soc.x + Math.cos(ang) * rad;
    b.y = soc.y + 0.14 + hashSeed(seed * 3.7) * 0.08;
    b.z = soc.z + Math.sin(ang) * rad;
    // Fall inward toward the sinkhole crater under gravity
    b.vx = -Math.cos(ang) * 0.26;
    b.vy = 0.06;
    b.vz = -Math.sin(ang) * 0.26;
    b.rx = 0;
    b.ry = ang;
    b.rz = 0;
    b.vrx = 3.2;
    b.vry = 1.4;
    b.vrz = 2.8;
    const s = 0.45 + hashSeed(seed * 6.3) * 0.38;
    b.scaleX = s;
    b.scaleY = s * 0.75;
    b.scaleZ = s;
    b.ageSec = 0;
    b.maxAgeSec = 1.6 + hashSeed(seed * 11.3) * 1.0;
    b.inWater = false;
    b.jammedAtBridgeIdx = -1;
    b.splineT = 0;

    color.setHex(0x7c3f24);
    rubbleInst.setColorAt(slotIdx, color);
    if (rubbleInst.instanceColor) rubbleInst.instanceColor.needsUpdate = true;
  };

  const spawnRiverDebrisLog = () => {
    const slotIdx = logBodies.findIndex((b) => !b.active);
    if (slotIdx < 0) return;
    const b = logBodies[slotIdx];
    const seed = seedCounter++;
    // Spawn upstream (east side, small t) or near eroded mid-bank
    const t = 0.02 + hashSeed(seed * 5.3) * 0.42;
    riverCurve.getPointAt(t, pt);
    riverCurve.getTangentAt(t, tan);
    lat.set(-tan.z, 0, tan.x).normalize();

    const bankOffset = (hashSeed(seed * 12.1) - 0.5) * 0.85;
    const bx = pt.x + lat.x * bankOffset;
    const bz = pt.z + lat.z * bankOffset;
    const waterY = sampleWaterSurfaceY(bx, bz) ?? sampleGroundY(bx, bz) + 0.1;

    b.active = true;
    b.kind = 'log';
    b.x = bx;
    b.y = waterY + 0.28 + hashSeed(seed * 7.7) * 0.22; // Drops into water under gravity!
    b.z = bz;
    b.vx = tan.x * 0.65;
    b.vy = -0.15;
    b.vz = tan.z * 0.65;
    b.rx = 0;
    b.ry = Math.atan2(tan.x, tan.z) + (hashSeed(seed * 3.9) - 0.5) * 0.8;
    b.rz = 0;
    b.vrx = 0;
    b.vry = (hashSeed(seed * 16.3) - 0.5) * 0.9;
    b.vrz = 0;
    const lenScale = 0.65 + hashSeed(seed * 8.3) * 0.85;
    b.scaleX = lenScale;
    b.scaleY = 0.75 + hashSeed(seed * 4.7) * 0.5;
    b.scaleZ = 0.75 + hashSeed(seed * 4.7) * 0.5;
    b.ageSec = 0;
    b.maxAgeSec = 14 + hashSeed(seed * 18.1) * 10;
    b.inWater = false;
    b.jammedAtBridgeIdx = -1;
    b.splineT = t;
  };

  // Pre-compute approximate nearest spline tangent helper using 24 cached curve samples (fast!)
  const SAMPLE_N = 24;
  const cachedPts: THREE.Vector3[] = [];
  const cachedTans: THREE.Vector3[] = [];
  for (let i = 0; i <= SAMPLE_N; i++) {
    const t = i / SAMPLE_N;
    cachedPts.push(riverCurve.getPointAt(t));
    cachedTans.push(riverCurve.getTangentAt(t).normalize());
  }

  const getNearestFlowVector = (wx: number, wz: number, speed: number): { vx: number; vz: number } => {
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i <= SAMPLE_N; i++) {
      const p = cachedPts[i];
      const dx = wx - p.x;
      const dz = wz - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    const tg = cachedTans[bestIdx];
    return { vx: tg.x * speed, vz: tg.z * speed };
  };

  const update = (params: GravityPhysicsUpdateParams) => {
    if (isDisposed) return;
    const safeDt = Math.min(0.05, Math.max(0.001, params.dt));
    const repairedSet = new Set(params.repairedSocavonIds);

    // 1. Spawning logic driven by real simulation conditions
    if (params.isRigidConcreteActive && params.rigidConcreteDistress >= 0.3) {
      const rate = 0.8 + params.rigidConcreteDistress * 3.4; // chunks/sec
      rubbleSpawnAccum += safeDt * rate;
      while (rubbleSpawnAccum >= 1) {
        rubbleSpawnAccum -= 1;
        spawnConcreteRubble(params.rigidConcreteDistress);
      }
    } else {
      rubbleSpawnAccum = 0;
    }

    if (params.rain24hMm >= 28 && socavonAnchors.length > repairedSet.size) {
      const clayRate = 0.5 + (params.rain24hMm / 135) * 2.2;
      claySpawnAccum += safeDt * clayRate;
      while (claySpawnAccum >= 1) {
        claySpawnAccum -= 1;
        spawnSocavonClayClod(repairedSet);
      }
    }

    // Floating logs during El Niño surges; Stage 3+ grates & gabions cut debris load by ~82%
    const debrisProtectionFactor = params.containmentStage >= 3 ? 0.18 : 1.0;
    if (params.riverRiseM >= 1.15) {
      const logRate = (0.45 + (params.riverRiseM - 1.15) * 1.45) * debrisProtectionFactor;
      logSpawnAccum += safeDt * logRate;
      while (logSpawnAccum >= 1) {
        logSpawnAccum -= 1;
        spawnRiverDebrisLog();
      }
    } else {
      logSpawnAccum = 0;
    }

    const flowSpeed = 0.55 + Math.max(0, params.riverRiseM) * 0.68;
    const eps = 0.16;

    // 2. Step concrete rubble & sinkhole clay bodies
    let anyRubbleVisible = false;
    for (let i = 0; i < RUBBLE_MAX; i++) {
      const b = rubbleBodies[i];
      if (!b.active) {
        dummy.position.set(0, -20, 0);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
        dummy.updateMatrix();
        rubbleInst.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const gy = sampleGroundY(b.x, b.z);
      const gxPlus = sampleGroundY(b.x + eps, b.z);
      const gzPlus = sampleGroundY(b.x, b.z + eps);
      const gradX = (gxPlus - gy) / eps;
      const gradZ = (gzPlus - gy) / eps;
      const waterY = b.kind === 'clay' ? null : sampleWaterSurfaceY(b.x, b.z);
      const flow = waterY !== null ? getNearestFlowVector(b.x, b.z, flowSpeed * 0.45) : { vx: 0, vz: 0 };

      stepGravityBody(b, safeDt, worldGravity, gy, gradX, gradZ, waterY, flow.vx, flow.vz, null);

      const fade = b.ageSec > b.maxAgeSec - 0.8 ? Math.max(0.01, (b.maxAgeSec - b.ageSec) / 0.8) : 1;
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.rx, b.ry, b.rz);
      dummy.scale.set(b.scaleX * fade, b.scaleY * fade, b.scaleZ * fade);
      dummy.updateMatrix();
      rubbleInst.setMatrixAt(i, dummy.matrix);
      anyRubbleVisible = true;
    }
    rubbleInst.visible = anyRubbleVisible;
    if (anyRubbleVisible) {
      rubbleInst.instanceMatrix.needsUpdate = true;
    }

    // 3. Step floating wooden debris logs & upstream bridge-pier jamming
    let anyLogVisible = false;
    for (let i = 0; i < LOG_MAX; i++) {
      const b = logBodies[i];
      if (!b.active) {
        dummy.position.set(0, -20, 0);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
        dummy.updateMatrix();
        logInst.setMatrixAt(i, dummy.matrix);
        continue;
      }

      // Release jammed logs cleanly if water drops back to normal or Stage 3+ grates are installed
      if (b.jammedAtBridgeIdx >= 0 && (params.riverRiseM < 1.2 || params.containmentStage >= 3)) {
        b.jammedAtBridgeIdx = -1;
      }

      // Check collision against upstream bridge pier zones when flowing downstream
      let pierTarget: { x: number; z: number } | null = null;
      if (b.jammedAtBridgeIdx >= 0 && bridgeSpans[b.jammedAtBridgeIdx]) {
        const sp = bridgeSpans[b.jammedAtBridgeIdx];
        // Slight bobbing offset stacked right at the upstream (east) edge of the bridge pier
        const laneOffset = ((i % 5) - 2) * 0.16;
        pierTarget = {
          x: sp.centerX + 0.52 + Math.sin(params.elapsedSec * 2.4 + i) * 0.04,
          z: sp.centerZ + laneOffset,
        };
      } else if (params.riverRiseM >= 1.35 && params.containmentStage < 3) {
        for (let bi = 0; bi < bridgeSpans.length; bi++) {
          const sp = bridgeSpans[bi];
          const dx = b.x - (sp.centerX + 0.45);
          const dz = b.z - sp.centerZ;
          if (dx * dx + dz * dz < 0.48 * 0.48 && (i % 3 !== 0)) {
            b.jammedAtBridgeIdx = bi;
            break;
          }
        }
      }

      const gy = sampleGroundY(b.x, b.z);
      const waterY = sampleWaterSurfaceY(b.x, b.z) ?? gy + 0.04;
      const waveBob = Math.sin(params.elapsedSec * 3.8 + i * 1.7) * 0.018;
      const flow = getNearestFlowVector(b.x, b.z, flowSpeed);

      stepGravityBody(b, safeDt, worldGravity, gy, 0, 0, waterY + waveBob, flow.vx, flow.vz, pierTarget);

      // Deactivate if swept past the west boundary of corridor
      if (Math.abs(b.x) > 17.2 || Math.abs(b.z) > 12.2) {
        b.active = false;
      }

      const fade = b.ageSec > b.maxAgeSec - 0.9 ? Math.max(0.01, (b.maxAgeSec - b.ageSec) / 0.9) : 1;
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.rx, b.ry, b.rz);
      dummy.scale.set(b.scaleX * fade, b.scaleY * fade, b.scaleZ * fade);
      dummy.updateMatrix();
      logInst.setMatrixAt(i, dummy.matrix);
      anyLogVisible = true;
    }
    logInst.visible = anyLogVisible;
    if (anyLogVisible) {
      logInst.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    isDisposed = true;
    rubbleGeo.dispose();
    rubbleMat.dispose();
    logGeo.dispose();
    logMat.dispose();
  };

  return { group, update, dispose };
}
