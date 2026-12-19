import * as THREE from 'three';
import {
  disposeObject3D,
  optimizeStaticGroupByMaterial,
  releaseCanvasAfterGpuUpload,
  resourcePool,
} from './webglMemory';
import { BOMBOLI_SUMMIT_X, BOMBOLI_SUMMIT_Z } from './cerroBomboliBuilder';
import { createGabledRoofGeometry } from './proceduralModels';
import type { ZaracayTextureBundle } from './proceduralTextures';

/**
 * Exact real-world GPS coordinates & scaled 3D placement for Redondel Sueño de Bolívar
 * (Western gateway of Santo Domingo de los Tsáchilas: junction of Av. Chone,
 * Av. Abraham Calazacón / By-Pass & Vía a Quevedo).
 *
 * Calibrated strictly to the same 21.78 world-units/km backdrop scale used for Cerro Bombolí:
 *  - Barrio Zaracay origin: (-0.254745, -79.165421) -> world (0, 0)
 *  - Cerro Bombolí:         (-0.246720, -79.192030) -> world (-64.5, 12.6, -19.5) [3.09 km WNW]
 *  - Sueño de Bolívar:      (-0.253520, -79.196650) -> world (-75.8, 0.62, -3.0)  [3.48 km W of Zaracay, 0.92 km SSW of Cerro Bombolí]
 */
export const ZARACAY_GPS = { lat: -0.254745, lon: -79.165421 } as const;
export const BOMBOLI_GPS = { lat: -0.24672, lon: -79.19203 } as const;
export const SUENO_BOLIVAR_GPS = { lat: -0.25352, lon: -79.19665 } as const;

export const METRO_BACKDROP_UNITS_PER_KM = 21.78;

export const SUENO_BOLIVAR_X = -75.8;
export const SUENO_BOLIVAR_Z = -3.0;
export const SUENO_BOLIVAR_BASE_Y = 0.62;
export const SUENO_BOLIVAR_FLAT_RADIUS = 13.8;

/**
 * Computes straight-line distance in kilometers between two WGS84 coordinates (equirectangular
 * approximation accurate to <0.1% near Ecuador's equator).
 */
export function computeGeoDistanceKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const meanLatRad = (((a.lat + b.lat) * 0.5) * Math.PI) / 180;
  const dxKm = (b.lon - a.lon) * 111.32 * Math.cos(meanLatRad);
  const dzKm = (b.lat - a.lat) * 111.32;
  return Math.hypot(dxKm, dzKm);
}

export const SUENO_BOLIVAR_GEO_METRICS = {
  realDistanceFromZaracayKm: Number(computeGeoDistanceKm(ZARACAY_GPS, SUENO_BOLIVAR_GPS).toFixed(2)),
  realDistanceFromBomboliKm: Number(computeGeoDistanceKm(BOMBOLI_GPS, SUENO_BOLIVAR_GPS).toFixed(2)),
  worldDistanceFromZaracay: Number(Math.hypot(SUENO_BOLIVAR_X, SUENO_BOLIVAR_Z).toFixed(2)),
  worldDistanceFromBomboli: Number(
    Math.hypot(SUENO_BOLIVAR_X - BOMBOLI_SUMMIT_X, SUENO_BOLIVAR_Z - BOMBOLI_SUMMIT_Z).toFixed(2),
  ),
} as const;

/**
 * Oblique hero camera angle positioned SW/West of Redondel Sueño de Bolívar looking ENE:
 * frames the bronze equestrian statue of Simón Bolívar, 3-tier blue-and-white mosaic fountain,
 * 4 radial walkways, and multi-lane roundabout with Cerro Bombolí rising majestically on the skyline!
 */
export const SUENO_BOLIVAR_CAMERA_POSE = {
  pos: [SUENO_BOLIVAR_X - 8.2, SUENO_BOLIVAR_BASE_Y + 4.9, SUENO_BOLIVAR_Z + 6.4] as readonly [
    number,
    number,
    number,
  ],
  target: [SUENO_BOLIVAR_X, SUENO_BOLIVAR_BASE_Y + 1.35, SUENO_BOLIVAR_Z] as readonly [
    number,
    number,
    number,
  ],
};

