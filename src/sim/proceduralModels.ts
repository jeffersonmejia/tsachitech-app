import * as THREE from 'three';
import { BridgeDeckSpan } from './bridgeMath';
import { LandmarkStructureSpec } from './waterSceneMath';
import { VehicleKind } from './trafficSim';
import { ZaracayTextureBundle } from './proceduralTextures';
import { markSharedResource } from './webglMemory';

export interface VehicleRig {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  brakeLightsMat: THREE.MeshStandardMaterial;
  headlightBeamMat: THREE.MeshBasicMaterial;
  headlightBeam: THREE.Mesh;
}

export interface PedestrianRig {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  umbrella: THREE.Group;
  shadow: THREE.Mesh;
  splashRing: THREE.Mesh;
}

export interface TrafficLightRig {
  group: THREE.Group;
  redMat: THREE.MeshStandardMaterial;
  yellowMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
}

/**
 * Builds a dense 9-blade broad-bladed arched 3D Santo Domingo tropical grass tuft BufferGeometry
 * pivoted at y=0, with rich dark-root-to-sunlit-chartreuse-tip vertex AO shading so lawns,
 * parks, and Río Pove banks display tactile multi-directional grass blades up close.
 */
export function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;

  const blades = [
    // Inner upright core blades
    { ang: 0.15, lean: 0.044, h: 0.155, w: 0.028, ox: 0.0, oz: 0.0, tipBright: 1.0 },
    { ang: 1.72, lean: 0.052, h: 0.148, w: 0.027, ox: 0.014, oz: 0.010, tipBright: 0.96 },
    { ang: 3.28, lean: 0.048, h: 0.162, w: 0.028, ox: -0.013, oz: 0.011, tipBright: 1.0 },
    { ang: 4.86, lean: 0.055, h: 0.142, w: 0.026, ox: -0.008, oz: -0.014, tipBright: 0.94 },
    // Outer splaying broad Santo Domingo grama blades
    { ang: 0.85, lean: 0.088, h: 0.128, w: 0.029, ox: 0.028, oz: 0.022, tipBright: 0.92 },
    { ang: 2.15, lean: 0.094, h: 0.134, w: 0.028, ox: -0.026, oz: 0.024, tipBright: 0.98 },
    { ang: 3.45, lean: 0.086, h: 0.122, w: 0.029, ox: -0.028, oz: -0.020, tipBright: 0.90 },
    { ang: 4.55, lean: 0.092, h: 0.130, w: 0.028, ox: 0.016, oz: -0.028, tipBright: 0.95 },
    { ang: 5.75, lean: 0.084, h: 0.118, w: 0.027, ox: 0.030, oz: -0.014, tipBright: 0.88 },
  ];

  for (const b of blades) {
    const dirX = Math.cos(b.ang);
    const dirZ = Math.sin(b.ang);
    const perpX = -dirZ;
    const perpZ = dirX;
    const hw0 = b.w * 0.54;
    const hw1 = b.w * 0.36;
    const midY = b.h * 0.58;
    const midLean = b.lean * 0.42;

    // 5 vertices per arched broad grass blade: baseL, baseR, midL, midR, arched tip
    positions.push(
      b.ox - perpX * hw0, 0, b.oz - perpZ * hw0,
      b.ox + perpX * hw0, 0, b.oz + perpZ * hw0,
      b.ox + dirX * midLean - perpX * hw1, midY, b.oz + dirZ * midLean - perpZ * hw1,
      b.ox + dirX * midLean + perpX * hw1, midY, b.oz + dirZ * midLean + perpZ * hw1,
      b.ox + dirX * b.lean, b.h, b.oz + dirZ * b.lean,
    );

    // Upward-tilted velvety grass normals catching sunlight across curved blade backs
    for (let k = 0; k < 5; k++) {
      normals.push(dirX * 0.28, 0.95, dirZ * 0.28);
    }

    // Deep root ambient occlusion -> lush mid-emerald -> crisp sunlit chartreuse tips
    const tb = b.tipBright;
    colors.push(
      0.26, 0.42, 0.16,
      0.26, 0.42, 0.16,
      0.62 * tb, 0.86 * tb, 0.34 * tb,
      0.62 * tb, 0.86 * tb, 0.34 * tb,
      0.92 * tb, 1.0 * tb, 0.54 * tb,
    );

    indices.push(
      vOffset, vOffset + 1, vOffset + 2,
      vOffset + 1, vOffset + 3, vOffset + 2,
      vOffset + 2, vOffset + 3, vOffset + 4,
    );
    vOffset += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds a GTA V-style multi-card volumetric leafy foliage cluster BufferGeometry
 * (9 angled intersecting alpha-cutout leaf cards) for lush organic tropical tree crowns.
 */
export function createLeafyFoliageClusterGeometry(): THREE.BufferGeometry {
  const cards: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    w: number;
    h: number;
  }> = [
    // Core crossed vertical-angled cards
    { pos: [0, 0.02, 0], rot: [0.12, 0.0, 0.08], w: 0.44, h: 0.36 },
    { pos: [0, 0.02, 0], rot: [-0.14, Math.PI * 0.33, -0.06], w: 0.44, h: 0.36 },
    { pos: [0, 0.02, 0], rot: [0.1, Math.PI * 0.67, 0.09], w: 0.44, h: 0.36 },
    // Horizontal & cupped spreading canopy planes (critical for aerial/panoramic fullness!)
    { pos: [0, 0.06, 0], rot: [-Math.PI * 0.44, 0.25, 0.14], w: 0.48, h: 0.44 },
    { pos: [0.04, -0.02, -0.03], rot: [-Math.PI * 0.56, 1.4, -0.18], w: 0.46, h: 0.44 },
    // Asymmetric outer leafy boughs breaking up spherical silhouette
    { pos: [0.11, 0.01, 0.06], rot: [-0.55, 0.62, 0.35], w: 0.34, h: 0.3 },
    { pos: [-0.11, 0.03, 0.05], rot: [-0.52, -0.78, -0.32], w: 0.34, h: 0.3 },
    { pos: [0.02, 0.02, -0.11], rot: [0.58, 0.15, -0.25], w: 0.34, h: 0.3 },
    { pos: [0, 0.12, 0.01], rot: [-Math.PI * 0.48, 2.2, 0.12], w: 0.36, h: 0.34 },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  let vertOffset = 0;
  for (const card of cards) {
    euler.set(card.rot[0], card.rot[1], card.rot[2]);
    quat.setFromEuler(euler);
    const hw = card.w * 0.5;
    const hh = card.h * 0.5;
    const corners: [number, number, number, number, number][] = [
      [-hw, -hh, 0, 0, 0],
      [hw, -hh, 0, 1, 0],
      [hw, hh, 0, 1, 1],
      [-hw, hh, 0, 0, 1],
    ];
    for (const [cx, cy, cz, u, tv] of corners) {
      v.set(cx, cy, cz).applyQuaternion(quat);
      v.x += card.pos[0];
      v.y += card.pos[1];
      v.z += card.pos[2];
      positions.push(v.x, v.y, v.z);

      // Soft outward spherical normal so sunlit top & shadowed underside look plush and volumetric!
      n.set(v.x, v.y + 0.16, v.z).normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push(u, tv);
    }
    indices.push(
      vertOffset,
      vertOffset + 1,
      vertOffset + 2,
      vertOffset,
      vertOffset + 2,
      vertOffset + 3,
    );
    vertOffset += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Dense multi-tier tropical riverbank monte & fern bush cluster geometry (10 organically
 * bent leafy fronds: outer ground-hugging skirt, mid splayed ring, and sunlit upper crown)
 * for lush Santo Domingo Río Pove banks and shaded forest understory.
 */
export function createTropicalBushClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  const fronds: Array<{
    yaw: number;
    pitch: number;
    hw: number;
    h: number;
    droop: number;
    yOff: number;
  }> = [
    // 5 broad lower ground-hugging riparian fern/monte fronds
    { yaw: 0.0, pitch: -0.92, hw: 0.175, h: 0.25, droop: 0.05, yOff: 0.0 },
    { yaw: 1.26, pitch: -0.88, hw: 0.17, h: 0.24, droop: 0.05, yOff: 0.0 },
    { yaw: 2.52, pitch: -0.94, hw: 0.18, h: 0.26, droop: 0.055, yOff: 0.0 },
    { yaw: 3.78, pitch: -0.86, hw: 0.17, h: 0.24, droop: 0.05, yOff: 0.0 },
    { yaw: 5.04, pitch: -0.90, hw: 0.175, h: 0.25, droop: 0.05, yOff: 0.0 },
    // 3 fuller mid-height arching bush boughs
    { yaw: 0.62, pitch: -0.46, hw: 0.155, h: 0.25, droop: 0.04, yOff: 0.03 },
    { yaw: 2.72, pitch: -0.42, hw: 0.155, h: 0.26, droop: 0.04, yOff: 0.03 },
    { yaw: 4.82, pitch: -0.48, hw: 0.15, h: 0.24, droop: 0.04, yOff: 0.03 },
    // 2 upper sunlit canopy dome fronds so bushes look lush from aerial views too
    { yaw: 1.55, pitch: -1.18, hw: 0.16, h: 0.22, droop: 0.02, yOff: 0.14 },
    { yaw: 4.15, pitch: -1.12, hw: 0.15, h: 0.21, droop: 0.02, yOff: 0.13 },
  ];

  let offset = 0;
  for (const f of fronds) {
    euler.set(f.pitch, f.yaw, 0);
    quat.setFromEuler(euler);
    // 2-segment curved frond (6 vertices) so leaves arch gracefully instead of flat stiff planes
    const rows: [number, number, number, number][] = [
      [0.0, 0.0, 1.0, 0.0],
      [f.h * 0.52, -f.droop * 0.35, 1.05, 0.5],
      [f.h, -f.droop, 0.92, 1.0],
    ];
    for (const [cy, cz, wScale, tv] of rows) {
      const w = f.hw * wScale;
      for (const [cx, u] of [
        [-w, 0],
        [w, 1],
      ] as [number, number][]) {
        v.set(cx, cy, cz).applyQuaternion(quat);
        positions.push(v.x, v.y + f.yOff, v.z);
        n.set(v.x * 0.65, Math.max(0.22, v.y + 0.18), v.z * 0.65).normalize();
        normals.push(n.x, n.y, n.z);
        uvs.push(u, tv);
      }
    }
    indices.push(
      offset, offset + 1, offset + 3,
      offset, offset + 3, offset + 2,
      offset + 2, offset + 3, offset + 5,
      offset + 2, offset + 5, offset + 4,
    );
    offset += 6;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds a sculptural 7-frond broad-leaf tropical rosette BufferGeometry (bijao / platanillo /
 * elephant-ear clusters) with cupped V-fold midribs and arching curved drip-tips, paired with
 * `broadTropicalLeafAlpha` to replicate Santo Domingo's glossy veined Río Pove riverbank flora.
 */
export function createBroadTropicalLeafClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const frondSpecs = [
    // 4 broad arching outer leaves radiating toward the river & boardwalk
    { yaw: 0.1, tilt: 0.62, len: 0.34, hw: 0.155, arch: 0.11, cup: 0.022 },
    { yaw: 1.68, tilt: 0.68, len: 0.32, hw: 0.15, arch: 0.115, cup: 0.022 },
    { yaw: 3.24, tilt: 0.64, len: 0.35, hw: 0.16, arch: 0.12, cup: 0.024 },
    { yaw: 4.82, tilt: 0.70, len: 0.31, hw: 0.145, arch: 0.11, cup: 0.022 },
    // 3 upright sunlit inner young fronds forming a lush tropical rosette crown
    { yaw: 0.92, tilt: 0.32, len: 0.30, hw: 0.135, arch: 0.075, cup: 0.018 },
    { yaw: 2.95, tilt: 0.28, len: 0.32, hw: 0.14, arch: 0.07, cup: 0.018 },
    { yaw: 5.18, tilt: 0.36, len: 0.28, hw: 0.13, arch: 0.08, cup: 0.018 },
  ];

  let vOffset = 0;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (const fs of frondSpecs) {
    const cosY = Math.cos(fs.yaw);
    const sinY = Math.sin(fs.yaw);
    // 4 rows x 3 columns (left edge, central midrib crease, right edge) for true 3D cupped arching leaf
    const rowSteps = 4;
    for (let r = 0; r < rowSteps; r++) {
      const t = r / (rowSteps - 1); // 0 = base stem, 1 = arched drip-tip
      const reach = Math.sin(fs.tilt + t * 0.58) * fs.len * t;
      const height = Math.cos(fs.tilt * 0.85) * fs.len * t - t * t * fs.arch;
      const halfW = fs.hw * (0.52 + 0.62 * Math.sin(Math.pow(t, 0.78) * Math.PI));
      const cupLift = fs.cup * Math.sin(t * Math.PI);

      const cols: [number, number, number][] = [
        [-halfW, cupLift, 0.0],
        [0.0, 0.0, 0.5],
        [halfW, cupLift, 1.0],
      ];

      for (const [lx, dy, u] of cols) {
        const rx = lx * cosY + reach * sinY;
        const rz = -lx * sinY + reach * cosY;
        const ry = Math.max(0.0, height + dy);
        v.set(rx, ry, rz);
        positions.push(v.x, v.y, v.z);

        // Upward-curving botanical normal tilted subtly outward along leaf cup
        n.set(
          sinY * (0.25 + t * 0.35) + cosY * (lx > 0 ? -0.18 : lx < 0 ? 0.18 : 0),
          0.92,
          cosY * (0.25 + t * 0.35) - sinY * (lx > 0 ? -0.18 : lx < 0 ? 0.18 : 0),
        ).normalize();
        normals.push(n.x, n.y, n.z);
        uvs.push(u, t);
      }
    }

    for (let r = 0; r < rowSteps - 1; r++) {
      const rowA = vOffset + r * 3;
      const rowB = vOffset + (r + 1) * 3;
      // Left lamina strip
      indices.push(rowA, rowA + 1, rowB + 1, rowA, rowB + 1, rowB);
      // Right lamina strip
      indices.push(rowA + 1, rowA + 2, rowB + 2, rowA + 1, rowB + 2, rowB + 1);
    }
    vOffset += rowSteps * 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds an authentic 3D Ecuadorian pitched gabled roof prism (triangular gable cross-section
 * with overhanging eaves spanning [-0.55..0.55] X/Z, eave y=0, ridge y=0.22 along Z) for
 * instanced Santo Domingo residential houses.
 */
export function createGabledRoofGeometry(): THREE.BufferGeometry {
  const hw = 0.55;
  const hd = 0.54;
  const h = 0.22;

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
  ) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
  };

  // Left roof slope (-X eave -> ridge)
  const Lf: [number, number, number] = [-hw, 0, hd];
  const Lb: [number, number, number] = [-hw, 0, -hd];
  const Rf: [number, number, number] = [hw, 0, hd];
  const Rb: [number, number, number] = [hw, 0, -hd];
  const Tf: [number, number, number] = [0, h, hd];
  const Tb: [number, number, number] = [0, h, -hd];

  // Left pitched plane (outward normal -X, +Y)
  pushTri(Lb, Lf, Tf, [0, 0], [1, 0], [1, 1]);
  pushTri(Lb, Tf, Tb, [0, 0], [1, 1], [0, 1]);

  // Right pitched plane (outward normal +X, +Y)
  pushTri(Rf, Rb, Tb, [0, 0], [1, 0], [1, 1]);
  pushTri(Rf, Tb, Tf, [0, 0], [1, 1], [0, 1]);

  // Front gable triangle (+Z)
  pushTri(Lf, Rf, Tf, [0, 0], [1, 0], [0.5, 0.5]);
  // Back gable triangle (-Z)
  pushTri(Rb, Lb, Tb, [0, 0], [1, 0], [0.5, 0.5]);

  // Bottom soffit cap (-Y) so eaves look solid from street level
  pushTri(Lb, Rb, Rf, [0, 0], [1, 0], [1, 1]);
  pushTri(Lb, Rf, Lf, [0, 0], [1, 1], [0, 1]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organic multi-branch Chocó-Andino rainforest tree trunk BufferGeometry:
 * flared buttress root collar, gently leaning tapered main trunk, and 3 diverging upper boughs
 * merged into a single draw call for InstancedMesh forest rendering (eliminating straight-cylinder trees!).
 */
export function createOrganicTreeTrunkGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const appendTaperedTube = (
    pts: [number, number, number][],
    radii: number[],
    radialSegs: number,
  ) => {
    const baseVert = positions.length / 3;
    const up = new THREE.Vector3();
    const right = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const ref = new THREE.Vector3();

    for (let r = 0; r < pts.length; r++) {
      const p = new THREE.Vector3(...pts[r]);
      const pPrev = new THREE.Vector3(...pts[Math.max(0, r - 1)]);
      const pNext = new THREE.Vector3(...pts[Math.min(pts.length - 1, r + 1)]);
      up.subVectors(pNext, pPrev).normalize();
      ref.set(Math.abs(up.y) > 0.9 ? 1 : 0, Math.abs(up.y) > 0.9 ? 0 : 1, 0);
      right.crossVectors(up, ref).normalize();
      fwd.crossVectors(right, up).normalize();

      const rad = radii[r];
      const vCoord = r / Math.max(1, pts.length - 1);
      for (let s = 0; s <= radialSegs; s++) {
        const a = (s / radialSegs) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const nx = right.x * ca + fwd.x * sa;
        const ny = right.y * ca + fwd.y * sa;
        const nz = right.z * ca + fwd.z * sa;
        positions.push(p.x + nx * rad, p.y + ny * rad, p.z + nz * rad);
        normals.push(nx, ny, nz);
        uvs.push(s / radialSegs, vCoord);
      }
    }

    const stride = radialSegs + 1;
    for (let r = 0; r < pts.length - 1; r++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = baseVert + r * stride + s;
        const b = a + 1;
        const d = baseVert + (r + 1) * stride + s;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }
  };

  // Flared root buttress + naturally curved main hardwood trunk (centered around y=0..0.38, offset -0.18 so local center matches prior cylinder)
  appendTaperedTube(
    [
      [0, -0.2, 0],
      [0.008, -0.08, 0.004],
      [0.014, 0.05, -0.006],
      [0.006, 0.19, -0.004],
    ],
    [0.068, 0.044, 0.032, 0.02],
    7,
  );

  // 3 diverging upper limbs supporting the canopy cards
  const limbAngles = [0.3, 2.38, 4.45];
  for (let i = 0; i < limbAngles.length; i++) {
    const a = limbAngles[i];
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const reach = 0.13 + (i % 2) * 0.03;
    const hTop = 0.25 + (i % 2) * 0.03;
    appendTaperedTube(
      [
        [0.008, 0.09, -0.004],
        [ca * reach * 0.55, 0.18, sa * reach * 0.55],
        [ca * reach, hTop, sa * reach],
      ],
      [0.022, 0.015, 0.008],
      5,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds a lightweight merged architectural cornice + mid-floor balcony ledge trim geometry
 * spanning a unit building box [-0.5..0.5] so urban houses gain crisp horizontal relief and
 * cast real architectural shadows instead of looking like flat Roblox boxes.
 */
export function createBuildingTrimGeometry(): THREE.BufferGeometry {
  const boxes: Array<{ w: number; h: number; d: number; y: number; z: number }> = [
    // Top roof cornice band wrapping all 4 walls
    { w: 1.07, h: 0.055, d: 1.07, y: 0.48, z: 0 },
    // Mid-height concrete floor slab belt course
    { w: 1.045, h: 0.04, d: 1.045, y: 0.0, z: 0 },
    // Front & back cantilevered balcony slab / awning ledges
    { w: 0.72, h: 0.038, d: 0.12, y: 0.03, z: 0.54 },
    { w: 0.72, h: 0.038, d: 0.12, y: 0.03, z: -0.54 },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  for (const b of boxes) {
    const tmp = new THREE.BoxGeometry(b.w, b.h, b.d);
    const pos = tmp.attributes.position as THREE.BufferAttribute;
    const norm = tmp.attributes.normal as THREE.BufferAttribute;
    const idx = tmp.getIndex()!;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i) + b.y, pos.getZ(i) + b.z);
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    }
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + vertOffset);
    }
    vertOffset += pos.count;
    tmp.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

const SHARED_LEAFY_CLUSTER_GEO = createLeafyFoliageClusterGeometry();

/**
 * Builds a realistic Santo Domingo 3D cantilever traffic light pole with overhanging mast arm,
 * matte-black hooded signal housing, and glowing Red / Yellow / Green LED lenses.
 */
export function buildTrafficLightGroup(): TrafficLightRig {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.65 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.25 });

  // Vertical galvanized pole + reinforced concrete base collar
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.07, 8), poleMat);
  base.position.y = 0.035;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.022, 0.68, 8), poleMat);
  pole.position.y = 0.36;
  // Horizontal overhanging cantilever arm reaching out over the lane (+X)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.36, 7), poleMat);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.17, 0.68, 0);
  group.add(base, pole, arm);

  const redMat = new THREE.MeshStandardMaterial({
    color: 0x450a0a,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0x422006,
    emissive: 0xfacc15,
    emissiveIntensity: 0.05,
    roughness: 0.2,
  });
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x052e16,
    emissive: 0x22c55e,
    emissiveIntensity: 0.05,
    roughness: 0.2,
  });

  // Double-sided signal head hanging from cantilever arm so both oncoming & camera views see bright LEDs
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.195, 0.068), housingMat);
  head.position.set(0.28, 0.63, 0);
  group.add(head);

  const lensGeo = new THREE.SphereGeometry(0.021, 10, 8);
  const visorGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.026, 10, 1, true, 0, Math.PI);
  visorGeo.rotateX(Math.PI / 2);

  const lenses: Array<[number, THREE.MeshStandardMaterial]> = [
    [0.688, redMat],
    [0.63, yellowMat],
    [0.572, greenMat],
  ];
  for (const [ly, mat] of lenses) {
    for (const zSign of [-1, 1]) {
      const lens = new THREE.Mesh(lensGeo, mat);
      lens.position.set(0.28, ly, zSign * 0.032);
      lens.scale.set(1, 1, 0.45);
      const visor = new THREE.Mesh(visorGeo, housingMat);
      visor.position.set(0.28, ly + 0.008, zSign * 0.044);
      group.add(lens, visor);
    }
  }

  // Secondary pedestrian-height auxiliary signal box on main pole
  const auxHead = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.145, 0.052), housingMat);
  auxHead.position.set(0, 0.42, 0.032);
  group.add(auxHead);
  for (const [ly, mat] of [
    [0.462, redMat],
    [0.42, yellowMat],
    [0.378, greenMat],
  ] as Array<[number, THREE.MeshStandardMaterial]>) {
    const auxLens = new THREE.Mesh(lensGeo, mat);
    auxLens.position.set(0, ly, 0.056);
    auxLens.scale.set(0.75, 0.75, 0.4);
    group.add(auxLens);
  }

  return { group, redMat, yellowMat, greenMat };
}

/**
 * Shared low-poly beveled sedan/SUV side silhouette built via ExtrudeGeometry
 * so cars have authentic sloped windshields, hoods, trunks, and wheel wells.
 */
function createCarBodyGeometry(kind: Exclude<VehicleKind, 'bus'>): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (kind === 'suv') {
    shape.moveTo(-0.24, 0.03);
    shape.lineTo(0.24, 0.03);
    shape.lineTo(0.24, 0.11);
    shape.lineTo(0.14, 0.125);
    shape.lineTo(0.08, 0.2);
    shape.lineTo(-0.19, 0.2);
    shape.lineTo(-0.23, 0.125);
    shape.lineTo(-0.24, 0.03);
  } else {
    shape.moveTo(-0.22, 0.03);
    shape.lineTo(0.22, 0.03);
    shape.lineTo(0.22, 0.095);
    shape.lineTo(0.12, 0.11);
    shape.lineTo(0.055, 0.175);
    shape.lineTo(-0.11, 0.175);
    shape.lineTo(-0.165, 0.115);
    shape.lineTo(-0.22, 0.105);
    shape.lineTo(-0.22, 0.03);
  }

  const width = kind === 'suv' ? 0.2 : 0.185;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const SHARED_SEDAN_GEO = markSharedResource(createCarBodyGeometry('taxi'));
const SHARED_SUV_GEO = markSharedResource(createCarBodyGeometry('suv'));
const SHARED_TIRE_GEO = markSharedResource(new THREE.CylinderGeometry(0.042, 0.042, 0.034, 12));
SHARED_TIRE_GEO.rotateZ(Math.PI / 2);
const SHARED_RIM_GEO = markSharedResource(new THREE.CylinderGeometry(0.024, 0.024, 0.038, 10));
SHARED_RIM_GEO.rotateZ(Math.PI / 2);

const TIRE_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.05 }));
const RIM_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.24, metalness: 0.84 }));
const GLASS_MAT = markSharedResource(
  new THREE.MeshPhysicalMaterial({
    color: 0x0b1522,
    roughness: 0.08,
    metalness: 0.14,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.05,
  }),
);
const CHROME_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.62,
    envMapIntensity: 0.65,
  }),
);
const HEADLIGHT_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 1.45,
    roughness: 0.18,
  }),
);
const CONTACT_SHADOW_MAT = markSharedResource(
  new THREE.MeshBasicMaterial({
    color: 0x0b121c,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  }),
);

const SHARED_HEADLIGHT_BEAM_GEO = markSharedResource(new THREE.PlaneGeometry(0.46, 0.92));
SHARED_HEADLIGHT_BEAM_GEO.rotateX(-Math.PI / 2);

function createWheelAssembly(x: number, y: number, z: number): THREE.Group {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(SHARED_TIRE_GEO, TIRE_MAT);
  const rim = new THREE.Mesh(SHARED_RIM_GEO, RIM_MAT);
  wheel.add(tire, rim);
  wheel.position.set(x, y, z);
  return wheel;
}

