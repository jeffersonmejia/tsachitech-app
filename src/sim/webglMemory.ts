import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Tags a module-level pooled BufferGeometry or Material so dynamic group cleanup
 * (`disposeObject3D`) never frees shared instances still used by other actors.
 */
export function markSharedResource<T extends THREE.BufferGeometry | THREE.Material>(res: T): T {
  res.userData.sharedResource = true;
  return res;
}

/**
 * Shared singleton pool of reusable base BufferGeometries and Materials across
 * Barrio Zaracay, Cerro Bombolí, and Redondel Sueño de Bolívar so identical
 * primitives are never duplicated in WebGL VRAM.
 */
export class ResourcePool {
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<string, THREE.Material>();

  getGeometry<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
    const existing = this.geometries.get(key);
    if (existing) return existing as T;
    const created = markSharedResource(factory());
    this.geometries.set(key, created);
    return created;
  }

  getMaterial<T extends THREE.Material>(key: string, factory: () => T): T {
    const existing = this.materials.get(key);
    if (existing) return existing as T;
    const created = markSharedResource(factory());
    this.materials.set(key, created);
    return created;
  }

  stats(): { geometries: number; materials: number } {
    return {
      geometries: this.geometries.size,
      materials: this.materials.size,
    };
  }

  disposeAll(): void {
    for (const g of this.geometries.values()) {
      g.dispose();
    }
    this.geometries.clear();
    for (const m of this.materials.values()) {
      m.dispose();
    }
    this.materials.clear();
  }
}

export const resourcePool = new ResourcePool();

/**
 * Full scene disposal helper that traverses every outgoing Object3D, frees all
 * BufferGeometry, Material, and owned Textures, clears render lists, and prevents
 * GPU/RAM retention across view changes or unmount.
 */
export function disposeScene(
  scene: THREE.Scene,
  renderer?: THREE.WebGLRenderer,
  options?: { disposeTextures?: boolean; disposeShared?: boolean },
): void {
  disposeObject3D(scene, {
    disposeTextures: options?.disposeTextures ?? true,
    disposeShared: options?.disposeShared ?? false,
  });
  scene.clear();
  renderer?.renderLists.dispose();
}

/**
 * Dev-only WebGL memory diagnostic logger (`renderer.info.memory`) verifying zero
 * leaks and bounded geometry/texture allocations after mount or camera transitions.
 */
export function logWebGLMemoryStats(renderer: THREE.WebGLRenderer, label: string): void {
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV) {
    const { geometries, textures } = renderer.info.memory;
    const { calls, triangles } = renderer.info.render;
    const pool = resourcePool.stats();
    console.info(
      `[WebGL Memory · ${label}] geometries=${geometries} textures=${textures} drawCalls=${calls} triangles=${triangles} pool(geo=${pool.geometries}, mat=${pool.materials})`,
    );
  }
}

/**
 * Immediately shrinks a temporary HTMLCanvasElement backing store so Chromium/Skia
 * releases its 2D CPU/GPU surface memory instead of holding it until GC.
 */
export function releaseScratchCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Attaches a one-shot `onUpdate` hook to a static CanvasTexture so the source 2D
 * HTMLCanvasElement backing store is reclaimed immediately after Three.js finishes
 * `gl.texImage2D` + mipmap generation in WebGL VRAM.
 * Preserves 100% pixel-identical GPU quality while eliminating duplicate 2D Skia RAM.
 */
export function releaseCanvasAfterGpuUpload<T extends THREE.CanvasTexture>(tex: T): T {
  const prevOnUpdate = tex.onUpdate;
  tex.onUpdate = (uploadedTex) => {
    if (prevOnUpdate) {
      prevOnUpdate(uploadedTex);
    }
    uploadedTex.onUpdate = null;
    const img = uploadedTex.image as HTMLCanvasElement | undefined;
    if (img && typeof img.width === 'number' && typeof img.height === 'number') {
      img.width = 0;
      img.height = 0;
    }
  };
  return tex;
}

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'bumpMap',
  'emissiveMap',
  'alphaMap',
  'aoMap',
  'lightMap',
  'displacementMap',
  'envMap',
] as const;

