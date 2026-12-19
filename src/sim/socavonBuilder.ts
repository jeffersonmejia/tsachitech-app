import * as THREE from 'three';
import { releaseCanvasAfterGpuUpload } from './webglMemory';
import type { SocavonRecord } from '../data/socavonesAndMaterials';

export interface Socavon3DHandle {
  group: THREE.Group;
  sync: (show: boolean, repairedIds: string[]) => void;
  setDynamicFormation: (
    socavonId: string | null,
    formation01: number,
    hideBarricades?: boolean,
  ) => void;
  getAnchorWorld: (id: string) => { x: number; y: number; z: number } | null;
  dispose: () => void;
}

function hashSeed(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Deterministic jagged organic collapse contour used identically by:
 *  - Pass 1: Stencil Portal Mask
 *  - Pass 2: Far-Plane Depth Clear Portal
 *  - Pass 3: Recessed 3D Hollow Cavity Rim & Undercut Walls
 *  - Pass 4: Outer Cracked Asphalt Collar (open in the center)
 * Guarantees millimeter-crisp alignment between the hole cutout and street fractures.
 */
function evalJaggedHoleRadius(angle: number, baseRadius: number, seed: number): number {
  const wobble =
    Math.sin(angle * 3 + seed * 1.1) * 0.115 +
    Math.cos(angle * 5 - seed * 1.7) * 0.072 +
    Math.sin(angle * 8 + seed * 2.3) * 0.042 +
    Math.cos(angle * 13 - seed * 0.6) * 0.022;
  return baseRadius * (1 + wobble);
}

/**
 * Procedural 512x256 vertical cross-section texture for the interior vertical walls
 * of the deep hollow sinkhole:
 *  - Top 0..11%: Crisp cut dark asphalt pavement slab (8 cm cross-section)
 *  - 11..27%: Grey crushed-stone aggregate sub-base
 *  - 27..78%: Wet stratified Santo Domingo red-ochre volcanic clay with water rills
 *  - 78..100%: Deep shadowed damp cavity base
 */
function createStratifiedWallTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Vertical geological strata gradient (high contrast so deep hollow depth pops from every angle)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#14171d'); // Sharp dark broken asphalt upper cut
  grad.addColorStop(0.085, '#252b34'); // Asphalt slab bottom
  grad.addColorStop(0.105, '#c8c0b2'); // Crisp bright crushed-stone & concrete sub-base
  grad.addColorStop(0.24, '#9a9184'); // Lower aggregate sub-base
  grad.addColorStop(0.28, '#c86634'); // Upper Santo Domingo red-ochre volcanic clay
  grad.addColorStop(0.50, '#96421d'); // Saturated mid volcanic clay
  grad.addColorStop(0.72, '#5a240f'); // Wet dark lower clay
  grad.addColorStop(0.88, '#230e07'); // Deep undercut shadow
  grad.addColorStop(1.0, '#090504'); // Deep pit abyss
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Horizontal soil/geological strata bands
  for (let b = 0; b < 14; b++) {
    const y = h * (0.28 + (b / 14) * 0.62);
    ctx.strokeStyle = b % 2 === 0 ? 'rgba(18, 8, 4, 0.28)' : 'rgba(176, 98, 52, 0.22)';
    ctx.lineWidth = 2 + hashSeed(b * 6.3) * 4;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const yy = y + Math.sin((x / w) * Math.PI * 4 + b) * 3.5;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Crushed-stone aggregate pebbles inside the sub-base band (10%..26% height)
  for (let i = 0; i < 620; i++) {
    const px = hashSeed(i * 4.7) * w;
    const py = h * (0.105 + hashSeed(i * 8.1) * 0.16);
    const sz = 1.6 + hashSeed(i * 11.9) * 3.6;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(198, 192, 180, 0.72)'
        : i % 3 === 1
          ? 'rgba(116, 110, 98, 0.75)'
          : 'rgba(42, 38, 34, 0.72)';
    ctx.fillRect(px, py, sz, sz * 0.8);
  }

  // Exposed dark-asphalt mineral grit in top 10% cut cross-section
  for (let i = 0; i < 260; i++) {
    const px = hashSeed(i * 9.3 + 4) * w;
    const py = hashSeed(i * 3.1 + 7) * (h * 0.095);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(148, 163, 184, 0.34)' : 'rgba(10, 12, 16, 0.65)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Vertical stormwater erosion rills & exposed dangling fine roots down the clay wall
  for (let r = 0; r < 54; r++) {
    let rx = (r / 54) * w + (hashSeed(r * 5.7) - 0.5) * 6;
    ctx.beginPath();
    ctx.moveTo(rx, h * 0.24);
    for (let y = h * 0.28; y <= h; y += 14) {
      rx += (hashSeed(r * 13.1 + y) - 0.5) * 4.2;
      ctx.lineTo(rx, y);
    }
    ctx.strokeStyle = r % 3 === 0 ? 'rgba(12, 6, 3, 0.45)' : 'rgba(46, 22, 12, 0.32)';
    ctx.lineWidth = 1.4 + hashSeed(r * 2.9) * 1.8;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural 512x512 annular outer cracked-asphalt apron texture (STRICTLY TRANSPARENT
 * inside the hole opening, radial tensile fractures fading smoothly onto intact pavement).
 */
function createCrackedApronRingTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;

  ctx.clearRect(0, 0, size, size);

  // Dusty fractured pavement ring around the open collapse edge
  const ringGrad = ctx.createRadialGradient(cx, cy, size * 0.23, cx, cy, size * 0.495);
  ringGrad.addColorStop(0.0, 'rgba(20, 22, 26, 0.96)'); // Dark crisp broken edge lip
  ringGrad.addColorStop(0.14, 'rgba(54, 58, 65, 0.88)'); // Fractured asphalt border
  ringGrad.addColorStop(0.48, 'rgba(72, 74, 78, 0.54)'); // Dusty crushed aggregate scatter
  ringGrad.addColorStop(0.82, 'rgba(68, 66, 62, 0.16)');
  ringGrad.addColorStop(1.0, 'rgba(68, 66, 62, 0.0)');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.495, 0, Math.PI * 2);
  ctx.fill();

  // Radial tensile fracture cracks radiating outward from the broken lip
  for (let c = 0; c < 24; c++) {
    const baseAng = (c / 24) * Math.PI * 2 + hashSeed(c * 4.1) * 0.22;
    let r = size * 0.23;
    let ang = baseAng;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    const segs = 5 + Math.floor(hashSeed(c * 9.7) * 5);
    for (let s = 0; s < segs; s++) {
      r += 11 + hashSeed(c * 13.3 + s * 3.1) * 14;
      ang += (hashSeed(c * 7.1 + s * 5.7) - 0.5) * 0.26;
      ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    }
    ctx.strokeStyle = 'rgba(12, 14, 18, 0.86)';
    ctx.lineWidth = 2.4 - (c % 3) * 0.5;
    ctx.stroke();
  }

  // Scattered gravel/dust crumbs around the broken asphalt rim
  for (let i = 0; i < 520; i++) {
    const a = hashSeed(i * 3.7) * Math.PI * 2;
    const r = size * (0.24 + hashSeed(i * 8.3) * 0.21);
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    const sz = 1.4 + hashSeed(i * 11.1) * 2.8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(164, 158, 148, 0.52)' : 'rgba(36, 34, 32, 0.58)';
    ctx.fillRect(px, py, sz, sz);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural high-contrast yellow & black diagonal hazard barricade stripe texture
 * (vallas de seguridad municipal en obras viales de Santo Domingo).
 */
function createHazardBarricadeTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#111827';
  const stripeW = 28;
  for (let x = -h; x < w + h; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW - h * 0.75, h);
    ctx.lineTo(x - h * 0.75, h);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural fresh repaired municipal asphalt/concrete patch texture with saw-cut seams.
 */
function createRepairedPatchTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e242b';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#47505a';
  ctx.fillRect(10, 10, size - 20, size - 20);

  for (let i = 0; i < 1800; i++) {
    const px = 12 + hashSeed(i * 3.9) * (size - 24);
    const py = 12 + hashSeed(i * 7.3) * (size - 24);
    const r = 1 + hashSeed(i * 2.1) * 1.8;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(226,232,240,0.16)' : 'rgba(15,23,42,0.22)';
    ctx.fillRect(px, py, r, r);
  }

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(size * 0.36, size * 0.36, size * 0.28, size * 0.28);
  ctx.fillStyle = '#334155';
  ctx.fillRect(size * 0.38, size * 0.38, size * 0.24, size * 0.24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Pass 1 & Pass 2 geometry: exact jagged organic opening cap polygon seated flush on pavement.
 */
function buildPortalOpeningDiskGeometry(
  baseRadius: number,
  seed: number,
  segs = 44,
): THREE.BufferGeometry {
  const positions: number[] = [0, 0.014, 0];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const r = evalJaggedHoleRadius(a, baseRadius, seed);
    positions.push(Math.cos(a) * r, 0.014, Math.sin(a) * r);
  }

  for (let i = 1; i <= segs; i++) {
    // Upward-facing (+Y) winding
    indices.push(0, i + 1, i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pass 3 geometry: Deep vertical cutaway shaft plunging beneath the street with crisp
 * broken-asphalt thickness, slight undercut cavity widening beneath the pavement,
 * and steep eroded Santo Domingo volcanic clay walls.
 */
function buildHollowPitShaftGeometry(
  baseRadius: number,
  pitDepth: number,
  seed: number,
  segs = 44,
): THREE.BufferGeometry {
  const profile: Array<{ rScale: number; y: number; v: number; ao: number }> = [
    { rScale: 1.0, y: 0.014, v: 0.0, ao: 1.0 }, // Sharp broken asphalt upper lip
    { rScale: 0.992, y: -0.052, v: 0.095, ao: 0.96 }, // Vertical 10cm asphalt slab cut edge
    { rScale: 1.045, y: -0.135, v: 0.23, ao: 0.92 }, // Exposed bright crushed-stone sub-base
    { rScale: 1.13, y: -pitDepth * 0.42, v: 0.48, ao: 0.78 }, // Undercut soil cavity beneath road!
    { rScale: 1.09, y: -pitDepth * 0.76, v: 0.78, ao: 0.48 }, // Saturated volcanic red clay wall
    { rScale: 0.95, y: -pitDepth, v: 1.0, ao: 0.22 }, // Steep lower wall meeting dark floor
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const stride = segs + 1;

  for (let ri = 0; ri < profile.length; ri++) {
    const p = profile[ri];
    for (let si = 0; si <= segs; si++) {
      const a = (si / segs) * Math.PI * 2;
      const holeR = evalJaggedHoleRadius(a, baseRadius, seed);
      // Directional sunlit-wall contrast so one inner wall catches daylight while the opposite wall sits in shadow
      const sunSide = 0.82 + 0.24 * Math.cos(a - 0.85);
      const wallRough =
        ri >= 2 && ri <= 4
          ? 1 + Math.sin(a * 7 + ri * 2.1 + seed) * 0.038 + Math.cos(a * 11 - ri) * 0.022
          : 1;
      const r = holeR * p.rScale * wallRough;
      positions.push(Math.cos(a) * r, p.y, Math.sin(a) * r);
      uvs.push((si / segs) * 2.0, p.v);
      const shade = Math.min(1, p.ao * sunSide);
      colors.push(shade, shade, shade);
    }
  }

  // Inward-facing triangles (visible from above looking down INTO the hollow pit)
  for (let ri = 0; ri < profile.length - 1; ri++) {
    for (let si = 0; si < segs; si++) {
      const a = ri * stride + si;
      const b = a + 1;
      const c = (ri + 1) * stride + si;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pass 4 geometry: Annular cracked-asphalt collar with a completely open center hole
 * matching the exact jagged portal contour.
 */
function buildCrackedApronRingGeometry(
  innerBaseRadius: number,
  outerBaseRadius: number,
  seed: number,
  segs = 44,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = segs + 1;

  for (let ri = 0; ri < 2; ri++) {
    for (let si = 0; si <= segs; si++) {
      const a = (si / segs) * Math.PI * 2;
      const r =
        ri === 0
          ? evalJaggedHoleRadius(a, innerBaseRadius * 0.995, seed)
          : evalJaggedHoleRadius(a, outerBaseRadius, seed * 0.7 + 0.5);
      const y = ri === 0 ? 0.017 : 0.008;
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);

      const uvR = ri === 0 ? 0.24 : 0.495;
      uvs.push(0.5 + Math.cos(a) * uvR, 0.5 + Math.sin(a) * uvR);
    }
  }

  for (let si = 0; si < segs; si++) {
    const a = si;
    const b = si + 1;
    const c = stride + si;
    const d = stride + si + 1;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds millimeter-accurate, true hollow 3D sinkholes (socavones) using a 3-pass WebGL
 * Stencil Portal Cutout so every sinkhole cuts a genuine deep 3D hole straight through the
 * street/riverbank surface — exposing stratified volcanic clay walls, overhanging cut asphalt,
 * ruptured concrete storm-drain pipes, dangling rebar, fallen chunks, and deep seepage water.
 */
export function buildRealisticSocavonesLayer(
  socavones: SocavonRecord[],
  projectLatLon: (lat: number, lon: number) => { x: number; y: number; z: number },
  sampleSurfaceY: (wx: number, wz: number) => number,
  maxAniso: number,
): Socavon3DHandle {
  const group = new THREE.Group();
  group.name = 'ZaracayRealisticSocavones';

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

  const wallTex = trackTex(createStratifiedWallTexture(maxAniso));
  const apronTex = trackTex(createCrackedApronRingTexture(maxAniso));
  const barricadeTex = trackTex(createHazardBarricadeTexture(maxAniso));
  const patchTex = trackTex(createRepairedPatchTexture(maxAniso));

  // Shared detail geometries
  const slabGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.036, 0.11));
  const fallenChunkGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.042, 0.12));
  const pipeOuterGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.28, 14));
  pipeOuterGeo.rotateZ(Math.PI / 2);
  const pipeInnerBoreGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.286, 12));
  pipeInnerBoreGeo.rotateZ(Math.PI / 2);
  const pitFloorGeo = trackGeo(new THREE.CircleGeometry(0.46, 24));
  pitFloorGeo.rotateX(-Math.PI / 2);
  const pitWaterGeo = trackGeo(new THREE.CircleGeometry(0.36, 22));
  pitWaterGeo.rotateX(-Math.PI / 2);
  const rebarGeo = trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.16, 5));
  rebarGeo.rotateZ(Math.PI / 2);

  // Municipal sawhorse hazard barricade geometries
  const barBoardGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.1, 0.025));
  const barLegGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.26, 0.022));
  const tapeGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.022, 0.008));

  // Two-tone realistic traffic cone geometries
  const coneBaseGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.016, 0.095));
  const coneBodyGeo = trackGeo(new THREE.ConeGeometry(0.038, 0.14, 10));
  const coneCollarGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.029, 0.026, 10));

  // Repaired patch geometry (crisp saw-cut rectangular municipal repair)
  const patchGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.022, 0.74));

  // Shared non-stencil surface materials (Pass 4 + Repaired state)
  const apronMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: apronTex,
      transparent: true,
      alphaTest: 0.04,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    }),
  );
  const surfaceAsphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x31363d,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const barricadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: barricadeTex,
      roughness: 0.55,
      metalness: 0.06,
    }),
  );
  const steelLegMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.52,
      metalness: 0.6,
    }),
  );
  const coneOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.42,
      metalness: 0.04,
    }),
  );
  const coneWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.22,
      roughness: 0.3,
    }),
  );
  const coneBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const patchMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: patchTex,
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );

  const buildSawhorseBarricade = (): THREE.Group => {
    const b = new THREE.Group();
    const board = new THREE.Mesh(barBoardGeo, barricadeMat);
    board.position.y = 0.21;
    board.castShadow = true;
    board.renderOrder = 13;
    b.add(board);
    for (const lx of [-0.18, 0.18]) {
      for (const tilt of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(barLegGeo, steelLegMat);
        leg.position.set(lx, 0.125, tilt * 0.22);
        leg.rotation.x = tilt;
        leg.renderOrder = 13;
        b.add(leg);
      }
    }
    return b;
  };

  const buildTrafficCone = (): THREE.Group => {
    const c = new THREE.Group();
    const base = new THREE.Mesh(coneBaseGeo, coneBaseMat);
    base.position.y = 0.008;
    base.renderOrder = 13;
    const body = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
    body.position.y = 0.082;
    body.castShadow = true;
    body.renderOrder = 13;
    const collar = new THREE.Mesh(coneCollarGeo, coneWhiteMat);
    collar.position.y = 0.105;
    collar.renderOrder = 13;
    c.add(base, body, collar);
    return c;
  };

  interface NodeEntry {
    id: string;
    anchor: { x: number; y: number; z: number };
    activeGroup: THREE.Group;
    holeCoreGroup: THREE.Group;
    apronGroup: THREE.Group;
    barricadesGroup: THREE.Group;
    repairedGroup: THREE.Group;
  }

  const nodes: NodeEntry[] = [];

  socavones.forEach((soc, idx) => {
    const hasWorldPos = Array.isArray(soc.worldPos);
    const p = hasWorldPos
      ? { x: soc.worldPos![0], y: soc.worldPos![1], z: soc.worldPos![2] }
      : projectLatLon(soc.lat, soc.lon);
    // Fit exact local street plane across the crater width so sloped roads NEVER bury Pass 1 stencil disk
    const probeR = 0.48;
    const surfY = hasWorldPos
      ? p.y + 0.012
      : (() => {
          const yC = sampleSurfaceY(p.x, p.z);
          const yPosX = sampleSurfaceY(p.x + probeR, p.z);
          const yNegX = sampleSurfaceY(p.x - probeR, p.z);
          const yPosZ = sampleSurfaceY(p.x, p.z + probeR);
          const yNegZ = sampleSurfaceY(p.x, p.z - probeR);
          return Math.max(yC, (yPosX + yNegX + yPosZ + yNegZ) * 0.25) + 0.012;
        })();
    const slopeX = hasWorldPos
      ? 0
      : Math.max(
          -0.22,
          Math.min(
            0.22,
            Math.atan2(sampleSurfaceY(p.x + probeR, p.z) - sampleSurfaceY(p.x - probeR, p.z), probeR * 2),
          ),
        );
    const slopeZ = hasWorldPos
      ? 0
      : Math.max(
          -0.22,
          Math.min(
            0.22,
            Math.atan2(sampleSurfaceY(p.x, p.z + probeR) - sampleSurfaceY(p.x, p.z - probeR), probeR * 2),
          ),
        );

    const scale =
      soc.id === 'socavon_sueno_bolivar'
        ? 1.72
        : 0.96 + Math.min(0.58, soc.diameterM * 0.11);
    const pitDepth =
      soc.id === 'socavon_sueno_bolivar'
        ? 1.08
        : Math.max(0.68, Math.min(0.96, soc.depthM * 0.3));
    const holeBaseRadius = 0.39;
    const shapeSeed = idx * 3.71 + 1.3;
    // Unique 8-bit stencil reference per sinkhole (1..254) prevents any screen-space bleed
    const stencilRef = (idx % 250) + 1;

    const holder = new THREE.Group();
    holder.position.set(p.x, surfY, p.z);
    holder.rotation.order = 'XZY';
    holder.rotation.x = slopeZ;
    holder.rotation.z = -slopeX;
    // Keep Av. 29 de Mayo and Redondel Sueño de Bolívar sinkholes aligned cleanly along their avenues
    holder.rotation.y =
      soc.id === 'socavon_29_de_mayo'
        ? 0
        : soc.id === 'socavon_sueno_bolivar'
          ? -0.22
          : hashSeed(idx * 17.3 + 2.1) * Math.PI * 2;
    holder.scale.setScalar(scale);

    // ---------------------------------------------------------
    // ACTIVE HOLLOW 3D SINKHOLE (3-PASS STENCIL PORTAL + RIM)
    // ---------------------------------------------------------
    const activeGroup = new THREE.Group();
    const holeCoreGroup = new THREE.Group();
    const apronGroup = new THREE.Group();
    const barricadesGroup = new THREE.Group();
    activeGroup.add(holeCoreGroup, apronGroup, barricadesGroup);

    const portalDiskGeo = trackGeo(buildPortalOpeningDiskGeometry(holeBaseRadius, shapeSeed));
    const pitShaftGeo = trackGeo(buildHollowPitShaftGeometry(holeBaseRadius, pitDepth, shapeSeed));
    const apronRingGeo = trackGeo(
      buildCrackedApronRingGeometry(holeBaseRadius, holeBaseRadius * 1.92, shapeSeed),
    );

    // PASS 1 (renderOrder = 10): Stamp stencilRef ONLY inside the millimeter-crisp hole silhouette
    const stencilMaskMat = trackMat(
      new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -8,
        polygonOffsetUnits: -8,
        stencilWrite: true,
        stencilWriteMask: 0xff,
        stencilRef,
        stencilFunc: THREE.AlwaysStencilFunc,
        stencilFail: THREE.KeepStencilOp,
        stencilZFail: THREE.KeepStencilOp,
        stencilZPass: THREE.ReplaceStencilOp,
      }),
    );
    const portalMaskMesh = new THREE.Mesh(portalDiskGeo, stencilMaskMat);
    portalMaskMesh.renderOrder = 10;
    holeCoreGroup.add(portalMaskMesh);

    // PASS 2 (renderOrder = 11): Reset depth buffer to far-plane EXCLUSIVELY inside stencilRef
    const depthResetMat = trackMat(
      new THREE.ShaderMaterial({
        vertexShader: `
          void main() {
            vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            clip.z = clip.w * 0.99999;
            gl_Position = clip;
          }
        `,
        fragmentShader: `
          void main() {
            gl_FragColor = vec4(0.0);
          }
        `,
        colorWrite: false,
        depthTest: true,
        depthWrite: true,
        depthFunc: THREE.AlwaysDepth,
        stencilWrite: true,
        stencilWriteMask: 0x00,
        stencilRef,
        stencilFunc: THREE.EqualStencilFunc,
        stencilFail: THREE.KeepStencilOp,
        stencilZFail: THREE.KeepStencilOp,
        stencilZPass: THREE.KeepStencilOp,
      }),
    );
    const depthResetMesh = new THREE.Mesh(portalDiskGeo, depthResetMat);
    depthResetMesh.renderOrder = 11;
    holeCoreGroup.add(depthResetMesh);

    // Helper for Pass 3 interior materials (read-only stencil test = stencilRef, true 3D depth)
    const stencilInteriorProps = {
      depthTest: true,
      depthWrite: true,
      stencilWrite: true,
      stencilWriteMask: 0x00,
      stencilRef,
      stencilFunc: THREE.EqualStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.KeepStencilOp,
    } as const;

    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: wallTex,
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
        side: THREE.DoubleSide,
        ...stencilInteriorProps,
      }),
    );
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x160d09,
        roughness: 0.96,
        metalness: 0.02,
        ...stencilInteriorProps,
      }),
    );
    const waterPitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a2016,
        roughness: 0.09,
        metalness: 0.28,
        envMapIntensity: 0.85,
        ...stencilInteriorProps,
      }),
    );
    const innerPipeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8d939a,
        roughness: 0.86,
        metalness: 0.05,
        ...stencilInteriorProps,
      }),
    );
    const pipeBoreMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x060708,
        ...stencilInteriorProps,
      }),
    );
    const innerSlabMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2c3036,
        roughness: 0.95,
        metalness: 0.02,
        ...stencilInteriorProps,
      }),
    );
    const innerRebarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7a341b,
        roughness: 0.78,
        metalness: 0.48,
        ...stencilInteriorProps,
      }),
    );

    // PASS 3 (renderOrder = 12): True Deep 3D Hollow Cavity Interior
    const shaftMesh = new THREE.Mesh(pitShaftGeo, wallMat);
    shaftMesh.renderOrder = 12;
    holeCoreGroup.add(shaftMesh);

    const floorMesh = new THREE.Mesh(pitFloorGeo, floorMat);
    floorMesh.position.y = -pitDepth + 0.008;
    floorMesh.scale.setScalar(1.22);
    floorMesh.renderOrder = 12;
    holeCoreGroup.add(floorMesh);

    const pitWaterMesh = new THREE.Mesh(pitWaterGeo, waterPitMat);
    pitWaterMesh.position.y = -pitDepth + 0.068;
    pitWaterMesh.scale.setScalar(1.18);
    pitWaterMesh.renderOrder = 12;
    holeCoreGroup.add(pitWaterMesh);

    // Dual ruptured concrete stormwater pipes jutting from opposite clay walls into the dark void
    const pipeAngle = soc.id === 'socavon_29_de_mayo' ? 0.35 : hashSeed(idx * 5.1) * Math.PI * 2;
    const pipeY = -Math.min(0.32, pitDepth * 0.44);
    for (const sideMul of [1, -1]) {
      const angP = sideMul > 0 ? pipeAngle : pipeAngle + Math.PI + 0.14;
      const pipeGroup = new THREE.Group();
      pipeGroup.position.set(Math.cos(angP) * 0.31, pipeY + (sideMul > 0 ? 0 : -0.05), Math.sin(angP) * 0.31);
      pipeGroup.rotation.y = -angP;
      pipeGroup.rotation.z = -0.16;
      const pipeOuter = new THREE.Mesh(pipeOuterGeo, innerPipeMat);
      pipeOuter.renderOrder = 12;
      const pipeBore = new THREE.Mesh(pipeInnerBoreGeo, pipeBoreMat);
      pipeBore.renderOrder = 12;
      pipeGroup.add(pipeOuter, pipeBore);
      holeCoreGroup.add(pipeGroup);
    }

    // Fallen jagged asphalt slabs resting at the bottom of the deep hole
    for (let f = 0; f < 5; f++) {
      const fa = (f / 5) * Math.PI * 2 + hashSeed(idx * 9 + f * 3.3) * 0.7;
      const fr = 0.05 + hashSeed(idx * 4 + f * 7.1) * 0.16;
      const chunk = new THREE.Mesh(fallenChunkGeo, innerSlabMat);
      chunk.position.set(
        Math.cos(fa) * fr,
        -pitDepth + 0.045 + hashSeed(f * 5.2) * 0.035,
        Math.sin(fa) * fr,
      );
      chunk.rotation.set(
        (hashSeed(f * 11.3) - 0.5) * 0.75,
        fa,
        (hashSeed(f * 15.7) - 0.5) * 0.75,
      );
      chunk.scale.set(
        0.65 + hashSeed(f * 2.7) * 0.65,
        1,
        0.65 + hashSeed(f * 6.9) * 0.65,
      );
      chunk.renderOrder = 12;
      holeCoreGroup.add(chunk);
    }

    // Dangling rusted steel rebar protruding from the cut asphalt slab into the dark void
    for (let r = 0; r < 6; r++) {
      const ra = (r / 6) * Math.PI * 2 + hashSeed(idx * 13 + r * 4.7) * 0.4;
      const lipR = evalJaggedHoleRadius(ra, holeBaseRadius, shapeSeed);
      const rebar = new THREE.Mesh(rebarGeo, innerRebarMat);
      rebar.position.set(
        Math.cos(ra) * (lipR - 0.03),
        -0.032 - hashSeed(r * 3.9) * 0.015,
        Math.sin(ra) * (lipR - 0.03),
      );
      rebar.rotation.y = -ra + (hashSeed(r * 8.2) - 0.5) * 0.25;
      rebar.rotation.z = -0.22 - hashSeed(r * 6.4) * 0.28;
      rebar.renderOrder = 12;
      holeCoreGroup.add(rebar);
    }

    // PASS 4 (renderOrder = 13): Surface Cracked-Asphalt Collar, Overhanging Chunks & Barricades
    const apronMesh = new THREE.Mesh(apronRingGeo, apronMat);
    apronMesh.receiveShadow = true;
    apronMesh.renderOrder = 13;
    apronGroup.add(apronMesh);

    // Buckled broken-asphalt rim chunks hugging the outer edge (leaving center 100% open)
    const rimChunkCount = 6;
    for (let s = 0; s < rimChunkCount; s++) {
      const ang = (s / rimChunkCount) * Math.PI * 2 + hashSeed(idx * 11 + s * 5.3) * 0.35;
      const lipR = evalJaggedHoleRadius(ang, holeBaseRadius, shapeSeed);
      const dist = lipR + 0.065;
      const slab = new THREE.Mesh(slabGeo, surfaceAsphaltMat);
      slab.position.set(
        Math.cos(ang) * dist,
        0.008 + hashSeed(s * 9.1) * 0.012,
        Math.sin(ang) * dist,
      );
      slab.rotation.set(
        Math.sin(ang) * (0.14 + hashSeed(s * 4.7) * 0.16),
        ang + 0.35,
        -Math.cos(ang) * (0.14 + hashSeed(s * 6.1) * 0.16),
      );
      slab.scale.set(0.65 + hashSeed(s * 13.7) * 0.5, 0.85, 0.65 + hashSeed(s * 17.1) * 0.5);
      slab.castShadow = true;
      slab.receiveShadow = true;
      slab.renderOrder = 13;
      apronGroup.add(slab);
    }

    // Municipal yellow-black sawhorse barricades placed cleanly on the North/East flanks
    // so the gaping open pit remains 100% unobstructed from both the camera and approaching bus
    const barA = buildSawhorseBarricade();
    barA.position.set(0, 0.012, -0.72);
    barA.rotation.y = Math.PI - 0.1;
    barricadesGroup.add(barA);

    const barB = buildSawhorseBarricade();
    barB.position.set(0.68, 0.012, 0.04);
    barB.rotation.y = Math.PI / 2 + 0.08;
    barricadesGroup.add(barB);

    // Four two-tone reflective traffic cones framing the outer collapsed perimeter
    const coneCoords: Array<[number, number]> = [
      [0.64, 0.56],
      [-0.64, 0.56],
      [0.64, -0.56],
      [-0.64, -0.56],
    ];
    for (const [cx, cz] of coneCoords) {
      const cone = buildTrafficCone();
      cone.position.set(cx, 0.012, cz);
      barricadesGroup.add(cone);
    }

    const tapeNorth = new THREE.Mesh(tapeGeo, barricadeMat);
    tapeNorth.position.set(0.64, 0.12, 0);
    tapeNorth.rotation.y = Math.PI / 2;
    tapeNorth.renderOrder = 13;
    barricadesGroup.add(tapeNorth);

    // ---------------------------------------------------------
    // REPAIRED STRUCTURAL PATCH STATE
    // ---------------------------------------------------------
    const repairedGroup = new THREE.Group();
    repairedGroup.visible = false;
    const patchMesh = new THREE.Mesh(patchGeo, patchMat);
    patchMesh.position.y = 0.011;
    patchMesh.receiveShadow = true;
    patchMesh.renderOrder = 13;
    repairedGroup.add(patchMesh);

    holder.add(activeGroup, repairedGroup);
    group.add(holder);

    nodes.push({
      id: soc.id,
      anchor: { x: p.x, y: surfY + 0.004, z: p.z },
      activeGroup,
      holeCoreGroup,
      apronGroup,
      barricadesGroup,
      repairedGroup,
    });
  });

  let lastShow = true;
  let lastRepairedIds: string[] = [];
  let dynamicTargetId: string | null = null;
  let dynamicFormation01 = 1;
  let dynamicHideBarricades = false;

  const applyAllNodes = () => {
    group.visible = lastShow;
    if (!lastShow) return;
    const repairedSet = new Set(lastRepairedIds);
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const isDynamic = dynamicTargetId !== null && n.id === dynamicTargetId;
      if (isDynamic) {
        n.repairedGroup.visible = false;
        const f = Math.max(0, Math.min(1, dynamicFormation01));
        if (f <= 0.002) {
          // Road is 100% intact before sudden collapse begins!
          n.activeGroup.visible = false;
        } else {
          n.activeGroup.visible = true;
          const coreXZ = Math.max(0.03, f);
          const coreY = 0.15 + 0.85 * f;
          n.holeCoreGroup.visible = f >= 0.03;
          n.holeCoreGroup.scale.set(coreXZ, coreY, coreXZ);
          const apronS = 0.25 + 0.75 * Math.min(1, f * 1.18);
          n.apronGroup.visible = true;
          n.apronGroup.scale.set(apronS, 1, apronS);
          n.barricadesGroup.visible = !dynamicHideBarricades;
        }
      } else {
        const isRep = repairedSet.has(n.id);
        n.activeGroup.visible = !isRep;
        n.repairedGroup.visible = isRep;
        n.holeCoreGroup.visible = true;
        n.holeCoreGroup.scale.set(1, 1, 1);
        n.apronGroup.visible = true;
        n.apronGroup.scale.set(1, 1, 1);
        n.barricadesGroup.visible = true;
      }
    }
  };

  const sync = (show: boolean, repairedIds: string[]) => {
    lastShow = show;
    lastRepairedIds = repairedIds;
    applyAllNodes();
  };

  const setDynamicFormation = (
    socavonId: string | null,
    formation01: number,
    hideBarricades = false,
  ) => {
    dynamicTargetId = socavonId;
    dynamicFormation01 = formation01;
    dynamicHideBarricades = hideBarricades;
    applyAllNodes();
  };

  const getAnchorWorld = (id: string) => {
    const found = nodes.find((n) => n.id === id);
    return found ? found.anchor : null;
  };

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
    geos.length = 0;
    mats.length = 0;
    texs.length = 0;
  };

  return { group, sync, setDynamicFormation, getAnchorWorld, dispose };
}
