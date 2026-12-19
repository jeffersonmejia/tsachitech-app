import * as THREE from 'three';
import { releaseCanvasAfterGpuUpload } from './webglMemory';
import type { SocavonRecord } from '../data/socavonesAndMaterials';
import { getSocavonSafetyRadiusM, METERS_PER_DEGREE } from './socavonRouting';

export interface Socavon3DHandle {
  group: THREE.Group;
  sync: (show: boolean, repairedIds: string[]) => void;
  getAnchorWorld: (id: string) => { x: number; y: number; z: number } | null;
  dispose: () => void;
}

function hashSeed(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Procedural 512x512 photorealistic top-down sinkhole texture:
 * Outer irregular cracked Santo Domingo asphalt -> crushed grey gravel sub-base ->
 * exposed terracotta-red volcanic clay -> dark wet stormwater cavity.
 */
function createRealisticSinkholeAlbedoTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;

  ctx.clearRect(0, 0, size, size);

  // Irregular ragged outer cracked-asphalt collapse skirt
  const drawOrganicPoly = (
    radiusBase: number,
    seed: number,
    irregularity: number,
    steps = 36,
  ) => {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble =
        Math.sin(a * 3 + seed) * irregularity * 0.45 +
        Math.cos(a * 5 - seed * 1.7) * irregularity * 0.32 +
        Math.sin(a * 9 + seed * 2.3) * irregularity * 0.23;
      const r = radiusBase * (1 + wobble);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // 1. Soft dusty fractured asphalt skirt blending naturally onto road/earth
  const outerGrad = ctx.createRadialGradient(cx, cy, size * 0.24, cx, cy, size * 0.49);
  outerGrad.addColorStop(0, 'rgba(54, 58, 64, 0.96)');
  outerGrad.addColorStop(0.55, 'rgba(62, 65, 70, 0.82)');
  outerGrad.addColorStop(0.85, 'rgba(72, 70, 66, 0.35)');
  outerGrad.addColorStop(1, 'rgba(72, 70, 66, 0.0)');
  ctx.fillStyle = outerGrad;
  drawOrganicPoly(size * 0.46, 1.3, 0.09);
  ctx.fill();

  // Radial tensile cracks shooting across the buckled asphalt apron
  ctx.save();
  for (let c = 0; c < 18; c++) {
    const baseAng = (c / 18) * Math.PI * 2 + hashSeed(c * 4.1) * 0.25;
    let r = size * 0.24;
    let ang = baseAng;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    const segs = 5 + Math.floor(hashSeed(c * 9.7) * 4);
    for (let s = 0; s < segs; s++) {
      r += 12 + hashSeed(c * 13.3 + s * 3.1) * 14;
      ang += (hashSeed(c * 7.1 + s * 5.7) - 0.5) * 0.28;
      ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    }
    ctx.strokeStyle = 'rgba(18, 20, 24, 0.78)';
    ctx.lineWidth = 2.1 - (c % 3) * 0.4;
    ctx.stroke();
  }
  ctx.restore();

  // 2. Exposed crushed stone sub-base rim (concrete/gravel layer beneath asphalt)
  drawOrganicPoly(size * 0.33, 2.7, 0.13);
  ctx.fillStyle = '#7e796f';
  ctx.fill();

  // Gravel aggregate speckles around sub-base
  for (let i = 0; i < 650; i++) {
    const a = hashSeed(i * 3.7) * Math.PI * 2;
    const r = size * (0.22 + hashSeed(i * 8.3) * 0.14);
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    const sz = 1.5 + hashSeed(i * 11.1) * 3.2;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(168,162,150,0.65)' : 'rgba(68,62,56,0.65)';
    ctx.fillRect(px, py, sz, sz);
  }

  // 3. Santo Domingo reddish-brown expansive volcanic clay wall inside crater
  drawOrganicPoly(size * 0.275, 4.1, 0.14);
  const clayGrad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.29);
  clayGrad.addColorStop(0, '#170f0b');
  clayGrad.addColorStop(0.45, '#3b1e12');
  clayGrad.addColorStop(0.78, '#6e381e');
  clayGrad.addColorStop(1, '#8c4b2a');
  ctx.fillStyle = clayGrad;
  ctx.fill();

  // Deep damp shadow void at the very center
  drawOrganicPoly(size * 0.16, 6.2, 0.15);
  const voidGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.18);
  voidGrad.addColorStop(0, '#0a0807');
  voidGrad.addColorStop(0.65, '#1b130e');
  voidGrad.addColorStop(1, 'rgba(56, 30, 18, 0.45)');
  ctx.fillStyle = voidGrad;
  ctx.fill();

  // Soil strata streaks running vertically into the hole
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(20, 12, 8, 0.45)' : 'rgba(146, 86, 52, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * size * 0.13, cy + Math.sin(a) * size * 0.13);
    ctx.lineTo(cx + Math.cos(a) * size * 0.28, cy + Math.sin(a) * size * 0.28);
    ctx.stroke();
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

  // Subtle grime & top/bottom rail border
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

  // Dark bitumen tar seal border around fresh concrete/asphalt fill
  ctx.fillStyle = '#1e242b';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#47505a';
  ctx.fillRect(10, 10, size - 20, size - 20);

  // Fine compacted mineral aggregate grain
  for (let i = 0; i < 1800; i++) {
    const px = 12 + hashSeed(i * 3.9) * (size - 24);
    const py = 12 + hashSeed(i * 7.3) * (size - 24);
    const r = 1 + hashSeed(i * 2.1) * 1.8;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(226,232,240,0.16)' : 'rgba(15,23,42,0.22)';
    ctx.fillRect(px, py, r, r);
  }

  // Fresh square reinforced manhole cover inset in center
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
 * Builds a realistic 3D recessed crater geometry with buckled rim and depressed stratified funnel.
 */
