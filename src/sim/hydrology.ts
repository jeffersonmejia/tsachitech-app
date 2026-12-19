import {
  CORRIDOR_BOUNDS,
  CorridorBounds,
  DEM_24X24_ELEVATIONS,
  DEM_BASE_COLS,
  DEM_BASE_ROWS,
  RIO_POVE_WAYPOINTS,
  STREET_SEGMENTS,
} from '../data/santoDomingoData';
import { SCENARIO_PRESETS, computeHydrologySummary } from './inamhi';

export const GRID_ROWS = 48;
export const GRID_COLS = 48;

export interface TerrainModel {
  rows: number;
  cols: number;
  bounds: CorridorBounds;
  elevations: Float32Array;
  riverMask: Uint8Array;
  streetMask: Uint8Array;
  streetNames: (string | null)[];
  colBed: Float32Array;
  minElevation: number;
  maxElevation: number;
}

export interface FloodSimulationResult {
  deltaH: number;
  depths: Float32Array;
  waterHeads: Float32Array;
  floodedLandCells: number;
  totalLandCells: number;
  floodedPercent: number;
  maxDepthM: number;
}

export function latLonToGrid(
  lat: number,
  lon: number,
  bounds: CorridorBounds = CORRIDOR_BOUNDS,
  rows = GRID_ROWS,
  cols = GRID_COLS,
): { rowF: number; colF: number; row: number; col: number } {
  const rowF = ((bounds.latMax - lat) / (bounds.latMax - bounds.latMin)) * (rows - 1);
  const colF = ((lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)) * (cols - 1);
  const row = Math.max(0, Math.min(rows - 1, Math.round(rowF)));
  const col = Math.max(0, Math.min(cols - 1, Math.round(colF)));
  return { rowF, colF, row, col };
}

export function gridToLatLon(
  row: number,
  col: number,
  bounds: CorridorBounds = CORRIDOR_BOUNDS,
  rows = GRID_ROWS,
  cols = GRID_COLS,
): { lat: number; lon: number } {
  const lat = bounds.latMax - (row / (rows - 1)) * (bounds.latMax - bounds.latMin);
  const lon = bounds.lonMin + (col / (cols - 1)) * (bounds.lonMax - bounds.lonMin);
  return {
    lat: Math.round(lat * 100000) / 100000,
    lon: Math.round(lon * 100000) / 100000,
  };
}

function sampleBaseDem(
  lat: number,
  lon: number,
  baseElevations: ArrayLike<number>,
  baseRows: number,
  baseCols: number,
): number {
  const rf =
    ((CORRIDOR_BOUNDS.latMax - lat) / (CORRIDOR_BOUNDS.latMax - CORRIDOR_BOUNDS.latMin)) *
    (baseRows - 1);
  const cf =
    ((lon - CORRIDOR_BOUNDS.lonMin) / (CORRIDOR_BOUNDS.lonMax - CORRIDOR_BOUNDS.lonMin)) *
    (baseCols - 1);
  const r0 = Math.max(0, Math.min(baseRows - 2, Math.floor(rf)));
  const c0 = Math.max(0, Math.min(baseCols - 2, Math.floor(cf)));
  const dr = rf - r0;
  const dc = cf - c0;
  const v00 = baseElevations[r0 * baseCols + c0];
  const v01 = baseElevations[r0 * baseCols + c0 + 1];
  const v10 = baseElevations[(r0 + 1) * baseCols + c0];
  const v11 = baseElevations[(r0 + 1) * baseCols + c0 + 1];
  return (v00 * (1 - dc) + v01 * dc) * (1 - dr) + (v10 * (1 - dc) + v11 * dc) * dr;
}

function distToPolyline(r: number, c: number, poly: [number, number][]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length - 1; i++) {
    const [r1, c1] = poly[i];
    const [r2, c2] = poly[i + 1];
    const dr = r2 - r1;
    const dc = c2 - c1;
    const l2 = dr * dr + dc * dc;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((r - r1) * dr + (c - c1) * dc) / l2));
    const d = Math.hypot(r - (r1 + t * dr), c - (c1 + t * dc));
    if (d < best) best = d;
  }
  return best;
}