/**
 * Multi-part 3D vehicles (Santo Domingo yellow taxi, urban transit bus, SUV, sedan)
 */
export function createRealisticVehicleRig(
  kind: VehicleKind,
  bodyHex: number,
  textures: ZaracayTextureBundle,
  livery: 'ejecutrans' | 'flota_imbabura' = 'ejecutrans',
): VehicleRig {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  const brakeLightsMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });

  const headlightBeamMat = new THREE.MeshBasicMaterial({
    map: textures.sunGlow,
    color: 0xfff2c2,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  const isFlotaCoach = kind === 'bus' && livery === 'flota_imbabura';
  const headlightBeam = new THREE.Mesh(SHARED_HEADLIGHT_BEAM_GEO, headlightBeamMat);
  headlightBeam.position.set(0, 0.025, isFlotaCoach ? 1.06 : kind === 'bus' ? 0.86 : 0.68);
  headlightBeam.scale.set(
    isFlotaCoach ? 1.48 : kind === 'bus' ? 1.25 : 0.95,
    1,
    isFlotaCoach ? 1.48 : kind === 'bus' ? 1.25 : 0.95,
  );
  headlightBeam.visible = false;
  group.add(headlightBeam);

  if (kind === 'bus') {
    const isFlotaImbabura = livery === 'flota_imbabura';
    // Authentic Santo Domingo bus: Flota Imbabura 3-axle interprovincial coach OR Cia. Ejecutrans urban bus
    const busSideMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: isFlotaImbabura ? textures.busFlotaImbaburaSide : textures.busEjecutransSide,
      roughness: isFlotaImbabura ? 0.26 : 0.34,
      metalness: isFlotaImbabura ? 0.22 : 0.16,
      clearcoat: isFlotaImbabura ? 0.82 : 0.58,
      clearcoatRoughness: isFlotaImbabura ? 0.14 : 0.22,
      envMapIntensity: isFlotaImbabura ? 0.92 : 0.75,
    });
    const busRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: isFlotaImbabura ? textures.busFlotaImbaburaRoof : textures.busEjecutransRoof,
      roughness: isFlotaImbabura ? 0.44 : 0.58,
      metalness: 0.1,
      envMapIntensity: 0.48,
    });
    const busFrontMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: isFlotaImbabura ? textures.busFlotaImbaburaFront : textures.busEjecutransFront,
      roughness: 0.22,
      metalness: 0.2,
      clearcoat: 0.82,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.95,
    });
    const busRearMat = new THREE.MeshPhysicalMaterial({
      color: isFlotaImbabura ? 0x1e3a8a : 0xf24c1e,
      roughness: 0.36,
      metalness: 0.18,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.68,
    });
    const busUnderMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.86,
      metalness: 0.22,
    });
    const mirrorHousingMat = new THREE.MeshStandardMaterial({
      color: isFlotaImbabura ? 0xf8fafc : 0xea3c19,
      roughness: 0.28,
      metalness: 0.28,
    });
    const mirrorArmMat = new THREE.MeshStandardMaterial({
      color: isFlotaImbabura ? 0x1e3a8a : 0x1a2d6d,
      roughness: 0.36,
      metalness: 0.42,
    });
    const amberMarkerMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.55,
      roughness: 0.22,
    });

    if (isFlotaImbabura) {
      // --- FULL-SCALE 3-AXLE DOUBLE-DECK INTERPROVINCIAL COACH (FLOTA IMBABURA DISCO 34 · IAA-2586) ---
      const darkTrimMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.32,
        metalness: 0.42,
      });
      const whiteFiberglassMat = new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.26,
        metalness: 0.14,
        clearcoat: 0.78,
        clearcoatRoughness: 0.14,
        envMapIntensity: 0.82,
      });
      const chromeTrimMat = new THREE.MeshStandardMaterial({
        color: 0xdbe4ee,
        roughness: 0.2,
        metalness: 0.84,
        envMapIntensity: 1.0,
      });
      const crimsonAccentMat = new THREE.MeshPhysicalMaterial({
        color: 0xb91c1c,
        roughness: 0.3,
        metalness: 0.22,
        clearcoat: 0.7,
      });
      const wheelArchMat = new THREE.MeshStandardMaterial({
        color: 0x0b1019,
        roughness: 0.88,
        metalness: 0.12,
      });

      // 1. Main high-deck coach monocoque hull (0.32 W x 0.36 H x 1.06 L)
      const busBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.36, 1.06),
        [busSideMat, busSideMat, busRoofMat, busUnderMat, busFrontMat, busRearMat],
      );
      busBody.position.y = 0.245;
      group.add(busBody);

      // 2. Sculpted rounded upper roof crown & side eaves fairing (eliminates sharp toy box edges!)
      const roofCrown = new THREE.Mesh(
        new THREE.BoxGeometry(0.292, 0.022, 1.01),
        busRoofMat,
      );
      roofCrown.position.set(0, 0.432, -0.005);
      group.add(roofCrown);
      for (const side of [-1, 1]) {
        const roofEave = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 1.03), whiteFiberglassMat);
        roofEave.position.set(side * 0.15, 0.424, -0.005);
        roofEave.rotation.z = side * -0.45;
        group.add(roofEave);

        // Lower baggage-compartment chrome molding & dark rubber rub-rail along both flanks
        const rubRail = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.016, 1.02), darkTrimMat);
        rubRail.position.set(side * 0.161, 0.095, 0);
        const chromeBelt = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.96), chromeTrimMat);
        chromeBelt.position.set(side * 0.162, 0.175, 0.01);
        group.add(rubRail, chromeBelt);

        // Side amber clearance markers along the coach flanks
        for (const sz of [-0.38, -0.06, 0.24]) {
          const sm = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.02), amberMarkerMat);
          sm.position.set(side * 0.162, 0.112, sz);
          group.add(sm);
        }
      }

      // 3. Aerodynamic sloped upper windshield brow & 5 glowing amber roof marker lights
      const frontBrow = new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.044, 0.11), darkTrimMat);
      frontBrow.position.set(0, 0.415, 0.495);
      frontBrow.rotation.x = 0.34;
      const frontVisor = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.018, 0.052), whiteFiberglassMat);
      frontVisor.position.set(0, 0.436, 0.505);
      frontVisor.rotation.x = 0.25;
      group.add(frontBrow, frontVisor);

      const markerGeo = new THREE.BoxGeometry(0.018, 0.012, 0.016);
      for (const mx of [-0.11, -0.055, 0, 0.055, 0.11]) {
        const m = new THREE.Mesh(markerGeo, amberMarkerMat);
        m.position.set(mx, 0.443, 0.528);
        group.add(m);
      }

      // 4. Sculpted lower fiberglass front bumper, dark intake grille, license plate & quad LED headlights
      const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.326, 0.066, 0.054), whiteFiberglassMat);
      frontBumper.position.set(0, 0.095, 0.532);
      const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.016), darkTrimMat);
      frontGrille.position.set(0, 0.098, 0.556);
      const frontChromeBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.01, 0.014), chromeTrimMat);
      frontChromeBar.position.set(0, 0.132, 0.552);
      const frontSpoiler = new THREE.Mesh(new THREE.BoxGeometry(0.312, 0.022, 0.038), darkTrimMat);
      frontSpoiler.position.set(0, 0.056, 0.536);
      group.add(frontBumper, frontGrille, frontChromeBar, frontSpoiler);

      const hlMainGeo = new THREE.BoxGeometry(0.056, 0.024, 0.016);
      const hlFogGeo = new THREE.BoxGeometry(0.028, 0.016, 0.014);
      for (const sx of [-0.115, 0.115]) {
        const hl = new THREE.Mesh(hlMainGeo, HEADLIGHT_MAT);
        hl.position.set(sx, 0.114, 0.556);
        const fog = new THREE.Mesh(hlFogGeo, amberMarkerMat);
        fog.position.set(sx * 0.92, 0.078, 0.558);
        group.add(hl, fog);
      }

      // 5. Iconic long forward-swept interprovincial coach side mirrors (white fiberglass arms + split mirror heads)
      for (const side of [-1, 1]) {
        const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.015, 0.105), whiteFiberglassMat);
        armTop.position.set(side * 0.165, 0.365, 0.545);
        armTop.rotation.y = side * -0.14;
        const armDrop = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.075, 0.024), mirrorArmMat);
        armDrop.position.set(side * 0.178, 0.325, 0.585);
        const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.088, 0.034), mirrorHousingMat);
        mirrorPod.position.set(side * 0.184, 0.295, 0.594);
        const mirrorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.074, 0.008), GLASS_MAT);
        mirrorGlass.position.set(side * 0.184, 0.295, 0.576);
        group.add(armTop, armDrop, mirrorPod, mirrorGlass);
      }

      // 6. Detailed Rooftop HVAC Condenser Pod + Rear Emergency Escape Hatch (exact match to overhead news photos!)
      const acPodBase = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.038, 0.27), whiteFiberglassMat);
      acPodBase.position.set(0, 0.456, 0.17);
      const acPodVent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.19), darkTrimMat);
      acPodVent.position.set(0, 0.476, 0.17);
      const rearHatchFrame = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.02, 0.135), darkTrimMat);
      rearHatchFrame.position.set(0, 0.448, -0.34);
      const rearHatchLid = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.012, 0.118), whiteFiberglassMat);
      rearHatchLid.position.set(0, 0.458, -0.34);
      const frontHatch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.09), darkTrimMat);
      frontHatch.position.set(0, 0.446, 0.375);
      group.add(acPodBase, acPodVent, rearHatchFrame, rearHatchLid, frontHatch);

      // 7. Detailed Rear Engine Deck (tinted upper rear glass, Flota Imbabura crimson/navy bands, vents & vertical LED tail clusters)
      const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.105, 0.016), GLASS_MAT);
      rearGlass.position.set(0, 0.325, -0.532);
      const rearCrimsonBand = new THREE.Mesh(new THREE.BoxGeometry(0.312, 0.054, 0.014), crimsonAccentMat);
      rearCrimsonBand.position.set(0, 0.232, -0.531);
      const rearEngineGrille = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.072, 0.016), darkTrimMat);
      rearEngineGrille.position.set(0, 0.145, -0.532);
      const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.324, 0.048, 0.042), whiteFiberglassMat);
      rearBumper.position.set(0, 0.085, -0.534);
      group.add(rearGlass, rearCrimsonBand, rearEngineGrille, rearBumper);

      const tailClusterGeo = new THREE.BoxGeometry(0.036, 0.095, 0.018);
      for (const sx of [-0.128, 0.128]) {
        const tl = new THREE.Mesh(tailClusterGeo, brakeLightsMat);
        tl.position.set(sx, 0.148, -0.535);
        group.add(tl);
      }
      // High-mount third LED brake light bar on rear roof spoiler
      const highBrake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.016), brakeLightsMat);
      highBrake.position.set(0, 0.405, -0.534);
      group.add(highBrake);

      // 8. 3 Heavy-Duty Coach Axles (6 Rotating Wheels: 1 Front Steer + 2 Rear Tandem Twin Axles!) + Dark Wheel Wells
      const coachAxleZ = [0.325, -0.215, -0.355];
      const wheelWellGeo = new THREE.BoxGeometry(0.038, 0.105, 0.125);
      for (const wz of coachAxleZ) {
        for (const side of [-1, 1]) {
          const well = new THREE.Mesh(wheelWellGeo, wheelArchMat);
          well.position.set(side * 0.148, 0.072, wz);
          group.add(well);

          const w = createWheelAssembly(side * 0.156, 0.056, wz);
          w.scale.set(1.24, 1.38, 1.38);
          wheels.push(w);
          group.add(w);
        }
      }

      const shadowMat = new THREE.MeshBasicMaterial({
        map: textures.contactShadowSoft,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      });
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.28), shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.008;
      group.add(shadow);
    } else {
      // --- STANDARD SANTO DOMINGO URBAN BUS (CIA. EJECUTRANS) ---
      const busBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.255, 0.265, 0.78),
        [busSideMat, busSideMat, busRoofMat, busUnderMat, busFrontMat, busRearMat],
      );
      busBody.position.y = 0.185;
      group.add(busBody);

      // Sleek dark aerodynamic upper front brow + 4 glowing amber roof clearance lights
      const frontBrow = new THREE.Mesh(
        new THREE.BoxGeometry(0.245, 0.032, 0.085),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.42 }),
      );
      frontBrow.position.set(0, 0.326, 0.335);
      frontBrow.rotation.x = 0.2;
      group.add(frontBrow);

      const markerGeo = new THREE.BoxGeometry(0.018, 0.012, 0.014);
      for (const mx of [-0.075, -0.025, 0.025, 0.075]) {
        const m = new THREE.Mesh(markerGeo, amberMarkerMat);
        m.position.set(mx, 0.344, 0.365);
        group.add(m);
      }

      // Iconic tall forward-arching twin side mirrors
      for (const side of [-1, 1]) {
        const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, 0.065), mirrorArmMat);
        armTop.position.set(side * 0.132, 0.295, 0.395);
        const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.068, 0.028), mirrorHousingMat);
        mirrorPod.position.set(side * 0.144, 0.255, 0.422);
        group.add(armTop, mirrorPod);
      }

      // Rear tinted window & roof A/C unit
      const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.09, 0.014), GLASS_MAT);
      rearGlass.position.set(0, 0.242, -0.392);
      const acPod = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.028, 0.2),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.2 }),
      );
      acPod.position.set(0, 0.328, -0.05);
      const rearStripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.045, 0.012),
        new THREE.MeshStandardMaterial({ color: 0x1a2d6d, roughness: 0.4 }),
      );
      rearStripe.position.set(0, 0.165, -0.392);
      group.add(rearGlass, acPod, rearStripe);

      // Lower silver-chrome front skirt bumper & dual bright LED headlights / brake taillights
      const bumper = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.036, 0.026),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.62 }),
      );
      bumper.position.set(0, 0.072, 0.392);
      group.add(bumper);

      const lightGeo = new THREE.BoxGeometry(0.048, 0.022, 0.014);
      for (const sx of [-0.088, 0.088]) {
        const hl = new THREE.Mesh(lightGeo, HEADLIGHT_MAT);
        hl.position.set(sx, 0.105, 0.392);
        const tl = new THREE.Mesh(lightGeo, brakeLightsMat);
        tl.position.set(sx, 0.115, -0.394);
        group.add(hl, tl);
      }

      // Heavy-duty Hino 500 bus tires with silver alloy hubs
      for (const [wx, wz] of [
        [-0.124, 0.235],
        [0.124, 0.235],
        [-0.124, -0.225],
        [0.124, -0.225],
      ]) {
        const w = createWheelAssembly(wx, 0.046, wz);
        w.scale.set(1.15, 1.2, 1.2);
        wheels.push(w);
        group.add(w);
      }

      const shadowMat = new THREE.MeshBasicMaterial({
        map: textures.contactShadowSoft,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.96), shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.008;
      group.add(shadow);
    }
  } else {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyHex,
      roughness: 0.3,
      metalness: 0.28,
      clearcoat: 0.78,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.85,
    });
    const hull = new THREE.Mesh(kind === 'suv' ? SHARED_SUV_GEO : SHARED_SEDAN_GEO, bodyMat);
    group.add(hull);

    const isSuv = kind === 'suv';
    const glassBox = new THREE.Mesh(
      new THREE.BoxGeometry(isSuv ? 0.185 : 0.172, isSuv ? 0.068 : 0.056, isSuv ? 0.25 : 0.18),
      GLASS_MAT,
    );
    glassBox.position.set(0, isSuv ? 0.155 : 0.136, isSuv ? -0.04 : -0.022);
    group.add(glassBox);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.032, 0.025), CHROME_MAT);
    frontBumper.position.set(0, 0.056, isSuv ? 0.245 : 0.225);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.032, 0.025), CHROME_MAT);
    rearBumper.position.set(0, 0.056, isSuv ? -0.245 : -0.225);
    group.add(frontBumper, rearBumper);

    const mirrorGeo = new THREE.BoxGeometry(0.026, 0.018, 0.02);
    const mL = new THREE.Mesh(mirrorGeo, bodyMat);
    mL.position.set(-0.112, 0.125, 0.06);
    const mR = new THREE.Mesh(mirrorGeo, bodyMat);
    mR.position.set(0.112, 0.125, 0.06);
    group.add(mL, mR);

    const hlGeo = new THREE.BoxGeometry(0.04, 0.022, 0.014);
    const fz = isSuv ? 0.248 : 0.228;
    const rz = isSuv ? -0.248 : -0.228;
    for (const sx of [-0.068, 0.068]) {
      const hl = new THREE.Mesh(hlGeo, HEADLIGHT_MAT);
      hl.position.set(sx, 0.088, fz);
      const tl = new THREE.Mesh(hlGeo, brakeLightsMat);
      tl.position.set(sx, 0.09, rz);
      group.add(hl, tl);
    }

    if (kind === 'taxi') {
      const taxiSign = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.028, 0.032),
        new THREE.MeshStandardMaterial({
          color: 0xfffbeb,
          emissive: 0xfde047,
          emissiveIntensity: 0.75,
          roughness: 0.25,
        }),
      );
      taxiSign.position.set(0, 0.194, -0.01);
      const taxiBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.212, 0.014, 0.26),
        new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 }),
      );
      taxiBand.position.set(0, 0.082, 0);
      group.add(taxiSign, taxiBand);
    }

    const wxOff = isSuv ? 0.104 : 0.098;
    const wzF = isSuv ? 0.145 : 0.135;
    const wzR = isSuv ? -0.145 : -0.135;
    for (const [wx, wz] of [
      [-wxOff, wzF],
      [wxOff, wzF],
      [-wxOff, wzR],
      [wxOff, wzR],
    ]) {
      const w = createWheelAssembly(wx, 0.042, wz);
      wheels.push(w);
      group.add(w);
    }

    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowSoft,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.62), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008;
    group.add(shadow);
  }

  return { group, wheels, brakeLightsMat, headlightBeamMat, headlightBeam };
}

// Realistic 7.5-head natural human anatomical proportions (no blocky/chibi cartoon silhouette)
const PED_HEAD_GEO = markSharedResource(new THREE.SphereGeometry(0.025, 16, 12));
const PED_NECK_GEO = markSharedResource(new THREE.CylinderGeometry(0.01, 0.012, 0.018, 8));
const PED_NOSE_GEO = markSharedResource(new THREE.ConeGeometry(0.0042, 0.009, 6));
PED_NOSE_GEO.rotateX(Math.PI / 2);
const PED_EAR_GEO = markSharedResource(new THREE.SphereGeometry(0.0052, 6, 6));
const PED_HAIR_SHORT_GEO = markSharedResource(
  new THREE.SphereGeometry(0.0268, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
);
const PED_HAIR_BOB_GEO = markSharedResource(
  new THREE.SphereGeometry(0.0285, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.72),
);
const PED_HAIR_LONG_BACK_GEO = markSharedResource(new THREE.CylinderGeometry(0.025, 0.021, 0.068, 10));
const PED_PONYTAIL_GEO = markSharedResource(new THREE.ConeGeometry(0.012, 0.048, 8));
const PED_CAP_VISOR_GEO = markSharedResource(new THREE.BoxGeometry(0.036, 0.0048, 0.026));

// Broad shoulders tapering cleanly to waist + distinct hips/pelvis
const PED_TORSO_GEO = markSharedResource(new THREE.CylinderGeometry(0.042, 0.033, 0.105, 12));
const PED_HIPS_GEO = markSharedResource(new THREE.CylinderGeometry(0.034, 0.036, 0.034, 10));
const PED_SHOULDER_CAP_GEO = markSharedResource(new THREE.SphereGeometry(0.016, 8, 8));
const PED_COLLAR_GEO = markSharedResource(new THREE.TorusGeometry(0.016, 0.004, 6, 12));
PED_COLLAR_GEO.rotateX(Math.PI / 2);
const PED_BELT_GEO = markSharedResource(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 10));

// Sculpted tapered thigh + lower leg trousers + realistic sneakers with rubber soles
const PED_THIGH_GEO = markSharedResource(new THREE.CylinderGeometry(0.0165, 0.0135, 0.066, 8));
const PED_SHIN_GEO = markSharedResource(new THREE.CylinderGeometry(0.013, 0.0105, 0.064, 8));
const PED_SHOE_GEO = markSharedResource(new THREE.BoxGeometry(0.021, 0.013, 0.042));
const PED_SHOE_SOLE_GEO = markSharedResource(new THREE.BoxGeometry(0.022, 0.0045, 0.044));

// Two-part arm: sleeve upper arm + bare skin forearm (or jacket cuff) + hand
const PED_UPPER_ARM_GEO = markSharedResource(new THREE.CylinderGeometry(0.0125, 0.0108, 0.048, 8));
const PED_FOREARM_GEO = markSharedResource(new THREE.CylinderGeometry(0.0102, 0.0085, 0.048, 8));
const PED_HAND_GEO = markSharedResource(new THREE.SphereGeometry(0.0092, 6, 6));

const PED_BACKPACK_GEO = markSharedResource(new THREE.BoxGeometry(0.056, 0.074, 0.03));
const UMBRELLA_CANOPY_GEO = markSharedResource(new THREE.ConeGeometry(0.125, 0.046, 10));
const UMBRELLA_STICK_GEO = markSharedResource(new THREE.CylinderGeometry(0.0042, 0.0042, 0.17, 5));
const PED_SHADOW_GEO = markSharedResource(new THREE.CircleGeometry(0.072, 12));
PED_SHADOW_GEO.rotateX(-Math.PI / 2);

const SHOE_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9, envMapIntensity: 0.2 }));
const SHOE_SOLE_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.92, envMapIntensity: 0.15 }));
const BELT_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.82, envMapIntensity: 0.2 }));
const COLLAR_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9, envMapIntensity: 0.18 }));
const HAIR_DARK_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.92, envMapIntensity: 0.18 }));
const HAIR_CHESTNUT_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.9, envMapIntensity: 0.2 }));
const CAP_BLUE_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.88, envMapIntensity: 0.2 }));
const UMBRELLA_STICK_MAT = markSharedResource(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.4 }));
const PED_BACKPACK_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, envMapIntensity: 0.18 }),
);

// Material pools for 54+ pedestrians: cuts ~270 unique materials down to ~22 shared GPU shader states
const pedShirtMatPool = new Map<number, THREE.MeshStandardMaterial>();
const pedPantsMatPool = new Map<number, THREE.MeshStandardMaterial>();
const pedSkinMatPool = new Map<number, THREE.MeshStandardMaterial>();
const pedUmbrellaMatPool = new Map<number, THREE.MeshStandardMaterial>();
const pedFaceMatPool = new WeakMap<THREE.Texture, THREE.MeshStandardMaterial>();

function getPooledShirtMat(hex: number): THREE.MeshStandardMaterial {
  let mat = pedShirtMatPool.get(hex);
  if (!mat) {
    mat = markSharedResource(
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.2 }),
    );
    pedShirtMatPool.set(hex, mat);
  }
  return mat;
}

function getPooledPantsMat(hex: number): THREE.MeshStandardMaterial {
  let mat = pedPantsMatPool.get(hex);
  if (!mat) {
    mat = markSharedResource(
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.18 }),
    );
    pedPantsMatPool.set(hex, mat);
  }
  return mat;
}

function getPooledSkinMat(hex: number): THREE.MeshStandardMaterial {
  let mat = pedSkinMatPool.get(hex);
  if (!mat) {
    mat = markSharedResource(
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.22 }),
    );
    pedSkinMatPool.set(hex, mat);
  }
  return mat;
}

function getPooledUmbrellaMat(hex: number): THREE.MeshStandardMaterial {
  let mat = pedUmbrellaMatPool.get(hex);
  if (!mat) {
    mat = markSharedResource(
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.72,
        metalness: 0.02,
        envMapIntensity: 0.3,
        side: THREE.DoubleSide,
      }),
    );
    pedUmbrellaMatPool.set(hex, mat);
  }
  return mat;
}

function getPooledFaceMat(faceTexture: THREE.CanvasTexture): THREE.MeshStandardMaterial {
  let mat = pedFaceMatPool.get(faceTexture);
  if (!mat) {
    mat = markSharedResource(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: faceTexture,
        roughness: 0.76,
        metalness: 0.0,
        envMapIntensity: 0.22,
      }),
    );
    pedFaceMatPool.set(faceTexture, mat);
  }
  return mat;
}

