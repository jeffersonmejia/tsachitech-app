import * as THREE from 'three';
import { releaseCanvasAfterGpuUpload, resourcePool } from './webglMemory';
import {
  createLeafyFoliageClusterGeometry,
  createOrganicTreeTrunkGeometry,
} from './proceduralModels';

/**
 * Georeferenced summit position of Cerro Bombolí (-0.24672, -79.19203 | 620 msnm),
 * placed at authentic panoramic distance WNW of Av. Quito and Barrio Zaracay (550 msnm)
 * along true azimuth 106.8° ESE across Santo Domingo's dense urban plain.
 */
export const BOMBOLI_SUMMIT_X = -64.5;
export const BOMBOLI_SUMMIT_Z = -19.5;
export const BOMBOLI_SUMMIT_Y = 12.6;

export interface BomboliSharedTextures {
  treeBark?: THREE.Texture;
  barkNormal?: THREE.Texture;
  foliageCanopyAlpha?: THREE.Texture;
  grassTurf?: THREE.Texture;
}

function seededNoise(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates a realistic urban Santo Domingo satellite-style city-block texture
 * (paved avenues, dense rectangular urban blocks, concrete/zinc/terracotta rooftops)
 * so the valley plain between Cerro Bombolí, Av. Quito, and Barrio Zaracay reads as
 * authentic dense Santo Domingo city fabric.
 */
export function createSantoDomingoUrbanPlainTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6c737b';
  ctx.fillRect(0, 0, size, size);

  const blockSize = 32;
  for (let gx = 0; gx < size; gx += blockSize) {
    for (let gy = 0; gy < size; gy += blockSize) {
      const seed = gx * 3.1 + gy * 7.7;
      ctx.fillStyle = seededNoise(seed) > 0.5 ? '#84898f' : '#7b8086';
      ctx.fillRect(gx + 3, gy + 3, blockSize - 6, blockSize - 6);

      const subCols = 2 + (seededNoise(seed + 1.3) > 0.5 ? 1 : 0);
      const subRows = 2 + (seededNoise(seed + 2.7) > 0.5 ? 1 : 0);
      const cellW = (blockSize - 8) / subCols;
      const cellH = (blockSize - 8) / subRows;

      for (let r = 0; r < subRows; r++) {
        for (let c = 0; c < subCols; c++) {
          const rs = seededNoise(seed + r * 11.3 + c * 17.9);
          if (rs < 0.34) ctx.fillStyle = '#adb5bd';
          else if (rs < 0.56) ctx.fillStyle = '#969ea6';
          else if (rs < 0.74) ctx.fillStyle = '#b98366';
          else if (rs < 0.88) ctx.fillStyle = '#c5baaa';
          else ctx.fillStyle = '#5a7051';

          ctx.fillRect(
            gx + 4 + c * cellW + 0.6,
            gy + 4 + r * cellH + 0.6,
            Math.max(2, cellW - 1.2),
            Math.max(2, cellH - 1.2),
          );
        }
      }
    }
  }

  // Crisp arterial avenue grid
  ctx.fillStyle = '#474f59';
  for (let i = 0; i < size; i += 128) {
    ctx.fillRect(i, 0, 5, size);
    ctx.fillRect(0, i, size, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 12);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural interlocking terracotta brick road texture with bright yellow curbs,
 * matching the iconic spiral road ascending Cerro Bombolí.
 */
function createTerracottaBrickRoadTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm terracotta brick base
  ctx.fillStyle = '#9c5a4a';
  ctx.fillRect(0, 0, w, h);

  // Subtle interlocking adoquín brick grid
  const bw = 16;
  const bh = 10;
  for (let row = 0; row < h / bh; row++) {
    const offset = (row % 2) * (bw * 0.5);
    for (let col = -1; col < w / bw + 1; col++) {
      const s = seededNoise(row * 17.3 + col * 31.1);
      const r = Math.round(148 + s * 28);
      const g = Math.round(84 + s * 20);
      const b = Math.round(70 + s * 16);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(col * bw + offset + 1, row * bh + 1, bw - 2, bh - 2);
    }
  }

  // Subtle central tire wear tracks
  ctx.fillStyle = 'rgba(42, 34, 32, 0.14)';
  ctx.fillRect(68, 0, 28, h);
  ctx.fillRect(160, 0, 28, h);

  // Dashed muted yellow centerline
  ctx.fillStyle = 'rgba(234, 198, 72, 0.72)';
  for (let y = 8; y < h; y += 36) {
    ctx.fillRect(w * 0.5 - 2, y, 4, 18);
  }

  // Bright yellow painted curbs on both edges (signature Cerro Bombolí look)
  ctx.fillStyle = '#e5b81b';
  ctx.fillRect(0, 0, 14, h);
  ctx.fillRect(w - 14, 0, 14, h);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 4, h);
  ctx.fillRect(w - 4, 0, 4, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 22);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural hexagonal grey cobblestone promenade texture for the Mirador deck & Sanctuary courtyard.
 */
function createHexCobblePlazaTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#646b72';
  ctx.fillRect(0, 0, size, size);

  const r = 11;
  const dx = r * 1.75;
  const dy = r * 1.52;
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
      const cy = row * dy;
      const n = seededNoise(row * 23.1 + col * 11.7);
      const shade = Math.round(122 + n * 30);
      ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 5})`;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6;
        const px = cx + Math.cos(a) * (r - 1.1);
        const py = cy + Math.sin(a) * (r - 1.1);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural stone retaining wall texture for the terraced embankments around Bombolí summit.
 */
function createStoneRetainingWallTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c5952';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 20) {
    const off = ((y / 20) % 2) * 18;
    for (let x = -20; x < size + 20; x += 36) {
      const s = seededNoise(x * 1.9 + y * 5.3);
      const c = Math.round(108 + s * 42);
      ctx.fillStyle = `rgb(${c + 6},${c + 2},${c - 6})`;
      ctx.fillRect(x + off + 2, y + 2, 32, 16);
    }
  }
  // Subtle tropical moss streaks near top/bottom
  ctx.fillStyle = 'rgba(54, 83, 44, 0.28)';
  ctx.fillRect(0, 0, size, 24);
  ctx.fillRect(0, size - 22, size, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 1.5);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural facade texture for the surrounding Santo Domingo city buildings
 * so the distant urban fabric has real windows, balconies, and concrete variation.
 */
function createCityFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eef0f2';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal floor bands
  ctx.fillStyle = 'rgba(15, 23, 42, 0.1)';
  for (let y = 24; y < h; y += 32) {
    ctx.fillRect(0, y, w, 3);
  }

  // Regular window grid
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const lit = seededNoise(row * 11.3 + col * 19.7) > 0.72;
      ctx.fillStyle = lit ? '#d8e3ed' : '#334155';
      ctx.fillRect(10 + col * 30, 8 + row * 32, 16, 13);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(10 + col * 30, 8 + row * 32, 16, 4);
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
 * Generates the iconic colorful "SANTO DOMINGO" monumental letters texture
 * mounted at the Mirador del Cerro Bombolí overlooking the city.
 */
function createSantoDomingoSignTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Steel support bar between SANTO and DOMINGO
  ctx.fillStyle = '#475569';
  ctx.fillRect(156, 174, 712, 12);
  for (const sx of [215, 365, 515, 665, 815]) {
    ctx.fillRect(sx, 150, 10, 58);
  }

  // Top row: SANTO (authentic green-to-red Santo Domingo flag palette)
  const topLetters: Array<{ ch: string; color: string }> = [
    { ch: 'S', color: '#166534' },
    { ch: 'A', color: '#15803D' },
    { ch: 'N', color: '#B91C1C' },
    { ch: 'T', color: '#DC2626' },
    { ch: 'O', color: '#DC2626' },
  ];
  ctx.font = '900 134px "Plus Jakarta Sans", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  topLetters.forEach((item, idx) => {
    const x = 232 + idx * 140;
    const y = 96;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillText(item.ch, x + 5, y + 6);
    ctx.fillStyle = item.color;
    ctx.fillText(item.ch, x, y);
  });

  // Bottom row: DOMINGO (authentic vibrant multicolor Tsáchila/Mirador letters)
  const botLetters: Array<{ ch: string; color: string }> = [
    { ch: 'D', color: '#0284C7' },
    { ch: 'O', color: '#EA580C' },
    { ch: 'M', color: '#C026D3' },
    { ch: 'I', color: '#16A34A' },
    { ch: 'N', color: '#7E22CE' },
    { ch: 'G', color: '#F59E0B' },
    { ch: 'O', color: '#1D4ED8' },
  ];
  ctx.font = '900 144px "Plus Jakarta Sans", "Arial Black", sans-serif';
  botLetters.forEach((item, idx) => {
    const x = 110 + idx * 134;
    const y = 278;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillText(item.ch, x + 5, y + 6);
    ctx.fillStyle = item.color;
    ctx.fillText(item.ch, x, y);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Generates the upright "Santo Domingo · Mapa Turístico" signboard seen right beside the letters.
 */
function createTouristMapSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 374);

  // Header brand
  ctx.fillStyle = '#1e293b';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Santo Domingo', 48, 52);
  ctx.fillStyle = '#0284c7';
  ctx.font = '700 15px "DM Sans", sans-serif';
  ctx.fillText('MAPA TURÍSTICO', 28, 92);

  // Stylized map silhouette of Santo Domingo province
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(50, 200);
  ctx.lineTo(130, 155);
  ctx.lineTo(205, 195);
  ctx.lineTo(185, 275);
  ctx.lineTo(115, 305);
  ctx.lineTo(60, 260);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(135, 225, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Builds a realistic multi-tier Araucaria / Bombolí pine-cypress crown geometry
 * matching the iconic spire-shaped trees bordering the Mirador & Sanctuary.
 */
function createAraucariaCrownGeometry(): THREE.BufferGeometry {
  const tiers = 5;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  for (let t = 0; t < tiers; t++) {
    const frac = t / (tiers - 1);
    const radius = 0.72 * (1 - frac * 0.62);
    const height = 0.92 * (1 - frac * 0.22);
    const yBase = 0.55 + t * 0.52;
    const cone = new THREE.ConeGeometry(radius, height, 8, 1);
    cone.translate(0, yBase + height * 0.5, 0);
    const pos = cone.attributes.position as THREE.BufferAttribute;
    const norm = cone.attributes.normal as THREE.BufferAttribute;
    const uv = cone.attributes.uv as THREE.BufferAttribute;
    const idx = cone.index;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indices.push(idx.getX(i) + vertexOffset);
      }
    }
    vertexOffset += pos.count;
    cone.dispose();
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
 * Builds a realistic 3D steel lattice telecommunication tower with cross-bracing,
 * white parabolic microwave drums, service platform, and red aviation beacon.
 */
function buildTelecomLatticeTower(
  height: number,
  baseHalf: number,
  topHalf: number,
  steelMat: THREE.Material,
  dishWhiteMat: THREE.Material,
  dishRimMat: THREE.Material,
  beaconMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const tower = new THREE.Group();

  // 4 sloped steel corner legs
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.055, height, 5));
  const corners: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const tilt = Math.atan2(baseHalf - topHalf, height);
  for (const [cx, cz] of corners) {
    const leg = new THREE.Mesh(legGeo, steelMat);
    const midX = cx * (baseHalf + topHalf) * 0.5;
    const midZ = cz * (baseHalf + topHalf) * 0.5;
    leg.position.set(midX, height * 0.5, midZ);
    leg.rotation.z = cx * tilt;
    leg.rotation.x = -cz * tilt;
    tower.add(leg);
  }

  // Horizontal structural rings & diagonal cross-bracing tiers
  const levels = 6;
  for (let lv = 1; lv <= levels; lv++) {
    const frac = lv / (levels + 0.3);
    const y = frac * height;
    const half = baseHalf * (1 - frac) + topHalf * frac;
    const span = half * 2;
    const barGeoX = trackGeo(new THREE.BoxGeometry(span, 0.045, 0.045));
    const barGeoZ = trackGeo(new THREE.BoxGeometry(0.045, 0.045, span));

    const b1 = new THREE.Mesh(barGeoX, steelMat);
    b1.position.set(0, y, -half);
    const b2 = new THREE.Mesh(barGeoX, steelMat);
    b2.position.set(0, y, half);
    const b3 = new THREE.Mesh(barGeoZ, steelMat);
    b3.position.set(-half, y, 0);
    const b4 = new THREE.Mesh(barGeoZ, steelMat);
    b4.position.set(half, y, 0);
    tower.add(b1, b2, b3, b4);

    // Diagonal X-brace on front & back faces for authentic open lattice read
    if (lv < levels) {
      const diagLen = Math.hypot(span, height / levels);
      const diagGeo = trackGeo(new THREE.BoxGeometry(diagLen, 0.032, 0.032));
      const diagAngle = Math.atan2(height / levels, span);
      const d1 = new THREE.Mesh(diagGeo, steelMat);
      d1.position.set(0, y + (height / levels) * 0.5, half);
      d1.rotation.z = lv % 2 === 0 ? diagAngle : -diagAngle;
      const d2 = new THREE.Mesh(diagGeo, steelMat);
      d2.position.set(0, y + (height / levels) * 0.5, -half);
      d2.rotation.z = lv % 2 === 0 ? -diagAngle : diagAngle;
      tower.add(d1, d2);
    }
  }

  // Upper maintenance platform
  const platY = height * 0.78;
  const platHalf = (baseHalf * 0.22 + topHalf * 0.78) * 1.45;
  const platMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(platHalf * 2, 0.07, platHalf * 2)),
    steelMat,
  );
  platMesh.position.y = platY;
  tower.add(platMesh);

  // White parabolic microwave dish drums (signature Cerro Bombolí radio towers!)
  const dishGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.24, 0.14, 12));
  dishGeo.rotateZ(Math.PI / 2);
  const dishRimGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12));
  dishRimGeo.rotateZ(Math.PI / 2);

  const dishSpecs: Array<[number, number, number, number]> = [
    [0.62, 1, 0.22, 0.25],
    [0.74, -1, 0.18, -0.3],
    [0.86, 1, -0.2, 0.15],
  ];
  for (const [hFrac, sideX, zOff, yaw] of dishSpecs) {
    const dy = height * hFrac;
    const half = baseHalf * (1 - hFrac) + topHalf * hFrac;
    const dishGrp = new THREE.Group();
    const drum = new THREE.Mesh(dishGeo, dishWhiteMat);
    const rim = new THREE.Mesh(dishRimGeo, dishRimMat);
    rim.position.x = sideX * 0.07;
    dishGrp.add(drum, rim);
    dishGrp.position.set(sideX * (half + 0.16), dy, zOff);
    dishGrp.rotation.y = yaw;
    tower.add(dishGrp);
  }

  // Top broadcast spire + red aviation warning light
  const spire = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.018, 0.036, 1.35, 6)),
    steelMat,
  );
  spire.position.y = height + 0.65;
  tower.add(spire);

  const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 8, 8)), beaconMat);
  beacon.position.y = height + 1.34;
  tower.add(beacon);

  return tower;
}

/**
 * Builds the detailed Santuario de la Virgen del Cisne, Estatua del Santo/Virgen,
 * Arco de ingreso, cylindrical Bombolí tower, and adjacent blue-and-white parish building.
 */
function buildBomboliSanctuaryComplex(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  hexPlazaTex: THREE.Texture,
): THREE.Group {
  const complex = new THREE.Group();

  const creamStuccoMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4ebd6, roughness: 0.78, metalness: 0.02 }),
  );
  const darkSlateRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.62, metalness: 0.18 }),
  );
  const skylightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbe4f7,
      roughness: 0.25,
      metalness: 0.12,
      emissive: 0xffe4a3,
      emissiveIntensity: 0.22,
    }),
  );
  const whiteConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.68, metalness: 0.04 }),
  );
  const parishBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.7, metalness: 0.06 }),
  );
  const woodDoorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.82, metalness: 0.04 }),
  );
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.85,
      roughness: 0.35,
    }),
  );
  const plazaMat = trackMat(
    new THREE.MeshStandardMaterial({ map: hexPlazaTex, roughness: 0.88, metalness: 0.03 }),
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5c542,
      roughness: 0.3,
      metalness: 0.72,
      emissive: 0xd97706,
      emissiveIntensity: 0.2,
    }),
  );
  const mantleBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55, metalness: 0.1 }),
  );
  const hedgeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2d6a31, roughness: 0.92 }),
  );

  // 1. Sanctuary Courtyard Esplanade (hexagonal cobblestone + white low perimeter wall)
  const courtMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.8, 0.38, 6.4)), plazaMat);
  courtMesh.position.set(0.4, -0.1, 0.8);
  complex.add(courtMesh);

  const frontWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.9, 0.28, 0.22)), whiteConcreteMat);
  frontWall.position.set(0.4, 0.2, 3.92);
  complex.add(frontWall);

  // 2. Main Santuario de la Virgen del Cisne (sweeping pyramidal slate roof + cream facade)
  const naveBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.5, 1.48, 3.8)), creamStuccoMat);
  naveBody.position.set(0.5, 0.74, -0.55);
  complex.add(naveBody);

  // Side chapel wings (cream stucco with blue trim, matching aerial photo)
  const wingGeo = trackGeo(new THREE.BoxGeometry(0.95, 1.05, 2.4));
  const leftWing = new THREE.Mesh(wingGeo, creamStuccoMat);
  leftWing.position.set(-1.55, 0.54, -0.45);
  const rightWing = new THREE.Mesh(wingGeo, creamStuccoMat);
  rightWing.position.set(2.55, 0.54, -0.45);
  complex.add(leftWing, rightWing);

  // Sweeping dark-slate pyramidal roof (4-sided pitched cone rotated 45 deg)
  const roofGeo = trackGeo(new THREE.ConeGeometry(3.25, 2.05, 4));
  roofGeo.rotateY(Math.PI / 4);
  const roofMesh = new THREE.Mesh(roofGeo, darkSlateRoofMat);
  roofMesh.position.set(0.5, 2.42, -0.55);
  roofMesh.scale.set(1.06, 1.0, 1.12);
  complex.add(roofMesh);

  // Central skylight strip along the front slope of the dark roof (clearly visible in aerial photos)
  const skylight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.08, 1.55)), skylightMat);
  skylight.position.set(0.5, 2.15, 0.55);
  skylight.rotation.x = 0.68;
  complex.add(skylight);

  // Arched wooden sanctuary main doors + warm interior vestibule glow
  const portalFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.45, 1.18, 0.24)), whiteConcreteMat);
  portalFrame.position.set(0.5, 0.62, 1.38);
  const doorMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.88, 0.28)), woodDoorMat);
  doorMesh.position.set(0.5, 0.48, 1.4);
  const lanternStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 0.12, 0.26)), warmGlowMat);
  lanternStrip.position.set(0.5, 1.08, 1.41);
  complex.add(portalFrame, doorMesh, lanternStrip);

  // Iconic Illuminated White Summit Cross on the church roof peak
  const crossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.45, 0.14)), warmGlowMat);
  crossV.position.set(0.5, 3.85, -0.55);
  const crossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.82, 0.14, 0.14)), warmGlowMat);
  crossH.position.set(0.5, 4.18, -0.55);
  complex.add(crossV, crossH);

  // 3. Cylindrical White "BOMBOLÍ" Observation Tower right beside the church facade
  const towerCyl = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.56, 0.64, 2.35, 16)),
    creamStuccoMat,
  );
  towerCyl.position.set(-1.75, 1.18, 0.72);
  const towerCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.88, 0.72, 0.28, 16)),
    darkSlateRoofMat,
  );
  towerCap.position.set(-1.75, 2.42, 0.72);
  const towerRail = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.86, 0.86, 0.18, 16)),
    whiteConcreteMat,
  );
  towerRail.position.set(-1.75, 2.18, 0.72);
  complex.add(towerCyl, towerCap, towerRail);

  // 4. Two-Story White & Sky-Blue Parish/Convent House behind-left of the tower (real aerial detail)
  const parishBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 1.75, 1.85)), whiteConcreteMat);
  parishBody.position.set(-3.15, 0.88, -1.25);
  const parishBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.66, 0.38, 1.9)), parishBlueMat);
  parishBand.position.set(-3.15, 1.32, -1.25);
  const parishRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.75, 0.16, 2.0)), darkSlateRoofMat);
  parishRoof.position.set(-3.15, 1.82, -1.25);
  complex.add(parishBody, parishBand, parishRoof);

  // 5. White Arched Entrance Portal ("Arco del Santuario") on the left edge of the courtyard
  const archLeftPillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 1.35, 0.34)), whiteConcreteMat);
  archLeftPillar.position.set(-3.65, 0.68, 2.75);
  const archRightPillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 1.35, 0.34)), whiteConcreteMat);
  archRightPillar.position.set(-2.35, 0.68, 2.75);
  const archTop = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.65, 0.16, 8, 14, Math.PI)),
    whiteConcreteMat,
  );
  archTop.position.set(-3.0, 1.25, 2.75);
  const archPlaque = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.42, 12)), parishBlueMat);
  archPlaque.position.set(-3.0, 1.38, 2.9);
  complex.add(archLeftPillar, archRightPillar, archTop, archPlaque);

  // 6. Monumento / Estatua del Santo (Virgen del Cisne / Santo Domingo) on Stepped Pedestal in Front Atrium!
  const statueGroup = new THREE.Group();
  statueGroup.position.set(0.5, 0.08, 3.05);

  // Circular manicured hedge garden ring around the pedestal
  const gardenRing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.92, 0.98, 0.18, 14)), hedgeMat);
  gardenRing.position.y = 0.09;
  const step1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.12, 0.24, 1.12)), whiteConcreteMat);
  step1.position.y = 0.22;
  const pedestal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.82, 0.68)), creamStuccoMat);
  pedestal.position.y = 0.72;
  const pedCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.78, 0.12, 0.78)), whiteConcreteMat);
  pedCap.position.y = 1.16;

  // Sculpted robed figure (flowing ivory gown + royal blue mantle + golden trim + head + radiant halo)
  const robe = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 1.05, 12)), whiteConcreteMat);
  robe.position.y = 1.72;
  const mantle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.15, 0.24, 0.72, 10)), mantleBlueMat);
  mantle.position.set(0, 1.68, -0.04);
  const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 10, 10)), creamStuccoMat);
  torso.position.y = 2.08;
  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 10, 10)), creamStuccoMat);
  head.position.y = 2.3;
  const crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.07, 0.08, 8)), goldMat);
  crown.position.y = 2.42;
  const halo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.22, 0.025, 6, 16)), goldMat);
  halo.position.set(0, 2.34, -0.05);

  statueGroup.add(gardenRing, step1, pedestal, pedCap, robe, mantle, torso, head, crown, halo);
  complex.add(statueGroup);

  return complex;
}

/**
 * Procedural translucent feathered wing texture with realistic high-frequency
 * humming motion blur matching Santo Domingo's Rufous-tailed Hummingbird.
 */
function createHummingbirdWingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  const blurGrad = ctx.createRadialGradient(22, 64, 8, 120, 64, 136);
  blurGrad.addColorStop(0, 'rgba(34, 48, 38, 0.88)');
  blurGrad.addColorStop(0.45, 'rgba(54, 64, 58, 0.56)');
  blurGrad.addColorStop(0.78, 'rgba(130, 145, 138, 0.24)');
  blurGrad.addColorStop(1, 'rgba(200, 215, 210, 0.0)');
  ctx.fillStyle = blurGrad;
  ctx.beginPath();
  ctx.ellipse(122, 64, 120, 52, -0.06, 0, Math.PI * 2);
  ctx.fill();

  const featherCount = 11;
  for (let i = 0; i < featherCount; i++) {
    const f = i / (featherCount - 1);
    const ang = -0.34 + f * 0.72;
    const len = 228 - f * 72;
    ctx.save();
    ctx.translate(16, 62);
    ctx.rotate(ang);
    const fGrad = ctx.createLinearGradient(0, 0, len, 0);
    fGrad.addColorStop(0, 'rgba(24, 72, 42, 0.96)');
    fGrad.addColorStop(0.35, 'rgba(46, 52, 54, 0.85)');
    fGrad.addColorStop(0.82, 'rgba(72, 76, 80, 0.45)');
    fGrad.addColorStop(1, 'rgba(210, 220, 225, 0.1)');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.ellipse(len * 0.5, 0, len * 0.52, 7.5 - f * 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(len * 0.88, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Procedural fanned rufous-chestnut hummingbird tail texture with crisp dark
 * subterminal band and bright white feather tips (Amazilia tzacatl / colibrí local).
 */
function createHummingbirdTailTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 192);

  const plumes = 7;
  for (let i = 0; i < plumes; i++) {
    const f = i / (plumes - 1) - 0.5;
    const ang = f * 1.12;
    const len = 148 - Math.abs(f) * 26;
    const isCenter = Math.abs(f) < 0.1;

    ctx.save();
    ctx.translate(128, 16);
    ctx.rotate(ang);

    const grad = ctx.createLinearGradient(0, 0, 0, len);
    if (isCenter) {
      grad.addColorStop(0, '#14532d');
      grad.addColorStop(0.7, '#1e3a32');
      grad.addColorStop(1, '#111827');
    } else {
      grad.addColorStop(0, '#9a3412');
      grad.addColorStop(0.55, '#c2410c');
      grad.addColorStop(0.76, '#1f191a');
      grad.addColorStop(0.9, '#111827');
      grad.addColorStop(0.92, '#f8fafc');
      grad.addColorStop(1, '#ffffff');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, len * 0.52, 18, len * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, len * 0.9);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

interface AnimatedHummingbirdRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  tailPivot: THREE.Group;
  anchor: THREE.Vector3;
  baseYaw: number;
  phase: number;
  orbitRx: number;
  orbitRy: number;
  orbitRz: number;
  flapHz: number;
}

function buildRealisticHummingbirdRig(
  wingTex: THREE.Texture,
  tailTex: THREE.Texture,
  emeraldMat: THREE.Material,
  gorgetMat: THREE.Material,
  chestMat: THREE.Material,
  billMat: THREE.Material,
  eyeWhiteMat: THREE.Material,
  wingMat: THREE.Material,
  tailMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  tailPivot: THREE.Group;
} {
  void wingTex;
  void tailTex;
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const torsoGeo = trackGeo(new THREE.SphereGeometry(0.085, 14, 10));
  torsoGeo.scale(0.82, 0.88, 1.85);
  const torso = new THREE.Mesh(torsoGeo, emeraldMat);
  bodyTilt.add(torso);

  const bellyGeo = trackGeo(new THREE.SphereGeometry(0.068, 10, 8));
  bellyGeo.scale(0.76, 0.72, 1.32);
  const belly = new THREE.Mesh(bellyGeo, chestMat);
  belly.position.set(0, -0.036, 0.015);
  bodyTilt.add(belly);

  const gorgetGeo = trackGeo(new THREE.SphereGeometry(0.062, 12, 10));
  gorgetGeo.scale(0.95, 0.92, 0.88);
  const gorget = new THREE.Mesh(gorgetGeo, gorgetMat);
  gorget.position.set(0, 0.025, 0.115);
  bodyTilt.add(gorget);

  const headGeo = trackGeo(new THREE.SphereGeometry(0.056, 12, 10));
  headGeo.scale(0.92, 0.94, 1.08);
  const head = new THREE.Mesh(headGeo, emeraldMat);
  head.position.set(0, 0.082, 0.135);
  bodyTilt.add(head);

  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.013, 8, 8));
  const spotGeo = trackGeo(new THREE.SphereGeometry(0.006, 6, 6));
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, billMat);
    eye.position.set(sx * 0.044, 0.092, 0.156);
    const spot = new THREE.Mesh(spotGeo, eyeWhiteMat);
    spot.position.set(sx * 0.048, 0.094, 0.144);
    bodyTilt.add(eye, spot);
  }

  const billBaseGeo = trackGeo(new THREE.ConeGeometry(0.012, 0.11, 7));
  billBaseGeo.rotateX(Math.PI / 2);
  const billBase = new THREE.Mesh(billBaseGeo, billMat);
  billBase.position.set(0, 0.082, 0.235);
  billBase.rotation.x = 0.06;
  const billTipGeo = trackGeo(new THREE.ConeGeometry(0.007, 0.095, 6));
  billTipGeo.rotateX(Math.PI / 2);
  const billTip = new THREE.Mesh(billTipGeo, billMat);
  billTip.position.set(0, 0.072, 0.318);
  billTip.rotation.x = 0.22;
  bodyTilt.add(billBase, billTip);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.025, -0.14);
  const tailGeo = trackGeo(new THREE.PlaneGeometry(0.24, 0.22));
  tailGeo.rotateX(-Math.PI / 2);
  tailGeo.translate(0, 0, -0.1);
  const tailMesh = new THREE.Mesh(tailGeo, tailMat);
  tailPivot.add(tailMesh);
  tailPivot.rotation.x = -0.35;
  bodyTilt.add(tailPivot);

  const wingGeo = trackGeo(new THREE.PlaneGeometry(0.32, 0.155));
  wingGeo.rotateX(-Math.PI / 2);
  wingGeo.translate(0.155, 0, -0.01);

  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.048, 0.045, 0.045);
  rightWingPivot.add(new THREE.Mesh(wingGeo, wingMat));

  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.048, 0.045, 0.045);
  const lWing = new THREE.Mesh(wingGeo, wingMat);
  lWing.scale.x = -1;
  leftWingPivot.add(lWing);

  bodyTilt.add(leftWingPivot, rightWingPivot);
  bodyTilt.rotation.x = -0.44;

  return { root, bodyTilt, leftWingPivot, rightWingPivot, tailPivot };
}

/**
 * Builds the realistic 3D Cerro Bombolí landmark (620 msnm), winding terracotta-brick
 * spiral access road with yellow curbs & streetlamp posts, Santuario + Estatua del Santo,
 * 4 steel lattice telecom towers with microwave dishes, sculpted 3D "SANTO DOMINGO" letters
 * with hovering Santo Domingo hummingbirds, realistic tropical rainforest + Araucaria trees,
 * and dense Santo Domingo cityscape + Av. Quito corridor stretching to Barrio Zaracay.
 */
export function buildCerroBomboliAndCityContext(
  worldWidth: number,
  worldDepth: number,
  maxAniso = 4,
  sharedTextures?: BomboliSharedTextures,
): {
  group: THREE.Group;
  update: (elapsedSec: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const brickRoadTex = trackTex(createTerracottaBrickRoadTexture(maxAniso));
  const hexPlazaTex = trackTex(createHexCobblePlazaTexture(maxAniso));
  const stoneWallTex = trackTex(createStoneRetainingWallTexture(maxAniso));
  const cityFacadeTex = trackTex(createCityFacadeTexture(maxAniso));

  // 1. Sculpted Lush Green Cerro Bombolí Volcanic Dome with Textured Grass & Natural Slope Variation
  const hillRadiusX = 16.5;
  const hillRadiusZ = 14.5;
  const hillGeo = trackGeo(new THREE.PlaneGeometry(38, 34, 64, 56));
  hillGeo.rotateX(-Math.PI / 2);
  const hPos = hillGeo.attributes.position as THREE.BufferAttribute;
  const hColors = new Float32Array(hPos.count * 3);
  const colFoot = new THREE.Color(0x365b2c);
  const colPasture = new THREE.Color(0x568b3d);
  const colRidge = new THREE.Color(0x447533);
  const colSoil = new THREE.Color(0x6b5c46);
  const tmpCol = new THREE.Color();

  const sampleBomboliHeight = (lx: number, lz: number): number => {
    const nx = lx / hillRadiusX;
    const nz = lz / hillRadiusZ;
    const r2 = nx * nx + nz * nz;
    if (r2 >= 1.32) return -0.35;
    const dome = Math.exp(-r2 * 2.15);
    const undulation =
      (Math.sin(lx * 0.28 + lz * 0.19) * 0.45 +
        Math.cos(lz * 0.34 - lx * 0.22) * 0.34 +
        Math.sin(lx * 0.65 - lz * 0.55) * 0.14) *
      dome *
      (1 - dome * 0.65);
    // Broad natural summit terrace plateau for the Sanctuary, Mirador & Antennas
    const rawH = dome * (BOMBOLI_SUMMIT_Y + 2.2) + undulation - 0.35;
    return Math.min(BOMBOLI_SUMMIT_Y, rawH);
  };

  for (let i = 0; i < hPos.count; i++) {
    const lx = hPos.getX(i);
    const lz = hPos.getZ(i);
    const y = sampleBomboliHeight(lx, lz);
    hPos.setY(i, y);

    const hNorm = Math.max(0, Math.min(1, y / BOMBOLI_SUMMIT_Y));
    const slopeNoise = seededNoise(lx * 2.9 + lz * 4.7);
    if (hNorm < 0.38) {
      tmpCol.copy(colFoot).lerp(colPasture, hNorm / 0.38);
    } else if (hNorm < 0.78) {
      tmpCol.copy(colPasture).lerp(colRidge, (hNorm - 0.38) / 0.4);
    } else {
      tmpCol.copy(colRidge).lerp(colPasture, (hNorm - 0.78) / 0.22);
    }
    if (slopeNoise > 0.84 && hNorm > 0.2 && hNorm < 0.75) {
      tmpCol.lerp(colSoil, 0.22); // subtle natural terracotta earth streaks
    }
    tmpCol.offsetHSL(0, (slopeNoise - 0.5) * 0.06, (slopeNoise - 0.5) * 0.08);
    hColors[i * 3] = tmpCol.r;
    hColors[i * 3 + 1] = tmpCol.g;
    hColors[i * 3 + 2] = tmpCol.b;
  }
  hillGeo.setAttribute('color', new THREE.BufferAttribute(hColors, 3));
  hillGeo.computeVertexNormals();

  // Tile grassTurf texture onto the hillside for realistic ground grain
  let hillMap: THREE.Texture | undefined;
  if (sharedTextures?.grassTurf) {
    const cloned = sharedTextures.grassTurf.clone();
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    cloned.repeat.set(16, 14);
    cloned.needsUpdate = true;
    hillMap = trackTex(cloned);
  }

  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: hillMap,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.18,
    }),
  );
  const hillMesh = new THREE.Mesh(hillGeo, hillMat);
  hillMesh.position.set(BOMBOLI_SUMMIT_X, 0, BOMBOLI_SUMMIT_Z);
  group.add(hillMesh);

  // 2. Winding Terracotta-Brick Spiral Access Road Wrapping Around Cerro Bombolí + Stone Retaining Wall
  const spiralWaypoints: THREE.Vector3[] = [];
  const spiralLocalSamples: Array<{ lx: number; lz: number; y: number; tx: number; tz: number }> = [];
  const totalSteps = 128;
  for (let i = 0; i <= totalSteps; i++) {
    const t = i / totalSteps; // 0 = base of hill facing city, 1 = summit loop around Mirador & Sanctuary
    const angle = -0.35 + t * Math.PI * 2.35; // 423-degree scenic spiral wrapping around the hillside!
    const radiusX = 14.8 * (1 - t * 0.67) + Math.sin(t * Math.PI * 3) * 0.45;
    const radiusZ = 12.8 * (1 - t * 0.66) + Math.cos(t * Math.PI * 2) * 0.35;
    const lx = Math.cos(angle) * radiusX;
    const lz = Math.sin(angle) * radiusZ;
    const y = Math.max(0.45, sampleBomboliHeight(lx, lz) + 0.11);
    spiralWaypoints.push(new THREE.Vector3(BOMBOLI_SUMMIT_X + lx, y, BOMBOLI_SUMMIT_Z + lz));
  }

  const roadCurve = new THREE.CatmullRomCurve3(spiralWaypoints);
  const roadSegs = 180;
  const roadHalfW = 0.72;
  const rPositions: number[] = [];
  const rUvs: number[] = [];
  const rIndices: number[] = [];

  for (let i = 0; i <= roadSegs; i++) {
    const u = i / roadSegs;
    const pt = roadCurve.getPoint(u);
    const tan = roadCurve.getTangent(u).normalize();
    // Side vector perpendicular to tangent in XZ plane
    const sx = -tan.z;
    const sz = tan.x;
    const lx = pt.x - BOMBOLI_SUMMIT_X;
    const lz = pt.z - BOMBOLI_SUMMIT_Z;
    spiralLocalSamples.push({ lx, lz, y: pt.y, tx: tan.x, tz: tan.z });

    const leftX = pt.x + sx * roadHalfW;
    const leftZ = pt.z + sz * roadHalfW;
    const rightX = pt.x - sx * roadHalfW;
    const rightZ = pt.z - sz * roadHalfW;
    const yL = Math.max(pt.y - 0.04, sampleBomboliHeight(leftX - BOMBOLI_SUMMIT_X, leftZ - BOMBOLI_SUMMIT_Z) + 0.12);
    const yR = Math.max(pt.y - 0.04, sampleBomboliHeight(rightX - BOMBOLI_SUMMIT_X, rightZ - BOMBOLI_SUMMIT_Z) + 0.12);
    const yDeck = Math.max(yL, yR) + 0.04;

    rPositions.push(leftX, yDeck, leftZ, rightX, yDeck, rightZ);
    rUvs.push(0, u, 1, u);

    if (i < roadSegs) {
      const base = i * 2;
      rIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const spiralRoadGeo = trackGeo(new THREE.BufferGeometry());
  spiralRoadGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPositions, 3));
  spiralRoadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
  spiralRoadGeo.setIndex(rIndices);
  spiralRoadGeo.computeVertexNormals();

  const spiralRoadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: brickRoadTex,
      roughness: 0.84,
      metalness: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  group.add(new THREE.Mesh(spiralRoadGeo, spiralRoadMat));

  // Stone retaining embankment band beneath the upper outer curve of the spiral road
  const wallGeo = trackGeo(
    new THREE.CylinderGeometry(5.6, 6.2, 1.35, 32, 1, true, -Math.PI * 0.55, Math.PI * 1.45),
  );
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneWallTex,
      roughness: 0.92,
      side: THREE.DoubleSide,
    }),
  );
  const summitWall = new THREE.Mesh(wallGeo, wallMat);
  summitWall.position.set(BOMBOLI_SUMMIT_X + 0.4, BOMBOLI_SUMMIT_Y - 0.82, BOMBOLI_SUMMIT_Z + 0.2);
  group.add(summitWall);

  // 3. Curved Metallic Streetlamp Posts ("Postes") lining the entire Spiral Road & Summit Loop!
  const lampPositions: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  for (let i = 4; i <= roadSegs - 2; i += 5) {
    const s = spiralLocalSamples[i];
    // Place on outer edge of spiral curve
    const radLen = Math.hypot(s.lx, s.lz) || 1;
    const outX = s.lx / radLen;
    const outZ = s.lz / radLen;
    const px = BOMBOLI_SUMMIT_X + s.lx + outX * (roadHalfW + 0.16);
    const pz = BOMBOLI_SUMMIT_Z + s.lz + outZ * (roadHalfW + 0.16);
    const py = Math.max(s.y - 0.08, sampleBomboliHeight(px - BOMBOLI_SUMMIT_X, pz - BOMBOLI_SUMMIT_Z));
    lampPositions.push({
      x: px,
      y: py,
      z: pz,
      yaw: Math.atan2(-outX, -outZ),
    });
  }

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.052, 1.48, 6));
  poleGeo.translate(0, 0.74, 0);
  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.46, metalness: 0.65 }),
  );
  const armGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.04, 0.42));
  armGeo.translate(0, 1.46, 0.2);
  const lampHeadGeo = trackGeo(new THREE.SphereGeometry(0.09, 7, 7));
  lampHeadGeo.translate(0, 1.43, 0.39);
  const lampHeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.45,
      roughness: 0.25,
    }),
  );

  const polesInst = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
  const armsInst = new THREE.InstancedMesh(armGeo, poleMat, lampPositions.length);
  const headsInst = new THREE.InstancedMesh(lampHeadGeo, lampHeadMat, lampPositions.length);
  const dummy = new THREE.Object3D();

  lampPositions.forEach((lp, idx) => {
    dummy.position.set(lp.x, lp.y, lp.z);
    dummy.rotation.set(0, lp.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesInst.setMatrixAt(idx, dummy.matrix);
    armsInst.setMatrixAt(idx, dummy.matrix);
    headsInst.setMatrixAt(idx, dummy.matrix);
  });
  polesInst.instanceMatrix.needsUpdate = true;
  armsInst.instanceMatrix.needsUpdate = true;
  headsInst.instanceMatrix.needsUpdate = true;
  polesInst.computeBoundingSphere();
  armsInst.computeBoundingSphere();
  headsInst.computeBoundingSphere();
  group.add(polesInst, armsInst, headsInst);

  // 3b. 3 Tiny Authentic Cars (Yellow Santo Domingo Taxis & Silver SUV) cruising/parked on the Spiral Road
  const carSampleIndices = [24, 92, 154];
  const carColors = [0xfacc15, 0xe2e8f0, 0xfacc15];
  const carBodyGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.2, 0.78));
  const carCabinGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.16, 0.42));
  const carCabinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.35 }));
  carSampleIndices.forEach((sIdx, idx) => {
    const s = spiralLocalSamples[Math.min(roadSegs, sIdx)];
    const carGrp = new THREE.Group();
    const cMat = trackMat(new THREE.MeshStandardMaterial({ color: carColors[idx], roughness: 0.4, metalness: 0.25 }));
    const body = new THREE.Mesh(carBodyGeo, cMat);
    body.position.y = 0.14;
    const cabin = new THREE.Mesh(carCabinGeo, carCabinMat);
    cabin.position.set(0, 0.28, -0.04);
    carGrp.add(body, cabin);
    carGrp.position.set(BOMBOLI_SUMMIT_X + s.lx, s.y + 0.05, BOMBOLI_SUMMIT_Z + s.lz);
    carGrp.rotation.y = Math.atan2(s.tx, s.tz);
    group.add(carGrp);
  });

  // 4. Mirador Cerro Bombolí Overlook Promenade (oriented 106.8° ESE facing Barrio Zaracay & Av. Quito)
  const eseYaw = Math.atan2(-BOMBOLI_SUMMIT_X, -BOMBOLI_SUMMIT_Z);
  const miradorGroup = new THREE.Group();
  miradorGroup.position.set(BOMBOLI_SUMMIT_X + 3.6, BOMBOLI_SUMMIT_Y - 0.18, BOMBOLI_SUMMIT_Z + 1.1);
  miradorGroup.rotation.y = eseYaw;

  const whiteConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeff3f7, roughness: 0.72, metalness: 0.04 }),
  );
  const yellowCurbMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.78, metalness: 0.02 }),
  );
  const benchMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.38, metalness: 0.72 }),
  );
  const hexDeckMat = trackMat(
    new THREE.MeshStandardMaterial({ map: hexPlazaTex, roughness: 0.88, metalness: 0.04 }),
  );
  const brickWalkMat = trackMat(
    new THREE.MeshStandardMaterial({ map: brickRoadTex, roughness: 0.86, metalness: 0.02 }),
  );

  // Hexagonal stone overlook deck + terracotta brick curved walkway + yellow curb
  const deckMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.48, 3.8)), hexDeckMat);
  deckMesh.position.set(0, -0.12, 0.35);
  miradorGroup.add(deckMesh);

  const walkwayStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.06, 1.15)), brickWalkMat);
  walkwayStrip.position.set(0, 0.14, -0.85);
  miradorGroup.add(walkwayStrip);

  const yellowCurb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.24, 0.14, 0.16)), yellowCurbMat);
  yellowCurb.position.set(0, 0.18, -0.22);
  miradorGroup.add(yellowCurb);

  // Low overlook parapet facing the Santo Domingo valley
  const parapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.3, 0.24, 0.22)), whiteConcreteMat);
  parapet.position.set(0, 0.22, 2.15);
  miradorGroup.add(parapet);

  // Iconic White Stepped Plinth + 3D "SANTO DOMINGO" Monumental Letters (right side of overlook when facing ESE)
  const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.45, 0.3, 0.62)), whiteConcreteMat);
  plinth.position.set(-1.55, 0.26, 1.38);
  miradorGroup.add(plinth);

  const signTex = trackTex(createSantoDomingoSignTexture());
  const signPlaneGeo = trackGeo(new THREE.PlaneGeometry(3.2, 1.2));
  const signMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.FrontSide,
      roughness: 0.36,
      metalness: 0.1,
    }),
  );
  // Multi-layered stacked planes give genuine 3D extruded letter depth from every oblique angle
  for (let layer = 0; layer < 4; layer++) {
    const zOff = 1.28 + layer * 0.055;
    const fMesh = new THREE.Mesh(signPlaneGeo, signMat);
    fMesh.position.set(-1.55, 1.0, zOff);
    miradorGroup.add(fMesh);

    const bMesh = new THREE.Mesh(signPlaneGeo, signMat);
    bMesh.position.set(-1.55, 1.0, zOff - 0.02);
    bMesh.rotation.y = Math.PI;
    miradorGroup.add(bMesh);
  }

  // Authentic Upright "Santo Domingo Mapa Turístico" Signboard next to the letters
  const mapSignTex = trackTex(createTouristMapSignTexture());
  const mapSignMat = trackMat(new THREE.MeshStandardMaterial({ map: mapSignTex, roughness: 0.55 }));
  const mapSignFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 1.15, 0.08)), mapSignMat);
  mapSignFrame.position.set(0.55, 0.72, 1.42);
  miradorGroup.add(mapSignFrame);

  // Two modern metallic park benches along the Mirador promenade
  for (const bx of [1.85, -3.1]) {
    const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.06, 0.36)), benchMetalMat);
    seat.position.set(bx, 0.42, 0.72);
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.28, 0.05)), benchMetalMat);
    back.position.set(bx, 0.58, 0.54);
    back.rotation.x = -0.18;
    miradorGroup.add(seat, back);
  }

  // 4b. Vibrant Tropical Heliconia / Hibiscus Planters & 4 Animated Santo Domingo Hummingbirds ("Colibríes")
  // hovering gracefully right above the colorful "SANTO DOMINGO" mirador letters!
  const planterPotMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.85, metalness: 0.04 }),
  );
  const planterLeafMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e6b34, roughness: 0.78, metalness: 0.02 }),
  );
  const nectarBloomMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xbe123c,
      emissiveIntensity: 0.22,
      roughness: 0.52,
    }),
  );
  const potGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.28, 10));
  const bloomGeo = trackGeo(new THREE.ConeGeometry(0.065, 0.18, 6));
  const frondGeo = trackGeo(new THREE.SphereGeometry(0.2, 8, 6));
  frondGeo.scale(1.15, 0.75, 1.15);

  for (const fx of [-3.42, 0.22]) {
    const pot = new THREE.Mesh(potGeo, planterPotMat);
    pot.position.set(fx, 0.28, 1.42);
    const frond = new THREE.Mesh(frondGeo, planterLeafMat);
    frond.position.set(fx, 0.48, 1.42);
    miradorGroup.add(pot, frond);
    for (let b = 0; b < 4; b++) {
      const ba = (b / 4) * Math.PI * 2 + 0.35;
      const bloom = new THREE.Mesh(bloomGeo, nectarBloomMat);
      bloom.position.set(fx + Math.cos(ba) * 0.14, 0.65 + (b % 2) * 0.07, 1.42 + Math.sin(ba) * 0.14);
      bloom.rotation.z = Math.cos(ba) * 0.28;
      bloom.rotation.x = Math.sin(ba) * 0.28;
      miradorGroup.add(bloom);
    }
  }

  const hummingWingTex = trackTex(createHummingbirdWingTexture());
  const hummingTailTex = trackTex(createHummingbirdTailTexture());
  const hummingEmeraldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b95a,
      emissive: 0x064e2b,
      emissiveIntensity: 0.32,
      roughness: 0.24,
      metalness: 0.58,
    }),
  );
  const hummingGorgetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: 0xea3c0c,
      emissiveIntensity: 0.58,
      roughness: 0.18,
      metalness: 0.68,
    }),
  );
  const hummingChestMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.62, metalness: 0.18 }),
  );
  const hummingBillMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.22, metalness: 0.4 }),
  );
  const hummingEyeSpotMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
  );
  const hummingWingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hummingWingTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.42,
      metalness: 0.22,
    }),
  );
  const hummingTailMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hummingTailTex,
      transparent: true,
      alphaTest: 0.12,
      side: THREE.DoubleSide,
      roughness: 0.45,
      metalness: 0.15,
    }),
  );

  const hummingbirdSpecs = [
    // Right above "SANTO" & "DOMINGO" colorful letters, framed cleanly in the Cerro Bombolí hero shot
    { x: -2.42, y: 2.08, z: 1.38, yaw: 0.92, scale: 1.55, rx: 0.36, ry: 0.18, rz: 0.24, phase: 0.2, hz: 36 },
    { x: -0.72, y: 2.18, z: 1.42, yaw: -1.15, scale: 1.5, rx: 0.32, ry: 0.16, rz: 0.22, phase: 2.1, hz: 39 },
    { x: -1.58, y: 2.58, z: 1.18, yaw: 2.65, scale: 1.45, rx: 0.44, ry: 0.2, rz: 0.26, phase: 4.3, hz: 34 },
    // Slightly closer mirador foreground colibrí dipping near the left nectar flowers & sign
    { x: -3.15, y: 2.28, z: 0.68, yaw: 0.42, scale: 1.65, rx: 0.28, ry: 0.17, rz: 0.28, phase: 1.35, hz: 37 },
  ];

  const animatedHummingbirds: AnimatedHummingbirdRig[] = hummingbirdSpecs.map((spec) => {
    const rig = buildRealisticHummingbirdRig(
      hummingWingTex,
      hummingTailTex,
      hummingEmeraldMat,
      hummingGorgetMat,
      hummingChestMat,
      hummingBillMat,
      hummingEyeSpotMat,
      hummingWingMat,
      hummingTailMat,
      trackGeo,
    );
    rig.root.position.set(spec.x, spec.y, spec.z);
    rig.root.rotation.y = spec.yaw;
    rig.root.scale.setScalar(spec.scale);
    miradorGroup.add(rig.root);
    return {
      ...rig,
      anchor: new THREE.Vector3(spec.x, spec.y, spec.z),
      baseYaw: spec.yaw,
      phase: spec.phase,
      orbitRx: spec.rx,
      orbitRy: spec.ry,
      orbitRz: spec.rz,
      flapHz: spec.hz,
    };
  });

  group.add(miradorGroup);

  // 5. Santuario de la Virgen del Cisne, Estatua del Santo, Arco & Torre Cilíndrica Bombolí
  const sanctuaryComplex = buildBomboliSanctuaryComplex(trackGeo, trackMat, hexPlazaTex);
  sanctuaryComplex.position.set(BOMBOLI_SUMMIT_X - 1.4, BOMBOLI_SUMMIT_Y - 0.08, BOMBOLI_SUMMIT_Z - 1.2);
  sanctuaryComplex.rotation.y = eseYaw - 0.22;
  group.add(sanctuaryComplex);

  // 6. Four Detailed 3D Steel Lattice Telecom Antenna Towers + Equipment Sheds on NW Summit Crest
  const telecomGroup = new THREE.Group();
  telecomGroup.position.set(BOMBOLI_SUMMIT_X - 5.2, BOMBOLI_SUMMIT_Y - 0.55, BOMBOLI_SUMMIT_Z - 4.4);
  telecomGroup.rotation.y = eseYaw;

  const steelLatticeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.72 }),
  );
  const dishWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38, metalness: 0.08 }),
  );
  const dishRimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.48, metalness: 0.35 }),
  );
  const beaconRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xff2222,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );
  const shedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdbe3ea, roughness: 0.82, metalness: 0.05 }),
  );

  const towerConfigs: Array<[number, number, number, number, number]> = [
    [-2.4, -1.2, 6.4, 0.56, 0.16],
    [-0.2, -2.5, 7.6, 0.64, 0.18],
    [2.1, -1.6, 5.8, 0.52, 0.15],
    [0.6, 0.6, 5.2, 0.48, 0.14],
  ];
  for (const [tx, tz, th, bHalf, tHalf] of towerConfigs) {
    const tMesh = buildTelecomLatticeTower(
      th,
      bHalf,
      tHalf,
      steelLatticeMat,
      dishWhiteMat,
      dishRimMat,
      beaconRedMat,
      trackGeo,
    );
    tMesh.position.set(tx, 0, tz);
    telecomGroup.add(tMesh);
  }
  // Small concrete radio equipment shelters at base of antennas
  const radioShed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.9, 1.3)), shedMat);
  radioShed.position.set(-0.9, 0.45, -1.1);
  telecomGroup.add(radioShed);
  group.add(telecomGroup);

  // 7. Realistic Zaracay-Grade Tropical Rainforest Trees + Tall Bombolí Araucarias on Hill Flanks!
  // Precompute road exclusion points so NO tree spawns inside the spiral road, Mirador, or Sanctuary
  const isNearSpiralRoad = (lx: number, lz: number): boolean => {
    for (let i = 0; i < spiralLocalSamples.length; i += 2) {
      const s = spiralLocalSamples[i];
      const dx = lx - s.lx;
      const dz = lz - s.lz;
      if (dx * dx + dz * dz < 1.55 * 1.55) return true;
    }
    return false;
  };

  const tropicalTrees: Array<{ x: number; y: number; z: number; scale: number; s1: number; s2: number }> = [];
  const araucarias: Array<{ x: number; y: number; z: number; scale: number; s1: number }> = [];

  for (let i = 0; i < 420; i++) {
    const ang = seededNoise(i * 4.37 + 1.1) * Math.PI * 2;
    const rad = 2.8 + Math.sqrt(seededNoise(i * 7.93 + 2.3)) * 13.6;
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad * 0.88;

    // Keep Mirador plaza, Sanctuary esplanade, antenna pad, and ESE camera sightline clean
    if (lx > 0.2 && lx < 7.8 && lz > -3.0 && lz < 4.4) continue; // Mirador + sightline corridor
    if (lx > -5.5 && lx < 3.4 && lz > -4.6 && lz < 2.2) continue; // Sanctuary courtyard
    if (lx > -8.6 && lx < -1.8 && lz > -8.0 && lz < -2.2) continue; // Antenna compound
    if (isNearSpiralRoad(lx, lz)) continue;

    const y = sampleBomboliHeight(lx, lz);
    if (y < 0.75) continue;

    const s1 = seededNoise(i * 19.3 + 0.7);
    const s2 = seededNoise(i * 31.7 + 4.2);

    // Tall iconic Araucarias / Bombolí cypress pines along the upper ridge & behind the Mirador
    if (y > 8.2 && s1 > 0.72 && araucarias.length < 36) {
      araucarias.push({
        x: BOMBOLI_SUMMIT_X + lx,
        y,
        z: BOMBOLI_SUMMIT_Z + lz,
        scale: 0.85 + s2 * 0.65,
        s1,
      });
    } else if (tropicalTrees.length < 235) {
      tropicalTrees.push({
        x: BOMBOLI_SUMMIT_X + lx,
        y,
        z: BOMBOLI_SUMMIT_Z + lz,
        scale: 1.05 + s2 * 0.95,
        s1,
        s2,
      });
    }
  }

  // Exact Zaracay realistic tropical tree geometries & PBR textures (bark + multi-layer alpha foliage clusters)
  if (tropicalTrees.length > 0) {
    const tTrunkGeo = trackGeo(createOrganicTreeTrunkGeometry());
    const tTrunkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sharedTextures?.treeBark,
        normalMap: sharedTextures?.barkNormal,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughness: 0.94,
        metalness: 0.02,
      }),
    );

    const tCrownGeo = trackGeo(createLeafyFoliageClusterGeometry());
    const tCrownMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sharedTextures?.foliageCanopyAlpha,
        alphaTest: sharedTextures?.foliageCanopyAlpha ? 0.4 : 0,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.02,
      }),
    );

    const trunksInst = new THREE.InstancedMesh(tTrunkGeo, tTrunkMat, tropicalTrees.length);
    const crownsMainInst = new THREE.InstancedMesh(tCrownGeo, tCrownMat, tropicalTrees.length);
    const crownsTopInst = new THREE.InstancedMesh(tCrownGeo, tCrownMat, tropicalTrees.length);
    const col = new THREE.Color();

    tropicalTrees.forEach((t, i) => {
      const ang = (i * 1.43) % (Math.PI * 2);
      const s = t.scale;

      // Trunk with slight natural rainforest lean
      dummy.position.set(t.x, t.y + 0.12 * s, t.z);
      dummy.rotation.set((t.s2 - 0.5) * 0.14, ang, (t.s1 - 0.5) * 0.14);
      dummy.scale.set(s * 0.98, s * 1.1, s * 0.98);
      dummy.updateMatrix();
      trunksInst.setMatrixAt(i, dummy.matrix);

      // Broad mid-canopy leafy boughs
      dummy.position.set(t.x, t.y + 0.36 * s, t.z);
      dummy.rotation.set((t.s1 - 0.5) * 0.18, ang * 0.85, (t.s2 - 0.5) * 0.18);
      dummy.scale.set(s * 1.65, s * 1.24, s * 1.56);
      dummy.updateMatrix();
      crownsMainInst.setMatrixAt(i, dummy.matrix);

      // Offset sunlit upper crown tier
      dummy.position.set(
        t.x + Math.cos(ang) * 0.1 * s,
        t.y + 0.49 * s,
        t.z + Math.sin(ang) * 0.1 * s,
      );
      dummy.rotation.set((t.s2 - 0.5) * 0.2, ang * 1.65 + 1.1, (t.s1 - 0.5) * 0.2);
      dummy.scale.set(s * 1.08, s * 0.9, s * 1.04);
      dummy.updateMatrix();
      crownsTopInst.setMatrixAt(i, dummy.matrix);

      // Authentic Chocó-Andino botanical greens + rare sunlit Guayacán bloom
      if (t.s2 > 0.95) {
        col.setRGB(0.62, 0.72, 0.32);
        crownsMainInst.setColorAt(i, col);
        col.setRGB(0.86, 0.78, 0.3);
        crownsTopInst.setColorAt(i, col);
      } else {
        const luma = 0.52 + t.s1 * 0.36;
        col.setRGB(luma * (0.76 + t.s2 * 0.18), luma * (0.92 + t.s1 * 0.12), luma * 0.66);
        crownsMainInst.setColorAt(i, col);
        col.setRGB(
          Math.min(1.04, luma * (0.88 + t.s2 * 0.18)),
          Math.min(1.08, luma * (1.03 + t.s1 * 0.12)),
          luma * 0.7,
        );
        crownsTopInst.setColorAt(i, col);
      }
    });

    trunksInst.instanceMatrix.needsUpdate = true;
    crownsMainInst.instanceMatrix.needsUpdate = true;
    crownsTopInst.instanceMatrix.needsUpdate = true;
    if (crownsMainInst.instanceColor) crownsMainInst.instanceColor.needsUpdate = true;
    if (crownsTopInst.instanceColor) crownsTopInst.instanceColor.needsUpdate = true;
    trunksInst.computeBoundingSphere();
    crownsMainInst.computeBoundingSphere();
    crownsTopInst.computeBoundingSphere();
    group.add(trunksInst, crownsMainInst, crownsTopInst);
  }

  // Tall Iconic Bombolí Araucarias / Cypresses (multi-tiered spire silhouette)
  if (araucarias.length > 0) {
    const arauTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 1.4, 6));
    arauTrunkGeo.translate(0, 0.7, 0);
    const arauTrunkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b513b,
        map: sharedTextures?.treeBark,
        roughness: 0.94,
      }),
    );
    const arauCrownGeo = trackGeo(createAraucariaCrownGeometry());
    const arauCrownMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: hillMap,
        roughness: 0.88,
        metalness: 0.02,
      }),
    );

    const aTrunks = new THREE.InstancedMesh(arauTrunkGeo, arauTrunkMat, araucarias.length);
    const aCrowns = new THREE.InstancedMesh(arauCrownGeo, arauCrownMat, araucarias.length);
    const col = new THREE.Color();

    araucarias.forEach((a, i) => {
      dummy.position.set(a.x, a.y - 0.12, a.z);
      dummy.rotation.set(0, a.s1 * Math.PI * 2, 0);
      dummy.scale.set(a.scale * 0.88, a.scale * 1.15, a.scale * 0.88);
      dummy.updateMatrix();
      aTrunks.setMatrixAt(i, dummy.matrix);
      aCrowns.setMatrixAt(i, dummy.matrix);

      col.setHSL(0.3 + a.s1 * 0.04, 0.42, 0.19 + a.s1 * 0.09);
      aCrowns.setColorAt(i, col);
    });
    aTrunks.instanceMatrix.needsUpdate = true;
    aCrowns.instanceMatrix.needsUpdate = true;
    if (aCrowns.instanceColor) aCrowns.instanceColor.needsUpdate = true;
    aTrunks.computeBoundingSphere();
    aCrowns.computeBoundingSphere();
    group.add(aTrunks, aCrowns);
  }

  // 8. Arterial Av. Quito Extension Strip Connecting Western Santo Domingo (Bombolí Foot) to Barrio Zaracay
  const avQuitoLen = 36;
  const avQuitoMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.88, metalness: 0.05 }),
  );
  const avQuitoMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(avQuitoLen, 0.14, 1.85)), avQuitoMat);
  avQuitoMesh.position.set(-35.5, 0.68, -7.2);
  avQuitoMesh.rotation.y = -0.14;
  group.add(avQuitoMesh);

  const medianLine = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(avQuitoLen - 1, 0.16, 0.18)),
    yellowCurbMat,
  );
  medianLine.position.set(-35.5, 0.7, -7.2);
  medianLine.rotation.y = -0.14;
  group.add(medianLine);

  // 9. Dense Textured Santo Domingo Urban Fabric Spanning the Full 64-Unit Basin Between Bombolí & Zaracay
  const citySpecs: Array<{
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    yaw: number;
    wallHex: number;
    roofHex: number;
  }> = [];

  const wallPalette = [0xebe6de, 0xdbe2ea, 0xeddcc4, 0xd4dce4, 0xe6d3bd, 0xddd0c0, 0xd0dce3];
  const roofPalette = [0x88929c, 0xa8644c, 0x6c7884, 0x9c8f80, 0x5d6976, 0xb7775c];
  const halfW = worldWidth * 0.5 + 1.0;
  const halfD = worldDepth * 0.5 + 1.0;

  for (let gx = -78; gx <= 48; gx += 2.65) {
    for (let gz = -44; gz <= 40; gz += 2.65) {
      // Never overlap the high-detail Barrio Zaracay core corridor
      if (Math.abs(gx) < halfW && Math.abs(gz) < halfD) continue;
      // Never overlap Cerro Bombolí's sculpted green hill footprint
      const dxB = gx - BOMBOLI_SUMMIT_X;
      const dzB = gz - BOMBOLI_SUMMIT_Z;
      if ((dxB * dxB) / (17.2 * 17.2) + (dzB * dzB) / (15.2 * 15.2) < 1.06) continue;
      // Never overlap Redondel Sueño de Bolívar (-75.8, -3.0) roundabout & converging avenues
      const dxSB = gx - -75.8;
      const dzSB = gz - -3.0;
      if (dxSB * dxSB + dzSB * dzSB < 13.5 * 13.5) continue;
      // Keep clear of the Av. Quito arterial extension
      if (gx > -54 && gx < -17 && Math.abs(gz - (-7.2 + (gx + 35.5) * 0.14)) < 1.85) continue;
      // Keep inside the expanded Andean hills ring
      if (Math.hypot(gx + 10, gz) > 74) continue;

      const s = seededNoise(gx * 13.7 + gz * 29.1);
      // Realistic street grid corridors
      if (Math.abs(((gx + 90) % 7.95) - 4.0) < 0.85) continue;
      if (Math.abs(((gz + 90) % 7.95) - 4.0) < 0.85) continue;
      if (s < 0.2) continue;

      const jx = (seededNoise(gx * 5.1 + gz * 3.9) - 0.5) * 0.72;
      const jz = (seededNoise(gx * 8.3 + gz * 6.7) - 0.5) * 0.72;
      const isAvenueMidrise = s > 0.84;
      const bw = 1.05 + seededNoise(s * 91.3) * 1.1;
      const bd = 1.05 + seededNoise(s * 43.7) * 1.1;
      const bh = isAvenueMidrise
        ? 1.25 + seededNoise(s * 23.1) * 1.05
        : 0.48 + seededNoise(s * 17.5) * 0.7;

      citySpecs.push({
        x: gx + jx,
        z: gz + jz,
        w: bw,
        h: bh,
        d: bd,
        yaw: (seededNoise(s * 61.9) - 0.5) * 0.14,
        wallHex: wallPalette[Math.floor(seededNoise(s * 73.1) * wallPalette.length)],
        roofHex: roofPalette[Math.floor(seededNoise(s * 37.9) * roofPalette.length)],
      });
    }
  }

  if (citySpecs.length > 0) {
    const cityWallGeo = resourcePool.getGeometry('unit_box_bottom_pivot', () => {
      const g = new THREE.BoxGeometry(1, 1, 1);
      g.translate(0, 0.5, 0);
      return g;
    });
    const cityWallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: cityFacadeTex,
        roughness: 0.84,
        metalness: 0.04,
      }),
    );
    const cityRoofGeo = resourcePool.getGeometry('unit_roof_cap_bottom_pivot', () => {
      const g = new THREE.BoxGeometry(1.06, 0.1, 1.06);
      g.translate(0, 0.05, 0);
      return g;
    });
    const cityRoofMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, metalness: 0.12 }),
    );

    const wallsInst = new THREE.InstancedMesh(cityWallGeo, cityWallMat, citySpecs.length);
    const roofsInst = new THREE.InstancedMesh(cityRoofGeo, cityRoofMat, citySpecs.length);
    wallsInst.castShadow = false;
    wallsInst.receiveShadow = false;
    roofsInst.castShadow = false;
    roofsInst.receiveShadow = false;
    const cColor = new THREE.Color();

    citySpecs.forEach((b, i) => {
      const baseY = 0.62 + Math.sin(b.x * 0.075) * Math.cos(b.z * 0.075) * 0.45;
      dummy.position.set(b.x, baseY, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      wallsInst.setMatrixAt(i, dummy.matrix);
      wallsInst.setColorAt(i, cColor.setHex(b.wallHex));

      dummy.position.set(b.x, baseY + b.h, b.z);
      dummy.scale.set(b.w, 1, b.d);
      dummy.updateMatrix();
      roofsInst.setMatrixAt(i, dummy.matrix);
      roofsInst.setColorAt(i, cColor.setHex(b.roofHex));
    });

    wallsInst.instanceMatrix.needsUpdate = true;
    roofsInst.instanceMatrix.needsUpdate = true;
    if (wallsInst.instanceColor) wallsInst.instanceColor.needsUpdate = true;
    if (roofsInst.instanceColor) roofsInst.instanceColor.needsUpdate = true;
    wallsInst.computeBoundingSphere();
    roofsInst.computeBoundingSphere();
    group.add(wallsInst, roofsInst);
  }

  const update = (elapsedSec: number) => {
    for (let i = 0; i < animatedHummingbirds.length; i++) {
      const hb = animatedHummingbirds[i];
      const t = elapsedSec;
      // Graceful hummingbird figure-eight hovering dart & hover pause cycle
      const slow = t * 0.78 + hb.phase;
      const hoverPulse = Math.sin(slow * 0.55) > 0.35 ? 0.35 : 1.0;
      const ox = Math.sin(slow) * hb.orbitRx * hoverPulse;
      const oz = Math.sin(slow * 2.0) * 0.55 * hb.orbitRz * hoverPulse;
      const oy = Math.sin(t * 2.6 + hb.phase) * hb.orbitRy + Math.cos(slow * 1.4) * 0.08;

      hb.root.position.set(hb.anchor.x + ox, hb.anchor.y + oy, hb.anchor.z + oz);

      // Smooth yaw orientation tracking flight micro-darts with alert head checks
      const vx = Math.cos(slow) * hb.orbitRx;
      const vz = Math.cos(slow * 2.0) * hb.orbitRz;
      hb.root.rotation.y = hb.baseYaw + Math.sin(slow * 0.85) * 0.48 + Math.atan2(vx, vz) * 0.18;
      hb.bodyTilt.rotation.x = -0.44 + Math.sin(t * 3.1 + hb.phase) * 0.09;
      hb.bodyTilt.rotation.z = Math.sin(slow * 1.2) * 0.12;

      // Rapid 34-39 Hz hummingbird figure-eight wingbeat + subtle tail flare stabilization
      const wingAngle = t * hb.flapHz * Math.PI * 2 + hb.phase * 5.0;
      const flap = Math.sin(wingAngle);
      const sweep = Math.cos(wingAngle) * 0.28;
      hb.rightWingPivot.rotation.z = flap * 0.72 + 0.14;
      hb.rightWingPivot.rotation.y = sweep;
      hb.leftWingPivot.rotation.z = -flap * 0.72 - 0.14;
      hb.leftWingPivot.rotation.y = -sweep;
      hb.tailPivot.rotation.x = -0.34 + Math.sin(t * 5.4 + hb.phase) * 0.11;
    }
  };

  return {
    group,
    update,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