function riverRowAtCol(col: number, riverGridPts: [number, number][]): number {
  for (let i = 0; i < riverGridPts.length - 1; i++) {
    const [r1, c1] = riverGridPts[i];
    const [r2, c2] = riverGridPts[i + 1];
    if ((c2 <= col && col <= c1) || (c1 <= col && col <= c2)) {
      const t = c2 === c1 ? 0 : (col - c1) / (c2 - c1);
      return r1 + t * (r2 - r1);
    }
  }
  return riverGridPts[riverGridPts.length - 1][0];
}

export function buildSantoDomingoTerrain(
  baseDem?: { rows: number; cols: number; elevations: ArrayLike<number> },
): TerrainModel {
  const baseRows = baseDem?.rows ?? DEM_BASE_ROWS;
  const baseCols = baseDem?.cols ?? DEM_BASE_COLS;
  const baseElevations = baseDem?.elevations ?? DEM_24X24_ELEVATIONS;
  if (baseRows < 2 || baseCols < 2 || baseElevations.length !== baseRows * baseCols) {
    throw new Error('Invalid elevation grid');
  }
  const rows = GRID_ROWS;
  const cols = GRID_COLS;
  const total = rows * cols;
  const elevations = new Float32Array(total);
  const riverMask = new Uint8Array(total);
  const streetMask = new Uint8Array(total);
  const streetNames: (string | null)[] = new Array(total).fill(null);

  for (let r = 0; r < rows; r++) {
    const lat =
      CORRIDOR_BOUNDS.latMax - (r / (rows - 1)) * (CORRIDOR_BOUNDS.latMax - CORRIDOR_BOUNDS.latMin);
    for (let c = 0; c < cols; c++) {
      const lon =
        CORRIDOR_BOUNDS.lonMin + (c / (cols - 1)) * (CORRIDOR_BOUNDS.lonMax - CORRIDOR_BOUNDS.lonMin);
      elevations[r * cols + c] = sampleBaseDem(lat, lon, baseElevations, baseRows, baseCols);
    }
  }

  const riverGridPts: [number, number][] = RIO_POVE_WAYPOINTS.map(([lat, lon]) => {
    const { rowF, colF } = latLonToGrid(lat, lon);
    return [rowF, colF];
  });

  const rawBed = new Float32Array(cols);
  for (let c = 0; c < cols; c++) {
    const rr = Math.round(riverRowAtCol(c, riverGridPts));
    let minLocal = Infinity;
    for (let dr = -2; dr <= 2; dr++) {
      const rClamped = Math.max(0, Math.min(rows - 1, rr + dr));
      minLocal = Math.min(minLocal, elevations[rClamped * cols + c]);
    }
    rawBed[c] = Math.min(minLocal, 560.0) - 1.5;
  }

  const colBed = new Float32Array(cols);
  for (let c = 0; c < cols; c++) {
    let sum = 0;
    let count = 0;
    for (let k = Math.max(0, c - 1); k <= Math.min(cols - 1, c + 1); k++) {
      sum += rawBed[k];
      count++;
    }
    colBed[c] = sum / count;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const dm = distToPolyline(r, c, riverGridPts);
      if (dm <= 0.85) riverMask[idx] = 1;
    }
  }

  // Rasterize street segments for routing & visualization
  const streetPolys = STREET_SEGMENTS.map((seg) => ({
    name: seg.name,
    pts: seg.points.map(([lat, lon]) => {
      const { rowF, colF } = latLonToGrid(lat, lon);
      return [rowF, colF] as [number, number];
    }),
  }));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      for (const seg of streetPolys) {
        if (distToPolyline(r, c, seg.pts) <= 0.85) {
          streetMask[idx] = 1;
          if (!streetNames[idx]) {
            streetNames[idx] = seg.name;
          }
        }
      }
    }
  }

  let minElevation = Infinity;
  let maxElevation = -Infinity;
  for (let i = 0; i < total; i++) {
    if (elevations[i] < minElevation) minElevation = elevations[i];
    if (elevations[i] > maxElevation) maxElevation = elevations[i];
  }

  return {
    rows,
    cols,
    bounds: CORRIDOR_BOUNDS,
    elevations,
    riverMask,
    streetMask,
    streetNames,
    colBed,
    minElevation,
    maxElevation,
  };
}