const PED_SPLASH_RING_GEO = markSharedResource(
  new THREE.RingGeometry(0.055, 0.145, 16).rotateX(-Math.PI / 2),
);
const PED_SPLASH_MAT = markSharedResource(
  new THREE.MeshBasicMaterial({
    color: 0xe6dcc8,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
);

/**
 * Builds a naturally proportioned (~7.5 heads tall) articulated 3D Santo Domingo citizen
 * with broad shoulders, tapered torso/hips, sleeves + skin forearms, sculpted thighs/shins/sneakers,
 * oval head with facial features, varied hairstyles, and automatic rain umbrella.
 */
export function createRealisticPedestrianRig(opts: {
  shirtHex: number;
  pantsHex: number;
  skinHex: number;
  umbrellaHex: number;
  hasBackpack: boolean;
  faceTexture: THREE.CanvasTexture;
  hairStyle: 0 | 1 | 2 | 3;
}): PedestrianRig {
  const group = new THREE.Group();

  const shirtMat = getPooledShirtMat(opts.shirtHex);
  const pantsMat = getPooledPantsMat(opts.pantsHex);
  const skinMat = getPooledSkinMat(opts.skinHex);
  const faceMat = getPooledFaceMat(opts.faceTexture);

  // Sculpted upper torso (wider shoulders -> tapered waist) + hips + collar + belt
  const torso = new THREE.Mesh(PED_TORSO_GEO, shirtMat);
  torso.position.y = 0.205;
  torso.scale.set(1.06, 1.0, 0.72);
  const hips = new THREE.Mesh(PED_HIPS_GEO, pantsMat);
  hips.position.y = 0.142;
  hips.scale.set(1.02, 1.0, 0.74);
  const shoulderL = new THREE.Mesh(PED_SHOULDER_CAP_GEO, shirtMat);
  shoulderL.position.set(-0.043, 0.244, 0);
  const shoulderR = new THREE.Mesh(PED_SHOULDER_CAP_GEO, shirtMat);
  shoulderR.position.set(0.043, 0.244, 0);
  const collar = new THREE.Mesh(PED_COLLAR_GEO, COLLAR_MAT);
  collar.position.y = 0.258;
  const belt = new THREE.Mesh(PED_BELT_GEO, BELT_MAT);
  belt.position.y = 0.155;
  belt.scale.set(1.03, 1.0, 0.74);
  group.add(torso, hips, shoulderL, shoulderR, collar, belt);

  // Naturally proportioned neck & oval head (rotated -PI/2 around Y so Canvas u=0.5 face points straight along +Z!)
  const neck = new THREE.Mesh(PED_NECK_GEO, skinMat);
  neck.position.y = 0.266;

  const head = new THREE.Mesh(PED_HEAD_GEO, faceMat);
  head.position.y = 0.296;
  head.scale.set(0.9, 1.12, 0.96);
  head.rotation.y = -Math.PI / 2;

  // Sculpted 3D nose & ears catching natural directional sunlight
  const nose = new THREE.Mesh(PED_NOSE_GEO, skinMat);
  nose.position.set(0, 0.294, 0.025);
  const earL = new THREE.Mesh(PED_EAR_GEO, skinMat);
  earL.position.set(-0.023, 0.295, 0);
  const earR = new THREE.Mesh(PED_EAR_GEO, skinMat);
  earR.position.set(0.023, 0.295, 0);
  group.add(neck, head, nose, earL, earR);

  // Varied realistic 3D hairstyles (short crop, flowing shoulder hair, high ponytail, cap)
  const hairMat = opts.hairStyle === 2 ? HAIR_CHESTNUT_MAT : HAIR_DARK_MAT;
  if (opts.hairStyle === 0) {
    const hair = new THREE.Mesh(PED_HAIR_SHORT_GEO, hairMat);
    hair.position.set(0, 0.301, -0.004);
    hair.scale.set(0.92, 1.08, 0.98);
    hair.rotation.x = -0.18;
    group.add(hair);
  } else if (opts.hairStyle === 1) {
    const hair = new THREE.Mesh(PED_HAIR_BOB_GEO, hairMat);
    hair.position.set(0, 0.299, -0.006);
    hair.scale.set(0.95, 1.08, 1.0);
    hair.rotation.x = -0.24;
    const longBack = new THREE.Mesh(PED_HAIR_LONG_BACK_GEO, hairMat);
    longBack.position.set(0, 0.266, -0.015);
    longBack.scale.set(0.95, 1.0, 0.55);
    group.add(hair, longBack);
  } else if (opts.hairStyle === 2) {
    const hair = new THREE.Mesh(PED_HAIR_SHORT_GEO, hairMat);
    hair.position.set(0, 0.301, -0.004);
    hair.scale.set(0.93, 1.08, 0.98);
    hair.rotation.x = -0.2;
    const pony = new THREE.Mesh(PED_PONYTAIL_GEO, hairMat);
    pony.position.set(0, 0.286, -0.032);
    pony.rotation.x = 0.55;
    group.add(hair, pony);
  } else {
    const capDome = new THREE.Mesh(PED_HAIR_SHORT_GEO, CAP_BLUE_MAT);
    capDome.position.set(0, 0.304, -0.002);
    capDome.scale.set(0.94, 1.05, 1.0);
    const visor = new THREE.Mesh(PED_CAP_VISOR_GEO, CAP_BLUE_MAT);
    visor.position.set(0, 0.309, 0.025);
    visor.rotation.x = 0.12;
    group.add(capDome, visor);
  }

  if (opts.hasBackpack) {
    const pack = new THREE.Mesh(PED_BACKPACK_GEO, PED_BACKPACK_MAT);
    pack.position.set(0, 0.208, -0.04);
    group.add(pack);
  }

  const makeLeg = (xOff: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.132, 0);
    const thigh = new THREE.Mesh(PED_THIGH_GEO, pantsMat);
    thigh.position.y = -0.034;
    const shin = new THREE.Mesh(PED_SHIN_GEO, pantsMat);
    shin.position.set(0, -0.095, -0.002);
    const shoe = new THREE.Mesh(PED_SHOE_GEO, SHOE_MAT);
    shoe.position.set(0, -0.125, 0.009);
    const sole = new THREE.Mesh(PED_SHOE_SOLE_GEO, SHOE_SOLE_MAT);
    sole.position.set(0, -0.131, 0.009);
    pivot.add(thigh, shin, shoe, sole);
    return pivot;
  };
  const leftLeg = makeLeg(-0.02);
  const rightLeg = makeLeg(0.02);
  group.add(leftLeg, rightLeg);

  const isLongSleeve = opts.hairStyle === 3 || opts.hasBackpack;
  const makeArm = (xOff: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.242, 0);
    const upperArm = new THREE.Mesh(PED_UPPER_ARM_GEO, shirtMat);
    upperArm.position.y = -0.025;
    const forearm = new THREE.Mesh(PED_FOREARM_GEO, isLongSleeve ? shirtMat : skinMat);
    forearm.position.set(0, -0.068, 0.003);
    const hand = new THREE.Mesh(PED_HAND_GEO, skinMat);
    hand.position.set(0, -0.096, 0.004);
    pivot.add(upperArm, forearm, hand);
    return pivot;
  };
  const leftArm = makeArm(-0.048);
  const rightArm = makeArm(0.048);
  group.add(leftArm, rightArm);

  const umbrella = new THREE.Group();
  umbrella.position.set(0.036, 0.305, 0.012);
  umbrella.rotation.z = -0.08;
  const stick = new THREE.Mesh(UMBRELLA_STICK_GEO, UMBRELLA_STICK_MAT);
  stick.position.y = 0.02;
  const canopy = new THREE.Mesh(UMBRELLA_CANOPY_GEO, getPooledUmbrellaMat(opts.umbrellaHex));
  canopy.position.y = 0.105;
  umbrella.add(stick, canopy);
  umbrella.visible = false;
  group.add(umbrella);

  const shadow = new THREE.Mesh(PED_SHADOW_GEO, CONTACT_SHADOW_MAT);
  shadow.position.y = 0.005;
  group.add(shadow);

  const splashRing = new THREE.Mesh(PED_SPLASH_RING_GEO, PED_SPLASH_MAT);
  splashRing.position.y = 0.175;
  splashRing.visible = false;
  group.add(splashRing);

  return { group, leftLeg, rightLeg, leftArm, rightArm, umbrella, shadow, splashRing };
}

/**
 * Builds a realistically scaled Ecuadorian street vendor (vendedor ambulante):
 * wheeled carretilla cart (helados, frutas, or snacks), colorful striped market parasol umbrella,
 * and an articulated vendor NPC wearing an apron, cap, and painted facial features.
 */
export function buildStreetVendorGroup(opts: {
  variant: 'helados' | 'frutas' | 'snacks';
  faceTexture: THREE.CanvasTexture;
  parasolTexture: THREE.CanvasTexture;
}): THREE.Group {
  const group = new THREE.Group();

  const cartBodyHex =
    opts.variant === 'helados' ? 0x0284c7 : opts.variant === 'frutas' ? 0x92400e : 0xdc2626;
  const cartTrimHex =
    opts.variant === 'helados' ? 0xf8fafc : opts.variant === 'frutas' ? 0xd97706 : 0xfacc15;
  const apronHex =
    opts.variant === 'helados' ? 0xf8fafc : opts.variant === 'frutas' ? 0x15803d : 0xf59e0b;

  const cartMat = new THREE.MeshStandardMaterial({ color: cartBodyHex, roughness: 0.55, metalness: 0.12 });
  const trimMat = new THREE.MeshStandardMaterial({ color: cartTrimHex, roughness: 0.45, metalness: 0.1 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.65 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  const parasolMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: opts.parasolTexture,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });

  // Wheeled vendor cart (carretilla) proportioned to human scale (~0.11 tall)
  const cartGroup = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.072, 0.095), cartMat);
  body.position.set(0, 0.068, 0);
  const topCounter = new THREE.Mesh(new THREE.BoxGeometry(0.158, 0.014, 0.106), trimMat);
  topCounter.position.set(0, 0.108, 0);
  cartGroup.add(body, topCounter);

  // Two wheels + metal kickstand + push handle bar
  const wheelGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.014, 12);
  wheelGeo.rotateX(Math.PI / 2);
  for (const wz of [-0.052, 0.052]) {
    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.position.set(-0.028, 0.028, wz);
    cartGroup.add(wheel);
  }
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.042, 6), metalMat);
  leg.position.set(0.052, 0.021, 0);
  const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.007, 0.007), metalMat);
  handleL.position.set(0.095, 0.092, -0.036);
  const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.007, 0.007), metalMat);
  handleR.position.set(0.095, 0.092, 0.036);
  const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.08), metalMat);
  handleBar.position.set(0.12, 0.092, 0);
  cartGroup.add(leg, handleL, handleR, handleBar);

  // Merchandise display atop the cart
  if (opts.variant === 'frutas') {
    const fruitColors = [0xfacc15, 0xf97316, 0x22c55e, 0xef4444];
    const fruitGeo = new THREE.SphereGeometry(0.014, 7, 6);
    for (let f = 0; f < 6; f++) {
      const fx = -0.045 + (f % 3) * 0.042;
      const fz = f < 3 ? -0.022 : 0.022;
      const fruit = new THREE.Mesh(
        fruitGeo,
        new THREE.MeshStandardMaterial({ color: fruitColors[f % fruitColors.length], roughness: 0.6 }),
      );
      fruit.position.set(fx, 0.126, fz);
      cartGroup.add(fruit);
    }
  } else if (opts.variant === 'helados') {
    const coolerLid = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.075), trimMat);
    coolerLid.position.set(-0.01, 0.124, 0);
    cartGroup.add(coolerLid);
  } else {
    // Glass display case for street snacks/empanadas
    const glassCase = new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.044, 0.075),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        roughness: 0.15,
        transparent: true,
        opacity: 0.62,
      }),
    );
    glassCase.position.set(-0.01, 0.136, 0);
    cartGroup.add(glassCase);
  }

  // Tall umbrella pole + colorful striped market parasol canopy
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.24, 6), metalMat);
  pole.position.set(-0.015, 0.14, -0.025);
  const parasol = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.062, 12), parasolMat);
  parasol.position.set(-0.015, 0.245, -0.025);
  cartGroup.add(pole, parasol);

  // Soft contact shadow under cart
  const cartShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.13, 12),
    CONTACT_SHADOW_MAT,
  );
  cartShadow.rotation.x = -Math.PI / 2;
  cartShadow.position.set(0, 0.005, 0);
  cartGroup.add(cartShadow);

  group.add(cartGroup);

  // Articulated street vendor NPC standing beside push handles (scale 0.45 matching all citizens)
  const vendorRig = createRealisticPedestrianRig({
    shirtHex: opts.variant === 'helados' ? 0x0ea5e9 : opts.variant === 'frutas' ? 0xf59e0b : 0xef4444,
    pantsHex: 0x1e293b,
    skinHex: 0xc6865c,
    umbrellaHex: 0x0284c7,
    hasBackpack: false,
    faceTexture: opts.faceTexture,
    hairStyle: 3,
  });
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(0.074, 0.098, 0.012),
    new THREE.MeshStandardMaterial({ color: apronHex, roughness: 0.8 }),
  );
  apron.position.set(0, 0.135, 0.044);
  vendorRig.group.add(apron);
  vendorRig.rightArm.rotation.x = -0.45;
  vendorRig.leftArm.rotation.x = -0.42;
  vendorRig.group.scale.setScalar(0.45);
  vendorRig.group.position.set(0.155, 0, 0.01);
  vendorRig.group.rotation.y = -Math.PI * 0.42;
  group.add(vendorRig.group);

  return group;
}

/**
 * Builds an authentic Parque Zaracay / Plaza Cívica folding canvas canopy tent (carpa plegable)
 * in royal blue, white, or red with a metallic shaved-ice ("GRANIZADOS") cart, translucent ice block,
 * colorful syrup bottles, "GRANIZADOS" front valence banner, and an articulated vendor NPC.
 */
export function buildGranizadoTentStandGroup(opts: {
  tentHex: number;
  faceTexture: THREE.CanvasTexture;
  bannerTexture: THREE.CanvasTexture;
}): THREE.Group {
  const group = new THREE.Group();

  const tentMat = new THREE.MeshStandardMaterial({
    color: opts.tentHex,
    roughness: 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.7,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: opts.bannerTexture,
    roughness: 0.45,
  });
  const cartSteelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.32,
    metalness: 0.68,
  });
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.84,
  });

  // 4 slender folding-tent steel corner poles + foot plates (footprint ~0.34 x 0.30, height ~0.27)
  const halfW = 0.165;
  const halfD = 0.145;
  const eaveY = 0.215;
  const legGeo = new THREE.CylinderGeometry(0.0055, 0.006, eaveY, 6);
  for (const sx of [-halfW, halfW]) {
    for (const sz of [-halfD, halfD]) {
      const leg = new THREE.Mesh(legGeo, frameMat);
      leg.position.set(sx, eaveY * 0.5, sz);
      group.add(leg);
    }
  }

  // Pyramidal canvas canopy roof (4-sided cone rotated 45 deg to align squarely with poles)
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.245, 0.092, 4), tentMat);
  canopy.rotation.y = Math.PI / 4;
  canopy.position.y = eaveY + 0.045;
  group.add(canopy);

  // Side canvas valence aprons + crisp "GRANIZADOS" banner along front (+Z) & back (-Z) eaves
  const valenceSideGeo = new THREE.BoxGeometry(0.006, 0.036, halfD * 2.04);
  for (const sx of [-halfW, halfW]) {
    const sideApron = new THREE.Mesh(valenceSideGeo, tentMat);
    sideApron.position.set(sx, eaveY - 0.015, 0);
    group.add(sideApron);
  }
  const frontBanner = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2.04, 0.044, 0.008), bannerMat);
  frontBanner.position.set(0, eaveY - 0.016, halfD);
  const backApron = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2.04, 0.036, 0.006), tentMat);
  backApron.position.set(0, eaveY - 0.015, -halfD);
  group.add(frontBanner, backApron);

  // Metallic Granizados wheeled cart centered under the tent
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.075, 0.092), cartSteelMat);
  cartBody.position.set(-0.02, 0.068, 0.03);
  const cartStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.164, 0.02, 0.095),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 }),
  );
  cartStripe.position.set(-0.02, 0.068, 0.03);
  const cartGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.135, 0.048, 0.074),
    new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      roughness: 0.12,
      transparent: true,
      opacity: 0.58,
    }),
  );
  cartGlass.position.set(-0.02, 0.128, 0.03);
  // Translucent shaved-ice block inside glass vitrine
  const iceBlock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.034, 0.042), iceMat);
  iceBlock.position.set(-0.048, 0.122, 0.03);
  group.add(cartBody, cartStripe, cartGlass, iceBlock);

  // 4 vibrant Ecuadorian granizado syrup bottles (mora, menta, maracuyá, chicle) atop counter
  const syrupColors = [0xdc2626, 0x16a34a, 0xfacc15, 0x0ea5e9];
  const bottleGeo = new THREE.CylinderGeometry(0.007, 0.0085, 0.032, 7);
  for (let b = 0; b < syrupColors.length; b++) {
    const bottle = new THREE.Mesh(
      bottleGeo,
      new THREE.MeshStandardMaterial({ color: syrupColors[b], roughness: 0.25 }),
    );
    bottle.position.set(0.005 + b * 0.017, 0.122, 0.032);
    group.add(bottle);
  }

  // Two cart wheels
  const wheelGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.012, 10);
  wheelGeo.rotateX(Math.PI / 2);
  for (const wz of [-0.018, 0.078]) {
    const wheel = new THREE.Mesh(wheelGeo, TIRE_MAT);
    wheel.position.set(-0.055, 0.026, wz);
    group.add(wheel);
  }

  // Articulated granizado vendor NPC standing behind the cart facing customers (+Z)
  const vendor = createRealisticPedestrianRig({
    shirtHex: 0xf8fafc,
    pantsHex: 0x1e293b,
    skinHex: 0xd9a077,
    umbrellaHex: 0x0284c7,
    hasBackpack: false,
    faceTexture: opts.faceTexture,
    hairStyle: 1,
  });
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(0.076, 0.1, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.78 }),
  );
  apron.position.set(0, 0.136, 0.044);
  vendor.group.add(apron);
  vendor.leftArm.rotation.x = -0.38;
  vendor.rightArm.rotation.x = -0.52;
  vendor.group.scale.setScalar(0.45);
  vendor.group.position.set(0.03, 0, -0.055);
  group.add(vendor.group);

  // Ground shadow under tent
  const tentShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.34), CONTACT_SHADOW_MAT);
  tentShadow.rotation.x = -Math.PI / 2;
  tentShadow.position.y = 0.006;
  group.add(tentShadow);

  return group;
}

/**
 * Builds a realistically scaled (0.45) seated/resting urban park-bench character
 * with painted facial features, hooded sweatshirt/jacket, slouched seated posture,
 * and optional worn backpack or folded bundle resting beside them.
 */
export function buildSeatedUrbanCharacterGroup(opts: {
  hoodieHex: number;
  pantsHex: number;
  skinHex: number;
  faceTexture: THREE.CanvasTexture;
  hasBundle: boolean;
}): THREE.Group {
  const group = new THREE.Group();
  const rigRoot = new THREE.Group();

  const hoodieMat = new THREE.MeshStandardMaterial({ color: opts.hoodieHex, roughness: 0.9 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pantsHex, roughness: 0.92 });
  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinHex, roughness: 0.72 });
  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: opts.faceTexture,
    roughness: 0.68,
  });

  // Slightly hunched/slouched seated torso & hoodie hood collar
  const torso = new THREE.Mesh(PED_TORSO_GEO, hoodieMat);
  torso.position.set(0, 0.115, 0.008);
  torso.rotation.x = 0.24;

  const hoodCowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.044, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68),
    hoodieMat,
  );
  hoodCowl.position.set(0, 0.204, 0.016);
  hoodCowl.rotation.x = -0.35;

  const neck = new THREE.Mesh(PED_NECK_GEO, skinMat);
  neck.position.set(0, 0.174, 0.022);

  const head = new THREE.Mesh(PED_HEAD_GEO, faceMat);
  head.position.set(0, 0.206, 0.026);
  head.scale.set(0.95, 1.08, 0.96);
  head.rotation.y = -Math.PI / 2;
  head.rotation.z = 0.16; // head slightly tilted forward resting

  const nose = new THREE.Mesh(PED_NOSE_GEO, skinMat);
  nose.position.set(0, 0.201, 0.052);

  rigRoot.add(torso, hoodCowl, neck, head, nose);

  // Seated thighs extending forward + shins hanging down with shoes
  const thighGeo = new THREE.CapsuleGeometry(0.015, 0.058, 4, 6);
  const shinGeo = new THREE.CapsuleGeometry(0.013, 0.056, 4, 6);
  for (const xOff of [-0.024, 0.024]) {
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(xOff, 0.068, 0.044);

    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.position.set(xOff, 0.036, 0.082);

    const shoe = new THREE.Mesh(PED_SHOE_GEO, SHOE_MAT);
    shoe.position.set(xOff, 0.008, 0.094);

    rigRoot.add(thigh, shin, shoe);
  }

  // Arms resting forward onto knees (sleeved upper arm + forearm + hand)
  for (const xOff of [-0.044, 0.044]) {
    const upperArm = new THREE.Mesh(PED_UPPER_ARM_GEO, hoodieMat);
    upperArm.position.set(xOff, 0.132, 0.026);
    upperArm.rotation.x = -0.58;
    const forearm = new THREE.Mesh(PED_FOREARM_GEO, hoodieMat);
    forearm.position.set(xOff * 0.88, 0.102, 0.054);
    forearm.rotation.x = -0.95;
    const hand = new THREE.Mesh(PED_HAND_GEO, skinMat);
    hand.position.set(xOff * 0.8, 0.086, 0.072);
    rigRoot.add(upperArm, forearm, hand);
  }

  // Optional worn backpack & folded cardboard/blanket bundle resting beside feet
  if (opts.hasBundle) {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.082, 0.048),
      new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.92 }),
    );
    bag.position.set(0.082, 0.041, 0.03);
    bag.rotation.y = 0.28;
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.095, 8),
      new THREE.MeshStandardMaterial({ color: 0x785a3c, roughness: 0.92 }),
    );
    roll.rotation.z = Math.PI / 2;
    roll.position.set(-0.075, 0.018, 0.052);
    rigRoot.add(bag, roll);
  }

  rigRoot.scale.setScalar(0.45);
  group.add(rigRoot);
  return group;
}

/**
 * Realistic multi-frond Tropical Royal Palm Tree with gracefully arched drooping fronds
 */
export function buildTropicalPalmGroup(heightScale = 1.0): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7b6b5d, roughness: 0.92 });
  const crownshaftMat = new THREE.MeshStandardMaterial({ color: 0x2f5e34, roughness: 0.78 });
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x22543d,
    roughness: 0.76,
    side: THREE.DoubleSide,
  });

  const segCount = 5;
  let curY = 0;
  let curX = 0;
  for (let i = 0; i < segCount; i++) {
    const h = 0.16 * heightScale;
    const rBot = (0.036 - i * 0.004) * heightScale;
    const rTop = (0.031 - i * 0.004) * heightScale;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 7), trunkMat);
    seg.position.set(curX, curY + h * 0.5, 0);
    seg.rotation.z = -0.025 * i;
    group.add(seg);
    curY += h * 0.95;
    curX += 0.006 * i * heightScale;
  }

  // Smooth green crownshaft at top of Royal Palm trunk
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022 * heightScale, 0.025 * heightScale, 0.11 * heightScale, 7),
    crownshaftMat,
  );
  shaft.position.set(curX, curY + 0.04 * heightScale, 0);
  group.add(shaft);
  curY += 0.08 * heightScale;

  // 11 gracefully arched multi-segment drooping palm fronds
  for (let f = 0; f < 11; f++) {
    const angle = (f / 11) * Math.PI * 2 + (f % 2) * 0.15;
    const lift = f % 2 === 0 ? 0.14 : -0.08;
    const frondPivot = new THREE.Group();
    frondPivot.position.set(curX, curY, 0);
    frondPivot.rotation.y = angle;

    // 3 curved segments per frond forming a natural tropical arch
    let sx = 0;
    let sy = 0;
    for (let s = 0; s < 3; s++) {
      const segLen = (0.14 - s * 0.015) * heightScale;
      const segW = (0.055 - s * 0.014) * heightScale;
      const pitch = lift - s * 0.48;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, 0.008 * heightScale, segW),
        frondMat,
      );
      blade.rotation.z = pitch;
      blade.position.set(
        sx + Math.cos(pitch) * segLen * 0.5,
        sy + Math.sin(pitch) * segLen * 0.5,
        0,
      );
      frondPivot.add(blade);
      sx += Math.cos(pitch) * segLen * 0.92;
      sy += Math.sin(pitch) * segLen * 0.92;
    }
    group.add(frondPivot);
  }
  return group;
}

/**
 * Organic multi-branch broad-canopy tropical shade tree matching Parque Zaracay photography
 * Built with fissured bark trunks/boughs + GTA V-style alpha-cutout leafy branch cards (zero smooth sphere blobs!)
 */
function buildBroadParkTree(
  scale = 1.0,
  darkVariant = false,
  textures?: ZaracayTextureBundle,
): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: textures ? 0xffffff : 0x4d382a,
    map: textures?.treeBark ?? null,
    bumpMap: textures?.treeBarkBump ?? null,
    bumpScale: 0.022,
    roughness: 0.92,
  });

  const makeLeafMat = (hex: number) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      map: textures?.foliageCanopyAlpha ?? null,
      alphaTest: textures ? 0.42 : 0,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.02,
    });

  const leafMatA = makeLeafMat(darkVariant ? 0x98bf92 : 0xb5d6a6);
  const leafMatB = makeLeafMat(darkVariant ? 0xb4d4a8 : 0xd2ebb8);
  const leafMatC = makeLeafMat(darkVariant ? 0xcce0b8 : 0xe5f5c6);

  // Main trunk with flared buttress root collar + 4 diverging upper limbs
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024 * scale, 0.048 * scale, 0.36 * scale, 7),
    trunkMat,
  );
  trunk.position.y = 0.18 * scale;
  tree.add(trunk);

  for (let b = 0; b < 4; b++) {
    const ba = (b / 4) * Math.PI * 2 + 0.35;
    const branch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011 * scale, 0.021 * scale, 0.25 * scale, 6),
      trunkMat,
    );
    branch.position.set(Math.cos(ba) * 0.08 * scale, 0.36 * scale, Math.sin(ba) * 0.08 * scale);
    branch.rotation.z = -Math.cos(ba) * 0.56;
    branch.rotation.x = Math.sin(ba) * 0.56;
    tree.add(branch);
  }

  // 11 layered multi-card leafy foliage clusters forming a natural airy tropical shade crown
  const clusters: Array<[number, number, number, number, number, number]> = [
    [0, 0.47, 0, 1.08, 0.82, 0],
    [-0.17, 0.43, 0.11, 0.88, 0.74, 1],
    [0.18, 0.44, -0.09, 0.92, 0.76, 1],
    [0.14, 0.41, 0.16, 0.84, 0.72, 0],
    [-0.15, 0.42, -0.15, 0.86, 0.72, 0],
    [-0.25, 0.39, -0.02, 0.74, 0.66, 2],
    [0.24, 0.4, 0.05, 0.74, 0.66, 2],
    [0.02, 0.41, 0.24, 0.76, 0.68, 1],
    [-0.03, 0.42, -0.23, 0.76, 0.68, 1],
    [0.08, 0.54, 0.05, 0.82, 0.72, 2],
    [-0.08, 0.56, -0.04, 0.78, 0.7, 2],
  ];
  const mats = [leafMatA, leafMatB, leafMatC];
  for (let i = 0; i < clusters.length; i++) {
    const [px, py, pz, rXZ, rY, mIdx] = clusters[i];
    const cluster = new THREE.Mesh(SHARED_LEAFY_CLUSTER_GEO, mats[mIdx]);
    cluster.position.set(px * scale, py * scale, pz * scale);
    cluster.rotation.set((i % 3) * 0.12 - 0.1, i * 1.15, (i % 2) * 0.1 - 0.05);
    cluster.scale.set(rXZ * scale, rY * scale, rXZ * scale * 0.96);
    tree.add(cluster);
  }
  return tree;
}