function hashSeed(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Procedural 512x256 blue-and-white ceramic mosaic tile texture matching the iconic
 * 3-tier concentric fountain at Redondel Sueño de Bolívar.
 */
function createMosaicFountainTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // White/ice-blue tile grout base
  ctx.fillStyle = '#e8f1f8';
  ctx.fillRect(0, 0, w, h);

  // Top & bottom deep cobalt-blue glazed border bands
  ctx.fillStyle = '#153a8a';
  ctx.fillRect(0, 0, w, 26);
  ctx.fillStyle = '#d4b483'; // Warm sandstone/granite trim rim
  ctx.fillRect(0, 26, w, 12);
  ctx.fillStyle = '#1e4fa3';
  ctx.fillRect(0, h - 24, w, 24);

  // Shimmering sky-blue, cobalt, and white mosaic tesserae
  const tileSize = 12;
  const palette = ['#f4f9fd', '#dbeeff', '#9ac8f2', '#5c9de0', '#2b6cc4', '#e8f4fc'];
  for (let y = 40; y < h - 26; y += tileSize) {
    for (let x = 0; x < w; x += tileSize) {
      const n = hashSeed(x * 0.37 + y * 1.19);
      const col = palette[Math.floor(n * palette.length)];
      ctx.fillStyle = col;
      ctx.fillRect(x + 1, y + 1, tileSize - 2, tileSize - 2);
    }
  }

  // Subtle wet water-sheet glistening vertical streaks
  for (let i = 0; i < 42; i++) {
    const sx = hashSeed(i * 7.3) * w;
    const g = ctx.createLinearGradient(sx, 26, sx, h);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.5, 'rgba(200,235,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, 26, 4 + hashSeed(i * 3.1) * 8, h - 26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural 512x512 circular multi-lane roundabout asphalt texture with crisp
 * concentric dashed white lane dividers, subtle rubber tire wear, and outer curb markings.
 */
function createRoundaboutAsphaltTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const half = size * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#333942';
  ctx.fillRect(0, 0, size, size);

  // Subtle asphalt mineral aggregate speckles
  for (let i = 0; i < 4200; i++) {
    const shade = 42 + Math.floor(hashSeed(i * 9.7) * 32);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(hashSeed(i * 2.1) * size, hashSeed(i * 5.3) * size, 2, 2);
  }

  // Concentric darkened rubber tire wear rings inside the 3-lane roundabout
  for (const rFrac of [0.68, 0.79, 0.9]) {
    ctx.strokeStyle = 'rgba(18, 22, 28, 0.34)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(half, half, half * rFrac, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Crisp dashed white roundabout lane separators
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.82)';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([16, 14]);
  for (const rFrac of [0.735, 0.845]) {
    ctx.beginPath();
    ctx.arc(half, half, half * rFrac, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Solid inner & outer thermoplastic yellow/white edge lines
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.625, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural 256x128 Santo Domingo provincial/cantonal red-yellow-green flag texture
 * (no mipmaps needed for small animated cloth banner).
 */
function createBolivarFlagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Red, yellow, green horizontal/diagonal Santo Domingo civic banner seen in reference photos
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 44);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 44, 256, 42);
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 86, 256, 42);

  // Subtle fabric fold shading
  for (let x = 0; x < 256; x += 32) {
    const g = ctx.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.08)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 32, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural 256x256 commercial building facade shared by the urban blocks encircling
 * Redondel Sueño de Bolívar (keeps texture footprint strictly tiny!).
 */
function createGatewayBuildingFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ece6dc';
  ctx.fillRect(0, 0, 256, 256);

  const floors = 3;
  const fh = 256 / floors;
  const awnings = ['#1d4ed8', '#dc2626', '#0f766e', '#d97706'];
  for (let f = 0; f < floors; f++) {
    const y0 = Math.round(f * fh);
    ctx.fillStyle = '#cfc8bc';
    ctx.fillRect(0, y0, 256, 7);
    if (f < 2) {
      for (let w = 0; w < 4; w++) {
        ctx.fillStyle = '#25384d';
        ctx.fillRect(14 + w * 60, y0 + 18, 38, 42);
        ctx.fillStyle = '#6082a3';
        ctx.fillRect(17 + w * 60, y0 + 21, 32, 18);
      }
    } else {
      for (let s = 0; s < 3; s++) {
        ctx.fillStyle = awnings[s % awnings.length];
        ctx.fillRect(12 + s * 80, y0 + 12, 68, 12);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(14 + s * 80, y0 + 24, 64, 52);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Builds the sculpted multi-part bronze rearing equestrian statue of Simón Bolívar
 * raising his saber skyward (exact silhouette of Photos 1, 2 & 3), then merges all
 * parts into a single shadow-casting static mesh for 1 draw call!
 */
function buildBolivarEquestrianStatue(bronzeMat: THREE.MeshStandardMaterial): THREE.Group {
  const statueGroup = new THREE.Group();

  const addPart = (
    geo: THREE.BufferGeometry,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
  ) => {
    const m = new THREE.Mesh(geo, bronzeMat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.scale.set(scale[0], scale[1], scale[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    statueGroup.add(m);
  };

  // Sculpted bronze rocky base slab anchoring the rearing warhorse
  addPart(new THREE.CylinderGeometry(0.46, 0.50, 0.09, 14), [0, 0.045, 0]);

  // --- REARING WARHORSE (facing +X toward Santo Domingo / Cerro Bombolí) ---
  // Muscular horse barrel torso pitched upward at ~28 degrees
  addPart(new THREE.CapsuleGeometry(0.155, 0.44, 6, 12), [0.02, 0.46, 0], [0, 0, Math.PI / 2 - 0.46]);
  // Broad horse chest & hindquarters
  addPart(new THREE.SphereGeometry(0.16, 10, 8), [0.19, 0.56, 0], [0, 0, 0], [1.1, 1.05, 0.92]);
  addPart(new THREE.SphereGeometry(0.155, 10, 8), [-0.16, 0.36, 0], [0, 0, 0], [1.15, 1.0, 0.95]);

  // Proud arched neck & thick sculpted mane
  addPart(new THREE.CapsuleGeometry(0.088, 0.28, 5, 10), [0.30, 0.72, 0], [0, 0, -0.34]);
  addPart(new THREE.BoxGeometry(0.09, 0.28, 0.045), [0.24, 0.74, 0], [0, 0, -0.25]);

  // Horse head tucked proudly forward with muzzle & ears
  addPart(new THREE.CapsuleGeometry(0.062, 0.16, 5, 8), [0.40, 0.84, 0], [0, 0, 0.98]);
  addPart(new THREE.ConeGeometry(0.022, 0.075, 5), [0.35, 0.95, 0.032], [0.15, 0, -0.2]);
  addPart(new THREE.ConeGeometry(0.022, 0.075, 5), [0.35, 0.95, -0.032], [-0.15, 0, -0.2]);

  // Two planted powerful hind legs anchored to the plinth
  for (const side of [-1, 1]) {
    const z = side * 0.078;
    // Upper hind thigh
    addPart(new THREE.CapsuleGeometry(0.056, 0.19, 4, 8), [-0.21, 0.24, z], [0, 0, 0.36]);
    // Lower hind cannon & hoof
    addPart(new THREE.CapsuleGeometry(0.034, 0.17, 4, 8), [-0.16, 0.12, z], [0, 0, -0.28]);
    addPart(new THREE.CylinderGeometry(0.034, 0.042, 0.05, 7), [-0.12 + side * 0.04, 0.07, z]);
  }

  // Two raised bent forelegs pawing forward in mid-air (iconic rearing pose from Photo 2!)
  // Right foreleg extended higher forward
  addPart(new THREE.CapsuleGeometry(0.044, 0.19, 4, 8), [0.33, 0.56, 0.075], [0, 0, -0.92]);
  addPart(new THREE.CapsuleGeometry(0.030, 0.18, 4, 8), [0.47, 0.45, 0.075], [0, 0, 0.45]);
  // Left foreleg bent sharply tighter
  addPart(new THREE.CapsuleGeometry(0.044, 0.18, 4, 8), [0.32, 0.52, -0.075], [0, 0, -1.18]);
  addPart(new THREE.CapsuleGeometry(0.030, 0.16, 4, 8), [0.41, 0.38, -0.075], [0, 0, 0.62]);

  // Dramatic thick flowing sculpted horse tail curving down behind hindquarters
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.29, 0.40, 0),
    new THREE.Vector3(-0.42, 0.36, 0),
    new THREE.Vector3(-0.47, 0.20, 0),
    new THREE.Vector3(-0.42, 0.08, 0),
  ]);
  addPart(new THREE.TubeGeometry(tailCurve, 10, 0.046, 7, false), [0, 0, 0]);

  // --- SIMÓN BOLÍVAR RIDER ---
  // Saddle & seated boots hugging horse flanks
  addPart(new THREE.BoxGeometry(0.20, 0.08, 0.26), [-0.01, 0.60, 0], [0, 0, 0.25]);
  for (const side of [-1, 1]) {
    addPart(new THREE.CapsuleGeometry(0.038, 0.20, 4, 8), [0.02, 0.47, side * 0.14], [0, 0, -0.25]);
  }
  // Upright uniformed torso & broad shoulders
  addPart(new THREE.CapsuleGeometry(0.082, 0.22, 5, 10), [0.01, 0.78, 0], [0, 0, -0.08]);
  addPart(new THREE.SphereGeometry(0.068, 9, 8), [0.03, 0.99, 0]); // Sculpted head

  // Dramatic billowing cape swept backward behind Bolívar's shoulders (exact profile of Photo 2!)
  const capeGeo = new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI, 0, Math.PI * 0.85);
  addPart(capeGeo, [-0.11, 0.77, 0], [0, -Math.PI * 0.5, 0.42], [1.15, 1.35, 0.88]);

  // Left arm extending forward gripping the reins
  addPart(new THREE.CapsuleGeometry(0.028, 0.18, 4, 7), [0.13, 0.79, -0.08], [0.22, 0, -0.82]);

  // Iconic raised right arm thrust high skyward brandishing Bolívar's saber/sword!
  addPart(new THREE.CapsuleGeometry(0.030, 0.29, 4, 8), [0.07, 1.07, 0.07], [0, 0, -0.18]);
  // Long slender saber blade pointing skyward-forward
  addPart(new THREE.CylinderGeometry(0.005, 0.011, 0.44, 6), [0.18, 1.38, 0.07], [0, 0, -0.52]);
  // Sword crossguard hilt
  addPart(new THREE.BoxGeometry(0.07, 0.014, 0.022), [0.09, 1.21, 0.07], [0, 0, -0.52]);

  optimizeStaticGroupByMaterial(statueGroup);
  return statueGroup;
}

export interface SuenoBolivarHandle {
  group: THREE.Group;
  update: (elapsedSec: number) => void;
  dispose: () => void;
}

interface RoundaboutVehicleSpec {
  laneR: number;
  baseAngle: number;
  angularSpeed: number;
  length: number;
  width: number;
  height: number;
  cabinLen: number;
  cabinH: number;
  colorHex: number;
}

interface FountainJetSpec {
  kind: 'main' | 'cascade';
  x: number;
  y: number;
  z: number;
  baseH: number;
  radius: number;
  tiltX: number;
  tiltZ: number;
  yaw: number;
  phase: number;
}

/**
 * Builds a realistic multi-frond arched tropical palm crown (10 pinnate drooping fronds)
 * replacing fake cone geometry, cached once in ResourcePool.
 */
function buildRealisticPalmCrownGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;

  const frondCount = 10;
  for (let f = 0; f < frondCount; f++) {
    const yaw = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.14;
    const isUpper = f % 2 === 0;
    const frondLen = isUpper ? 1.05 : 1.24;
    const frondW = isUpper ? 0.34 : 0.4;
    const rise = isUpper ? 0.42 : 0.16;
    const droop = isUpper ? -0.22 : -0.58;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const perpX = -sinY;
    const perpZ = cosY;

    const segs = 4;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const dist = t * frondLen;
      const arcY = 2.34 + rise * Math.sin(t * Math.PI * 0.72) + droop * t * t;
      const halfW = frondW * 0.5 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.88 + 0.12);
      const cx = cosY * dist;
      const cz = sinY * dist;
      const foldDrop = halfW * 0.22;

      // Left edge, midrib, right edge (V-shaped botanical frond profile!)
      positions.push(cx - perpX * halfW, arcY - foldDrop, cz - perpZ * halfW);
      positions.push(cx, arcY, cz);
      positions.push(cx + perpX * halfW, arcY - foldDrop, cz + perpZ * halfW);

      normals.push(-perpX * 0.25, 0.96, -perpZ * 0.25);
      normals.push(0, 1, 0);
      normals.push(perpX * 0.25, 0.96, perpZ * 0.25);

      uvs.push(0, t, 0.5, t, 1, t);

      if (s < segs) {
        const row0 = vOffset + s * 3;
        const row1 = row0 + 3;
        indices.push(row0, row1, row0 + 1, row0 + 1, row1, row1 + 1);
        indices.push(row0 + 1, row1 + 1, row0 + 2, row0 + 2, row1 + 1, row1 + 2);
      }
    }
    vOffset += (segs + 1) * 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a lush crossed-card Chocó tropical broadleaf canopy geometry matching Zaracay's trees.
 */
function buildBroadleafCanopyGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;

  const cards: Array<{ yaw: number; tilt: number; y: number; w: number; h: number }> = [
    { yaw: 0, tilt: 0.12, y: 1.52, w: 1.68, h: 1.48 },
    { yaw: Math.PI / 3, tilt: -0.1, y: 1.56, w: 1.62, h: 1.45 },
    { yaw: (Math.PI * 2) / 3, tilt: 0.14, y: 1.48, w: 1.72, h: 1.42 },
    { yaw: Math.PI / 6, tilt: 1.18, y: 1.88, w: 1.52, h: 1.46 },
  ];

  for (const c of cards) {
    const hw = c.w * 0.5;
    const hh = c.h * 0.5;
    const m = new THREE.Matrix4()
      .makeTranslation(0, c.y, 0)
      .multiply(new THREE.Matrix4().makeRotationY(c.yaw))
      .multiply(new THREE.Matrix4().makeRotationX(c.tilt));
    const corners = [
      new THREE.Vector3(-hw, -hh, 0).applyMatrix4(m),
      new THREE.Vector3(hw, -hh, 0).applyMatrix4(m),
      new THREE.Vector3(hw, hh, 0).applyMatrix4(m),
      new THREE.Vector3(-hw, hh, 0).applyMatrix4(m),
    ];
    for (const p of corners) {
      positions.push(p.x, p.y, p.z);
      normals.push(0, 1, 0);
    }
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(vOffset, vOffset + 1, vOffset + 2, vOffset, vOffset + 2, vOffset + 3);
    vOffset += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Helper to create a road BoxGeometry with cleanly tiled top-surface UVs along road length
 * so we reuse Zaracay's streetAsphaltAvenida texture directly with ZERO extra texture clones.
 */
function createTiledRoadBoxGeo(lengthX: number, heightY: number, widthZ: number, tileLen = 2.4): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(lengthX, heightY, widthZ);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const repV = Math.max(1, lengthX / tileLen);
  for (let i = 0; i < uv.count; i++) {
    if (norm.getY(i) > 0.5) {
      // Rotate top UVs 90° so streetAsphaltAvenida lane stripes align along X (road direction)
      const u = uv.getX(i);
      const v = uv.getY(i);
      uv.setXY(i, v, u * repV);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds the 3D Redondel Sueño de Bolívar monument, 3-tier blue-and-white mosaic fountain,
 * bronze equestrian statue of Simón Bolívar, 4 radial walkways, perimeter fence, blue lamp
 * posts, waving Santo Domingo flags, circulating roundabout traffic, realistic tropical
 * foliage, retaining embankment, commercial parking forecourt, and Zaracay-grade gateway
 * buildings — placed at exact real-world distance (-75.8, 0.62, -3.0) with minimal draw
 * calls via InstancedMesh + ResourcePool + static geometry merging + shared PBR textures.
 */
export function buildSuenoDeBolivarLandmark(
  maxAniso: number,
  isSoftwareGl: boolean,
  textures?: ZaracayTextureBundle,
): SuenoBolivarHandle {
  const root = new THREE.Group();
  root.position.set(SUENO_BOLIVAR_X, SUENO_BOLIVAR_BASE_Y, SUENO_BOLIVAR_Z);

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTexs: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTexs.push(t);
    return t;
  };

  const mosaicTex = trackTex(createMosaicFountainTexture(maxAniso));
  const roundaboutAsphaltTex = trackTex(createRoundaboutAsphaltTexture(maxAniso));
  const flagTex = trackTex(createBolivarFlagTexture());
  const fallbackFacadeTex = textures ? null : trackTex(createGatewayBuildingFacadeTexture(maxAniso));

  // Shared PBR materials reusing Zaracay's already-loaded normal/roughness/albedo maps (ZERO extra GPU texture RAM!)
  const asphaltRoundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: roundaboutAsphaltTex,
      normalMap: textures?.asphaltNormal ?? null,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: textures?.asphaltRoughness ?? null,
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const avenueAsphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: textures ? 0xdbe0e6 : 0x343a44,
      map: textures?.streetAsphaltAvenida ?? null,
      normalMap: textures?.asphaltNormal ?? null,
      normalScale: new THREE.Vector2(0.44, 0.44),
      roughnessMap: textures?.asphaltRoughness ?? null,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const urbanApronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x676d72,
      map: textures?.concreteWeathered ?? null,
      normalMap: textures?.concreteNormal ?? null,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9dde2,
      map: textures?.sidewalkTile ?? null,
      normalMap: textures?.concreteNormal ?? null,
      normalScale: new THREE.Vector2(0.34, 0.34),
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const curbYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a428,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const laneStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe8edf3,
      roughness: 0.7,
      metalness: 0.0,
    }),
  );
  const stonePlazaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e5e9,
      map: textures?.plazaPaver ?? null,
      normalMap: textures?.concreteNormal ?? null,
      normalScale: new THREE.Vector2(0.34, 0.34),
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const walkwayTerracottaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0bfb0,
      map: textures?.sidewalkTile ?? null,
      normalMap: textures?.concreteNormal ?? null,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.82,
      metalness: 0.02,
    }),
  );
  const lawnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: textures ? 0x9ac884 : 0x2f6a28,
      map: textures?.grassTurf ?? null,
      normalMap: textures?.grassTurfNormal ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const flowerBedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb62331, // Vibrant crimson-red croton/ixora hedges seen in Photos 1, 3, 4
      map: textures?.grassTurf ?? null,
      normalMap: textures?.grassTurfNormal ?? null,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const retainingWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x62666a,
      map: textures?.concreteWeathered ?? null,
      normalMap: textures?.concreteNormal ?? null,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const mosaicMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mosaicTex,
      roughness: 0.3,
      metalness: 0.08,
      envMapIntensity: 0.9,
    }),
  );
  const graniteLipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcabca8,
      map: textures?.concreteWeathered ?? null,
      normalMap: textures?.concreteNormal ?? null,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.58,
      metalness: 0.05,
    }),
  );
  const navyPlinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162b54,
      roughness: 0.36,
      metalness: 0.18,
      envMapIntensity: 0.72,
    }),
  );
  const poolWaterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2ca2cb,
      emissive: 0x0b3a4f,
      emissiveIntensity: 0.22,
      normalMap: textures?.waterNormal ?? null,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.12,
      metalness: 0.16,
      envMapIntensity: 1.24,
    }),
  );
  const bronzeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x624a34,
      roughness: 0.32,
      metalness: 0.8,
      envMapIntensity: 1.2,
    }),
  );
  const whiteFenceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.44,
      metalness: 0.26,
    }),
  );
  const benchGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e5c3a,
      roughness: 0.54,
      metalness: 0.18,
    }),
  );
  const blueLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d84c9, // Signature sky-blue lamp posts of Photo 3
      roughness: 0.34,
      metalness: 0.5,
    }),
  );
  const yellowBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.6,
      metalness: 0.05,
    }),
  );
  const metalPoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.32,
      metalness: 0.74,
    }),
  );

  // --- 1. MULTI-LANE CIRCULAR ROUNDABOUT, 4 CONVERGING AVENUES, SIDEWALKS, CURBS & RETAINING WALL ---
  const staticGroundGroup = new THREE.Group();

  // Subtle textured urban concrete/asphalt base apron blending smoothly into Santo Domingo plain
  const urbanApron = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(14.4, 15.2, 0.03, 44)),
    urbanApronMat,
  );
  urbanApron.position.y = 0.008;
  urbanApron.receiveShadow = !isSoftwareGl;
  staticGroundGroup.add(urbanApron);

  // Main roundabout asphalt disc (outerR = 5.88)
  const roundaboutDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(5.88, 5.98, 0.08, 48)),
    asphaltRoundMat,
  );
  roundaboutDisc.position.y = 0.04;
  roundaboutDisc.receiveShadow = !isSoftwareGl;
  staticGroundGroup.add(roundaboutDisc);

  // Outer raised concrete ring sidewalk framing the roundabout roadway
  const outerRingSidewalk = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(5.9, 6.72, 48)),
    sidewalkMat,
  );
  outerRingSidewalk.rotation.x = -Math.PI / 2;
  outerRingSidewalk.position.y = 0.088;
  outerRingSidewalk.receiveShadow = !isSoftwareGl;
  staticGroundGroup.add(outerRingSidewalk);

  // 4 converging multi-lane avenues (Av. Calazacón ENE [Flota Imbabura corridor!], Vía a Quevedo S, Av. Chone W, By-Pass N)
  const avenueAngles = [0.22, Math.PI * 0.5 + 0.12, Math.PI + 0.18, Math.PI * 1.5 + 0.08];
  for (let aIdx = 0; aIdx < avenueAngles.length; aIdx++) {
    const ang = avenueAngles[aIdx];
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const perpX = -sinA;
    const perpZ = cosA;
    // Extend Av. Calazacón ENE (aIdx === 0) cleanly beyond the Flota Imbabura sinkhole corridor (r = 10.4 .. 16.2)
    const roadLen = aIdx === 0 ? 15.6 : 11.4;
    const roadWidth = aIdx === 0 ? 3.25 : 3.0;
    const roadDist = 5.2 + roadLen * 0.5;

    const road = new THREE.Mesh(createTiledRoadBoxGeo(roadLen, 0.076, roadWidth, 2.5), avenueAsphaltMat);
    road.position.set(cosA * roadDist, 0.038, sinA * roadDist);
    road.rotation.y = -ang;
    road.receiveShadow = !isSoftwareGl;
    staticGroundGroup.add(road);

    // Raised concrete sidewalks + painted yellow-gold curbs flanking BOTH sides of every avenue
    for (const side of [-1, 1]) {
      const swOffset = roadWidth * 0.5 + 0.44;
      const swStartDist = 6.2 + (roadLen - 1.0) * 0.5;
      const sw = new THREE.Mesh(new THREE.BoxGeometry(roadLen - 1.0, 0.115, 0.88), sidewalkMat);
      sw.position.set(cosA * swStartDist + perpX * side * swOffset, 0.058, sinA * swStartDist + perpZ * side * swOffset);
      sw.rotation.y = -ang;
      sw.receiveShadow = !isSoftwareGl;
      staticGroundGroup.add(sw);

      const curbOffset = roadWidth * 0.5 + 0.04;
      const curb = new THREE.Mesh(new THREE.BoxGeometry(roadLen - 1.2, 0.122, 0.09), curbYellowMat);
      curb.position.set(cosA * swStartDist + perpX * side * curbOffset, 0.062, sinA * swStartDist + perpZ * side * curbOffset);
      curb.rotation.y = -ang;
      staticGroundGroup.add(curb);
    }

    // Crisp zebra pedestrian crosswalk bars where each avenue enters the roundabout
    const zebraDist = 6.18;
    for (let zBar = -3; zBar <= 3; zBar++) {
      const zLat = zBar * 0.36;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.012, 0.16), laneStripeMat);
      bar.position.set(cosA * zebraDist + perpX * zLat, 0.081, sinA * zebraDist + perpZ * zLat);
      bar.rotation.y = -ang;
      staticGroundGroup.add(bar);
    }

    // Triangular green median traffic island with raised curb rim at each avenue mouth (distinctive feature in Photo 4!)
    const islandShape = new THREE.Shape();
    islandShape.moveTo(0, -0.68);
    islandShape.lineTo(2.4, 0);
    islandShape.lineTo(0, 0.68);
    islandShape.closePath();
    const islandGeo = new THREE.ExtrudeGeometry(islandShape, {
      depth: 0.13,
      bevelEnabled: false,
    });
    islandGeo.rotateX(Math.PI / 2);
    const island = new THREE.Mesh(islandGeo, lawnMat);
    island.position.set(cosA * 6.55, 0.165, sinA * 6.55);
    island.rotation.y = -ang;
    staticGroundGroup.add(island);

    const islandCurbShape = new THREE.Shape();
    islandCurbShape.moveTo(-0.08, -0.78);
    islandCurbShape.lineTo(2.58, 0);
    islandCurbShape.lineTo(-0.08, 0.78);
    islandCurbShape.closePath();
    const islandCurbGeo = new THREE.ExtrudeGeometry(islandCurbShape, {
      depth: 0.10,
      bevelEnabled: false,
    });
    islandCurbGeo.rotateX(Math.PI / 2);
    const islandCurb = new THREE.Mesh(islandCurbGeo, sidewalkMat);
    islandCurb.position.set(cosA * 6.55, 0.13, sinA * 6.55);
    islandCurb.rotation.y = -ang;
    staticGroundGroup.add(islandCurb);
  }

  // Iconic dark weathered concrete/stone retaining embankment wall along the W/NW perimeter (visible in Photo 1 & 4!)
  for (let s = 0; s < 10; s++) {
    const a = 2.48 + s * 0.145;
    const rWall = 7.75;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.92, 0.34), retainingWallMat);
    seg.position.set(Math.cos(a) * rWall, 0.46, Math.sin(a) * rWall);
    seg.rotation.y = -a + Math.PI * 0.5;
    staticGroundGroup.add(seg);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.42), sidewalkMat);
    cap.position.set(Math.cos(a) * rWall, 0.94, Math.sin(a) * rWall);
    cap.rotation.y = -a + Math.PI * 0.5;
    staticGroundGroup.add(cap);
  }

  // Commercial paved parking forecourt + tall highway billboard on the SSW approach (bottom of aerial Photo 4!)
  const lotAngle = 2.15;
  const lotX = Math.cos(lotAngle) * 9.8;
  const lotZ = Math.sin(lotAngle) * 9.8;
  const parkingLot = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.06, 4.2), avenueAsphaltMat);
  parkingLot.position.set(lotX, 0.032, lotZ);
  parkingLot.rotation.y = -lotAngle + Math.PI * 0.5;
  parkingLot.receiveShadow = !isSoftwareGl;
  staticGroundGroup.add(parkingLot);

  const billboardPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.1, 8), metalPoleMat);
  billboardPole.position.set(lotX + 0.6, 1.55, lotZ - 0.5);
  const billboardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.88, 0.12), navyPlinthMat);
  billboardFrame.position.set(lotX + 0.6, 3.05, lotZ - 0.5);
  billboardFrame.rotation.y = 0.55;
  const billboardFace = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.74, 0.14), yellowBaseMat);
  billboardFace.position.set(lotX + 0.6, 3.05, lotZ - 0.5);
  billboardFace.rotation.y = 0.55;
  staticGroundGroup.add(billboardPole, billboardFrame, billboardFace);

  // --- 2. CENTRAL MONUMENT ISLAND, 4 CROSS RADIAL WALKWAYS & LAWNS (Photos 1 & 4) ---
  // Outer concrete promenade sidewalk ring (r = 3.58)
  const outerWalk = new THREE.Mesh(
    new THREE.CylinderGeometry(3.58, 3.66, 0.15, 44),
    stonePlazaMat,
  );
  outerWalk.position.y = 0.08;
  outerWalk.receiveShadow = !isSoftwareGl;
  staticGroundGroup.add(outerWalk);

  // Lush green circular lawn deck (r = 3.24) split into 4 quadrants by the cross walkways
  const lawnDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(3.24, 3.28, 0.175, 40),
    lawnMat,
  );
  lawnDeck.position.y = 0.09;
  lawnDeck.receiveShadow = !isSoftwareGl;
  staticGroundGroup.add(lawnDeck);

  // Central pale concrete promenade circling the fountain (r = 2.02)
  const innerPlaza = new THREE.Mesh(
    new THREE.CylinderGeometry(2.02, 2.05, 0.19, 36),
    stonePlazaMat,
  );
  innerPlaza.position.y = 0.096;
  innerPlaza.receiveShadow = !isSoftwareGl;
  staticGroundGroup.add(innerPlaza);

  // 4 cross-shaped radial stone/terracotta walkways connecting outer rim to fountain promenade
  for (let i = 0; i < 2; i++) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(7.16, 0.195, 0.68), walkwayTerracottaMat);
    walk.position.y = 0.098;
    walk.rotation.y = (i * Math.PI) / 2;
    walk.receiveShadow = !isSoftwareGl;
    staticGroundGroup.add(walk);
  }

  // 4 curved crimson-red ornamental shrub beds + 8 green park benches inside the 4 lawn quadrants
  for (let q = 0; q < 4; q++) {
    const qMid = (q + 0.5) * (Math.PI * 0.5);
    // Organic domed crimson croton/ixora shrub clusters hugging the lawn arc (Photos 1 & 3)
    for (let s = -2; s <= 2; s++) {
      const a = qMid + s * 0.19;
      const bed = new THREE.Mesh(
        new THREE.SphereGeometry(0.24 + (s % 2 === 0 ? 0.04 : 0), 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
        flowerBedMat,
      );
      bed.scale.set(1.25, 0.65, 1.0);
      bed.position.set(Math.cos(a) * 2.68, 0.175, Math.sin(a) * 2.68);
      staticGroundGroup.add(bed);
    }

    // 2 dark-green park benches per quadrant along the inner lawn border (Photo 1!)
    for (const offset of [-0.34, 0.34]) {
      const ba = qMid + offset;
      const bx = Math.cos(ba) * 2.18;
      const bz = Math.sin(ba) * 2.18;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.14), benchGreenMat);
      seat.position.set(bx, 0.26, bz);
      seat.rotation.y = -ba + Math.PI * 0.5;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.04), benchGreenMat);
      back.position.set(
        bx + Math.cos(ba) * 0.06,
        0.33,
        bz + Math.sin(ba) * 0.06,
      );
      back.rotation.y = -ba + Math.PI * 0.5;
      staticGroundGroup.add(seat, back);
    }

    // Perimeter white top & bottom horizontal fence rails spanning this quadrant (leaving walkway gaps)
    const arcLen = Math.PI * 0.5 - 0.24;
    const arcStart = q * Math.PI * 0.5 + 0.12;
    for (const ry of [0.23, 0.40]) {
      const railGeo = new THREE.TorusGeometry(3.26, 0.016, 6, 18, arcLen);
      railGeo.rotateX(Math.PI * 0.5);
      railGeo.rotateY(-arcStart);
      const rail = new THREE.Mesh(railGeo, whiteFenceMat);
      rail.position.y = ry;
      staticGroundGroup.add(rail);
    }
  }

  // --- 3. ICONIC 3-TIER BLUE-AND-WHITE MOSAIC FOUNTAIN (Photos 1, 2, 3) ---
  // Outer pool concrete rim wall + shimmering turquoise water pool
  const poolRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.70, 0.09, 10, 36),
    stonePlazaMat,
  );
  poolRim.rotation.x = Math.PI * 0.5;
  poolRim.position.y = 0.25;
  staticGroundGroup.add(poolRim);

  const poolWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.66, 1.66, 0.14, 32),
    poolWaterMat,
  );
  poolWater.position.y = 0.21;
  staticGroundGroup.add(poolWater);

  // 3 stepped concentric mosaic tiers with sandstone trim ledges & blue water rings
  const tiers: Array<{ r: number; h: number; yBottom: number }> = [
    { r: 1.34, h: 0.28, yBottom: 0.24 },
    { r: 1.02, h: 0.28, yBottom: 0.52 },
    { r: 0.72, h: 0.28, yBottom: 0.80 },
  ];
  for (const tier of tiers) {
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(tier.r, tier.r + 0.025, tier.h, 32),
      mosaicMat,
    );
    wall.position.y = tier.yBottom + tier.h * 0.5;
    wall.castShadow = !isSoftwareGl;
    wall.receiveShadow = !isSoftwareGl;
    staticGroundGroup.add(wall);

    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(tier.r, 0.032, 8, 32),
      graniteLipMat,
    );
    lip.rotation.x = Math.PI * 0.5;
    lip.position.y = tier.yBottom + tier.h;
    staticGroundGroup.add(lip);

    const tierWater = new THREE.Mesh(
      new THREE.CylinderGeometry(tier.r - 0.03, tier.r - 0.03, 0.02, 28),
      poolWaterMat,
    );
    tierWater.position.y = tier.yBottom + tier.h - 0.005;
    staticGroundGroup.add(tierWater);
  }

  // Dark navy/slate upper monumental pedestal crowning Tier 3 (Photo 2!)
  const upperPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.56, 0.28, 24),
    navyPlinthMat,
  );
  upperPlinth.position.y = 1.08 + 0.14;
  upperPlinth.castShadow = !isSoftwareGl;
  staticGroundGroup.add(upperPlinth);

  const plinthCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.045, 24),
    graniteLipMat,
  );
  plinthCollar.position.y = 1.09;
  staticGroundGroup.add(plinthCollar);

  // Merge all static plaza + fountain + avenue meshes by material into minimal draw calls!
  optimizeStaticGroupByMaterial(staticGroundGroup);
  root.add(staticGroundGroup);

  // --- 4. BRONZE REARING EQUESTRIAN STATUE OF SIMÓN BOLÍVAR (1 merged draw call!) ---
  const bolivarStatue = buildBolivarEquestrianStatue(bronzeMat);
  bolivarStatue.position.set(0, 1.36, 0);
  // Orient Simón Bolívar proudly facing ENE toward Cerro Bombolí & central Santo Domingo
  bolivarStatue.rotation.y = 0.45;
  root.add(bolivarStatue);

  // --- 5. INSTANCED WHITE VERTICAL-BAR PERIMETER FENCE PICKETS (1 draw call!) ---
  const picketGeo = resourcePool.getGeometry('sueno_fence_picket', () => {
    const g = new THREE.CylinderGeometry(0.014, 0.014, 0.24, 5);
    g.translate(0, 0.12, 0);
    return g;
  });
  const picketAngles: number[] = [];
  for (let q = 0; q < 4; q++) {
    const start = q * Math.PI * 0.5 + 0.13;
    const end = (q + 1) * Math.PI * 0.5 - 0.13;
    const countPerQuad = 24;
    for (let i = 0; i <= countPerQuad; i++) {
      picketAngles.push(start + (i / countPerQuad) * (end - start));
    }
  }
  const fencePicketsInst = new THREE.InstancedMesh(picketGeo, whiteFenceMat, picketAngles.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < picketAngles.length; i++) {
    const a = picketAngles[i];
    dummy.position.set(Math.cos(a) * 3.26, 0.17, Math.sin(a) * 3.26);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    fencePicketsInst.setMatrixAt(i, dummy.matrix);
  }
  fencePicketsInst.instanceMatrix.needsUpdate = true;
  fencePicketsInst.computeBoundingSphere();
  root.add(fencePicketsInst);

  // --- 6. INSTANCED ANIMATED FOUNTAIN WATER JETS & CASCADING ARCS (1 draw call!) ---
  const waterJetGeo = resourcePool.getGeometry('sueno_fountain_jet_cyl', () => {
    const g = new THREE.CylinderGeometry(0.022, 0.056, 1.0, 6, 1, true);
    g.translate(0, 0.5, 0);
    return g;
  });
  const waterJetMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xeef8ff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const jetSpecs: FountainJetSpec[] = [];
  // 4 tall vertical white plume jets shooting skyward from Tier 2 around the statue (Photo 1 & 3!)
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI * 0.5);
    jetSpecs.push({
      kind: 'main',
      x: Math.cos(a) * 0.94,
      y: 0.78,
      z: Math.sin(a) * 0.94,
      baseH: 1.38 + (i % 2) * 0.18,
      radius: 1.15,
      tiltX: 0,
      tiltZ: 0,
      yaw: a,
      phase: i * 1.4,
    });
  }
  // 20 delicate cascading water curtains spilling between tiers (Photo 3!)
  for (let tIdx = 0; tIdx < 2; tIdx++) {
    const r = tIdx === 0 ? 1.06 : 1.38;
    const y = tIdx === 0 ? 0.52 : 0.24;
    const count = 10;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + tIdx * 0.31;
      jetSpecs.push({
        kind: 'cascade',
        x: Math.cos(a) * r,
        y,
        z: Math.sin(a) * r,
        baseH: 0.34,
        radius: 0.62,
        tiltX: 0.26,
        tiltZ: 0,
        yaw: -a + Math.PI * 0.5,
        phase: i * 0.7 + tIdx * 2.1,
      });
    }
  }
  const fountainJetsInst = new THREE.InstancedMesh(waterJetGeo, waterJetMat, jetSpecs.length);
  fountainJetsInst.frustumCulled = false;
  root.add(fountainJetsInst);

  // --- 7. TALL SANTO DOMINGO FLAGPOLES WITH YELLOW BASES (Photo 1 & 3!) ---
  const animatedFlags: Array<{ mesh: THREE.Mesh; baseYaw: number; phase: number }> = [];
  const flagMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: flagTex,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const flagGeo = trackGeo(new THREE.PlaneGeometry(0.95, 0.56, 4, 1));
  flagGeo.translate(0.475, 0, 0);

  const flagAngles = [0.78, 2.38, 4.18];
  const flagpoleGroup = new THREE.Group();
  for (let i = 0; i < flagAngles.length; i++) {
    const a = flagAngles[i];
    const fx = Math.cos(a) * 2.92;
    const fz = Math.sin(a) * 2.92;
    const yBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.18, 6), yellowBaseMat);
    yBase.position.set(fx, 0.25, fz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 3.65, 6), metalPoleMat);
    pole.position.set(fx, 0.25 + 1.825, fz);
    flagpoleGroup.add(yBase, pole);

    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(fx, 3.56, fz);
    flagMesh.userData.dynamic = true;
    root.add(flagMesh);
    animatedFlags.push({ mesh: flagMesh, baseYaw: -a + 0.6, phase: i * 1.9 });
  }
  optimizeStaticGroupByMaterial(flagpoleGroup);
  root.add(flagpoleGroup);

  // --- 8. INSTANCED SKY-BLUE LAMP POSTS & TROPICAL PALMS (Photos 2 & 3!) ---
  const blueLampGeo = resourcePool.getGeometry('sueno_blue_lamp_pole', () => {
    const g = new THREE.CylinderGeometry(0.028, 0.036, 1.85, 6);
    g.translate(0, 0.925, 0);
    return g;
  });
  const lampHeadGeo = resourcePool.getGeometry('sueno_lamp_cap', () => {
    const g = new THREE.ConeGeometry(0.13, 0.10, 8);
    g.translate(0, 1.86, 0);
    return g;
  });
  const lampCount = 8;
  const lampPolesInst = new THREE.InstancedMesh(blueLampGeo, blueLampMat, lampCount);
  const lampHeadsInst = new THREE.InstancedMesh(lampHeadGeo, whiteFenceMat, lampCount);
  for (let i = 0; i < lampCount; i++) {
    const a = (i / lampCount) * Math.PI * 2 + 0.39;
    dummy.position.set(Math.cos(a) * 3.05, 0.17, Math.sin(a) * 3.05);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    lampPolesInst.setMatrixAt(i, dummy.matrix);
    lampHeadsInst.setMatrixAt(i, dummy.matrix);
  }
  lampPolesInst.instanceMatrix.needsUpdate = true;
  lampHeadsInst.instanceMatrix.needsUpdate = true;
  lampPolesInst.computeBoundingSphere();
  lampHeadsInst.computeBoundingSphere();
  root.add(lampPolesInst, lampHeadsInst);

  // --- 8B. REALISTIC TROPICAL PALMS (10-FROND ARCHED CROWNS) & LUSH CHOCÓ BROADLEAF TREES ---
  const palmTrunkGeo = resourcePool.getGeometry('sueno_palm_trunk_v2', () => {
    const g = new THREE.CylinderGeometry(0.055, 0.115, 2.38, 7);
    g.translate(0, 1.19, 0);
    return g;
  });
  const palmCrownGeo = resourcePool.getGeometry('sueno_palm_crown_fronds_v2', buildRealisticPalmCrownGeo);
  const palmTrunkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: textures ? 0xb8a38c : 0x6b5642,
      map: textures?.treeBark ?? null,
      normalMap: textures?.barkNormal ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const palmCrownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: textures ? 0x6ba64e : 0x2d6e26,
      map: textures?.broadTropicalLeafAlpha ?? null,
      alphaTest: textures ? 0.36 : 0,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );
  const tmpCol = new THREE.Color();

  const palmPositions: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.28;
    const nearAve = avenueAngles.some((aa) => Math.abs(Math.atan2(Math.sin(a - aa), Math.cos(a - aa))) < 0.28);
    if (nearAve) continue;
    const rad = 6.95 + hashSeed(i * 7.1) * 1.45;
    palmPositions.push([
      Math.cos(a) * rad,
      Math.sin(a) * rad,
      0.88 + hashSeed(i * 3.9) * 0.42,
      (hashSeed(i * 5.7) - 0.5) * 0.08,
    ]);
  }
  const palmTrunksInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmPositions.length);
  const palmCrownsInst = new THREE.InstancedMesh(palmCrownGeo, palmCrownMat, palmPositions.length);
  const palmTints = [0x6da64d, 0x5c9640, 0x7ab254, 0x51883a];
  for (let i = 0; i < palmPositions.length; i++) {
    const [px, pz, sc, lean] = palmPositions[i];
    dummy.position.set(px, 0.04, pz);
    dummy.rotation.set(lean, i * 1.15, -lean * 0.7);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    palmTrunksInst.setMatrixAt(i, dummy.matrix);
    palmCrownsInst.setMatrixAt(i, dummy.matrix);
    palmCrownsInst.setColorAt(i, tmpCol.setHex(palmTints[i % palmTints.length]));
  }
  palmTrunksInst.instanceMatrix.needsUpdate = true;
  palmCrownsInst.instanceMatrix.needsUpdate = true;
  if (palmCrownsInst.instanceColor) palmCrownsInst.instanceColor.needsUpdate = true;
  palmTrunksInst.computeBoundingSphere();
  palmCrownsInst.computeBoundingSphere();
  root.add(palmTrunksInst, palmCrownsInst);

  // Lush Chocó tropical broadleaf trees (Zaracay-grade foliage canopy + ground contact shadows!)
  const treeTrunkGeo = resourcePool.getGeometry('sueno_choco_trunk', () => {
    const g = new THREE.CylinderGeometry(0.075, 0.13, 1.15, 6);
    g.translate(0, 0.575, 0);
    return g;
  });
  const treeCanopyGeo = resourcePool.getGeometry('sueno_choco_canopy', buildBroadleafCanopyGeo);
  const treeCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: textures ? 0x6b9e4b : 0x2f6828,
      map: textures?.foliageCanopyAlpha ?? null,
      alphaTest: textures ? 0.42 : 0,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
    }),
  );
  const contactShadowGeo = resourcePool.getGeometry('sueno_contact_shadow_quad', () => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures?.contactShadowSoft ?? null,
      color: 0x0b1218,
      transparent: true,
      opacity: textures ? 0.55 : 0.22,
      depthWrite: false,
    }),
  );

  const broadleafTrees: Array<[number, number, number]> = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.14;
    const nearAve = avenueAngles.some((aa) => Math.abs(Math.atan2(Math.sin(a - aa), Math.cos(a - aa))) < 0.24);
    if (nearAve) continue;
    const rad = 8.0 + (i % 3) * 2.1 + hashSeed(i * 8.3) * 1.6;
    broadleafTrees.push([Math.cos(a) * rad, Math.sin(a) * rad, 0.82 + hashSeed(i * 5.1) * 0.55]);
  }
  // Extra lush trees flanking Av. Calazacón behind the Flota Imbabura sinkhole corridor (Photo 6 & 8!)
  const cos0 = Math.cos(avenueAngles[0]);
  const sin0 = Math.sin(avenueAngles[0]);
  const p0x = -sin0;
  const p0z = cos0;
  for (const [along, lat, sc] of [
    [9.2, -3.4, 1.15],
    [12.4, -3.8, 1.28],
    [15.6, -3.5, 1.05],
    [10.2, 4.1, 1.05],
    [18.6, 3.8, 1.18],
    [17.8, -3.2, 1.18],
  ] as const) {
    broadleafTrees.push([cos0 * along + p0x * lat, sin0 * along + p0z * lat, sc]);
  }

  const chocoTrunksInst = new THREE.InstancedMesh(treeTrunkGeo, palmTrunkMat, broadleafTrees.length);
  const chocoCanopyInst = new THREE.InstancedMesh(treeCanopyGeo, treeCanopyMat, broadleafTrees.length);
  const chocoShadowsInst = new THREE.InstancedMesh(contactShadowGeo, contactShadowMat, broadleafTrees.length);
  const canopyPalette = [0x588f3d, 0x4b7e34, 0x6ea34b, 0x3e6f2c, 0x76ab52];
  for (let i = 0; i < broadleafTrees.length; i++) {
    const [tx, tz, sc] = broadleafTrees[i];
    dummy.position.set(tx, 0.04, tz);
    dummy.rotation.set(0, hashSeed(i * 4.1) * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    chocoTrunksInst.setMatrixAt(i, dummy.matrix);
    chocoCanopyInst.setMatrixAt(i, dummy.matrix);
    chocoCanopyInst.setColorAt(i, tmpCol.setHex(canopyPalette[i % canopyPalette.length]));

    dummy.position.set(tx, 0.06, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sc * 1.9, 1, sc * 1.9);
    dummy.updateMatrix();
    chocoShadowsInst.setMatrixAt(i, dummy.matrix);
  }
  chocoTrunksInst.instanceMatrix.needsUpdate = true;
  chocoCanopyInst.instanceMatrix.needsUpdate = true;
  chocoShadowsInst.instanceMatrix.needsUpdate = true;
  if (chocoCanopyInst.instanceColor) chocoCanopyInst.instanceColor.needsUpdate = true;
  chocoTrunksInst.computeBoundingSphere();
  chocoCanopyInst.computeBoundingSphere();
  chocoShadowsInst.computeBoundingSphere();
  root.add(chocoTrunksInst, chocoCanopyInst, chocoShadowsInst);

  // --- 8C. INSTANCED HIGHWAY STREETLIGHT / UTILITY POLES LINING ALL 4 AVENUES (Photos 1, 4, 6, 8!) ---
  const utilityPoleGeo = resourcePool.getGeometry('sueno_utility_pole', () => {
    const g = new THREE.CylinderGeometry(0.032, 0.048, 2.85, 6);
    g.translate(0, 1.425, 0);
    return g;
  });
  const utilityArmGeo = resourcePool.getGeometry('sueno_utility_arm', () => {
    const g = new THREE.BoxGeometry(0.045, 0.04, 0.68);
    g.translate(0, 2.78, 0.24);
    return g;
  });
  const poleSpecs: Array<[number, number, number]> = [];
  for (let aIdx = 0; aIdx < avenueAngles.length; aIdx++) {
    const ang = avenueAngles[aIdx];
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const px = -sa;
    const pz = ca;
    const maxD = aIdx === 0 ? 18.8 : 14.5;
    for (let d = 7.4; d <= maxD; d += 3.6) {
      for (const side of [-1, 1]) {
        const lat = (aIdx === 0 ? 1.95 : 1.82) * side;
        poleSpecs.push([ca * d + px * lat, sa * d + pz * lat, -ang + (side > 0 ? Math.PI : 0)]);
      }
    }
  }
  const utilityPolesInst = new THREE.InstancedMesh(utilityPoleGeo, metalPoleMat, poleSpecs.length);
  const utilityArmsInst = new THREE.InstancedMesh(utilityArmGeo, metalPoleMat, poleSpecs.length);
  for (let i = 0; i < poleSpecs.length; i++) {
    const [x, z, yaw] = poleSpecs[i];
    dummy.position.set(x, 0.08, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    utilityPolesInst.setMatrixAt(i, dummy.matrix);
    utilityArmsInst.setMatrixAt(i, dummy.matrix);
  }
  utilityPolesInst.instanceMatrix.needsUpdate = true;
  utilityArmsInst.instanceMatrix.needsUpdate = true;
  utilityPolesInst.computeBoundingSphere();
  utilityArmsInst.computeBoundingSphere();
  root.add(utilityPolesInst, utilityArmsInst);

  // --- 9. INSTANCED CIRCULATING ROUNDABOUT VEHICLES WITH WHEELS, LIGHTS & CONTACT SHADOWS ---
  const vehicleSpecs: RoundaboutVehicleSpec[] = [];
  const vehiclePalette = [
    0xfacc15, // Iconic Santo Domingo yellow taxi
    0xf8fafc, // White SUV
    0x1d4ed8, // Blue Santo Domingo urban bus
    0xfacc15, // Yellow taxi
    0x94a3b8, // Silver sedan
    0xdc2626, // Red pickup
    0xfacc15, // Yellow taxi
    0x0ea5e9, // Light-blue municipal bus
    0x334155, // Dark gray SUV
    0xfacc15, // Yellow taxi
    0xe2e8f0, // White utility pickup
    0x1e3a8a, // Dark blue executive minivan
  ];
  for (let i = 0; i < 12; i++) {
    const isInnerLane = i % 2 === 0;
    const isBus = i === 2 || i === 7;
    vehicleSpecs.push({
      laneR: isInnerLane ? 4.22 : 5.14,
      baseAngle: (i / 12) * Math.PI * 2,
      angularSpeed: isInnerLane ? 0.34 : 0.27, // Counter-clockwise roundabout flow, separate radii -> zero collision!
      length: isBus ? 0.98 : 0.48,
      width: isBus ? 0.33 : 0.245,
      height: isBus ? 0.27 : 0.125,
      cabinLen: isBus ? 0.90 : 0.26,
      cabinH: isBus ? 0.14 : 0.095,
      colorHex: vehiclePalette[i % vehiclePalette.length],
    });
  }

  const unitBoxGeo = resourcePool.getGeometry('unit_box_bottom_pivot', () => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    return g;
  });
  const wheelCylGeo = resourcePool.getGeometry('sueno_veh_wheel_cyl', () => {
    const g = new THREE.CylinderGeometry(0.048, 0.048, 0.036, 8);
    g.rotateZ(Math.PI * 0.5);
    return g;
  });
  const vehBodyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.26,
      clearcoat: 0.78,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.86,
    }),
  );
  const vehCabinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x162231,
      roughness: 0.14,
      metalness: 0.42,
      clearcoat: 0.9,
      envMapIntensity: 1.0,
    }),
  );
  const vehWheelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.15 }),
  );
  const vehHeadlightMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xfff7d6 }),
  );
  const vehTaillightMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );

  const vehBodiesInst = new THREE.InstancedMesh(unitBoxGeo, vehBodyMat, vehicleSpecs.length);
  const vehCabinsInst = new THREE.InstancedMesh(unitBoxGeo, vehCabinMat, vehicleSpecs.length);
  const vehWheelsInst = new THREE.InstancedMesh(wheelCylGeo, vehWheelMat, vehicleSpecs.length * 4);
  const vehHeadlightsInst = new THREE.InstancedMesh(unitBoxGeo, vehHeadlightMat, vehicleSpecs.length);
  const vehTaillightsInst = new THREE.InstancedMesh(unitBoxGeo, vehTaillightMat, vehicleSpecs.length);
  const vehShadowsInst = new THREE.InstancedMesh(contactShadowGeo, contactShadowMat, vehicleSpecs.length);
  for (const inst of [
    vehBodiesInst,
    vehCabinsInst,
    vehWheelsInst,
    vehHeadlightsInst,
    vehTaillightsInst,
    vehShadowsInst,
  ]) {
    inst.frustumCulled = false;
  }

  for (let i = 0; i < vehicleSpecs.length; i++) {
    vehBodiesInst.setColorAt(i, tmpCol.setHex(vehicleSpecs[i].colorHex));
  }
  if (vehBodiesInst.instanceColor) vehBodiesInst.instanceColor.needsUpdate = true;
  root.add(
    vehBodiesInst,
    vehCabinsInst,
    vehWheelsInst,
    vehHeadlightsInst,
    vehTaillightsInst,
    vehShadowsInst,
  );

  // Parked cars in the SSW commercial forecourt lot (matching aerial Photo 4!)
  const parkedCarsCount = 8;
  const parkedBodiesInst = new THREE.InstancedMesh(unitBoxGeo, vehBodyMat, parkedCarsCount);
  const parkedCabinsInst = new THREE.InstancedMesh(unitBoxGeo, vehCabinMat, parkedCarsCount);
  const parkedYaw = -lotAngle + Math.PI * 0.5;
  const cosLot = Math.cos(parkedYaw);
  const sinLot = Math.sin(parkedYaw);
  const parkedPalette = [0xf8fafc, 0xef4444, 0x334155, 0xfacc15, 0x94a3b8, 0x1d4ed8, 0xe2e8f0, 0x111827];
  for (let i = 0; i < parkedCarsCount; i++) {
    const row = i < 4 ? -0.95 : 0.95;
    const col = ((i % 4) - 1.5) * 0.92;
    const px = lotX + cosLot * col - sinLot * row;
    const pz = lotZ + sinLot * col + cosLot * row;
    dummy.position.set(px, 0.08, pz);
    dummy.rotation.set(0, parkedYaw, 0);
    dummy.scale.set(0.24, 0.125, 0.46);
    dummy.updateMatrix();
    parkedBodiesInst.setMatrixAt(i, dummy.matrix);
    parkedBodiesInst.setColorAt(i, tmpCol.setHex(parkedPalette[i % parkedPalette.length]));

    dummy.position.set(px, 0.205, pz);
    dummy.scale.set(0.21, 0.09, 0.25);
    dummy.updateMatrix();
    parkedCabinsInst.setMatrixAt(i, dummy.matrix);
  }
  parkedBodiesInst.instanceMatrix.needsUpdate = true;
  parkedCabinsInst.instanceMatrix.needsUpdate = true;
  if (parkedBodiesInst.instanceColor) parkedBodiesInst.instanceColor.needsUpdate = true;
  parkedBodiesInst.computeBoundingSphere();
  parkedCabinsInst.computeBoundingSphere();
  root.add(parkedBodiesInst, parkedCabinsInst);

  // --- 10. ZARACAY-GRADE COMMERCIAL & RESIDENTIAL GATEWAY BUILDINGS (SHARED PBR FACADES + PITCHED ROOFS + ROTOPLAS TANKS!) ---
  const makeFacadeMat = (map: THREE.Texture | null) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map,
        normalMap: textures?.facadeNormal ?? null,
        normalScale: new THREE.Vector2(0.52, 0.52),
        roughnessMap: textures?.facadeRoughness ?? null,
        roughness: 0.8,
        metalness: 0.08,
      }),
    );

  const bldgWallMats = [
    makeFacadeMat(textures?.facadeCommercial ?? fallbackFacadeTex),
    makeFacadeMat(textures?.facadeResidential ?? fallbackFacadeTex),
    makeFacadeMat(textures?.facadeModernGlass ?? fallbackFacadeTex),
  ];
  const gableRoofGeo = resourcePool.getGeometry('sueno_gabled_roof', createGabledRoofGeometry);
  const zincRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe3ec,
      map: textures?.roofZinc ?? null,
      normalMap: textures?.roofNormal ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.56,
      metalness: 0.36,
    }),
  );
  const terraRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd99b82,
      map: textures?.roofTerracotta ?? null,
      normalMap: textures?.roofNormal ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.78,
      metalness: 0.05,
    }),
  );
  const parapetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd2da,
      map: textures?.concreteWeathered ?? null,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  const rotoplasGeo = resourcePool.getGeometry('sueno_rotoplas_tank', () => {
    const g = new THREE.CylinderGeometry(0.11, 0.125, 0.24, 8);
    g.translate(0, 0.12, 0);
    return g;
  });
  const rotoplasMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.12 }),
  );
  const awningMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, metalness: 0.05 }),
  );

  interface GatewayBuildingSpec {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    yaw: number;
    facadeStyle: 0 | 1 | 2;
    roofStyle: 'zinc' | 'terra' | 'flat';
    wallHex: number;
    hasTank: boolean;
    awningHex: number | null;
  }

  const gatewayBuildings: GatewayBuildingSpec[] = [];
  const wallTones = [0xf5efe6, 0xebe3d7, 0xe1e8ee, 0xf0e1cf, 0xe6ecf2, 0xf4e7d8, 0xdfe7e3];
  const awningTones = [0x1d4ed8, 0xdc2626, 0x0f766e, 0xd97706, 0x1e40af];

  // Ring of Santo Domingo 2-3 story commercial & residential blocks encircling Redondel Sueño de Bolívar
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2 + 0.09;
    const nearAve = avenueAngles.some((aa) => Math.abs(Math.atan2(Math.sin(a - aa), Math.cos(a - aa))) < 0.24);
    if (nearAve) continue;
    // Skip right on top of the SSW parking forecourt
    if (Math.abs(Math.atan2(Math.sin(a - lotAngle), Math.cos(a - lotAngle))) < 0.34) continue;
    const rad = 9.0 + (i % 3) * 2.15 + hashSeed(i * 11.3) * 1.45;
    const facadeStyle = (i % 3) as 0 | 1 | 2;
    const roofStyle: GatewayBuildingSpec['roofStyle'] =
      i % 4 === 0 ? 'flat' : i % 3 === 0 ? 'terra' : 'zinc';
    gatewayBuildings.push({
      x: Math.cos(a) * rad,
      z: Math.sin(a) * rad,
      w: 1.65 + hashSeed(i * 4.7) * 1.35,
      h: 1.05 + hashSeed(i * 9.1) * 1.45,
      d: 1.5 + hashSeed(i * 6.3) * 1.15,
      yaw: -a + Math.PI * 0.5,
      facadeStyle,
      roofStyle,
      wallHex: wallTones[i % wallTones.length],
      hasTank: i % 2 === 0,
      awningHex: facadeStyle === 0 ? awningTones[i % awningTones.length] : null,
    });
  }

  // Commercial storefronts lining BOTH sides of Av. Calazacón along the Flota Imbabura sinkhole corridor (Photos 6 & 8!)
  const corridorBldgs: Array<{ along: number; side: -1 | 1; w: number; h: number; d: number; style: 0 | 1 | 2 }> = [
    { along: 8.6, side: -1, w: 2.3, h: 1.45, d: 1.7, style: 0 },
    { along: 11.4, side: -1, w: 2.5, h: 1.18, d: 1.65, style: 0 }, // "Encomiendas / Vulcanizadora" low commercial block behind crater!
    { along: 14.3, side: -1, w: 2.1, h: 1.75, d: 1.75, style: 1 },
    { along: 17.2, side: -1, w: 2.4, h: 1.32, d: 1.65, style: 2 },
    { along: 9.4, side: 1, w: 2.2, h: 1.62, d: 1.7, style: 2 },
    { along: 12.6, side: 1, w: 2.4, h: 1.25, d: 1.6, style: 0 },
    { along: 15.8, side: 1, w: 2.3, h: 1.55, d: 1.7, style: 1 },
  ];
  for (let i = 0; i < corridorBldgs.length; i++) {
    const cb = corridorBldgs[i];
    const lat = cb.side * (3.25 * 0.5 + 1.0 + cb.d * 0.5 + 0.55);
    gatewayBuildings.push({
      x: cos0 * cb.along + p0x * lat,
      z: sin0 * cb.along + p0z * lat,
      w: cb.w,
      h: cb.h,
      d: cb.d,
      yaw: -avenueAngles[0] + (cb.side > 0 ? Math.PI : 0),
      facadeStyle: cb.style,
      roofStyle: i % 3 === 0 ? 'flat' : i % 2 === 0 ? 'zinc' : 'terra',
      wallHex: wallTones[(i + 2) % wallTones.length],
      hasTank: true,
      awningHex: cb.style === 0 ? awningTones[i % awningTones.length] : null,
    });
  }

  // Group buildings by facade style (3 InstancedMesh draw calls) + roof style (3 draw calls) + tanks + awnings + contact shadows
  for (let styleIdx = 0; styleIdx < 3; styleIdx++) {
    const bucket = gatewayBuildings.filter((b) => b.facadeStyle === styleIdx);
    if (bucket.length === 0) continue;
    const inst = new THREE.InstancedMesh(unitBoxGeo, bldgWallMats[styleIdx], bucket.length);
    inst.castShadow = false;
    inst.receiveShadow = false;
    for (let i = 0; i < bucket.length; i++) {
      const b = bucket[i];
      dummy.position.set(b.x, 0.02, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, tmpCol.setHex(b.wallHex));
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  const zincBucket = gatewayBuildings.filter((b) => b.roofStyle === 'zinc');
  const terraBucket = gatewayBuildings.filter((b) => b.roofStyle === 'terra');
  const flatBucket = gatewayBuildings.filter((b) => b.roofStyle === 'flat');

  const mountGableRoofs = (bucket: GatewayBuildingSpec[], mat: THREE.Material) => {
    if (bucket.length === 0) return;
    const inst = new THREE.InstancedMesh(gableRoofGeo, mat, bucket.length);
    inst.castShadow = false;
    inst.receiveShadow = false;
    for (let i = 0; i < bucket.length; i++) {
      const b = bucket[i];
      dummy.position.set(b.x, b.h + 0.02, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.w * 1.05, 0.36 + (i % 3) * 0.08, b.d * 1.05);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  };
  mountGableRoofs(zincBucket, zincRoofMat);
  mountGableRoofs(terraBucket, terraRoofMat);

  if (flatBucket.length > 0) {
    const flatInst = new THREE.InstancedMesh(unitBoxGeo, parapetMat, flatBucket.length);
    flatInst.castShadow = false;
    for (let i = 0; i < flatBucket.length; i++) {
      const b = flatBucket[i];
      dummy.position.set(b.x, b.h + 0.02, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.w * 1.04, 0.14, b.d * 1.04);
      dummy.updateMatrix();
      flatInst.setMatrixAt(i, dummy.matrix);
    }
    flatInst.instanceMatrix.needsUpdate = true;
    flatInst.computeBoundingSphere();
    root.add(flatInst);
  }

  // Rooftop blue Rotoplas water tanks + ground-floor shop awnings + soft building contact shadows
  const tankBldgs = gatewayBuildings.filter((b) => b.hasTank && b.roofStyle === 'flat');
  if (tankBldgs.length > 0) {
    const tankInst = new THREE.InstancedMesh(rotoplasGeo, rotoplasMat, tankBldgs.length);
    for (let i = 0; i < tankBldgs.length; i++) {
      const b = tankBldgs[i];
      dummy.position.set(b.x + 0.25, b.h + 0.16, b.z - 0.15);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      tankInst.setMatrixAt(i, dummy.matrix);
    }
    tankInst.instanceMatrix.needsUpdate = true;
    tankInst.computeBoundingSphere();
    root.add(tankInst);
  }

  const awningBldgs = gatewayBuildings.filter((b) => b.awningHex !== null);
  if (awningBldgs.length > 0) {
    const awningInst = new THREE.InstancedMesh(unitBoxGeo, awningMat, awningBldgs.length);
    for (let i = 0; i < awningBldgs.length; i++) {
      const b = awningBldgs[i];
      const fX = Math.sin(b.yaw) * (b.d * 0.5 + 0.18);
      const fZ = Math.cos(b.yaw) * (b.d * 0.5 + 0.18);
      dummy.position.set(b.x + fX, 0.52, b.z + fZ);
      dummy.rotation.set(0.22, b.yaw, 0);
      dummy.scale.set(b.w * 0.88, 0.06, 0.36);
      dummy.updateMatrix();
      awningInst.setMatrixAt(i, dummy.matrix);
      awningInst.setColorAt(i, tmpCol.setHex(b.awningHex!));
    }
    awningInst.instanceMatrix.needsUpdate = true;
    if (awningInst.instanceColor) awningInst.instanceColor.needsUpdate = true;
    awningInst.computeBoundingSphere();
    root.add(awningInst);
  }

  if (gatewayBuildings.length > 0) {
    const bShadowsInst = new THREE.InstancedMesh(contactShadowGeo, contactShadowMat, gatewayBuildings.length);
    for (let i = 0; i < gatewayBuildings.length; i++) {
      const b = gatewayBuildings[i];
      dummy.position.set(b.x, 0.035, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.w * 1.24, 1, b.d * 1.24);
      dummy.updateMatrix();
      bShadowsInst.setMatrixAt(i, dummy.matrix);
    }
    bShadowsInst.instanceMatrix.needsUpdate = true;
    bShadowsInst.computeBoundingSphere();
    root.add(bShadowsInst);
  }

  // --- LIVE ANIMATION TICK (Zero allocations per frame!) ---
  const update = (elapsedSec: number) => {
    // 1. Pulse the 4 tall vertical fountain water jets & 20 cascading streams
    for (let i = 0; i < jetSpecs.length; i++) {
      const j = jetSpecs[i];
      const pulse =
        j.kind === 'main'
          ? 0.88 + 0.18 * Math.sin(elapsedSec * 4.4 + j.phase) + 0.06 * Math.cos(elapsedSec * 9.1 + j.phase)
          : 0.92 + 0.1 * Math.sin(elapsedSec * 6.2 + j.phase);
      dummy.position.set(j.x, j.y, j.z);
      dummy.rotation.set(j.tiltX, j.yaw, j.tiltZ);
      dummy.scale.set(j.radius, j.baseH * pulse, j.radius);
      dummy.updateMatrix();
      fountainJetsInst.setMatrixAt(i, dummy.matrix);
    }
    fountainJetsInst.instanceMatrix.needsUpdate = true;

    // 2. Smooth counter-clockwise traffic flow in 2 separate roundabout lanes (with 4 wheels, headlights, taillights & shadows!)
    for (let i = 0; i < vehicleSpecs.length; i++) {
      const v = vehicleSpecs[i];
      const theta = v.baseAngle + elapsedSec * v.angularSpeed;
      const vx = Math.cos(theta) * v.laneR;
      const vz = Math.sin(theta) * v.laneR;
      // Tangent heading for counter-clockwise motion around +Y
      const yaw = -theta;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      const rightX = cosY;
      const rightZ = -sinY;

      dummy.position.set(vx, 0.105, vz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(v.width, v.height, v.length);
      dummy.updateMatrix();
      vehBodiesInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(vx - sinY * 0.02, 0.105 + v.height, vz - cosY * 0.02);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(v.width * 0.86, v.cabinH, v.cabinLen);
      dummy.updateMatrix();
      vehCabinsInst.setMatrixAt(i, dummy.matrix);

      // Headlight & taillight strips
      const halfL = v.length * 0.5 + 0.008;
      dummy.position.set(vx + sinY * halfL, 0.105 + v.height * 0.42, vz + cosY * halfL);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(v.width * 0.78, 0.028, 0.014);
      dummy.updateMatrix();
      vehHeadlightsInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(vx - sinY * halfL, 0.105 + v.height * 0.44, vz - cosY * halfL);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(v.width * 0.78, 0.028, 0.014);
      dummy.updateMatrix();
      vehTaillightsInst.setMatrixAt(i, dummy.matrix);

      // Soft ground contact shadow
      dummy.position.set(vx, 0.088, vz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(v.width * 1.48, 1, v.length * 1.24);
      dummy.updateMatrix();
      vehShadowsInst.setMatrixAt(i, dummy.matrix);

      // 4 rotating wheels planted on the asphalt
      const wxOff = v.width * 0.48;
      const wzOff = v.length * 0.31;
      for (let wi = 0; wi < 4; wi++) {
        const sx = wi % 2 === 0 ? -wxOff : wxOff;
        const sz = wi < 2 ? wzOff : -wzOff;
        dummy.position.set(
          vx + rightX * sx + sinY * sz,
          0.118,
          vz + rightZ * sx + cosY * sz,
        );
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        vehWheelsInst.setMatrixAt(i * 4 + wi, dummy.matrix);
      }
    }
    vehBodiesInst.instanceMatrix.needsUpdate = true;
    vehCabinsInst.instanceMatrix.needsUpdate = true;
    vehWheelsInst.instanceMatrix.needsUpdate = true;
    vehHeadlightsInst.instanceMatrix.needsUpdate = true;
    vehTaillightsInst.instanceMatrix.needsUpdate = true;
    vehShadowsInst.instanceMatrix.needsUpdate = true;

    // 3. Gentle equatorial breeze wave on the 3 Santo Domingo flags
    for (let i = 0; i < animatedFlags.length; i++) {
      const f = animatedFlags[i];
      f.mesh.rotation.y = f.baseYaw + Math.sin(elapsedSec * 2.4 + f.phase) * 0.22;
      f.mesh.rotation.z = Math.cos(elapsedSec * 3.1 + f.phase) * 0.04;
    }
  };

  // Initialize instance matrices immediately on frame 0
  update(0);

  return {
    group: root,
    update,
    dispose: () => {
      disposeObject3D(root, { disposeTextures: false, disposeShared: false });
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedMats) m.dispose();
      for (const t of ownedTexs) t.dispose();
    },
  };
}
