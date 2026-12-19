import * as THREE from 'three';
import { StreetSegment } from '../data/santoDomingoData';
import { ZaracayTextureBundle, createStreetNameDecalTexture } from './proceduralTextures';
import { BridgeDeckSpan, isInsideBridgeDeckInterior, sampleBridgeSurfaceAt } from './bridgeMath';

export interface WorldPointXZ {
  x: number;
  z: number;
}

export interface RibbonData {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  totalLength: number;
}

/**
 * Pure helper: densely subdivides a street centerline polyline and generates a terrain-conforming
 * 3D road/sidewalk ribbon (3 vertices per cross-section: left, center, right) so roads follow
 * the Copernicus DEM slopes cleanly without clipping underground or floating.
 */
export function buildTerrainRibbonData(
  polyline: readonly WorldPointXZ[],
  halfWidth: number,
  sampleY: (x: number, z: number) => number,
  yOffset: number,
  maxStep = 0.3,
  uvRepeatPerUnit = 0.65,
  skipPointPredicate?: (x: number, z: number) => boolean,
): RibbonData {
  if (polyline.length < 2 || halfWidth <= 0) {
    return {
      positions: new Float32Array(0),
      uvs: new Float32Array(0),
      indices: new Uint32Array(0),
      vertexCount: 0,
      totalLength: 0,
    };
  }

  // Subdivide segments densely so the ribbon hugs terrain elevation smoothly
  const dense: WorldPointXZ[] = [polyline[0]];
  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 1e-5) continue;
    const steps = Math.max(1, Math.ceil(segLen / maxStep));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      dense.push({
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
      });
    }
  }

  const n = dense.length;
  const vertexCount = n * 3;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = new Uint32Array((n - 1) * 4 * 3);

  let accumDist = 0;
  for (let i = 0; i < n; i++) {
    const cur = dense[i];
    if (i > 0) {
      accumDist += Math.hypot(cur.x - dense[i - 1].x, cur.z - dense[i - 1].z);
    }

    // Smooth tangent across joints
    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;

    // Right-hand perpendicular vector in XZ plane
    const nx = -tz;
    const nz = tx;

    const lx = cur.x - nx * halfWidth;
    const lz = cur.z - nz * halfWidth;
    const rx = cur.x + nx * halfWidth;
    const rz = cur.z + nz * halfWidth;

    const cy = sampleY(cur.x, cur.z);
    const ly = sampleY(lx, lz);
    const ry = sampleY(rx, rz);
    // Keep cross-section gently crowned while guaranteeing zero edge dip below local ground
    const baseY = Math.max(cy, (ly + ry) * 0.5);
    const leftY = Math.max(ly, baseY - 0.03) + yOffset;
    const centerY = Math.max(cy, baseY) + yOffset + 0.008;
    const rightY = Math.max(ry, baseY - 0.03) + yOffset;

    const vBase = i * 3;
    const pBase = vBase * 3;
    positions[pBase] = lx;
    positions[pBase + 1] = leftY;
    positions[pBase + 2] = lz;

    positions[pBase + 3] = cur.x;
    positions[pBase + 4] = centerY;
    positions[pBase + 5] = cur.z;

    positions[pBase + 6] = rx;
    positions[pBase + 7] = rightY;
    positions[pBase + 8] = rz;

    const uvBase = vBase * 2;
    const vCoord = accumDist * uvRepeatPerUnit;
    uvs[uvBase] = 0;
    uvs[uvBase + 1] = vCoord;
    uvs[uvBase + 2] = 0.5;
    uvs[uvBase + 3] = vCoord;
    uvs[uvBase + 4] = 1;
    uvs[uvBase + 5] = vCoord;
  }

  const idxList: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    if (skipPointPredicate) {
      const aPt = dense[i];
      const bPt = dense[i + 1];
      const midX = (aPt.x + bPt.x) * 0.5;
      const midZ = (aPt.z + bPt.z) * 0.5;
      if (skipPointPredicate(midX, midZ)) continue;
    }

    const a0 = i * 3;
    const a1 = a0 + 1;
    const a2 = a0 + 2;
    const b0 = (i + 1) * 3;
    const b1 = b0 + 1;
    const b2 = b0 + 2;

    // Left strip (counter-clockwise upward-facing +Y normal)
    idxList.push(a0, a1, b0, a1, b1, b0);
    // Right strip (counter-clockwise upward-facing +Y normal)
    idxList.push(a1, a2, b1, a2, b2, b1);
  }

  return { positions, uvs, indices: new Uint32Array(idxList), vertexCount, totalLength: accumDist };
}