/**
 * High-fidelity Santo Domingo Río Pove vehicular bridges matching real architectural specs:
 * - 'toachi' (Puente Av. Río Toachi): single clear span on post-tensioned longitudinal concrete girders
 *   (ZERO mid-channel piers blocking flood flow!), reinforced concrete abutments + grey stone gabion wing walls,
 *   yellow-and-black painted safety curbs, GAD Municipal yellow & lead-grey double tubular metal railings,
 *   and galvanized LED streetlamps along both sidewalks.
 * - 'calazacon' (Puente Av. Abraham Calazacón): wider 4-lane arterial box-girder viaduct with raised central
 *   median (parterre) + double-arm central LED lighting masts, yellow-and-black curbs, yellow/lead-grey rails,
 *   and heavy concrete wing abutments.
 */
export function buildDetailedBridgeGroup(
  span: BridgeDeckSpan,
  textures: ZaracayTextureBundle,
  variant: 'toachi' | 'calazacon' | 'galapagos' = 'toachi',
): THREE.Group {
  const group = new THREE.Group();
  const isCalazacon = variant === 'calazacon';
  const isGalapagos = variant === 'galapagos';
  const roadW = span.roadHalfWidth * 2;
  const walkW = Math.max(0.16, span.totalHalfWidth - span.roadHalfWidth);
  const deckSlopedLen = span.slopedLength;
  const edgeX = roadW * 0.5 + walkW * 0.5;
  const railX = roadW * 0.5 + walkW - 0.028;
  const slopeTan = Math.tan(span.pitchRad);
  const deckYAtLocalZ = (lz: number) => -lz * slopeTan;

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bridgeAsphalt,
    roughness: 0.86,
    metalness: 0.05,
  });
  const walkPaverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.terracottaPaver,
    roughness: 0.88,
    metalness: 0.02,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xcbd0d6,
    map: textures.concreteWeathered,
    roughness: 0.9,
    metalness: 0.03,
  });
  const concreteDarkMat = new THREE.MeshStandardMaterial({
    color: 0x8f969e,
    map: textures.concreteWeathered,
    roughness: 0.94,
    metalness: 0.03,
  });
  const culvertShadowMat = new THREE.MeshStandardMaterial({
    color: 0x161a1d,
    roughness: 0.96,
    metalness: 0.02,
  });
  const jointSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.48,
    metalness: 0.68,
  });
  // Authentic Santo Domingo solid municipal painted yellow street curbs (matching every Street View photo!)
  const curbYellowMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.72,
    metalness: 0.04,
  });
  // Authentic 4-bar galvanized silver-steel tubular bridge railings (exact match to 832 Galápagos photos!)
  const galvRailMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.36,
    metalness: 0.72,
  });
  const galvPostMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.42,
    metalness: 0.68,
  });
  const bollardDarkMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.64,
    metalness: 0.32,
  });
  const concretePoleMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    map: textures.concreteWeathered,
    roughness: 0.92,
  });
  const gabionMat = new THREE.MeshStandardMaterial({
    color: 0xbec2c6,
    map: textures.riverbedStone,
    roughness: 0.94,
    metalness: 0.06,
  });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // Sub-group aligned precisely with the graded bridge slope (top of asphalt sits at local y = 0!)
  const deckGroup = new THREE.Group();
  deckGroup.rotation.x = span.pitchRad;
  group.add(deckGroup);

  // 1. Main asphalt roadway deck slab (top surface flush at y = 0, seamless with street elevation!)
  const deckThickness = isGalapagos ? 0.16 : 0.13;
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(roadW, deckThickness, deckSlopedLen + 0.04),
    deckMat,
  );
  deck.position.y = -deckThickness * 0.5;
  deck.receiveShadow = true;
  deckGroup.add(deck);

  // Metallic expansion joint plates (juntas de dilatación) at both abutment thresholds
  const jointGeo = new THREE.BoxGeometry(roadW + walkW * 1.9, 0.018, 0.055);
  for (const zSign of [-1, 1]) {
    const joint = new THREE.Mesh(jointGeo, jointSteelMat);
    joint.position.set(0, -0.002, zSign * (deckSlopedLen * 0.5));
    deckGroup.add(joint);
  }

  // 2. Underside structural system:
  //    - 'galapagos': authentic Santo Domingo concrete box-culvert (cajón de hormigón) with weathered headwall & dark recessed culvert tunnel
  //    - 'toachi' / 'calazacon': post-tensioned longitudinal concrete girders + concrete fascia beam
  if (isGalapagos) {
    const totalW = roadW + walkW * 2.02;
    // Concrete box-culvert top headwall / lintel fascia visible from Río Pove canal (exact match to photo 1!)
    const headwallH = 0.26;
    const headwallGeo = new THREE.BoxGeometry(0.11, headwallH, deckSlopedLen * 0.98);
    for (const xSign of [-1, 1]) {
      const headwall = new THREE.Mesh(headwallGeo, concreteDarkMat);
      headwall.position.set(xSign * (totalW * 0.5 - 0.05), -headwallH * 0.5 - 0.02, 0);
      deckGroup.add(headwall);
    }
    // Concrete culvert roof slab + dark recessed tunnel ceiling over the murky Río Pove channel
    const culvertSlab = new THREE.Mesh(
      new THREE.BoxGeometry(totalW - 0.14, 0.14, deckSlopedLen * 0.94),
      concreteDarkMat,
    );
    culvertSlab.position.set(0, -deckThickness - 0.07, 0);
    const culvertRecess = new THREE.Mesh(
      new THREE.BoxGeometry(totalW - 0.18, 0.06, deckSlopedLen * 0.62),
      culvertShadowMat,
    );
    culvertRecess.position.set(0, -deckThickness - 0.16, 0);
    deckGroup.add(culvertSlab, culvertRecess);
  } else {
    const girderCount = isCalazacon ? 4 : 3;
    const girderGeo = new THREE.BoxGeometry(isCalazacon ? 0.15 : 0.12, 0.22, deckSlopedLen * 0.96);
    for (let g = 0; g < girderCount; g++) {
      const frac = g / (girderCount - 1) - 0.5;
      const girder = new THREE.Mesh(girderGeo, concreteDarkMat);
      girder.position.set(frac * (roadW * 0.74), -deckThickness - 0.1, 0);
      deckGroup.add(girder);
    }
    const diaphragmGeo = new THREE.BoxGeometry(roadW + walkW * 1.5, 0.15, 0.09);
    for (const dz of [-deckSlopedLen * 0.3, 0, deckSlopedLen * 0.3]) {
      const diag = new THREE.Mesh(diaphragmGeo, concreteDarkMat);
      diag.position.set(0, -deckThickness - 0.075, dz);
      deckGroup.add(diag);
    }
  }

  // 3. Raised terracotta-adoquín pedestrian sidewalks + solid yellow municipal curbs + 4-bar galvanized tubular railings
  const walkGeo = new THREE.BoxGeometry(walkW, 0.17, deckSlopedLen + 0.02);
  const curbGeo = new THREE.BoxGeometry(0.048, 0.185, deckSlopedLen + 0.02);
  const plinthGeo = new THREE.BoxGeometry(0.068, 0.055, deckSlopedLen + 0.02);
  const topTubeGeo = new THREE.CylinderGeometry(0.013, 0.013, deckSlopedLen, 8);
  topTubeGeo.rotateX(Math.PI / 2);
  const subTubeGeo = new THREE.CylinderGeometry(0.009, 0.009, deckSlopedLen, 7);
  subTubeGeo.rotateX(Math.PI / 2);

  for (const sign of [-1, 1]) {
    const walk = new THREE.Mesh(walkGeo, walkPaverMat);
    walk.position.set(sign * edgeX, -0.032, 0);
    const curb = new THREE.Mesh(curbGeo, curbYellowMat);
    curb.position.set(sign * (roadW * 0.5 + 0.022), -0.024, 0);
    const sx = sign * railX;
    const plinth = new THREE.Mesh(plinthGeo, concreteDarkMat);
    plinth.position.set(sx, 0.068, 0);
    deckGroup.add(walk, curb, plinth);

    // 4 parallel horizontal galvanized steel tubes matching real Santo Domingo bridges & Mirador railings!
    const railHeights = [0.255, 0.205, 0.155, 0.105];
    for (let r = 0; r < railHeights.length; r++) {
      const tube = new THREE.Mesh(r === 0 ? topTubeGeo : subTubeGeo, galvRailMat);
      tube.position.set(sx, railHeights[r], 0);
      deckGroup.add(tube);
    }
  }

  if (isCalazacon) {
    const median = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, deckSlopedLen), curbYellowMat);
    median.position.set(0, 0.025, 0);
    deckGroup.add(median);
  }

  // 4. Plumb-vertical galvanized railing stanchions + dark cylindrical curb bollards (exact match to photo 2!)
  const postGeo = new THREE.BoxGeometry(0.024, 0.23, 0.024);
  const bollardCylGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.145, 8);
  const postCount = isGalapagos ? 8 : 9;
  for (const sign of [-1, 1]) {
    const sx = sign * railX;
    for (let p = 0; p < postCount; p++) {
      const lz = (p / (postCount - 1) - 0.5) * (span.deckLength - 0.1);
      const yBase = deckYAtLocalZ(lz);
      const post = new THREE.Mesh(postGeo, galvPostMat);
      post.position.set(sx, yBase + 0.155, lz);
      group.add(post);

      // Dark cylindrical street bollards lining the curb side along Av. Galápagos bridge approaches
      if (isGalapagos && (p % 2 === 0 || p === postCount - 1)) {
        const bol = new THREE.Mesh(bollardCylGeo, bollardDarkMat);
        bol.position.set(sign * (roadW * 0.5 + 0.055), yBase + 0.115, lz);
        group.add(bol);
      }
    }
  }

  // 5. Streetlamps matching each Santo Domingo bridge type
  if (isCalazacon) {
    for (const pz of [-span.deckLength * 0.26, span.deckLength * 0.26]) {
      const yBase = deckYAtLocalZ(pz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.024, 0.72, 7), galvPostMat);
      pole.position.set(0, yBase + 0.38, pz);
      const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.02), galvPostMat);
      crossArm.position.set(0, yBase + 0.73, pz);
      for (const lx of [-0.14, 0.14]) {
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.034), lampGlowMat);
        bulb.position.set(lx, yBase + 0.715, pz);
        group.add(bulb);
      }
      group.add(pole, crossArm);
    }
  } else if (isGalapagos) {
    // Classic Santo Domingo tapered concrete utility pole with angled cobra-head streetlight (exact match to photo 2!)
    for (const pz of [-span.deckLength * 0.36, span.deckLength * 0.36]) {
      const yBase = deckYAtLocalZ(pz);
      const sign = pz < 0 ? -1 : 1;
      const sx = sign * (roadW * 0.5 + 0.075);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.78, 7), concretePoleMat);
      pole.position.set(sx, yBase + 0.41, pz);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.22, 6), galvPostMat);
      arm.rotation.z = sign * 1.15;
      arm.position.set(sx - sign * 0.09, yBase + 0.79, pz);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.02, 0.032), lampGlowMat);
      bulb.position.set(sx - sign * 0.18, yBase + 0.82, pz);
      group.add(pole, arm, bulb);
    }
  } else {
    for (const pz of [-span.deckLength * 0.3, 0, span.deckLength * 0.3]) {
      const yBase = deckYAtLocalZ(pz);
      for (const sign of [-1, 1]) {
        const sx = sign * (railX - 0.015);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.021, 0.62, 7), galvPostMat);
        pole.position.set(sx, yBase + 0.36, pz);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.018), galvPostMat);
        arm.position.set(sx - sign * 0.07, yBase + 0.66, pz);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.02, 0.032), lampGlowMat);
        bulb.position.set(sx - sign * 0.14, yBase + 0.646, pz);
        group.add(pole, arm, bulb);
      }
    }
  }

  // 6. Deeply Grounded Reinforced Concrete End Abutments (estribos) & Canal Retaining Wing Walls
  const abutmentW = roadW + walkW * 2.04;
  const abutmentGeo = new THREE.BoxGeometry(abutmentW, 2.35, isGalapagos ? 0.56 : 0.44);
  const seatBeamGeo = new THREE.BoxGeometry(abutmentW + 0.08, 0.16, isGalapagos ? 0.62 : 0.52);
  const wingWallGeo = new THREE.BoxGeometry(0.16, 1.55, isGalapagos ? 0.92 : 0.72);
  const riprapGeo = new THREE.BoxGeometry(0.24, 0.85, 0.64);

  for (const zSign of [-1, 1]) {
    const az = zSign * (span.halfLength - 0.16);
    const yTop = deckYAtLocalZ(az);

    const seatBeam = new THREE.Mesh(seatBeamGeo, concreteMat);
    seatBeam.position.set(0, yTop - 0.18, az);
    const abutment = new THREE.Mesh(abutmentGeo, concreteDarkMat);
    abutment.position.set(0, yTop - 1.32, az);
    group.add(seatBeam, abutment);

    for (const xSign of [-1, 1]) {
      const wing = new THREE.Mesh(wingWallGeo, concreteDarkMat);
      wing.position.set(
        xSign * (abutmentW * 0.5 + 0.04),
        yTop - 0.88,
        az + zSign * 0.24,
      );
      wing.rotation.y = xSign * zSign * 0.18;
      const riprap = new THREE.Mesh(riprapGeo, gabionMat);
      riprap.position.set(
        xSign * (abutmentW * 0.5 + 0.12),
        yTop - 0.92,
        az - zSign * 0.14,
      );
      group.add(wing, riprap);
    }
  }

  group.position.set(span.centerX, span.centerTopY, span.centerZ);
  group.rotation.y = span.yawRad;
  return group;
}

/**
 * Builds the real Santo Domingo Av. Galápagos riverside concrete canal curb, 4-bar galvanized steel
 * tubular guardrails, and the iconic diagonal-striped painted concrete embankment mural on the south bank
 * (exact match to 832 Galápagos Street View photos!).
 */
export function buildGalapagosRiberaGuardrailsAndMural(opts: {
  northBankPoints: Array<{ x: number; y: number; z: number }>;
  southMuralPoints: Array<{ x: number; y: number; z: number }>;
  textures: ZaracayTextureBundle;
}): THREE.Group {
  const group = new THREE.Group();
  const { northBankPoints, southMuralPoints, textures } = opts;

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    map: textures.concreteWeathered,
    roughness: 0.92,
  });
  const galvMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.36,
    metalness: 0.72,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.42,
    metalness: 0.68,
  });
  const muralSouthMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.muralTaludGalapagos,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  // 1. Canalized weathered concrete lip + 4-bar horizontal galvanized steel railings along Av. Galápagos
  for (let i = 0; i < northBankPoints.length - 1; i++) {
    const a = northBankPoints[i];
    const b = northBankPoints[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const horizLen = Math.hypot(dx, dz);
    if (horizLen < 0.05) continue;
    const segLen = Math.hypot(horizLen, dy);
    const midX = (a.x + b.x) * 0.5;
    const midY = (a.y + b.y) * 0.5;
    const midZ = (a.z + b.z) * 0.5;
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, horizLen);

    const segGrp = new THREE.Group();
    segGrp.position.set(midX, midY, midZ);
    segGrp.rotation.order = 'YXZ';
    segGrp.rotation.y = yaw;
    segGrp.rotation.x = pitch;

    // Low weathered concrete canal retaining curb wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, segLen + 0.03), concreteMat);
    wall.position.y = -0.06;
    segGrp.add(wall);

    // 4 horizontal silver galvanized steel rails
    const tubeGeo = new THREE.CylinderGeometry(0.011, 0.011, segLen + 0.02, 7);
    tubeGeo.rotateX(Math.PI / 2);
    for (const ry of [0.27, 0.22, 0.17, 0.12]) {
      const rail = new THREE.Mesh(tubeGeo, galvMat);
      rail.position.y = ry;
      segGrp.add(rail);
    }

    // Vertical stanchions every ~0.35 world units
    const numPosts = Math.max(2, Math.round(horizLen / 0.36));
    const pGeo = new THREE.BoxGeometry(0.022, 0.22, 0.022);
    for (let p = 0; p <= numPosts; p++) {
      const lz = (p / numPosts - 0.5) * segLen;
      const post = new THREE.Mesh(pGeo, postMat);
      post.position.set(0, 0.18, lz);
      segGrp.add(post);
    }
    group.add(segGrp);
  }

  // 2. Iconic colorful diagonal-striped sloped retaining wall mural on the steep southern bank of Av. Galápagos
  for (let i = 0; i < southMuralPoints.length - 1; i++) {
    const a = southMuralPoints[i];
    const b = southMuralPoints[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const yaw = Math.atan2(dx, dz);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.06, 0.72), muralSouthMat);
    panel.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 + 0.26, (a.z + b.z) * 0.5);
    panel.rotation.order = 'YXZ';
    panel.rotation.y = yaw + Math.PI * 0.5;
    panel.rotation.x = -0.34; // leaned back against the steep hill slope just like photo 1!
    group.add(panel);
  }

  return group;
}

/**
 * Builds the iconic bustling Santo Domingo "Peatonal 3 de Julio" commercial corridor:
 * - Yellow & red spherical concrete bollards at entrances
 * - Painted green concrete entry shrine/pedestal column
 * - Continuous rows of covered commercial market stalls with corrugated zinc roofs, colorful tarps/awnings,
 *   hanging merchandise racks, commercial signboards, parked motorcycles, and bustling vendors/shoppers
 *   flanking the cobbled adoquines walkway.
 */
export function buildPeatonal3DeJulioMarketGroup(opts: {
  corridorPoints: Array<{ x: number; y: number; z: number }>;
  sampleGroundY: (x: number, z: number) => number;
  textures: ZaracayTextureBundle;
}): THREE.Group {
  const group = new THREE.Group();
  const { corridorPoints, sampleGroundY, textures } = opts;
  if (corridorPoints.length < 2) return group;

  const zincMat = new THREE.MeshStandardMaterial({
    color: 0xb6c0cb,
    map: textures.roofZinc,
    normalMap: textures.roofNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.56,
    metalness: 0.44,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.52,
    metalness: 0.55,
  });
  const counterMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    map: textures.concreteWeathered,
    roughness: 0.88,
  });
  const yellowCurbMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.72,
  });
  const redBollardMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.62,
  });
  const shrineGreenMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.78,
  });
  const shrineRoofMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    roughness: 0.82,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8a47f, roughness: 0.8 });
  const darkPantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const motoMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.5 });

  const awningPalette = [0x1d4ed8, 0xdc2626, 0x0d9488, 0xeab308, 0x2563eb, 0xea580c, 0x15803d];
  const awningMats = awningPalette.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.78,
        metalness: 0.04,
      }),
  );
  const shirtPalette = [0xef4444, 0x2563eb, 0xfacc15, 0x10b981, 0xf97316, 0xf8fafc, 0x9333ea];
  const shirtMats = shirtPalette.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.85,
      }),
  );

  // Shared geometries for high performance
  const postGeo = new THREE.CylinderGeometry(0.008, 0.009, 0.25, 6);
  const roofGeo = new THREE.BoxGeometry(0.16, 0.014, 0.28);
  const awningGeo = new THREE.BoxGeometry(0.12, 0.012, 0.27);
  const tableGeo = new THREE.BoxGeometry(0.11, 0.085, 0.24);
  const goodsGeo = new THREE.BoxGeometry(0.09, 0.045, 0.065);
  const signGeo = new THREE.BoxGeometry(0.016, 0.055, 0.20);
  const sphereBollardGeo = new THREE.SphereGeometry(0.042, 10, 10);
  const torsoGeo = new THREE.BoxGeometry(0.036, 0.068, 0.024);
  const legsGeo = new THREE.BoxGeometry(0.032, 0.062, 0.022);
  const headGeo = new THREE.SphereGeometry(0.019, 8, 8);
  const motoBodyGeo = new THREE.BoxGeometry(0.045, 0.055, 0.13);
  const motoWheelGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.018, 8);
  motoWheelGeo.rotateZ(Math.PI / 2);

  let stallIdx = 0;

  // Walk each segment along Peatonal 3 de Julio
  for (let segIdx = 0; segIdx < corridorPoints.length - 1; segIdx++) {
    const a = corridorPoints[segIdx];
    const b = corridorPoints[segIdx + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 0.35) continue;

    const tx = dx / segLen;
    const tz = dz / segLen;
    // Right perpendicular in XZ
    const nx = -tz;
    const nz = tx;
    const yaw = Math.atan2(tx, tz);

    // 1. At segment entrance: yellow & red spherical concrete bollards + iconic green shrine pedestal
    if (segIdx === 0 || segIdx === 1) {
      const entryT = 0.09;
      const ex = a.x + dx * entryT;
      const ez = a.z + dz * entryT;

      // Yellow and red spherical bollards flanking the pedestrian lane
      for (const [offset, mat] of [
        [-0.08, yellowCurbMat],
        [0.08, redBollardMat],
      ] as const) {
        const bx = ex + nx * offset;
        const bz = ez + nz * offset;
        const by = sampleGroundY(bx, bz) + 0.088;
        const bollard = new THREE.Mesh(sphereBollardGeo, mat);
        bollard.position.set(bx, by, bz);
        group.add(bollard);
      }

      // Iconic green concrete shrine / pedestal column from the 3 de Julio & San Miguel photo
      const sx = ex - nx * 0.01;
      const sz = ez - nz * 0.01 - tz * 0.14;
      const sy = sampleGroundY(sx, sz) + 0.06;
      const shrine = new THREE.Group();
      shrine.position.set(sx, sy, sz);
      shrine.rotation.y = yaw;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.17, 0.075), shrineGreenMat);
      pillar.position.y = 0.085;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.11), shrineGreenMat);
      cap.position.y = 0.175;
      const niche = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.08, 0.085), counterMat);
      niche.position.y = 0.22;
      const miniRoof = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.055, 4), shrineRoofMat);
      miniRoof.position.y = 0.285;
      miniRoof.rotation.y = Math.PI * 0.25;
      shrine.add(pillar, cap, niche, miniRoof);
      group.add(shrine);

      // Row of 3 parked motorcycles near entrance curb (right side, matching Street View)
      for (let m = 0; m < 3; m++) {
        const mx = ex + nx * 0.21 + tx * (m * 0.09);
        const mz = ez + nz * 0.21 + tz * (m * 0.09);
        const my = sampleGroundY(mx, mz) + 0.062;
        const moto = new THREE.Group();
        moto.position.set(mx, my, mz);
        moto.rotation.y = yaw + Math.PI * 0.42;
        const body = new THREE.Mesh(motoBodyGeo, motoMat);
        body.position.y = 0.052;
        const fw = new THREE.Mesh(motoWheelGeo, motoMat);
        fw.position.set(0, 0.026, 0.048);
        const rw = new THREE.Mesh(motoWheelGeo, motoMat);
        rw.position.set(0, 0.026, -0.048);
        moto.add(body, fw, rw);
        group.add(moto);
      }
    }

    // 2. Dense flanking rows of covered commercial stalls, awnings & bustling shoppers along both sides
    const spacing = 0.36;
    const margin = 0.30; // Keep cross-street intersections cleanly open!
    const usableLen = segLen - margin * 2;
    const count = Math.floor(usableLen / spacing);

    for (let i = 0; i < count; i++) {
      const dist = margin + (i + 0.5) * spacing;
      const cx = a.x + tx * dist;
      const cz = a.z + tz * dist;

      for (const side of [-1, 1] as const) {
        stallIdx++;
        const lateral = 0.245 * side;
        const px = cx + nx * lateral;
        const pz = cz + nz * lateral;
        const py = sampleGroundY(px, pz) + 0.058;

        const stall = new THREE.Group();
        stall.position.set(px, py, pz);
        stall.rotation.y = yaw;

        // 4 slim steel corner posts
        for (const [lx, lz] of [
          [-0.065, -0.12],
          [0.065, -0.12],
          [-0.065, 0.12],
          [0.065, 0.12],
        ]) {
          const p = new THREE.Mesh(postGeo, frameMat);
          p.position.set(lx, 0.125, lz);
          stall.add(p);
        }

        // Corrugated zinc metal roof tilted slightly toward center aisle
        const roof = new THREE.Mesh(roofGeo, zincMat);
        roof.position.set(0, 0.255, 0);
        roof.rotation.z = side * 0.14;
        stall.add(roof);

        // Colorful front market tarp/awning overhanging the pedestrian lane
        const awningMat = awningMats[stallIdx % awningMats.length];
        const awning = new THREE.Mesh(awningGeo, awningMat);
        awning.position.set(-side * 0.075, 0.222, 0);
        awning.rotation.z = side * 0.34;
        stall.add(awning);

        // Display table / counter + stacked colorful merchandise (clothes, shoes, bazar)
        const table = new THREE.Mesh(tableGeo, counterMat);
        table.position.set(side * 0.015, 0.044, 0);
        stall.add(table);

        for (let g = -1; g <= 1; g++) {
          const item = new THREE.Mesh(goodsGeo, shirtMats[(stallIdx + g + 7) % shirtMats.length]);
          item.position.set(side * 0.01, 0.105, g * 0.075);
          stall.add(item);
        }

        // Overhead commercial signboard facing the aisle on alternating stalls
        if (stallIdx % 2 === 0) {
          const sign = new THREE.Mesh(signGeo, awningMats[(stallIdx + 3) % awningMats.length]);
          sign.position.set(-side * 0.068, 0.268, 0);
          stall.add(sign);
        }

        // Vendor standing beside the counter
        if (stallIdx % 2 === 1) {
          const vendor = new THREE.Group();
          vendor.position.set(-side * 0.062, 0, (stallIdx % 3 - 1) * 0.045);
          const vLegs = new THREE.Mesh(legsGeo, darkPantsMat);
          vLegs.position.y = 0.031;
          const vTorso = new THREE.Mesh(torsoGeo, shirtMats[(stallIdx + 2) % shirtMats.length]);
          vTorso.position.y = 0.095;
          const vHead = new THREE.Mesh(headGeo, skinMat);
          vHead.position.y = 0.145;
          vendor.add(vLegs, vTorso, vHead);
          stall.add(vendor);
        }

        group.add(stall);
      }

      // Lively shopper strolling down the central cobbled adoquines aisle
      if (i % 2 === 0) {
        const laneShift = ((i % 4) - 1.5) * 0.036;
        const sx = cx + nx * laneShift;
        const sz = cz + nz * laneShift;
        const sy = sampleGroundY(sx, sz) + 0.060;
        const shopper = new THREE.Group();
        shopper.position.set(sx, sy, sz);
        shopper.rotation.y = yaw + (i % 3 === 0 ? Math.PI : 0);
        const sLegs = new THREE.Mesh(legsGeo, darkPantsMat);
        sLegs.position.y = 0.031;
        const sTorso = new THREE.Mesh(torsoGeo, shirtMats[(i + segIdx * 3) % shirtMats.length]);
        sTorso.position.y = 0.095;
        const sHead = new THREE.Mesh(headGeo, skinMat);
        sHead.position.y = 0.145;
        shopper.add(sLegs, sTorso, sHead);
        group.add(shopper);
      }
    }
  }

  return group;
}