function buildCraterFunnelGeometry(): THREE.BufferGeometry {
  const rings = 7;
  const segs = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Radius fractions & heights (outer sits flush on road surface, rim buckles up slightly, center plunges down)
  const ringProfile: Array<{ r: number; y: number }> = [
    { r: 0.0, y: -0.18 },
    { r: 0.14, y: -0.16 },
    { r: 0.24, y: -0.11 },
    { r: 0.32, y: -0.02 },
    { r: 0.38, y: 0.028 }, // Jagged buckled asphalt lip
    { r: 0.48, y: 0.012 },
    { r: 0.62, y: 0.004 }, // Blends seamlessly onto asphalt/bank surface
  ];

  for (let ri = 0; ri < rings; ri++) {
    const prof = ringProfile[ri];
    for (let si = 0; si <= segs; si++) {
      const a = (si / segs) * Math.PI * 2;
      const organic =
        ri === 0
          ? 1
          : 1 +
            Math.sin(a * 3 + 1.1) * 0.11 +
            Math.cos(a * 5 - 0.7) * 0.07 +
            Math.sin(a * 7 + 2.2) * 0.04;
      const r = prof.r * organic;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const rimJitter = ri === 4 ? (hashSeed(si * 7.3) - 0.5) * 0.018 : 0;
      positions.push(x, prof.y + rimJitter, z);

      const u = 0.5 + (x / (0.62 * 2)) * 0.94;
      const v = 0.5 + (z / (0.62 * 2)) * 0.94;
      uvs.push(u, v);
    }
  }

  const stride = segs + 1;
  for (let ri = 0; ri < rings - 1; ri++) {
    for (let si = 0; si < segs; si++) {
      const a = ri * stride + si;
      const b = a + 1;
      const c = (ri + 1) * stride + si;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds photorealistic, composite 3D sinkholes (socavones) anchored strictly on top of
 * the real street / riverbank surface elevation with broken asphalt slabs, ruptured concrete
 * storm-drain pipes, muddy seepage water, striped yellow/black municipal barricades, and
 * two-tone reflective cones — plus a realistic saw-cut repaired pavement state.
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

  const craterTex = trackTex(createRealisticSinkholeAlbedoTexture(maxAniso));
  const barricadeTex = trackTex(createHazardBarricadeTexture(maxAniso));
  const patchTex = trackTex(createRepairedPatchTexture(maxAniso));

  const craterGeo = trackGeo(buildCraterFunnelGeometry());
  const slabGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.032, 0.13));
  const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.24, 12));
  pipeGeo.rotateZ(Math.PI / 2);
  const puddleGeo = trackGeo(new THREE.CircleGeometry(0.17, 16));
  puddleGeo.rotateX(-Math.PI / 2);
  const rebarGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.17, 5));
  rebarGeo.rotateZ(Math.PI / 2);

  // Municipal sawhorse hazard barricade geometries
  const barBoardGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.1, 0.025));
  const barLegGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.26, 0.022));
  const tapeGeo = trackGeo(new THREE.BoxGeometry(0.74, 0.022, 0.008));

  // Two-tone realistic traffic cone geometries (black rubber base + orange body + white collar)
  const coneBaseGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.016, 0.095));
  const coneBodyGeo = trackGeo(new THREE.ConeGeometry(0.038, 0.14, 10));
  const coneCollarGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.029, 0.026, 10));

  // Repaired patch geometry (crisp saw-cut rectangular municipal repair)
  const patchGeo = trackGeo(new THREE.BoxGeometry(0.86, 0.024, 0.72));

  const craterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: craterTex,
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  const brokenAsphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x383d44,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const concretePipeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f969e,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const puddleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2f22,
      roughness: 0.14,
      metalness: 0.22,
      envMapIntensity: 0.65,
    }),
  );
  const rebarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c341d,
      roughness: 0.78,
      metalness: 0.45,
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
    b.add(board);
    for (const lx of [-0.18, 0.18]) {
      for (const tilt of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(barLegGeo, steelLegMat);
        leg.position.set(lx, 0.125, tilt * 0.22);
        leg.rotation.x = tilt;
        b.add(leg);
      }
    }
    return b;
  };

  const buildTrafficCone = (): THREE.Group => {
    const c = new THREE.Group();
    const base = new THREE.Mesh(coneBaseGeo, coneBaseMat);
    base.position.y = 0.008;
    const body = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
    body.position.y = 0.082;
    body.castShadow = true;
    const collar = new THREE.Mesh(coneCollarGeo, coneWhiteMat);
    collar.position.y = 0.105;
    c.add(base, body, collar);
    return c;
  };

  interface NodeEntry {
    id: string;
    anchor: { x: number; y: number; z: number };
    activeGroup: THREE.Group;
    repairedGroup: THREE.Group;
    exclusionRing: THREE.LineLoop;
  }

  const nodes: NodeEntry[] = [];

  socavones.forEach((soc, idx) => {
    const p = projectLatLon(soc.lat, soc.lon);
    // Sit cleanly ON TOP of the actual road ribbon or terrain surface so asphalt NEVER hides it!
    const surfY = sampleSurfaceY(p.x, p.z);
    const scale = 0.92 + Math.min(0.65, soc.diameterM * 0.11);

    const holder = new THREE.Group();
    holder.position.set(p.x, surfY + 0.015, p.z);
    holder.rotation.y = hashSeed(idx * 17.3 + 2.1) * Math.PI * 2;
    holder.scale.setScalar(scale);

    // ---------------------------------------------------------
    // ACTIVE COLLAPSED SINKHOLE STATE
    // ---------------------------------------------------------
    const activeGroup = new THREE.Group();

    // 1. Stratified recessed crater funnel with cracked asphalt skirt
    const craterMesh = new THREE.Mesh(craterGeo, craterMat);
    craterMesh.receiveShadow = true;
    craterMesh.renderOrder = 3;
    activeGroup.add(craterMesh);

    // 2. Murky groundwater seepage puddle inside cavity bottom
    const puddle = new THREE.Mesh(puddleGeo, puddleMat);
    puddle.position.y = -0.11;
    activeGroup.add(puddle);

    // 3. Ruptured concrete stormwater pipe exposed inside the side wall of the cavity
    const pipe = new THREE.Mesh(pipeGeo, concretePipeMat);
    pipe.position.set(-0.16, -0.075, 0.03);
    pipe.rotation.y = 0.35;
    pipe.rotation.z = -0.14;
    activeGroup.add(pipe);

    // 4. Jagged broken asphalt slabs tilting inward into the void + exposed rusty rebar
    const slabCount = 7;
    for (let s = 0; s < slabCount; s++) {
      const ang = (s / slabCount) * Math.PI * 2 + hashSeed(idx * 11 + s * 5.3) * 0.35;
      const dist = 0.25 + hashSeed(idx * 7 + s * 3.1) * 0.09;
      const slab = new THREE.Mesh(slabGeo, brokenAsphaltMat);
      slab.position.set(
        Math.cos(ang) * dist,
        -0.015 + hashSeed(s * 9.1) * 0.025,
        Math.sin(ang) * dist,
      );
      slab.rotation.set(
        Math.sin(ang) * (0.28 + hashSeed(s * 4.7) * 0.32),
        ang + 0.4,
        -Math.cos(ang) * (0.28 + hashSeed(s * 6.1) * 0.32),
      );
      const sx = 0.7 + hashSeed(s * 13.7) * 0.65;
      const sz = 0.7 + hashSeed(s * 17.1) * 0.65;
      slab.scale.set(sx, 1, sz);
      slab.castShadow = true;
      slab.receiveShadow = true;
      activeGroup.add(slab);

      if (s % 2 === 0) {
        const rebar = new THREE.Mesh(rebarGeo, rebarMat);
        rebar.position.set(Math.cos(ang) * (dist - 0.05), -0.008, Math.sin(ang) * (dist - 0.05));
        rebar.rotation.y = -ang;
        rebar.rotation.z = -0.18;
        activeGroup.add(rebar);
      }
    }

    // 5. Two striped municipal yellow-black sawhorse barricades framing the sinkhole
    const barA = buildSawhorseBarricade();
    barA.position.set(0, 0.005, 0.56);
    barA.rotation.y = 0.12;
    activeGroup.add(barA);

    const barB = buildSawhorseBarricade();
    barB.position.set(0, 0.005, -0.56);
    barB.rotation.y = Math.PI - 0.15;
    activeGroup.add(barB);

    // 6. Four realistic two-tone traffic cones with reflective white collars + hazard tape
    const coneCoords: Array<[number, number]> = [
      [0.48, 0.42],
      [-0.48, 0.42],
      [0.48, -0.42],
      [-0.48, -0.42],
    ];
    for (const [cx, cz] of coneCoords) {
      const cone = buildTrafficCone();
      cone.position.set(cx, 0.005, cz);
      activeGroup.add(cone);
    }

    // Side caution-tape ribbons connecting left & right cone pairs
    for (const tx of [-0.48, 0.48]) {
      const tape = new THREE.Mesh(tapeGeo, barricadeMat);
      tape.position.set(tx, 0.11, 0);
      tape.rotation.y = Math.PI / 2;
      activeGroup.add(tape);
    }

    // ---------------------------------------------------------
    // REPAIRED STRUCTURAL PATCH STATE
    // ---------------------------------------------------------
    const repairedGroup = new THREE.Group();
    repairedGroup.visible = false;
    const patchMesh = new THREE.Mesh(patchGeo, patchMat);
    patchMesh.position.y = 0.012;
    patchMesh.receiveShadow = true;
    patchMesh.renderOrder = 3;
    repairedGroup.add(patchMesh);

    holder.add(activeGroup, repairedGroup);
    group.add(holder);

    const radiusM = getSocavonSafetyRadiusM(soc);
    const ringPoints = Array.from({ length: 64 }, (_, i) => {
      const angle = i / 64 * Math.PI * 2;
      const lat = soc.lat + Math.sin(angle) * radiusM / METERS_PER_DEGREE;
      const lon = soc.lon + Math.cos(angle) * radiusM / (METERS_PER_DEGREE * Math.cos(soc.lat * Math.PI / 180));
      const edge = projectLatLon(lat, lon);
      return new THREE.Vector3(edge.x, sampleSurfaceY(edge.x, edge.z) + 0.07, edge.z);
    });
    const exclusionRing = new THREE.LineLoop(
      trackGeo(new THREE.BufferGeometry().setFromPoints(ringPoints)),
      trackMat(new THREE.LineBasicMaterial({ color: soc.severity === 'critico' ? 0xff4444 : 0xffb020 })),
    );
    group.add(exclusionRing);

    nodes.push({
      id: soc.id,
      anchor: { x: p.x, y: surfY + 0.015, z: p.z },
      activeGroup,
      repairedGroup,
      exclusionRing,
    });
  });

  const sync = (show: boolean, repairedIds: string[]) => {
    group.visible = show;
    if (!show) return;
    const repairedSet = new Set(repairedIds);
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const isRep = repairedSet.has(n.id);
      n.activeGroup.visible = !isRep;
      n.repairedGroup.visible = isRep;
      n.exclusionRing.visible = !isRep;
    }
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

  return { group, sync, getAnchorWorld, dispose };
}
