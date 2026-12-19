import { ShelterPoint, getRiverBankSide, RIO_POVE_WAYPOINTS } from '../data/santoDomingoData';
import { FloodSimulationResult, TerrainModel, latLonToGrid } from './hydrology';
import {
  canTraverseSocavonSegment,
  getActiveSocavonExclusions,
  isInsideSocavonExclusion,
  METERS_PER_DEGREE,
  type GeoPoint,
} from './socavonRouting';

export interface RouteCoordinate {
  row: number;
  col: number;
  lat: number;
  lon: number;
  elevation: number;
  depthM: number;
}

export interface EvacuationRouteResult {
  targetShelter: ShelterPoint | null;
  shelterStatus: 'seguro' | 'sin_refugio_seco';
  startDepthM: number;
  startElevationM: number;
  isStartFlooded: boolean;
  path: RouteCoordinate[];
  distanceM: number;
  walkMinutes: number;
  streetsUsed: string[];
  maxRouteDepthM: number;
  startInsideSocavon: boolean;
}

// Physical cell spacing for Barrio Zaracay corridor (~1,070m / 47 cols = ~23m, ~763m / 47 rows = ~16m)
const CELL_METERS_X = 23;
const CELL_METERS_Y = 16;
const WALK_SPEED_M_PER_MIN = 70; // ~4.2 km/h brisk evacuation walk