/**
 * Builds the "Sendero Ecológico Río Pove" elevated timber boardwalk matching rio_pove_sendero_ecologico.jpg:
 * weathered wooden plank deck, tall matte-black steel vertical stilts (pilotes negros),
 * natural vertical bamboo/wood side fascia panels, and chunky warm-wood 3-rail balustrades with vertical pickets.
 */
export function buildEcologicalBoardwalkGroup(
  points: Array<{ x: number; y: number; z: number }>,
  textures: ZaracayTextureBundle,
): THREE.Group {
  const group = new THREE.Group();
  if (points.length < 2) return group;

  const woodDeckMat = new THREE.MeshStandardMaterial({
    color: 0xe6d5b8,
    map: textures.woodBoardwalk,
    roughness: 0.78,
    metalness: 0.03,
  });
  const woodRailMat = new THREE.MeshStandardMaterial({
    color: 0xa6743d,
    roughness: 0.76,
    metalness: 0.03,
  });
  const bambooFasciaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bambooFascia,
    roughness: 0.74,
    metalness: 0.04,
  });
  const blackSteelMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.48,
    metalness: 0.62,
  });

  const deckWidth = 0.25;
  const railHalfW = deckWidth * 0.47;

  // Smooth node heights gently so the wooden caminería has clean architectural grades with zero broken kinks
  const smoothPts = points.map((pt, idx) => {
    if (idx === 0 || idx === points.length - 1) return { ...pt };
    const prev = points[idx - 1];
    const next = points[idx + 1];
    return {
      x: pt.x,
      y: pt.y * 0.5 + (prev.y + next.y) * 0.25,
      z: pt.z,
    };
  });

  const pilingGeo = new THREE.BoxGeometry(0.022, 0.88, 0.022);
  const footingGeo = new THREE.CylinderGeometry(0.026, 0.032, 0.08, 6);
  const woodPostGeo = new THREE.BoxGeometry(0.018, 0.165, 0.018);

  for (let i = 0; i < smoothPts.length - 1; i++) {
    const a = smoothPts[i];
    const b = smoothPts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 0.05) continue;

    const midX = (a.x + b.x) * 0.5;
    const midY = (a.y + b.y) * 0.5 + 0.19;
    const midZ = (a.z + b.z) * 0.5;
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, segLen);
    const span3D = Math.hypot(segLen, dy);

    const segGroup = new THREE.Group();
    segGroup.position.set(midX, midY, midZ);
    segGroup.rotation.order = 'YXZ';
    segGroup.rotation.y = yaw;
    segGroup.rotation.x = pitch;

    // 1. Weathered golden-brown wooden plank walkway deck
    const plankDeck = new THREE.Mesh(
      new THREE.BoxGeometry(deckWidth, 0.028, span3D + 0.032),
      woodDeckMat,
    );
    segGroup.add(plankDeck);

    // 2. Side black steel framing + natural vertical bamboo/timber fascia skirt + chunky warm-wood 3-rail balustrade
    for (const sx of [-railHalfW, railHalfW]) {
      const upperSteelBeam = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.022, span3D + 0.025),
        blackSteelMat,
      );
      upperSteelBeam.position.set(sx, -0.022, 0);

      const bambooPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.092, span3D + 0.02),
        bambooFasciaMat,
      );
      bambooPanel.position.set(sx, -0.072, 0);

      const lowerSteelBeam = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.02, span3D + 0.025),
        blackSteelMat,
      );
      lowerSteelBeam.position.set(sx, -0.122, 0);

      // Chunky warm-wood flat top cap handrail + 2 horizontal mid-rails (matching Sendero Ecológico photo!)
      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, 0.022, span3D + 0.026),
        woodRailMat,
      );
      topRail.position.set(sx, 0.155, 0);

      const midRailUpper = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.016, span3D + 0.024),
        woodRailMat,
      );
      midRailUpper.position.set(sx, 0.104, 0);

      const midRailLower = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.016, span3D + 0.024),
        woodRailMat,
      );
      midRailLower.position.set(sx, 0.052, 0);

      segGroup.add(upperSteelBeam, bambooPanel, lowerSteelBeam, topRail, midRailUpper, midRailLower);
    }

    // Frequent vertical wooden balustrade pickets along each segment
    const picketCount = Math.max(2, Math.round(span3D / 0.11));
    for (let k = 0; k < picketCount; k++) {
      const lz = -span3D * 0.45 + (k / Math.max(1, picketCount - 1)) * span3D * 0.9;
      for (const sx of [-railHalfW, railHalfW]) {
        const picket = new THREE.Mesh(
          new THREE.BoxGeometry(0.014, 0.145, 0.014),
          woodRailMat,
        );
        picket.position.set(sx, 0.078, lz);
        segGroup.add(picket);
      }
    }

    group.add(segGroup);

    // 3. Strictly plumb-vertical tall black steel pilings grounded deep into riverbank + chunky wood corner posts
    const rightX = dz / segLen;
    const rightZ = -dx / segLen;
    for (const frac of i === 0 ? [0.05, 0.5, 0.95] : [0.5, 0.95]) {
      const px = a.x + dx * frac;
      const py = a.y + dy * frac + 0.19;
      const pz = a.z + dz * frac;
      for (const side of [-1, 1]) {
        const wx = px + rightX * side * railHalfW;
        const wz = pz + rightZ * side * railHalfW;
        const piling = new THREE.Mesh(pilingGeo, blackSteelMat);
        piling.position.set(wx, py - 0.45, wz);
        const footing = new THREE.Mesh(footingGeo, blackSteelMat);
        footing.position.set(wx, py - 0.24, wz);
        const post = new THREE.Mesh(woodPostGeo, woodRailMat);
        post.position.set(wx, py + 0.082, wz);
        group.add(piling, footing, post);
      }
    }
  }

  return group;
}

/**
 * Helper to create a raised stone-curbed triangular/trapezoidal landscaped garden bed
 * with lush grass, lime-green trim hedges, and vivid magenta & yellow flowers (matching Parque Zaracay photo).
 */
function buildZaracayGardenBed(
  points2D: [number, number][],
  curbMat: THREE.Material,
  grassMat: THREE.Material,
  hedgeMat: THREE.Material,
  magentaMat: THREE.Material,
  yellowMat: THREE.Material,
): THREE.Group {
  const bed = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(points2D[0][0], points2D[0][1]);
  for (let i = 1; i < points2D.length; i++) {
    shape.lineTo(points2D[i][0], points2D[i][1]);
  }
  shape.closePath();

  // Extruded grey stone planter curb wall
  const curbGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  curbGeo.rotateX(Math.PI / 2);
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.y = 0.085;
  bed.add(curb);

  // Compute centroid to shrink inner grass/hedge/flower polygons cleanly inside the curb
  let cx = 0;
  let cz = 0;
  for (const [px, pz] of points2D) {
    cx += px;
    cz += pz;
  }
  cx /= points2D.length;
  cz /= points2D.length;

  const makeScaledShape = (shrink: number): THREE.Shape => {
    const s = new THREE.Shape();
    points2D.forEach(([px, pz], i) => {
      const ix = cx + (px - cx) * shrink;
      const iz = cz + (pz - cz) * shrink;
      if (i === 0) s.moveTo(ix, iz);
      else s.lineTo(ix, iz);
    });
    s.closePath();
    return s;
  };

  // Vibrant manicured green lawn fill (extruded thin slab so top face ALWAYS renders upward cleanly!)
  const lawnGeo = new THREE.ExtrudeGeometry(makeScaledShape(0.92), {
    depth: 0.022,
    bevelEnabled: false,
  });
  lawnGeo.rotateX(Math.PI / 2);
  const lawn = new THREE.Mesh(lawnGeo, grassMat);
  lawn.position.y = 0.108;
  bed.add(lawn);

  // Dense ornamental lime-green hedge + vivid magenta & yellow floral border along every bed edge
  const tuftGeo = new THREE.DodecahedronGeometry(0.028, 0);
  for (let i = 0; i < points2D.length; i++) {
    const [ax, az] = points2D[i];
    const [bx, bz] = points2D[(i + 1) % points2D.length];
    const iax = cx + (ax - cx) * 0.82;
    const iaz = cz + (az - cz) * 0.82;
    const ibx = cx + (bx - cx) * 0.82;
    const ibz = cz + (bz - cz) * 0.82;
    const segLen = Math.hypot(ibx - iax, ibz - iaz);
    const steps = Math.max(4, Math.floor(segLen / 0.055));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const fx = iax + (ibx - iax) * t;
      const fz = iaz + (ibz - iaz) * t;
      // Outer continuous lime-green trim hedge
      const hedge = new THREE.Mesh(tuftGeo, hedgeMat);
      hedge.position.set(fx, 0.122, fz);
      hedge.scale.set(1.25, 0.65, 1.25);
      bed.add(hedge);

      // Inner vivid magenta / yellow flower band right beside the hedge (matching photo!)
      const ifx = cx + (fx - cx) * 0.84;
      const ifz = cz + (fz - cz) * 0.84;
      const flower = new THREE.Mesh(tuftGeo, i % 2 === 0 || k % 3 !== 0 ? magentaMat : yellowMat);
      flower.position.set(ifx, 0.125, ifz);
      flower.scale.set(1.1, 0.6, 1.1);
      bed.add(flower);
    }
  }

  return bed;
}

/**
 * Builds high-fidelity Santo Domingo landmarks grounded directly in real Parque Zaracay photography:
 * - Iglesia Matriz / Catedral de la Ascensión del Señor (single tapered central clock tower, stepped crown, metal cross, sacred relief)
 * - Banco Pichincha (crisp white 4-story facade, bright yellow "BANCO PICHINCHA" sign, rooftop telecom mast)
 * - Parque Zaracay (tiered circular fountain/planter, twisted granite pedestal + Monumento a Joaquín Zaracay,
 *   iconic curved white translucent arched pergola tunnel, radial stone walkways, magenta/green garden beds, modern disc lamps)
 */
