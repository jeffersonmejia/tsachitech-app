import * as THREE from 'three';
import { releaseCanvasAfterGpuUpload } from './webglMemory';

export type ContainmentStage = 0 | 1 | 2 | 3 | 4 | 5;

export interface ContainmentBridgeAnchor {
  id: string;
  centerX: number;
  centerZ: number;
  centerTopY: number;
  totalHalfWidth: number;
  yawRad: number;
}

export interface ContainmentUpdateOptions {
  mode?: 'containment' | 'rigid_concrete';
  rigidDistress?: number;
}

export interface PoveContainmentHandle {
  group: THREE.Group;
  update: (
    targetStage: ContainmentStage,
    elapsedSec: number,
    dt: number,
    options?: ContainmentUpdateOptions,
  ) => void;
  dispose: () => void;
}

function hashSeed(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * Procedural dark-slate non-woven geotextile filtration mat texture
 * placed directly over Santo Domingo's expansive tropical red clay banks.
 */
function createGeotextileTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3c4654';
  ctx.fillRect(0, 0, size, size);

  // Subtle needle-punched fiber weave & overlap seam
  for (let i = 0; i < 1600; i++) {
    const x = hashSeed(i * 3.1) * size;
    const y = hashSeed(i * 5.7 + 1.2) * size;
    const len = 6 + hashSeed(i * 7.3) * 14;
    const ang = hashSeed(i * 11.1) * Math.PI;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Roll overlap seams
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  ctx.fillRect(0, 124, size, 4);
  ctx.fillStyle = 'rgba(203, 213, 225, 0.18)';
  ctx.fillRect(0, 128, size, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 2);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural ASTM A975 PVC-coated hexagonal triple-torsion wire-mesh gabion texture
 * packed with rounded Andean volcanic basalt & grey-ochre river cobbles (piedra bola).
 */
function createGabionPvcMeshTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Dark interstitial stone shadow void
  ctx.fillStyle = '#262b30';
  ctx.fillRect(0, 0, size, size);

  // Packed river cobbles (piedra bola)
  const palette = ['#8c8982', '#74787d', '#9e978b', '#63686e', '#a89f91', '#5a5f66', '#837b72'];
  const rows = 8;
  const cols = 10;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const cx = ((c + (r % 2) * 0.48 + (hashSeed(idx * 4.7) - 0.5) * 0.25) / cols) * size;
      const cy = ((r + 0.5 + (hashSeed(idx * 9.1) - 0.5) * 0.25) / rows) * size;
      const rx = 12 + hashSeed(idx * 13.3) * 6;
      const ry = 10 + hashSeed(idx * 17.7) * 5;
      const rot = hashSeed(idx * 23.1) * Math.PI;
      const col = palette[Math.floor(hashSeed(idx * 31.7) * palette.length)];

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Upper lit stone highlight
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.22, -ry * 0.25, rx * 0.48, ry * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Hexagonal triple-torsion PVC-coated steel wire mesh overlay (distinctive dark-teal/grey PVC)
  ctx.strokeStyle = 'rgba(30, 64, 58, 0.88)';
  ctx.lineWidth = 2.2;
  const hexW = 24;
  const hexH = 22;
  for (let row = -1; row <= Math.ceil(size / hexH) + 1; row++) {
    for (let col = -1; col <= Math.ceil(size / hexW) + 1; col++) {
      const ox = col * hexW + (row % 2 === 0 ? 0 : hexW * 0.5);
      const oy = row * hexH;
      ctx.beginPath();
      ctx.moveTo(ox, oy + hexH * 0.25);
      ctx.lineTo(ox + hexW * 0.5, oy);
      ctx.lineTo(ox + hexW, oy + hexH * 0.25);
      ctx.lineTo(ox + hexW, oy + hexH * 0.75);
      ctx.lineTo(ox + hexW * 0.5, oy + hexH);
      ctx.lineTo(ox, oy + hexH * 0.75);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Heavy basket selvedge frame border so stacked gabion cages read sharply
  ctx.strokeStyle = '#1f3a35';
  ctx.lineWidth = 7;
  ctx.strokeRect(3, 3, size - 6, size - 6);
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(6, 6, size - 12, size - 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural permeable eco-paver infiltration strip texture (adoquín ecológico con césped).
 */
function createPermeablePaverTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Turf drainage joints
  ctx.fillStyle = '#3b6e3c';
  ctx.fillRect(0, 0, size, size);

  const cell = 32;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const shift = (y / cell) % 2 === 0 ? 0 : cell * 0.5;
      const px = (x + shift) % size;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(px + 3, y + 3, cell - 6, cell - 6);
      ctx.fillStyle = '#4d7c4a';
      ctx.fillRect(px + 10, y + 10, cell - 20, cell - 20);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 1);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural weathered cast-in-place concrete texture with formwork seams
 * and diagonal stress-crack lines for the rigid concrete wall resistance test.
 */
function createRigidConcreteTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#adb5bd';
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete aggregate grain
  for (let i = 0; i < 1400; i++) {
    const x = hashSeed(i * 4.3) * size;
    const y = hashSeed(i * 8.1) * size;
    const w = 1 + hashSeed(i * 2.9) * 3;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(71,85,105,0.16)' : 'rgba(241,245,249,0.18)';
    ctx.fillRect(x, y, w, w);
  }

  // Horizontal formwork pour lines
  ctx.strokeStyle = 'rgba(51,65,85,0.28)';
  ctx.lineWidth = 2;
  for (let y = 42; y < size; y += 56) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // Vertical expansion joints
  ctx.strokeStyle = 'rgba(30,41,59,0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.stroke();

  // Damp basal staining near water line
  const grad = ctx.createLinearGradient(0, size * 0.55, 0, size);
  grad.addColorStop(0, 'rgba(51,65,85,0)');
  grad.addColorStop(1, 'rgba(51,43,35,0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, size * 0.55, size, size * 0.45);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Builds a ribbon buffer geometry draped along one bank of the Río Pove spline,
 * cleanly skipping any segments that cross underneath a bridge footprint.
 */
function buildBankRibbonGeometry(
  riverCurve: THREE.CatmullRomCurve3,
  sampleGroundY: (x: number, z: number) => number,
  isObstructed: (x: number, z: number, pad: number) => boolean,
  side: 1 | -1,
  innerOffset: number,
  outerOffset: number,
  yLift: number,
  segments = 96,
  clearancePad = 0.24,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const lat = new THREE.Vector3();

  let runStart = -1;
  let vCursor = 0;

  for (let i = 0; i <= segments; i++) {
    const t = 0.03 + (i / segments) * 0.94;
    riverCurve.getPointAt(t, pt);
    riverCurve.getTangentAt(t, tan);
    lat.set(-tan.z, 0, tan.x).normalize();

    const ix = pt.x + lat.x * innerOffset * side;
    const iz = pt.z + lat.z * innerOffset * side;
    const ox = pt.x + lat.x * outerOffset * side;
    const oz = pt.z + lat.z * outerOffset * side;
    const mx = (ix + ox) * 0.5;
    const mz = (iz + oz) * 0.5;

    // Skip cleanly if inner edge, center, or outer edge comes close to ANY bridge, road, or house!
    const blocked =
      isObstructed(ix, iz, clearancePad) ||
      isObstructed(mx, mz, clearancePad) ||
      isObstructed(ox, oz, clearancePad);

    if (blocked) {
      runStart = -1;
      continue;
    }

    const iy = sampleGroundY(ix, iz) + yLift;
    const oy = sampleGroundY(ox, oz) + yLift + 0.05;

    positions.push(ix, iy, iz, ox, oy, oz);
    uvs.push(t * 14, 0, t * 14, 1);

    if (runStart >= 0) {
      const prev = vCursor - 2;
      const cur = vCursor;
      if (side === 1) {
        indices.push(prev, cur, prev + 1, prev + 1, cur, cur + 1);
      } else {
        indices.push(prev, prev + 1, cur, prev + 1, cur + 1, cur);
      }
    } else {
      runStart = vCursor;
    }
    vCursor += 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the 5-stage progressive flood-containment & blue-green mitigation system
 * directly along the georeferenced Río Pove channel in Barrio Zaracay:
 *   Stage 1: Non-woven Geotextile liner + Colchón Reno anti-scour mattresses
 *   Stage 2: 2-tier stepped PVC-coated hexagonal triple-torsion Gabion walls
 *   Stage 3: Stormwater outfall headwalls, galvanized Clapeta flap gates, self-cleaning grates & permeable trenches
 *   Stage 4: Sunken Rotterdam-style Waterplaza retention court + linear green flood park promenade
 *   Stage 5: SIATA-style solar ultrasonic river-level telemetry masts & community alert beacons
 */
export function buildPoveContainmentSystem(
  riverCurve: THREE.CatmullRomCurve3,
  sampleGroundY: (wx: number, wz: number) => number,
  isObstructed: (wx: number, wz: number, pad?: number) => boolean,
  bridgeSpans: ContainmentBridgeAnchor[],
  maxAniso: number,
  grassTurfTex?: THREE.Texture,
  grassTurfNormalTex?: THREE.Texture,
): PoveContainmentHandle {
  const group = new THREE.Group();
  group.name = 'RioPoveContainmentWorks';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  interface BasketTransform {
    x: number;
    y: number;
    z: number;
    yaw: number;
    orderT: number;
  }

  interface BuiltContainmentNodes {
    stage1Group: THREE.Group;
    stage2Group: THREE.Group;
    stage3Group: THREE.Group;
    stage4Group: THREE.Group;
    stage5Group: THREE.Group;
    rigidConcreteGroup: THREE.Group;
    rigidWallInst: THREE.InstancedMesh;
    rigidCrackInst: THREE.InstancedMesh;
    rigidWallMat: THREE.MeshStandardMaterial;
    rigidCrackMat: THREE.MeshStandardMaterial;
    rigidWallTransforms: Array<BasketTransform & { side: 1 | -1; seed: number }>;
    renoInst: THREE.InstancedMesh;
    gabionLowerInst: THREE.InstancedMesh;
    gabionUpperInst: THREE.InstancedMesh;
    renoTransforms: BasketTransform[];
    gabionLowerTransforms: BasketTransform[];
    gabionUpperTransforms: BasketTransform[];
    outfallFlaps: THREE.Mesh[];
    beaconMat: THREE.MeshStandardMaterial;
    scanRingMat: THREE.MeshBasicMaterial;
    scanRings: THREE.Mesh[];
  }

  const dummy = new THREE.Object3D();
  let built: BuiltContainmentNodes | null = null;
  let isDisposed = false;

  const applyStaggeredInstanced = (
    mesh: THREE.InstancedMesh,
    items: BasketTransform[],
    stageProg: number,
    dropOffset: number,
  ) => {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      // Staggered assembly wave flowing downstream along Río Pove!
      const localStart = it.orderT * 0.55;
      const localP = Math.max(0, Math.min(1, (stageProg - localStart) / 0.45));
      if (localP <= 0.001) {
        dummy.position.set(it.x, it.y - 5, it.z);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
      } else {
        const eased = easeOutBack(localP);
        const drop = (1 - easeOutCubic(localP)) * dropOffset;
        dummy.position.set(it.x, it.y + drop, it.z);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.set(
          Math.max(0.01, eased),
          Math.max(0.01, eased),
          Math.max(0.01, eased),
        );
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };

  // Lazy builder: allocates 0 bytes of containment geometry/textures at startup (stage 0)
  // and constructs Stages 1-5 on-demand the first time the user or showcase activates containment!
  const ensureBuilt = (): BuiltContainmentNodes => {
    if (built) return built;

    const geotextileTex = trackTex(createGeotextileTexture(maxAniso));
    const gabionTex = trackTex(createGabionPvcMeshTexture(maxAniso));
    const paverTex = trackTex(createPermeablePaverTexture(maxAniso));

    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const lat = new THREE.Vector3();

    // =========================================================================
    // STAGE 1: Non-Woven Geotextile Mat + Colchón Reno Anti-Scour Mattresses
    // =========================================================================
    const stage1Group = new THREE.Group();
    stage1Group.visible = false;

  const geotextileMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: geotextileTex,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const isClear = (x: number, z: number, pad = 0.24) => !isObstructed(x, z, pad);

  for (const side of [1, -1] as const) {
    const geoRibbon = trackGeo(
      buildBankRibbonGeometry(riverCurve, sampleGroundY, isObstructed, side, 0.36, 0.98, 0.04, 92, 0.28),
    );
    const ribbonMesh = new THREE.Mesh(geoRibbon, geotextileMat);
    ribbonMesh.receiveShadow = true;
    stage1Group.add(ribbonMesh);
  }

  // Colchón Reno anti-scour mattresses lining the wet toe of both riverbanks
  const renoTransforms: BasketTransform[] = [];
  const gabionLowerTransforms: BasketTransform[] = [];
  const gabionUpperTransforms: BasketTransform[] = [];
  const rigidWallTransforms: Array<BasketTransform & { side: 1 | -1; seed: number }> = [];

  const samples = 56;
  for (let i = 0; i < samples; i++) {
    const t = 0.04 + (i / (samples - 1)) * 0.92;
    riverCurve.getPointAt(t, pt);
    riverCurve.getTangentAt(t, tan);
    lat.set(-tan.z, 0, tan.x).normalize();
    const yaw = Math.atan2(tan.x, tan.z);

    for (const side of [1, -1] as const) {
      // Reno mattress tucked cleanly at river toe
      const rx = pt.x + lat.x * 0.48 * side;
      const rz = pt.z + lat.z * 0.48 * side;
      if (isClear(rx, rz, 0.34)) {
        const ry = sampleGroundY(rx, rz);
        renoTransforms.push({ x: rx, y: ry + 0.055, z: rz, yaw, orderT: t });
      }

      // Lower gabion wall tier & rigid concrete test wall (strictly clear of bridges, roads & houses)
      const gx1 = pt.x + lat.x * 0.66 * side;
      const gz1 = pt.z + lat.z * 0.66 * side;
      if (isClear(gx1, gz1, 0.38)) {
        const gy1 = sampleGroundY(gx1, gz1);
        gabionLowerTransforms.push({ x: gx1, y: gy1 + 0.17, z: gz1, yaw, orderT: t });
        rigidWallTransforms.push({
          x: gx1,
          y: gy1 + 0.25,
          z: gz1,
          yaw,
          orderT: t,
          side,
          seed: hashSeed(i * 19.3 + (side === 1 ? 3.7 : 11.1)),
        });

        // Upper stepped-back gabion wall tier (only placed where outer bank is unobstructed!)
        const gx2 = pt.x + lat.x * 0.88 * side;
        const gz2 = pt.z + lat.z * 0.88 * side;
        if (isClear(gx2, gz2, 0.38)) {
          const gy2 = Math.max(sampleGroundY(gx2, gz2), gy1 + 0.2);
          gabionUpperTransforms.push({ x: gx2, y: gy2 + 0.23, z: gz2, yaw, orderT: t });
        }
      }
    }
  }

  const renoGeo = trackGeo(new THREE.BoxGeometry(0.3, 0.12, 0.62));
  const gabionMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: gabionTex,
      roughness: 0.88,
      metalness: 0.14,
      envMapIntensity: 0.28,
    }),
  );

  const renoInst = new THREE.InstancedMesh(renoGeo, gabionMat, Math.max(1, renoTransforms.length));
  renoInst.castShadow = true;
  renoInst.receiveShadow = true;
  stage1Group.add(renoInst);
  group.add(stage1Group);

  // =========================================================================
  // STAGE 2: 2-Tier Stepped PVC Triple-Torsion Wire-Mesh Gabion Walls
  // =========================================================================
  const stage2Group = new THREE.Group();
  stage2Group.visible = false;

  const gabionLowerGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.3, 0.64));
  const gabionUpperGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.26, 0.64));

  const gabionLowerInst = new THREE.InstancedMesh(
    gabionLowerGeo,
    gabionMat,
    Math.max(1, gabionLowerTransforms.length),
  );
  gabionLowerInst.castShadow = true;
  gabionLowerInst.receiveShadow = true;

  const gabionUpperInst = new THREE.InstancedMesh(
    gabionUpperGeo,
    gabionMat,
    Math.max(1, gabionUpperTransforms.length),
  );
  gabionUpperInst.castShadow = true;
  gabionUpperInst.receiveShadow = true;

  stage2Group.add(gabionLowerInst, gabionUpperInst);
  group.add(stage2Group);

  // =========================================================================
  // STAGE 3: Outfall Headwalls + Metallic Clapeta Flap Gates + Permeable Trenches
  // =========================================================================
  const stage3Group = new THREE.Group();
  stage3Group.visible = false;

  const concreteHeadwallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82, metalness: 0.05 }),
  );
  const darkPipeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.2 }),
  );
  const clapetaSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.34, metalness: 0.78 }),
  );
  const safetyAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.48, metalness: 0.15 }),
  );
  const paverMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: paverTex,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  // Permeable eco-paver infiltration trenches behind upper gabion crest (strictly clear of houses/roads/bridges)
  for (const side of [1, -1] as const) {
    const trenchGeo = trackGeo(
      buildBankRibbonGeometry(riverCurve, sampleGroundY, isObstructed, side, 0.98, 1.32, 0.06, 84, 0.32),
    );
    const trenchMesh = new THREE.Mesh(trenchGeo, paverMat);
    trenchMesh.receiveShadow = true;
    stage3Group.add(trenchMesh);
  }

  // Stormwater Outfall Headwalls with Hinged Metallic Flap Gates (Clapetas) & Self-Cleaning Grates
  const headwallGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.38, 0.48));
  const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.22, 12));
  pipeGeo.rotateZ(Math.PI / 2);
  const flapDiscGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12));
  flapDiscGeo.rotateZ(Math.PI / 2);
  const grateBarGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.03, 0.4));
  const accentStripGeo = trackGeo(new THREE.BoxGeometry(0.4, 0.04, 0.5));

  const outfallFlaps: THREE.Mesh[] = [];
  const outfallTValues = [0.14, 0.24, 0.35, 0.45, 0.56, 0.67, 0.78, 0.87];
  outfallTValues.forEach((t, idx) => {
    riverCurve.getPointAt(t, pt);
    riverCurve.getTangentAt(t, tan);
    lat.set(-tan.z, 0, tan.x).normalize();
    const yaw = Math.atan2(tan.x, tan.z);

    for (const side of (idx % 2 === 0 ? [1, -1] : [-1]) as Array<1 | -1>) {
      const ox = pt.x + lat.x * 0.76 * side;
      const oz = pt.z + lat.z * 0.76 * side;
      if (!isClear(ox, oz, 0.44)) continue;
      const oy = sampleGroundY(ox, oz);

      const outfall = new THREE.Group();
      outfall.position.set(ox, oy + 0.19, oz);
      outfall.rotation.y = yaw;

      const box = new THREE.Mesh(headwallGeo, concreteHeadwallMat);
      box.castShadow = true;
      outfall.add(box);

      const cap = new THREE.Mesh(accentStripGeo, safetyAccentMat);
      cap.position.y = 0.19;
      outfall.add(cap);

      // Self-cleaning stainless steel storm grate atop outfall box
      const grate = new THREE.Mesh(grateBarGeo, clapetaSteelMat);
      grate.position.y = 0.21;
      outfall.add(grate);

      // Circular discharge throat + hinged galvanized flap gate (clapeta) facing the river
      const faceDir = -side;
      const pipe = new THREE.Mesh(pipeGeo, darkPipeMat);
      pipe.position.set(faceDir * 0.14, -0.02, 0);
      outfall.add(pipe);

      const flap = new THREE.Mesh(flapDiscGeo, clapetaSteelMat);
      flap.position.set(faceDir * 0.24, -0.02, 0);
      flap.rotation.z = faceDir * 0.18;
      outfall.add(flap);
      outfallFlaps.push(flap);

      stage3Group.add(outfall);
    }
  });
  group.add(stage3Group);

  // =========================================================================
  // STAGE 4: Sunken Waterplaza Retention Court + Linear Green Flood Park
  // =========================================================================
  const stage4Group = new THREE.Group();
  stage4Group.visible = false;

  // Dynamically find the cleanest zero-collision riverside clearing for the compact Waterplaza
  // so it NEVER overlaps any bridge, road, stilt house, or urban dwelling!
  const wpHalfW = 0.72;
  const wpHalfL = 1.15;
  let bestWp: { x: number; y: number; z: number; yaw: number; bankSign: 1 | -1 } | null = null;
  const candidateTs = [0.54, 0.48, 0.60, 0.42, 0.66, 0.34, 0.72, 0.26, 0.78];
  const candidateOffsets = [1.55, 1.85, 2.15];

  for (const candT of candidateTs) {
    if (bestWp) break;
    riverCurve.getPointAt(candT, pt);
    riverCurve.getTangentAt(candT, tan);
    lat.set(-tan.z, 0, tan.x).normalize();
    const candYaw = Math.atan2(tan.x, tan.z);
    const southFirst: Array<1 | -1> = lat.z >= 0 ? [1, -1] : [-1, 1];

    for (const sign of southFirst) {
      if (bestWp) break;
      for (const off of candidateOffsets) {
        const cx = pt.x + lat.x * off * sign;
        const cz = pt.z + lat.z * off * sign;
        // Check center + 4 corners of Waterplaza footprint against ALL obstacles (houses, bridges, roads)
        const cosY = Math.cos(candYaw);
        const sinY = Math.sin(candYaw);
        const corners = [
          [0, 0],
          [wpHalfW, wpHalfL],
          [wpHalfW, -wpHalfL],
          [-wpHalfW, wpHalfL],
          [-wpHalfW, -wpHalfL],
        ];
        let allClear = true;
        for (const [lx, lz] of corners) {
          const wx = cx + lx * cosY + lz * sinY;
          const wz = cz - lx * sinY + lz * cosY;
          if (!isClear(wx, wz, 0.36)) {
            allClear = false;
            break;
          }
        }
        if (allClear) {
          bestWp = { x: cx, y: sampleGroundY(cx, cz), z: cz, yaw: candYaw, bankSign: sign };
          break;
        }
      }
    }
  }

  // Fallback reference side for Stage 5 telemetry mast even if corridor is dense
  riverCurve.getPointAt(0.46, pt);
  riverCurve.getTangentAt(0.46, tan);
  lat.set(-tan.z, 0, tan.x).normalize();
  const southSign: 1 | -1 = lat.z >= 0 ? 1 : -1;

  const greenTerraceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: grassTurfTex ? 0xe8f7dc : 0x2f855a,
      map: grassTurfTex ?? null,
      normalMap: grassTurfNormalTex ?? null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  if (bestWp) {
    const waterplazaGroup = new THREE.Group();
    waterplazaGroup.position.set(bestWp.x, bestWp.y + 0.03, bestWp.z);
    waterplazaGroup.rotation.y = bestWp.yaw;

    const plazaRimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78, metalness: 0.04 }),
    );
    const plazaStepMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.58, metalness: 0.06 }),
    );
    const plazaBasinMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.36, metalness: 0.14 }),
    );
    const timberWalkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9a6b3e, roughness: 0.82, metalness: 0.02 }),
    );
    const bollardLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 1.5,
        roughness: 0.25,
      }),
    );

    // Compact zero-collision stepped Waterplaza retention court
    const outerRim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.2, 2.25)), plazaRimMat);
    outerRim.position.y = 0.05;
    outerRim.receiveShadow = true;
    waterplazaGroup.add(outerRim);

    const midStep = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.14, 0.12, 1.92)), plazaStepMat);
    midStep.position.y = 0.13;
    waterplazaGroup.add(midStep);

    const basinFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88, 0.07, 1.6)), plazaBasinMat);
    basinFloor.position.y = 0.175;
    waterplazaGroup.add(basinFloor);

    const courtLineMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
    );
    const centerLine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.78, 0.02, 0.035)), courtLineMat);
    centerLine.position.y = 0.215;
    waterplazaGroup.add(centerLine);

    const circleRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.15, 0.185, 20)), courtLineMat);
    circleRing.rotation.x = -Math.PI / 2;
    circleRing.position.y = 0.218;
    waterplazaGroup.add(circleRing);

    for (const lz of [-1.18, 1.18]) {
      const planter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 0.18, 0.24)), greenTerraceMat);
      planter.position.set(0, 0.11, lz);
      waterplazaGroup.add(planter);
    }

    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.12, 2.35)), timberWalkMat);
    deck.position.set(-bestWp.bankSign * 0.78, 0.13, 0);
    waterplazaGroup.add(deck);

    const bollardPostGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.032, 0.32, 7));
    const bollardCapGeo = trackGeo(new THREE.SphereGeometry(0.04, 7, 7));
    for (let b = -2; b <= 2; b++) {
      const post = new THREE.Mesh(bollardPostGeo, clapetaSteelMat);
      post.position.set(-bestWp.bankSign * 0.9, 0.32, b * 0.48);
      const glow = new THREE.Mesh(bollardCapGeo, bollardLightMat);
      glow.position.set(-bestWp.bankSign * 0.9, 0.49, b * 0.48);
      waterplazaGroup.add(post, glow);
    }

    stage4Group.add(waterplazaGroup);
  }

  // Linear stepped green bio-retention terrace strip strictly outside houses, roads & bridge ramps
  for (const side of [1, -1] as const) {
    const greenRibbon = trackGeo(
      buildBankRibbonGeometry(riverCurve, sampleGroundY, isObstructed, side, 1.24, 1.62, 0.08, 72, 0.36),
    );
    const greenMesh = new THREE.Mesh(greenRibbon, greenTerraceMat);
    greenMesh.receiveShadow = true;
    stage4Group.add(greenMesh);
  }
  group.add(stage4Group);

  // =========================================================================
  // STAGE 5: SIATA-Style Solar Ultrasonic River-Level Telemetry Masts & Beacons
  // =========================================================================
  const stage5Group = new THREE.Group();
  stage5Group.visible = false;

  const mastPoleGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.062, 2.25, 8));
  const mastBaseGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.18, 0.32));
  const mastCabinetGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.34, 0.18));
  const solarPanelGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.035, 0.36));
  const boomArmGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.045, 0.045));
  const radarHeadGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.055, 0.14, 10));
  const sirenHornGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.22, 10));
  sirenHornGeo.rotateZ(Math.PI / 2);
  const beaconOrbGeo = trackGeo(new THREE.SphereGeometry(0.085, 10, 10));
  const scanRingGeo = trackGeo(new THREE.RingGeometry(0.14, 0.24, 24));
  scanRingGeo.rotateX(-Math.PI / 2);

  const solarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f2d6e, roughness: 0.22, metalness: 0.65 }),
  );
  const cabinetMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.12 }),
  );
  const beaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.85,
      roughness: 0.2,
    }),
  );
  const scanRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
    }),
  );

  // Place telemetry masts cleanly on unobstructed dry riverbank edges beside bridges & mid-Zaracay
  const mastAnchors: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  for (const sp of bridgeSpans) {
    const tryOffsets = [sp.totalHalfWidth + 0.78, -(sp.totalHalfWidth + 0.78), sp.totalHalfWidth + 1.12];
    for (const off of tryOffsets) {
      const mx = sp.centerX + Math.cos(sp.yawRad) * off;
      const mz = sp.centerZ - Math.sin(sp.yawRad) * off;
      if (isClear(mx, mz, 0.34)) {
        mastAnchors.push({
          x: mx,
          y: sampleGroundY(mx, mz),
          z: mz,
          yaw: sp.yawRad + (off > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
        });
        break;
      }
    }
  }
  // Additional mast along clear open bank near mid-Zaracay river bend
  for (const mt of [0.46, 0.52, 0.38, 0.62]) {
    riverCurve.getPointAt(mt, pt);
    riverCurve.getTangentAt(mt, tan);
    lat.set(-tan.z, 0, tan.x).normalize();
    const m4x = pt.x + lat.x * 1.05 * southSign;
    const m4z = pt.z + lat.z * 1.05 * southSign;
    if (isClear(m4x, m4z, 0.34)) {
      mastAnchors.push({
        x: m4x,
        y: sampleGroundY(m4x, m4z),
        z: m4z,
        yaw: Math.atan2(-lat.x * southSign, -lat.z * southSign) - Math.PI * 0.5,
      });
      break;
    }
  }

  const scanRings: THREE.Mesh[] = [];
  mastAnchors.forEach((a) => {
    const mast = new THREE.Group();
    mast.position.set(a.x, a.y, a.z);
    mast.rotation.y = a.yaw;

    const base = new THREE.Mesh(mastBaseGeo, concreteHeadwallMat);
    base.position.y = 0.09;
    mast.add(base);

    const pole = new THREE.Mesh(mastPoleGeo, clapetaSteelMat);
    pole.position.y = 1.2;
    pole.castShadow = true;
    mast.add(pole);

    const cab = new THREE.Mesh(mastCabinetGeo, cabinetMat);
    cab.position.set(0, 1.05, 0.1);
    mast.add(cab);

    // Tilted solar power panel
    const solar = new THREE.Mesh(solarPanelGeo, solarMat);
    solar.position.set(0, 2.02, -0.05);
    solar.rotation.x = 0.34;
    mast.add(solar);

    // Ultrasonic river-level boom jutting toward water
    const boom = new THREE.Mesh(boomArmGeo, clapetaSteelMat);
    boom.position.set(0.42, 1.72, 0);
    mast.add(boom);

    const radar = new THREE.Mesh(radarHeadGeo, safetyAccentMat);
    radar.position.set(0.82, 1.64, 0);
    mast.add(radar);

    // Acoustic community alert siren horn
    const horn = new THREE.Mesh(sirenHornGeo, cabinetMat);
    horn.position.set(-0.16, 1.82, 0);
    mast.add(horn);

    // Luminous top telemetry beacon
    const beacon = new THREE.Mesh(beaconOrbGeo, beaconMat);
    beacon.position.y = 2.38;
    mast.add(beacon);

    // Water-surface ultrasonic telemetry ring directly below sensor head
    const ring = new THREE.Mesh(scanRingGeo, scanRingMat);
    ring.position.set(0.82, 0.25, 0);
    mast.add(ring);
    scanRings.push(ring);

    stage5Group.add(mast);
  });
  group.add(stage5Group);

  // =========================================================================
  // RIGID CONCRETE WALL STRESS-TEST LAYER (Cyclopean Concrete f'c 280 kg/cm²)
  // =========================================================================
  const rigidConcreteGroup = new THREE.Group();
  rigidConcreteGroup.visible = false;

  const rigidConcreteTex = trackTex(createRigidConcreteTexture(maxAniso));
  const rigidWallGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.58, 0.68));
  const rigidCrackGeo = trackGeo(new THREE.BoxGeometry(0.355, 0.42, 0.045));
  const rigidWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      map: rigidConcreteTex,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.22,
    }),
  );
  const rigidCrackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b1d14,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.25,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const rigidWallInst = new THREE.InstancedMesh(
    rigidWallGeo,
    rigidWallMat,
    Math.max(1, rigidWallTransforms.length),
  );
  rigidWallInst.castShadow = true;
  rigidWallInst.receiveShadow = true;

  const rigidCrackInst = new THREE.InstancedMesh(
    rigidCrackGeo,
    rigidCrackMat,
    Math.max(1, rigidWallTransforms.length),
  );
  rigidConcreteGroup.add(rigidWallInst, rigidCrackInst);
  group.add(rigidConcreteGroup);

  // Initialize hidden matrices cleanly inside lazy builder
  applyStaggeredInstanced(renoInst, renoTransforms, 0, 0.25);
  applyStaggeredInstanced(gabionLowerInst, gabionLowerTransforms, 0, 0.55);
  applyStaggeredInstanced(gabionUpperInst, gabionUpperTransforms, 0, 0.85);

  built = {
    stage1Group,
    stage2Group,
    stage3Group,
    stage4Group,
    stage5Group,
    rigidConcreteGroup,
    rigidWallInst,
    rigidCrackInst,
    rigidWallMat,
    rigidCrackMat,
    rigidWallTransforms,
    renoInst,
    gabionLowerInst,
    gabionUpperInst,
    renoTransforms,
    gabionLowerTransforms,
    gabionUpperTransforms,
    outfallFlaps,
    beaconMat,
    scanRingMat,
    scanRings,
  };
  return built;
  };

  // =========================================================================
  // Smooth Step-by-Step Animated Assembly Controller
  // =========================================================================
  const progress = [0, 0, 0, 0, 0, 0]; // stage 1..5 normalized progress 0..1
  const stageSpeeds = [0, 0.52, 0.34, 0.55, 0.46, 0.58];
  let rigidBuildProg = 0;
  let lastRigidDistress = -1;

  const applyRigidWallPose = (nodes: BuiltContainmentNodes, buildP: number, distress: number) => {
    const items = nodes.rigidWallTransforms;
    // Darken concrete slightly when saturated/distressed by trapped pore pressure
    nodes.rigidWallMat.color.setRGB(
      0.86 - distress * 0.24,
      0.88 - distress * 0.28,
      0.92 - distress * 0.34,
    );
    nodes.rigidCrackMat.emissiveIntensity = distress > 0.35 ? 0.18 + distress * 0.48 : 0.0;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const localStart = it.orderT * 0.45;
      const localP = Math.max(0, Math.min(1, (buildP - localStart) / 0.55));
      if (localP <= 0.001) {
        dummy.position.set(it.x, it.y - 5, it.z);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
        dummy.updateMatrix();
        nodes.rigidWallInst.setMatrixAt(i, dummy.matrix);
        nodes.rigidCrackInst.setMatrixAt(i, dummy.matrix);
        continue;
      }

      // Differential settlement & overturning tilt into the river channel under hydrostatic uplift
      const localStress = Math.max(0, distress - it.seed * 0.18);
      const tiltIntoRiver = localStress * (0.28 + it.seed * 0.22) * -it.side;
      const settleY = -localStress * (0.12 + it.seed * 0.1);
      const drop = (1 - easeOutCubic(localP)) * 0.6;
      const sc = Math.max(0.01, easeOutCubic(localP));

      dummy.position.set(it.x, it.y + drop + settleY, it.z);
      dummy.rotation.set(localStress * (it.seed - 0.5) * 0.18, it.yaw, tiltIntoRiver);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      nodes.rigidWallInst.setMatrixAt(i, dummy.matrix);

      // Fracture wedge / seepage crack appears once rigid wall enters distressed/failing state
      if (localStress > 0.18 && it.seed > 0.24) {
        const crackScale = Math.min(1.25, (localStress - 0.18) * 1.9);
        dummy.position.set(it.x, it.y + settleY + 0.03, it.z);
        dummy.rotation.set(0.24 * (it.seed - 0.5), it.yaw, tiltIntoRiver + 0.32 * (it.seed - 0.5));
        dummy.scale.set(1, crackScale, crackScale);
      } else {
        dummy.position.set(it.x, it.y - 5, it.z);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
      }
      dummy.updateMatrix();
      nodes.rigidCrackInst.setMatrixAt(i, dummy.matrix);
    }

    nodes.rigidWallInst.instanceMatrix.needsUpdate = true;
    nodes.rigidWallInst.computeBoundingSphere();
    nodes.rigidCrackInst.instanceMatrix.needsUpdate = true;
    nodes.rigidCrackInst.computeBoundingSphere();
  };

  const update = (
    targetStage: ContainmentStage,
    elapsedSec: number,
    dt: number,
    options?: ContainmentUpdateOptions,
  ) => {
    if (isDisposed) return;
    const isRigidMode = options?.mode === 'rigid_concrete';
    const rigidDistress = Math.max(0, Math.min(1, options?.rigidDistress ?? 0));

    if (!built) {
      if (targetStage === 0 && !isRigidMode) return;
      ensureBuilt();
    }
    const nodes = built!;
    const safeDt = Math.min(0.1, Math.max(0.001, dt));

    // Rigid concrete wall build / distress update
    const rigidGoal = isRigidMode ? 1 : 0;
    const rigidChanged =
      Math.abs(rigidGoal - rigidBuildProg) > 0.0005 ||
      (isRigidMode && Math.abs(rigidDistress - lastRigidDistress) > 0.01);
    if (rigidChanged) {
      const speed = rigidGoal > rigidBuildProg ? 0.82 : 1.9;
      rigidBuildProg =
        rigidGoal > rigidBuildProg
          ? Math.min(1, rigidBuildProg + safeDt * speed)
          : Math.max(0, rigidBuildProg - safeDt * speed);
      lastRigidDistress = rigidDistress;
      nodes.rigidConcreteGroup.visible = rigidBuildProg > 0.002;
      applyRigidWallPose(nodes, rigidBuildProg, rigidDistress);
    }

    const effectiveStage: ContainmentStage = isRigidMode ? 0 : targetStage;

    for (let s = 1; s <= 5; s++) {
      const goal = effectiveStage >= s ? 1 : 0;
      const prev = progress[s];
      if (Math.abs(goal - prev) > 0.0005) {
        const speed = goal > prev ? stageSpeeds[s] : 1.65;
        const next =
          goal > prev
            ? Math.min(1, prev + safeDt * speed)
            : Math.max(0, prev - safeDt * speed);
        progress[s] = next;

        if (s === 1) {
          nodes.stage1Group.visible = next > 0.002;
          applyStaggeredInstanced(nodes.renoInst, nodes.renoTransforms, next, 0.25);
        } else if (s === 2) {
          nodes.stage2Group.visible = next > 0.002;
          // Lower course builds first (0..0.65), upper stepped course follows (0.30..1.0)!
          const lowerP = Math.max(0, Math.min(1, next / 0.68));
          const upperP = Math.max(0, Math.min(1, (next - 0.28) / 0.72));
          applyStaggeredInstanced(nodes.gabionLowerInst, nodes.gabionLowerTransforms, lowerP, 0.65);
          applyStaggeredInstanced(nodes.gabionUpperInst, nodes.gabionUpperTransforms, upperP, 0.95);
        } else if (s === 3) {
          nodes.stage3Group.visible = next > 0.002;
          const e = easeOutCubic(next);
          nodes.stage3Group.scale.set(1, Math.max(0.01, e), 1);
          nodes.stage3Group.position.y = (1 - e) * -0.25;
        } else if (s === 4) {
          nodes.stage4Group.visible = next > 0.002;
          const e = easeOutCubic(next);
          nodes.stage4Group.scale.set(1, Math.max(0.01, e), 1);
          nodes.stage4Group.position.y = (1 - e) * -0.3;
        } else if (s === 5) {
          nodes.stage5Group.visible = next > 0.002;
          const e = easeOutBack(next);
          nodes.stage5Group.scale.set(1, Math.max(0.01, e), 1);
        }
      }
    }

    // Subtle live animations on Stage 3 flap gates and Stage 5 telemetry beacons
    if (nodes.stage3Group.visible && progress[3] > 0.5) {
      const sway = Math.sin(elapsedSec * 2.4) * 0.05;
      for (let i = 0; i < nodes.outfallFlaps.length; i++) {
        nodes.outfallFlaps[i].rotation.x = sway * (i % 2 === 0 ? 1 : -1);
      }
    }

    if (nodes.stage5Group.visible && progress[5] > 0.5) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.8);
      nodes.beaconMat.emissiveIntensity = 1.1 + pulse * 1.4;
      const ringScale = 0.75 + ((elapsedSec * 0.85) % 1) * 1.15;
      nodes.scanRingMat.opacity = Math.max(0, (1 - ((elapsedSec * 0.85) % 1)) * 0.75);
      for (let i = 0; i < nodes.scanRings.length; i++) {
        nodes.scanRings[i].scale.setScalar(ringScale);
      }
    }
  };

  const dispose = () => {
    isDisposed = true;
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
    geos.length = 0;
    mats.length = 0;
    texs.length = 0;
    built = null;
  };

  return { group, update, dispose };
}