export function findSafeEvacuationRoute(
  terrain: TerrainModel,
  flood: FloodSimulationResult,
  startRow: number,
  startCol: number,
  shelters: ShelterPoint[],
  repairedSocavonIds: readonly string[] = [],
  exactOrigin?: GeoPoint,
): EvacuationRouteResult {
  const { rows, cols, elevations, riverMask, streetMask, streetNames } = terrain;
  const r0 = Math.max(0, Math.min(rows - 1, Math.round(startRow)));
  const c0 = Math.max(0, Math.min(cols - 1, Math.round(startCol)));
  const startIdx = r0 * cols + c0;
  const startDepthM = Math.round(flood.depths[startIdx] * 100) / 100;
  const startElevationM = Math.round(elevations[startIdx] * 10) / 10;
  const isStartFlooded = startDepthM >= 0.15;

  const total = rows * cols;
  const exclusions = getActiveSocavonExclusions(repairedSocavonIds);
  const coordinates = Array.from({ length: total }, (_, index) => ({
    lat: terrain.bounds.latMax - Math.floor(index / cols) / (rows - 1) * (terrain.bounds.latMax - terrain.bounds.latMin),
    lon: terrain.bounds.lonMin + (index % cols) / (cols - 1) * (terrain.bounds.lonMax - terrain.bounds.lonMin),
  }));
  if (exactOrigin) coordinates[startIdx] = exactOrigin;
  const startGeo = coordinates[startIdx];
  const startInsideSocavon = exclusions.some((zone) => isInsideSocavonExclusion(startGeo, zone));
  const startBank = getRiverBankSide(startGeo.lat, startGeo.lon);
  const banks = coordinates.map((p) => getRiverBankSide(p.lat, p.lon));

  // The river centerline is piecewise linear. Test its bends as well as the endpoints.
  const staysOnBank = (from: GeoPoint, to: GeoPoint) => {
    if (getRiverBankSide(to.lat, to.lon) !== startBank) return false;
    return RIO_POVE_WAYPOINTS.every(([, lon]) => {
      if (lon <= Math.min(from.lon, to.lon) || lon >= Math.max(from.lon, to.lon)) return true;
      const t = (lon - from.lon) / (to.lon - from.lon);
      return getRiverBankSide(from.lat + t * (to.lat - from.lat), lon) === startBank;
    });
  };
  const unavailable: EvacuationRouteResult = {
    targetShelter: null,
    shelterStatus: 'sin_refugio_seco',
    startDepthM, startElevationM, isStartFlooded, startInsideSocavon,
    path: [], distanceM: 0, walkMinutes: 0, streetsUsed: [], maxRouteDepthM: startDepthM,
  };
  // Build a 1-cell riverbank exclusion buffer so evacuation paths actively move AWAY from Río Pove
  const riverBufferMask = new Uint8Array(total);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (riverMask[r * cols + c] !== 1) continue;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
            riverBufferMask[nr * cols + nc] = 1;
          }
        }
      }
    }
  }

  // Identify shelters sitting on dry high ground (< 0.12 m water) well outside the river channel
  const shelterCells = shelters
    .map((shelter) => {
      const { row, col } = latLonToGrid(shelter.lat, shelter.lon, terrain.bounds, rows, cols);
      const idx = row * cols + col;
      return {
        shelter,
        row,
        col,
        idx,
        depth: flood.depths[idx],
        bank: getRiverBankSide(shelter.lat, shelter.lon),
      };
    })
    .filter((s) => s.depth < 0.12 && riverMask[s.idx] === 0 && riverBufferMask[s.idx] === 0 &&
      s.bank === startBank && banks[s.idx] === startBank &&
      !exclusions.some((zone) => isInsideSocavonExclusion(s.shelter, zone) ||
        isInsideSocavonExclusion(coordinates[s.idx], zone)) &&
      canTraverseSocavonSegment(coordinates[s.idx], s.shelter, exclusions) &&
      staysOnBank(coordinates[s.idx], s.shelter));

  if (shelterCells.length === 0) {
    return unavailable;
  }

  // Dijkstra multi-target from startCell to find nearest reachable dry shelter avoiding river & flooded cells
  const dist = new Float64Array(total).fill(Infinity);
  const parent = new Int32Array(total).fill(-1);
  const visited = new Uint8Array(total);
  const shelterIndexMap = new Map<number, (typeof shelterCells)[number]>();
  for (const sc of shelterCells) {
    shelterIndexMap.set(sc.idx, sc);
  }

  dist[startIdx] = 0;

  // Min-heap array [cost, cellIdx]
  const heap: [number, number][] = [[0, startIdx]];
  const pushHeap = (cost: number, idx: number) => {
    heap.push([cost, idx]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      const tmp = heap[p];
      heap[p] = heap[i];
      heap[i] = tmp;
      i = p;
    }
  };
  const popHeap = (): [number, number] | undefined => {
    if (heap.length === 0) return undefined;
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      const n = heap.length;
      while (true) {
        let smallest = i;
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        if (l < n && heap[l][0] < heap[smallest][0]) smallest = l;
        if (r < n && heap[r][0] < heap[smallest][0]) smallest = r;
        if (smallest === i) break;
        const tmp = heap[i];
        heap[i] = heap[smallest];
        heap[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  };

  const dirs = [
    [-1, 0, CELL_METERS_Y],
    [1, 0, CELL_METERS_Y],
    [0, -1, CELL_METERS_X],
    [0, 1, CELL_METERS_X],
    [-1, -1, Math.hypot(CELL_METERS_X, CELL_METERS_Y)],
    [-1, 1, Math.hypot(CELL_METERS_X, CELL_METERS_Y)],
    [1, -1, Math.hypot(CELL_METERS_X, CELL_METERS_Y)],
    [1, 1, Math.hypot(CELL_METERS_X, CELL_METERS_Y)],
  ];

  let reachedTarget: (typeof shelterCells)[number] | null = null;

  while (heap.length > 0) {
    const popped = popHeap();
    if (!popped) break;
    const [currCost, u] = popped;
    if (visited[u]) continue;
    visited[u] = 1;

    const hitShelter = shelterIndexMap.get(u);
    if (hitShelter) {
      reachedTarget = hitShelter;
      break;
    }

    const r = Math.floor(u / cols);
    const c = u % cols;
    const currDepth = flood.depths[u];

    for (let d = 0; d < dirs.length; d++) {
      const nr = r + dirs[d][0];
      const nc = c + dirs[d][1];
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const v = nr * cols + nc;
      if (visited[v]) continue;
      if (banks[v] !== startBank || !staysOnBank(coordinates[u], coordinates[v])) continue;
      if (!canTraverseSocavonSegment(coordinates[u], coordinates[v], exclusions)) continue;

      // Never route into the Río Pove channel from land; if starting inside channel, escape immediately
      if (riverMask[v] === 1 && riverMask[u] === 0) continue;

      const nextDepth = flood.depths[v];
      // Strict flood avoidance once on dry land (<0.22m).
      // When escaping a flooded origin, strongly penalize deep water while still allowing exit uphill.
      if (currDepth < 0.22) {
        if (nextDepth >= 0.22) continue;
      } else if (nextDepth > startDepthM + 0.9 && nextDepth > currDepth + 0.35) {
        continue;
      }

      const streetMultiplier = streetMask[v] === 1 ? 0.72 : 1.15;
      const riverPenalty = riverMask[v] === 1 ? 24 : riverBufferMask[v] === 1 ? 4.5 : 1;
      const wetPenalty = nextDepth >= 0.22 ? 25 + nextDepth * 40 : nextDepth > 0.05 ? 1 + nextDepth * 6 : 1;
      const stepCost = dirs[d][2] * streetMultiplier * riverPenalty * wetPenalty;
      const newCost = currCost + stepCost;

      if (newCost < dist[v]) {
        dist[v] = newCost;
        parent[v] = u;
        pushHeap(newCost, v);
      }
    }
  }

  if (!reachedTarget) {
    return unavailable;
  }

  // Reconstruct path
  const indices: number[] = [];
  let trace = reachedTarget.idx;
  while (trace !== -1) {
    indices.push(trace);
    trace = parent[trace];
  }
  indices.reverse();

  let distanceM = 0;
  let maxRouteDepthM = 0;
  const streetsSet = new Set<string>();
  const path: RouteCoordinate[] = [];

  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i];
    const rr = Math.floor(idx / cols);
    const cc = idx % cols;
    const { lat, lon } = coordinates[idx];
    const depthM = Math.round(flood.depths[idx] * 100) / 100;
    if (depthM > maxRouteDepthM) maxRouteDepthM = depthM;
    const sName = streetNames[idx];
    if (sName) streetsSet.add(sName);

    if (i > 0) {
      const prevIdx = indices[i - 1];
      const prev = coordinates[prevIdx];
      distanceM += Math.hypot(lat - prev.lat, (lon - prev.lon) * Math.cos(lat * Math.PI / 180)) * METERS_PER_DEGREE;
    }

    path.push({
      row: rr,
      col: cc,
      lat,
      lon,
      elevation: Math.round(elevations[idx] * 10) / 10,
      depthM,
    });
  }

  const last = path[path.length - 1];
  const { lat, lon } = reachedTarget.shelter;
  if (last.lat !== lat || last.lon !== lon) {
    distanceM += Math.hypot(lat - last.lat, (lon - last.lon) * Math.cos(lat * Math.PI / 180)) * METERS_PER_DEGREE;
    path.push({ ...last, lat, lon });
  }

  const roundedDist = Math.max(40, Math.round(distanceM));
  const walkMinutes = Math.max(1, Math.round(roundedDist / WALK_SPEED_M_PER_MIN));
  const streetsUsed =
    streetsSet.size > 0
      ? Array.from(streetsSet)
      : ['Vías barriales locales hacia cota alta'];

  return {
    targetShelter: reachedTarget.shelter,
    shelterStatus: 'seguro',
    startDepthM,
    startElevationM,
    isStartFlooded,
    path,
    distanceM: roundedDist,
    walkMinutes,
    streetsUsed,
    maxRouteDepthM,
    startInsideSocavon,
  };
}