export function buildDetailedLandmarkGroup(
  spec: LandmarkStructureSpec,
  textures: ZaracayTextureBundle,
): THREE.Group {
  const group = new THREE.Group();

  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.roofTerracotta,
    roughness: 0.62,
    metalness: 0.05,
  });
  const zincMat = new THREE.MeshStandardMaterial({
    color: spec.roofHex,
    map: textures.roofZinc,
    bumpMap: textures.roofBump,
    bumpScale: 0.015,
    roughness: 0.52,
    metalness: 0.16,
  });

  if (spec.kind === 'church') {
    // EXACT Iglesia Matriz de Santo Domingo (La Ascensión del Señor) facing +X toward Parque Zaracay
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1eb,
      map: textures.churchStoneWall,
      roughness: 0.84,
      metalness: 0.03,
    });
    const trimStoneMat = new THREE.MeshStandardMaterial({
      color: 0xd0cbc2,
      roughness: 0.82,
    });
    const darkRecessMat = new THREE.MeshStandardMaterial({
      color: 0x1f242b,
      roughness: 0.9,
    });
    const crossMetalMat = new THREE.MeshStandardMaterial({
      color: 0x2d333b,
      roughness: 0.42,
      metalness: 0.65,
    });
    const naveWallMat = new THREE.MeshStandardMaterial({
      color: 0xf2eee5,
      map: textures.facadeChurch,
      roughness: 0.82,
    });

    // 1. Main church nave behind the front facade
    const nave = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.92, spec.heightM * 0.84, spec.depthM * 0.92),
      naveWallMat,
    );
    nave.position.set(-spec.widthM * 0.08, spec.heightM * 0.42, 0);
    group.add(nave);

    // 2. Flanking left & right cream-stone front facade wings (lower than central tapered tower)
    const wingFrontX = spec.widthM * 0.36;
    for (const zSign of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.42), stoneMat);
      wing.position.set(wingFrontX - 0.04, 0.43, zSign * 0.47);
      const wingCap = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.06, 0.44), trimStoneMat);
      wingCap.position.set(wingFrontX - 0.04, 0.88, zSign * 0.47);
      // Decorative recessed arch/niche on each side wing
      const wingNiche = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.16), trimStoneMat);
      wingNiche.position.set(wingFrontX + 0.08, 0.72, zSign * 0.46);
      group.add(wing, wingCap, wingNiche);
    }

    // 3. Iconic Single Monumental Tapered Trapezoidal Central Bell Tower (exact match to photo!)
    const towerShape = new THREE.Shape();
    towerShape.moveTo(-0.34, 0);
    towerShape.lineTo(0.34, 0);
    towerShape.lineTo(0.21, 1.56);
    towerShape.lineTo(-0.21, 1.56);
    towerShape.closePath();

    const towerDepth = 0.44;
    const towerGeo = new THREE.ExtrudeGeometry(towerShape, {
      depth: towerDepth,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 1,
    });
    // Rotate so trapezoidal face faces +X (East into Parque Zaracay)
    towerGeo.translate(0, 0, -towerDepth / 2);
    towerGeo.rotateY(Math.PI / 2);
    const towerMesh = new THREE.Mesh(towerGeo, stoneMat);
    towerMesh.position.set(wingFrontX, 0, 0);
    group.add(towerMesh);

    // Subtle vertical projecting pilasters framing the tapered tower edges
    const frontFaceX = wingFrontX + towerDepth / 2 + 0.015;
    // 4. Stepped Concrete Crown at top of tapered tower
    const crown1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.36), trimStoneMat);
    crown1.position.set(wingFrontX, 1.63, 0);
    const crown2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.24), trimStoneMat);
    crown2.position.set(wingFrontX, 1.745, 0);
    group.add(crown1, crown2);

    // 5. Tall Slender Dark Metal Cross at the Summit
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.32, 0.022), crossMetalMat);
    crossV.position.set(wingFrontX, 1.94, 0);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.16), crossMetalMat);
    crossH.position.set(wingFrontX, 2.0, 0);
    group.add(crossV, crossH);

    // 6. Small Dark Rectangular Belfry Opening near top of shaft
    const belfryFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.1), trimStoneMat);
    belfryFrame.position.set(frontFaceX - 0.01, 1.38, 0);
    const belfryHole = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.075), darkRecessMat);
    belfryHole.position.set(frontFaceX, 1.38, 0);
    group.add(belfryFrame, belfryHole);

    // 7. Prominent Circular Black-and-White Tower Clock (centered below belfry)
    const clockBezel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.026, 20),
      crossMetalMat,
    );
    clockBezel.rotation.z = Math.PI / 2;
    clockBezel.position.set(frontFaceX, 1.09, 0);
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.088, 20),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.churchTowerClock,
        roughness: 0.35,
      }),
    );
    clockFace.rotation.y = Math.PI / 2;
    clockFace.position.set(frontFaceX + 0.015, 1.09, 0);
    group.add(clockBezel, clockFace);

    // 8. Framed Golden-Ochre Sacred Ascension Mural / Relief Panel (centered below clock)
    const muralFrame = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.28, 0.22), trimStoneMat);
    muralFrame.position.set(frontFaceX - 0.005, 0.68, 0);
    const muralFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.185, 0.245),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.churchReliefPanel,
        roughness: 0.55,
      }),
    );
    muralFace.rotation.y = Math.PI / 2;
    muralFace.position.set(frontFaceX + 0.016, 0.68, 0);
    group.add(muralFrame, muralFace);

    // 9. Dark Recessed Main Entrance Portico below mural
    const portico = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.34), darkRecessMat);
    portico.position.set(frontFaceX - 0.02, 0.13, 0);
    group.add(portico);

    // 10. Iconic Tall Royal Palm rising behind the right (North/-Z) flank of the Church
    const churchPalm = buildTropicalPalmGroup(1.8);
    churchPalm.position.set(-0.28, 0, -0.94);
    group.add(churchPalm);

    // 11. Distant Santo Domingo centro skyline backdrop immediately behind Church & Banco Pichincha
    const bgCommMat = new THREE.MeshStandardMaterial({
      color: 0xe6e4dc,
      map: textures.facadeCommercial,
      roughness: 0.82,
    });
    const bgRoofMat = new THREE.MeshStandardMaterial({ color: 0xb9bec2, roughness: 0.85 });
    const bgCommMats = [bgCommMat, bgCommMat, bgRoofMat, bgRoofMat, bgCommMat, bgCommMat];
    const bgGreenMat = new THREE.MeshStandardMaterial({ color: 0x3b7a4a, roughness: 0.8 });
    const bgBlueMat = new THREE.MeshStandardMaterial({ color: 0x7a96ab, roughness: 0.75 });
    const skylineSpecs: Array<[number, number, number, number, number, THREE.Material | THREE.Material[]]> = [
      [-1.35, 1.85, 0.85, 0.72, 1.15, bgGreenMat],
      [-1.45, 2.85, 0.9, 0.82, 1.05, bgCommMats],
      [-1.55, -1.85, 0.85, 0.78, 1.25, bgCommMats],
      [-1.5, -2.95, 0.9, 0.92, 1.15, bgBlueMat],
      [-1.75, 0.45, 0.95, 0.76, 1.35, bgCommMats],
      [-1.75, -0.75, 0.95, 0.84, 1.15, bgCommMats],
    ];
    for (const [bx, bz, bw, bh, bd, bMat] of skylineSpecs) {
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
      bMesh.position.set(bx, bh * 0.5, bz);
      group.add(bMesh);
    }
  } else if (spec.kind === 'banco_pichincha') {
    // EXACT Banco Pichincha 4-story white building with bright yellow "BANCO PICHINCHA" sign & rooftop mast
    const facadeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bancoPichinchaFacade,
      roughness: 0.45,
      metalness: 0.12,
    });
    const whiteConcreteMat = new THREE.MeshStandardMaterial({
      color: 0xf4f6f8,
      roughness: 0.68,
    });
    const signMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bancoPichinchaSign,
      roughness: 0.35,
      metalness: 0.05,
    });
    const yellowBandMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.38,
    });
    const mastMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.4,
      metalness: 0.65,
    });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
      [facadeMat, facadeMat, whiteConcreteMat, whiteConcreteMat, facadeMat, facadeMat],
    );
    body.position.y = spec.heightM * 0.5;
    group.add(body);

    // Iconic Bright Yellow Top Fascia Band + "BANCO PICHINCHA" Banner facing +X (Parque Zaracay)
    const yellowTrim = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM + 0.02, 0.12, spec.depthM + 0.02),
      yellowBandMat,
    );
    yellowTrim.position.y = spec.heightM - 0.06;
    group.add(yellowTrim);

    const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(spec.depthM * 0.96, 0.125), signMat);
    signPlane.rotation.y = Math.PI / 2;
    signPlane.position.set(spec.widthM * 0.5 + 0.016, spec.heightM - 0.06, 0);
    group.add(signPlane);

    // White rooftop mechanical penthouse (seen on right-back of Banco Pichincha in photo)
    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.46), whiteConcreteMat);
    penthouse.position.set(-0.1, spec.heightM + 0.12, -0.26);
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.5), whiteConcreteMat);
    parapet.position.set(-0.1, spec.heightM + 0.24, -0.26);
    group.add(penthouse, parapet);

    // Tall slender telecommunications antenna mast rising behind the roof (visible in photo!)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 1.35, 6), mastMat);
    mast.position.set(-0.22, spec.heightM + 0.68, 0.08);
    const mastSub = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.72, 6), mastMat);
    mastSub.position.set(0.05, spec.heightM + 0.36, -0.18);
    group.add(mast, mastSub);
  } else if (spec.kind === 'zaracay_commercial') {
    // Cream/beige 2-3 story commercial facades immediately right (North/-Z) of Iglesia Matriz matching photo
    const commMat = new THREE.MeshStandardMaterial({
      color: 0xf4efe3,
      map: textures.facadeCommercial,
      roughness: 0.78,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.8 });

    const blockA = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.9, spec.heightM * 0.85, spec.depthM * 0.55),
      commMat,
    );
    blockA.position.set(0, spec.heightM * 0.425, spec.depthM * 0.2);

    const blockB = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.95, spec.heightM * 1.12, spec.depthM * 0.48),
      commMat,
    );
    blockB.position.set(-0.04, spec.heightM * 0.56, -spec.depthM * 0.28);

    const parapetA = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.94, 0.06, spec.depthM * 0.58),
      creamMat,
    );
    parapetA.position.set(0, spec.heightM * 0.86, spec.depthM * 0.2);

    const parapetB = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.99, 0.06, spec.depthM * 0.52),
      creamMat,
    );
    parapetB.position.set(-0.04, spec.heightM * 1.13, -spec.depthM * 0.28);

    group.add(blockA, blockB, parapetA, parapetB);
  } else if (spec.kind === 'municipality') {
    // EXACT Edificio Municipal / GAD Municipal de Santo Domingo matching user's reference photo!
    // Front facade faces West (-X) directly across Av. de los Tsáchilas toward Parque Zaracay.
    const whiteWallMat = new THREE.MeshStandardMaterial({
      color: 0xf4f5f7,
      roughness: 0.72,
      metalness: 0.04,
    });
    const concreteColMat = new THREE.MeshStandardMaterial({
      color: 0xe2e5ea,
      roughness: 0.8,
    });
    const frontFacadeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.municipioFacade,
      roughness: 0.52,
      metalness: 0.08,
    });
    const sideGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bancoPichinchaFacade,
      roughness: 0.48,
      metalness: 0.14,
    });
    const darkInteriorMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.9,
    });
    const steelPoleMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.35,
      metalness: 0.72,
    });

    const w = spec.widthM;
    const d = spec.depthM;
    const mainUpperH = 0.82;
    const portalH = 0.42;

    // 1. Open ground-floor pedestrian gallery ("Pasaje") supported by sturdy concrete columns
    const colGeo = new THREE.BoxGeometry(0.18, portalH, 0.22);
    for (const cx of [-w * 0.34, w * 0.34]) {
      for (const cz of [-d * 0.42, d * 0.18]) {
        const col = new THREE.Mesh(colGeo, concreteColMat);
        col.position.set(cx, portalH * 0.5, cz);
        group.add(col);
      }
    }
    // Paved civic pedestrian gallery floor underneath the overhanging building
    const galleryPad = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.38, 0.055, d + 0.26),
      new THREE.MeshStandardMaterial({ color: 0xcbd0d6, roughness: 0.86 }),
    );
    galleryPad.position.set(-0.08, 0.028, 0.05);
    group.add(galleryPad);

    // Subtle shaded interior ceiling beneath the elevated municipal bridge span
    const soffit = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.94, 0.04, d * 0.68),
      darkInteriorMat,
    );
    soffit.position.set(0, portalH, -d * 0.12);
    group.add(soffit);

    // 2. Main Elevated White Modernist 2-Story Cantilever Block (with Colibrí Tsáchila + "Municipio SANTO DOMINGO")
    const mainBodyD = d * 0.72;
    const mainBodyZ = -d * 0.14;
    const mainBody = new THREE.Mesh(
      new THREE.BoxGeometry(w, mainUpperH, mainBodyD),
      [sideGlassMat, frontFacadeMat, whiteWallMat, concreteColMat, sideGlassMat, sideGlassMat],
    );
    mainBody.position.set(0, portalH + mainUpperH * 0.5, mainBodyZ);
    group.add(mainBody);

    // 3. Setback White Rooftop Penthouse Floor (left/north top of main building as seen in photo!)
    const pentW = w * 0.68;
    const pentD = mainBodyD * 0.54;
    const pentH = 0.28;
    const penthouse = new THREE.Mesh(
      new THREE.BoxGeometry(pentW, pentH, pentD),
      [sideGlassMat, sideGlassMat, whiteWallMat, whiteWallMat, sideGlassMat, sideGlassMat],
    );
    penthouse.position.set(0.06, portalH + mainUpperH + pentH * 0.5, mainBodyZ - mainBodyD * 0.16);
    const pentParapet = new THREE.Mesh(
      new THREE.BoxGeometry(pentW + 0.05, 0.08, pentD + 0.05),
      whiteWallMat,
    );
    pentParapet.position.set(0.06, portalH + mainUpperH + pentH + 0.04, mainBodyZ - mainBodyD * 0.16);
    group.add(penthouse, pentParapet);

    // 4. Iconic Right-Corner (South/+Z) Tall White Concrete Pylon Tower with Circular Porthole & Escudo!
    const pylonW = w * 0.88;
    const pylonD = d * 0.26;
    const pylonH = portalH + mainUpperH + 0.24;
    const pylonZ = d * 0.35;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(pylonW, pylonH, pylonD), whiteWallMat);
    pylon.position.set(-0.04, pylonH * 0.5, pylonZ);
    group.add(pylon);

    // Circular architectural porthole near the top of the pylon facing West (-X)
    const portholeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.012, 8, 18),
      concreteColMat,
    );
    portholeRing.rotation.y = Math.PI / 2;
    portholeRing.position.set(-0.04 - pylonW * 0.5 - 0.008, pylonH - 0.14, pylonZ + 0.05);
    const portholeCut = new THREE.Mesh(
      new THREE.CircleGeometry(0.062, 16),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd }),
    );
    portholeCut.rotation.y = -Math.PI / 2;
    portholeCut.position.set(-0.04 - pylonW * 0.5 - 0.009, pylonH - 0.14, pylonZ + 0.05);
    group.add(portholeRing, portholeCut);

    // Prominent Escudo de Santo Domingo de los Tsáchilas shield crest on the pylon front (-X)
    const crestPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.28),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.municipioCrest,
        transparent: true,
        roughness: 0.42,
      }),
    );
    crestPlane.rotation.y = -Math.PI / 2;
    crestPlane.position.set(-0.04 - pylonW * 0.5 - 0.012, pylonH - 0.42, pylonZ);
    group.add(crestPlane);

    // 5. Three Rooftop Flagpoles on the Municipal Pylon (Santo Domingo, Ecuador center tallest, Provincia)
    const rooftopFlags: Array<[number, number, THREE.CanvasTexture]> = [
      [-0.14, 0.46, textures.flagSantoDomingo],
      [0.0, 0.54, textures.flagEcuador],
      [0.14, 0.46, textures.flagProvincia],
    ];
    for (const [fz, poleH, fTex] of rooftopFlags) {
      const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, poleH, 6), steelPoleMat);
      fPole.position.set(-0.08, pylonH + poleH * 0.5, pylonZ + fz);
      const flagPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, 0.115),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: fTex,
          roughness: 0.6,
          side: THREE.DoubleSide,
        }),
      );
      flagPlane.position.set(-0.08 + 0.09, pylonH + poleH - 0.065, pylonZ + fz);
      flagPlane.rotation.y = 0.22;
      group.add(fPole, flagPlane);
    }

    // 6. Row of 6 Sleek Metallic Civic Flagpoles lining the front entrance walkway (-X)
    for (let p = 0; p < 6; p++) {
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.72, 6), steelPoleMat);
      fp.position.set(-w * 0.5 - 0.16, 0.36, -0.42 + p * 0.14);
      group.add(fp);
    }

    // 6b. Iconic living green & burgundy vertical-garden planter ledges on Edificio Municipal (775 Av. Quito photo!)
    const verticalGardenGreen = new THREE.MeshStandardMaterial({ color: 0x3b5e2b, roughness: 0.92 });
    const verticalGardenPurple = new THREE.MeshStandardMaterial({ color: 0x5c2c38, roughness: 0.9 });
    for (const ledgeY of [portalH + 0.08, portalH + 0.44, portalH + mainUpperH - 0.02]) {
      const planterFront = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.085, mainBodyD * 0.96),
        verticalGardenGreen,
      );
      planterFront.position.set(-w * 0.5 - 0.02, ledgeY, mainBodyZ);
      const accentPatch = new THREE.Mesh(
        new THREE.BoxGeometry(0.056, 0.06, mainBodyD * 0.32),
        verticalGardenPurple,
      );
      accentPatch.position.set(-w * 0.5 - 0.022, ledgeY, mainBodyZ + mainBodyD * 0.16);
      group.add(planterFront, accentPatch);
    }
    // Iconic colorful Tsáchila ribbon sculpture arch in front of the ground-floor Municipal plaza
    const ribbonCols = [0x111827, 0x22c55e, 0x2563eb, 0xfacc15, 0xec4899];
    for (let s = 0; s < ribbonCols.length; s++) {
      const a0 = -0.85 + s * 0.34;
      const arcSeg = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, 0.12, 0.045),
        new THREE.MeshStandardMaterial({ color: ribbonCols[s], roughness: 0.4 }),
      );
      arcSeg.position.set(-w * 0.5 - 0.12, 0.14 + Math.cos(a0) * 0.18, mainBodyZ + 0.2 + Math.sin(a0) * 0.24);
      arcSeg.rotation.x = a0 * 0.85;
      group.add(arcSeg);
    }

    // 7. Adjacent Bright Sky-Blue 4-Story Commercial Building immediately South (+Z) matching photo!
    const blueBodyMat = new THREE.MeshStandardMaterial({
      color: 0x29a3d8,
      map: textures.facadeCommercial,
      roughness: 0.62,
    });
    const blueRoofMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
    const blueBlock = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.78, 1.02, 0.58),
      [blueBodyMat, blueBodyMat, blueRoofMat, blueRoofMat, blueBodyMat, blueBodyMat],
    );
    blueBlock.position.set(0.08, 0.51, d * 0.5 + 0.26);
    group.add(blueBlock);
  } else if (spec.kind === 'plaza_monument') {
    // EXACT Parque Zaracay matching /public/assets/aistudio/image_de315c58.png:
    // Oriented so +X is East foreground, -X leads straight through the white curved pergola toward Iglesia Matriz!
    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.plazaPaver,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const stoneCurbMat = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.82 });
    const lightStoneMat = new THREE.MeshStandardMaterial({ color: 0xbec2c6, roughness: 0.78 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x439c25, roughness: 0.88 });
    const limeHedgeMat = new THREE.MeshStandardMaterial({ color: 0x76b82a, roughness: 0.82 });
    const magentaFlowerMat = new THREE.MeshStandardMaterial({ color: 0xc01d63, roughness: 0.72 });
    const yellowFlowerMat = new THREE.MeshStandardMaterial({ color: 0xdfb824, roughness: 0.74 });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x4b463f,
      roughness: 0.42,
      metalness: 0.62,
    });
    const pergolaSteelMat = new THREE.MeshStandardMaterial({
      color: 0xdce2e8,
      roughness: 0.35,
      metalness: 0.52,
    });
    const pergolaGlassMat = new THREE.MeshStandardMaterial({
      color: 0xf4f9fc,
      roughness: 0.22,
      metalness: 0.08,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const lampPoleMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.45,
      metalness: 0.55,
    });
    const lampDiscMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });

    // 1. Full light-grey concrete paved plaza pad filling the city block cleanly
    const plazaPad = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, 0.065, spec.depthM),
      plazaMat,
    );
    plazaPad.position.y = 0.032;
    group.add(plazaPad);

    // 2. Central Circular Tiered Stone Planter / Fountain + Monumento a Joaquín Zaracay
    // Positioned slightly toward +X (0.18, 0) so foreground matches photo composition!
    const monX = 0.16;
    const monZ = 0.0;

    // Outer circular stone curb + manicured bright-green lawn ring
    const outerCurb = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.61, 0.06, 28), stoneCurbMat);
    outerCurb.position.set(monX, 0.075, monZ);
    const outerLawn = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.025, 28), lawnMat);
    outerLawn.position.set(monX, 0.102, monZ);
    group.add(outerCurb, outerLawn);

    // Lime-green low hedge & magenta/yellow flower border circling the outer planter
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 0.5;
      const tuft = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.036, 0),
        i % 5 === 0 ? magentaFlowerMat : i % 3 === 0 ? yellowFlowerMat : limeHedgeMat,
      );
      tuft.position.set(monX + Math.cos(a) * r, 0.125, monZ + Math.sin(a) * r);
      tuft.scale.set(1.25, 0.72, 1.25);
      group.add(tuft);
    }

    // 2b. Crisp White Tubular Perimeter Railing Fence ("reja blanca" matching wiki_2_Parque_Zaracay.jpg)
    const whiteFenceMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42, metalness: 0.35 });
    const fenceRingTop = new THREE.Mesh(new THREE.TorusGeometry(0.585, 0.006, 6, 36), whiteFenceMat);
    fenceRingTop.rotation.x = Math.PI / 2;
    fenceRingTop.position.set(monX, 0.185, monZ);
    const fenceRingMid = new THREE.Mesh(new THREE.TorusGeometry(0.585, 0.005, 6, 36), whiteFenceMat);
    fenceRingMid.rotation.x = Math.PI / 2;
    fenceRingMid.position.set(monX, 0.135, monZ);
    group.add(fenceRingTop, fenceRingMid);
    const fencePicketGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.095, 5);
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const picket = new THREE.Mesh(fencePicketGeo, whiteFenceMat);
      picket.position.set(monX + Math.cos(ang) * 0.585, 0.145, monZ + Math.sin(ang) * 0.585);
      group.add(picket);
    }

    // 2c. 6-Step Beige Ceramic-Tiled Fountain Cascade facing East (+X) + Active Multi-Jet Foaming Water Plumes!
    const tileBeigeMat = new THREE.MeshStandardMaterial({ color: 0xe3dac6, roughness: 0.52, metalness: 0.06 });
    const fountainWaterMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.78,
      roughness: 0.16,
      metalness: 0.08,
    });
    const foamPlumeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.84,
      roughness: 0.32,
    });

    for (let st = 0; st < 6; st++) {
      const stepW = 0.065;
      const stepD = 0.44 + st * 0.035;
      const stepH = 0.024;
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(stepW, stepH, stepD), tileBeigeMat);
      stepMesh.position.set(monX + 0.16 + st * 0.056, 0.215 - st * 0.022, monZ);
      group.add(stepMesh);
      // Thin shimmering water film cascading over every beige tile riser
      const waterFilm = new THREE.Mesh(
        new THREE.BoxGeometry(stepW * 0.94, 0.006, stepD * 0.92),
        fountainWaterMat,
      );
      waterFilm.position.set(monX + 0.162 + st * 0.056, 0.229 - st * 0.022, monZ);
      group.add(waterFilm);
    }
    // Sloped concrete cheek walls flanking the 6-step tiled cascade
    for (const zSign of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.036), stoneCurbMat);
      cheek.position.set(monX + 0.3, 0.155, monZ + zSign * 0.29);
      cheek.rotation.z = -0.34;
      cheek.rotation.y = zSign * 0.18;
      group.add(cheek);
    }
    // 4 Active Vertical Foaming White Water Jets erupting in front of Joaquín Zaracay (matching parque_zaracay_2022_wikimedia.jpg!)
    const fountainJets: Array<[number, number, number, number]> = [
      [monX + 0.22, monZ - 0.075, 0.34, 0.026],
      [monX + 0.22, monZ + 0.075, 0.34, 0.026],
      [monX + 0.28, monZ - 0.175, 0.22, 0.019],
      [monX + 0.28, monZ + 0.175, 0.22, 0.019],
    ];
    for (const [jx, jz, jh, jr] of fountainJets) {
      const jetCore = new THREE.Mesh(new THREE.ConeGeometry(jr, jh, 8), foamPlumeMat);
      jetCore.position.set(jx, 0.21 + jh * 0.5, jz);
      const jetSplash = new THREE.Mesh(new THREE.CylinderGeometry(jr * 1.4, jr * 1.9, 0.035, 10), foamPlumeMat);
      jetSplash.position.set(jx, 0.225, jz);
      group.add(jetCore, jetSplash);
    }

    // Inner circular raised stone fountain basin + small sago palm
    const innerBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.33, 0.09, 24), lightStoneMat);
    innerBasin.position.set(monX - 0.03, 0.135, monZ + 0.04);
    const innerTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.27, 0.02, 24),
      fountainWaterMat,
    );
    innerTop.position.set(monX - 0.03, 0.182, monZ + 0.04);
    group.add(innerBasin, innerTop);

    // Small ornamental sago palm inside the left side of the inner stone basin
    const sagoGroup = new THREE.Group();
    sagoGroup.position.set(monX - 0.08, 0.185, monZ + 0.21);
    for (let f = 0; f < 8; f++) {
      const ang = (f / 8) * Math.PI * 2;
      const frond = new THREE.Mesh(
        new THREE.ConeGeometry(0.024, 0.14, 4),
        new THREE.MeshStandardMaterial({ color: 0x1b4d25, roughness: 0.8 }),
      );
      frond.rotation.z = -Math.PI * 0.36;
      frond.rotation.y = ang;
      frond.position.set(Math.cos(ang) * 0.055, 0.045, Math.sin(ang) * 0.055);
      sagoGroup.add(frond);
    }
    group.add(sagoGroup);

    // Stepped octagonal stone monument base
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.055, 8), stoneCurbMat);
    step1.position.set(monX - 0.02, 0.21, monZ - 0.02);
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.055, 8), lightStoneMat);
    step2.position.set(monX - 0.02, 0.26, monZ - 0.02);
    group.add(step1, step2);

    // Iconic Twisted / Sculpted Granite Pedestal (stacked rotated stone tiers matching photo!)
    for (let t = 0; t < 6; t++) {
      const tier = new THREE.Mesh(
        new THREE.BoxGeometry(0.095 + t * 0.004, 0.048, 0.095 + t * 0.004),
        t % 2 === 0 ? stoneCurbMat : lightStoneMat,
      );
      tier.position.set(monX - 0.02, 0.31 + t * 0.044, monZ - 0.02);
      tier.rotation.y = t * 0.24;
      group.add(tier);
    }
    const pedestalCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.16), lightStoneMat);
    pedestalCap.position.set(monX - 0.02, 0.58, monZ - 0.02);
    group.add(pedestalCap);

    // Standing Dark Bronze Monumento a Joaquín Zaracay (with ceremonial staff, manpe tsampa skirt & Tsáchila kasha crown!)
    const statX = monX - 0.02;
    const statZ = monZ - 0.02;
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.12, 8), bronzeMat);
    legs.position.set(statX, 0.66, statZ);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.095, 10), bronzeMat);
    skirt.position.set(statX, 0.74, statZ);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.035, 0.13, 10), bronzeMat);
    chest.position.set(statX, 0.84, statZ);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.031, 10, 8), bronzeMat);
    head.position.set(statX, 0.935, statZ);
    const kashaCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.029, 0.033, 0.024, 10),
      new THREE.MeshStandardMaterial({ color: 0x5c2c24, roughness: 0.48, metalness: 0.45 }),
    );
    kashaCap.position.set(statX, 0.958, statZ);
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.13, 6), bronzeMat);
    armL.position.set(statX + 0.015, 0.82, statZ + 0.048);
    armL.rotation.x = 0.22;
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.13, 6), bronzeMat);
    armR.position.set(statX + 0.022, 0.835, statZ - 0.052);
    armR.rotation.x = -0.35;
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.34, 6), bronzeMat);
    staff.position.set(statX + 0.032, 0.77, statZ - 0.068);
    group.add(legs, skirt, chest, head, kashaCap, armL, armR, staff);

    // 2d. Twin White Globe Lampposts with Colorful Tsáchila-Striped Tapered Bases flanking the fountain (wiki_2_Parque_Zaracay.jpg)
    const tsachilaRings = [0xdc2626, 0xfacc15, 0x1d4ed8, 0x15803d];
    const globeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef9c3,
      emissiveIntensity: 0.38,
      roughness: 0.25,
    });
    for (const lz of [-0.42, 0.42]) {
      const lx = monX + 0.48;
      const baseTaper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.044, 0.24, 12),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 }),
      );
      baseTaper.position.set(lx, 0.19, lz);
      group.add(baseTaper);
      for (let r = 0; r < tsachilaRings.length; r++) {
        const stripe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.041 - r * 0.002, 0.044 - r * 0.002, 0.016, 12),
          new THREE.MeshStandardMaterial({ color: tsachilaRings[r], roughness: 0.55 }),
        );
        stripe.position.set(lx, 0.095 + r * 0.017, lz);
        group.add(stripe);
      }
      const upperShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.018, 0.28, 8), whiteFenceMat);
      upperShaft.position.set(lx, 0.44, lz);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), globeMat);
      globe.position.set(lx, 0.6, lz);
      group.add(upperShaft, globe);
    }

    // 2e. Iconic "Paseo de las Banderas" East Entry Ramp (parque_zaracay_2022_wikimedia.jpg):
    // Twin dark volcanic-stone retaining walls + 12 tall white flagpoles (6 per side) with Ecuador/provincial flags
    const volcanicStoneMat = new THREE.MeshStandardMaterial({ color: 0x3f4348, roughness: 0.92, metalness: 0.04 });
    const whitePoleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38, metalness: 0.35 });
    const paseoFlagPalette = [
      textures.flagEcuador,
      textures.flagSantoDomingo,
      textures.flagProvincia,
    ];
    const cantonalColors = [0x15803d, 0xdc2626, 0x2563eb, 0xfacc15, 0x059669, 0xe11d48];
    for (const zSign of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.095, 0.055), volcanicStoneMat);
      wall.position.set(0.95, 0.11, zSign * 0.255);
      const coping = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.022, 0.072), stoneCurbMat);
      coping.position.set(0.95, 0.168, zSign * 0.255);
      group.add(wall, coping);

      for (let p = 0; p < 6; p++) {
        const fx = 0.77 + p * 0.072;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.48, 6), whitePoleMat);
        pole.position.set(fx, 0.41, zSign * 0.255);
        const flagMat =
          p < 3
            ? new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: paseoFlagPalette[(p + (zSign > 0 ? 1 : 0)) % 3],
                roughness: 0.62,
                side: THREE.DoubleSide,
              })
            : new THREE.MeshStandardMaterial({
                color: cantonalColors[(p + (zSign > 0 ? 2 : 0)) % cantonalColors.length],
                roughness: 0.62,
                side: THREE.DoubleSide,
              });
        const flagCloth = new THREE.Mesh(new THREE.PlaneGeometry(0.105, 0.068), flagMat);
        flagCloth.position.set(fx - 0.042, 0.59, zSign * (0.255 + 0.025));
        flagCloth.rotation.y = zSign * 0.45;
        group.add(pole, flagCloth);
      }
    }

    // 2f. Iconic Tall Red-and-Green Curved Vertical Totem Sculpture + "EPMT-SD" LED Sign (wiki_2_Parque_Zaracay.jpg)
    const totemX = 0.98;
    const totemZ = -0.94;
    const totemGreenMat = new THREE.MeshStandardMaterial({ color: 0x058c42, roughness: 0.38, metalness: 0.25 });
    const totemRedMat = new THREE.MeshStandardMaterial({ color: 0xd91c1c, roughness: 0.38, metalness: 0.25 });
    const totemBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.14), stoneCurbMat);
    totemBase.position.set(totemX, 0.09, totemZ);
    const redCurve = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 8, 16, Math.PI * 0.85), totemRedMat);
    redCurve.position.set(totemX, 0.36, totemZ + 0.02);
    redCurve.rotation.z = Math.PI * 0.55;
    const greenCurve = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.026, 8, 16, Math.PI * 0.88), totemGreenMat);
    greenCurve.position.set(totemX, 0.37, totemZ - 0.02);
    greenCurve.rotation.z = -Math.PI * 0.42;
    group.add(totemBase, redCurve, greenCurve);

    // Adjacent black metallic "EPMT-SD" LED gantry panel
    const epmtPost = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.56, 6), lampPoleMat);
    epmtPost.position.set(totemX + 0.11, 0.34, totemZ - 0.14);
    const epmtFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.105, 0.34),
      [
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.epmtSdSign, roughness: 0.35 }),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.epmtSdSign, roughness: 0.35 }),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
      ],
    );
    epmtFrame.position.set(totemX + 0.11, 0.59, totemZ - 0.14);
    group.add(epmtPost, epmtFrame);

    // 3. Iconic Curved White Steel-and-Translucent-Glass Arched Pergola Tunnel
    // Spans the central walkway directly between the Monumento (x = -0.32) and the West edge facing Iglesia Matriz (x = -1.16)
    const pergolaStart = -0.34;
    const pergolaEnd = -1.14;
    const pergolaLen = pergolaStart - pergolaEnd;
    const pergolaMidX = (pergolaStart + pergolaEnd) * 0.5;
    const archRadius = 0.26;
    const archCenterY = 0.13;

    // Translucent curved white canopy vault
    const canopyGeo = new THREE.CylinderGeometry(
      archRadius,
      archRadius,
      pergolaLen,
      16,
      1,
      true,
      0,
      Math.PI,
    );
    // Align cylinder axis along X with arch opening upward (+Y)
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.rotateX(-Math.PI / 2);
    const canopyMesh = new THREE.Mesh(canopyGeo, pergolaGlassMat);
    canopyMesh.position.set(pergolaMidX, archCenterY, 0);
    group.add(canopyMesh);

    // 9 Structural White Metal Arch Ribs + Support Posts
    const ribGeo = new THREE.TorusGeometry(archRadius + 0.008, 0.012, 6, 18, Math.PI);
    ribGeo.rotateY(Math.PI / 2);
    const postGeo = new THREE.CylinderGeometry(0.012, 0.014, archCenterY + 0.04, 6);
    for (let r = 0; r < 9; r++) {
      const rx = pergolaEnd + (r / 8) * pergolaLen;
      const rib = new THREE.Mesh(ribGeo, pergolaSteelMat);
      rib.position.set(rx, archCenterY, 0);
      group.add(rib);

      if (r % 2 === 0) {
        for (const zSign of [-1, 1]) {
          const post = new THREE.Mesh(postGeo, pergolaSteelMat);
          post.position.set(rx, archCenterY * 0.5 + 0.03, zSign * archRadius);
          group.add(post);
        }
      }
    }
    // Longitudinal metal purlins along the curved arch vault
    const purlinGeo = new THREE.CylinderGeometry(0.007, 0.007, pergolaLen + 0.02, 5);
    purlinGeo.rotateZ(Math.PI / 2);
    for (const ang of [0.22, 0.55, 0.9, 1.25, 1.57, 1.89, 2.24, 2.59, 2.92]) {
      const purlin = new THREE.Mesh(purlinGeo, pergolaSteelMat);
      purlin.position.set(
        pergolaMidX,
        archCenterY + Math.sin(ang) * (archRadius + 0.01),
        Math.cos(ang) * (archRadius + 0.01),
      );
      group.add(purlin);
    }

    // 4. Four Geometric Raised Manicured Green & Magenta-Flowered Garden Beds framing the radial walkways
    const bedPolygons: [number, number][][] = [
      // Foreground-Right (North-East quadrant)
      [
        [0.48, -0.58],
        [1.08, -0.28],
        [1.08, -1.16],
        [0.24, -1.16],
      ],
      // Foreground-Left (South-East quadrant)
      [
        [0.48, 0.58],
        [1.08, 0.28],
        [1.08, 1.16],
        [0.24, 1.16],
      ],
      // Mid-Right (North-West quadrant flanking right side of white pergola)
      [
        [-0.22, -0.44],
        [-1.08, -0.44],
        [-1.08, -1.16],
        [-0.08, -1.16],
      ],
      // Mid-Left (South-West quadrant flanking left side of white pergola)
      [
        [-0.22, 0.44],
        [-1.08, 0.44],
        [-1.08, 1.16],
        [-0.08, 1.16],
      ],
    ];
    for (const poly of bedPolygons) {
      group.add(
        buildZaracayGardenBed(
          poly,
          stoneCurbMat,
          lawnMat,
          limeHedgeMat,
          magentaFlowerMat,
          yellowFlowerMat,
        ),
      );
    }

    // 5. Modern Slender Grey Disc-Top Park Lamp Posts (exact style seen in Parque Zaracay photo!)
    const lampPositions: [number, number][] = [
      [0.82, -0.26],
      [0.82, 0.26],
      [0.22, -0.78],
      [0.22, 0.78],
      [-0.55, -0.72],
      [-0.55, 0.72],
    ];
    for (const [lx, lz] of lampPositions) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.015, 0.46, 6), lampPoleMat);
      pole.position.set(lx, 0.28, lz);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.032, 0.022, 12), lampDiscMat);
      disc.position.set(lx, 0.51, lz);
      group.add(pole, disc);
    }

    // 6. Concrete Park Benches along the walkways (with grounded legs)
    const benchPositions: [number, number, number][] = [
      [0.72, -0.48, 0.52],
      [0.72, 0.48, -0.52],
      [-0.26, -0.68, 0.1],
      [-0.26, 0.68, -0.1],
      [0.12, -0.96, 0.0],
      [0.12, 0.96, Math.PI],
    ];
    for (const [bx, bz, rot] of benchPositions) {
      const benchGrp = new THREE.Group();
      benchGrp.position.set(bx, 0.065, bz);
      benchGrp.rotation.y = rot;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.065), lightStoneMat);
      seat.position.y = 0.036;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.034, 0.056), stoneCurbMat);
      legL.position.set(-0.065, 0.017, 0);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.034, 0.056), stoneCurbMat);
      legR.position.set(0.065, 0.017, 0);
      benchGrp.add(seat, legL, legR);
      group.add(benchGrp);
    }

    // 7. Iconic Broad-Canopy Tropical Shade Trees framing the exact left & right sides of the photo
    // Positioned cleanly so Banco Pichincha, the curved white pergola & the radial beds remain crystal clear!
    const parkTrees: Array<[number, number, number, boolean]> = [
      [-0.64, 0.84, 1.02, false], // Lush spreading tree framing Banco Pichincha on left-mid
      [0.32, 1.14, 0.95, true], // Broad left-foreground framing tree
      [-0.76, -0.76, 0.96, true], // Dark dense tree flanking right wing of Iglesia Matriz
      [-0.38, -1.12, 0.92, false], // Right-mid park shade canopy
    ];
    for (const [tx, tz, sc, dark] of parkTrees) {
      const tree = buildBroadParkTree(sc, dark, textures);
      tree.position.set(tx, 0.07, tz);
      group.add(tree);
    }
  } else if (spec.kind === 'terracotta_wing') {
    // Authentic U.E. Marista Pío XII matching ue_marista_pio_xii.jpg:
    // White classroom wings with dark-navy lower dado + terracotta corrugated roofs,
    // and (on wider southern block) the iconic curved arched terracotta coliseum canopy over sky-blue & teal basketball courts with orange hoop poles!
    const w = spec.widthM;
    const d = spec.depthM;
    const h = spec.heightM;
    const maristaWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78 });
    const maristaNavyMat = new THREE.MeshStandardMaterial({ color: 0x14213d, roughness: 0.62, metalness: 0.18 });
    const maristaRoofMat = new THREE.MeshStandardMaterial({
      color: 0x9e4c3b,
      map: textures.roofTerracotta,
      bumpMap: textures.roofBump,
      bumpScale: 0.02,
      roughness: 0.72,
      metalness: 0.16,
      side: THREE.DoubleSide,
    });
    const winRibbonMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.38 });
    const orangePoleMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.28 });
    const whiteBoardMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });

    if (d >= 0.55) {
      // Southern main patio block: Sky-blue & teal painted basketball court + curved arched terracotta steel coliseum canopy + flanking classroom wing!
      const courtSlab = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.05, d),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.86 }),
      );
      courtSlab.position.y = 0.025;
      const blueCourt = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.54, 0.012, d * 0.62),
        new THREE.MeshStandardMaterial({ color: 0x3b82c4, roughness: 0.82 }),
      );
      blueCourt.position.set(-w * 0.18, 0.054, d * 0.12);
      const tealCourt = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.34, 0.012, d * 0.62),
        new THREE.MeshStandardMaterial({ color: 0x2f7a6d, roughness: 0.82 }),
      );
      tealCourt.position.set(w * 0.28, 0.054, d * 0.12);
      const courtLine = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, d * 0.6), whiteBoardMat);
      courtLine.position.set(-w * 0.18, 0.056, d * 0.12);
      group.add(courtSlab, blueCourt, tealCourt, courtLine);

      // Iconic curved arched terracotta-brown corrugated steel canopy ("cancha cubierta") on tall dark-navy steel columns
      const canopyW = w * 0.68;
      const canopySpan = d * 0.56;
      const colH = h * 0.72;
      for (const cx of [-canopyW * 0.46, -canopyW * 0.15, canopyW * 0.15, canopyW * 0.46]) {
        for (const cz of [-canopySpan * 0.46, canopySpan * 0.46]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.022, colH, 0.022), maristaNavyMat);
          col.position.set(-w * 0.12 + cx, 0.05 + colH * 0.5, d * 0.12 + cz);
          group.add(col);
        }
        // Dark steel cross-truss tying columns
        const truss = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, canopySpan), maristaNavyMat);
        truss.position.set(-w * 0.12 + cx, 0.05 + colH, d * 0.12);
        group.add(truss);
      }
      // Curved vaulted terracotta canopy sheet
      const archR = canopySpan * 0.78;
      const vaultGeo = new THREE.CylinderGeometry(
        archR,
        archR,
        canopyW * 1.04,
        14,
        1,
        true,
        -Math.PI * 0.24,
        Math.PI * 0.48,
      );
      vaultGeo.rotateZ(Math.PI / 2);
      const vaultMesh = new THREE.Mesh(vaultGeo, maristaRoofMat);
      vaultMesh.position.set(-w * 0.12, 0.05 + colH - archR * 0.72, d * 0.12);
      group.add(vaultMesh);

      // Curved bright-orange basketball hoop poles + white backboards facing the courts (matching photo!)
      for (const [hx, hz, dir] of [
        [-w * 0.44, d * 0.12, 1],
        [w * 0.08, d * 0.12, -1],
        [w * 0.43, d * 0.12, -1],
      ] as Array<[number, number, number]>) {
        const hoopPost = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.22, 6), orangePoleMat);
        hoopPost.position.set(hx, 0.16, hz);
        const hoopArm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.016, 0.016), orangePoleMat);
        hoopArm.position.set(hx + dir * 0.025, 0.265, hz);
        const backboard = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.075, 0.105), whiteBoardMat);
        backboard.position.set(hx + dir * 0.052, 0.275, hz);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 10), orangePoleMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(hx + dir * 0.07, 0.25, hz);
        group.add(hoopPost, hoopArm, backboard, rim);
      }

      // Flanking 1-story white-and-navy-dado Marista classroom wing along back north edge (-Z)
      const wingH = h * 0.56;
      const wingD = d * 0.26;
      const wingZ = -d * 0.36;
      const wingUpper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, wingH * 0.62, wingD), maristaWhiteMat);
      wingUpper.position.set(0, 0.05 + wingH * 0.69, wingZ);
      const wingDado = new THREE.Mesh(new THREE.BoxGeometry(w * 0.965, wingH * 0.38, wingD * 1.01), maristaNavyMat);
      wingDado.position.set(0, 0.05 + wingH * 0.19, wingZ);
      const wingWins = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, wingH * 0.26, wingD + 0.012), winRibbonMat);
      wingWins.position.set(0, 0.05 + wingH * 0.58, wingZ);
      const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.032, wingD * 1.32), maristaRoofMat);
      wingRoof.position.set(0, 0.05 + wingH + 0.04, wingZ + 0.02);
      wingRoof.rotation.x = 0.18;
      group.add(wingUpper, wingDado, wingWins, wingRoof);
    } else {
      // Northern 1-story Marista classroom wing (white upper wall + dark-navy dado + dark ribbon windows + terracotta gable roof + AC unit)
      const lowerDado = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.38, d), maristaNavyMat);
      lowerDado.position.y = h * 0.19;
      const upperWall = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.62, d), maristaWhiteMat);
      upperWall.position.y = h * 0.69;
      const windowBand = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.26, d + 0.014), winRibbonMat);
      windowBand.position.y = h * 0.62;
      const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.065, 0.05), whiteBoardMat);
      acBox.position.set(w * 0.24, h * 0.86, d * 0.52);
      group.add(lowerDado, upperWall, windowBand, acBox);

      const pitchH = h * 0.28;
      const panelGeo = new THREE.BoxGeometry(w * 1.06, 0.042, d * 0.64);
      const roofN = new THREE.Mesh(panelGeo, maristaRoofMat);
      roofN.position.set(0, h + pitchH * 0.42, -d * 0.26);
      roofN.rotation.x = 0.26;
      const roofS = new THREE.Mesh(panelGeo, maristaRoofMat);
      roofS.position.set(0, h + pitchH * 0.42, d * 0.26);
      roofS.rotation.x = -0.26;
      group.add(roofN, roofS);
    }
  } else if (spec.kind === 'pitched') {
    const commMat = new THREE.MeshStandardMaterial({
      color: spec.wallHex,
      map: textures.facadeCommercial,
      bumpMap: textures.facadeBump,
      bumpScale: 0.02,
      roughness: 0.78,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM), commMat);
    body.position.y = spec.heightM * 0.5;
    group.add(body);

    const pitchH = spec.heightM * 0.26;
    const panelGeo = new THREE.BoxGeometry(spec.widthM * 1.06, 0.06, spec.depthM * 0.56);
    const roofN = new THREE.Mesh(panelGeo, zincMat);
    roofN.position.set(0, spec.heightM + pitchH * 0.42, -spec.depthM * 0.25);
    roofN.rotation.x = 0.22;
    const roofS = new THREE.Mesh(panelGeo, zincMat);
    roofS.position.set(0, spec.heightM + pitchH * 0.42, spec.depthM * 0.25);
    roofS.rotation.x = -0.22;
    group.add(roofN, roofS);
  } else if (spec.kind === 'tuti_store') {
    // Authentic Ecuadorian Supermercado TuTi (cobalt royal blue + yellow band + glass storefront + parking bay)
    const frontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.tutiFacade,
      roughness: 0.46,
      metalness: 0.12,
    });
    const sideBlueMat = new THREE.MeshStandardMaterial({
      color: 0x0f4c9c,
      roughness: 0.56,
      metalness: 0.1,
    });
    const yellowTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x854d0e,
      emissiveIntensity: 0.16,
      roughness: 0.35,
    });
    const whiteSideMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
    const parkingMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });

    // Main commercial store volume (front & back textured with crisp TuTi signage so visible from any angle!)
    const storeBody = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
      [frontMat, frontMat, whiteSideMat, whiteSideMat, frontMat, frontMat],
    );
    storeBody.position.y = spec.heightM * 0.5;
    group.add(storeBody);

    // Projecting royal-blue upper parapet fascia & bright yellow lower cornice band
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.04, 0.12, spec.depthM * 1.04),
      sideBlueMat,
    );
    fascia.position.y = spec.heightM + 0.04;
    const yellowBand = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.055, 0.032, spec.depthM * 1.055),
      yellowTrimMat,
    );
    yellowBand.position.y = spec.heightM - 0.02;
    group.add(fascia, yellowBand);

    // Rooftop commercial HVAC units + metal deck roof
    const roofDeck = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.96, 0.03, spec.depthM * 0.96),
      zincMat,
    );
    roofDeck.position.y = spec.heightM + 0.085;
    const hvac = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.07, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55 }),
    );
    hvac.position.set(-spec.widthM * 0.18, spec.heightM + 0.135, -spec.depthM * 0.1);
    group.add(roofDeck, hvac);

    // Compact front paved customer apron pad
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.08, 0.024, spec.depthM * 1.18),
      parkingMat,
    );
    apron.position.set(0, 0.012, 0.02);
    group.add(apron);
  } else if (spec.kind === 'banco_pacifico') {
    // Banco del Pacífico (Av. Quito 127): 3-story brushed silver-grey Alucobond + corporate blue panels
    const bpMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bancoPacificoFacade,
      roughness: 0.36,
      metalness: 0.32,
    });
    const alucoMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.34,
      metalness: 0.45,
    });
    const corpBlueMat = new THREE.MeshStandardMaterial({
      color: 0x0056a4,
      roughness: 0.38,
      metalness: 0.25,
    });

    const mainBox = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
      [bpMat, alucoMat, alucoMat, alucoMat, bpMat, bpMat],
    );
    mainBox.position.y = spec.heightM * 0.5;
    // Corporate blue vertical architectural fin & roof cornice trim
    const blueFin = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, spec.heightM + 0.08, spec.depthM * 1.05),
      corpBlueMat,
    );
    blueFin.position.set(-spec.widthM * 0.46, spec.heightM * 0.5 + 0.04, 0);
    const roofParapet = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.04, 0.07, spec.depthM * 1.04),
      alucoMat,
    );
    roofParapet.position.y = spec.heightM + 0.035;
    const mechPenthouse = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.42, 0.14, spec.depthM * 0.44),
      alucoMat,
    );
    mechPenthouse.position.set(spec.widthM * 0.12, spec.heightM + 0.12, -spec.depthM * 0.08);
    group.add(mainBox, blueFin, roofParapet, mechPenthouse);
  } else if (spec.kind === 'botica_sto_domingo') {
    // Botica Santo Domingo (Esq. Av. Quito x Av. de los Tsáchilas): 3-story white & green corner pharmacy
    const boticaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.boticaFacade,
      roughness: 0.72,
      metalness: 0.04,
    });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.52 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78 });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
      [boticaMat, boticaMat, whiteMat, whiteMat, boticaMat, boticaMat],
    );
    body.position.y = spec.heightM * 0.5;
    // Projecting pharmacy-green corner awning above open ground-floor counter
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.08, 0.045, spec.depthM * 1.08),
      greenMat,
    );
    awning.position.y = spec.heightM * 0.34;
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.03, 0.06, spec.depthM * 1.03),
      greenMat,
    );
    roofCap.position.y = spec.heightM + 0.03;
    const waterTank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 }),
    );
    waterTank.position.set(-spec.widthM * 0.2, spec.heightM + 0.1, -spec.depthM * 0.14);
    group.add(body, awning, roofCap, waterTank);
  } else if (spec.kind === 'banco_guayaquil') {
    // Banco Guayaquil (Redondel Pío XII): modern 2-story corporate magenta & white building
    const bgMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bancoGuayaquilFacade,
      roughness: 0.38,
      metalness: 0.22,
    });
    const magentaMat = new THREE.MeshStandardMaterial({
      color: 0xd91b7a,
      roughness: 0.38,
      metalness: 0.18,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
      [bgMat, bgMat, whiteMat, whiteMat, bgMat, bgMat],
    );
    body.position.y = spec.heightM * 0.5;
    // Signature magenta corporate roof fascia wrap + corner pillar
    const topWrap = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.04, 0.11, spec.depthM * 1.04),
      magentaMat,
    );
    topWrap.position.y = spec.heightM + 0.04;
    const cornerPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, spec.heightM + 0.1, 0.11),
      magentaMat,
    );
    cornerPillar.position.set(-spec.widthM * 0.48, spec.heightM * 0.5 + 0.04, spec.depthM * 0.48);
    group.add(body, topWrap, cornerPillar);
  } else if (spec.kind === 'plaza_artista') {
    // EXACT Mirador Plaza del Artista & Parque Lineal Río Pove (101–111 C. Río Pilatón & 832 Galápagos photos!)
    const paverMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.terracottaPaver,
      roughness: 0.88,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x262930,
      roughness: 0.46,
      metalness: 0.65,
    });
    const roofTrimMat = new THREE.MeshStandardMaterial({
      color: 0xb8ad74,
      roughness: 0.58,
      metalness: 0.24,
    });
    const roofUnderMat = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      roughness: 0.72,
    });
    const galvRailMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.35,
      metalness: 0.72,
    });
    const glassShaftMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.18,
      metalness: 0.45,
      transparent: true,
      opacity: 0.72,
    });
    const muralMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.muralParqueLineal,
      roughness: 0.82,
    });
    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.plazaArtistaBanner,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });

    const w = spec.widthM;
    const d = spec.depthM;
    const terraceY = 0.24;

    // 1. Elevated terracotta-brick overlook terrace deck + colorful mural retaining wall facing Río Pove (+Z)
    const baseWall = new THREE.Mesh(
      new THREE.BoxGeometry(w, terraceY + 0.38, d),
      [
        new THREE.MeshStandardMaterial({ color: 0x8b929a, map: textures.concreteWeathered, roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ color: 0x8b929a, map: textures.concreteWeathered, roughness: 0.9 }),
        paverMat,
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.95 }),
        muralMat, // +Z overlooking Av. Galápagos & Río Pove!
        new THREE.MeshStandardMaterial({ color: 0x9ca3af, map: textures.concreteWeathered, roughness: 0.9 }),
      ],
    );
    baseWall.position.y = (terraceY - 0.38) * 0.5;
    group.add(baseWall);

    // 2. Iconic dark-steel cantilevered pergola canopy roof with angled I-beam columns (photo 13!)
    const colPositions = [-w * 0.36, -w * 0.08, w * 0.26];
    for (const cx of colPositions) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.34, 0.036), darkSteelMat);
      col.position.set(cx, terraceY + 0.17, 0.02);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.15, 0.024), darkSteelMat);
      brace.position.set(cx, terraceY + 0.28, -0.06);
      brace.rotation.x = 0.62;
      group.add(col, brace);
    }
    const canopyTop = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.92, 0.028, d * 0.54),
      [roofTrimMat, roofTrimMat, darkSteelMat, roofUnderMat, roofTrimMat, roofTrimMat],
    );
    canopyTop.position.set(-0.02, terraceY + 0.34, 0.02);
    canopyTop.rotation.x = -0.06;
    group.add(canopyTop);

    // "PLAZA DEL ARTISTA - Santo Domingo" billboard mounted above right side of canopy (exact match to photo 13!)
    const billboard = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.155), bannerMat);
    billboard.position.set(w * 0.18, terraceY + 0.435, 0.02);
    group.add(billboard);

    // 3. 4-bar horizontal galvanized steel overlook railings along the south (+Z) terrace edge
    const railLen = w * 0.98;
    const railGeo = new THREE.CylinderGeometry(0.007, 0.007, railLen, 6);
    railGeo.rotateZ(Math.PI / 2);
    for (const ry of [0.055, 0.09, 0.125, 0.16]) {
      const rail = new THREE.Mesh(railGeo, galvRailMat);
      rail.position.set(0, terraceY + ry, d * 0.48);
      group.add(rail);
    }
    for (let i = 0; i < 6; i++) {
      const rx = (i / 5 - 0.5) * railLen;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.17, 0.015), darkSteelMat);
      post.position.set(rx, terraceY + 0.085, d * 0.48);
      group.add(post);
    }

    // 4. Iconic dark-steel & glass panoramic elevator tower descending to Av. Galápagos (photos 2 & 16!)
    const elevX = -w * 0.38;
    const elevH = 0.62;
    const elevGlass = new THREE.Mesh(new THREE.BoxGeometry(0.18, elevH, 0.18), glassShaftMat);
    elevGlass.position.set(elevX, terraceY + 0.12, d * 0.36);
    // Steel mullion corner pillars around glass elevator shaft
    for (const ox of [-0.085, 0.085]) {
      for (const oz of [-0.085, 0.085]) {
        const frameCol = new THREE.Mesh(new THREE.BoxGeometry(0.018, elevH + 0.04, 0.018), darkSteelMat);
        frameCol.position.set(elevX + ox, terraceY + 0.12, d * 0.36 + oz);
        group.add(frameCol);
      }
    }
    const elevRoof = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.024, 0.24), roofUnderMat);
    elevRoof.position.set(elevX, terraceY + 0.12 + elevH * 0.5 + 0.015, d * 0.36);
    group.add(elevGlass, elevRoof);
  } else if (spec.kind === 'fybeca_store') {
    // Farmacias Fybeca (Av. Quito & Av. de los Tsáchilas) deep navy blue corner building (photo 7!)
    const fybMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.fybecaFacade,
      roughness: 0.55,
      metalness: 0.08,
    });
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x17387a, roughness: 0.52 });
    const concreteTop = new THREE.MeshStandardMaterial({ color: 0xb8b2a8, roughness: 0.85 });
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
      [fybMat, fybMat, concreteTop, concreteTop, fybMat, fybMat],
    );
    body.position.y = spec.heightM * 0.5;
    const signBand = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.04, 0.08, spec.depthM * 1.04),
      navyMat,
    );
    signBand.position.y = spec.heightM * 0.44;
    const redTrim = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.05, 0.022, spec.depthM * 1.05),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
    );
    redTrim.position.y = spec.heightM * 0.39;
    group.add(body, signBand, redTrim);
  } else if (spec.kind === 'digital_photo') {
    // Digital Photo Express / Konica royal-blue 2-story corner building (photo 4!)
    const digiMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.digitalPhotoFacade,
      roughness: 0.46,
      metalness: 0.12,
    });
    const royalMat = new THREE.MeshStandardMaterial({ color: 0x1d32a8, roughness: 0.44 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
      [digiMat, digiMat, roofMat, roofMat, digiMat, digiMat],
    );
    body.position.y = spec.heightM * 0.5;
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.04, 0.09, spec.depthM * 1.04),
      royalMat,
    );
    fascia.position.y = spec.heightM - 0.04;
    group.add(body, fascia);
  } else if (spec.kind === 'comandato_store') {
    // Comandato & Moto Power vibrant Av. Quito retail block (photos 9–12!)
    const comMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.comandatoFacade,
      roughness: 0.5,
      metalness: 0.1,
    });
    const greenCap = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.58 });
    const orangeCap = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.54 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
      [comMat, comMat, roofMat, roofMat, comMat, comMat],
    );
    body.position.y = spec.heightM * 0.5;
    const trimL = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.54, 0.06, spec.depthM * 1.04),
      greenCap,
    );
    trimL.position.set(-spec.widthM * 0.24, spec.heightM + 0.02, 0);
    const trimR = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.5, 0.06, spec.depthM * 1.04),
      orangeCap,
    );
    trimR.position.set(spec.widthM * 0.26, spec.heightM + 0.02, 0);
    group.add(body, trimL, trimR);
  } else if (spec.kind === 'plaza_el_colono') {
    // Plaza El Colono y Espacio Artesanal (El Diario 2026 & regeneración urbana Río Pove):
    // Multi-level terraced plaza + Monumento a El Colono + covered artisan stalls pavilion + Tsáchila/colono accents
    const w = spec.widthM;
    const d = spec.depthM;
    const deckH = 0.16;

    const paverMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.terracottaPaver,
      roughness: 0.88,
      metalness: 0.04,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: textures.concreteWeathered,
      roughness: 0.88,
      metalness: 0.04,
    });
    const muralMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.muralParqueLineal,
      roughness: 0.82,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x263140,
      roughness: 0.36,
      metalness: 0.78,
    });
    const whiteCanopyMat = new THREE.MeshStandardMaterial({
      color: 0xf4f6f8,
      roughness: 0.52,
      metalness: 0.12,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x5c4a32,
      roughness: 0.34,
      metalness: 0.82,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x8b5a2b,
      roughness: 0.84,
      metalness: 0.04,
    });
    const planterGrassMat = new THREE.MeshStandardMaterial({
      color: 0x3b7a38,
      roughness: 0.92,
    });

    // 1. Terraced plaza deck with mural retaining face overlooking Río Pove (+Z)
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(w, deckH + 0.24, d),
      [concreteMat, concreteMat, paverMat, concreteMat, muralMat, concreteMat],
    );
    deck.position.y = (deckH - 0.24) * 0.5;
    group.add(deck);

    // 2. Stepped granite & concrete monument pedestal + Monumento a El Colono (west side of plaza)
    const monX = -w * 0.28;
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.16, 0.08, 8), concreteMat);
    pedBase.position.set(monX, deckH + 0.04, 0.0);
    const pedMid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), concreteMat);
    pedMid.position.set(monX, deckH + 0.19, 0.0);
    // Bronze pioneer figure (torso + legs + wide brim hat + raised arm/machete silhouette)
    const figureLegs = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.11, 8), bronzeMat);
    figureLegs.position.set(monX, deckH + 0.355, 0.0);
    const figureTorso = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.042), bronzeMat);
    figureTorso.position.set(monX, deckH + 0.45, 0.0);
    const figureHead = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), bronzeMat);
    figureHead.position.set(monX, deckH + 0.522, 0.0);
    const pioneerHat = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.052, 0.018, 10), bronzeMat);
    pioneerHat.position.set(monX, deckH + 0.545, 0.0);
    const raisedArm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.085, 0.018), bronzeMat);
    raisedArm.position.set(monX + 0.046, deckH + 0.495, 0.01);
    raisedArm.rotation.z = -0.45;
    group.add(pedBase, pedMid, figureLegs, figureTorso, figureHead, pioneerHat, raisedArm);

    // 3. Espacio Artesanal Cubierto (east half): steel pavilion + pitched bright canopy + 3 wooden craft kiosks
    const pavX = w * 0.16;
    const pavW = w * 0.52;
    const pavD = d * 0.62;
    const colOffsets = [
      [-pavW * 0.44, -pavD * 0.42],
      [pavW * 0.44, -pavD * 0.42],
      [-pavW * 0.44, pavD * 0.42],
      [pavW * 0.44, pavD * 0.42],
    ];
    for (const [ox, oz] of colOffsets) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.32, 8), darkSteelMat);
      col.position.set(pavX + ox, deckH + 0.16, oz);
      group.add(col);
    }
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(pavW * 1.06, 0.024, pavD * 1.08), whiteCanopyMat);
    canopyRoof.position.set(pavX, deckH + 0.33, 0);
    canopyRoof.rotation.x = -0.07;
    // Colorful Tsáchila accent fascia strip along canopy front
    const tsachilaStripColors = [0xdc2626, 0xf59e0b, 0x15803d, 0x1d4ed8];
    for (let s = 0; s < tsachilaStripColors.length; s++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(pavW * 0.25, 0.022, 0.014),
        new THREE.MeshStandardMaterial({ color: tsachilaStripColors[s], roughness: 0.58 }),
      );
      strip.position.set(pavX + (s - 1.5) * (pavW * 0.255), deckH + 0.312, pavD * 0.54);
      group.add(strip);
    }
    group.add(canopyRoof);

    // 3 wooden artisan craft display tables under canopy
    for (let k = -1; k <= 1; k++) {
      const stall = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.12), woodMat);
      stall.position.set(pavX + k * 0.155, deckH + 0.042, 0.02);
      const goods = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.032, 0.09),
        new THREE.MeshStandardMaterial({
          color: k === 0 ? 0xe11d48 : k < 0 ? 0x0284c7 : 0xd97706,
          roughness: 0.72,
        }),
      );
      goods.position.set(pavX + k * 0.155, deckH + 0.1, 0.02);
      group.add(stall, goods);
    }

    // 4. Stepped concrete access stair & raised green planter edging
    for (let st = 0; st < 3; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.055), concreteMat);
      step.position.set(-w * 0.04, deckH - 0.02 - st * 0.045, d * 0.49 + st * 0.045);
      group.add(step);
    }
    const planter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, 0.055, 0.09), concreteMat);
    planter.position.set(-w * 0.28, deckH + 0.028, -d * 0.38);
    const planterFoliage = new THREE.Mesh(new THREE.BoxGeometry(w * 0.25, 0.045, 0.065), planterGrassMat);
    planterFoliage.position.set(-w * 0.28, deckH + 0.062, -d * 0.38);
    group.add(planter, planterFoliage);
  } else if (spec.kind === 'zaracay_2_plaza') {
    // Espacio Abierto y Cancha Comunitaria Zaracay 2 (El Diario 2021):
    // Multi-sport painted concrete court + basketball/indorfútbol goals + 3-tier community bleachers + floodlights
    const w = spec.widthM;
    const d = spec.depthM;
    const slabH = 0.08;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0xc2c8cf,
      map: textures.concreteWeathered,
      roughness: 0.9,
      metalness: 0.04,
    });
    const courtBlueMat = new THREE.MeshStandardMaterial({
      color: 0x2563a8,
      roughness: 0.82,
      metalness: 0.04,
    });
    const courtBorderMat = new THREE.MeshStandardMaterial({
      color: 0x3b6e52,
      roughness: 0.86,
      metalness: 0.04,
    });
    const lineWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.72,
    });
    const galvSteelMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.32,
      metalness: 0.82,
    });
    const bleacherRoofMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.56,
      metalness: 0.26,
    });

    // 1. Level concrete terrace base + painted multi-sport court surface
    const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(w, slabH, d), concreteMat);
    baseSlab.position.y = slabH * 0.5;
    const courtOuter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.015, d * 0.68), courtBorderMat);
    courtOuter.position.set(0, slabH + 0.008, 0.05);
    const courtInner = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.016, d * 0.56), courtBlueMat);
    courtInner.position.set(0, slabH + 0.012, 0.05);
    const centerLine = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.017, d * 0.56), lineWhiteMat);
    centerLine.position.set(0, slabH + 0.015, 0.05);
    const centerRing = new THREE.Mesh(new THREE.RingGeometry(0.065, 0.078, 18), lineWhiteMat);
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.set(0, slabH + 0.022, 0.05);
    group.add(baseSlab, courtOuter, courtInner, centerLine, centerRing);

    // 2. Dual indorfútbol/basketball steel goal structures at East & West ends
    for (const side of [-1, 1]) {
      const gx = side * w * 0.375;
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 6), galvSteelMat);
      postL.position.set(gx, slabH + 0.065, 0.05 - 0.075);
      const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 6), galvSteelMat);
      postR.position.set(gx, slabH + 0.065, 0.05 + 0.075);
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), galvSteelMat);
      crossbar.rotation.x = Math.PI / 2;
      crossbar.position.set(gx, slabH + 0.13, 0.05);
      const hoopPole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.26, 6), galvSteelMat);
      hoopPole.position.set(gx + side * 0.022, slabH + 0.13, 0.05);
      const backboard = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.085, 0.12), lineWhiteMat);
      backboard.position.set(gx, slabH + 0.23, 0.05);
      group.add(postL, postR, crossbar, hoopPole, backboard);
    }

    // 3. 3-tier neighborhood concrete bleachers (graderío) + blue zinc shade canopy on north edge (-Z)
    for (let tier = 0; tier < 3; tier++) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.042, 0.055), concreteMat);
      bench.position.set(0, slabH + 0.025 + tier * 0.042, -d * 0.32 - tier * 0.042);
      group.add(bench);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.02, 0.19), bleacherRoofMat);
    canopy.position.set(0, slabH + 0.28, -d * 0.36);
    canopy.rotation.x = 0.14;
    for (const px of [-w * 0.32, 0, w * 0.32]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.26, 6), galvSteelMat);
      col.position.set(px, slabH + 0.14, -d * 0.41);
      group.add(col);
    }
    group.add(canopy);

    // 4. Perimeter community floodlight poles & low galvanized ball-stop posts
    for (const [lx, lz] of [
      [-w * 0.45, -d * 0.24],
      [w * 0.45, -d * 0.24],
      [-w * 0.45, d * 0.42],
      [w * 0.45, d * 0.42],
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.42, 6), galvSteelMat);
      pole.position.set(lx, slabH + 0.21, lz);
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.024, 0.03),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35, metalness: 0.2 }),
      );
      lamp.position.set(lx, slabH + 0.42, lz);
      group.add(pole, lamp);
    }
  } else if (spec.kind === 'supermaxi_store') {
    // Supermaxi Santo Domingo (Av. Quito) matching supermaxi_santo_domingo_av_quito.jpg:
    // +Z faces Av. Quito: reddish interlocking-brick parking forecourt + charcoal-grid frosted entrance with bold red "SUPERMAXI" sign
    // + silver corrugated skylight roof + left black-frame rooftop HVAC bay + right clean white parapet wall!
    const w = spec.widthM;
    const d = spec.depthM;
    const h = spec.heightM;

    const whiteWallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
    const charcoalSteelMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.42, metalness: 0.52 });
    const silverRoofMat = new THREE.MeshStandardMaterial({
      color: 0xa2abb5,
      map: textures.roofZinc,
      bumpMap: textures.roofBump,
      bumpScale: 0.02,
      roughness: 0.44,
      metalness: 0.48,
    });
    const skylightMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.08 });
    const darkGlassMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.22, metalness: 0.45 });
    const brickParkMat = new THREE.MeshStandardMaterial({
      color: 0xd4a498,
      map: textures.terracottaPaver,
      roughness: 0.88,
    });
    const supermaxiFrontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.supermaxiFacade,
      roughness: 0.36,
      metalness: 0.22,
    });

    // 1. Rear Main Supermarket Warehouse Volume (-Z half) with large pitched corrugated silver roof & 3 skylight strips
    const hallD = d * 0.56;
    const hallZ = -d * 0.2;
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.82, hallD), whiteWallMat);
    hallBody.position.set(0, h * 0.41, hallZ);
    const hallRoof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.036, hallD * 1.06), silverRoofMat);
    hallRoof.position.set(0, h * 0.84, hallZ);
    hallRoof.rotation.x = 0.08;
    group.add(hallBody, hallRoof);

    // 3 translucent white skylight strips + 4 little white vent domes along the silver roof
    for (const sx of [w * 0.14, w * 0.28, w * 0.4]) {
      const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.014, hallD * 0.92), skylightMat);
      skylight.position.set(sx, h * 0.865, hallZ);
      skylight.rotation.x = 0.08;
      group.add(skylight);
    }
    for (let v = 0; v < 4; v++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.032), skylightMat);
      vent.position.set(-0.04, h * 0.875 + (1.5 - v) * 0.008, hallZ - hallD * 0.3 + v * (hallD * 0.2));
      group.add(vent);
    }

    // 2. Iconic Front-Center Charcoal-Steel Grid Entrance Pavilion with Bold Red "SUPERMAXI" Signage (+Z face!)
    const entW = w * 0.4;
    const entH = h * 0.54;
    const entD = d * 0.24;
    const entZ = hallZ + hallD * 0.5 + entD * 0.34;
    const entUpper = new THREE.Mesh(
      new THREE.BoxGeometry(entW, entH, entD),
      [charcoalSteelMat, charcoalSteelMat, silverRoofMat, charcoalSteelMat, supermaxiFrontMat, charcoalSteelMat],
    );
    entUpper.position.set(0, h * 0.28 + entH * 0.5, entZ);
    // Crisp dark steel entrance recess + twin white support pillars flanking entrance
    const entRecess = new THREE.Mesh(new THREE.BoxGeometry(entW * 0.88, h * 0.28, entD * 0.72), darkGlassMat);
    entRecess.position.set(0, h * 0.14, entZ - 0.02);
    for (const px of [-entW * 0.46, entW * 0.46]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.026, h * 0.28, 0.026), whiteWallMat);
      pillar.position.set(px, h * 0.14, entZ + entD * 0.46);
      group.add(pillar);
    }
    group.add(entUpper, entRecess);

    // 3. Left & Right Lower Storefront Wings with Dark Corrugated Metal Awnings + Rooftop HVAC Units
    for (const side of [-1, 1]) {
      const wingW = w * 0.28;
      const wx = side * (entW * 0.5 + wingW * 0.5);
      const shopFront = new THREE.Mesh(new THREE.BoxGeometry(wingW, h * 0.28, 0.04), darkGlassMat);
      shopFront.position.set(wx, h * 0.14, entZ + 0.04);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(wingW * 1.02, 0.022, 0.12), charcoalSteelMat);
      awning.position.set(wx, h * 0.3, entZ + 0.07);
      awning.rotation.x = 0.22;
      group.add(shopFront, awning);
    }
    // Left rooftop black steel screen cage + 3 metallic HVAC condensers
    const hvacCage = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.28, h * 0.3, 0.018),
      charcoalSteelMat,
    );
    hvacCage.position.set(-w * 0.34, h * 0.52, entZ + 0.02);
    group.add(hvacCage);
    for (let c = 0; c < 3; c++) {
      const hvac = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.055, 0.048),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.48, metalness: 0.4 }),
      );
      hvac.position.set(-w * 0.42 + c * 0.08, h * 0.42, entZ - 0.03);
      group.add(hvac);
    }
    // Right clean white architectural parapet wall + 2 HVAC units
    const rightParapet = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, h * 0.34, 0.04), whiteWallMat);
    rightParapet.position.set(w * 0.34, h * 0.56, hallZ + hallD * 0.48);
    group.add(rightParapet);

    // 4. Reddish Interlocking-Brick Parking Forecourt (+Z) with white bays, blue handicap bay & twin green hedge medians
    const parkD = d * 0.36;
    const parkZ = d * 0.5 - parkD * 0.5;
    const forecourt = new THREE.Mesh(new THREE.BoxGeometry(w, 0.028, parkD), brickParkMat);
    forecourt.position.set(0, 0.014, parkZ);
    group.add(forecourt);

    const stripeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
    const blueBayMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x3f7d20, roughness: 0.86 });
    for (let s = -4; s <= 4; s++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, parkD * 0.62), stripeWhiteMat);
      line.position.set(s * 0.14, 0.03, parkZ + 0.02);
      group.add(line);
    }
    // Blue accessible parking stripe + twin landscaped hedge islands
    const handicapStrip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.009, parkD * 0.58), blueBayMat);
    handicapStrip.position.set(-0.14, 0.031, parkZ + 0.02);
    group.add(handicapStrip);
    for (const mx of [0.02, 0.16]) {
      const median = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, parkD * 0.55), hedgeMat);
      median.position.set(mx, 0.038, parkZ + 0.02);
      group.add(median);
    }
    // 4 compact parked shopper cars matching photo (silver, white, charcoal, red)
    const carColors = [0x475569, 0xf8fafc, 0x1e293b, 0xdc2626];
    const carXs = [-0.48, -0.34, 0.34, 0.48];
    for (let i = 0; i < carColors.length; i++) {
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.048, 0.13),
        new THREE.MeshStandardMaterial({ color: carColors[i], roughness: 0.34, metalness: 0.42 }),
      );
      car.position.set(carXs[i], 0.052, parkZ + 0.03);
      group.add(car);
    }
  } else if (spec.kind === 'estadio_obando') {
    // Estadio Obando y Pacheco matching estadio_obando_y_pacheco.jpg:
    // Full lush green grass soccer pitch with white touchlines, white perimeter stadium wall,
    // alternating crimson-red & crisp-white stepped concrete bleachers (graderíos rojo y blanco), goals, and scoreboard!
    const w = spec.widthM;
    const d = spec.depthM;
    const baseH = 0.06;

    const turfMat = new THREE.MeshStandardMaterial({
      color: 0x4b7d34,
      map: textures.grassTurf,
      roughness: 0.92,
      metalness: 0.02,
    });
    const whiteWallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.82 });
    const bleacherRedMat = new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.72 });
    const bleacherWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.7 });
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });

    // 1. Level stadium earth apron + full green grass soccer pitch
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(w, baseH, d),
      new THREE.MeshStandardMaterial({ color: 0x7a8376, roughness: 0.92 }),
    );
    apron.position.y = baseH * 0.5;
    const pitchW = w * 0.86;
    const pitchD = d * 0.68;
    const pitchZ = d * 0.08;
    const pitch = new THREE.Mesh(new THREE.BoxGeometry(pitchW, 0.016, pitchD), turfMat);
    pitch.position.set(0, baseH + 0.008, pitchZ);
    group.add(apron, pitch);

    // Crisp white soccer pitch lines (outer touchlines, halfway line, center circle, penalty boxes)
    const lineY = baseH + 0.018;
    const touchN = new THREE.Mesh(new THREE.BoxGeometry(pitchW * 0.92, 0.006, 0.012), lineMat);
    touchN.position.set(0, lineY, pitchZ - pitchD * 0.44);
    const touchS = new THREE.Mesh(new THREE.BoxGeometry(pitchW * 0.92, 0.006, 0.012), lineMat);
    touchS.position.set(0, lineY, pitchZ + pitchD * 0.44);
    const touchW = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, pitchD * 0.88), lineMat);
    touchW.position.set(-pitchW * 0.46, lineY, pitchZ);
    const touchE = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, pitchD * 0.88), lineMat);
    touchE.position.set(pitchW * 0.46, lineY, pitchZ);
    const halfLine = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, pitchD * 0.88), lineMat);
    halfLine.position.set(0, lineY, pitchZ);
    const centerCircle = new THREE.Mesh(new THREE.RingGeometry(0.095, 0.108, 20), lineMat);
    centerCircle.rotation.x = -Math.PI / 2;
    centerCircle.position.set(0, lineY + 0.003, pitchZ);
    group.add(touchN, touchS, touchW, touchE, halfLine, centerCircle);

    // 2 White soccer goals at West & East ends
    for (const side of [-1, 1]) {
      const gx = side * pitchW * 0.46;
      const gPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.085, 6), lineMat);
      gPostL.position.set(gx, baseH + 0.058, pitchZ - 0.08);
      const gPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.085, 6), lineMat);
      gPostR.position.set(gx, baseH + 0.058, pitchZ + 0.08);
      const gBar = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.165, 6), lineMat);
      gBar.rotation.x = Math.PI / 2;
      gBar.position.set(gx, baseH + 0.1, pitchZ);
      group.add(gPostL, gPostR, gBar);
    }

    // 2. Iconic Alternating Red-and-White Stepped Concrete Bleachers along North sideline (-Z)
    const bayCount = 9;
    const totalBleacherW = pitchW * 0.78;
    const bayW = totalBleacherW / bayCount;
    for (let bay = 0; bay < bayCount; bay++) {
      const bx = -totalBleacherW * 0.5 + (bay + 0.5) * bayW;
      const bayMat = bay % 2 === 0 ? bleacherRedMat : bleacherWhiteMat;
      for (let tier = 0; tier < 4; tier++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(bayW * 0.98, 0.036, 0.044), bayMat);
        step.position.set(bx, baseH + 0.024 + tier * 0.034, -d * 0.31 - tier * 0.036);
        group.add(step);
      }
    }

    // 3. White Concrete Perimeter Stadium Wall behind bleachers + East/West ends
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.19, 0.032), whiteWallMat);
    northWall.position.set(0, baseH + 0.095, -d * 0.475);
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, d * 0.92), whiteWallMat);
    westWall.position.set(-w * 0.48, baseH + 0.07, 0);
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, d * 0.92), whiteWallMat);
    eastWall.position.set(w * 0.48, baseH + 0.07, 0);
    group.add(northWall, westWall, eastWall);

    // 4. Chain-link perimeter fence posts + top rail along South sideline (+Z) + Tall Scoreboard Frame + 2 Spectator Parasols
    const southRail = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, w * 0.9, 6), fenceMat);
    southRail.rotation.z = Math.PI / 2;
    southRail.position.set(0, baseH + 0.125, d * 0.46);
    group.add(southRail);
    for (let p = -4; p <= 4; p++) {
      const fPost = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.13, 6), fenceMat);
      fPost.position.set(p * (w * 0.11), baseH + 0.065, d * 0.46);
      group.add(fPost);
    }
    // Tall metallic billboard / scoreboard frame at NE corner (visible in photo!)
    const boardPole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.34, 6), fenceMat);
    boardPole.position.set(w * 0.36, baseH + 0.17, -d * 0.44);
    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.11, 0.022),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }),
    );
    boardFrame.position.set(w * 0.36, baseH + 0.31, -d * 0.44);
    group.add(boardPole, boardFrame);
    // Colorful spectator parasol near south sideline
    const paraPole = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 5), fenceMat);
    paraPole.position.set(w * 0.24, baseH + 0.07, d * 0.42);
    const paraTop = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.036, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.vendorParasolStriped, roughness: 0.72 }),
    );
    paraTop.position.set(w * 0.24, baseH + 0.15, d * 0.42);
    group.add(paraPole, paraTop);
  } else {
    const glassWallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.facadeModernGlass,
      bumpMap: textures.facadeBump,
      bumpScale: 0.018,
      roughness: 0.46,
      metalness: 0.22,
    });
    const mainWing = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM),
      glassWallMat,
    );
    mainWing.position.y = spec.heightM * 0.5;
    const upperTier = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.72, spec.heightM * 0.44, spec.depthM * 0.65),
      glassWallMat,
    );
    upperTier.position.set(0, spec.heightM + spec.heightM * 0.22, -spec.depthM * 0.1);
    const roofA = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 1.04, 0.055, spec.depthM * 1.04),
      zincMat,
    );
    roofA.position.y = spec.heightM + 0.03;
    const roofB = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.76, 0.055, spec.depthM * 0.69),
      zincMat,
    );
    roofB.position.set(0, spec.heightM * 1.44 + 0.03, -spec.depthM * 0.1);
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.55 }),
    );
    tank.position.set(spec.widthM * 0.18, spec.heightM * 1.44 + 0.11, -spec.depthM * 0.15);
    group.add(mainWing, upperTier, roofA, roofB, tank);
  }

  // Grounded concrete retaining plinth underneath non-plaza landmarks so zero corners float on slopes
  if (spec.kind !== 'plaza_monument') {
    const plinthDepth = 0.56;
    const plinthScale = spec.kind === 'municipality' ? 1.16 : 0.99;
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x7c8591,
      map: textures.concreteWeathered,
      roughness: 0.92,
      metalness: 0.04,
    });
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * plinthScale, plinthDepth, spec.depthM * plinthScale),
      plinthMat,
    );
    plinth.position.y = -plinthDepth * 0.5 + 0.015;
    group.add(plinth);
  }

  group.rotation.y = spec.yawRad;
  return group;
}

