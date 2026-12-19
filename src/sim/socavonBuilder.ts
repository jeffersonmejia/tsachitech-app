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
  update: (elapsedSec: number) => void;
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
 *  - Pass 3: Recessed 3D Hollow Cavity Rim, Undercut Walls & Dripping Curtain
 *  - Pass 4: Outer Wet Cracked Asphalt Collar (open in the center)
 * Higher-frequency asphalt tear harmonics replicate real jagged fractured road rims.
 */
function evalJaggedHoleRadius(angle: number, baseRadius: number, seed: number): number {
  const wobble =
    Math.sin(angle * 2 + seed * 0.9) * 0.115 +
    Math.cos(angle * 3 - seed * 1.4) * 0.088 +
    Math.sin(angle * 5 + seed * 2.1) * 0.056 +
    Math.cos(angle * 9 - seed * 1.1) * 0.034 +
    Math.sin(angle * 15 + seed * 3.3) * 0.018 +
    Math.cos(angle * 23 - seed * 0.7) * 0.011;
  return baseRadius * (1 + wobble);
}

/**
 * Procedural 512x256 vertical cross-section texture for the interior vertical walls
 * of the deep hollow sinkhole matching real Santo Domingo / Ecuadorian sinkholes:
 *  - Top 0..8.5%: Razor-sharp cut dark wet asphalt pavement slab
 *  - 8.5..18%: Compacted grey/tan crushed-stone aggregate sub-base
 *  - 18..31%: Distinct dark volcanic topsoil / humus charcoal band
 *  - 31..72%: Saturated Santo Domingo red-ochre & brown eroded clay with wet strata
 *  - 72..100%: Deep undercut damp cavern shadow meeting rushing muddy water
 */
function createStratifiedWallTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#0d1014'); // Sharp cut wet black asphalt surface
  grad.addColorStop(0.075, '#1d222a'); // Asphalt slab thickness
  grad.addColorStop(0.095, '#b6ada0'); // Crisp crushed-gravel base course
  grad.addColorStop(0.175, '#867a6b'); // Lower sub-base gravel
  grad.addColorStop(0.20, '#261f1a'); // Dark volcanic topsoil/humus stratum
  grad.addColorStop(0.295, '#35271f'); // Dark organic clay transition
  grad.addColorStop(0.34, '#a65428'); // Saturated Santo Domingo ochre-terracotta clay
  grad.addColorStop(0.52, '#7d4020'); // Eroded damp mid volcanic clay
  grad.addColorStop(0.68, '#542c17'); // Wet dark lower clay bank
  grad.addColorStop(0.84, '#24130b'); // Deep undercut cavern shadow
  grad.addColorStop(1.0, '#0b0705'); // Subterranean water-line abyss
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Irregular wavy horizontal geological strata bands
  for (let b = 0; b < 20; b++) {
    const y = h * (0.19 + (b / 20) * 0.72);
    ctx.strokeStyle =
      b % 4 === 0
        ? 'rgba(14, 9, 6, 0.42)'
        : b % 4 === 1
          ? 'rgba(182, 102, 52, 0.28)'
          : b % 4 === 2
            ? 'rgba(136, 98, 68, 0.24)'
            : 'rgba(28, 18, 12, 0.36)';
    ctx.lineWidth = 2 + hashSeed(b * 6.3) * 4.5;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 12) {
      const yy =
        y +
        Math.sin((x / w) * Math.PI * 4 + b * 1.1) * 3.8 +
        Math.cos((x / w) * Math.PI * 10 - b * 0.7) * 1.8;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Crushed-stone aggregate pebbles inside the sub-base band (9%..18% height)
  for (let i = 0; i < 680; i++) {
    const px = hashSeed(i * 4.7) * w;
    const py = h * (0.09 + hashSeed(i * 8.1) * 0.095);
    const sz = 1.4 + hashSeed(i * 11.9) * 3.4;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(212, 206, 194, 0.78)'
        : i % 3 === 1
          ? 'rgba(128, 118, 104, 0.78)'
          : 'rgba(34, 30, 26, 0.75)';
    ctx.fillRect(px, py, sz, sz * 0.78);
  }

  // Coarse wet black asphalt fracture grit in top 8.5% cut cross-section
  for (let i = 0; i < 340; i++) {
    const px = hashSeed(i * 9.3 + 4) * w;
    const py = hashSeed(i * 3.1 + 7) * (h * 0.082);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(156, 163, 175, 0.34)' : 'rgba(6, 8, 11, 0.78)';
    ctx.fillRect(px, py, 2.2, 1.8);
  }

  // Embedded clay clods & angular stones protruding from eroded mid-walls
  for (let i = 0; i < 420; i++) {
    const px = hashSeed(i * 15.1 + 2) * w;
    const py = h * (0.28 + hashSeed(i * 6.7 + 9) * 0.56);
    const sz = 2 + hashSeed(i * 19.3) * 5.2;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(18, 10, 6, 0.44)'
        : i % 3 === 1
          ? 'rgba(164, 92, 48, 0.35)'
          : 'rgba(118, 104, 88, 0.32)';
    ctx.fillRect(px, py, sz, sz * 0.65);
  }

  // Vertical stormwater erosion rills, dark damp seepage trails & glistening wet streaks
  for (let r = 0; r < 74; r++) {
    let rx = (r / 74) * w + (hashSeed(r * 5.7) - 0.5) * 6;
    ctx.beginPath();
    ctx.moveTo(rx, h * 0.16);
    for (let y = h * 0.2; y <= h; y += 12) {
      rx += (hashSeed(r * 13.1 + y) - 0.5) * 3.6;
      ctx.lineTo(rx, y);
    }
    ctx.strokeStyle =
      r % 5 === 0
        ? 'rgba(186, 198, 206, 0.24)' // Wet glistening water trickle highlight
        : r % 2 === 0
          ? 'rgba(10, 6, 4, 0.52)' // Deep eroded vertical water gully
          : 'rgba(42, 22, 12, 0.36)';
    ctx.lineWidth = r % 5 === 0 ? 1.1 : 1.4 + hashSeed(r * 2.9) * 2.1;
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
 * Procedural 512x512 annular wet rain-soaked cracked-asphalt collar texture.
 * Matches real rain-slicked road collapses: crisp black jagged rim, branching tensile cracks,
 * wet sky-sheen asphalt puddles, and scattered crushed aggregate/mud crumbs.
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

  // Wet darkened rain-slicked asphalt ring framing the collapse rim
  const ringGrad = ctx.createRadialGradient(cx, cy, size * 0.225, cx, cy, size * 0.495);
  ringGrad.addColorStop(0.0, 'rgba(12, 14, 17, 0.98)'); // Razor-sharp wet black broken lip
  ringGrad.addColorStop(0.1, 'rgba(34, 38, 44, 0.94)'); // Wet dark fractured asphalt edge
  ringGrad.addColorStop(0.32, 'rgba(64, 68, 74, 0.74)'); // Rain-sheen grey pavement
  ringGrad.addColorStop(0.68, 'rgba(78, 82, 86, 0.36)'); // Damp surrounding lane
  ringGrad.addColorStop(1.0, 'rgba(72, 74, 78, 0.0)');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.495, 0, Math.PI * 2);
  ctx.fill();

  // Concentric stepped subsidence stress cracks (asphalt pulling inward before falling)
  for (let ring = 0; ring < 3; ring++) {
    const baseR = size * (0.265 + ring * 0.048);
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const rr = baseR + Math.sin(a * 5 + ring * 2.3) * 6 + Math.cos(a * 11 - ring) * 3.5;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = ring === 0 ? 'rgba(8, 10, 12, 0.9)' : 'rgba(14, 16, 20, 0.62)';
    ctx.lineWidth = ring === 0 ? 2.6 : 1.7;
    ctx.stroke();
  }

  // Deep radial & branching spiderweb fractures tearing outward from the open hole
  for (let c = 0; c < 30; c++) {
    const baseAng = (c / 30) * Math.PI * 2 + hashSeed(c * 4.1) * 0.18;
    let r = size * 0.228;
    let ang = baseAng;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    const segs = 5 + Math.floor(hashSeed(c * 9.7) * 5);
    for (let s = 0; s < segs; s++) {
      r += 10 + hashSeed(c * 13.3 + s * 3.1) * 14;
      ang += (hashSeed(c * 7.1 + s * 5.7) - 0.5) * 0.3;
      const nx = cx + Math.cos(ang) * r;
      const ny = cy + Math.sin(ang) * r;
      ctx.lineTo(nx, ny);
      if (s === 2 && c % 2 === 0) {
        // Secondary fork crack
        const bAng = ang + (c % 4 === 0 ? 0.42 : -0.42);
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + Math.cos(bAng) * 20, ny + Math.sin(bAng) * 20);
        ctx.moveTo(nx, ny);
      }
    }
    ctx.strokeStyle = 'rgba(7, 9, 12, 0.92)';
    ctx.lineWidth = 2.6 - (c % 3) * 0.55;
    ctx.stroke();
  }

  // Scattered wet aggregate pebbles, broken bitumen crumbs & reddish clay splashes on the wet lane
  for (let i = 0; i < 640; i++) {
    const a = hashSeed(i * 3.7) * Math.PI * 2;
    const r = size * (0.235 + hashSeed(i * 8.3) * 0.225);
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    const sz = 1.3 + hashSeed(i * 11.1) * 3.1;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(138, 76, 40, 0.46)' // Splashed Santo Domingo mud crumbs
        : i % 2 === 0
          ? 'rgba(176, 172, 164, 0.52)'
          : 'rgba(20, 22, 26, 0.72)';
    ctx.fillRect(px, py, sz, sz);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural 256x256 seamless churning muddy subterranean stormwater texture
 * (matching the brown-grey sediment-laden torrent rushing through collapsed sinkholes).
 */
function createTurbulentMuddyWaterTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4c4337';
  ctx.fillRect(0, 0, size, size);

  // Swirling muddy sediment currents (tileable)
  for (let i = 0; i < 95; i++) {
    const x = hashSeed(i * 7.3) * size;
    const y = hashSeed(i * 11.9) * size;
    const rx = 18 + hashSeed(i * 4.1) * 44;
    const ry = 6 + hashSeed(i * 6.7) * 16;
    const tone = i % 4;
    const col =
      tone === 0
        ? 'rgba(116, 102, 84, 0.36)'
        : tone === 1
          ? 'rgba(54, 46, 36, 0.44)'
          : tone === 2
            ? 'rgba(148, 134, 114, 0.28)'
            : 'rgba(218, 210, 195, 0.22)';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, rx, ry, 0.22 + (i % 3) * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Directional frothy current streaks
  for (let s = 0; s < 140; s++) {
    const sx = hashSeed(s * 13.7) * size;
    const sy = hashSeed(s * 5.9) * size;
    const len = 14 + hashSeed(s * 9.1) * 34;
    ctx.strokeStyle =
      s % 3 === 0 ? 'rgba(232, 224, 210, 0.42)' : 'rgba(92, 80, 64, 0.45)';
    ctx.lineWidth = s % 3 === 0 ? 1.8 : 2.6;
    for (const ox of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(sx + ox, sy);
      ctx.quadraticCurveTo(
        sx + ox + len * 0.5,
        sy + Math.sin(s) * 4.5,
        sx + ox + len,
        sy + Math.cos(s) * 2.5,
      );
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 1.6);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural 256x256 semi-transparent white-water rapids & turbulent foam overlay.
 */
function createWaterFoamTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = hashSeed(i * 19.1) * size;
    const y = hashSeed(i * 8.3) * size;
    const r = 3 + hashSeed(i * 14.7) * 16;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0.5, x + ox, y + oy, r);
        g.addColorStop(0, 'rgba(244, 240, 232, 0.68)');
        g.addColorStop(0.55, 'rgba(216, 206, 188, 0.34)');
        g.addColorStop(1, 'rgba(216, 206, 188, 0.0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.8, 1.8);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural 128x128 glistening vertical stormwater drip curtain pouring from under
 * the broken overhanging asphalt lip into the pit water.
 */
function createWaterDripTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 42; i++) {
    const x = hashSeed(i * 11.7) * size;
    const y = hashSeed(i * 6.3) * size;
    const len = 14 + hashSeed(i * 4.9) * 32;
    const grad = ctx.createLinearGradient(x, y, x, y + len);
    grad.addColorStop(0, 'rgba(226, 236, 242, 0.0)');
    grad.addColorStop(0.35, 'rgba(226, 236, 242, 0.58)');
    grad.addColorStop(0.8, 'rgba(202, 214, 222, 0.38)');
    grad.addColorStop(1, 'rgba(226, 236, 242, 0.0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.1 + hashSeed(i * 3.1) * 1.1;
    for (const oy of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(x, y + oy);
      ctx.lineTo(x, y + oy + len);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 1.6);
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural high-contrast yellow & black diagonal hazard barricade stripe texture.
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
  segs = 56,
): THREE.BufferGeometry {
  const positions: number[] = [0, 0.014, 0];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const r = evalJaggedHoleRadius(a, baseRadius, seed);
    positions.push(Math.cos(a) * r, 0.014, Math.sin(a) * r);
  }

  for (let i = 1; i <= segs; i++) {
    indices.push(0, i + 1, i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pass 3 geometry: Deep vertical cutaway shaft with pronounced overhanging black asphalt roof,
 * eroded crushed-stone sub-base, dark humus band, and deeply undercut wet red-clay cavern walls.
 */
function buildHollowPitShaftGeometry(
  baseRadius: number,
  pitDepth: number,
  seed: number,
  segs = 56,
): THREE.BufferGeometry {
  const profile: Array<{ rScale: number; y: number; v: number; ao: number }> = [
    { rScale: 1.0, y: 0.014, v: 0.0, ao: 1.0 }, // Razor-sharp broken asphalt upper lip
    { rScale: 0.988, y: -0.048, v: 0.085, ao: 0.96 }, // Cut black asphalt slab thickness
    { rScale: 1.08, y: -0.125, v: 0.185, ao: 0.92 }, // Eroded crushed-gravel sub-base overhang
    { rScale: 1.19, y: -pitDepth * 0.29, v: 0.31, ao: 0.80 }, // Dark volcanic humus undercut
    { rScale: 1.24, y: -pitDepth * 0.56, v: 0.58, ao: 0.66 }, // Deeply hollowed red-ochre clay cavern!
    { rScale: 1.14, y: -pitDepth * 0.80, v: 0.82, ao: 0.44 }, // Saturated dark lower clay bank
    { rScale: 0.98, y: -pitDepth, v: 1.0, ao: 0.22 }, // Steep lower wall meeting churning pit water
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
      // Natural directional sunlit vs deeply shadowed inner cavern wall contrast
      const sunSide = 0.72 + 0.34 * Math.cos(a - 0.92);
      const wallRough =
        ri >= 2 && ri <= 5
          ? 1 +
            Math.sin(a * 7 + ri * 2.1 + seed) * 0.048 +
            Math.cos(a * 13 - ri * 1.4) * 0.028
          : 1;
      const r = holeR * p.rScale * wallRough;
      positions.push(Math.cos(a) * r, p.y, Math.sin(a) * r);
      uvs.push((si / segs) * 2.2, p.v);
      const shade = Math.min(1, p.ao * sunSide);
      colors.push(shade, shade, shade);
    }
  }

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
 * Pass 3 water-seepage curtain hanging right beneath the broken overhanging asphalt lip.
 */
function buildDripCurtainGeometry(
  baseRadius: number,
  waterY: number,
  seed: number,
  segs = 40,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = segs + 1;

  for (let ri = 0; ri < 2; ri++) {
    const y = ri === 0 ? -0.045 : waterY + 0.02;
    const rMul = ri === 0 ? 0.98 : 0.94;
    for (let si = 0; si <= segs; si++) {
      const a = (si / segs) * Math.PI * 2;
      const r = evalJaggedHoleRadius(a, baseRadius * rMul, seed);
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      uvs.push((si / segs) * 2.0, ri);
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
 * Pass 4 geometry: Annular wet cracked-asphalt collar with a completely open center hole
 * matching the exact jagged portal contour.
 */
function buildCrackedApronRingGeometry(
  innerBaseRadius: number,
  outerBaseRadius: number,
  seed: number,
  segs = 56,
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
          ? evalJaggedHoleRadius(a, innerBaseRadius * 0.996, seed)
          : evalJaggedHoleRadius(a, outerBaseRadius, seed * 0.7 + 0.5);
      const y = ri === 0 ? 0.017 : 0.008;
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);

      const uvR = ri === 0 ? 0.235 : 0.495;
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
 * Builds millimeter-accurate, photorealistic hollow 3D sinkholes (socavones) using a 3-pass WebGL
 * Stencil Portal Cutout: stratified cut-asphalt/gravel/humus/red-clay undercut walls, rain-soaked
 * spiderweb cracked asphalt apron, tumbled dark collapsed asphalt slabs & red clay rubble mounds,
 * ruptured concrete storm-drain pipes, dangling rebar, dripping seepage curtain, and animated
 * rushing turbulent muddy stormwater + frothy white rapids.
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
  const muddyWaterTex = trackTex(createTurbulentMuddyWaterTexture(maxAniso));
  const waterFoamTex = trackTex(createWaterFoamTexture(maxAniso));
  const dripTex = trackTex(createWaterDripTexture(maxAniso));
  const barricadeTex = trackTex(createHazardBarricadeTexture(maxAniso));
  const patchTex = trackTex(createRepairedPatchTexture(maxAniso));

  // Shared detail geometries
  const slabGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.038, 0.115));
  const collapsedPlateGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.044, 0.16));
  const clayMoundGeo = trackGeo(new THREE.DodecahedronGeometry(0.145, 1));
  const pipeOuterGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.3, 14));
  pipeOuterGeo.rotateZ(Math.PI / 2);
  const pipeInnerBoreGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.306, 12));
  pipeInnerBoreGeo.rotateZ(Math.PI / 2);
  const pitFloorGeo = trackGeo(new THREE.CircleGeometry(0.52, 28));
  pitFloorGeo.rotateX(-Math.PI / 2);
  const pitWaterGeo = trackGeo(new THREE.CircleGeometry(0.5, 32));
  pitWaterGeo.rotateX(-Math.PI / 2);
  const rebarGeo = trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.17, 5));
  rebarGeo.rotateZ(Math.PI / 2);

  // Municipal sawhorse hazard barricade geometries
  const barBoardGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.1, 0.025));
  const barLegGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.26, 0.022));
  const tapeGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.022, 0.008));

  // Two-tone realistic traffic cone geometries
  const coneBaseGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.016, 0.095));
  const coneBodyGeo = trackGeo(new THREE.ConeGeometry(0.038, 0.14, 10));
  const coneCollarGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.029, 0.026, 10));

  // Repaired patch geometry
  const patchGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.022, 0.74));

  // Shared non-stencil surface materials (Pass 4 + Repaired state)
  const apronMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: apronTex,
      transparent: true,
      alphaTest: 0.04,
      roughness: 0.44, // Wet rain-soaked road sheen
      metalness: 0.08,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    }),
  );
  const surfaceAsphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2127,
      roughness: 0.62,
      metalness: 0.06,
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
    waterMesh: THREE.Mesh;
    foamMesh: THREE.Mesh;
    baseWaterY: number;
    phaseOffset: number;
    isSueno: boolean;
  }

  const nodes: NodeEntry[] = [];

  socavones.forEach((soc, idx) => {
    const isSueno = soc.id === 'socavon_sueno_bolivar';
    const hasWorldPos = Array.isArray(soc.worldPos);
    const p = hasWorldPos
      ? { x: soc.worldPos![0], y: soc.worldPos![1], z: soc.worldPos![2] }
      : projectLatLon(soc.lat, soc.lon);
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
            Math.atan2(
              sampleSurfaceY(p.x + probeR, p.z) - sampleSurfaceY(p.x - probeR, p.z),
              probeR * 2,
            ),
          ),
        );
    const slopeZ = hasWorldPos
      ? 0
      : Math.max(
          -0.22,
          Math.min(
            0.22,
            Math.atan2(
              sampleSurfaceY(p.x, p.z + probeR) - sampleSurfaceY(p.x, p.z - probeR),
              probeR * 2,
            ),
          ),
        );

    // Redondel Sueño de Bolívar: dramatically wider & deeper water-churning crater
    const scale = isSueno ? 2.28 : 1.02 + Math.min(0.58, soc.diameterM * 0.115);
    const pitDepth = isSueno ? 1.48 : Math.max(0.84, Math.min(1.14, soc.depthM * 0.34));
    const holeBaseRadius = 0.405;
    const shapeSeed = idx * 3.71 + 1.3;
    const stencilRef = (idx % 250) + 1;
    // Water depth: higher & fiercely churning inside Sueño de Bolívar, visible rushing stream in every crater
    const baseWaterY = isSueno ? -pitDepth * 0.56 : -pitDepth * 0.72;

    const holder = new THREE.Group();
    holder.position.set(p.x, surfY, p.z);
    holder.rotation.order = 'XZY';
    holder.rotation.x = slopeZ;
    holder.rotation.z = -slopeX;
    holder.rotation.y =
      soc.id === 'socavon_29_de_mayo'
        ? 0
        : isSueno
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
    const dripCurtainGeo = trackGeo(
      buildDripCurtainGeometry(holeBaseRadius, baseWaterY, shapeSeed),
    );
    const apronRingGeo = trackGeo(
      buildCrackedApronRingGeometry(holeBaseRadius, holeBaseRadius * 1.98, shapeSeed),
    );

    // PASS 1 (renderOrder = 10): Stamp stencilRef ONLY inside the jagged hole silhouette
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

    // Helper for Pass 3 interior materials (read-only stencil test = stencilRef)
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
        roughness: 0.78, // Wet damp clay sheen
        metalness: 0.04,
        side: THREE.DoubleSide,
        ...stencilInteriorProps,
      }),
    );
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x160e09,
        roughness: 0.95,
        metalness: 0.02,
        ...stencilInteriorProps,
      }),
    );
    const waterPitMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: muddyWaterTex,
        color: isSueno ? 0xc8bba8 : 0xb2a592,
        roughness: 0.14,
        metalness: 0.24,
        envMapIntensity: 0.95,
        ...stencilInteriorProps,
      }),
    );
    const waterFoamMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: waterFoamTex,
        color: 0xf4efe4,
        transparent: true,
        opacity: isSueno ? 0.78 : 0.62,
        roughness: 0.36,
        metalness: 0.04,
        depthWrite: false,
        stencilWrite: true,
        stencilWriteMask: 0x00,
        stencilRef,
        stencilFunc: THREE.EqualStencilFunc,
        stencilFail: THREE.KeepStencilOp,
        stencilZFail: THREE.KeepStencilOp,
        stencilZPass: THREE.KeepStencilOp,
      }),
    );
    const dripMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: dripTex,
        color: 0xdce6ee,
        transparent: true,
        opacity: isSueno ? 0.42 : 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
        stencilWrite: true,
        stencilWriteMask: 0x00,
        stencilRef,
        stencilFunc: THREE.EqualStencilFunc,
        stencilFail: THREE.KeepStencilOp,
        stencilZFail: THREE.KeepStencilOp,
        stencilZPass: THREE.KeepStencilOp,
      }),
    );
    const innerPipeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x868c94,
        roughness: 0.84,
        metalness: 0.06,
        ...stencilInteriorProps,
      }),
    );
    const pipeBoreMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x050608,
        ...stencilInteriorProps,
      }),
    );
    const innerSlabMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b1f25, // Wet pitch-black collapsed asphalt slabs inside crater
        roughness: 0.58,
        metalness: 0.06,
        ...stencilInteriorProps,
      }),
    );
    const innerClayRubbleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8d4723, // Santo Domingo red-ochre collapsed clay rubble mounds
        roughness: 0.9,
        metalness: 0.02,
        ...stencilInteriorProps,
      }),
    );
    const innerRebarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7c341a,
        roughness: 0.76,
        metalness: 0.52,
        ...stencilInteriorProps,
      }),
    );

    // PASS 3 (renderOrder = 12): True Deep 3D Hollow Cavity Interior
    const shaftMesh = new THREE.Mesh(pitShaftGeo, wallMat);
    shaftMesh.renderOrder = 12;
    holeCoreGroup.add(shaftMesh);

    const floorMesh = new THREE.Mesh(pitFloorGeo, floorMat);
    floorMesh.position.y = -pitDepth + 0.01;
    floorMesh.scale.setScalar(1.25);
    floorMesh.renderOrder = 12;
    holeCoreGroup.add(floorMesh);

    // Turbulent rushing muddy stormwater surface
    const pitWaterMesh = new THREE.Mesh(pitWaterGeo, waterPitMat);
    pitWaterMesh.position.y = baseWaterY;
    pitWaterMesh.scale.setScalar(1.22);
    pitWaterMesh.renderOrder = 12;
    holeCoreGroup.add(pitWaterMesh);

    // Secondary swirling white-water rapids & froth layer hovering 1.2 cm over muddy current
    const pitFoamMesh = new THREE.Mesh(pitWaterGeo, waterFoamMat);
    pitFoamMesh.position.y = baseWaterY + 0.014;
    pitFoamMesh.scale.setScalar(1.18);
    pitFoamMesh.rotation.y = 0.7;
    pitFoamMesh.renderOrder = 12;
    holeCoreGroup.add(pitFoamMesh);

    // Glistening stormwater drips falling from underneath the jagged asphalt overhang
    const dripMesh = new THREE.Mesh(dripCurtainGeo, dripMat);
    dripMesh.renderOrder = 12;
    holeCoreGroup.add(dripMesh);

    // Dual ruptured concrete stormwater pipes jutting from opposite clay walls
    const pipeAngle = soc.id === 'socavon_29_de_mayo' ? 0.35 : hashSeed(idx * 5.1) * Math.PI * 2;
    const pipeY = -Math.min(0.36, pitDepth * 0.36);
    for (const sideMul of [1, -1]) {
      const angP = sideMul > 0 ? pipeAngle : pipeAngle + Math.PI + 0.14;
      const pipeGroup = new THREE.Group();
      pipeGroup.position.set(
        Math.cos(angP) * 0.34,
        pipeY + (sideMul > 0 ? 0 : -0.06),
        Math.sin(angP) * 0.34,
      );
      pipeGroup.rotation.y = -angP;
      pipeGroup.rotation.z = -0.18;
      const pipeOuter = new THREE.Mesh(pipeOuterGeo, innerPipeMat);
      pipeOuter.renderOrder = 12;
      const pipeBore = new THREE.Mesh(pipeInnerBoreGeo, pipeBoreMat);
      pipeBore.renderOrder = 12;
      pipeGroup.add(pipeOuter, pipeBore);
      holeCoreGroup.add(pipeGroup);
    }

    // Slumped red-ochre volcanic clay rubble mounds piled along one side of the pit floor (Photo 5!)
    const moundCount = isSueno ? 5 : 4;
    for (let m = 0; m < moundCount; m++) {
      const ma = 0.35 + (m / moundCount) * Math.PI * 1.15 + hashSeed(idx * 3.1 + m * 5.7) * 0.3;
      const mr = 0.16 + hashSeed(idx * 6.3 + m * 4.1) * 0.16;
      const mound = new THREE.Mesh(clayMoundGeo, innerClayRubbleMat);
      mound.position.set(
        Math.cos(ma) * mr,
        baseWaterY - 0.01 + hashSeed(m * 7.3) * 0.06,
        Math.sin(ma) * mr,
      );
      mound.scale.set(
        0.78 + hashSeed(m * 2.9) * 0.72,
        0.38 + hashSeed(m * 8.1) * 0.32,
        0.72 + hashSeed(m * 11.4) * 0.64,
      );
      mound.rotation.set(hashSeed(m * 4.2) * 0.4, ma, hashSeed(m * 9.5) * 0.4);
      mound.renderOrder = 12;
      holeCoreGroup.add(mound);
    }

    // Broken thick black asphalt slabs tumbled half-submerged into the muddy torrent (Photo 5!)
    const fallenCount = isSueno ? 8 : 6;
    for (let f = 0; f < fallenCount; f++) {
      const fa = (f / fallenCount) * Math.PI * 2 + hashSeed(idx * 9 + f * 3.3) * 0.55;
      const fr = 0.06 + hashSeed(idx * 4 + f * 7.1) * 0.21;
      const chunk = new THREE.Mesh(collapsedPlateGeo, innerSlabMat);
      chunk.position.set(
        Math.cos(fa) * fr,
        baseWaterY + 0.015 + hashSeed(f * 5.2) * 0.055,
        Math.sin(fa) * fr,
      );
      chunk.rotation.set(
        (hashSeed(f * 11.3) - 0.5) * 0.62,
        fa + 0.4,
        (hashSeed(f * 15.7) - 0.5) * 0.62,
      );
      chunk.scale.set(
        0.62 + hashSeed(f * 2.7) * 0.78,
        0.9 + hashSeed(f * 3.1) * 0.35,
        0.58 + hashSeed(f * 6.9) * 0.76,
      );
      chunk.renderOrder = 12;
      holeCoreGroup.add(chunk);
    }

    // Dangling rusted steel rebar & utility conduits protruding from cut asphalt slab
    for (let r = 0; r < 7; r++) {
      const ra = (r / 7) * Math.PI * 2 + hashSeed(idx * 13 + r * 4.7) * 0.4;
      const lipR = evalJaggedHoleRadius(ra, holeBaseRadius, shapeSeed);
      const rebar = new THREE.Mesh(rebarGeo, innerRebarMat);
      rebar.position.set(
        Math.cos(ra) * (lipR - 0.025),
        -0.036 - hashSeed(r * 3.9) * 0.018,
        Math.sin(ra) * (lipR - 0.025),
      );
      rebar.rotation.y = -ra + (hashSeed(r * 8.2) - 0.5) * 0.25;
      rebar.rotation.z = -0.26 - hashSeed(r * 6.4) * 0.32;
      rebar.renderOrder = 12;
      holeCoreGroup.add(rebar);
    }

    // PASS 4 (renderOrder = 13): Wet Cracked-Asphalt Collar, Jagged Overhanging Rim Teeth & Barricades
    const apronMesh = new THREE.Mesh(apronRingGeo, apronMat);
    apronMesh.receiveShadow = true;
    apronMesh.renderOrder = 13;
    apronGroup.add(apronMesh);

    // Jagged overhanging & buckled wet black asphalt rim chunks hugging the open edge
    const rimChunkCount = 9;
    for (let s = 0; s < rimChunkCount; s++) {
      const ang = (s / rimChunkCount) * Math.PI * 2 + hashSeed(idx * 11 + s * 5.3) * 0.28;
      const lipR = evalJaggedHoleRadius(ang, holeBaseRadius, shapeSeed);
      const dist = lipR + 0.042 + (s % 2) * 0.028;
      const slab = new THREE.Mesh(slabGeo, surfaceAsphaltMat);
      slab.position.set(
        Math.cos(ang) * dist,
        0.005 + hashSeed(s * 9.1) * 0.012,
        Math.sin(ang) * dist,
      );
      // Tilt slightly downward toward the abyss to sell gravity collapse along the rim
      slab.rotation.set(
        Math.sin(ang) * (0.12 + hashSeed(s * 4.7) * 0.16),
        ang + 0.35,
        -Math.cos(ang) * (0.12 + hashSeed(s * 6.1) * 0.16),
      );
      slab.scale.set(
        0.58 + hashSeed(s * 13.7) * 0.55,
        0.82,
        0.55 + hashSeed(s * 17.1) * 0.48,
      );
      slab.castShadow = true;
      slab.receiveShadow = true;
      slab.renderOrder = 13;
      apronGroup.add(slab);
    }

    // Municipal yellow-black sawhorse barricades placed on North/East flanks (never obstructing open hole)
    const barA = buildSawhorseBarricade();
    barA.position.set(0, 0.012, -0.76);
    barA.rotation.y = Math.PI - 0.1;
    barricadesGroup.add(barA);

    const barB = buildSawhorseBarricade();
    barB.position.set(0.72, 0.012, 0.04);
    barB.rotation.y = Math.PI / 2 + 0.08;
    barricadesGroup.add(barB);

    const coneCoords: Array<[number, number]> = [
      [0.68, 0.58],
      [-0.68, 0.58],
      [0.68, -0.58],
      [-0.68, -0.58],
    ];
    for (const [cx, cz] of coneCoords) {
      const cone = buildTrafficCone();
      cone.position.set(cx, 0.012, cz);
      barricadesGroup.add(cone);
    }

    const tapeNorth = new THREE.Mesh(tapeGeo, barricadeMat);
    tapeNorth.position.set(0.68, 0.12, 0);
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
      waterMesh: pitWaterMesh,
      foamMesh: pitFoamMesh,
      baseWaterY,
      phaseOffset: idx * 1.37,
      isSueno,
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

  const update = (elapsedSec: number) => {
    if (!group.visible) return;
    // Animate rushing muddy subterranean stormwater + boiling white-water foam + dripping overhang seepage (zero allocations)
    muddyWaterTex.offset.set((elapsedSec * 0.46) % 1, (elapsedSec * 0.14) % 1);
    waterFoamTex.offset.set((elapsedSec * 0.74) % 1, (-elapsedSec * 0.26) % 1);
    dripTex.offset.y = (elapsedSec * 1.35) % 1;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n.activeGroup.visible) continue;
      const surgeAmp = n.isSueno ? 0.016 : 0.009;
      const surge =
        Math.sin(elapsedSec * 3.1 + n.phaseOffset) * surgeAmp +
        Math.cos(elapsedSec * 5.7 + n.phaseOffset * 1.7) * (surgeAmp * 0.42);
      n.waterMesh.position.y = n.baseWaterY + surge;
      n.foamMesh.position.y = n.baseWaterY + 0.014 + surge * 1.15;
      n.foamMesh.rotation.y = 0.7 + Math.sin(elapsedSec * 0.8 + n.phaseOffset) * 0.22;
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

  return { group, sync, setDynamicFormation, update, getAnchorWorld, dispose };
}