/**
 * Builds ONLY the left & right outer concrete sidewalk/curb strips outside the asphalt roadway
 * ([-walkHalfWidth, -roadHalfWidth] and [+roadHalfWidth, +walkHalfWidth]) so sidewalk triangles
 * NEVER cross or bleed above dark asphalt on steep hillside cross-slopes.
 */
export function buildSidewalkCurbStripsData(
  polyline: readonly WorldPointXZ[],
  roadHalfWidth: number,
  walkHalfWidth: number,
  sampleY: (x: number, z: number) => number,
  roadYOffset = 0.056,
  walkYOffset = 0.044,
  maxStep = 0.22,
  uvRepeatPerUnit = 1.35,
  skipPointPredicate?: (x: number, z: number) => boolean,
): RibbonData {
  if (polyline.length < 2 || walkHalfWidth <= roadHalfWidth) {
    return {
      positions: new Float32Array(0),
      uvs: new Float32Array(0),
      indices: new Uint32Array(0),
      vertexCount: 0,
      totalLength: 0,
    };
  }

  const dense: WorldPointXZ[] = [polyline[0]];
  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 1e-5) continue;
    const steps = Math.max(1, Math.ceil(segLen / maxStep));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      dense.push({
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
      });
    }
  }

  const n = dense.length;
  // 4 vertices per cross-section: 0 = left outer, 1 = left inner (under road edge), 2 = right inner, 3 = right outer
  const vertexCount = n * 4;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);

  let accumDist = 0;
  for (let i = 0; i < n; i++) {
    const cur = dense[i];
    if (i > 0) {
      accumDist += Math.hypot(cur.x - dense[i - 1].x, cur.z - dense[i - 1].z);
    }

    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    const nx = -tz;
    const nz = tx;

    const rLx = cur.x - nx * roadHalfWidth;
    const rLz = cur.z - nz * roadHalfWidth;
    const rRx = cur.x + nx * roadHalfWidth;
    const rRz = cur.z + nz * roadHalfWidth;

    const wLx = cur.x - nx * walkHalfWidth;
    const wLz = cur.z - nz * walkHalfWidth;
    const wRx = cur.x + nx * walkHalfWidth;
    const wRz = cur.z + nz * walkHalfWidth;

    const cy = sampleY(cur.x, cur.z);
    const rLy = sampleY(rLx, rLz);
    const rRy = sampleY(rRx, rRz);
    const roadBaseY = Math.max(cy, (rLy + rRy) * 0.5);
    const roadLeftTopY = Math.max(rLy, roadBaseY - 0.03) + roadYOffset;
    const roadRightTopY = Math.max(rRy, roadBaseY - 0.03) + roadYOffset;

    const wLy = sampleY(wLx, wLz);
    const wRy = sampleY(wRx, wRz);
    const leftOuterY = Math.min(Math.max(wLy + walkYOffset, roadLeftTopY - 0.012), roadLeftTopY + 0.024);
    const rightOuterY = Math.min(Math.max(wRy + walkYOffset, roadRightTopY - 0.012), roadRightTopY + 0.024);

    // Tuck inner edge 0.012 below road edge so curb meets asphalt cleanly without z-fighting
    const inLx = cur.x - nx * Math.max(0.05, roadHalfWidth - 0.008);
    const inLz = cur.z - nz * Math.max(0.05, roadHalfWidth - 0.008);
    const inRx = cur.x + nx * Math.max(0.05, roadHalfWidth - 0.008);
    const inRz = cur.z + nz * Math.max(0.05, roadHalfWidth - 0.008);

    const pBase = i * 4 * 3;
    positions[pBase] = wLx;
    positions[pBase + 1] = leftOuterY;
    positions[pBase + 2] = wLz;

    positions[pBase + 3] = inLx;
    positions[pBase + 4] = roadLeftTopY - 0.008;
    positions[pBase + 5] = inLz;

    positions[pBase + 6] = inRx;
    positions[pBase + 7] = roadRightTopY - 0.008;
    positions[pBase + 8] = inRz;

    positions[pBase + 9] = wRx;
    positions[pBase + 10] = rightOuterY;
    positions[pBase + 11] = wRz;

    const uvBase = i * 4 * 2;
    const vCoord = accumDist * uvRepeatPerUnit;
    uvs[uvBase] = 0;
    uvs[uvBase + 1] = vCoord;
    uvs[uvBase + 2] = 0.22;
    uvs[uvBase + 3] = vCoord;
    uvs[uvBase + 4] = 0.78;
    uvs[uvBase + 5] = vCoord;
    uvs[uvBase + 6] = 1;
    uvs[uvBase + 7] = vCoord;
  }

  const idxList: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    if (skipPointPredicate) {
      const aPt = dense[i];
      const bPt = dense[i + 1];
      const midX = (aPt.x + bPt.x) * 0.5;
      const midZ = (aPt.z + bPt.z) * 0.5;
      if (skipPointPredicate(midX, midZ)) continue;
    }

    const a0 = i * 4;
    const b0 = (i + 1) * 4;
    // Left curb strip (0 -> 1)
    idxList.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
    // Right curb strip (2 -> 3)
    idxList.push(a0 + 2, a0 + 3, b0 + 2, a0 + 3, b0 + 3, b0 + 2);
  }

  return { positions, uvs, indices: new Uint32Array(idxList), vertexCount, totalLength: accumDist };
}