/**
 * Connected BFS flood-fill from Río Pove channel seed cells.
 * Propagates water head outward with hydraulic attenuation capped by local reach stage.
 */
export function runBathtubFloodFill(terrain: TerrainModel, deltaH: number): FloodSimulationResult {
  const { rows, cols, elevations, riverMask, colBed } = terrain;
  const total = rows * cols;
  const depths = new Float32Array(total);
  const waterHeads = new Float32Array(total).fill(-1e9);

  // Typed-array circular queue for millisecond-level BFS
  const queueR = new Int16Array(total * 4);
  const queueC = new Int16Array(total * 4);
  let headPtr = 0;
  let tailPtr = 0;

  let totalLandCells = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (riverMask[idx] === 1) {
        const surface = colBed[c] + deltaH;
        waterHeads[idx] = surface;
        depths[idx] = Math.max(0.35, deltaH);
        queueR[tailPtr] = r;
        queueC[tailPtr] = c;
        tailPtr++;
      } else {
        totalLandCells++;
      }
    }
  }

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (headPtr < tailPtr) {
    const r = queueR[headPtr];
    const c = queueC[headPtr];
    headPtr++;
    const hCurr = waterHeads[r * cols + c];

    for (let d = 0; d < 4; d++) {
      const nr = r + dirs[d][0];
      const nc = c + dirs[d][1];
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = nr * cols + nc;
      const rawNext = Math.min(hCurr - 0.22, colBed[nc] + deltaH);
      const hNext = Math.min(rawNext, elevations[nIdx] + Math.max(0.35, deltaH * 0.72));
      if (hNext > elevations[nIdx] && hNext > waterHeads[nIdx] + 0.02) {
        waterHeads[nIdx] = hNext;
        depths[nIdx] = hNext - elevations[nIdx];
        if (tailPtr < queueR.length) {
          queueR[tailPtr] = nr;
          queueC[tailPtr] = nc;
          tailPtr++;
        }
      }
    }
  }

  let floodedLandCells = 0;
  let maxDepthM = 0;
  for (let i = 0; i < total; i++) {
    if (depths[i] > 0.05 && riverMask[i] === 0) {
      floodedLandCells++;
      if (depths[i] > maxDepthM) maxDepthM = depths[i];
    }
  }

  return {
    deltaH,
    depths,
    waterHeads,
    floodedLandCells,
    totalLandCells,
    floodedPercent: Math.round((floodedLandCells / Math.max(1, totalLandCells)) * 1000) / 10,
    maxDepthM: Math.round(maxDepthM * 100) / 100,
  };
}

// Pre-computed cache for instant scenario switching (per 72h resilience plan)
const scenarioCache = new WeakMap<TerrainModel, Map<string, FloodSimulationResult>>();

export function getScenarioFloodResult(
  terrain: TerrainModel,
  deltaH: number,
  cacheKey?: 'normal' | 'nino_moderado' | 'nino_fuerte',
): FloodSimulationResult {
  if (cacheKey) {
    let terrainCache = scenarioCache.get(terrain);
    if (!terrainCache) {
      terrainCache = new Map<string, FloodSimulationResult>();
      scenarioCache.set(terrain, terrainCache);
    }
    const cached = terrainCache.get(cacheKey);
    if (cached) return cached;
    const presetDelta = computeHydrologySummary(SCENARIO_PRESETS[cacheKey].conditions).riverRiseM;
    const computed = runBathtubFloodFill(terrain, presetDelta);
    terrainCache.set(cacheKey, computed);
    return computed;
  }
  return runBathtubFloodFill(terrain, deltaH);
}