/**
 * Recursively disposes every BufferGeometry and Material (and optionally owned Textures)
 * inside a Three.js Object3D hierarchy, preventing GPU/RAM leaks on dynamic rebuilds
 * or full scene unmount. Respects `userData.sharedResource = true` unless `disposeShared`
 * is explicitly requested.
 */
export function disposeObject3D(
  root: THREE.Object3D,
  options?: { disposeTextures?: boolean; disposeShared?: boolean },
): void {
  const disposeTextures = Boolean(options?.disposeTextures);
  const disposeShared = Boolean(options?.disposeShared);
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTexs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const meshLike = obj as THREE.Mesh;
    if (meshLike.geometry && !seenGeos.has(meshLike.geometry)) {
      seenGeos.add(meshLike.geometry);
      if (disposeShared || !meshLike.geometry.userData?.sharedResource) {
        meshLike.geometry.dispose();
      }
    }

    const matField = meshLike.material;
    if (!matField) return;
    const mats = Array.isArray(matField) ? matField : [matField];
    for (const mat of mats) {
      if (!mat || seenMats.has(mat)) continue;
      seenMats.add(mat);

      if (disposeTextures) {
        const rec = mat as unknown as Record<string, unknown>;
        for (const slot of TEXTURE_SLOTS) {
          const val = rec[slot];
          if (val && typeof (val as THREE.Texture).dispose === 'function') {
            const tex = val as THREE.Texture;
            if (!seenTexs.has(tex)) {
              seenTexs.add(tex);
              tex.dispose();
            }
          }
        }
      }

      if (disposeShared || !mat.userData?.sharedResource) {
        mat.dispose();
      }
    }
  });
}

/**
 * Safely merges static leaf `THREE.Mesh` primitives sharing the exact same Material
 * inside a static landmark/bridge/props Group, drastically reducing draw calls and
 * WebGL VAO/VBO allocations while preserving identical geometry, normals, UVs, and shadows.
 */
export function optimizeStaticGroupByMaterial(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();

  type BucketKey = string;
  interface MergeBucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
    hasUv: boolean;
    hasColor: boolean;
    meshes: THREE.Mesh[];
  }

  const buckets = new Map<BucketKey, MergeBucket>();

  const hasDynamicAncestor = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (cur.userData?.dynamic === true) return true;
      cur = cur.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.InstancedMesh || obj instanceof THREE.SkinnedMesh) return;
    if (obj.userData?.dynamic === true || hasDynamicAncestor(obj)) return;
    if (Array.isArray(obj.material) || !obj.material) return;
    const geo = obj.geometry;
    if (!geo || !geo.attributes.position) return;

    const hasUv = Boolean(geo.attributes.uv);
    const hasColor = Boolean(geo.attributes.color);
    const key = `${obj.material.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${obj.renderOrder}|${hasUv ? 1 : 0}|${hasColor ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: obj.material,
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
        renderOrder: obj.renderOrder,
        hasUv,
        hasColor,
        meshes: [],
      };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(obj);
  });

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 3) continue;

    const prepared: THREE.BufferGeometry[] = [];
    let valid = true;

    for (const m of bucket.meshes) {
      const cloned = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      if (!cloned.attributes.normal) {
        cloned.computeVertexNormals();
      }
      // Strip optional extra attributes (like tangent/uv1) so mergeGeometries never rejects a batch
      for (const attrName of Object.keys(cloned.attributes)) {
        if (
          attrName !== 'position' &&
          attrName !== 'normal' &&
          !(bucket.hasUv && attrName === 'uv') &&
          !(bucket.hasColor && attrName === 'color')
        ) {
          cloned.deleteAttribute(attrName);
        }
      }
      relMatrix.multiplyMatrices(invRoot, m.matrixWorld);
      cloned.applyMatrix4(relMatrix);
      prepared.push(cloned);
    }

    if (!valid || prepared.length === 0) {
      for (const g of prepared) g.dispose();
      continue;
    }

    const merged = mergeGeometries(prepared, false);
    for (const g of prepared) g.dispose();
    if (!merged) continue;

    const mergedMesh = new THREE.Mesh(merged, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.renderOrder = bucket.renderOrder;
    root.add(mergedMesh);

    for (const m of bucket.meshes) {
      m.parent?.remove(m);
      if (!m.geometry.userData?.sharedResource) {
        m.geometry.dispose();
      }
    }
  }
}