function createBufferGeometryFromRibbon(data: RibbonData): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geo.computeVertexNormals();
  return geo;
}

// Key Santo Domingo intersections in Barrio Zaracay for crisp asphalt aprons & zebra crosswalks
const CROSSWALK_NODES: Array<{ lat: number; lon: number; yawRad: number; width: number }> = [
  // Parque Zaracay perimeter crosswalks (Av. Quito, Calle 3 de Julio, Av. 29 de Mayo, Av. Tsáchilas)
  { lat: -0.25506, lon: -79.16926, yawRad: 0.02, width: 0.58 },
  { lat: -0.25500, lon: -79.16838, yawRad: 0.05, width: 0.68 },
  { lat: -0.25396, lon: -79.16928, yawRad: 0.02, width: 0.56 },
  { lat: -0.25402, lon: -79.16838, yawRad: 0.03, width: 0.66 },
  // Av. Quito x Av. Río Toachi & Av. 29 de Mayo
  { lat: -0.25358, lon: -79.16602, yawRad: 0.68, width: 0.76 },
  { lat: -0.25488, lon: -79.16775, yawRad: 0.42, width: 0.72 },
  // Redondel Pío XII & Calle Luis Alberto Valencia
  { lat: -0.25742, lon: -79.16472, yawRad: 0.08, width: 0.66 },
  { lat: -0.25638, lon: -79.16465, yawRad: 0.14, width: 0.60 },
  // Av. Calazacón x Calle Luis Alberto Valencia
  { lat: -0.25610, lon: -79.16105, yawRad: 0.06, width: 0.66 },
];

export interface RoadNetworkBuildResult {
  group: THREE.Group;
  setRainWetness: (rainIntensity: number) => void;
  setDarkness: (darkness: number) => void;
  dispose: () => void;
}

function cleanStreetShortLabel(rawName: string): string {
  return rawName
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^Avenida\s+/i, 'AV. ')
    .replace(/^Calle\s+/i, 'C. ')
    .replace(/,\s*Ribera Zaracay/i, '')
    .replace(/\s+y\s+Av\.\s+La Lorena/i, '')
    .replace(/\s+y\s+Juan B\.\s+Eguez/i, '')
    .replace(/\s+y\s+Guayaquil/i, '')
    .trim();
}