export interface ZaracayRiberaDwellingSpec {
  id: string;
  lat: number;
  lon: number;
  yawRad: number;
  widthM: number;
  depthM: number;
  floors: 1 | 2;
  wallHex: number;
  roofHex: number;
  hasBlueTank: boolean;
}

/**
 * Authentic Barrio Zaracay 5 & Río Pove riverbank hillside stilt dwellings (viviendas sobre pilotes),
 * concrete retaining walls, and community stepped escalinatas documented in:
 * - Contested Cities Ecuador (2019): zaracay_ribera_2019.png
 * - FLACSO Andes (2019) & Tesis FAU-UCE: Zaracay 5 morfología en laderas del Río Pove
 * - OSM Node 5368813494 (-0.25589, -79.16618)
 */
export function buildZaracayRiberaDwellingsAndEscalinatasGroup(opts: {
  dwellings: readonly ZaracayRiberaDwellingSpec[];
  escalinatas: readonly { start: [number, number]; end: [number, number] }[];
  projectLatLon: (lat: number, lon: number) => { x: number; y: number; z: number };
  sampleGroundY: (wx: number, wz: number) => number;
  textures: ZaracayTextureBundle;
}): THREE.Group {
  const { dwellings, escalinatas, projectLatLon, sampleGroundY, textures } = opts;
  const group = new THREE.Group();

  const blockWallMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    map: textures.concreteWeathered,
    roughness: 0.94,
    metalness: 0.04,
  });
  const piloteConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x7d838a,
    roughness: 0.92,
    metalness: 0.05,
  });
  const timberBraceMat = new THREE.MeshStandardMaterial({
    color: 0x6b4c35,
    roughness: 0.88,
    metalness: 0.04,
  });
  const galvRailMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.35,
    metalness: 0.78,
  });
  const darkWindowMat = new THREE.MeshStandardMaterial({
    color: 0x26323f,
    roughness: 0.24,
    metalness: 0.45,
  });
  const blueTankMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.52,
    metalness: 0.1,
  });
  const blackTankMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.58,
    metalness: 0.08,
  });

  // 1. Sloped-bank stilt dwellings (viviendas de ribera sobre pilotes y bloque visto)
  for (const d of dwellings) {
    const center = projectLatLon(d.lat, d.lon);
    const house = new THREE.Group();
    const w = d.widthM;
    const dp = d.depthM;
    const cosY = Math.cos(d.yawRad);
    const sinY = Math.sin(d.yawRad);

    // Sample uphill vs. downhill terrain across the dwelling footprint so pilotes anchor flush into the slope
    let maxCornerY = center.y;
    let minCornerY = center.y;
    for (const sx of [-0.5, 0.5]) {
      for (const sz of [-0.5, 0.5]) {
        const wx = center.x + sx * w * cosY - sz * dp * sinY;
        const wz = center.z + sx * w * sinY + sz * dp * cosY;
        const cy = sampleGroundY(wx, wz);
        if (cy > maxCornerY) maxCornerY = cy;
        if (cy < minCornerY) minCornerY = cy;
      }
    }
    const floorDeckY = maxCornerY + 0.08;
    const stiltDrop = Math.max(0.55, floorDeckY - minCornerY + 0.42);
    house.position.set(center.x, floorDeckY, center.z);
    house.rotation.y = d.yawRad;

    // 1a. Deep structural concrete/timber pilotes anchored into steep Río Pove talud + cross-bracing
    const colOffsets = [
      [-w * 0.42, -dp * 0.42],
      [0, -dp * 0.42],
      [w * 0.42, -dp * 0.42],
      [-w * 0.42, dp * 0.42],
      [0, dp * 0.42],
      [w * 0.42, dp * 0.42],
    ];
    for (const [ox, oz] of colOffsets) {
      const pilote = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, stiltDrop, 0.032),
        piloteConcreteMat,
      );
      pilote.position.set(ox, -stiltDrop * 0.5, oz);
      house.add(pilote);
    }
    // Horizontal tie-beams & diagonal timber bracing between front pilotes facing Río Pove (-Z)
    const tieBeam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.026, 0.028), timberBraceMat);
    tieBeam.position.set(0, -0.22, -dp * 0.42);
    const diagBrace = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.02, 0.02), timberBraceMat);
    diagBrace.position.set(-w * 0.2, -0.14, -dp * 0.42);
    diagBrace.rotation.z = 0.42;
    house.add(tieBeam, diagBrace);

    // 1b. Exposed cinderblock (bloque visto) lower retaining foundation on uphill half
    const lowerFoundation = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.94, 0.24, dp * 0.52),
      blockWallMat,
    );
    lowerFoundation.position.set(0, -0.12, dp * 0.2);
    house.add(lowerFoundation);

    // 1c. Main painted tropical living volume + exposed block upper masonry mix
    const wallH = d.floors === 2 ? 0.54 : 0.30;
    const upperWallMat = new THREE.MeshStandardMaterial({
      color: d.wallHex,
      map: textures.facadeResidential,
      roughness: 0.84,
      metalness: 0.04,
    });
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, wallH, dp * 0.88),
      [upperWallMat, blockWallMat, blockWallMat, blockWallMat, upperWallMat, upperWallMat],
    );
    body.position.set(0, wallH * 0.5, 0.02);
    house.add(body);

    // Recessed ribera windows facing the river valley (-Z)
    for (const wx of [-w * 0.24, w * 0.24]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, 0.11, 0.018), darkWindowMat);
      win.position.set(wx, wallH * 0.58, -dp * 0.43);
      house.add(win);
    }

    // 1d. Overhanging corrugated zinc single-slope shed roof (techo de zinc a un agua)
    const zincRoofMat = new THREE.MeshStandardMaterial({
      color: d.roofHex,
      map: textures.roofZinc,
      roughness: 0.58,
      metalness: 0.38,
    });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.14, 0.028, dp * 1.12), zincRoofMat);
    roof.position.set(0, wallH + 0.045, 0.0);
    roof.rotation.x = -0.16; // Sheds tropical rain toward Río Pove
    house.add(roof);

    // 1e. Cantilevered ribera wooden/concrete porch deck + slender metal balustrade
    const porch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.026, 0.11), timberBraceMat);
    porch.position.set(0, 0.01, -dp * 0.48);
    const porchRail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.014, 0.014), galvRailMat);
    porchRail.position.set(0, 0.11, -dp * 0.53);
    house.add(porch, porchRail);

    // 1f. Rooftop water tank (tanque azul o negro)
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.046, 0.075, 8),
      d.hasBlueTank ? blueTankMat : blackTankMat,
    );
    tank.position.set(w * 0.24, wallH + 0.1, dp * 0.18);
    house.add(tank);

    group.add(house);
  }

  // 2. Stepped concrete community escalinatas with galvanized steel handrails descending Zaracay 5 slopes
  const stairMat = new THREE.MeshStandardMaterial({
    color: 0xb8bec4,
    map: textures.concreteWeathered,
    roughness: 0.9,
    metalness: 0.04,
  });
  for (const esc of escalinatas) {
    const pStart = projectLatLon(esc.start[0], esc.start[1]);
    const pEnd = projectLatLon(esc.end[0], esc.end[1]);
    const dx = pEnd.x - pStart.x;
    const dz = pEnd.z - pStart.z;
    const totalLen = Math.hypot(dx, dz);
    if (totalLen < 0.25) continue;
    const yaw = Math.atan2(dx, dz);
    const stepCount = Math.max(8, Math.min(18, Math.round(totalLen / 0.14)));
    const stairW = 0.24;

    for (let i = 0; i < stepCount; i++) {
      const t = (i + 0.5) / stepCount;
      const sx = pStart.x + dx * t;
      const sz = pStart.z + dz * t;
      const sy = sampleGroundY(sx, sz);
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(stairW, 0.18, totalLen / stepCount + 0.05),
        stairMat,
      );
      step.position.set(sx, sy - 0.05, sz);
      step.rotation.y = yaw;
      group.add(step);

      // Galvanized handrail stanchions every 3rd step
      if (i % 3 === 0 || i === stepCount - 1) {
        for (const side of [-1, 1]) {
          const rx = sx + Math.cos(yaw) * side * (stairW * 0.46);
          const rz = sz - Math.sin(yaw) * side * (stairW * 0.46);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), galvRailMat);
          post.position.set(rx, sy + 0.09, rz);
          group.add(post);
        }
      }
    }
  }

  return group;
}
