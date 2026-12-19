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
 * of the deep hollow sinkhole:
 *  - Top 0..8.5%: Razor-sharp cut dark wet asphalt pavement slab
 *  - 8.5..18%: Compacted grey/tan crushed-stone aggregate sub-base
 *  - 18..31%: Distinct dark volcanic topsoil / humus charcoal band
 *  - 31..72%: Saturated Santo Domingo red-ochre & dark volcanic clay with wet strata
 *  - 72..100%: Deep undercut damp cavern shadow meeting flowing water stream
 */
function createStratifiedWallTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#0d1014');
  grad.addColorStop(0.075, '#1d222a');
  grad.addColorStop(0.095, '#b6ada0');
  grad.addColorStop(0.175, '#867a6b');
  grad.addColorStop(0.20, '#261f1a');
  grad.addColorStop(0.295, '#35271f');
  grad.addColorStop(0.34, '#9b522a');
  grad.addColorStop(0.52, '#6f3b1f');
  grad.addColorStop(0.68, '#4a2917');
  grad.addColorStop(0.84, '#22140d');
  grad.addColorStop(1.0, '#0c0806');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Irregular wavy horizontal geological strata bands
  for (let b = 0; b < 20; b++) {
    const y = h * (0.19 + (b / 20) * 0.72);
    ctx.strokeStyle =
      b % 4 === 0
        ? 'rgba(14, 9, 6, 0.44)'
        : b % 4 === 1
          ? 'rgba(170, 98, 52, 0.28)'
          : b % 4 === 2
            ? 'rgba(128, 96, 70, 0.24)'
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

  // Crushed-stone aggregate pebbles inside the sub-base band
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

  // Coarse wet black asphalt fracture grit in top 8.5%
  for (let i = 0; i < 340; i++) {
    const px = hashSeed(i * 9.3 + 4) * w;
    const py = hashSeed(i * 3.1 + 7) * (h * 0.082);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(156, 163, 175, 0.34)' : 'rgba(6, 8, 11, 0.78)';
    ctx.fillRect(px, py, 2.2, 1.8);
  }

  // Embedded clay clods & volcanic cobbles protruding from eroded mid-walls
  for (let i = 0; i < 420; i++) {
    const px = hashSeed(i * 15.1 + 2) * w;
    const py = h * (0.28 + hashSeed(i * 6.7 + 9) * 0.56);
    const sz = 2 + hashSeed(i * 19.3) * 5.2;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(18, 10, 6, 0.44)'
        : i % 3 === 1
          ? 'rgba(152, 88, 48, 0.35)'
          : 'rgba(118, 106, 92, 0.34)';
    ctx.fillRect(px, py, sz, sz * 0.65);
  }

  // Vertical stormwater erosion rills & wet seepage trails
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
        ? 'rgba(186, 198, 206, 0.22)'
        : r % 2 === 0
          ? 'rgba(10, 6, 4, 0.52)'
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

  const ringGrad = ctx.createRadialGradient(cx, cy, size * 0.225, cx, cy, size * 0.495);
  ringGrad.addColorStop(0.0, 'rgba(12, 14, 17, 0.98)');
  ringGrad.addColorStop(0.1, 'rgba(34, 38, 44, 0.94)');
  ringGrad.addColorStop(0.32, 'rgba(64, 68, 74, 0.74)');
  ringGrad.addColorStop(0.68, 'rgba(78, 82, 86, 0.36)');
  ringGrad.addColorStop(1.0, 'rgba(72, 74, 78, 0.0)');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.495, 0, Math.PI * 2);
  ctx.fill();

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

  for (let i = 0; i < 640; i++) {
    const a = hashSeed(i * 3.7) * Math.PI * 2;
    const r = size * (0.235 + hashSeed(i * 8.3) * 0.225);
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    const sz = 1.3 + hashSeed(i * 11.1) * 3.1;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(138, 76, 40, 0.46)'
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
  xStretch = 1.0,
): THREE.BufferGeometry {
  const positions: number[] = [0, 0.014, 0];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const r = evalJaggedHoleRadius(a, baseRadius, seed);
    positions.push(Math.cos(a) * r * xStretch, 0.014, Math.sin(a) * r);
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
 * Pass 3 geometry: Deep vertical/sloped cutaway shaft with overhanging cut asphalt lip,
 * crushed-stone sub-base, dark volcanic humus, and steep eroded clay/boulder walls.
 * For giant Sueño de Bolívar chasm (`slopedChasm = true`), adds a wider realistic sloped
 * embankment profile matching real Santo Domingo highway sinkholes!
 */
function buildHollowPitShaftGeometry(
  baseRadius: number,
  pitDepth: number,
  seed: number,
  segs = 56,
  xStretch = 1.0,
  slopedChasm = false,
): THREE.BufferGeometry {
  const profile: Array<{ rScale: number; y: number; v: number; ao: number }> = slopedChasm
    ? [
        { rScale: 1.0, y: 0.014, v: 0.0, ao: 1.0 },
        { rScale: 0.99, y: -0.042, v: 0.08, ao: 0.96 },
        { rScale: 1.04, y: -0.11, v: 0.18, ao: 0.92 },
        { rScale: 1.06, y: -pitDepth * 0.28, v: 0.34, ao: 0.84 },
        { rScale: 0.96, y: -pitDepth * 0.54, v: 0.58, ao: 0.72 },
        { rScale: 0.82, y: -pitDepth * 0.78, v: 0.82, ao: 0.54 },
        { rScale: 0.68, y: -pitDepth, v: 1.0, ao: 0.34 },
      ]
    : [
        { rScale: 1.0, y: 0.014, v: 0.0, ao: 1.0 },
        { rScale: 0.988, y: -0.048, v: 0.085, ao: 0.96 },
        { rScale: 1.08, y: -0.125, v: 0.185, ao: 0.92 },
        { rScale: 1.19, y: -pitDepth * 0.29, v: 0.31, ao: 0.80 },
        { rScale: 1.24, y: -pitDepth * 0.56, v: 0.58, ao: 0.66 },
        { rScale: 1.14, y: -pitDepth * 0.80, v: 0.82, ao: 0.44 },
        { rScale: 0.98, y: -pitDepth, v: 1.0, ao: 0.22 },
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
      const sunSide = 0.74 + 0.32 * Math.cos(a - 0.92);
      const wallRough =
        ri >= 2 && ri <= 5
          ? 1 +
            Math.sin(a * 7 + ri * 2.1 + seed) * 0.048 +
            Math.cos(a * 13 - ri * 1.4) * 0.028
          : 1;
      const r = holeR * p.rScale * wallRough;
      positions.push(Math.cos(a) * r * xStretch, p.y, Math.sin(a) * r);
      uvs.push((si / segs) * 2.4, p.v);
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
 * Pass 4 geometry: Annular wet cracked-asphalt collar with a completely open center hole.
 */
function buildCrackedApronRingGeometry(
  innerBaseRadius: number,
  outerBaseRadius: number,
  seed: number,
  segs = 56,
  xStretch = 1.0,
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
      positions.push(Math.cos(a) * r * xStretch, y, Math.sin(a) * r);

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
 * Builds a Río Pove-grade GLSL liquid water ShaderMaterial clipped inside the sinkhole stencil!
 * Features:
 *  - Multi-octave flowing river wave normals (zero blurry cloud blobs!)
 *  - Schlick Fresnel glossy sky reflection + sharp sparkling sun specular highlights
 *  - Authentic Santo Domingo turbulent storm-water color (dark reflective olive-brown/teal core)
 *  - Expanding concentric liquid splash ripples & crisp aerated foam right where the broken
 *    drainage pipes discharge into the water!
 */
function createRealisticPitWaterMaterial(
  stencilRef: number,
  flowAngle: number,
  splashA: THREE.Vector2,
  splashB: THREE.Vector2,
  isSueno: boolean,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFlowDir: { value: new THREE.Vector2(Math.cos(flowAngle), Math.sin(flowAngle)) },
      uSplashA: { value: splashA },
      uSplashB: { value: splashB },
      uSunDir: { value: new THREE.Vector3(0.45, 0.78, 0.42).normalize() },
      uSkyColor: { value: new THREE.Color(isSueno ? 0x9ec0d8 : 0x8fb5cf) },
      uTurbidity: { value: isSueno ? 0.62 : 0.52 },
    },
    vertexShader: `
      uniform float uTime;
      uniform vec2 uFlowDir;
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vec3 pos = position;
        float along = dot(pos.xz, uFlowDir);
        float across = dot(pos.xz, vec2(-uFlowDir.y, uFlowDir.x));
        float w1 = sin(along * 18.0 - uTime * 5.2 + across * 5.0) * 0.008;
        float w2 = cos(along * 31.0 - uTime * 7.8 - across * 11.0) * 0.0045;
        float w3 = sin((along - across) * 24.0 - uTime * 6.4) * 0.0035;
        float waveH = w1 + w2 + w3;
        pos.y += waveH;
        vWaveH = waveH;
        vLocalXZ = pos.xz;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uFlowDir;
      uniform vec2 uSplashA;
      uniform vec2 uSplashB;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform float uTurbidity;

      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;
      varying float vWaveH;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.53);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbmRipples(vec2 p) {
        float v = 0.0;
        float a = 0.55;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.08 + vec2(3.1, 1.7);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec2 crossDir = vec2(-uFlowDir.y, uFlowDir.x);
        vec2 flowCoord = vec2(dot(vLocalXZ, uFlowDir), dot(vLocalXZ, crossDir));

        // Dual-phase advected flowing water ripples (exact Río Pove technique — zero static repetition)
        float tFlow = uTime * 0.95;
        float p0 = fract(tFlow * 0.35);
        float p1 = fract(tFlow * 0.35 + 0.5);
        float pm = abs(2.0 * p0 - 1.0);

        vec2 uv0 = flowCoord * vec2(7.5, 13.0) - vec2(p0 * 3.8, 0.0);
        vec2 uv1 = flowCoord * vec2(7.5, 13.0) - vec2(p1 * 3.8, 0.0) + vec2(2.3, 4.1);
        float hC = mix(fbmRipples(uv0), fbmRipples(uv1), pm);
        float hX = mix(fbmRipples(uv0 + vec2(0.14, 0.0)), fbmRipples(uv1 + vec2(0.14, 0.0)), pm);
        float hZ = mix(fbmRipples(uv0 + vec2(0.0, 0.14)), fbmRipples(uv1 + vec2(0.0, 0.14)), pm);

        // High-frequency shimmering capillary ripples
        float cap = fbmRipples(flowCoord * vec2(18.0, 26.0) - vec2(uTime * 2.6, sin(uTime) * 0.4));

        // Concentric expanding liquid rings radiating from BOTH pouring pipe impact points
        float dA = length(vLocalXZ - uSplashA);
        float dB = length(vLocalXZ - uSplashB);
        float ringA = sin(dA * 56.0 - uTime * 11.5) * exp(-dA * 7.5);
        float ringB = sin(dB * 56.0 - uTime * 11.5 + 1.4) * exp(-dB * 7.5);
        float splashRipple = (ringA + ringB) * 0.35;

        // Perturbed glossy liquid surface normal
        vec3 N = normalize(vec3(
          (hC - hX) * 2.6 + splashRipple * 0.85,
          1.0,
          (hC - hZ) * 2.6 + (cap - 0.5) * 0.55
        ));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(V, N), 0.0, 1.0);
        // True Schlick Fresnel (glassy sky reflection at grazing angles, deep liquid core looking straight down)
        float fresnel = clamp(0.03 + 0.94 * pow(1.0 - ndotv, 4.2), 0.0, 0.88);

        // Deep realistic Río Pove storm-water body (reflective dark olive-teal & suspended volcanic earth)
        float edgeShade = smoothstep(0.55, 0.16, length(vLocalXZ));
        vec3 deepTrough = mix(vec3(0.045, 0.075, 0.072), vec3(0.11, 0.085, 0.055), uTurbidity);
        vec3 midCurrent = mix(vec3(0.09, 0.145, 0.135), vec3(0.22, 0.175, 0.115), uTurbidity);
        vec3 liquidBody = mix(deepTrough, midCurrent, clamp(hC * 0.85 + edgeShade * 0.35, 0.0, 1.0));

        // Crisp sky reflection (gives unmistakable wet liquid realism like Río Pove)
        vec3 skyRefl = mix(uSkyColor * 0.72, uSkyColor * 1.12, clamp(N.x * 0.5 + 0.5, 0.0, 1.0));
        vec3 col = mix(liquidBody, skyRefl, fresnel * 0.78);

        // Crisp sun specular sparkle on wave crests & capillary facets
        vec3 H = normalize(uSunDir + V);
        float specTight = pow(max(dot(N, H), 0.0), 110.0) * 1.35;
        float specBroad = pow(max(dot(N, H), 0.0), 22.0) * 0.24;
        col += vec3(1.0, 0.98, 0.92) * (specTight + specBroad);

        // Crisp aerated white-water streaks ONLY at fast current ridges & pipe waterfall impact spots
        float pipeSplashFoam =
          smoothstep(0.11, 0.015, dA) * (0.65 + 0.35 * cap) +
          smoothstep(0.11, 0.015, dB) * (0.65 + 0.35 * cap) +
          max(0.0, ringA) * smoothstep(0.22, 0.04, dA) * 0.52 +
          max(0.0, ringB) * smoothstep(0.22, 0.04, dB) * 0.52;

        float currentStreak = smoothstep(0.71, 0.88, hC * 0.65 + cap * 0.55) * 0.32;
        float totalFoam = clamp(pipeSplashFoam + currentStreak, 0.0, 0.92);
        col = mix(col, vec3(0.90, 0.92, 0.91), totalFoam);

        // Subtle pit-wall ambient occlusion darkening around outer water perimeter
        float pitAO = mix(0.62, 1.0, smoothstep(0.56, 0.28, length(vLocalXZ)));
        col *= pitAO;

        gl_FragColor = vec4(col, 0.97);
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    stencilWrite: true,
    stencilWriteMask: 0x00,
    stencilRef,
    stencilFunc: THREE.EqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  });
}

/**
 * Animated GLSL shader for parabolic pouring water jets gushing out of ruptured concrete pipes!
 */
function createPipeWaterJetMaterial(stencilRef: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        // Fast downward rushing water streaks along tube U axis (0 = pipe mouth, 1 = water impact)
        float flow = vUv.x * 6.5 - uTime * 7.8;
        float streak1 = sin(flow * 6.2831 + vUv.y * 18.8) * 0.5 + 0.5;
        float streak2 = sin(flow * 11.5 - vUv.y * 25.1 + 1.3) * 0.5 + 0.5;
        float foam = smoothstep(0.35, 0.92, streak1 * 0.6 + streak2 * 0.4 + vUv.x * 0.35);

        vec3 V = normalize(cameraPosition - vWorldPos);
        float rim = pow(1.0 - abs(dot(normalize(vNormal), V)), 2.0);

        vec3 waterCol = vec3(0.46, 0.52, 0.50); // Translucent stormwater stream
        vec3 foamCol = vec3(0.92, 0.95, 0.96);  // Sparkling aerated white water
        vec3 col = mix(waterCol, foamCol, clamp(foam * 0.72 + rim * 0.45, 0.0, 1.0));

        // Slight spray fade right at the bottom splash entry
        float alpha = (0.78 + 0.18 * foam) * smoothstep(1.0, 0.92, vUv.x * 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    stencilWrite: true,
    stencilWriteMask: 0x00,
    stencilRef,
    stencilFunc: THREE.EqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  });
}

/**
 * Builds a realistic parabolic pouring water stream geometry from a ruptured pipe mouth
 * down to the flowing water surface below.
 */
function buildParabolicWaterJetGeometry(
  mouthPos: THREE.Vector3,
  outDirXZ: THREE.Vector2,
  waterY: number,
  throwDist: number,
  radiusTop: number,
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = 10;
  const dropH = Math.max(0.08, mouthPos.y - waterY + 0.03);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = mouthPos.x + outDirXZ.x * (throwDist * t);
    const z = mouthPos.z + outDirXZ.y * (throwDist * t);
    const y = mouthPos.y - dropH * (t * t * 0.88 + t * 0.12);
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 14, radiusTop, 9, false);
}

/**
 * Builds millimeter-accurate, photorealistic hollow 3D sinkholes (socavones) using a 3-pass WebGL
 * Stencil Portal Cutout: stratified cut-asphalt/gravel/humus/clay walls, Río Pove-grade animated
 * GLSL liquid water with Fresnel reflections & specular sparkle, parabolic water streams pouring
 * out of every ruptured concrete pipe, river boulders, collapsed asphalt slabs, and a massive
 * highway chasm at Redondel Sueño de Bolívar matching real Santo Domingo footage.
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
  const slabGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.038, 0.115));
  const collapsedPlateGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.042, 0.15));
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.085, 1));
  const pipeOuterGeo = trackGeo(new THREE.CylinderGeometry(0.064, 0.064, 0.28, 14));
  pipeOuterGeo.rotateZ(Math.PI / 2);
  const pipeInnerBoreGeo = trackGeo(new THREE.CylinderGeometry(0.049, 0.049, 0.288, 12));
  pipeInnerBoreGeo.rotateZ(Math.PI / 2);
  const pitFloorGeo = trackGeo(new THREE.CircleGeometry(0.56, 28));
  pitFloorGeo.rotateX(-Math.PI / 2);
  // Subdivided water disk so vertex waves ripple smoothly like Río Pove!
  const pitWaterGeo = trackGeo(new THREE.PlaneGeometry(1.16, 1.16, 24, 24));
  pitWaterGeo.rotateX(-Math.PI / 2);
  const rebarGeo = trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.16, 5));
  rebarGeo.rotateZ(Math.PI / 2);

  // Yellow New Jersey concrete barrier geometry (exact match to Santo Domingo Flota Imbabura site!)
  const jerseyShape = new THREE.Shape();
  jerseyShape.moveTo(-0.075, 0);
  jerseyShape.lineTo(0.075, 0);
  jerseyShape.lineTo(0.055, 0.06);
  jerseyShape.lineTo(0.03, 0.17);
  jerseyShape.lineTo(-0.03, 0.17);
  jerseyShape.lineTo(-0.055, 0.06);
  jerseyShape.closePath();
  const jerseyGeo = trackGeo(
    new THREE.ExtrudeGeometry(jerseyShape, { depth: 0.34, bevelEnabled: false }),
  );
  jerseyGeo.center();

  // Municipal sawhorse hazard barricade geometries
  const barBoardGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.1, 0.025));
  const barLegGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.26, 0.022));
  const tapeGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.022, 0.008));

  // Two-tone realistic traffic cone geometries
  const coneBaseGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.016, 0.095));
  const coneBodyGeo = trackGeo(new THREE.ConeGeometry(0.038, 0.14, 10));
  const coneCollarGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.029, 0.026, 10));

  // Repaired patch geometry
  const patchGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.022, 0.74));

  // Shared non-stencil surface materials
  const apronMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: apronTex,
      transparent: true,
      alphaTest: 0.04,
      roughness: 0.44,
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
  const jerseyYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.72,
      metalness: 0.04,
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
    waterShaderMat: THREE.ShaderMaterial;
    jetShaderMat: THREE.ShaderMaterial;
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

    // Redondel Sueño de Bolívar: MASSIVE elongated highway chasm (~3.6 x 2.9 world units wide, 2.56 deep!)
    const scale = isSueno ? 3.55 : 1.05 + Math.min(0.58, soc.diameterM * 0.115);
    const xStretch = isSueno ? 1.24 : 1.0;
    const pitDepth = isSueno ? 0.72 : Math.max(0.84, Math.min(1.14, soc.depthM * 0.34));
    const holeBaseRadius = 0.41;
    const shapeSeed = idx * 3.71 + 1.3;
    const stencilRef = (idx % 250) + 1;
    // Water depth: visible glossy flowing river channel in bottom third of crater
    const baseWaterY = isSueno ? -pitDepth * 0.62 : -pitDepth * 0.7;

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

    const portalDiskGeo = trackGeo(
      buildPortalOpeningDiskGeometry(holeBaseRadius, shapeSeed, 56, xStretch),
    );
    const pitShaftGeo = trackGeo(
      buildHollowPitShaftGeometry(holeBaseRadius, pitDepth, shapeSeed, 56, xStretch, isSueno),
    );
    const apronRingGeo = trackGeo(
      buildCrackedApronRingGeometry(holeBaseRadius, holeBaseRadius * 1.88, shapeSeed, 56, xStretch),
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

    // Helper for Pass 3 interior materials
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
        roughness: 0.8,
        metalness: 0.04,
        side: THREE.DoubleSide,
        ...stencilInteriorProps,
      }),
    );
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x16100c,
        roughness: 0.95,
        metalness: 0.02,
        ...stencilInteriorProps,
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
        color: 0x1c2026,
        roughness: 0.62,
        metalness: 0.06,
        ...stencilInteriorProps,
      }),
    );
    const innerBoulderMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x4d4944, // Wet volcanic river stones & basalt cobbles (matching real photo!)
        roughness: 0.72,
        metalness: 0.05,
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

    // Compute ruptured pipe placements first so water shader splash rings match exact pipe impact spots!
    const pipeAngle = soc.id === 'socavon_29_de_mayo' ? 0.35 : isSueno ? 0.42 : hashSeed(idx * 5.1) * Math.PI * 2;
    const pipeY = isSueno ? -pitDepth * 0.42 : -Math.min(0.32, pitDepth * 0.38);
    const jetShaderMat = trackMat(createPipeWaterJetMaterial(stencilRef));

    const splashPoints: THREE.Vector2[] = [];
    const pipeAngles = isSueno
      ? [pipeAngle, pipeAngle + Math.PI + 0.16, pipeAngle - 0.65]
      : [pipeAngle, pipeAngle + Math.PI + 0.14];

    pipeAngles.forEach((angP, pi) => {
      const lipR = evalJaggedHoleRadius(angP, holeBaseRadius, shapeSeed);
      const px = Math.cos(angP) * lipR * 0.84 * xStretch;
      const pz = Math.sin(angP) * lipR * 0.84;
      const py = pipeY + (pi === 1 ? -0.045 : pi === 2 ? -0.025 : 0);

      const pipeGroup = new THREE.Group();
      pipeGroup.position.set(px, py, pz);
      pipeGroup.rotation.y = -angP;
      pipeGroup.rotation.z = -0.15;
      const pipeOuter = new THREE.Mesh(pipeOuterGeo, innerPipeMat);
      pipeOuter.renderOrder = 12;
      const pipeBore = new THREE.Mesh(pipeInnerBoreGeo, pipeBoreMat);
      pipeBore.renderOrder = 12;
      pipeGroup.add(pipeOuter, pipeBore);
      holeCoreGroup.add(pipeGroup);

      // Inward pouring vector from the open pipe mouth toward the pit water channel
      const inDir = new THREE.Vector2(-Math.cos(angP), -Math.sin(angP)).normalize();
      const mouthWorld = new THREE.Vector3(
        px + inDir.x * 0.12,
        py - 0.02,
        pz + inDir.y * 0.12,
      );
      const throwDist = isSueno ? 0.21 : 0.17;
      const impactX = mouthWorld.x + inDir.x * throwDist;
      const impactZ = mouthWorld.z + inDir.y * throwDist;
      splashPoints.push(new THREE.Vector2(impactX, impactZ));

      // Parabolic 3D gushing water stream pouring directly out of the pipe bore into the pit water!
      const jetGeo = trackGeo(
        buildParabolicWaterJetGeometry(
          mouthWorld,
          inDir,
          baseWaterY,
          throwDist,
          pi === 2 ? 0.024 : 0.032,
        ),
      );
      const jetMesh = new THREE.Mesh(jetGeo, jetShaderMat);
      jetMesh.renderOrder = 12;
      holeCoreGroup.add(jetMesh);
    });

    const splashA = splashPoints[0] ?? new THREE.Vector2(0.1, 0.0);
    const splashB = splashPoints[1] ?? new THREE.Vector2(-0.1, 0.0);
    const waterShaderMat = trackMat(
      createRealisticPitWaterMaterial(stencilRef, pipeAngle + Math.PI * 0.5, splashA, splashB, isSueno),
    );

    // PASS 3 (renderOrder = 12): True Deep 3D Hollow Cavity Interior
    const shaftMesh = new THREE.Mesh(pitShaftGeo, wallMat);
    shaftMesh.renderOrder = 12;
    holeCoreGroup.add(shaftMesh);

    const floorMesh = new THREE.Mesh(pitFloorGeo, floorMat);
    floorMesh.position.y = -pitDepth + 0.01;
    floorMesh.scale.set(1.25 * xStretch, 1, 1.25);
    floorMesh.renderOrder = 12;
    holeCoreGroup.add(floorMesh);

    // Realistic Río Pove-grade animated glossy liquid water surface (zero puffy clouds!)
    const pitWaterMesh = new THREE.Mesh(pitWaterGeo, waterShaderMat);
    pitWaterMesh.position.y = baseWaterY;
    pitWaterMesh.scale.set(xStretch, 1, 1);
    pitWaterMesh.renderOrder = 12;
    holeCoreGroup.add(pitWaterMesh);

    // Wet dark volcanic river boulders & cobbles piled along inner channel banks (exact match to photo!)
    const boulderCount = isSueno ? 18 : 8;
    for (let b = 0; b < boulderCount; b++) {
      const ba = (b / boulderCount) * Math.PI * 2 + hashSeed(idx * 5.7 + b * 3.1) * 0.4;
      const br = (isSueno ? 0.18 : 0.16) + hashSeed(b * 9.3 + idx) * (isSueno ? 0.2 : 0.14);
      const rock = new THREE.Mesh(boulderGeo, innerBoulderMat);
      rock.position.set(
        Math.cos(ba) * br * xStretch,
        baseWaterY - 0.01 + hashSeed(b * 4.7) * 0.075,
        Math.sin(ba) * br,
      );
      rock.scale.set(
        0.55 + hashSeed(b * 2.3) * 0.85,
        0.42 + hashSeed(b * 6.1) * 0.55,
        0.55 + hashSeed(b * 8.9) * 0.8,
      );
      rock.rotation.set(hashSeed(b * 3.7) * 2, ba, hashSeed(b * 7.1) * 2);
      rock.renderOrder = 12;
      holeCoreGroup.add(rock);
    }

    // Broken thick black asphalt slabs tumbled half-submerged along the crater edge
    const fallenCount = isSueno ? 7 : 5;
    for (let f = 0; f < fallenCount; f++) {
      const fa = (f / fallenCount) * Math.PI * 2 + hashSeed(idx * 9 + f * 3.3) * 0.55;
      const fr = 0.14 + hashSeed(idx * 4 + f * 7.1) * 0.18;
      const chunk = new THREE.Mesh(collapsedPlateGeo, innerSlabMat);
      chunk.position.set(
        Math.cos(fa) * fr * xStretch,
        baseWaterY + 0.008 + hashSeed(f * 5.2) * 0.04,
        Math.sin(fa) * fr,
      );
      chunk.rotation.set(
        (hashSeed(f * 11.3) - 0.5) * 0.58,
        fa + 0.4,
        (hashSeed(f * 15.7) - 0.5) * 0.58,
      );
      chunk.scale.set(
        0.52 + hashSeed(f * 2.7) * 0.65,
        0.85,
        0.48 + hashSeed(f * 6.9) * 0.62,
      );
      chunk.renderOrder = 12;
      holeCoreGroup.add(chunk);
    }

    // Dangling rusted steel rebar protruding from cut asphalt lip
    for (let r = 0; r < 6; r++) {
      const ra = (r / 6) * Math.PI * 2 + hashSeed(idx * 13 + r * 4.7) * 0.4;
      const lipR = evalJaggedHoleRadius(ra, holeBaseRadius, shapeSeed);
      const rebar = new THREE.Mesh(rebarGeo, innerRebarMat);
      rebar.position.set(
        Math.cos(ra) * (lipR - 0.025) * xStretch,
        -0.036 - hashSeed(r * 3.9) * 0.018,
        Math.sin(ra) * (lipR - 0.025),
      );
      rebar.rotation.y = -ra + (hashSeed(r * 8.2) - 0.5) * 0.25;
      rebar.rotation.z = -0.26 - hashSeed(r * 6.4) * 0.32;
      rebar.renderOrder = 12;
      holeCoreGroup.add(rebar);
    }

    // PASS 4 (renderOrder = 13): Wet Cracked-Asphalt Collar, Overhanging Rim Chunks & Barricades
    const apronMesh = new THREE.Mesh(apronRingGeo, apronMat);
    apronMesh.receiveShadow = true;
    apronMesh.renderOrder = 13;
    apronGroup.add(apronMesh);

    const rimChunkCount = 9;
    for (let s = 0; s < rimChunkCount; s++) {
      const ang = (s / rimChunkCount) * Math.PI * 2 + hashSeed(idx * 11 + s * 5.3) * 0.28;
      const lipR = evalJaggedHoleRadius(ang, holeBaseRadius, shapeSeed);
      const dist = lipR + 0.042 + (s % 2) * 0.028;
      const slab = new THREE.Mesh(slabGeo, surfaceAsphaltMat);
      slab.position.set(
        Math.cos(ang) * dist * xStretch,
        0.005 + hashSeed(s * 9.1) * 0.012,
        Math.sin(ang) * dist,
      );
      slab.rotation.set(
        Math.sin(ang) * (0.12 + hashSeed(s * 4.7) * 0.16),
        ang + 0.35,
        -Math.cos(ang) * (0.12 + hashSeed(s * 6.1) * 0.16),
      );
      slab.scale.set(
        0.52 + hashSeed(s * 13.7) * 0.48,
        0.82,
        0.48 + hashSeed(s * 17.1) * 0.44,
      );
      slab.castShadow = true;
      slab.receiveShadow = true;
      slab.renderOrder = 13;
      apronGroup.add(slab);
    }

    if (isSueno) {
      // Heavy yellow concrete New Jersey barriers & PELIGRO hazard tape framing the giant highway chasm
      const njPositions: Array<[number, number, number]> = [
        [-0.38, -0.64, 0.12],
        [0.14, -0.66, -0.06],
        [0.64, -0.42, -0.82],
        [0.72, 0.16, 1.48],
      ];
      for (const [jx, jz, jrot] of njPositions) {
        const nj = new THREE.Mesh(jerseyGeo, jerseyYellowMat);
        nj.position.set(jx * xStretch, 0.088, jz);
        nj.rotation.y = jrot;
        nj.castShadow = true;
        nj.receiveShadow = true;
        nj.renderOrder = 13;
        barricadesGroup.add(nj);
      }
      const tapeA = new THREE.Mesh(tapeGeo, barricadeMat);
      tapeA.position.set(-0.12 * xStretch, 0.13, -0.65);
      tapeA.renderOrder = 13;
      barricadesGroup.add(tapeA);
    } else {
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
    }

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
      waterShaderMat,
      jetShaderMat,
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
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n.activeGroup.visible) continue;
      n.waterShaderMat.uniforms.uTime.value = elapsedSec + i * 1.17;
      n.jetShaderMat.uniforms.uTime.value = elapsedSec + i * 0.73;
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