/**
 * Builds the complete 3D terrain-draped street network for Barrio Zaracay:
 * - Raised concrete sidewalks & curb aprons along every street
 * - Textured asphalt avenues (double yellow centerlines) & neighborhood streets (white dashed centerlines)
 * - Ultra-readable street name banners painted directly on the road surface
 * - Painted white zebra crosswalks at key intersections
 * - Instanced municipal streetlamps along primary avenues
 */
export function buildDetailedRoadNetworkGroup(opts: {
  streets: readonly StreetSegment[];
  projectLatLon: (lat: number, lon: number) => WorldPointXZ;
  sampleGroundY: (x: number, z: number) => number;
  bridgeSpans: readonly BridgeDeckSpan[];
  textures: ZaracayTextureBundle;
  maxAnisotropy?: number;
}): RoadNetworkBuildResult {
  const { streets, projectLatLon, sampleGroundY, bridgeSpans, textures, maxAnisotropy = 4 } = opts;
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const decalTextures: THREE.Texture[] = [];

  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sidewalkTile,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.16,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const avenidaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.streetAsphaltAvenida,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.95,
    metalness: 0.01,
    envMapIntensity: 0.24,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const calleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.streetAsphaltCalle,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.96,
    metalness: 0.01,
    envMapIntensity: 0.22,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const intersectionMat = new THREE.MeshStandardMaterial({
    color: 0x343a43,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.95,
    metalness: 0.01,
    envMapIntensity: 0.24,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const zebraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.zebraCrosswalk,
    transparent: true,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.16,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const peatonalAdoquinMat = new THREE.MeshStandardMaterial({
    color: 0xb7afa4,
    map: textures.terracottaPaver,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.16,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  materials.push(sidewalkMat, avenidaMat, calleMat, peatonalAdoquinMat, intersectionMat, zebraMat);

  const lampAnchors: Array<{ x: number; y: number; z: number; yaw: number }> = [];

  for (const seg of streets) {
    const worldPts = seg.points.map(([lat, lon]) => projectLatLon(lat, lon));
    const isAvenida = seg.kind === 'avenida';
    const isPeatonal3Julio = seg.id === 'peatonal_3_de_julio';
    const isBridgeRoad =
      seg.id === 'av_rio_toachi' || seg.id === 'av_calazacon' || seg.id === 'calle_chiguilpe';
    const roadHalfW = isAvenida ? 0.34 : isPeatonal3Julio ? 0.25 : 0.22;
    const walkHalfW = roadHalfW + (isAvenida ? 0.12 : 0.08);

    // Bridge approach streets smoothly blend to the exact bridge expansion-joint height
    // and omit redundant road ribbon geometry strictly inside the 3D bridge deck span.
    const surfaceSampler = isBridgeRoad
      ? (x: number, z: number) => {
          const sample = sampleBridgeSurfaceAt(x, z, bridgeSpans, sampleGroundY, 0.064);
          return sample.onDeck || sample.inApproach ? sample.y - 0.064 : sampleGroundY(x, z);
        }
      : sampleGroundY;
    const skipBridgeDeck = isBridgeRoad
      ? (x: number, z: number) => isInsideBridgeDeckInterior(x, z, bridgeSpans, 0.05)
      : undefined;

    // 1. Concrete outer sidewalk & curb strips flanking the roadway (zero triangles cross the asphalt)
    const walkData = buildSidewalkCurbStripsData(
      worldPts,
      roadHalfW,
      walkHalfW,
      surfaceSampler,
      0.056,
      0.044,
      0.22,
      1.35,
      skipBridgeDeck,
    );
    if (walkData.vertexCount > 0 && walkData.indices.length > 0) {
      const walkGeo = createBufferGeometryFromRibbon(walkData);
      geometries.push(walkGeo);
      const walkMesh = new THREE.Mesh(walkGeo, sidewalkMat);
      walkMesh.receiveShadow = true;
      group.add(walkMesh);
    }

    // 2. Crisp textured asphalt (or interlocking adoquines for Peatonal 3 de Julio) road surface ribbon
    const roadData = buildTerrainRibbonData(
      worldPts,
      roadHalfW,
      surfaceSampler,
      0.056,
      0.22,
      isPeatonal3Julio ? 1.55 : isAvenida ? 0.52 : 0.65,
      skipBridgeDeck,
    );
    if (roadData.vertexCount > 0 && roadData.indices.length > 0) {
      const roadGeo = createBufferGeometryFromRibbon(roadData);
      geometries.push(roadGeo);
      const roadMesh = new THREE.Mesh(
        roadGeo,
        isPeatonal3Julio ? peatonalAdoquinMat : isAvenida ? avenidaMat : calleMat,
      );
      roadMesh.receiveShadow = true;
      group.add(roadMesh);
    }

    // 3. Collect sleek municipal streetlamp positions along main avenidas
    if (isAvenida) {
      let distSinceLamp = 0.8;
      const lampSpacing = 2.6;
      for (let i = 0; i < worldPts.length - 1; i++) {
        const a = worldPts[i];
        const b = worldPts[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        if (segLen < 0.01) continue;
        const tx = (b.x - a.x) / segLen;
        const tz = (b.z - a.z) / segLen;
        const nx = -tz;
        const nz = tx;
        const yaw = Math.atan2(nx, nz);

        let d = distSinceLamp;
        while (d < segLen) {
          const t = d / segLen;
          const side = lampAnchors.length % 2 === 0 ? 1 : -1;
          const lx = a.x + (b.x - a.x) * t + nx * side * (roadHalfW + 0.13);
          const lz = a.z + (b.z - a.z) * t + nz * side * (roadHalfW + 0.13);
          const gy = sampleGroundY(lx, lz);
          const bridgeInfo = isBridgeRoad ? sampleBridgeSurfaceAt(lx, lz, bridgeSpans, sampleGroundY) : null;
          // Skip streetlamp placement directly inside bridge spans & approaches (bridges have their own lamps)
          if (!bridgeInfo || (!bridgeInfo.onDeck && !bridgeInfo.inApproach)) {
            lampAnchors.push({ x: lx, y: gy + 0.03, z: lz, yaw: side > 0 ? yaw + Math.PI : yaw });
          }
          d += lampSpacing;
        }
        distSinceLamp = d - segLen;
      }
    }
    // 3b. Crisp, comfortable-to-read street name plaques painted directly onto the 3D road
    const shortName = cleanStreetShortLabel(seg.name);
    const decalTex = createStreetNameDecalTexture(shortName, maxAnisotropy);
    decalTextures.push(decalTex);
    const decalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: decalTex,
      transparent: true,
      roughness: 0.45,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    materials.push(decalMat);

    // Pick 1-2 clean mid-segment locations along the street clear of bridges
    const candidateSegs: number[] = [];
    for (let i = 0; i < worldPts.length - 1; i++) {
      const sLen = Math.hypot(worldPts[i + 1].x - worldPts[i].x, worldPts[i + 1].z - worldPts[i].z);
      if (sLen >= 2.2) candidateSegs.push(i);
    }
    const chosenSegs =
      candidateSegs.length === 0
        ? [0]
        : isAvenida && candidateSegs.length >= 2
          ? [candidateSegs[0], candidateSegs[candidateSegs.length - 1]]
          : [candidateSegs[Math.floor(candidateSegs.length / 2)]];

    const plaqueW = isAvenida ? 2.45 : 1.95;
    const plaqueH = isAvenida ? 0.56 : 0.44;
    const plaqueGeo = new THREE.PlaneGeometry(plaqueW, plaqueH);
    geometries.push(plaqueGeo);

    for (const sIdx of chosenSegs) {
      const a = worldPts[sIdx];
      const b = worldPts[Math.min(worldPts.length - 1, sIdx + 1)];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 1.2) continue;

      const t = isAvenida && seg.id === 'av_quito' && sIdx === 0 ? 0.46 : 0.52;
      const mx = a.x + (b.x - a.x) * t;
      const mz = a.z + (b.z - a.z) * t;
      const gy = sampleGroundY(mx, mz);
      const bridgeInfo = isBridgeRoad ? sampleBridgeSurfaceAt(mx, mz, bridgeSpans, sampleGroundY) : null;
      // Skip placing road paint right over elevated bridge decks or immediate bridge approaches
      if (bridgeInfo && (bridgeInfo.onDeck || bridgeInfo.inApproach)) continue;

      let dirX = (b.x - a.x) / segLen;
      let dirZ = (b.z - a.z) / segLen;
      // Guarantee text is ALWAYS right-side-up from default South-to-North view!
      // For mostly E-W streets, read left (-X) to right (+X). For mostly N-S streets, read South (+Z) to North (-Z).
      if (Math.abs(dirX) >= Math.abs(dirZ)) {
        if (dirX < 0) {
          dirX = -dirX;
          dirZ = -dirZ;
        }
      } else if (dirZ > 0) {
        dirX = -dirX;
        dirZ = -dirZ;
      }

      const yBack = sampleGroundY(mx - dirX * 0.65, mz - dirZ * 0.65);
      const yFront = sampleGroundY(mx + dirX * 0.65, mz + dirZ * 0.65);
      const slopePitch = Math.atan2(yFront - yBack, 1.3);
      const yaw = Math.atan2(-dirZ, dirX);

      const holder = new THREE.Group();
      holder.position.set(mx, Math.max(gy, (yBack + yFront) * 0.5) + 0.088, mz);
      holder.rotation.order = 'YXZ';
      holder.rotation.y = yaw;
      holder.rotation.z = slopePitch;

      const plaqueMesh = new THREE.Mesh(plaqueGeo, decalMat);
      plaqueMesh.rotation.x = -Math.PI / 2;
      holder.add(plaqueMesh);
      group.add(holder);
    }
  }

  // 4. Intersection asphalt aprons & crisp zebra crosswalks
  const discGeo = new THREE.CircleGeometry(0.46, 16);
  discGeo.rotateX(-Math.PI / 2);
  const zebraGeo = new THREE.PlaneGeometry(0.56, 0.24);
  zebraGeo.rotateX(-Math.PI / 2);
  geometries.push(discGeo, zebraGeo);

  for (const node of CROSSWALK_NODES) {
    const p = projectLatLon(node.lat, node.lon);
    const y = sampleGroundY(p.x, p.z);

    const apron = new THREE.Mesh(discGeo, intersectionMat);
    apron.position.set(p.x, y + 0.068, p.z);
    apron.scale.setScalar(node.width / 0.65);
    group.add(apron);

    // Pair of crosswalk stripes framing the intersection
    for (const offset of [-0.42, 0.42]) {
      const zMesh = new THREE.Mesh(zebraGeo, zebraMat);
      zMesh.position.set(
        p.x + Math.sin(node.yawRad) * offset,
        y + 0.075,
        p.z + Math.cos(node.yawRad) * offset,
      );
      zMesh.rotation.y = node.yawRad;
      zMesh.scale.set(node.width / 0.56, 1, 1);
      group.add(zMesh);
    }
  }

  // 5. Instanced Roadside Municipal Streetlamps (sleek metallic poles + dynamic night/storm warm LED glow)
  let lampBulbMat: THREE.MeshStandardMaterial | null = null;
  let lampHaloMat: THREE.SpriteMaterial | null = null;
  let lampGroundPoolMat: THREE.MeshBasicMaterial | null = null;
  let lampGroundPoolsMesh: THREE.InstancedMesh | null = null;
  const lampHaloSprites: THREE.Sprite[] = [];

  if (lampAnchors.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.013, 0.018, 0.52, 6);
    const armGeo = new THREE.BoxGeometry(0.016, 0.016, 0.15);
    const bulbGeo = new THREE.BoxGeometry(0.045, 0.018, 0.072);
    const poolGeo = new THREE.PlaneGeometry(1.15, 1.15);
    poolGeo.rotateX(-Math.PI / 2);

    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.62,
      metalness: 0.45,
      envMapIntensity: 0.45,
    });
    lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xffd27d,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    lampHaloMat = new THREE.SpriteMaterial({
      map: textures.sunGlow,
      color: 0xffd082,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    lampGroundPoolMat = new THREE.MeshBasicMaterial({
      map: textures.sunGlow,
      color: 0xffc46b,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    geometries.push(poleGeo, armGeo, bulbGeo, poolGeo);
    materials.push(poleMat, lampBulbMat, lampHaloMat, lampGroundPoolMat);

    const polesMesh = new THREE.InstancedMesh(poleGeo, poleMat, lampAnchors.length);
    const armsMesh = new THREE.InstancedMesh(armGeo, poleMat, lampAnchors.length);
    const bulbsMesh = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lampAnchors.length);
    lampGroundPoolsMesh = new THREE.InstancedMesh(poolGeo, lampGroundPoolMat, lampAnchors.length);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < lampAnchors.length; i++) {
      const a = lampAnchors[i];
      dummy.position.set(a.x, a.y + 0.26, a.z);
      dummy.rotation.set(0, a.yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      polesMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(a.x + Math.sin(a.yaw) * 0.07, a.y + 0.51, a.z + Math.cos(a.yaw) * 0.07);
      dummy.updateMatrix();
      armsMesh.setMatrixAt(i, dummy.matrix);

      const bx = a.x + Math.sin(a.yaw) * 0.13;
      const by = a.y + 0.5;
      const bz = a.z + Math.cos(a.yaw) * 0.13;
      dummy.position.set(bx, by, bz);
      dummy.updateMatrix();
      bulbsMesh.setMatrixAt(i, dummy.matrix);

      // Warm additive light pool projected onto the asphalt below each streetlamp at dusk/night/storm
      dummy.position.set(bx, a.y + 0.055, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      lampGroundPoolsMesh.setMatrixAt(i, dummy.matrix);

      const halo = new THREE.Sprite(lampHaloMat);
      halo.position.set(bx, by - 0.01, bz);
      halo.scale.set(0.42, 0.42, 1);
      halo.visible = false;
      lampHaloSprites.push(halo);
      group.add(halo);
    }

    polesMesh.instanceMatrix.needsUpdate = true;
    armsMesh.instanceMatrix.needsUpdate = true;
    bulbsMesh.instanceMatrix.needsUpdate = true;
    lampGroundPoolsMesh.instanceMatrix.needsUpdate = true;
    lampGroundPoolsMesh.visible = false;
    group.add(polesMesh, armsMesh, bulbsMesh, lampGroundPoolsMesh);
  }

  return {
    group,
    setRainWetness: (rainIntensity: number) => {
      const w = Math.max(0, Math.min(1, rainIntensity));
      // Matte dry asphalt -> smoothly darkening wet asphalt with realistic damp reflections when raining
      avenidaMat.roughness = 0.95 - w * 0.56;
      avenidaMat.metalness = 0.01 + w * 0.14;
      avenidaMat.envMapIntensity = 0.24 + w * 0.66;
      avenidaMat.normalScale.setScalar(0.65 - w * 0.32);
      calleMat.roughness = 0.96 - w * 0.54;
      calleMat.metalness = 0.01 + w * 0.12;
      calleMat.envMapIntensity = 0.22 + w * 0.58;
      calleMat.normalScale.setScalar(0.6 - w * 0.28);
      intersectionMat.roughness = 0.95 - w * 0.56;
      intersectionMat.metalness = 0.01 + w * 0.13;
      intersectionMat.envMapIntensity = 0.24 + w * 0.62;
      sidewalkMat.roughness = 0.95 - w * 0.36;
      sidewalkMat.envMapIntensity = 0.16 + w * 0.34;
      const tint = 1 - w * 0.24;
      avenidaMat.color.setRGB(tint, tint, tint * 1.03);
      calleMat.color.setRGB(tint, tint, tint * 1.03);
    },
    setDarkness: (darkness: number) => {
      const d = Math.max(0, Math.min(1, darkness));
      const lampOn = Math.max(0, (d - 0.18) / 0.82);
      if (lampBulbMat) {
        lampBulbMat.emissiveIntensity = 0.25 + lampOn * 3.8;
      }
      if (lampHaloMat) {
        lampHaloMat.opacity = lampOn * 0.55;
      }
      for (let i = 0; i < lampHaloSprites.length; i++) {
        lampHaloSprites[i].visible = lampOn > 0.04;
      }
      if (lampGroundPoolMat && lampGroundPoolsMesh) {
        lampGroundPoolMat.opacity = lampOn * 0.34;
        lampGroundPoolsMesh.visible = lampOn > 0.04;
      }
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of decalTextures) t.dispose();
    },
  };
}
