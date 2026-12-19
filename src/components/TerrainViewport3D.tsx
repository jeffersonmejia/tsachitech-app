import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  BRIDGES,
  CORRIDOR_BOUNDS,
  CORRIDOR_CENTER,
  LiveCurrentWeather,
  REAL_BUILDINGS,
  REAL_TREES,
  RIO_POVE_WAYPOINTS,
  STREET_SEGMENTS,
  ShelterPoint,
  getEcuadorLocalHour,
} from '../data/santoDomingoData';
import { FloodSimulationResult, TerrainModel } from '../sim/hydrology';
import { EvacuationRouteResult } from '../sim/routing';
import {
  MovingRouteSpec,
  PEDESTRIAN_WALK_PATHS,
  VEHICLE_TRAFFIC_ROUTES,
  ZARACAY_LANDMARKS,
  buildUrbanBuildingsList,
  clampCameraAboveGround,
  clampTargetToCorridor,
  computeAtmosphereParams,
  computeWaterFlowParams,
  packWaterDepthTextureData,
} from '../sim/waterSceneMath';
import {
  TrafficInitConfig,
  TrafficRoadPath,
  TrafficSignalIntersection,
  VehicleKind,
  createTrafficVehicles,
  evaluateSignalState,
  stepTrafficVehicles,
} from '../sim/trafficSim';
import { createZaracayTextureBundle, ZaracayTextureBundle } from '../sim/proceduralTextures';
import { computeInamhiStormParams } from '../sim/ambientAudio';
import {
  PedestrianRig,
  TrafficLightRig,
  VehicleRig,
  buildDetailedBridgeGroup,
  buildDetailedLandmarkGroup,
  buildEcologicalBoardwalkGroup,
  buildGalapagosRiberaGuardrailsAndMural,
  buildGranizadoTentStandGroup,
  buildPeatonal3DeJulioMarketGroup,
  buildSeatedUrbanCharacterGroup,
  buildStreetVendorGroup,
  buildTrafficLightGroup,
  buildTropicalPalmGroup,
  buildZaracayRiberaDwellingsAndEscalinatasGroup,
  ZaracayRiberaDwellingSpec,
  createBroadTropicalLeafClusterGeometry,
  createBuildingTrimGeometry,
  createGabledRoofGeometry,
  createGrassTuftGeometry,
  createLeafyFoliageClusterGeometry,
  createOrganicTreeTrunkGeometry,
  createRealisticPedestrianRig,
  createRealisticVehicleRig,
  createTropicalBushClusterGeometry,
} from '../sim/proceduralModels';
import {
  WeatherLightingInput,
  buildDistantAndeanHillsRing,
  buildTropicalSkyEnvironment,
  computeFilmicLightingPreset,
} from '../sim/realisticEnv';
import { buildDetailedRoadNetworkGroup } from '../sim/roadNetworkBuilder';
import {
  BridgeDeckSpan,
  BridgeSurfaceSample,
  computeBridgeDeckSpan,
  isInsideBridgeDeckInterior,
  sampleBridgeSurfaceAt,
} from '../sim/bridgeMath';
import {
  BUILDING_FLOOR_HEIGHT,
  PED_MAX_SCALE,
  PED_MIN_SCALE,
  RoadCorridor2D,
  SolidObstacle2D,
  VEHICLE_SCALE,
  createOBB,
  filterBuildingsOutsideCorridors,
  getOBBCorners,
  isPointInsideAnyObstacle,
  pointToSegmentDistanceXZ,
  resolveNonCollidingPosition,
} from '../sim/collisionGuard';
import {
  AUTO_TOUR_STOPS,
  BOMBOLI_FLYOVER_DURATION_SEC,
  BOMBOLI_INTRO_POSE,
  Vec3Tuple,
  evaluateAutoTourPose,
  evaluateBomboliFlyoverPose,
  interpolateCameraPose,
  sanitizeCameraGoal,
} from '../sim/cameraTour';
import {
  buildCerroBomboliAndCityContext,
  createSantoDomingoUrbanPlainTexture,
} from '../sim/cerroBomboliBuilder';
import { buildDetailedNeighborhoodHouses } from '../sim/urbanHouses';
import {
  computeRiverFlowVectorXZ,
  evaluateBridgeHydraulicDamage,
  evaluateTreeHydraulicResponse,
  isSantoDomingoBusOperatingHour,
  isVehicleSweptByFlood,
} from '../sim/floodPhysics';

import {
  ContainmentStage,
  buildPoveContainmentSystem,
} from '../sim/poveContainmentBuilder';
import { buildGravityPhysicsSystem } from '../sim/gravityPhysics';
import { buildRealisticSocavonesLayer } from '../sim/socavonBuilder';
import {
  ZARACAY_SOCAVONES,
  type SocavonPointDanger,
  type SocavonRecord,
  type StructuralTestId,
} from '../data/socavonesAndMaterials';
import {
  getSocavonScenarioCorridor,
  type BusSocavonTelemetry,
} from '../sim/busSocavonScenario';
import {
  SUENO_BOLIVAR_BASE_Y,
  SUENO_BOLIVAR_CAMERA_POSE,
  SUENO_BOLIVAR_FLAT_RADIUS,
  SUENO_BOLIVAR_X,
  SUENO_BOLIVAR_Z,
  buildSuenoDeBolivarLandmark,
} from '../sim/suenoBolivarBuilder';
import {
  disposeObject3D,
  disposeScene,
  logWebGLMemoryStats,
  markSharedResource,
  optimizeStaticGroupByMaterial,
  releaseCanvasAfterGpuUpload,
  resourcePool,
} from '../sim/webglMemory';

export type CameraPresetId =
  | 'rio_pove'
  | 'panoramica'
  | 'zaracay'
  | 'municipio'
  | 'puente'
  | 'sueno_bolivar'
  | 'cenital'
  | 'contencion'
  | 'desague'
  | 'parque_inundable'
  | 'sensores';

interface TerrainViewport3DProps {
  terrain: TerrainModel;
  flood: FloodSimulationResult;
  riverRiseM: number;
  rain24hMm: number;
  liveWeather?: LiveCurrentWeather | null;
  useLiveWeatherAtmo?: boolean;
  shelters: ShelterPoint[];
  selectedPoint: {
    row: number;
    col: number;
    label: string;
    worldPos?: [number, number, number];
  };
  selectedPointSocavonDanger?: SocavonPointDanger;
  route: EvacuationRouteResult;
  onSelectCell: (row: number, col: number) => void;
  onSelectSocavonPoint?: (socavon: SocavonRecord) => void;
  cameraPreset: CameraPresetId;
  cameraTrigger: number;
  focusPoint?: { row: number; col: number } | null;
  focusTrigger?: number;
  paused?: boolean;
  introPhase?: 'bomboli' | 'flying' | 'active';
  onIntroFlyoverComplete?: () => void;
  autoTourActive?: boolean;
  onStopAutoTour?: () => void;
  onTourStopChange?: (stop: { id: string; label: string; subtitle: string }) => void;
  onCameraZoneChange?: (pos: { x: number; z: number }) => void;
  onThunderStrike?: (intensity: number, delaySec: number) => void;
  containmentStage?: ContainmentStage;
  manualHour?: number | null;
  structureTestMode?: StructuralTestId;
  rigidConcreteDistress?: number;
  socavones?: SocavonRecord[];
  repairedSocavonIds?: string[];
  showSocavones?: boolean;
  showSocavonLabels?: boolean;
  focusSocavonId?: string | null;
  focusSocavonTrigger?: number;
  busScenario?: BusSocavonTelemetry | null;
}

interface ProjectedLabel {
  id: string;
  text: string;
  kind: 'shelter' | 'user' | 'socavon' | 'danger';
  x: number;
  y: number;
  visible: boolean;
}

interface VolumetricCloudPuff {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  ox: number;
  oy: number;
  oz: number;
  baseScaleW: number;
  baseScaleH: number;
  speed: number;
  isShadowBase: boolean;
  phase: number;
}

interface RainDropSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  scale: number;
}

interface SplashRingSeed {
  x: number;
  z: number;
  phase: number;
  speed: number;
}

interface PedestrianAgent {
  curveIdx: number;
  t: number;
  dir: 1 | -1;
  speed: number;
  lateralOffset: number;
  phase: number;
  scale: number;
  closed: boolean;
  isBridge: boolean;
  rig: PedestrianRig;
}

interface TrafficLightPoleNode {
  rig: TrafficLightRig;
  axis: 'ew' | 'ns';
  phaseOffsetSec: number;
}

// 1.40:1 aspect ratio matching 1792x1280 Esri World Imagery orthophoto
const WORLD_WIDTH = 35.0;
const WORLD_DEPTH = 25.0;
const GROUND_WIDTH_METERS =
  (CORRIDOR_BOUNDS.lonMax - CORRIDOR_BOUNDS.lonMin) *
  111_320 *
  Math.cos((CORRIDOR_CENTER.lat * Math.PI) / 180);
// World X already maps the corridor to its geographic width; using the same factor in Y
// removes the former 5x vertical exaggeration and keeps water depths in real meters too.
const ELEV_SCALE = WORLD_WIDTH / GROUND_WIDTH_METERS;
const TERRAIN_SEGMENTS = 95;
const WATER_SEGMENTS_X = 127;
const WATER_SEGMENTS_Z = 95;
const BOULDER_COUNT = 165;
const RIPARIAN_BUSH_COUNT = 540;
const BROAD_LEAF_COUNT = 380;
const GRASS_TUFT_MAX_COUNT = 4800;
const CLOUD_CLUSTER_COUNT = 22;
const PUFFS_PER_CLOUD = 4;
const RAIN_COUNT = 1400;
const SPLASH_COUNT = 160;
const PEDESTRIAN_COUNT = 54;

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  rio_pove: { pos: [-2.4, 3.25, 6.15], target: [-1.4, 1.45, 2.0] },
  panoramica: { pos: [0, 8.2, 23.2], target: [0, 1.85, -3.5] },
  zaracay: { pos: [-10.25, 5.85, -0.25], target: [-13.45, 4.05, -0.88] },
  municipio: { pos: [-12.65, 5.6, 0.55], target: [-9.35, 4.35, -0.85] },
  puente: { pos: [-5.35, 3.75, 7.35], target: [-6.85, 1.85, 3.65] },
  sueno_bolivar: {
    pos: [
      SUENO_BOLIVAR_CAMERA_POSE.pos[0],
      SUENO_BOLIVAR_CAMERA_POSE.pos[1],
      SUENO_BOLIVAR_CAMERA_POSE.pos[2],
    ],
    target: [
      SUENO_BOLIVAR_CAMERA_POSE.target[0],
      SUENO_BOLIVAR_CAMERA_POSE.target[1],
      SUENO_BOLIVAR_CAMERA_POSE.target[2],
    ],
  },
  cenital: { pos: [0, 29.0, 0.2], target: [0, 1.2, 0] },
  contencion: { pos: [-3.55, 2.85, 4.95], target: [-1.85, 1.45, 2.05] },
  desague: { pos: [0.85, 2.9, 4.35], target: [-0.75, 1.5, 1.65] },
  parque_inundable: { pos: [-4.35, 4.2, 7.15], target: [-1.65, 1.65, 3.65] },
  sensores: { pos: [-2.85, 3.1, 5.25], target: [-0.95, 2.0, 2.75] },
};

// Pre-allocated scratch math helpers outside the render loop (zero GC churn)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _colorB = new THREE.Color();
const _curvePt = new THREE.Vector3();
const _curveTan = new THREE.Vector3();
const _lateralDir = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _sunDir = new THREE.Vector3();
const _cloudDayCrown = new THREE.Color(0xfffdf8);
const _cloudDayBase = new THREE.Color(0xd5e3f2);
const _cloudStormCrown = new THREE.Color(0x64748b);
const _cloudStormBase = new THREE.Color(0x3a4756);

// Palms along Av. Quito boulevard median & Santo Domingo plazas
const PALM_LOCATIONS: [number, number, number][] = [
  [-0.25496, -79.16805, 1.1],
  [-0.25474, -79.1674, 1.05],
  [-0.25418, -79.1667, 1.15],
  [-0.25364, -79.1660, 1.0],
  [-0.25298, -79.1652, 1.1],
  [-0.25236, -79.1645, 1.05],
  [-0.25488, -79.16585, 1.05],
  [-0.25456, -79.16605, 1.0],
  [-0.2568, -79.1627, 1.15],
];

function gridToWorld(row: number, col: number, rows: number, cols: number): { x: number; z: number } {
  return {
    x: (col / (cols - 1) - 0.5) * WORLD_WIDTH,
    z: (row / (rows - 1) - 0.5) * WORLD_DEPTH,
  };
}

function worldToGrid(x: number, z: number, rows: number, cols: number): { row: number; col: number } {
  const col = Math.round((x / WORLD_WIDTH + 0.5) * (cols - 1));
  const row = Math.round((z / WORLD_DEPTH + 0.5) * (rows - 1));
  return {
    row: Math.max(0, Math.min(rows - 1, row)),
    col: Math.max(0, Math.min(cols - 1, col)),
  };
}

function elevToWorldY(elev: number, minElev: number): number {
  return (elev - minElev) * ELEV_SCALE;
}

function bilinearSampleGrid(grid: ArrayLike<number>, rows: number, cols: number, fx: number, fz: number): number {
  const fCol = Math.max(0, Math.min(cols - 1, fx * (cols - 1)));
  const fRow = Math.max(0, Math.min(rows - 1, fz * (rows - 1)));
  const r0 = Math.min(rows - 2, Math.floor(fRow));
  const c0 = Math.min(cols - 2, Math.floor(fCol));
  const tr = fRow - r0;
  const tc = fCol - c0;
  const v00 = grid[r0 * cols + c0];
  const v01 = grid[r0 * cols + c0 + 1];
  const v10 = grid[(r0 + 1) * cols + c0];
  const v11 = grid[(r0 + 1) * cols + c0 + 1];
  return v00 * (1 - tr) * (1 - tc) + v01 * (1 - tr) * tc + v10 * tr * (1 - tc) + v11 * tr * tc;
}

function hashSeed(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function buildRedondelGroup(textures: ZaracayTextureBundle): THREE.Group {
  const group = new THREE.Group();
  const kerbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.curbYellowBlack,
    roughness: 0.72,
    metalness: 0.05,
  });
  const kerb = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.058, 8, 28), kerbMat);
  kerb.rotation.x = Math.PI / 2;
  kerb.position.y = 0.042;
  group.add(kerb);

  const turfMat = new THREE.MeshStandardMaterial({
    color: 0x2f6829,
    roughness: 0.9,
    metalness: 0.02,
  });
  const lawn = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.43, 0.068, 24), turfMat);
  lawn.position.y = 0.034;
  group.add(lawn);

  // Iconic Redondel Pío XII white curved perimeter metal guardrail ("baranda metálica blanca")
  const whiteRailMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.38,
    metalness: 0.35,
  });
  const topRail = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.012, 6, 28), whiteRailMat);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.y = 0.165;
  const midRail = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.009, 6, 28), whiteRailMat);
  midRail.rotation.x = Math.PI / 2;
  midRail.position.y = 0.115;
  group.add(topRail, midRail);

  const postGeo = new THREE.CylinderGeometry(0.009, 0.011, 0.14, 6);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const post = new THREE.Mesh(postGeo, whiteRailMat);
    post.position.set(Math.cos(a) * 0.42, 0.105, Math.sin(a) * 0.42);
    group.add(post);
  }

  // Central white commemorative pedestal + 2 ornamental palms + 2 lamps
  const monumentMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.5,
    metalness: 0.15,
  });
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.13, 0.36, 10), monumentMat);
  pedestal.position.y = 0.23;
  group.add(pedestal);

  for (const angle of [0.6, 3.74]) {
    const palm = buildTropicalPalmGroup(0.62);
    palm.position.set(Math.cos(angle) * 0.24, 0.06, Math.sin(angle) * 0.24);
    group.add(palm);
  }
  return group;
}

// Shared beacon & user-pin geometries/materials (zero GPU allocations during flood scenario ramps)
const BEACON_BASE_GEO = markSharedResource(new THREE.CylinderGeometry(0.16, 0.22, 0.12, 14));
const BEACON_MAST_GEO = markSharedResource(new THREE.CylinderGeometry(0.045, 0.065, 1.15, 10));
const BEACON_CROWN_GEO = markSharedResource(new THREE.OctahedronGeometry(0.18, 0));
const BEACON_CONTACT_GEO = markSharedResource(new THREE.CircleGeometry(0.28, 14));
BEACON_CONTACT_GEO.rotateX(-Math.PI / 2);

const BEACON_BASE_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.16 }),
);
const BEACON_MAST_HOSP_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.35, metalness: 0.25 }),
);
const BEACON_MAST_DRY_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.25 }),
);
const BEACON_MAST_WET_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.25 }),
);
const BEACON_CROWN_DRY_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x064e3b,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.3,
  }),
);
const BEACON_CROWN_WET_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x78350f,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.3,
  }),
);
const BEACON_SHADOW_MAT = markSharedResource(
  new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.26, depthWrite: false }),
);

const USER_PIN_RING_GEO = markSharedResource(new THREE.RingGeometry(0.36, 0.64, 24));
USER_PIN_RING_GEO.rotateX(-Math.PI / 2);
const USER_PIN_STEM_GEO = markSharedResource(new THREE.CylinderGeometry(0.07, 0.07, 1.45, 10));
const USER_PIN_HEAD_GEO = markSharedResource(new THREE.SphereGeometry(0.3, 16, 14));

const USER_PIN_RING_SAFE_MAT = markSharedResource(
  new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.45, depthWrite: false }),
);
const USER_PIN_RING_FLOOD_MAT = markSharedResource(
  new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.45, depthWrite: false }),
);
const USER_PIN_STEM_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.3 }),
);
const USER_PIN_HEAD_SAFE_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.2,
  }),
);
const USER_PIN_HEAD_FLOOD_MAT = markSharedResource(
  new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0x881337,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.2,
  }),
);

function buildShelterBeaconGroup(isDry: boolean, category: ShelterPoint['category']): THREE.Group {
  const group = new THREE.Group();

  const base = new THREE.Mesh(BEACON_BASE_GEO, BEACON_BASE_MAT);
  base.position.y = 0.06;
  group.add(base);

  const mastMat = isDry
    ? category === 'hospital'
      ? BEACON_MAST_HOSP_MAT
      : BEACON_MAST_DRY_MAT
    : BEACON_MAST_WET_MAT;
  const mast = new THREE.Mesh(BEACON_MAST_GEO, mastMat);
  mast.position.y = 0.65;
  group.add(mast);

  const crown = new THREE.Mesh(BEACON_CROWN_GEO, isDry ? BEACON_CROWN_DRY_MAT : BEACON_CROWN_WET_MAT);
  crown.position.y = 1.38;
  group.add(crown);

  const contact = new THREE.Mesh(BEACON_CONTACT_GEO, BEACON_SHADOW_MAT);
  contact.position.y = 0.02;
  group.add(contact);

  return group;
}

function buildUserPinGroup(isFlooded: boolean): THREE.Group {
  const group = new THREE.Group();

  const ring = new THREE.Mesh(
    USER_PIN_RING_GEO,
    isFlooded ? USER_PIN_RING_FLOOD_MAT : USER_PIN_RING_SAFE_MAT,
  );
  ring.position.y = 0.04;
  group.add(ring);

  const stem = new THREE.Mesh(USER_PIN_STEM_GEO, USER_PIN_STEM_MAT);
  stem.position.y = 0.74;
  group.add(stem);

  const head = new THREE.Mesh(
    USER_PIN_HEAD_GEO,
    isFlooded ? USER_PIN_HEAD_FLOOD_MAT : USER_PIN_HEAD_SAFE_MAT,
  );
  head.position.y = 1.62;
  group.add(head);

  return group;
}

export function TerrainViewport3D({
  terrain,
  flood,
  riverRiseM,
  rain24hMm,
  liveWeather = null,
  useLiveWeatherAtmo = false,
  shelters,
  selectedPoint,
  selectedPointSocavonDanger,
  route,
  onSelectCell,
  onSelectSocavonPoint,
  cameraPreset,
  cameraTrigger,
  focusPoint = null,
  focusTrigger = 0,
  paused = false,
  introPhase = 'active',
  onIntroFlyoverComplete,
  autoTourActive = false,
  onStopAutoTour,
  onTourStopChange,
  onCameraZoneChange,
  onThunderStrike,
  containmentStage = 0,
  manualHour = null,
  structureTestMode = 'ninguna',
  rigidConcreteDistress = 0,
  socavones = ZARACAY_SOCAVONES,
  repairedSocavonIds = [],
  showSocavones = true,
  showSocavonLabels = false,
  focusSocavonId = null,
  focusSocavonTrigger = 0,
  busScenario = null,
}: TerrainViewport3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [orthoLoaded, setOrthoLoaded] = useState(false);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);

  const onSelectCellRef = useRef(onSelectCell);
  onSelectCellRef.current = onSelectCell;
  const onSelectSocavonPointRef = useRef(onSelectSocavonPoint);
  onSelectSocavonPointRef.current = onSelectSocavonPoint;
  const onStopAutoTourRef = useRef(onStopAutoTour);
  onStopAutoTourRef.current = onStopAutoTour;
  const onTourStopChangeRef = useRef(onTourStopChange);
  onTourStopChangeRef.current = onTourStopChange;
  const onCameraZoneChangeRef = useRef(onCameraZoneChange);
  onCameraZoneChangeRef.current = onCameraZoneChange;
  const onThunderStrikeRef = useRef(onThunderStrike);
  onThunderStrikeRef.current = onThunderStrike;

  const sceneStateRef = useRef({
    terrain,
    flood,
    riverRiseM,
    rain24hMm,
    liveWeather,
    useLiveWeatherAtmo,
    manualHour,
    shelters,
    selectedPoint,
    selectedPointSocavonDanger,
    route,
    autoTourActive,
    socavones,
    repairedSocavonIds,
    showSocavones,
    showSocavonLabels,
  });
  sceneStateRef.current = {
    terrain,
    flood,
    riverRiseM,
    rain24hMm,
    liveWeather,
    useLiveWeatherAtmo,
    manualHour,
    shelters,
    selectedPoint,
    selectedPointSocavonDanger,
    route,
    autoTourActive,
    socavones,
    repairedSocavonIds,
    showSocavones,
    showSocavonLabels,
  };

  const updateDynamicSceneRef = useRef<(() => void) | null>(null);
  const animateCameraToRef = useRef<((preset: CameraPresetId) => void) | null>(null);
  const animateCameraToCellRef = useRef<((row: number, col: number) => void) | null>(null);
  const animateCameraToSocavonRef = useRef<((socavonId: string) => void) | null>(null);
  const setAutoTourActiveRef = useRef<((active: boolean) => void) | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const introPhaseRef = useRef<'bomboli' | 'flying' | 'active'>(introPhase);
  introPhaseRef.current = introPhase;
  const onIntroFlyoverCompleteRef = useRef(onIntroFlyoverComplete);
  onIntroFlyoverCompleteRef.current = onIntroFlyoverComplete;
  const syncIntroPhaseRef = useRef<((phase: 'bomboli' | 'flying' | 'active') => void) | null>(null);
  const resumeLoopRef = useRef<(() => void) | null>(null);
  const syncSuspendStateRef = useRef<(() => void) | null>(null);
  const applyTerrainElevationRef = useRef<((nextTerrain: TerrainModel) => void) | null>(null);
  const hasMountedTerrainRef = useRef(false);
  const containmentStageRef = useRef<ContainmentStage>(containmentStage);
  containmentStageRef.current = containmentStage;
  const busScenarioRef = useRef<BusSocavonTelemetry | null>(busScenario);
  busScenarioRef.current = busScenario;
  const structureTestModeRef = useRef<StructuralTestId>(structureTestMode);
  structureTestModeRef.current = structureTestMode;
  const rigidConcreteDistressRef = useRef<number>(rigidConcreteDistress);
  rigidConcreteDistressRef.current = rigidConcreteDistress;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    let disposed = false;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        stencil: true,
      });
    } catch {
      setWebglError('WebGL no está disponible en este dispositivo.');
      return;
    }

    const activePixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.35);
    let isBufferSuspended = false;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(activePixelRatio);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 1200, container.clientHeight || 720);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Se interrumpió el contexto gráfico 3D. Recarga la página.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde2f3);
    const sceneFog = new THREE.FogExp2(0xcde2f3, 0.0038);
    scene.fog = sceneFog;

    // Authentic outdoor tropical Sky + Sun + Andean Horizon + Chocó Earth Bounce PMREM IBL
    const skyEnv = buildTropicalSkyEnvironment(renderer);
    scene.environment = skyEnv.texture;
    scene.environmentIntensity = 0.50;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createZaracayTextureBundle(maxAniso);

    const aspect = (container.clientWidth || 1200) / Math.max(1, container.clientHeight || 720);
    const camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 6000);
    const initialCam = introPhaseRef.current === 'bomboli' ? BOMBOLI_INTRO_POSE : CAMERA_PRESETS.panoramica;
    camera.position.set(...initialCam.pos);
    camera.lookAt(...initialCam.target);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    // Strict vertical angle ceiling so camera can never dip underneath the terrain while allowing street-level inspection
    controls.maxPolarAngle = Math.PI / 2.06;
    controls.minDistance = 1.45;
    controls.maxDistance = 82;
    controls.enabled = introPhaseRef.current === 'active';
    controls.update();

    // Physically-inspired Atmospheric Tropical Sky Dome (Rayleigh + Mie Solar Scattering, Sunset & Night Stars)
    const skyUniforms = {
      uTopColor: { value: new THREE.Color(0x1b56a6) },
      uMidColor: { value: new THREE.Color(0x5292d4) },
      uHorizonColor: { value: new THREE.Color(0xd4e7f7) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.62, -0.64).normalize() },
      uSunVis: { value: 0.9 },
      uSunsetMix: { value: 0.0 },
      uNightMix: { value: 0.0 },
      uCloudCover: { value: 0.25 },
      uFlash: { value: 0.0 },
    };
    const skyGeo = new THREE.SphereGeometry(360, 40, 24);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform float uSunVis;
        uniform float uSunsetMix;
        uniform float uNightMix;
        uniform float uCloudCover;
        uniform float uFlash;
        varying vec3 vWorldDir;

        float skyStarHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 lowerSky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.26, h));
          vec3 skyCol = mix(lowerSky, uTopColor, smoothstep(0.16, 0.82, h));

          vec3 sDir = normalize(uSunDir);
          float sunAmt = max(dot(dir, sDir), 0.0);

          // Atmospheric Mie forward scattering + warm equatorial horizon band (natural golden-hour scatter)
          float horizonBand = exp(-h * 8.5);
          vec3 horizonWarm = mix(vec3(0.98, 0.94, 0.86), vec3(1.0, 0.56, 0.28), uSunsetMix);
          skyCol += horizonWarm * horizonBand * (0.10 + uSunsetMix * 0.26) * (1.0 - uNightMix) * (1.0 - uCloudCover * 0.55);

          // Soft wide atmospheric corona around the sun (never a fake flat giant circle)
          vec3 coronaCol = mix(vec3(1.0, 0.92, 0.76), vec3(1.0, 0.62, 0.30), uSunsetMix);
          skyCol += coronaCol * pow(sunAmt, 8.0) * 0.18 * uSunVis;
          skyCol += mix(vec3(1.0, 0.96, 0.86), vec3(1.0, 0.78, 0.48), uSunsetMix) * pow(sunAmt, 64.0) * 0.42 * uSunVis;

          // Crisp physically-sized limb-darkened solar disc (~0.55 deg angular radius)
          float discEdge = smoothstep(0.99925, 0.99978, sunAmt);
          float discCore = smoothstep(0.99958, 0.99992, sunAmt);
          vec3 sunRimCol = mix(vec3(1.0, 0.91, 0.72), vec3(1.0, 0.58, 0.24), uSunsetMix);
          vec3 sunCoreCol = mix(vec3(1.0, 0.99, 0.94), vec3(1.0, 0.86, 0.60), uSunsetMix);
          skyCol = mix(skyCol, sunRimCol * 1.55, discEdge * uSunVis);
          skyCol += sunCoreCol * discCore * 1.35 * uSunVis;

          // Subtle night stars & silver moon glow when dark/night in Santo Domingo
          if (uNightMix > 0.05 && h > 0.06) {
            vec2 starCell = floor(dir.xz / (dir.y + 0.35) * 95.0);
            float starVal = skyStarHash(starCell);
            float starSpark = smoothstep(0.9935, 0.9995, starVal) * smoothstep(0.08, 0.35, h);
            skyCol += vec3(0.82, 0.88, 1.0) * starSpark * uNightMix * (1.0 - uCloudCover * 0.82) * 0.85;

            vec3 moonDir = normalize(vec3(-0.35, 0.58, -0.74));
            float moonAmt = max(dot(dir, moonDir), 0.0);
            skyCol += vec3(0.55, 0.68, 0.88) * pow(moonAmt, 36.0) * 0.28 * uNightMix * (1.0 - uCloudCover * 0.65);
            skyCol += vec3(0.92, 0.95, 1.0) * smoothstep(0.9991, 0.9996, moonAmt) * 0.85 * uNightMix * (1.0 - uCloudCover * 0.75);
          }

          // Subtle tropical storm lightning sky glow
          skyCol += vec3(0.72, 0.82, 0.98) * uFlash;
          gl_FragColor = vec4(skyCol, 1.0);
        }
      `,
    });
    const skyDomeMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDomeMesh);

    const initialEcHour = sceneStateRef.current.liveWeather?.localHour ?? getEcuadorLocalHour(new Date());
    const initLightPreset = computeFilmicLightingPreset(sceneStateRef.current.rain24hMm, {
      localHour: initialEcHour,
      isDay: initialEcHour >= 6.0 && initialEcHour <= 18.4,
    });
    const hemiLight = new THREE.HemisphereLight(
      initLightPreset.hemiSkyHex,
      initLightPreset.hemiGroundHex,
      initLightPreset.hemiIntensity,
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(initLightPreset.sunColorHex, initLightPreset.sunIntensity);
    keyLight.position.set(22, 26, -14);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.left = -21;
      keyLight.shadow.camera.right = 21;
      keyLight.shadow.camera.top = 17;
      keyLight.shadow.camera.bottom = -17;
      keyLight.shadow.camera.near = 6;
      keyLight.shadow.camera.far = 92;
      keyLight.shadow.bias = -0.0003;
      keyLight.shadow.normalBias = 0.028;
      keyLight.shadow.radius = 2;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(initLightPreset.rimColorHex, initLightPreset.rimIntensity);
    rimLight.position.set(-18, 14, 18);
    scene.add(rimLight);

    let liveTerrain = sceneStateRef.current.terrain;
    const { rows, cols, bounds } = liveTerrain;

    const sampleTerrainAt = (
      lat: number,
      lon: number,
    ): { x: number; y: number; z: number; row: number; col: number } => {
      const fx = Math.max(
        0,
        Math.min(1, (lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)),
      );
      const fz = Math.max(
        0,
        Math.min(1, (bounds.latMax - lat) / (bounds.latMax - bounds.latMin)),
      );
      const elev = bilinearSampleGrid(liveTerrain.elevations, rows, cols, fx, fz);
      return {
        x: (fx - 0.5) * WORLD_WIDTH,
        y: elevToWorldY(elev, liveTerrain.minElevation),
        z: (fz - 0.5) * WORLD_DEPTH,
        row: Math.max(0, Math.min(rows - 1, Math.round(fz * (rows - 1)))),
        col: Math.max(0, Math.min(cols - 1, Math.round(fx * (cols - 1)))),
      };
    };

    const sampleGroundYAtWorld = (wx: number, wz: number): number => {
      const halfW = WORLD_WIDTH * 0.5;
      const halfD = WORLD_DEPTH * 0.5;
      if (Math.abs(wx) <= halfW && Math.abs(wz) <= halfD) {
        const fx = Math.max(0, Math.min(1, wx / WORLD_WIDTH + 0.5));
        const fz = Math.max(0, Math.min(1, wz / WORLD_DEPTH + 0.5));
        const elev = bilinearSampleGrid(liveTerrain.elevations, rows, cols, fx, fz);
        return elevToWorldY(elev, liveTerrain.minElevation);
      }
      const distSB = Math.hypot(wx - SUENO_BOLIVAR_X, wz - SUENO_BOLIVAR_Z);
      if (distSB < SUENO_BOLIVAR_FLAT_RADIUS + 6.0) {
        return SUENO_BOLIVAR_BASE_Y;
      }
      const edgeDist = Math.max(0, Math.abs(wx) - halfW, Math.abs(wz) - halfD);
      const hillWave = Math.sin(wx * 0.08) * Math.cos(wz * 0.08) * 0.45;
      return Math.max(0.2, 1.35 - Math.min(0.9, edgeDist * 0.015) + hillWave);
    };

    const sampleHeightAtWorld = (
      wx: number,
      wz: number,
      depthsArr: Float32Array,
    ): { groundY: number; depthM: number } => {
      const fx = Math.max(0, Math.min(1, wx / WORLD_WIDTH + 0.5));
      const fz = Math.max(0, Math.min(1, wz / WORLD_DEPTH + 0.5));
      const elev = bilinearSampleGrid(liveTerrain.elevations, rows, cols, fx, fz);
      const depthM = bilinearSampleGrid(depthsArr, rows, cols, fx, fz);
      return {
        groundY: elevToWorldY(elev, liveTerrain.minElevation),
        depthM,
      };
    };

    // 0. Extended Santo Domingo Valley Apron (covers full ~3.5 km urban corridor to Cerro Bombolí & Redondel Sueño de Bolívar)
    const valleyGeo = new THREE.PlaneGeometry(260, 220, 72, 60);
    valleyGeo.rotateX(-Math.PI / 2);
    const vPos = valleyGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < vPos.count; i++) {
      const vx = vPos.getX(i);
      const vz = vPos.getZ(i);
      const insideCore = Math.abs(vx) < WORLD_WIDTH * 0.48 && Math.abs(vz) < WORLD_DEPTH * 0.48;
      if (insideCore) {
        vPos.setY(i, -0.45);
      } else {
        const edgeDist = Math.max(0, Math.abs(vx) - WORLD_WIDTH * 0.49, Math.abs(vz) - WORLD_DEPTH * 0.49);
        const cx = Math.max(-WORLD_WIDTH * 0.5, Math.min(WORLD_WIDTH * 0.5, vx));
        const cz = Math.max(-WORLD_DEPTH * 0.5, Math.min(WORLD_DEPTH * 0.5, vz));
        const rimGround = sampleGroundYAtWorld(cx, cz);
        const farPlain = 0.65 + Math.sin(vx * 0.075) * Math.cos(vz * 0.075) * 0.5;
        const blend = 1 - Math.exp(-edgeDist * 0.14);
        let yVal = rimGround * (1 - blend) + farPlain * blend - 0.06;

        // Smoothly level the urban plain around Redondel Sueño de Bolívar (-75.8, -3.0) so roundabout sits flush
        const distSB = Math.hypot(vx - SUENO_BOLIVAR_X, vz - SUENO_BOLIVAR_Z);
        if (distSB < SUENO_BOLIVAR_FLAT_RADIUS + 8.0) {
          const tFlat = Math.max(
            0,
            Math.min(1, (distSB - SUENO_BOLIVAR_FLAT_RADIUS) / 8.0),
          );
          const smoothFlat = tFlat * tFlat * (3 - 2 * tFlat);
          yVal = (SUENO_BOLIVAR_BASE_Y - 0.02) * (1 - smoothFlat) + yVal * smoothFlat;
        }
        vPos.setY(i, yVal);
      }
    }
    valleyGeo.computeVertexNormals();
    const urbanPlainTex = createSantoDomingoUrbanPlainTexture(maxAniso);
    const valleyMat = new THREE.MeshStandardMaterial({
      color: 0xd9dee3,
      map: urbanPlainTex,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.16,
    });
    const valleyMesh = new THREE.Mesh(valleyGeo, valleyMat);
    valleyMesh.receiveShadow = !isSoftwareGl;
    scene.add(valleyMesh);

    // 3D Cerro Bombolí (620 msnm) + Santuario + Estatua + Antenas + Carretera espiral + Mirador + Santo Domingo urban plain
    const cerroBomboli = buildCerroBomboliAndCityContext(WORLD_WIDTH, WORLD_DEPTH, maxAniso, {
      treeBark: textures.treeBark,
      barkNormal: textures.barkNormal,
      foliageCanopyAlpha: textures.foliageCanopyAlpha,
      grassTurf: textures.grassTurf,
    });
    scene.add(cerroBomboli.group);

    // 3D Redondel Sueño de Bolívar at exact real-world distance (3.48 km W of Zaracay, 0.92 km SSW of Cerro Bombolí)
    const suenoBolivar = buildSuenoDeBolivarLandmark(maxAniso, isSoftwareGl, textures);
    scene.add(suenoBolivar.group);

    // Distant layered Cordillera Occidental mountain silhouettes
    const andeanHills = buildDistantAndeanHillsRing();
    scene.add(andeanHills.group);

    // 1. High-resolution Copernicus DEM Terrain Mesh draped with Esri World Imagery + procedural tropical grass turf shader
    const terrainGeo = new THREE.PlaneGeometry(
      WORLD_WIDTH,
      WORLD_DEPTH,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS,
    );
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const tCols = TERRAIN_SEGMENTS + 1;
    const tRows = TERRAIN_SEGMENTS + 1;
    const syncTerrainMeshHeights = () => {
      for (let r = 0; r < tRows; r++) {
        const fz = r / (tRows - 1);
        for (let c = 0; c < tCols; c++) {
          const fx = c / (tCols - 1);
          const idx = r * tCols + c;
          const elev = bilinearSampleGrid(liveTerrain.elevations, rows, cols, fx, fz);
          tPos.setY(idx, elevToWorldY(elev, liveTerrain.minElevation));
        }
      }
      tPos.needsUpdate = true;
      terrainGeo.computeVertexNormals();
    };
    syncTerrainMeshHeights();

    const terrainUniforms = {
      uWetness: { value: 0.0 },
      uGrassTurfTex: { value: textures.grassTurf },
      uGrassTurfNormalTex: { value: textures.grassTurfNormal },
    };
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.fallbackGround,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.22,
    });
    terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWetness = terrainUniforms.uWetness;
      shader.uniforms.uGrassTurfTex = terrainUniforms.uGrassTurfTex;
      shader.uniforms.uGrassTurfNormalTex = terrainUniforms.uGrassTurfNormalTex;
      shader.vertexShader =
        `
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;
        ` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
        `,
      );
      shader.fragmentShader =
        `
        uniform float uWetness;
        uniform sampler2D uGrassTurfTex;
        uniform sampler2D uGrassTurfNormalTex;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;
        float tHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float tNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
            mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        ` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        // High-frequency world-space organic micro-grain eliminates close-up orthophoto softness
        float gFine = tNoise(vTerrainWorldPos.xz * 7.5) * 0.6 + tNoise(vTerrainWorldPos.xz * 21.0) * 0.4;
        float gPatch = tNoise(vTerrainWorldPos.xz * 1.15);

        // Replace flat satellite-map green areas with photographic broad-blade Santo Domingo grass turf
        float greenExcess = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
        float greenLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float grassZone = smoothstep(0.010, 0.062, greenExcess) * smoothstep(0.04, 0.16, greenLum) * (1.0 - smoothstep(0.60, 0.80, greenLum));
        vec3 turfClose = texture2D(uGrassTurfTex, vTerrainWorldPos.xz * 2.45).rgb;
        vec3 turfMid = texture2D(uGrassTurfTex, vTerrainWorldPos.xz * 0.74 + vec2(0.37, 0.19)).rgb;
        vec3 richTurf = mix(turfClose, turfMid, 0.30 + gPatch * 0.22) * mix(0.88, 1.14, gFine);
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.92, 1.07, gFine), richTurf, grassZone * 0.88);

        // Steep riverbank/hillside lush moss-and-grass volcanic bank accent
        float slopeAmt = clamp(1.0 - vTerrainWorldNorm.y, 0.0, 1.0);
        float cliffMask = smoothstep(0.08, 0.34, slopeAmt);
        vec3 rockMoss = mix(vec3(0.18, 0.28, 0.14), turfClose * vec3(0.76, 0.92, 0.68), 0.55 + 0.35 * gFine);
        diffuseColor.rgb = mix(diffuseColor.rgb, rockMoss, cliffMask * 0.52);

        // Subtle wet-earth darkening during tropical rain & storms
        diffuseColor.rgb *= mix(1.0, 0.80, uWetness * (0.45 + 0.55 * gFine));
        `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        float nGreenExc = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
        float nGrassMask = smoothstep(0.012, 0.065, nGreenExc);
        if (nGrassMask > 0.02) {
          vec3 gNormSample = texture2D(uGrassTurfNormalTex, vTerrainWorldPos.xz * 2.45).xyz * 2.0 - 1.0;
          normal = normalize(normal + vec3(gNormSample.x, gNormSample.y * 0.65, 0.0) * 0.38 * nGrassMask);
        }
        `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        float gWet = tNoise(vTerrainWorldPos.xz * 4.2);
        // Keep terrain naturally velvety-matte on grass even when rain-dampened
        roughnessFactor = clamp(roughnessFactor - uWetness * (0.20 + 0.14 * gWet), 0.56, 0.96);
        `,
      );
    };
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = !isSoftwareGl;
    scene.add(terrainMesh);

    let orthoTexture: THREE.Texture | null = null;
    // Load orthophoto and clamp strictly to <= 1024x1024 px before GPU upload, releasing CPU bitmap immediately
    const orthoImg = new Image();
    orthoImg.crossOrigin = 'anonymous';
    orthoImg.onload = () => {
      if (disposed) {
        orthoImg.src = '';
        return;
      }
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(orthoImg.naturalWidth || 1024, orthoImg.naturalHeight || 732));
      const tw = Math.max(256, Math.round((orthoImg.naturalWidth || 1024) * scale));
      const th = Math.max(256, Math.round((orthoImg.naturalHeight || 732) * scale));
      const offCanvas = document.createElement('canvas');
      offCanvas.width = tw;
      offCanvas.height = th;
      const offCtx = offCanvas.getContext('2d');
      if (offCtx) {
        offCtx.drawImage(orthoImg, 0, 0, tw, th);
      }
      // Free decoded HTMLImageElement buffer immediately
      orthoImg.onload = null;
      orthoImg.onerror = null;
      orthoImg.src = '';

      const tex = new THREE.CanvasTexture(offCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      orthoTexture = releaseCanvasAfterGpuUpload(tex);
      terrainMat.map = orthoTexture;
      terrainMat.needsUpdate = true;
      setOrthoLoaded(true);
    };
    orthoImg.src = '/assets/zaracay_ortho.jpg';

    // 2. Detailed Single-Span Post-Tensioned Graded Río Pove Bridges (matched seamlessly to both banks)
    const bridgesGroup = new THREE.Group();
    const bridgeSpans: BridgeDeckSpan[] = [];
    const bridgeRenderEntries: Array<{
      span: BridgeDeckSpan;
      group: THREE.Group;
      basePos: THREE.Vector3;
      baseYaw: number;
      smoothDamage: number;
      status: 'intact' | 'stressed' | 'collapsed';
    }> = [];
    for (let bi = 0; bi < BRIDGES.length; bi++) {
      const b = BRIDGES[bi];
      const p = sampleTerrainAt(b.lat, b.lon);
      const isCalazacon = b.id === 'puente_calazacon';
      const isGalapagos = b.id === 'puente_galapagos';
      const span = computeBridgeDeckSpan({
        id: b.id,
        centerX: p.x,
        centerZ: p.z,
        yawRad: b.rotationRad,
        deckLength: 2.72 * b.lengthScale,
        roadHalfWidth: isGalapagos ? 0.25 : isCalazacon ? 0.43 : 0.36,
        totalHalfWidth: isGalapagos ? 0.42 : isCalazacon ? 0.63 : 0.56,
        sampleGroundY: sampleGroundYAtWorld,
        minRiverClearance: 0.56,
        roadSurfaceOffset: 0.066,
        approachLen: 0.85,
      });
      bridgeSpans.push(span);
      const bridgeVariant = isGalapagos ? 'galapagos' : isCalazacon ? 'calazacon' : 'toachi';
      const grp = buildDetailedBridgeGroup(span, textures, bridgeVariant);
      optimizeStaticGroupByMaterial(grp);
      grp.position.set(span.centerX, span.centerTopY, span.centerZ);
      grp.rotation.order = 'YXZ';
      grp.rotation.y = span.yawRad;
      bridgesGroup.add(grp);
      bridgeRenderEntries.push({
        span,
        group: grp,
        basePos: new THREE.Vector3(span.centerX, span.centerTopY, span.centerZ),
        baseYaw: span.yawRad,
        smoothDamage: 0,
        status: 'intact',
      });
    }
    scene.add(bridgesGroup);

    // 2a-pre. Caminería Ecológica Río Pove (varnished wooden plank walkway on plumb vertical steel pilings,
    // cleanly placed along the riverside embankment clear of Av. Galápagos and all bridges)
    const boardwalkWestCoords: [number, number][] = [
      [-0.25546, -79.16582],
      [-0.25558, -79.16628],
      [-0.25568, -79.16675],
      [-0.25575, -79.16712],
    ];
    const boardwalkEastCoords: [number, number][] = [
      [-0.25484, -79.16455],
      [-0.25466, -79.16398],
      [-0.25450, -79.16342],
    ];
    const boardwalkWest = buildEcologicalBoardwalkGroup(
      boardwalkWestCoords.map(([lat, lon]) => sampleTerrainAt(lat, lon)),
      textures,
    );
    const boardwalkEast = buildEcologicalBoardwalkGroup(
      boardwalkEastCoords.map(([lat, lon]) => sampleTerrainAt(lat, lon)),
      textures,
    );
    optimizeStaticGroupByMaterial(boardwalkWest);
    optimizeStaticGroupByMaterial(boardwalkEast);
    scene.add(boardwalkWest, boardwalkEast);

    // 2a-post. Real Av. Galápagos canalized concrete curb, 4-bar galvanized steel guardrails &
    // diagonal-striped painted concrete embankment mural on the south bank of Río Pove
    const galapagosNorthBankCoords: [number, number][] = [
      [-0.25574, -79.16748],
      [-0.25562, -79.16702],
      [-0.25550, -79.16658],
      [-0.25536, -79.16610],
    ];
    const galapagosSouthMuralCoords: [number, number][] = [
      [-0.25626, -79.16838],
      [-0.25617, -79.16792],
    ];
    const galapagosRiberaGroup = buildGalapagosRiberaGuardrailsAndMural({
      northBankPoints: galapagosNorthBankCoords.map(([lat, lon]) => sampleTerrainAt(lat, lon)),
      southMuralPoints: galapagosSouthMuralCoords.map(([lat, lon]) => sampleTerrainAt(lat, lon)),
      textures,
    });
    optimizeStaticGroupByMaterial(galapagosRiberaGroup);
    scene.add(galapagosRiberaGroup);

    // 2a-peatonal. Iconic cobbled Peatonal 3 de Julio commercial stalls, awnings, bollards & vendors
    // (runs East-West between Av. 29 de Mayo and Av. Quito, crossing C. Tulcán & C. Ibarra)
    const peatonal3JulioCoords: [number, number][] = [
      [-0.25454, -79.16928],
      [-0.25454, -79.17000],
      [-0.25454, -79.17034],
    ];
    const peatonal3JulioGroup = buildPeatonal3DeJulioMarketGroup({
      corridorPoints: peatonal3JulioCoords.map(([lat, lon]) => sampleTerrainAt(lat, lon)),
      sampleGroundY: sampleGroundYAtWorld,
      textures,
    });
    optimizeStaticGroupByMaterial(peatonal3JulioGroup);
    scene.add(peatonal3JulioGroup);

    const resolveSurfaceForMover = (
      wx: number,
      wz: number,
      isBridgeCorridor: boolean,
    ): BridgeSurfaceSample => {
      if (isBridgeCorridor) {
        return sampleBridgeSurfaceAt(wx, wz, bridgeSpans, sampleGroundYAtWorld, 0.064);
      }
      return {
        y: sampleGroundYAtWorld(wx, wz) + 0.064,
        onDeck: false,
        inApproach: false,
        slopeDZ: 0,
        span: null,
      };
    };

    // 2a. Detailed 3D Terrain-Conforming Street, Sidewalk, Street-Name, Crosswalk & Streetlamp Network
    const roadNetwork = buildDetailedRoadNetworkGroup({
      streets: STREET_SEGMENTS,
      projectLatLon: (lat, lon) => {
        const p = sampleTerrainAt(lat, lon);
        return { x: p.x, z: p.z };
      },
      sampleGroundY: sampleGroundYAtWorld,
      bridgeSpans,
      textures,
      maxAnisotropy: maxAniso,
    });
    scene.add(roadNetwork.group);

    // 2b. Iconic Santo Domingo Landmarks (Iglesia Matriz, Banco Pichincha, Parque Zaracay, Av. Quito, Grand Hotel, Marista Pío XII)
    const landmarksGroup = new THREE.Group();
    const nonParkLandmarkObstacles: SolidObstacle2D[] = [];
    const buildingReservedObstacles: SolidObstacle2D[] = [];
    let plazaPos = sampleTerrainAt(-0.25449, -79.16883);

    for (const lm of ZARACAY_LANDMARKS) {
      const p = sampleTerrainAt(lm.lat, lm.lon);
      const grp = buildDetailedLandmarkGroup(lm, textures);
      const obb = createOBB(lm.id, p.x, p.z, lm.widthM, lm.depthM, lm.yawRad);

      if (lm.kind === 'plaza_monument') {
        grp.position.set(p.x, p.y - 0.03, p.z);
        plazaPos = p;
      } else {
        const corners = getOBBCorners(obb);
        let maxCornerY = p.y;
        for (const corner of corners) {
          const cy = sampleGroundYAtWorld(corner.x, corner.z);
          if (cy > maxCornerY) maxCornerY = cy;
        }
        // Seat building at uphill grade while concrete retaining plinth embeds deeply into downhill bank
        const groundedY = Math.max(p.y, maxCornerY - 0.05) - 0.015;
        grp.position.set(p.x, groundedY, p.z);
        nonParkLandmarkObstacles.push(obb);
      }

      landmarksGroup.add(grp);
      buildingReservedObstacles.push(obb);
    }

    // 2b-ribera. Authentic Barrio Zaracay 5 hillside stilt dwellings (viviendas sobre pilotes) & community escalinatas
    // Grounded in Contested Cities (2019), FLACSO Zaracay 5, Tesis FAU-UCE & OSM Node 5368813494 (-0.25589, -79.16618)
    const zaracayRiberaDwellings: ZaracayRiberaDwellingSpec[] = [
      // Zaracay 5 Ribera Sur (between Av. Galápagos bridge & Av. Río Toachi bridge)
      { id: 'z5_rib_1', lat: -0.25624, lon: -79.16692, yawRad: 0.22, widthM: 0.36, depthM: 0.28, floors: 1, wallHex: 0xefe1ba, roofHex: 0x8c4435, hasBlueTank: true },
      { id: 'z5_rib_2', lat: -0.25616, lon: -79.16656, yawRad: 0.24, widthM: 0.38, depthM: 0.30, floors: 2, wallHex: 0xf2e8d9, roofHex: 0x6b7785, hasBlueTank: false },
      { id: 'z5_rib_3', lat: -0.25606, lon: -79.16622, yawRad: 0.24, widthM: 0.40, depthM: 0.30, floors: 2, wallHex: 0xe7c8b0, roofHex: 0x7c513e, hasBlueTank: true },
      { id: 'z5_rib_4', lat: -0.25598, lon: -79.16588, yawRad: 0.25, widthM: 0.36, depthM: 0.28, floors: 1, wallHex: 0xd5e4ef, roofHex: 0x6b7785, hasBlueTank: false },
      { id: 'z5_rib_5', lat: -0.25648, lon: -79.16672, yawRad: 0.22, widthM: 0.38, depthM: 0.30, floors: 2, wallHex: 0xd8e8dc, roofHex: 0xa44d3a, hasBlueTank: true },
      { id: 'z5_rib_6', lat: -0.25638, lon: -79.16634, yawRad: 0.22, widthM: 0.36, depthM: 0.28, floors: 1, wallHex: 0xe4e2dc, roofHex: 0x6b7785, hasBlueTank: false },
      { id: 'z5_rib_7', lat: -0.25628, lon: -79.16596, yawRad: 0.24, widthM: 0.38, depthM: 0.28, floors: 2, wallHex: 0xebe6df, roofHex: 0x3b607a, hasBlueTank: true },
      { id: 'z5_rib_8', lat: -0.25618, lon: -79.16562, yawRad: 0.26, widthM: 0.35, depthM: 0.27, floors: 1, wallHex: 0xefe1ba, roofHex: 0x7c513e, hasBlueTank: false },
      // Zaracay Ribera Este (east of Av. Río Toachi overlooking central Río Pove meander)
      { id: 'z5_est_1', lat: -0.25534, lon: -79.16432, yawRad: 0.34, widthM: 0.38, depthM: 0.30, floors: 2, wallHex: 0xf2e8d9, roofHex: 0x6b7785, hasBlueTank: true },
      { id: 'z5_est_2', lat: -0.25518, lon: -79.16396, yawRad: 0.36, widthM: 0.36, depthM: 0.28, floors: 1, wallHex: 0xdcb5a2, roofHex: 0xa44d3a, hasBlueTank: false },
      { id: 'z5_est_3', lat: -0.25502, lon: -79.16362, yawRad: 0.38, widthM: 0.40, depthM: 0.30, floors: 2, wallHex: 0xd5e4ef, roofHex: 0x6b7785, hasBlueTank: true },
      { id: 'z5_est_4', lat: -0.25484, lon: -79.16328, yawRad: 0.38, widthM: 0.36, depthM: 0.28, floors: 1, wallHex: 0xd8e8dc, roofHex: 0x7c513e, hasBlueTank: false },
      { id: 'z5_est_5', lat: -0.25462, lon: -79.16296, yawRad: 0.32, widthM: 0.38, depthM: 0.29, floors: 2, wallHex: 0xefe1ba, roofHex: 0x3b607a, hasBlueTank: true },
      { id: 'z5_est_6', lat: -0.25548, lon: -79.16372, yawRad: 0.34, widthM: 0.36, depthM: 0.28, floors: 1, wallHex: 0xe7c8b0, roofHex: 0x6b7785, hasBlueTank: false },
    ];
    const zaracayEscalinatas: { start: [number, number]; end: [number, number] }[] = [
      { start: [-0.25672, -79.16614], end: [-0.25604, -79.16608] },
      { start: [-0.25596, -79.16354], end: [-0.25518, -79.16346] },
    ];
    const riberaDwellingsGroup = buildZaracayRiberaDwellingsAndEscalinatasGroup({
      dwellings: zaracayRiberaDwellings,
      escalinatas: zaracayEscalinatas,
      projectLatLon: sampleTerrainAt,
      sampleGroundY: sampleGroundYAtWorld,
      textures,
    });
    optimizeStaticGroupByMaterial(riberaDwellingsGroup);
    landmarksGroup.add(riberaDwellingsGroup);
    for (const d of zaracayRiberaDwellings) {
      const dp = sampleTerrainAt(d.lat, d.lon);
      buildingReservedObstacles.push(createOBB(d.id, dp.x, dp.z, d.widthM + 0.12, d.depthM + 0.12, d.yawRad));
    }

    // Reserve full bridge decks + approach ramps so zero generic buildings spawn near bridge abutments
    for (let bi = 0; bi < bridgeSpans.length; bi++) {
      const sp = bridgeSpans[bi];
      buildingReservedObstacles.push(
        createOBB(
          `bridge_${bi}`,
          sp.centerX,
          sp.centerZ,
          sp.totalHalfWidth * 2 + 0.42,
          sp.deckLength + sp.approachLen * 1.15,
          sp.yawRad,
        ),
      );
    }

    // Parque Zaracay internal solid obstacles (central circular fountain planter & 4 raised garden beds)
    const parkInternalObstacles: SolidObstacle2D[] = [
      createOBB('zaracay_fountain', plazaPos.x + 0.16, plazaPos.z, 1.24, 1.24, 0),
      createOBB('zaracay_bed_ne', plazaPos.x + 0.72, plazaPos.z - 0.8, 0.72, 0.76, 0),
      createOBB('zaracay_bed_se', plazaPos.x + 0.72, plazaPos.z + 0.8, 0.72, 0.76, 0),
      createOBB('zaracay_bed_nw', plazaPos.x - 0.64, plazaPos.z - 0.8, 0.92, 0.72, 0),
      createOBB('zaracay_bed_sw', plazaPos.x - 0.64, plazaPos.z + 0.8, 0.92, 0.72, 0),
    ];

    const redondelPos = sampleTerrainAt(-0.25742, -79.16532);
    const redondelGrp = buildRedondelGroup(textures);
    redondelGrp.position.set(redondelPos.x, redondelPos.y + 0.01, redondelPos.z);
    landmarksGroup.add(redondelGrp);
    const redondelObb = createOBB('redondel_pio_xii', redondelPos.x, redondelPos.z, 0.95, 0.95, 0);
    nonParkLandmarkObstacles.push(redondelObb);
    buildingReservedObstacles.push(redondelObb);

    // Boulevard & Park Tropical Palm Trees
    for (const [lat, lon, sc] of PALM_LOCATIONS) {
      const pp = sampleTerrainAt(lat, lon);
      const palm = buildTropicalPalmGroup(sc);
      palm.position.set(pp.x, pp.y - 0.02, pp.z);
      palm.rotation.y = (lat + lon) * 1000;
      landmarksGroup.add(palm);
    }
    scene.add(landmarksGroup);

    // Build road & walkway corridors so ZERO generic buildings overlap streets, sidewalks, or traffic lanes
    const roadCorridors: RoadCorridor2D[] = [
      ...STREET_SEGMENTS.map((seg, idx) => ({
        id: `street_${idx}_${seg.name}`,
        halfWidth: seg.kind === 'avenida' ? 0.44 : 0.25,
        points: seg.points.map(([lat, lon]) => {
          const pt = sampleTerrainAt(lat, lon);
          return { x: pt.x, z: pt.z };
        }),
      })),
      ...VEHICLE_TRAFFIC_ROUTES.map((routeSpec) => ({
        id: `veh_${routeSpec.id}`,
        halfWidth: 0.44,
        points: routeSpec.points.map(([lat, lon]) => {
          const pt = sampleTerrainAt(lat, lon);
          return { x: pt.x, z: pt.z };
        }),
      })),
    ];

    const isRiverOrBankCell = (wx: number, wz: number): boolean => {
      const fx = Math.max(0, Math.min(1, wx / WORLD_WIDTH + 0.5));
      const fz = Math.max(0, Math.min(1, wz / WORLD_DEPTH + 0.5));
      const r0 = Math.max(0, Math.min(rows - 1, Math.round(fz * (rows - 1))));
      const c0 = Math.max(0, Math.min(cols - 1, Math.round(fx * (cols - 1))));
      for (let dr = -1; dr <= 1; dr++) {
        const rr = r0 + dr;
        if (rr < 0 || rr >= rows) continue;
        for (let dc = -1; dc <= 1; dc++) {
          const cc = c0 + dc;
          if (cc < 0 || cc >= cols) continue;
          if (liveTerrain.riverMask[rr * cols + cc] > 0) return true;
        }
      }
      return false;
    };

    // 3. Real 3D Santo Domingo Neighborhood Houses (replacing flat satellite imagery across Zaracay Sur, Centro & Norte)
    const rawUrbanBuildings = buildDetailedNeighborhoodHouses(
      buildUrbanBuildingsList(REAL_BUILDINGS),
    ).map((b) => {
      const pos = sampleTerrainAt(b.lat, b.lon);
      const wallH = b.floors * BUILDING_FLOOR_HEIGHT;
      const obb = createOBB('tmp', pos.x, pos.z, b.widthScale, b.depthScale, b.yawRad);
      const corners = getOBBCorners(obb);
      let minCornerY = pos.y;
      let maxCornerY = pos.y;
      for (const corner of corners) {
        const cy = sampleGroundYAtWorld(corner.x, corner.z);
        if (cy < minCornerY) minCornerY = cy;
        if (cy > maxCornerY) maxCornerY = cy;
      }
      const wallBaseY = Math.max(pos.y - 0.02, maxCornerY - 0.04);
      return { ...pos, ...b, wallH, minCornerY, maxCornerY, wallBaseY };
    });

    const buildingMeta = filterBuildingsOutsideCorridors(
      rawUrbanBuildings.filter((b) => b.maxCornerY - b.minCornerY <= 0.58),
      roadCorridors,
      buildingReservedObstacles,
      0.06,
      isRiverOrBankCell,
    );

    const filteredBuildingOBBs: SolidObstacle2D[] = buildingMeta.map((b, i) =>
      createOBB(`bldg_${i}`, b.x, b.z, b.widthScale, b.depthScale, b.yawRad),
    );
    const buildingAndLandmarkObstacles: SolidObstacle2D[] = [
      ...nonParkLandmarkObstacles,
      ...filteredBuildingOBBs,
    ];
    const solidObstacles: SolidObstacle2D[] = [
      ...buildingAndLandmarkObstacles,
      ...parkInternalObstacles,
    ];

    const commercialBuildings = buildingMeta.filter((b) => b.style === 'commercial');
    const residentialBuildings = buildingMeta.filter((b) => b.style === 'residential');
    const modernBuildings = buildingMeta.filter((b) => b.style === 'modern');

    const wallGeo = new THREE.BoxGeometry(1, 1, 1);
    const wallCommMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.facadeCommercial,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.facadeRoughness,
      emissive: new THREE.Color(0xffd79a),
      emissiveMap: textures.facadeEmissive,
      emissiveIntensity: 0.0,
      roughness: 0.96,
      metalness: 0.02,
      envMapIntensity: 0.34,
    });
    const wallResMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.facadeResidential,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: textures.facadeRoughness,
      emissive: new THREE.Color(0xffd28a),
      emissiveMap: textures.facadeEmissive,
      emissiveIntensity: 0.0,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.24,
    });
    const wallModMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.facadeModernGlass,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: textures.facadeRoughness,
      emissive: new THREE.Color(0xffe4b5),
      emissiveMap: textures.facadeEmissive,
      emissiveIntensity: 0.0,
      roughness: 0.74,
      metalness: 0.14,
      envMapIntensity: 0.55,
    });

    const populateWallInstanced = (
      list: typeof buildingMeta,
      mat: THREE.MeshStandardMaterial,
    ): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(wallGeo, mat, Math.max(1, list.length));
      // Keep real shadow casting exclusively on hero landmarks/monuments/bridges (buildings have radial contact AO!)
      mesh.castShadow = false;
      mesh.receiveShadow = !isSoftwareGl;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        _dummy.position.set(b.x, b.wallBaseY + b.wallH * 0.5, b.z);
        _dummy.rotation.set(0, b.yawRad, 0);
        _dummy.scale.set(b.widthScale, b.wallH, b.depthScale);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
        _color.setHex(b.wallHex);
        mesh.setColorAt(i, _color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      return mesh;
    };

    const wallsCommMesh = populateWallInstanced(commercialBuildings, wallCommMat);
    const wallsResMesh = populateWallInstanced(residentialBuildings, wallResMat);
    const wallsModMesh = populateWallInstanced(modernBuildings, wallModMat);
    scene.add(wallsCommMesh, wallsResMesh, wallsModMesh);

    // Architectural cornice bands & cantilevered mid-floor balcony ledges breaking up boxy silhouettes
    const multiStoryBuildings = buildingMeta.filter((b) => b.floors >= 2);
    const buildingTrimGeo = createBuildingTrimGeometry();
    const buildingTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd9d4c8,
      map: textures.concreteWeathered,
      normalMap: textures.concreteNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.2,
    });
    const buildingTrimMesh = new THREE.InstancedMesh(
      buildingTrimGeo,
      buildingTrimMat,
      Math.max(1, multiStoryBuildings.length),
    );
    buildingTrimMesh.castShadow = false;
    buildingTrimMesh.receiveShadow = !isSoftwareGl;
    for (let i = 0; i < multiStoryBuildings.length; i++) {
      const b = multiStoryBuildings[i];
      _dummy.position.set(b.x, b.wallBaseY + b.wallH * 0.5, b.z);
      _dummy.rotation.set(0, b.yawRad, 0);
      _dummy.scale.set(b.widthScale, b.wallH, b.depthScale);
      _dummy.updateMatrix();
      buildingTrimMesh.setMatrixAt(i, _dummy.matrix);
    }
    buildingTrimMesh.instanceMatrix.needsUpdate = true;
    buildingTrimMesh.computeBoundingSphere();
    scene.add(buildingTrimMesh);

    // Soft radial ambient-occlusion contact shadows grounding every house onto the terrain
    const contactShadowGeo = new THREE.PlaneGeometry(1, 1);
    contactShadowGeo.rotateX(-Math.PI / 2);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowSoft,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const buildingShadowsMesh = new THREE.InstancedMesh(
      contactShadowGeo,
      contactShadowMat,
      Math.max(1, buildingMeta.length),
    );
    for (let i = 0; i < buildingMeta.length; i++) {
      const b = buildingMeta[i];
      _dummy.position.set(b.x, b.minCornerY + 0.018, b.z);
      _dummy.rotation.set(0, b.yawRad, 0);
      _dummy.scale.set(b.widthScale * 1.48, 1, b.depthScale * 1.48);
      _dummy.updateMatrix();
      buildingShadowsMesh.setMatrixAt(i, _dummy.matrix);
    }
    buildingShadowsMesh.instanceMatrix.needsUpdate = true;
    buildingShadowsMesh.computeBoundingSphere();
    scene.add(buildingShadowsMesh);

    // Concrete retaining foundations underneath every urban house so hillside corners never float or collapse
    const foundationGeo = new THREE.BoxGeometry(1.01, 1, 1.01);
    const foundationMat = new THREE.MeshStandardMaterial({
      color: 0x707882,
      map: textures.concreteWeathered,
      normalMap: textures.concreteNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    const foundationsMesh = new THREE.InstancedMesh(
      foundationGeo,
      foundationMat,
      Math.max(1, buildingMeta.length),
    );
    foundationsMesh.receiveShadow = !isSoftwareGl;
    for (let i = 0; i < buildingMeta.length; i++) {
      const b = buildingMeta[i];
      const botY = b.minCornerY - 0.18;
      const topY = b.wallBaseY + 0.04;
      const fH = Math.max(0.18, topY - botY);
      _dummy.position.set(b.x, botY + fH * 0.5, b.z);
      _dummy.rotation.set(0, b.yawRad, 0);
      _dummy.scale.set(b.widthScale, fH, b.depthScale);
      _dummy.updateMatrix();
      foundationsMesh.setMatrixAt(i, _dummy.matrix);
    }
    foundationsMesh.instanceMatrix.needsUpdate = true;
    foundationsMesh.computeBoundingSphere();
    scene.add(foundationsMesh);

    // Real 3D Pitched Gabled Roofs (teja / duratecho zinc) + Concrete Terrace Slabs + Blue Rooftop Water Tanks
    const gabledHouses = buildingMeta.filter((b) => b.roofStyle === 'gabled');
    const terraceHouses = buildingMeta.filter((b) => b.roofStyle === 'terrace');
    const waterTankHouses = buildingMeta.filter((b) => b.hasWaterTank);

    const gabledRoofGeo = createGabledRoofGeometry();
    const gabledRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.roofZinc,
      normalMap: textures.roofNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.78,
      metalness: 0.06,
      envMapIntensity: 0.28,
    });
    const gabledRoofsMesh = new THREE.InstancedMesh(
      gabledRoofGeo,
      gabledRoofMat,
      Math.max(1, gabledHouses.length),
    );
    gabledRoofsMesh.castShadow = false;
    gabledRoofsMesh.receiveShadow = !isSoftwareGl;
    for (let i = 0; i < gabledHouses.length; i++) {
      const b = gabledHouses[i];
      _dummy.position.set(b.x, b.wallBaseY + b.wallH - 0.005, b.z);
      _dummy.rotation.set(0, b.yawRad, 0);
      _dummy.scale.set(b.widthScale, 0.72 + (b.floors === 1 ? 0.18 : 0.08), b.depthScale);
      _dummy.updateMatrix();
      gabledRoofsMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(b.roofHex);
      gabledRoofsMesh.setColorAt(i, _color);
    }
    gabledRoofsMesh.instanceMatrix.needsUpdate = true;
    if (gabledRoofsMesh.instanceColor) gabledRoofsMesh.instanceColor.needsUpdate = true;
    gabledRoofsMesh.computeBoundingSphere();

    const terraceRoofGeo = new THREE.BoxGeometry(1.06, 0.068, 1.06);
    const terraceRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.concreteWeathered,
      normalMap: textures.concreteNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    const terraceRoofsMesh = new THREE.InstancedMesh(
      terraceRoofGeo,
      terraceRoofMat,
      Math.max(1, terraceHouses.length),
    );
    terraceRoofsMesh.castShadow = false;
    terraceRoofsMesh.receiveShadow = !isSoftwareGl;
    for (let i = 0; i < terraceHouses.length; i++) {
      const b = terraceHouses[i];
      _dummy.position.set(b.x, b.wallBaseY + b.wallH + 0.032, b.z);
      _dummy.rotation.set(0, b.yawRad, 0);
      _dummy.scale.set(b.widthScale, 1, b.depthScale);
      _dummy.updateMatrix();
      terraceRoofsMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(b.roofHex);
      terraceRoofsMesh.setColorAt(i, _color);
    }
    terraceRoofsMesh.instanceMatrix.needsUpdate = true;
    if (terraceRoofsMesh.instanceColor) terraceRoofsMesh.instanceColor.needsUpdate = true;
    terraceRoofsMesh.computeBoundingSphere();

    // Iconic Ecuadorian blue rooftop Rotoplas water tanks atop flat concrete terraces
    const waterTankGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.082, 8);
    const waterTankMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.42,
      metalness: 0.14,
    });
    const waterTanksMesh = new THREE.InstancedMesh(
      waterTankGeo,
      waterTankMat,
      Math.max(1, waterTankHouses.length),
    );
    for (let i = 0; i < waterTankHouses.length; i++) {
      const b = waterTankHouses[i];
      const cosY = Math.cos(b.yawRad);
      const sinY = Math.sin(b.yawRad);
      const ox = b.widthScale * 0.22;
      const oz = -b.depthScale * 0.18;
      _dummy.position.set(
        b.x + ox * cosY + oz * sinY,
        b.wallBaseY + b.wallH + 0.105,
        b.z - ox * sinY + oz * cosY,
      );
      _dummy.rotation.set(0, b.yawRad, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      waterTanksMesh.setMatrixAt(i, _dummy.matrix);
    }
    waterTanksMesh.instanceMatrix.needsUpdate = true;
    waterTanksMesh.computeBoundingSphere();

    scene.add(gabledRoofsMesh, terraceRoofsMesh, waterTanksMesh);

    // 4. GTA V-Quality Chocó-Andino Tropical Forest (fissured bark trunks + alpha-cutout leafy branch card canopies)
    const filteredTrees = REAL_TREES.filter(
      ([lat, lon]) =>
        !(lat > -0.25515 && lat < -0.25385 && lon > -79.16995 && lon < -79.16745),
    );
    const baseTreeMeta = filteredTrees.map(([lat, lon, scale], idx) => {
      const base = sampleTerrainAt(lat, lon);
      const jx = (((idx * 73) % 100) / 100 - 0.5) * 0.34;
      const jz = (((idx * 41) % 100) / 100 - 0.5) * 0.34;
      return {
        ...base,
        x: Math.max(-WORLD_WIDTH * 0.49, Math.min(WORLD_WIDTH * 0.49, base.x + jx)),
        z: Math.max(-WORLD_DEPTH * 0.49, Math.min(WORLD_DEPTH * 0.49, base.z + jz)),
        scale,
      };
    });

    // Dense Chocó-Andino rainforest understory infill around green hillsides & Río Pove corridor
    const treeMeta = [...baseTreeMeta];
    for (let i = 0; i < 240; i++) {
      const baseTree = baseTreeMeta[i % baseTreeMeta.length];
      const ang = hashSeed(i * 19.3 + 4.1) * Math.PI * 2;
      const dist = 0.55 + hashSeed(i * 31.7 + 8.3) * 1.45;
      const nx = Math.max(-WORLD_WIDTH * 0.48, Math.min(WORLD_WIDTH * 0.48, baseTree.x + Math.cos(ang) * dist));
      const nz = Math.max(-WORLD_DEPTH * 0.48, Math.min(WORLD_DEPTH * 0.48, baseTree.z + Math.sin(ang) * dist));
      // Keep Parque Zaracay plaza & immediate municipal block clear
      if (nx < -8.2 && nz > -3.2 && nz < 2.4) continue;
      // Avoid river center channel and dense road spines
      const col = Math.round(((nx + WORLD_WIDTH / 2) / WORLD_WIDTH) * (cols - 1));
      const row = Math.round(((nz + WORLD_DEPTH / 2) / WORLD_DEPTH) * (rows - 1));
      const idxCell = Math.max(0, Math.min(rows - 1, row)) * cols + Math.max(0, Math.min(cols - 1, col));
      if ((liveTerrain.riverMask[idxCell] ?? 0) > 0.25) continue;
      const ny = sampleGroundYAtWorld(nx, nz);
      treeMeta.push({
        x: nx,
        y: ny,
        z: nz,
        row,
        col,
        scale: baseTree.scale * (0.85 + hashSeed(i * 11.9) * 0.48),
      });
    }

    const trunkGeo = createOrganicTreeTrunkGeometry();
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.treeBark,
      normalMap: textures.barkNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.94,
      metalness: 0.02,
    });
    const trunksMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeMeta.length);
    trunksMesh.castShadow = false;

    const crownGeo = createLeafyFoliageClusterGeometry();
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.foliageCanopyAlpha,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.68,
      metalness: 0.0,
      envMapIntensity: 0.30,
    });
    const crownsMainMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeMeta.length);
    const crownsTopMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeMeta.length);
    crownsMainMesh.castShadow = false;
    crownsTopMesh.castShadow = false;

    const treeShadowsMesh = new THREE.InstancedMesh(
      contactShadowGeo,
      contactShadowMat,
      treeMeta.length,
    );

    for (let i = 0; i < treeMeta.length; i++) {
      const t = treeMeta[i];
      const vFrac = hashSeed(i * 91.7 + 17.3);
      const vFrac2 = hashSeed(i * 43.1 + 9.2);
      const s = t.scale * (0.64 + vFrac * 0.46);
      const ang = (i * 1.37) % (Math.PI * 2);

      // Soft canopy ground shadow underneath every tree
      _dummy.position.set(t.x, t.y + 0.014, t.z);
      _dummy.rotation.set(0, ang, 0);
      _dummy.scale.set(s * 0.88, 1, s * 0.88);
      _dummy.updateMatrix();
      treeShadowsMesh.setMatrixAt(i, _dummy.matrix);

      // Slight organic trunk lean like real tropical rainforest trees
      _dummy.position.set(t.x, t.y + 0.15 * s, t.z);
      _dummy.rotation.set((vFrac2 - 0.5) * 0.14, ang, (vFrac - 0.5) * 0.14);
      _dummy.scale.set(s * 0.96, s * 1.08, s * 0.96);
      _dummy.updateMatrix();
      trunksMesh.setMatrixAt(i, _dummy.matrix);

      // Broad mid-canopy leafy boughs
      _dummy.position.set(t.x, t.y + 0.36 * s, t.z);
      _dummy.rotation.set((vFrac - 0.5) * 0.18, ang * 0.85, (vFrac2 - 0.5) * 0.18);
      _dummy.scale.set(s * 1.56, s * 1.18, s * 1.48);
      _dummy.updateMatrix();
      crownsMainMesh.setMatrixAt(i, _dummy.matrix);

      // Offset sunlit upper crown tier for authentic multi-layered Chocó-Andino canopy depth
      _dummy.position.set(
        t.x + Math.cos(ang) * 0.09 * s,
        t.y + 0.47 * s,
        t.z + Math.sin(ang) * 0.09 * s,
      );
      _dummy.rotation.set((vFrac2 - 0.5) * 0.2, ang * 1.65 + 1.1, (vFrac - 0.5) * 0.2);
      _dummy.scale.set(s * 1.04, s * 0.86, s * 1.0);
      _dummy.updateMatrix();
      crownsTopMesh.setMatrixAt(i, _dummy.matrix);

      // Rich natural Chocó-Andino botanical palette (deep mossy emerald, olive-sage, sunlit canopy tips)
      const isFloweringAccent = vFrac2 > 0.95;
      if (isFloweringAccent) {
        _color.setRGB(0.62, 0.72, 0.32);
        crownsMainMesh.setColorAt(i, _color);
        _color.setRGB(0.86, 0.78, 0.3); // Subtle native Guayacán sunlit bloom crown
        crownsTopMesh.setColorAt(i, _color);
      } else {
        const luma = 0.54 + vFrac * 0.36;
        _color.setRGB(luma * (0.76 + vFrac2 * 0.18), luma * (0.9 + vFrac * 0.12), luma * 0.68);
        crownsMainMesh.setColorAt(i, _color);
        _color.setRGB(
          Math.min(1.04, luma * (0.88 + vFrac2 * 0.18)),
          Math.min(1.08, luma * (1.02 + vFrac * 0.12)),
          luma * 0.72,
        );
        crownsTopMesh.setColorAt(i, _color);
      }
    }
    treeShadowsMesh.instanceMatrix.needsUpdate = true;
    treeShadowsMesh.computeBoundingSphere();
    trunksMesh.instanceMatrix.needsUpdate = true;
    trunksMesh.computeBoundingSphere();
    crownsMainMesh.instanceMatrix.needsUpdate = true;
    if (crownsMainMesh.instanceColor) crownsMainMesh.instanceColor.needsUpdate = true;
    crownsMainMesh.computeBoundingSphere();
    crownsTopMesh.instanceMatrix.needsUpdate = true;
    if (crownsTopMesh.instanceColor) crownsTopMesh.instanceColor.needsUpdate = true;
    crownsTopMesh.computeBoundingSphere();
    scene.add(treeShadowsMesh, trunksMesh, crownsMainMesh, crownsTopMesh);

    // Precompute Río Pove world centerline & riverbank trees eligible for hydrodynamic flood drag/uprooting
    const riverWorldPts = RIO_POVE_WAYPOINTS.map(([lat, lon]) => {
      const p = sampleTerrainAt(lat, lon);
      return { x: p.x, z: p.z };
    });

    interface DynamicTreeFloodState {
      idx: number;
      baseX: number;
      baseY: number;
      baseZ: number;
      s: number;
      ang: number;
      vFrac: number;
      vFrac2: number;
      rootResistance: number;
      leanRad: number;
      uprooted: boolean;
      x: number;
      z: number;
      spinYaw: number;
    }

    const dynamicRiparianTrees: DynamicTreeFloodState[] = [];
    for (let i = 0; i < treeMeta.length; i++) {
      const t = treeMeta[i];
      const flowInfo = computeRiverFlowVectorXZ(t.x, t.z, riverWorldPts);
      if (flowInfo.distToChannel <= 4.4) {
        const vFrac = hashSeed(i * 91.7 + 17.3);
        const vFrac2 = hashSeed(i * 43.1 + 9.2);
        const s = t.scale * (0.64 + vFrac * 0.46);
        const ang = (i * 1.37) % (Math.PI * 2);
        dynamicRiparianTrees.push({
          idx: i,
          baseX: t.x,
          baseY: t.y,
          baseZ: t.z,
          s,
          ang,
          vFrac,
          vFrac2,
          rootResistance: 0.72 + vFrac2 * 0.56,
          leanRad: 0,
          uprooted: false,
          x: t.x,
          z: t.z,
          spinYaw: ang,
        });
      }
    }
    let anyTreesDisplaced = false;

    // 5. Realistic Textured Río Pove Water Surface (Scrolling Normal/Foam Textures, Riverbed Refraction & Ripples)
    const waterDepthBytes = new Uint8Array(rows * cols * 4);
    const waterDepthTex = new THREE.DataTexture(waterDepthBytes, cols, rows, THREE.RGBAFormat);
    waterDepthTex.minFilter = THREE.LinearFilter;
    waterDepthTex.magFilter = THREE.LinearFilter;
    waterDepthTex.wrapS = THREE.ClampToEdgeWrapping;
    waterDepthTex.wrapT = THREE.ClampToEdgeWrapping;
    waterDepthTex.needsUpdate = true;

    const waterUniforms = {
      uTime: { value: 0 },
      uFlowSpeed: { value: 1.2 },
      uWaveAmp: { value: 0.85 },
      uFoamIntensity: { value: 0.45 },
      uSedimentMix: { value: 0.22 },
      uSunVis: { value: 0.85 },
      uFloodStage: { value: 0.0 },
      uDarkness: { value: 0.0 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.62, -0.64).normalize() },
      uSkyReflectColor: { value: new THREE.Color(0x6db3eb) },
      uDepthTex: { value: waterDepthTex },
      uWaterNormalTex: { value: textures.waterNormal },
      uWaterFoamTex: { value: textures.waterFoam },
      uRiverbedTex: { value: textures.riverbedStone },
    };

    const waterGeo = new THREE.PlaneGeometry(
      WORLD_WIDTH,
      WORLD_DEPTH,
      WATER_SEGMENTS_X,
      WATER_SEGMENTS_Z,
    );
    waterGeo.rotateX(-Math.PI / 2);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      roughness: 0.16,
      metalness: 0.08,
      envMapIntensity: 0.82,
      depthWrite: false,
    });

    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waterUniforms.uTime;
      shader.uniforms.uFlowSpeed = waterUniforms.uFlowSpeed;
      shader.uniforms.uWaveAmp = waterUniforms.uWaveAmp;
      shader.uniforms.uFoamIntensity = waterUniforms.uFoamIntensity;
      shader.uniforms.uSedimentMix = waterUniforms.uSedimentMix;
      shader.uniforms.uSunVis = waterUniforms.uSunVis;
      shader.uniforms.uFloodStage = waterUniforms.uFloodStage;
      shader.uniforms.uDarkness = waterUniforms.uDarkness;
      shader.uniforms.uSunDir = waterUniforms.uSunDir;
      shader.uniforms.uSkyReflectColor = waterUniforms.uSkyReflectColor;
      shader.uniforms.uDepthTex = waterUniforms.uDepthTex;
      shader.uniforms.uWaterNormalTex = waterUniforms.uWaterNormalTex;
      shader.uniforms.uWaterFoamTex = waterUniforms.uWaterFoamTex;
      shader.uniforms.uRiverbedTex = waterUniforms.uRiverbedTex;

      shader.vertexShader =
        `
        uniform float uTime;
        uniform float uFlowSpeed;
        uniform float uWaveAmp;
        uniform float uFloodStage;
        uniform sampler2D uDepthTex;
        varying vec2 vWaterUv;
        varying vec3 vWaterWorldPos;
        varying float vWaveCrest;
        varying float vWaveSlope;
        ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vWaterUv = uv;
        vec4 wdVert = texture2D(uDepthTex, uv);
        float dVert = wdVert.r * 6.0;
        float chVert = wdVert.g;
        float wetVert = mix(
          smoothstep(0.42, 0.85, chVert),
          smoothstep(0.04, 0.22, max(dVert, chVert * 0.4)),
          uFloodStage
        );
        vec2 flowDirV = normalize(vec2(-0.92, 0.39));
        vec2 crossDirV = vec2(-flowDirV.y, flowDirV.x);
        float alongV = dot(position.xz, flowDirV);
        float crossV = dot(position.xz, crossDirV);

        // Smooth long-wavelength rolling river swells (proportioned to grid spacing — zero jagged triangles)
        float surgePower = mix(0.22, 1.0, uFloodStage);
        float speedSmooth = uFlowSpeed * (0.92 + uFloodStage * 0.34);
        float p1 = alongV * 1.05 - uTime * (1.85 * speedSmooth) + crossV * 0.42;
        float p2 = alongV * 1.92 - uTime * (2.65 * speedSmooth) - crossV * 0.95;
        float p3 = alongV * 0.58 - uTime * (1.15 * speedSmooth) + crossV * 0.25;

        float s1 = sin(p1);
        float s2 = cos(p2);
        float s3 = sin(p3);

        // Gentle, silky liquid undulation that stays cleanly seated in the channel
        float ampScale = uWaveAmp * wetVert * mix(0.32, 0.88, surgePower);
        float waveH = (s1 * 0.017 + s2 * 0.010 + s3 * 0.012) * ampScale;
        transformed.y += waveH;

        vWaveCrest = clamp((s1 * 0.55 + s2 * 0.30 + s3 * 0.15) * 0.5 + 0.5, 0.0, 1.0) * wetVert;
        vWaveSlope = clamp((cos(p1) * 0.65 - sin(p2) * 0.35) * ampScale * 4.2, -0.65, 0.65);
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `,
      );

      shader.fragmentShader =
        `
        uniform float uTime;
        uniform float uFlowSpeed;
        uniform float uFoamIntensity;
        uniform float uSedimentMix;
        uniform float uSunVis;
        uniform float uFloodStage;
        uniform float uDarkness;
        uniform vec3 uSunDir;
        uniform vec3 uSkyReflectColor;
        uniform sampler2D uDepthTex;
        uniform sampler2D uWaterNormalTex;
        uniform sampler2D uWaterFoamTex;
        uniform sampler2D uRiverbedTex;
        varying vec2 vWaterUv;
        varying vec3 vWaterWorldPos;
        varying float vWaveCrest;
        varying float vWaveSlope;

        float wHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float wNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),
            mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec4 wdFrag = texture2D(uDepthTex, vWaterUv);
        float dMeters = wdFrag.r * 6.0;
        float isChannel = wdFrag.g;

        // Strictly confine Normal flow inside the carved Río Pove channel so zero water spills or clips banks!
        float normalMask = smoothstep(0.46, 0.88, isChannel);
        float floodMask = smoothstep(0.04, 0.24, max(dMeters, isChannel * 0.55));
        float wetAlpha = mix(normalMask, floodMask, uFloodStage);
        if (wetAlpha < 0.02) discard;

        // Suspended earth/clay turbidity rises naturally with rain & surging floodwaters
        float mudLoad = clamp(max(uSedimentMix * 0.92, uFloodStage * 0.94), 0.0, 1.0);
        vec2 flowDirF = normalize(vec2(-0.92, 0.39));
        vec2 crossDirF = vec2(-flowDirF.y, flowDirF.x);
        vec2 uvFlow = vec2(dot(vWaterWorldPos.xz, flowDirF), dot(vWaterWorldPos.xz, crossDirF));

        // Organic eddy distortion + dual-phase flow-map advection (eliminates rigid treadmill scrolling)
        float eddyField = wNoise(uvFlow * vec2(0.32, 0.55));
        float eddyShift = (eddyField - 0.5) * 0.34;
        float flowRate = (0.30 + 0.38 * uFlowSpeed) * (1.0 + uFloodStage * 0.35);
        float cycleTime = uTime * flowRate * 0.34;
        float phase0 = fract(cycleTime);
        float phase1 = fract(cycleTime + 0.5);
        float phaseMix = abs(2.0 * phase0 - 1.0);
        float advSpan = 1.65;

        vec2 flowVec = vec2(1.0, eddyShift * 0.55);
        vec2 baseUv0 = uvFlow * vec2(0.42, 0.72) - flowVec * (phase0 * advSpan);
        vec2 baseUv1 = uvFlow * vec2(0.42, 0.72) - flowVec * (phase1 * advSpan) + vec2(0.37, 0.61);

        vec3 nA0 = texture2D(uWaterNormalTex, baseUv0).xyz * 2.0 - 1.0;
        vec3 nA1 = texture2D(uWaterNormalTex, baseUv1).xyz * 2.0 - 1.0;
        vec3 nPrimary = mix(nA0, nA1, phaseMix);

        // Secondary cross-ripples for crisp micro-facets and shimmering capillary waves
        float cycleFine = uTime * flowRate * 0.52;
        float fPhase0 = fract(cycleFine);
        float fPhase1 = fract(cycleFine + 0.5);
        float fMix = abs(2.0 * fPhase0 - 1.0);
        vec2 fineUv0 = uvFlow * vec2(1.18, 1.75) - vec2(1.0, -0.18) * (fPhase0 * 1.45);
        vec2 fineUv1 = uvFlow * vec2(1.18, 1.75) - vec2(1.0, -0.18) * (fPhase1 * 1.45) + vec2(0.53, 0.29);
        vec3 nFine = mix(
          texture2D(uWaterNormalTex, fineUv0).xyz * 2.0 - 1.0,
          texture2D(uWaterNormalTex, fineUv1).xyz * 2.0 - 1.0,
          fMix
        );

        float normalStrength = mix(0.28, 0.54, uFloodStage);
        vec3 waterN = normalize(vec3(
          (nPrimary.x * 0.62 + nFine.x * 0.38) * normalStrength + flowDirF.x * vWaveSlope * 0.24,
          1.0,
          (nPrimary.y * 0.62 + nFine.y * 0.38) * normalStrength + flowDirF.y * vWaveSlope * 0.24
        ));

        vec3 viewDir = normalize(cameraPosition - vWaterWorldPos);
        float ndotv = clamp(dot(viewDir, waterN), 0.0, 1.0);
        // True Schlick Fresnel (F0 = 0.02 for water) — liquid glassy reflection at grazing angles
        float fresnel = clamp(0.02 + 0.98 * pow(1.0 - ndotv, 4.6), 0.0, 0.86);

        // Beer-Lambert optical depth absorption & refracted riverbed pebbles in clear/normal water
        float depthNorm = clamp(dMeters / 2.2, 0.0, 1.0);
        vec3 beerAbsorb = exp(-vec3(1.15, 0.48, 0.34) * (dMeters * 0.95));
        vec2 bedUv = vWaterWorldPos.xz * 0.92 + waterN.xz * 0.04;
        vec3 bedStone = texture2D(uRiverbedTex, bedUv).rgb * vec3(0.52, 0.50, 0.40);

        // Swirling suspended silt plumes Advected smoothly with dual-phase blend
        float silt0 = wNoise(uvFlow * vec2(0.75, 1.35) - flowVec * (phase0 * 1.8));
        float silt1 = wNoise(uvFlow * vec2(0.75, 1.35) - flowVec * (phase1 * 1.8) + vec2(2.4, 1.7));
        float mudSwirl = mix(silt0, silt1, phaseMix);

        // Natural tropical Andean river palette (calm emerald-teal river -> wet rich chocolate-earth flood)
        vec3 clearShallow = mix(vec3(0.11, 0.24, 0.21), bedStone, clamp(beerAbsorb.g * 0.62 * (1.0 - mudLoad), 0.0, 0.58));
        vec3 clearDeep = vec3(0.045, 0.115, 0.125);

        vec3 muddyTrough = vec3(0.10, 0.068, 0.040);
        vec3 muddyMid = vec3(0.22, 0.148, 0.085);
        vec3 muddySilt = vec3(0.32, 0.215, 0.122);
        vec3 muddyShallow = mix(muddyMid, muddySilt, smoothstep(0.28, 0.78, mudSwirl));
        vec3 muddyDeep = mix(muddyTrough, muddyMid, mudSwirl * 0.38);

        vec3 waterBody = mix(
          mix(clearShallow, muddyShallow, mudLoad),
          mix(clearDeep, muddyDeep, mudLoad),
          smoothstep(0.06, 0.72, depthNorm)
        );

        // Subtle subsurface wave scatter & gentle trough shading so liquid volume reads cleanly
        float sunWrap = clamp(dot(waterN, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);
        float subScatter = pow(clamp(vWaveCrest, 0.0, 1.0), 1.6) * sunWrap * (0.14 + 0.10 * uSunVis);
        vec3 scatterCol = mix(vec3(0.10, 0.28, 0.24), vec3(0.28, 0.18, 0.09), mudLoad);
        waterBody += scatterCol * subScatter;
        waterBody *= mix(0.88, 1.12, vWaveCrest * 0.75 + 0.25);

        // Sky + tropical bank canopy reflection via Schlick Fresnel (keeps muddy flood visibly wet, never matte)
        vec3 canopyBounce = mix(vec3(0.10, 0.18, 0.13), vec3(0.16, 0.15, 0.12), mudLoad);
        vec3 envRefl = mix(canopyBounce, uSkyReflectColor * mix(0.88, 0.66, mudLoad), smoothstep(0.08, 0.75, fresnel));
        envRefl *= mix(1.0, 0.35, uDarkness * 0.85);
        vec3 col = mix(waterBody, envRefl, fresnel * mix(0.68, 0.44, mudLoad));

        // Crisp liquid sun glints (Blinn-Phong half-vector specular for authentic water sparkle)
        vec3 sunDirN = normalize(uSunDir);
        vec3 halfVec = normalize(sunDirN + viewDir);
        float ndoth = max(dot(waterN, halfVec), 0.0);
        float specSparkle = pow(ndoth, mix(210.0, 96.0, mudLoad)) * mix(1.15, 0.62, mudLoad) * uSunVis;
        float specSheen = pow(ndoth, 28.0) * mix(0.18, 0.14, mudLoad) * (0.35 + 0.65 * uSunVis);
        col += mix(vec3(1.0, 0.97, 0.88), vec3(0.92, 0.83, 0.68), mudLoad * 0.75) * (specSparkle + specSheen);

        // Warm golden streetlamp shimmer on rippling water at dusk/night
        float nightRipple = smoothstep(0.55, 0.88, nFine.x * 0.5 + 0.5);
        col += vec3(0.95, 0.72, 0.36) * nightRipple * uDarkness * (0.09 + fresnel * 0.26);

        // Restrained, lacy shoreline & rapid whitewater filaments (never flat blotchy foam)
        float fTex0 = texture2D(uWaterFoamTex, uvFlow * vec2(0.55, 1.05) - flowVec * (phase0 * 1.9)).r;
        float fTex1 = texture2D(uWaterFoamTex, uvFlow * vec2(0.55, 1.05) - flowVec * (phase1 * 1.9) + vec2(0.41, 0.67)).r;
        float foamLace = mix(fTex0, fTex1, phaseMix);
        float foamFine = wNoise(uvFlow * vec2(3.4, 5.2) - flowVec * (phase0 * 2.4));

        float shoreBand = smoothstep(0.03, 0.14, wetAlpha) * (1.0 - smoothstep(0.16, 0.38, wetAlpha));
        float shoreLace = shoreBand * smoothstep(0.46, 0.78, foamLace * 0.7 + foamFine * 0.3) * (0.42 + uFoamIntensity * 0.38);
        float rapidFilaments = smoothstep(0.66, 0.90, foamLace + abs(nPrimary.x) * 0.22) * isChannel * (0.14 + uFoamIntensity * 0.34);
        float surgeCrestFoam = smoothstep(0.72, 0.94, vWaveCrest * 0.55 + foamLace * 0.52) * uFloodStage * 0.32;

        float foamMask = clamp(shoreLace + rapidFilaments + surgeCrestFoam, 0.0, 0.48);
        vec3 foamCol = mix(vec3(0.90, 0.93, 0.94), vec3(0.76, 0.69, 0.58), mudLoad * 0.78);
        foamCol *= mix(1.0, 0.45, uDarkness * 0.75);
        col = mix(col, foamCol, foamMask);

        diffuseColor.rgb = col;
        diffuseColor.a = clamp(mix(0.84, 0.97, max(depthNorm * 0.85, fresnel * 0.45 + mudLoad * 0.48)) * wetAlpha, 0.0, 0.98);
        `,
      );
    };

    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.renderOrder = 2;
    scene.add(waterMesh);

    // 5b. Volcanic Basalt Riverbank Boulders (naturally matte rock when dry, subtly damp when raining)
    const riverPoints = RIO_POVE_WAYPOINTS.map(([lat, lon]) => {
      const p = sampleTerrainAt(lat, lon);
      return new THREE.Vector3(p.x, p.y, p.z);
    });
    const riverCurve = new THREE.CatmullRomCurve3(riverPoints);

    // 5b-0. Progressive 5-Stage Río Pove Flood-Containment Engineering Works for El Niño
    // Guarded strictly against ALL bridges + approach ramps + stilt houses + urban buildings + streets
    const containmentObstacles: SolidObstacle2D[] = [
      ...buildingReservedObstacles,
      ...filteredBuildingOBBs,
    ];
    const isContainmentBlocked = (wx: number, wz: number, pad = 0.24): boolean => {
      if (isInsideBridgeDeckInterior(wx, wz, bridgeSpans)) return true;
      if (isPointInsideAnyObstacle(wx, wz, pad, containmentObstacles)) return true;
      for (let c = 0; c < roadCorridors.length; c++) {
        const cor = roadCorridors[c];
        const pts = cor.points;
        const limit = cor.halfWidth + pad * 0.72;
        for (let s = 0; s < pts.length - 1; s++) {
          if (pointToSegmentDistanceXZ(wx, wz, pts[s].x, pts[s].z, pts[s + 1].x, pts[s + 1].z) < limit) {
            return true;
          }
        }
      }
      return false;
    };

    const poveContainment = buildPoveContainmentSystem(
      riverCurve,
      sampleGroundYAtWorld,
      isContainmentBlocked,
      bridgeSpans,
      maxAniso,
      textures.grassTurf,
      textures.grassTurfNormal,
    );
    scene.add(poveContainment.group);

    // 5b-0b. Photorealistic Mapped Sinkholes (Socavones) in Barrio Zaracay & Río Pove seated cleanly above road crown
    const realisticSocavones = buildRealisticSocavonesLayer(
      ZARACAY_SOCAVONES,
      sampleTerrainAt,
      (wx, wz) => sampleGroundYAtWorld(wx, wz) + 0.076,
      maxAniso,
    );
    scene.add(realisticSocavones.group);

    // 5b-0c. Lightweight 3D Gravity & Buoyancy Physics (collapsing concrete rubble, sinkhole clods & bridge-jamming debris)
    const sampleWaterSurfaceYAtWorld = (wx: number, wz: number): number | null => {
      const fx = wx / WORLD_WIDTH + 0.5;
      const fz = wz / WORLD_DEPTH + 0.5;
      if (fx < 0 || fx > 1 || fz < 0 || fz > 1) return null;
      const depthM = bilinearSampleGrid(sceneStateRef.current.flood.depths, rows, cols, fx, fz);
      if (depthM <= 0.04) return null;
      return sampleGroundYAtWorld(wx, wz) + depthM * ELEV_SCALE;
    };

    const socavonPhysicsAnchors = ZARACAY_SOCAVONES.map((s) => {
      if (s.worldPos) {
        return { id: s.id, x: s.worldPos[0], y: s.worldPos[1], z: s.worldPos[2] };
      }
      const p = sampleTerrainAt(s.lat, s.lon);
      return { id: s.id, x: p.x, y: p.y, z: p.z };
    });

    const gravityPhysics = buildGravityPhysicsSystem(
      riverCurve,
      sampleGroundYAtWorld,
      sampleWaterSurfaceYAtWorld,
      bridgeSpans,
      socavonPhysicsAnchors,
      ELEV_SCALE,
    );
    scene.add(gravityPhysics.group);

    const boulderGeo = new THREE.DodecahedronGeometry(0.088, 1);
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.riverbedStone,
      normalMap: textures.riverbedNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.24,
    });
    const bouldersMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, BOULDER_COUNT);
    for (let i = 0; i < BOULDER_COUNT; i++) {
      const t = hashSeed(i * 5.7 + 0.3);
      const side = i % 2 === 0 ? 1 : -1;
      const bankOffset = side * (0.38 + hashSeed(i * 8.9 + 1.1) * 0.32);
      riverCurve.getPointAt(t, _curvePt);
      riverCurve.getTangentAt(t, _curveTan);
      _lateralDir.set(-_curveTan.z, 0, _curveTan.x).normalize();
      const bx = _curvePt.x + _lateralDir.x * bankOffset;
      const bz = _curvePt.z + _lateralDir.z * bankOffset;
      const by = sampleGroundYAtWorld(bx, bz);
      const s = 0.55 + hashSeed(i * 13.1 + 2.2) * 0.78;
      _dummy.position.set(bx, by - 0.018, bz);
      _dummy.rotation.set(hashSeed(i * 2.3) * 3, hashSeed(i * 4.1) * 3, 0);
      _dummy.scale.set(s * 1.28, s * 0.54, s * 1.08);
      _dummy.updateMatrix();
      bouldersMesh.setMatrixAt(i, _dummy.matrix);

      const tone = 0.65 + hashSeed(i * 19.3) * 0.35;
      _color.setRGB(tone, tone * 0.98, tone * 0.94);
      bouldersMesh.setColorAt(i, _color);
    }
    bouldersMesh.instanceMatrix.needsUpdate = true;
    if (bouldersMesh.instanceColor) bouldersMesh.instanceColor.needsUpdate = true;
    bouldersMesh.computeBoundingSphere();
    scene.add(bouldersMesh);

    // Shared wind uniforms driving 3D grass blades, riparian monte bushes, and broad veined tropical rosettes
    const grassUniforms = {
      uTime: { value: 0 },
      uWindVec: { value: new THREE.Vector2(0.7, 0.7) },
      uWindStrength: { value: 0.25 },
    };

    const isNearRoadCorridor = (wx: number, wz: number): boolean => {
      for (let c = 0; c < roadCorridors.length; c++) {
        const cor = roadCorridors[c];
        const pts = cor.points;
        const limit = cor.halfWidth + 0.15;
        for (let s = 0; s < pts.length - 1; s++) {
          if (pointToSegmentDistanceXZ(wx, wz, pts[s].x, pts[s].z, pts[s + 1].x, pts[s + 1].z) < limit) {
            return true;
          }
        }
      }
      return false;
    };

    // 5c. Dense Lush Riparian Monte, Ferns & Understory along Río Pove Banks & Forest Floor
    const bushGeo = createTropicalBushClusterGeometry();
    const bushMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.foliageCanopyAlpha,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.68,
      metalness: 0.0,
      envMapIntensity: 0.30,
    });
    bushMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassUniforms.uTime;
      shader.uniforms.uWindVec = grassUniforms.uWindVec;
      shader.uniforms.uWindStrength = grassUniforms.uWindStrength;
      shader.vertexShader =
        `
        uniform float uTime;
        uniform vec2 uWindVec;
        uniform float uWindStrength;
        ` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 bushWorldXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 bushWorldXZ = vec2(0.0);
        #endif
        float bushH = clamp(position.y / 0.28, 0.0, 1.0);
        float bushPhase = uTime * (1.35 + uWindStrength * 2.1) + bushWorldXZ.x * 0.7 + bushWorldXZ.y * 0.55;
        float bushBend = bushH * bushH * (0.010 + uWindStrength * 0.028) * sin(bushPhase);
        transformed.x += uWindVec.x * bushBend;
        transformed.z += uWindVec.y * bushBend;
        `,
      );
    };

    const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, RIPARIAN_BUSH_COUNT);
    bushMesh.receiveShadow = !isSoftwareGl;
    let bushPlaced = 0;
    for (let i = 0; i < RIPARIAN_BUSH_COUNT * 2 && bushPlaced < RIPARIAN_BUSH_COUNT; i++) {
      let bx: number;
      let bz: number;
      const isRiverbank = bushPlaced < Math.floor(RIPARIAN_BUSH_COUNT * 0.68);
      if (isRiverbank) {
        // Thick multi-tier emerald monte lining both banks of Río Pove right down to the water boulders
        const t = hashSeed(i * 7.13 + 0.13);
        const side = i % 2 === 0 ? 1 : -1;
        const offset = side * (0.40 + Math.pow(hashSeed(i * 11.37 + 2.1), 0.85) * 1.45);
        riverCurve.getPointAt(t, _curvePt);
        riverCurve.getTangentAt(t, _curveTan);
        _lateralDir.set(-_curveTan.z, 0, _curveTan.x).normalize();
        bx = _curvePt.x + _lateralDir.x * offset;
        bz = _curvePt.z + _lateralDir.z * offset;
      } else {
        // Shaded tropical understory monte clustered around tree trunks & green hillsides
        const tm = treeMeta[(i * 7) % treeMeta.length];
        const ang = hashSeed(i * 13.71) * Math.PI * 2;
        const rad = 0.15 + hashSeed(i * 5.33) * 0.55;
        bx = tm.x + Math.cos(ang) * rad;
        bz = tm.z + Math.sin(ang) * rad;
      }
      if (isInsideBridgeDeckInterior(bx, bz, bridgeSpans)) continue;
      if (isNearRoadCorridor(bx, bz)) continue;
      if (isPointInsideAnyObstacle(bx, bz, 0.08, buildingAndLandmarkObstacles)) continue;

      const by = sampleGroundYAtWorld(bx, bz);
      const s = isRiverbank
        ? 0.72 + hashSeed(i * 17.9 + 1.4) * 0.98
        : 0.65 + hashSeed(i * 17.9 + 1.4) * 0.85;
      _dummy.position.set(bx, by - 0.015, bz);
      _dummy.rotation.set(
        (hashSeed(i * 4.3) - 0.5) * 0.14,
        hashSeed(i * 9.7) * Math.PI * 2,
        (hashSeed(i * 6.1) - 0.5) * 0.14,
      );
      _dummy.scale.set(s * 1.24, s * 0.98, s * 1.24);
      _dummy.updateMatrix();
      bushMesh.setMatrixAt(bushPlaced, _dummy.matrix);

      // Vibrant Santo Domingo sunlit lime-emerald -> deep humid shade tint variation
      const shade = 0.68 + hashSeed(i * 23.1) * 0.36;
      const limeMix = hashSeed(i * 31.7);
      _color.setRGB(
        shade * (0.76 + limeMix * 0.20),
        shade * (0.98 + limeMix * 0.06),
        shade * (0.64 + limeMix * 0.10),
      );
      bushMesh.setColorAt(bushPlaced, _color);
      bushPlaced++;
    }
    bushMesh.count = bushPlaced;
    bushMesh.instanceMatrix.needsUpdate = true;
    if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
    bushMesh.computeBoundingSphere();
    scene.add(bushMesh);

    // 5c-2. Glossy Deeply-Veined Broad Tropical Leaf Rosettes (bijao / platanillo / oreja de elefante)
    // lining Río Pove banks & beneath the Sendero Ecológico boardwalks (matching real Río Pove flora)
    const broadLeafGeo = createBroadTropicalLeafClusterGeometry();
    const broadLeafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.broadTropicalLeafAlpha,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.54,
      metalness: 0.0,
      envMapIntensity: 0.36,
    });
    broadLeafMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassUniforms.uTime;
      shader.uniforms.uWindVec = grassUniforms.uWindVec;
      shader.uniforms.uWindStrength = grassUniforms.uWindStrength;
      shader.vertexShader =
        `
        uniform float uTime;
        uniform vec2 uWindVec;
        uniform float uWindStrength;
        ` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 leafWorldXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 leafWorldXZ = vec2(0.0);
        #endif
        float leafTip = clamp(length(position.xz) / 0.34, 0.0, 1.0);
        float leafPhase = uTime * (1.2 + uWindStrength * 1.8) + leafWorldXZ.x * 0.9 + leafWorldXZ.y * 0.7;
        float leafSway = leafTip * leafTip * (0.012 + uWindStrength * 0.032) * sin(leafPhase);
        transformed.x += uWindVec.x * leafSway;
        transformed.z += uWindVec.y * leafSway;
        transformed.y += leafSway * 0.35;
        `,
      );
    };

    const broadLeafMesh = new THREE.InstancedMesh(broadLeafGeo, broadLeafMat, BROAD_LEAF_COUNT);
    broadLeafMesh.receiveShadow = !isSoftwareGl;
    let broadLeafPlaced = 0;
    for (let i = 0; i < BROAD_LEAF_COUNT * 2 && broadLeafPlaced < BROAD_LEAF_COUNT; i++) {
      let lx: number;
      let lz: number;
      const alongRiver = broadLeafPlaced < Math.floor(BROAD_LEAF_COUNT * 0.76);
      if (alongRiver) {
        const t = hashSeed(i * 6.37 + 0.41);
        const side = i % 2 === 0 ? 1 : -1;
        const offset = side * (0.34 + Math.pow(hashSeed(i * 12.91 + 1.7), 0.82) * 1.18);
        riverCurve.getPointAt(t, _curvePt);
        riverCurve.getTangentAt(t, _curveTan);
        _lateralDir.set(-_curveTan.z, 0, _curveTan.x).normalize();
        lx = _curvePt.x + _lateralDir.x * offset;
        lz = _curvePt.z + _lateralDir.z * offset;
      } else {
        const tm = treeMeta[(i * 11) % treeMeta.length];
        const ang = hashSeed(i * 15.13) * Math.PI * 2;
        const rad = 0.16 + hashSeed(i * 8.47) * 0.48;
        lx = tm.x + Math.cos(ang) * rad;
        lz = tm.z + Math.sin(ang) * rad;
      }
      if (isInsideBridgeDeckInterior(lx, lz, bridgeSpans)) continue;
      if (isNearRoadCorridor(lx, lz)) continue;
      if (isPointInsideAnyObstacle(lx, lz, 0.06, buildingAndLandmarkObstacles)) continue;

      const ly = sampleGroundYAtWorld(lx, lz);
      const s = alongRiver
        ? 0.72 + hashSeed(i * 19.3 + 0.7) * 0.92
        : 0.62 + hashSeed(i * 19.3 + 0.7) * 0.78;
      _dummy.position.set(lx, ly - 0.012, lz);
      _dummy.rotation.set(
        (hashSeed(i * 3.7) - 0.5) * 0.12,
        hashSeed(i * 10.9) * Math.PI * 2,
        (hashSeed(i * 7.3) - 0.5) * 0.12,
      );
      _dummy.scale.set(s * 1.15, s * 1.05, s * 1.15);
      _dummy.updateMatrix();
      broadLeafMesh.setMatrixAt(broadLeafPlaced, _dummy.matrix);

      const v = 0.76 + hashSeed(i * 27.1) * 0.28;
      const fresh = hashSeed(i * 14.3);
      _color.setRGB(
        v * (0.84 + fresh * 0.18),
        v * (0.98 + fresh * 0.05),
        v * (0.82 + fresh * 0.10),
      );
      broadLeafMesh.setColorAt(broadLeafPlaced, _color);
      broadLeafPlaced++;
    }
    broadLeafMesh.count = broadLeafPlaced;
    broadLeafMesh.instanceMatrix.needsUpdate = true;
    if (broadLeafMesh.instanceColor) broadLeafMesh.instanceColor.needsUpdate = true;
    broadLeafMesh.computeBoundingSphere();
    scene.add(broadLeafMesh);

    // 5d. Real 3D Instanced Santo Domingo Tropical Grass Field (dense broad blades replacing flat GPS green areas)
    const grassGeo = createGrassTuftGeometry();
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.22,
      side: THREE.DoubleSide,
    });
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassUniforms.uTime;
      shader.uniforms.uWindVec = grassUniforms.uWindVec;
      shader.uniforms.uWindStrength = grassUniforms.uWindStrength;
      shader.vertexShader =
        `
        uniform float uTime;
        uniform vec2 uWindVec;
        uniform float uWindStrength;
        ` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 grassWorldXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 grassWorldXZ = vec2(0.0);
        #endif
        float bladeH = clamp(position.y / 0.15, 0.0, 1.0);
        float swayPhase = uTime * (1.8 + uWindStrength * 2.6) + grassWorldXZ.x * 0.85 + grassWorldXZ.y * 0.65;
        float gust = (sin(swayPhase) * 0.65 + sin(swayPhase * 2.1 + 1.3) * 0.35);
        float bend = bladeH * bladeH * (0.016 + uWindStrength * 0.048) * gust;
        transformed.x += uWindVec.x * bend;
        transformed.z += uWindVec.y * bend;
        `,
      );
    };

    const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, GRASS_TUFT_MAX_COUNT + 360);
    grassMesh.receiveShadow = !isSoftwareGl;
    let grassPlaced = 0;
    const tryAddGrassTuft = (gx: number, gz: number, seed: number, heightMul = 1.0) => {
      if (grassPlaced >= GRASS_TUFT_MAX_COUNT) return;
      if (Math.abs(gx) > WORLD_WIDTH * 0.485 || Math.abs(gz) > WORLD_DEPTH * 0.485) return;
      const fx = gx / WORLD_WIDTH + 0.5;
      const fz = gz / WORLD_DEPTH + 0.5;
      const rm = bilinearSampleGrid(liveTerrain.riverMask, rows, cols, fx, fz);
      if (rm > 0.36) return;
      if (isInsideBridgeDeckInterior(gx, gz, bridgeSpans)) return;
      if (isPointInsideAnyObstacle(gx, gz, 0.12, buildingAndLandmarkObstacles)) return;
      if (isNearRoadCorridor(gx, gz)) return;

      const gy = sampleGroundYAtWorld(gx, gz);
      const s = (0.70 + hashSeed(seed * 13.7 + 2.1) * 0.68) * heightMul;
      _dummy.position.set(gx, gy - 0.008, gz);
      _dummy.rotation.set(
        (hashSeed(seed * 3.1) - 0.5) * 0.18,
        hashSeed(seed * 9.3) * Math.PI * 2,
        (hashSeed(seed * 5.7) - 0.5) * 0.18,
      );
      _dummy.scale.set(s * 1.42, s * 0.64, s * 1.42);
      _dummy.updateMatrix();
      grassMesh.setMatrixAt(grassPlaced, _dummy.matrix);

      // Photographic Santo Domingo chartreuse-emerald grama color variation
      const v1 = hashSeed(seed * 17.3 + 4.2);
      const v2 = hashSeed(seed * 29.1 + 1.9);
      const tone = 0.64 + v1 * 0.34;
      _color.setRGB(
        tone * (0.42 + v2 * 0.18),
        tone * (0.72 + v1 * 0.22),
        tone * (0.20 + v2 * 0.09),
      );
      grassMesh.setColorAt(grassPlaced, _color);
      grassPlaced++;
    };

    // 1) Dense riverbank grass & emerald herb carpets along both sides of Río Pove
    for (let i = 0; i < 4400; i++) {
      const t = hashSeed(i * 4.71 + 0.19);
      const side = i % 2 === 0 ? 1 : -1;
      const offset = side * (0.36 + Math.pow(hashSeed(i * 11.13 + 3.7), 0.72) * 3.45);
      riverCurve.getPointAt(t, _curvePt);
      riverCurve.getTangentAt(t, _curveTan);
      _lateralDir.set(-_curveTan.z, 0, _curveTan.x).normalize();
      tryAddGrassTuft(
        _curvePt.x + _lateralDir.x * offset,
        _curvePt.z + _lateralDir.z * offset,
        i + 100,
        1.12,
      );
    }

    // 2) Green hillside understory, embankments & clearings around every tropical tree
    for (let i = 0; i < 4600; i++) {
      const tm = treeMeta[i % treeMeta.length];
      const ang = hashSeed(i * 17.9 + 1.3) * Math.PI * 2;
      const rad = 0.12 + hashSeed(i * 23.3 + 5.7) * 1.85;
      tryAddGrassTuft(tm.x + Math.cos(ang) * rad, tm.z + Math.sin(ang) * rad, i + 5000, 0.96);
    }

    // 3) Parque Zaracay garden beds & Redondel Pío XII manicured tropical grama tufts
    const parkLawnCenters: Array<[number, number, number, number]> = [
      [plazaPos.x + 0.72, plazaPos.z - 0.8, 0.34, 0.34],
      [plazaPos.x + 0.72, plazaPos.z + 0.8, 0.34, 0.34],
      [plazaPos.x - 0.64, plazaPos.z - 0.8, 0.42, 0.32],
      [plazaPos.x - 0.64, plazaPos.z + 0.8, 0.42, 0.32],
      [redondelPos.x, redondelPos.z, 0.32, 0.32],
    ];
    for (let p = 0; p < parkLawnCenters.length; p++) {
      const [cx, cz, rx, rz] = parkLawnCenters[p];
      for (let k = 0; k < 72; k++) {
        const sIdx = 12000 + p * 100 + k;
        const gx = cx + (hashSeed(sIdx * 6.1) - 0.5) * rx * 1.8;
        const gz = cz + (hashSeed(sIdx * 8.3) - 0.5) * rz * 1.8;
        const gy = sampleGroundYAtWorld(gx, gz) + (p < 4 ? 0.08 : 0.055);
        const sc = 0.64 + hashSeed(sIdx * 12.7) * 0.44;
        _dummy.position.set(gx, gy, gz);
        _dummy.rotation.set(0, hashSeed(sIdx * 3.9) * Math.PI * 2, 0);
        _dummy.scale.set(sc * 1.15, sc * 0.85, sc * 1.15);
        _dummy.updateMatrix();
        grassMesh.setMatrixAt(grassPlaced, _dummy.matrix);
        _color.setRGB(0.38, 0.74 + hashSeed(sIdx * 2.3) * 0.18, 0.22);
        grassMesh.setColorAt(grassPlaced, _color);
        grassPlaced++;
      }
    }

    grassMesh.count = grassPlaced;
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
    grassMesh.computeBoundingSphere();
    scene.add(grassMesh);

    // 5e. Dynamic Warm Urban Street/Plaza PointLights (elevated well above rooftops to avoid blown-out ceiling spots)
    const urbanNightLightCoords: Array<[number, number, number]> = [
      [plazaPos.x, plazaPos.y + 2.8, plazaPos.z],
      [-9.4, sampleGroundYAtWorld(-9.4, -0.8) + 3.1, -0.8],
      [-5.2, sampleGroundYAtWorld(-5.2, -3.5) + 2.9, -3.5],
      [-4.0, sampleGroundYAtWorld(-4.0, 2.2) + 2.9, 2.2],
      [bridgeSpans[0]?.centerX ?? -3.0, (bridgeSpans[0]?.centerTopY ?? 2.0) + 2.5, bridgeSpans[0]?.centerZ ?? 1.5],
      [bridgeSpans[1]?.centerX ?? 3.0, (bridgeSpans[1]?.centerTopY ?? 2.0) + 2.5, bridgeSpans[1]?.centerZ ?? 0.5],
      [bridgeSpans[2]?.centerX ?? 0.4, (bridgeSpans[2]?.centerTopY ?? 2.0) + 2.5, bridgeSpans[2]?.centerZ ?? 1.0],
      [7.2, sampleGroundYAtWorld(7.2, -0.4) + 2.9, -0.4],
    ];
    const urbanNightLights: THREE.PointLight[] = urbanNightLightCoords.map(([lx, ly, lz]) => {
      const pt = new THREE.PointLight(0xffd28a, 0, 10.5, 1.75);
      pt.position.set(lx, ly, lz);
      scene.add(pt);
      return pt;
    });

    // 7. Volumetric 360-Degree Cumulus Cloud Deck (2 shared SpriteMaterials across all 88 puffs -> 100% identical look, zero material bloat)
    const cloudsGroup = new THREE.Group();
    const cloudBaseMat = new THREE.SpriteMaterial({
      map: textures.cloudPuffSoft,
      color: _cloudDayBase.clone(),
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      fog: false,
    });
    const cloudCrownMat = new THREE.SpriteMaterial({
      map: textures.cloudPuffSoft,
      color: _cloudDayCrown.clone(),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      fog: false,
    });
    const volumetricClouds: VolumetricCloudPuff[] = [];
    for (let c = 0; c < CLOUD_CLUSTER_COUNT; c++) {
      // Distribute clouds around a full 360-degree panoramic ring + mid-sky canopy
      const angle = (c / CLOUD_CLUSTER_COUNT) * Math.PI * 2 + hashSeed(c * 3.7) * 0.28;
      const dist = c < 16 ? 34 + hashSeed(c * 11.3 + 1.1) * 26 : 10 + hashSeed(c * 5.3 + 3.7) * 18;
      const baseX = Math.cos(angle) * dist;
      const baseZ = Math.sin(angle) * dist;
      const baseY = c < 16 ? 8.6 + hashSeed(c * 7.1 + 2.3) * 5.2 : 14.5 + hashSeed(c * 7.1 + 2.3) * 3.2;
      const speed = 0.22 + hashSeed(c * 13.9 + 4.1) * 0.34;

      for (let p = 0; p < PUFFS_PER_CLOUD; p++) {
        const sIdx = c * PUFFS_PER_CLOUD + p;
        const isShadowBase = p === 0;
        const sprite = new THREE.Sprite(isShadowBase ? cloudBaseMat : cloudCrownMat);
        const ox = isShadowBase ? 0 : (hashSeed(sIdx * 3.7 + 1) - 0.5) * 6.4;
        const oy = isShadowBase ? -0.75 : 0.2 + hashSeed(sIdx * 5.9 + 2) * 1.35;
        const oz = (hashSeed(sIdx * 8.3 + 3) - 0.5) * 3.4;
        const baseScaleW = isShadowBase
          ? 14.5 + hashSeed(sIdx * 2.1 + 4) * 5.5
          : 10.5 + hashSeed(sIdx * 2.1 + 4) * 5.8;
        const baseScaleH = baseScaleW * (0.44 + hashSeed(sIdx * 4.7 + 5) * 0.14);

        sprite.position.set(baseX + ox, baseY + oy, baseZ + oz);
        sprite.scale.set(baseScaleW, baseScaleH, 1);
        cloudsGroup.add(sprite);

        volumetricClouds.push({
          sprite,
          baseX,
          baseY,
          baseZ,
          ox,
          oy,
          oz,
          baseScaleW,
          baseScaleH,
          speed,
          isShadowBase,
          phase: hashSeed(sIdx * 9.7) * Math.PI * 2,
        });
      }
    }
    scene.add(cloudsGroup);

    // 8. Camera-Centered High-Density Wind-Slanted Tropical Rain Curtain + Splash Ripples
    const rainGeo = new THREE.CylinderGeometry(0.007, 0.004, 0.72, 4);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
    rainMesh.frustumCulled = false;
    rainMesh.renderOrder = 4;

    const rainSeeds: RainDropSeed[] = [];
    for (let i = 0; i < RAIN_COUNT; i++) {
      rainSeeds.push({
        // Local offsets within a 28x16x28 box centered around the active viewport focus
        x: (hashSeed(i * 4.1 + 0.5) - 0.5) * 28,
        y: hashSeed(i * 7.9 + 1.2) * 16,
        z: (hashSeed(i * 11.3 + 2.3) - 0.5) * 28,
        speed: 15.5 + hashSeed(i * 3.7 + 4.1) * 8.5,
        scale: 0.7 + hashSeed(i * 9.3 + 5.7) * 0.8,
      });
    }
    scene.add(rainMesh);

    const splashGeo = new THREE.RingGeometry(0.016, 0.025, 12);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, SPLASH_COUNT);
    splashMesh.frustumCulled = false;
    splashMesh.renderOrder = 3;
    const splashSeeds: SplashRingSeed[] = [];
    for (let i = 0; i < SPLASH_COUNT; i++) {
      splashSeeds.push({
        x: (hashSeed(i * 14.3 + 1.7) - 0.5) * WORLD_WIDTH * 0.92,
        z: (hashSeed(i * 19.1 + 3.4) - 0.5) * WORLD_DEPTH * 0.92,
        phase: hashSeed(i * 6.7 + 2.9),
        speed: 1.7 + hashSeed(i * 8.1 + 4.2) * 1.3,
      });
    }
    scene.add(splashMesh);

    // 8b. 3D Jagged Forked Storm Lightning Bolt (coupled directly to INAMHI alert tiers & audio thunder)
    const LIGHTNING_SEGMENTS = 18;
    const lightningPositions = new Float32Array(LIGHTNING_SEGMENTS * 2 * 3);
    const lightningGeo = new THREE.BufferGeometry();
    lightningGeo.setAttribute('position', new THREE.BufferAttribute(lightningPositions, 3));
    const lightningMat = new THREE.LineBasicMaterial({
      color: 0xeef6ff,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const lightningBoltMesh = new THREE.LineSegments(lightningGeo, lightningMat);
    lightningBoltMesh.frustumCulled = false;
    lightningBoltMesh.visible = false;
    scene.add(lightningBoltMesh);

    let nextLightningTimeSec = 2.6;
    let activeLightningStartSec = -10;
    let activeLightningIntensity = 0;

    const rebuildLightningBolt = (seed: number) => {
      const posAttr = lightningGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      // Place bolt high in the dramatic storm sky across the horizon so it's visible from panoramic & bridge views
      const baseX = (hashSeed(seed * 7.3) - 0.5) * 34;
      const baseZ = -18 - hashSeed(seed * 11.1) * 18;
      let curX = baseX;
      let curY = 17.5;
      let curZ = baseZ;
      let segIdx = 0;
      const mainSteps = 12;

      for (let i = 0; i < mainSteps && segIdx < LIGHTNING_SEGMENTS; i++) {
        const nextX = curX + (hashSeed(seed * 19.3 + i * 3.7) - 0.5) * 2.4;
        const nextY = curY - 1.25 - hashSeed(seed * 5.9 + i * 2.1) * 0.35;
        const nextZ = curZ + (hashSeed(seed * 13.7 + i * 4.3) - 0.5) * 1.4;
        const o = segIdx * 6;
        arr[o] = curX;
        arr[o + 1] = curY;
        arr[o + 2] = curZ;
        arr[o + 3] = nextX;
        arr[o + 4] = nextY;
        arr[o + 5] = nextZ;
        segIdx++;

        // Add 2 jagged secondary branch forks off upper-mid joints
        if ((i === 3 || i === 6) && segIdx + 2 < LIGHTNING_SEGMENTS) {
          let bx = nextX;
          let by = nextY;
          let bz = nextZ;
          const bDir = i === 3 ? 1 : -1;
          for (let k = 0; k < 3 && segIdx < LIGHTNING_SEGMENTS; k++) {
            const nbx = bx + bDir * (0.9 + hashSeed(seed * 31 + i + k) * 0.9);
            const nby = by - 0.95 - hashSeed(seed * 23 + k) * 0.45;
            const nbz = bz + (hashSeed(seed * 17 + k) - 0.5) * 0.8;
            const bo = segIdx * 6;
            arr[bo] = bx;
            arr[bo + 1] = by;
            arr[bo + 2] = bz;
            arr[bo + 3] = nbx;
            arr[bo + 4] = nby;
            arr[bo + 5] = nbz;
            bx = nbx;
            by = nby;
            bz = nbz;
            segIdx++;
          }
        }
        curX = nextX;
        curY = nextY;
        curZ = nextZ;
      }
      posAttr.needsUpdate = true;
    };

    // 9. Articulated Multi-Part 3D Pedestrians with Swinging Limbs & Rain Umbrellas
    const buildCurveFromSpec = (spec: MovingRouteSpec) => {
      const pts = spec.points.map(([lat, lon]) => {
        const p = sampleTerrainAt(lat, lon);
        return new THREE.Vector3(p.x, p.y, p.z);
      });
      return new THREE.CatmullRomCurve3(pts, Boolean(spec.closed));
    };

    const pedCurves = PEDESTRIAN_WALK_PATHS.map(buildCurveFromSpec);
    const vehCurves = VEHICLE_TRAFFIC_ROUTES.map(buildCurveFromSpec);

    const pedestriansGroup = new THREE.Group();
    const SHIRT_COLORS = [0x2563eb, 0xdc2626, 0x059669, 0xf59e0b, 0xf8fafc, 0x7c3aed, 0x0284c7, 0xea580c];
    const PANTS_COLORS = [0x1e293b, 0x334155, 0x1e3a5f, 0x44403c];
    const SKIN_COLORS = [0xd9a077, 0xc6865c, 0xe4b48c, 0xa86f4c];
    const UMBRELLA_COLORS = [0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0x7c3aed, 0x0f172a];

    const pedestrians: PedestrianAgent[] = [];
    for (let i = 0; i < PEDESTRIAN_COUNT; i++) {
      // Keep roughly half of pedestrians strolling lively inside Parque Zaracay & under its pergola
      const curveIdx = i < 24 ? i % 3 : 3 + ((i - 24) % Math.max(1, pedCurves.length - 3));
      const spec = PEDESTRIAN_WALK_PATHS[curveIdx];
      const isBridge = Boolean(spec.isBridgeCorridor);
      const isPark = curveIdx < 3;
      const lateralOffset = isBridge
        ? i % 2 === 0
          ? 0.45
          : -0.45
        : isPark
          ? ((i % 3) - 1) * 0.08
          : i % 2 === 0
            ? 0.44
            : -0.44;

      const rig = createRealisticPedestrianRig({
        shirtHex: SHIRT_COLORS[i % SHIRT_COLORS.length],
        pantsHex: PANTS_COLORS[i % PANTS_COLORS.length],
        skinHex: SKIN_COLORS[i % SKIN_COLORS.length],
        umbrellaHex: UMBRELLA_COLORS[i % UMBRELLA_COLORS.length],
        hasBackpack: i % 3 === 0,
        faceTexture: textures.npcFaces[i % textures.npcFaces.length],
        hairStyle: (i % 4) as 0 | 1 | 2 | 3,
      });
      pedestriansGroup.add(rig.group);

      pedestrians.push({
        curveIdx,
        t: hashSeed(i * 4.3 + 0.7),
        dir: i % 2 === 0 ? 1 : -1,
        speed: (isPark ? 0.02 : 0.015) + hashSeed(i * 7.7 + 1.5) * 0.01,
        lateralOffset,
        phase: hashSeed(i * 12.1 + 3.3) * Math.PI * 2,
        scale: PED_MIN_SCALE + hashSeed(i * 15.3) * (PED_MAX_SCALE - PED_MIN_SCALE),
        closed: Boolean(spec.closed),
        isBridge,
        rig,
      });
    }
    scene.add(pedestriansGroup);

    // Parallel emotional & hydrodynamic flood-sweep state for all 54 pedestrians (pure 3D motion, zero text bubbles)
    const pedSimStates = pedestrians.map((_, idx) => ({
      swept: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      emotion: 'calm' as 'calm' | 'rain_hurry' | 'panic' | 'help',
      hasUmbrella: idx % 5 !== 0 && idx % 5 !== 3,
    }));

    // 9b. Street Vendors (Vendedores Ambulantes) & Seated Urban Park-Bench Characters
    const streetCharactersGroup = new THREE.Group();

    const vendorSpecs: Array<{
      x: number;
      z: number;
      yaw: number;
      variant: 'helados' | 'frutas' | 'snacks';
      isPlaza: boolean;
      faceIdx: number;
    }> = [
      // Rainbow-parasol vendor right beside Parque Zaracay's white curved pergola (exact match to photo!)
      { x: plazaPos.x - 0.54, z: plazaPos.z + 0.34, yaw: 0.32, variant: 'helados', isPlaza: true, faceIdx: 1 },
      // East radial plaza walkway fruit cart
      { x: plazaPos.x + 0.9, z: plazaPos.z - 0.08, yaw: -1.45, variant: 'frutas', isPlaza: true, faceIdx: 0 },
      // North-East park walkway snacks cart (generous clearance from benches & flowerbeds)
      { x: plazaPos.x + 0.36, z: plazaPos.z - 0.58, yaw: 0.85, variant: 'snacks', isPlaza: true, faceIdx: 2 },
      // Wide concrete sidewalk corner directly in front of Banco Pichincha (completely off Av. Quito asphalt!)
      { x: plazaPos.x - 1.38, z: plazaPos.z + 1.06, yaw: 0.65, variant: 'frutas', isPlaza: true, faceIdx: 3 },
      // Av. Quito outer commercial sidewalk well clear of asphalt carriageway
      (() => {
        const pt = sampleTerrainAt(-0.25445, -79.16765);
        return { x: pt.x, z: pt.z, yaw: -0.58, variant: 'helados' as const, isPlaza: false, faceIdx: 0 };
      })(),
    ];

    for (const vs of vendorSpecs) {
      const checked = vs.isPlaza
        ? { x: vs.x, z: vs.z }
        : resolveNonCollidingPosition(vs.x, vs.z, 0.16, buildingAndLandmarkObstacles);
      const groundY = vs.isPlaza ? plazaPos.y + 0.036 : sampleGroundYAtWorld(checked.x, checked.z) + 0.042;
      const vendorGrp = buildStreetVendorGroup({
        variant: vs.variant,
        faceTexture: textures.npcFaces[vs.faceIdx % textures.npcFaces.length],
        parasolTexture: textures.vendorParasolStriped,
      });
      vendorGrp.position.set(checked.x, groundY, checked.z);
      vendorGrp.rotation.y = vs.yaw;
      streetCharactersGroup.add(vendorGrp);
    }

    // 3 Iconic Parque Zaracay / Plaza Cívica Folding Canopy Tents + Granizados Shaved-Ice Carts
    const granizadoTentSpecs: Array<{
      ox: number;
      oz: number;
      yaw: number;
      tentHex: number;
      faceIdx: number;
    }> = [
      // Royal-blue granizados tent on open East-Central plaza promenade (clearly visible from Zaracay & Municipio!)
      { ox: 0.58, oz: 0.22, yaw: Math.PI * 0.55, tentHex: 0x1d4ed8, faceIdx: 2 },
      // Crisp white folding granizados tent on North-East Plaza Cívica promenade facing Edificio Municipal
      { ox: 0.96, oz: -0.26, yaw: -Math.PI * 0.55, tentHex: 0xf8fafc, faceIdx: 0 },
      // Vibrant red granizados tent on open South-West plaza walkway near Banco Pichincha
      { ox: -0.42, oz: 0.58, yaw: Math.PI * 0.72, tentHex: 0xdc2626, faceIdx: 1 },
    ];
    for (const gt of granizadoTentSpecs) {
      const tentGrp = buildGranizadoTentStandGroup({
        tentHex: gt.tentHex,
        faceTexture: textures.npcFaces[gt.faceIdx % textures.npcFaces.length],
        bannerTexture: textures.granizadosBanner,
      });
      tentGrp.position.set(plazaPos.x + gt.ox, plazaPos.y + 0.036, plazaPos.z + gt.oz);
      tentGrp.rotation.y = gt.yaw;
      streetCharactersGroup.add(tentGrp);
    }

    // 6 Seated/Resting Urban Characters cleanly positioned on Parque Zaracay's 6 concrete benches
    const seatedBenchSpecs: Array<{
      ox: number;
      oz: number;
      yaw: number;
      hoodieHex: number;
      pantsHex: number;
      skinHex: number;
      faceIdx: number;
      hasBundle: boolean;
    }> = [
      { ox: 0.72, oz: -0.48, yaw: 0.52, hoodieHex: 0x374151, pantsHex: 0x1f2937, skinHex: 0xc6865c, faceIdx: 1, hasBundle: true },
      { ox: 0.72, oz: 0.48, yaw: Math.PI - 0.52, hoodieHex: 0x44403c, pantsHex: 0x18181b, skinHex: 0xa86f4c, faceIdx: 3, hasBundle: true },
      { ox: -0.26, oz: -0.68, yaw: 0.1, hoodieHex: 0x27272a, pantsHex: 0x334155, skinHex: 0xd9a077, faceIdx: 0, hasBundle: true },
      { ox: -0.26, oz: 0.68, yaw: Math.PI - 0.1, hoodieHex: 0x3f3f46, pantsHex: 0x1e293b, skinHex: 0xc6865c, faceIdx: 2, hasBundle: false },
      { ox: 0.12, oz: -0.96, yaw: 0.0, hoodieHex: 0x4b5563, pantsHex: 0x292524, skinHex: 0xa86f4c, faceIdx: 1, hasBundle: true },
      { ox: 0.12, oz: 0.96, yaw: Math.PI, hoodieHex: 0x292524, pantsHex: 0x18181b, skinHex: 0xd9a077, faceIdx: 3, hasBundle: true },
    ];

    for (const sc of seatedBenchSpecs) {
      const charGrp = buildSeatedUrbanCharacterGroup({
        hoodieHex: sc.hoodieHex,
        pantsHex: sc.pantsHex,
        skinHex: sc.skinHex,
        faceTexture: textures.npcFaces[sc.faceIdx % textures.npcFaces.length],
        hasBundle: sc.hasBundle,
      });
      // Align bottom of seated thighs directly onto concrete bench top (plazaPos.y - 0.03 + 0.065 + 0.046)
      charGrp.position.set(plazaPos.x + sc.ox, plazaPos.y + 0.048, plazaPos.z + sc.oz);
      charGrp.rotation.y = sc.yaw;
      streetCharactersGroup.add(charGrp);
    }

    scene.add(streetCharactersGroup);

    // 10. Collision-Free Realistic Multi-Part 3D Vehicles & Synchronized 3D Traffic Lights
    const trafficRoads: TrafficRoadPath[] = vehCurves.map((curve, idx) => ({
      id: VEHICLE_TRAFFIC_ROUTES[idx].id,
      length: curve.getLength(),
      isBridge: Boolean(VEHICLE_TRAFFIC_ROUTES[idx].isBridgeCorridor),
      axis: idx === 0 ? 'ew' : 'ns',
      sample: (t: number) => {
        curve.getPointAt(t, _curvePt);
        curve.getTangentAt(t, _curveTan);
        return { x: _curvePt.x, z: _curvePt.z, tx: _curveTan.x, tz: _curveTan.z };
      },
    }));

    // 5 real signalized Santo Domingo intersections covering every bus & vehicle corridor (EW & NS poles)
    const signalDefs = [
      { id: 'sig_zaracay_se', lat: -0.25496, lon: -79.16832, phaseOffsetSec: 0.0 },
      { id: 'sig_zaracay_sw', lat: -0.25506, lon: -79.16926, phaseOffsetSec: 2.5 },
      { id: 'sig_quito_toachi', lat: -0.25358, lon: -79.16602, phaseOffsetSec: 5.0 },
      { id: 'sig_toachi_valencia', lat: -0.25638, lon: -79.16490, phaseOffsetSec: 9.0 },
      { id: 'sig_calazacon_valencia', lat: -0.25620, lon: -79.16105, phaseOffsetSec: 6.5 },
    ];
    const trafficSignals: TrafficSignalIntersection[] = [];
    const trafficLightPoles: TrafficLightPoleNode[] = [];
    const trafficLightsGroup = new THREE.Group();

    for (const sd of signalDefs) {
      const sp = sampleTerrainAt(sd.lat, sd.lon);
      trafficSignals.push({
        id: sd.id,
        x: sp.x,
        z: sp.z,
        phaseOffsetSec: sd.phaseOffsetSec,
      });

      // Pole A: faces East-West traffic (Av. Quito) from NE sidewalk corner
      const ewRig = buildTrafficLightGroup();
      const ewX = sp.x + 0.44;
      const ewZ = sp.z - 0.44;
      ewRig.group.position.set(ewX, sampleGroundYAtWorld(ewX, ewZ) + 0.03, ewZ);
      ewRig.group.rotation.y = Math.PI * 0.5;
      trafficLightsGroup.add(ewRig.group);
      trafficLightPoles.push({ rig: ewRig, axis: 'ew', phaseOffsetSec: sd.phaseOffsetSec });

      // Pole B: faces North-South traffic (Av. Tsáchilas / Av. Río Toachi) from SW sidewalk corner
      const nsRig = buildTrafficLightGroup();
      const nsX = sp.x - 0.44;
      const nsZ = sp.z + 0.44;
      nsRig.group.position.set(nsX, sampleGroundYAtWorld(nsX, nsZ) + 0.03, nsZ);
      nsRig.group.rotation.y = 0;
      trafficLightsGroup.add(nsRig.group);
      trafficLightPoles.push({ rig: nsRig, axis: 'ns', phaseOffsetSec: sd.phaseOffsetSec });
    }
    scene.add(trafficLightsGroup);

    const initConfigs: TrafficInitConfig[] = [
      // Av. Quito (road 0): 2 CIA. EJECUTRANS urban buses + taxis & SUV
      { id: 0, roadIdx: 0, dir: 1, slotIndexInLane: 0, totalInLane: 3, kind: 'bus', bodyHex: 0x1a2d6d, isBridge: false },
      { id: 1, roadIdx: 0, dir: 1, slotIndexInLane: 1, totalInLane: 3, kind: 'taxi', bodyHex: 0xfacc15, isBridge: false },
      { id: 2, roadIdx: 0, dir: 1, slotIndexInLane: 2, totalInLane: 3, kind: 'suv', bodyHex: 0xf8fafc, isBridge: false },
      { id: 3, roadIdx: 0, dir: -1, slotIndexInLane: 0, totalInLane: 2, kind: 'bus', bodyHex: 0x1a2d6d, isBridge: false },
      { id: 4, roadIdx: 0, dir: -1, slotIndexInLane: 1, totalInLane: 2, kind: 'taxi', bodyHex: 0xfacc15, isBridge: false },
      // Av. Río Toachi & Puente Río Toachi (road 1): Ejecutrans bus crossing bridge + taxis & cars
      { id: 5, roadIdx: 1, dir: 1, slotIndexInLane: 0, totalInLane: 2, kind: 'taxi', bodyHex: 0xfacc15, isBridge: true },
      { id: 6, roadIdx: 1, dir: 1, slotIndexInLane: 1, totalInLane: 2, kind: 'bus', bodyHex: 0x1a2d6d, isBridge: true },
      { id: 7, roadIdx: 1, dir: -1, slotIndexInLane: 0, totalInLane: 2, kind: 'suv', bodyHex: 0x94a3b8, isBridge: true },
      { id: 8, roadIdx: 1, dir: -1, slotIndexInLane: 1, totalInLane: 2, kind: 'sedan', bodyHex: 0x1d4ed8, isBridge: true },
      // Av. Abraham Calazacón & Puente Calazacón (road 2): Ejecutrans bus + taxis & cars
      { id: 9, roadIdx: 2, dir: 1, slotIndexInLane: 0, totalInLane: 2, kind: 'bus', bodyHex: 0x1a2d6d, isBridge: true },
      { id: 10, roadIdx: 2, dir: 1, slotIndexInLane: 1, totalInLane: 2, kind: 'sedan', bodyHex: 0xdc2626, isBridge: true },
      { id: 11, roadIdx: 2, dir: -1, slotIndexInLane: 0, totalInLane: 1, kind: 'taxi', bodyHex: 0xfacc15, isBridge: true },
      // Av. de los Tsáchilas (road 3): Ejecutrans bus passing Parque Zaracay & Municipio + taxis
      { id: 12, roadIdx: 3, dir: 1, slotIndexInLane: 0, totalInLane: 2, kind: 'taxi', bodyHex: 0xfacc15, isBridge: false },
      { id: 13, roadIdx: 3, dir: 1, slotIndexInLane: 1, totalInLane: 2, kind: 'sedan', bodyHex: 0xf1f5f9, isBridge: false },
      { id: 14, roadIdx: 3, dir: -1, slotIndexInLane: 0, totalInLane: 1, kind: 'bus', bodyHex: 0x1a2d6d, isBridge: false },
    ];

    const vehicles = createTrafficVehicles(initConfigs, trafficRoads);
    const vehiclesGroup = new THREE.Group();
    const vehicleRigs: VehicleRig[] = vehicles.map((v) => {
      const rig = createRealisticVehicleRig(v.kind as VehicleKind, v.bodyHex, textures);
      rig.group.scale.setScalar(VEHICLE_SCALE);
      vehiclesGroup.add(rig.group);
      return rig;
    });
    scene.add(vehiclesGroup);

    // Hydrodynamic sweep state for every vehicle & bus (active only when flood drag exceeds Cox/FEMA stability!)
    const vehicleSweepStates = vehicles.map(() => ({
      swept: false,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      roll: 0,
      pitch: 0,
      spinRate: 0,
    }));

    // 10d. Dedicated 3D Scenario: Flota Imbabura (Disco 34 · IAA-2586) Coach Approaching Hollow Sinkhole
    const busScenarioGroup = new THREE.Group();
    busScenarioGroup.visible = false;
    const scenarioBusRig = createRealisticVehicleRig('bus', 0xf8fafc, textures, 'flota_imbabura');
    scenarioBusRig.group.scale.setScalar(VEHICLE_SCALE * 1.38);
    // Render AFTER hollow sinkhole stencil passes (10=mask, 11=depth-clear, 12=pit walls/floor, 13=rim)
    // so the plunging bus nose sits inside the hollow crater with exact 3D depth occlusion against the pit walls!
    scenarioBusRig.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.renderOrder = 15;
      }
    });
    busScenarioGroup.add(scenarioBusRig.group);

    // Traveled path trail (behind bus) & remaining danger corridor (ahead of bus to sinkhole)
    const trailRibbonGeo = new THREE.PlaneGeometry(0.18, 1);
    trailRibbonGeo.rotateX(-Math.PI / 2);
    const trailRibbonMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const trailRibbonMesh = new THREE.Mesh(trailRibbonGeo, trailRibbonMat);
    trailRibbonMesh.renderOrder = 14;
    busScenarioGroup.add(trailRibbonMesh);

    const aheadRibbonGeo = new THREE.PlaneGeometry(0.22, 1);
    aheadRibbonGeo.rotateX(-Math.PI / 2);
    const aheadRibbonMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const aheadRibbonMesh = new THREE.Mesh(aheadRibbonGeo, aheadRibbonMat);
    aheadRibbonMesh.renderOrder = 14;
    busScenarioGroup.add(aheadRibbonMesh);

    // Pulsing warning ring framing the OUTSIDE of the jagged cracked-asphalt sinkhole edge
    const dangerRingGeo = new THREE.RingGeometry(0.62, 0.74, 40);
    dangerRingGeo.rotateX(-Math.PI / 2);
    const dangerRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    const dangerRingMesh = new THREE.Mesh(dangerRingGeo, dangerRingMat);
    dangerRingMesh.renderOrder = 14;
    busScenarioGroup.add(dangerRingMesh);

    // Collapsing asphalt & volcanic-clay debris chunks tumbling down into the millimeter-opening sinkhole
    const collapseDebrisGroup = new THREE.Group();
    const debrisChunkGeo = new THREE.DodecahedronGeometry(0.055, 0);
    const debrisAsphaltMat = new THREE.MeshStandardMaterial({
      color: 0x262b33,
      roughness: 0.94,
      metalness: 0.04,
    });
    const debrisClayMat = new THREE.MeshStandardMaterial({
      color: 0x9b4822,
      roughness: 0.96,
      metalness: 0.02,
    });
    const collapseDebrisItems: Array<{
      mesh: THREE.Mesh;
      angle: number;
      radius0: number;
      delay01: number;
      spinX: number;
      spinZ: number;
    }> = [];
    for (let di = 0; di < 18; di++) {
      const mat = di % 2 === 0 ? debrisAsphaltMat : debrisClayMat;
      const m = new THREE.Mesh(debrisChunkGeo, mat);
      m.scale.set(
        0.75 + ((di * 37) % 10) * 0.08,
        0.45 + ((di * 23) % 10) * 0.06,
        0.75 + ((di * 19) % 10) * 0.08,
      );
      m.renderOrder = 14;
      collapseDebrisGroup.add(m);
      collapseDebrisItems.push({
        mesh: m,
        angle: (di / 18) * Math.PI * 2 + (di % 3) * 0.19,
        radius0: 0.14 + (di % 5) * 0.075,
        delay01: (di % 6) * 0.09,
        spinX: 3.5 + (di % 4) * 1.4,
        spinZ: -2.8 + (di % 5) * 1.1,
      });
    }
    collapseDebrisGroup.visible = false;
    busScenarioGroup.add(collapseDebrisGroup);

    // 3D muddy water impact splash burst & expanding foam wave ring inside the crater
    const waterSplashGroup = new THREE.Group();
    const splashRingGeo = new THREE.RingGeometry(0.18, 0.34, 32);
    splashRingGeo.rotateX(-Math.PI / 2);
    const splashRingMat = new THREE.MeshBasicMaterial({
      color: 0xe6dfd0,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const splashRingMesh = new THREE.Mesh(splashRingGeo, splashRingMat);
    splashRingMesh.renderOrder = 16;
    waterSplashGroup.add(splashRingMesh);

    const splashDropGeo = new THREE.SphereGeometry(0.042, 7, 6);
    const splashDropMat = new THREE.MeshStandardMaterial({
      color: 0xa89b86,
      roughness: 0.25,
      metalness: 0.12,
      transparent: true,
      opacity: 0.88,
    });
    const waterSplashDrops: Array<{
      mesh: THREE.Mesh;
      angle: number;
      speedR: number;
      speedY: number;
      delay: number;
      size: number;
    }> = [];
    for (let si = 0; si < 20; si++) {
      const drop = new THREE.Mesh(splashDropGeo, splashDropMat);
      drop.renderOrder = 16;
      waterSplashGroup.add(drop);
      waterSplashDrops.push({
        mesh: drop,
        angle: (si / 20) * Math.PI * 2 + (si % 3) * 0.17,
        speedR: 0.36 + (si % 5) * 0.14,
        speedY: 1.05 + (si % 4) * 0.28,
        delay: (si % 4) * 0.045,
        size: 0.72 + (si % 5) * 0.22,
      });
    }
    waterSplashGroup.visible = false;
    busScenarioGroup.add(waterSplashGroup);

    scene.add(busScenarioGroup);
    let scenarioWheelSpin = 0;
    let busScenarioWasActive = false;
    let busCamUserOverride = false;
    let lastBusScenarioKey = '';
    const _busCamDesired = new THREE.Vector3();
    const _busCamTarget = new THREE.Vector3();

    // 11. Dynamic Groups: Shelters, User Pin & Safe Evacuation Route
    const sheltersGroup = new THREE.Group();
    scene.add(sheltersGroup);
    const userPinGroup = new THREE.Group();
    scene.add(userPinGroup);
    const routeGroup = new THREE.Group();
    scene.add(routeGroup);

    // Jitter-free camera transition & Guided Auto-Tour state
    let camAnimActive = false;
    let camAnimElapsedSec = 0;
    const CAM_ANIM_DURATION_SEC = 1.15;
    const camStartPos: Vec3Tuple = { x: initialCam.pos[0], y: initialCam.pos[1], z: initialCam.pos[2] };
    const camStartTarget: Vec3Tuple = {
      x: initialCam.target[0],
      y: initialCam.target[1],
      z: initialCam.target[2],
    };
    const camGoalPos: Vec3Tuple = { x: initialCam.pos[0], y: initialCam.pos[1], z: initialCam.pos[2] };
    const camGoalTarget: Vec3Tuple = {
      x: initialCam.target[0],
      y: initialCam.target[1],
      z: initialCam.target[2],
    };

    let tourRunning = Boolean(sceneStateRef.current.autoTourActive);
    let tourIntroActive = false;
    let tourIntroElapsedSec = 0;
    let tourElapsedSec = 0;
    let lastReportedTourStopId = '';

    const startTimeMs = performance.now();
    let lastTimeMs = startTimeMs;
    let lastLabelSyncMs = 0;
    let lastAudioSyncMs = 0;
    let frameId = 0;

    const projectLabels = () => {
      // Never show floating labels during active bus scenarios
      if (busScenarioRef.current?.active) {
        setLabels([]);
        return;
      }

      const w = renderer.domElement.clientWidth || 1200;
      const h = renderer.domElement.clientHeight || 720;
      const state = sceneStateRef.current;
      const candidates: Array<ProjectedLabel & { priority: number }> = [];

      // Exclude ANY floating label near mapped sinkholes (keeps Av. 29 de Mayo & all craters 100% unobstructed)
      const isNearAnySocavon = (wx: number, wz: number): boolean => {
        if (!state.showSocavones) return false;
        for (const soc of state.socavones) {
          const anchor = realisticSocavones.getAnchorWorld(soc.id);
          if (anchor && Math.hypot(wx - anchor.x, wz - anchor.z) < 2.6) {
            return true;
          }
        }
        return false;
      };

      const { row: ur, col: uc, label: uLabel, worldPos: uWorldPos } = state.selectedPoint;
      const isPointSocavonDanger = Boolean(state.selectedPointSocavonDanger?.inDanger);
      const uPos = uWorldPos
        ? { x: uWorldPos[0], z: uWorldPos[2] }
        : gridToWorld(ur, uc, rows, cols);
      if (isPointSocavonDanger || !isNearAnySocavon(uPos.x, uPos.z)) {
        const uBaseY = uWorldPos
          ? uWorldPos[1]
          : elevToWorldY(
              liveTerrain.elevations[ur * cols + uc] + state.flood.depths[ur * cols + uc],
              liveTerrain.minElevation,
            );
        _projVec.set(uPos.x, uBaseY + 2.2, uPos.z).project(camera);
        const uScreenX = ((_projVec.x + 1) / 2) * w;
        const uScreenY = ((-_projVec.y + 1) / 2) * h;
        if (
          _projVec.z < 1 &&
          _projVec.z > -1 &&
          uScreenX >= 36 &&
          uScreenX <= w - 36 &&
          uScreenY >= 64 &&
          uScreenY <= h - 90
        ) {
          candidates.push({
            id: 'user-pin',
            text: isPointSocavonDanger ? `PELIGRO · Socavón` : uLabel,
            kind: isPointSocavonDanger ? 'danger' : 'user',
            x: uScreenX,
            y: uScreenY,
            visible: true,
            priority: 4,
          });
        }
      }

      for (const s of state.shelters) {
        const sp = sampleTerrainAt(s.lat, s.lon);
        const ox = s.id === 'parque_zaracay' ? -0.9 : 0;
        const oz = s.id === 'parque_zaracay' ? 0.35 : 0;
        const lx = sp.x + ox;
        const lz = sp.z + oz;
        if (isNearAnySocavon(lx, lz)) continue;
        _projVec.set(lx, sp.y + 2.2, lz).project(camera);
        const sx = ((_projVec.x + 1) / 2) * w;
        const sy = ((-_projVec.y + 1) / 2) * h;
        const isTarget = state.route.targetShelter?.id === s.id;
        if (_projVec.z < 1 && _projVec.z > -1 && sx >= 48 && sx <= w - 48 && sy >= 64 && sy <= h - 90) {
          candidates.push({
            id: s.id,
            text: isTarget ? `${s.name} (Meta)` : s.name,
            kind: 'shelter',
            x: sx,
            y: sy,
            visible: true,
            priority: isTarget ? 2 : 1,
          });
        }
      }

      candidates.sort((a, b) => b.priority - a.priority);
      const placed: ProjectedLabel[] = [];
      for (const cand of candidates) {
        const overlaps = placed.some(
          (p) => Math.abs(p.x - cand.x) < 148 && Math.abs(p.y - cand.y) < 28,
        );
        if (!overlaps) {
          placed.push({
            id: cand.id,
            text: cand.text,
            kind: cand.kind,
            x: cand.x,
            y: cand.y,
            visible: true,
          });
        }
      }

      setLabels(placed);
    };

    const getActiveWeatherInput = (): WeatherLightingInput => {
      const {
        liveWeather: lw,
        useLiveWeatherAtmo: useLive,
        manualHour: mHour,
      } = sceneStateRef.current;
      // Default to Santo Domingo's real current local hour unless the user picks a manual hour in Controles
      const currentLocalHour =
        typeof mHour === 'number'
          ? ((mHour % 24) + 24) % 24
          : (lw?.localHour ?? getEcuadorLocalHour(new Date()));
      const currentIsDay =
        typeof mHour === 'number'
          ? currentLocalHour >= 6.0 && currentLocalHour <= 18.4
          : lw
            ? lw.isDay
            : currentLocalHour >= 6.0 && currentLocalHour <= 18.4;
      if (lw && useLive) {
        return {
          cloudCoverPct: lw.cloudCoverPct,
          localHour: currentLocalHour,
          isDay: currentIsDay,
          windSpeedKmh: lw.windSpeedKmh,
          windDirectionDeg: lw.windDirectionDeg,
        };
      }
      return {
        localHour: currentLocalHour,
        isDay: currentIsDay,
        windSpeedKmh: lw?.windSpeedKmh,
        windDirectionDeg: lw?.windDirectionDeg,
      };
    };

    const updateWeatherAnimations = (elapsedSec: number, dtSec: number) => {
      const { rain24hMm: curRain, flood: curFlood } = sceneStateRef.current;
      const atmo = computeAtmosphereParams(curRain);
      const liveFilmic = computeFilmicLightingPreset(curRain, getActiveWeatherInput());

      // Drift 360-degree volumetric cloud sprites driven by real meteorological wind vector & cloud cover
      const scaleMul = 0.78 + Math.max(atmo.cloudScale, liveFilmic.cloudCover) * 0.44;
      const windSpeedMul = 0.45 + liveFilmic.windStrength * 1.85;
      for (let i = 0; i < volumetricClouds.length; i++) {
        const cp = volumetricClouds[i];
        const driftPhase = elapsedSec * 0.028 * cp.speed * windSpeedMul + cp.phase;
        const driftX = Math.sin(driftPhase) * 5.8 + liveFilmic.windX * Math.sin(driftPhase * 0.6) * 2.2;
        const driftZ = Math.cos(driftPhase) * 3.4 + liveFilmic.windZ * Math.cos(driftPhase * 0.6) * 2.2;
        const bob = Math.sin(elapsedSec * 0.35 + cp.phase) * 0.16;
        cp.sprite.position.set(
          cp.baseX + cp.ox * scaleMul + driftX,
          cp.baseY + cp.oy + bob,
          cp.baseZ + cp.oz + driftZ,
        );
        cp.sprite.scale.set(cp.baseScaleW * scaleMul, cp.baseScaleH * scaleMul, 1);
      }

      // Realistic Santo Domingo INAMHI-coupled electrical storm (3D forked lightning + synchronized thunder)
      const storm = computeInamhiStormParams(curRain);
      const baseHemiIntensity = liveFilmic.hemiIntensity;
      if (storm.lightningEnabled) {
        if (elapsedSec >= nextLightningTimeSec) {
          activeLightningStartSec = elapsedSec;
          activeLightningIntensity = storm.intensity;
          rebuildLightningBolt(Math.floor(elapsedSec * 13.7));
          const jitter = 0.72 + hashSeed(elapsedSec * 5.3) * 0.56;
          nextLightningTimeSec = elapsedSec + storm.intervalSec * jitter;
          // Speed-of-sound delay (~0.38s close intense storm to ~1.05s distant storm)
          const thunderDelaySec = 0.38 + (1 - storm.intensity) * 0.65 + hashSeed(elapsedSec * 9.1) * 0.25;
          onThunderStrikeRef.current?.(storm.intensity, thunderDelaySec);
        }
        const dtStrike = elapsedSec - activeLightningStartSec;
        if (dtStrike >= 0 && dtStrike < 0.36) {
          // Authentic double-stroke lightning flicker (bright strike -> brief dip -> secondary re-strike)
          const strokeA = dtStrike < 0.11 ? Math.sin((dtStrike / 0.11) * Math.PI) : 0;
          const strokeB =
            dtStrike > 0.14 && dtStrike < 0.34
              ? Math.sin(((dtStrike - 0.14) / 0.2) * Math.PI) * 0.78
              : 0;
          const flashNorm = Math.max(strokeA, strokeB) * activeLightningIntensity;
          lightningBoltMesh.visible = flashNorm > 0.08;
          lightningMat.opacity = Math.min(1, flashNorm * 1.35);
          skyUniforms.uFlash.value = flashNorm * 0.42;
          hemiLight.intensity = baseHemiIntensity + flashNorm * 2.1;
        } else {
          lightningBoltMesh.visible = false;
          lightningMat.opacity = 0;
          skyUniforms.uFlash.value = 0;
          hemiLight.intensity = baseHemiIntensity;
        }
      } else {
        lightningBoltMesh.visible = false;
        lightningMat.opacity = 0;
        skyUniforms.uFlash.value = 0;
        hemiLight.intensity = baseHemiIntensity;
        nextLightningTimeSec = elapsedSec + 1.8;
      }

      if (atmo.rainIntensity <= 0.015) {
        rainMesh.visible = false;
        splashMesh.visible = false;
      } else {
        rainMesh.visible = true;
        splashMesh.visible = true;
        const activeCount = Math.max(260, Math.round(RAIN_COUNT * atmo.rainIntensity));
        rainMat.opacity = 0.34 + atmo.rainIntensity * 0.34;

        // Center rain volume cleanly between camera and look-at target so every view gets a lush rain curtain
        const rainCenterX = (camera.position.x + controls.target.x) * 0.5;
        const rainCenterZ = (camera.position.z + controls.target.z) * 0.5;
        const rainBaseY = Math.max(0.2, controls.target.y - 2.2);
        const rainDriftX = liveFilmic.windX * (0.12 + liveFilmic.windStrength * 0.28);
        const rainDriftZ = liveFilmic.windZ * (0.12 + liveFilmic.windStrength * 0.28);
        const rainTiltZ = -rainDriftX * 0.85;
        const rainTiltX = rainDriftZ * 0.85;

        for (let i = 0; i < RAIN_COUNT; i++) {
          if (i >= activeCount) {
            _dummy.position.set(0, -50, 0);
            _dummy.scale.setScalar(0.001);
            _dummy.updateMatrix();
            rainMesh.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          const r = rainSeeds[i];
          r.y -= r.speed * dtSec * (0.7 + atmo.rainIntensity * 0.55);
          r.x += r.speed * rainDriftX * dtSec;
          r.z += r.speed * rainDriftZ * dtSec;
          if (r.y < 0) {
            r.y = 15.6 + (i % 7) * 0.3;
            r.x = (hashSeed(i * 4.1 + 0.5) - 0.5) * 28;
            r.z = (hashSeed(i * 11.3 + 2.3) - 0.5) * 28;
          }
          if (r.x < -14) r.x += 28;
          else if (r.x > 14) r.x -= 28;
          if (r.z < -14) r.z += 28;
          else if (r.z > 14) r.z -= 28;
          _dummy.position.set(rainCenterX + r.x, rainBaseY + r.y, rainCenterZ + r.z);
          _dummy.rotation.set(rainTiltX, 0, rainTiltZ);
          _dummy.scale.set(1, r.scale * (0.8 + atmo.rainIntensity * 0.6), 1);
          _dummy.updateMatrix();
          rainMesh.setMatrixAt(i, _dummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;

        const activeSplashes = Math.max(14, Math.round(SPLASH_COUNT * atmo.rainIntensity));
        splashMat.opacity = 0.09 + atmo.rainIntensity * 0.18;
        for (let i = 0; i < SPLASH_COUNT; i++) {
          if (i >= activeSplashes) {
            _dummy.position.set(0, -50, 0);
            _dummy.scale.setScalar(0.001);
            _dummy.updateMatrix();
            splashMesh.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          const sp = splashSeeds[i];
          const cyc = (elapsedSec * sp.speed + sp.phase) % 1;
          const { groundY, depthM } = sampleHeightAtWorld(sp.x, sp.z, curFlood.depths);
          const surfY = groundY + (depthM > 0.02 ? depthM * ELEV_SCALE : 0.02) + 0.04;
          const sc = 0.45 + cyc * 1.15;
          _dummy.position.set(sp.x, surfY, sp.z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(sc, 1, sc);
          _dummy.updateMatrix();
          splashMesh.setMatrixAt(i, _dummy.matrix);
        }
        splashMesh.instanceMatrix.needsUpdate = true;
      }
    };

    const updateStreetLife = (elapsedSec: number, dtSec: number) => {
      const { flood: curFlood, rain24hMm: curRain, riverRiseM: curRiseNow } = sceneStateRef.current;
      const isRaining = curRain >= 14;
      const isHeavyRain = curRain >= 28;
      const activeHour = getActiveWeatherInput().localHour ?? getEcuadorLocalHour(new Date());
      const busesInService = isSantoDomingoBusOperatingHour(activeHour);

      // Articulated Multi-Part Pedestrians with Rain Emotions & Flood-Sweep Rescue Reactions
      for (let i = 0; i < pedestrians.length; i++) {
        const p = pedestrians[i];
        const ps = pedSimStates[i];

        // If already being swept away by floodwater, carry fast downstream with unmistakable SOS flailing & water splashes!
        if (ps.swept) {
          const { groundY: swG, depthM: swDepth } = sampleHeightAtWorld(ps.x, ps.z, curFlood.depths);
          if (curRiseNow < 1.32 || swDepth < 0.14) {
            // Flood receded (or Integral containment engaged) -> return pedestrian safely to dry sidewalk
            ps.swept = false;
            ps.emotion = isRaining ? 'rain_hurry' : 'calm';
            p.rig.splashRing.visible = false;
            p.rig.shadow.visible = true;
          } else {
            const flow = computeRiverFlowVectorXZ(ps.x, ps.z, riverWorldPts);
            const dragSpeed = Math.max(
              1.15,
              Math.min(2.9, swDepth * 1.95 + Math.max(0, curRiseNow - 1.35) * 0.48),
            );
            ps.vx = THREE.MathUtils.damp(ps.vx, flow.fx * dragSpeed, 3.4, dtSec);
            ps.vz = THREE.MathUtils.damp(ps.vz, flow.fz * dragSpeed, 3.4, dtSec);
            ps.x += ps.vx * dtSec;
            ps.z += ps.vz * dtSec;
            // Spin & turn torso frantically looking toward banks for rescue while swept fast downstream
            ps.yaw += Math.sin(elapsedSec * 2.8 + p.phase) * 2.2 * dtSec + (i % 2 === 0 ? 0.65 : -0.65) * dtSec;

            // Respawn upstream on original sidewalk if washed past western corridor boundary
            if (
              ps.x < -WORLD_WIDTH * 0.47 ||
              ps.x > WORLD_WIDTH * 0.47 ||
              ps.z < -WORLD_DEPTH * 0.47 ||
              ps.z > WORLD_DEPTH * 0.47
            ) {
              ps.swept = false;
              ps.emotion = 'calm';
              p.rig.splashRing.visible = false;
              p.rig.shadow.visible = true;
            } else {
              const waterSurfaceY = swG + Math.max(0.08, swDepth * ELEV_SCALE);
              const struggleBob = Math.sin(elapsedSec * 9.5 + p.phase) * 0.032;
              ps.y = waterSurfaceY - 0.085 + struggleBob;
              ps.emotion = 'help';

              p.rig.group.visible = true;
              p.rig.shadow.visible = false;
              p.rig.splashRing.visible = true;
              const splashPulse = 0.85 + Math.abs(Math.sin(elapsedSec * 12.5 + p.phase)) * 0.72;
              p.rig.splashRing.scale.set(splashPulse, 1, splashPulse);
              p.rig.splashRing.rotation.z = elapsedSec * 6.5 + p.phase;

              p.rig.group.position.set(ps.x, ps.y, ps.z);
              p.rig.group.rotation.order = 'YXZ';
              p.rig.group.rotation.set(
                -0.46 + Math.sin(elapsedSec * 7.2 + p.phase) * 0.22,
                ps.yaw,
                Math.cos(elapsedSec * 8.4 + p.phase) * 0.34,
              );
              p.rig.group.scale.setScalar(p.scale);

              // Expressive two-handed SOS rescue wave: both arms stretched high & flapping wide overhead!
              const fastWave = Math.sin(elapsedSec * 16.5 + p.phase);
              const flapOut = Math.abs(Math.sin(elapsedSec * 11.2 + p.phase));
              const flapAlt = Math.abs(Math.cos(elapsedSec * 11.2 + p.phase));
              p.rig.leftArm.rotation.x = -2.92 + fastWave * 0.48;
              p.rig.rightArm.rotation.x = -2.92 - fastWave * 0.48;
              p.rig.leftArm.rotation.z = -0.32 - flapOut * 0.68;
              p.rig.rightArm.rotation.z = 0.32 + flapAlt * 0.68;
              // Rapid kicking legs trying to stay afloat in rushing mud torrent
              p.rig.leftLeg.rotation.x = Math.sin(elapsedSec * 13.5 + p.phase) * 0.82;
              p.rig.rightLeg.rotation.x = -Math.sin(elapsedSec * 13.5 + p.phase) * 0.82;
              p.rig.umbrella.visible = false;
              continue;
            }
          }
        }

        const rainSpeedBoost = isHeavyRain
          ? ps.hasUmbrella
            ? 1.55
            : 1.98
          : isRaining
            ? ps.hasUmbrella
              ? 1.32
              : 1.65
            : 1.0;

        p.t += p.dir * p.speed * rainSpeedBoost * dtSec;
        if (p.closed) {
          p.t = ((p.t % 1) + 1) % 1;
        } else {
          if (p.t > 1) {
            p.t = 1;
            p.dir = -1;
          } else if (p.t < 0) {
            p.t = 0;
            p.dir = 1;
          }
        }

        const curve = pedCurves[p.curveIdx];
        curve.getPointAt(p.t, _curvePt);
        curve.getTangentAt(p.t, _curveTan);
        _lateralDir.set(-_curveTan.z, 0, _curveTan.x).normalize();

        const rawX = _curvePt.x + _lateralDir.x * p.lateralOffset;
        const rawZ = _curvePt.z + _lateralDir.z * p.lateralOffset;
        const yaw = Math.atan2(_curveTan.x * p.dir, _curveTan.z * p.dir);
        const bridgeSample = resolveSurfaceForMover(rawX, rawZ, p.isBridge);
        const isOnBridgeSpan = p.isBridge && (bridgeSample.onDeck || bridgeSample.inApproach);

        // Enforce strict zero-clipping against every building, landmark, fountain, and garden bed
        const resolved = isOnBridgeSpan
          ? { x: rawX, z: rawZ }
          : resolveNonCollidingPosition(rawX, rawZ, 0.065, solidObstacles);
        const wx = resolved.x;
        const wz = resolved.z;

        const { groundY: samplePedG, depthM } = sampleHeightAtWorld(wx, wz, curFlood.depths);
        const sweptByFlood = !bridgeSample.onDeck && depthM > 0.22 && curRiseNow >= 1.48;

        if (sweptByFlood) {
          ps.swept = true;
          ps.x = wx;
          ps.z = wz;
          ps.y = samplePedG + depthM * ELEV_SCALE - 0.08;
          ps.vx = 0;
          ps.vz = 0;
          ps.yaw = yaw;
          ps.emotion = 'help';
          p.rig.group.visible = true;
          p.rig.shadow.visible = false;
          p.rig.splashRing.visible = true;
          p.rig.umbrella.visible = false;
          continue;
        }

        const nearFloodPanic = !bridgeSample.onDeck && depthM > 0.08 && curRiseNow >= 1.5;
        ps.emotion = nearFloodPanic ? 'panic' : isRaining ? 'rain_hurry' : 'calm';

        const surfY = isOnBridgeSpan
          ? bridgeSample.y + (bridgeSample.onDeck ? 0.058 : 0.02)
          : sampleGroundYAtWorld(wx, wz) + 0.042;
        const strideFreq = nearFloodPanic ? 14.0 : isHeavyRain ? 11.4 : isRaining ? 9.5 : 7.5;
        const stride = Math.sin(elapsedSec * strideFreq + p.phase);
        const bob = Math.abs(stride) * (nearFloodPanic ? 0.016 : 0.008);

        ps.x = wx;
        ps.y = surfY + bob;
        ps.z = wz;

        p.rig.group.visible = true;
        p.rig.shadow.visible = true;
        p.rig.splashRing.visible = false;
        p.rig.group.position.set(wx, ps.y, wz);
        p.rig.group.rotation.order = 'YXZ';
        // Lean forward hurrying in rain or panicking away from rising water
        const forwardLean = nearFloodPanic
          ? 0.24
          : isRaining
            ? ps.hasUmbrella
              ? 0.1
              : 0.2
            : 0;
        p.rig.group.rotation.set(forwardLean, yaw, 0);
        p.rig.group.scale.setScalar(p.scale);

        const legAngle = stride * (nearFloodPanic ? 0.8 : isRaining ? 0.68 : 0.58);
        p.rig.leftLeg.rotation.x = legAngle;
        p.rig.rightLeg.rotation.x = -legAngle;

        if (nearFloodPanic) {
          // Panicked arm waving overhead while sprinting away from rising Río Pove floodwater
          p.rig.leftArm.rotation.x = -2.75 + Math.sin(elapsedSec * 14 + p.phase) * 0.38;
          p.rig.leftArm.rotation.z = -0.35 - Math.abs(Math.sin(elapsedSec * 11 + p.phase)) * 0.52;
          p.rig.rightArm.rotation.x = legAngle * 0.85;
          p.rig.rightArm.rotation.z = 0.15;
          p.rig.umbrella.visible = false;
        } else if (isRaining && !ps.hasUmbrella) {
          // Shielding head with BOTH hands tucked over crown while sprinting through downpour
          p.rig.leftArm.rotation.x = -2.38;
          p.rig.rightArm.rotation.x = -2.32;
          p.rig.leftArm.rotation.z = 0.42;
          p.rig.rightArm.rotation.z = -0.42;
          p.rig.umbrella.visible = false;
        } else if (isRaining && ps.hasUmbrella) {
          // Bracing umbrella against Santo Domingo tropical rain
          p.rig.leftArm.rotation.x = -legAngle * 0.75;
          p.rig.leftArm.rotation.z = 0;
          p.rig.rightArm.rotation.x = -0.95;
          p.rig.rightArm.rotation.z = 0;
          p.rig.umbrella.visible = true;
        } else {
          // Calm natural walking cycle
          p.rig.leftArm.rotation.x = -legAngle * 0.65;
          p.rig.rightArm.rotation.x = legAngle * 0.65;
          p.rig.leftArm.rotation.z = 0;
          p.rig.rightArm.rotation.z = 0;
          p.rig.umbrella.visible = false;
        }
      }

      // Update all 3D Traffic Light LED states synchronously with traffic signal controller
      for (let i = 0; i < trafficLightPoles.length; i++) {
        const pole = trafficLightPoles[i];
        const sigState = evaluateSignalState(elapsedSec, pole.phaseOffsetSec);
        const color = pole.axis === 'ew' ? sigState.ew : sigState.ns;
        pole.rig.redMat.emissiveIntensity = color === 'red' ? 2.6 : 0.04;
        pole.rig.yellowMat.emissiveIntensity = color === 'yellow' ? 2.6 : 0.04;
        pole.rig.greenMat.emissiveIntensity = color === 'green' ? 2.6 : 0.04;
      }

      // Collision-Free Multi-Lane Traffic Solver with Red-Light Stop-Line Obedience
      stepTrafficVehicles(
        vehicles,
        trafficRoads,
        dtSec,
        (wx, wz) => {
          const fx = Math.max(0, Math.min(1, wx / WORLD_WIDTH + 0.5));
          const fz = Math.max(0, Math.min(1, wz / WORLD_DEPTH + 0.5));
          return bilinearSampleGrid(curFlood.depths, rows, cols, fx, fz);
        },
        trafficSignals,
        elapsedSec,
        busesInService,
      );

      // 10a. Real Hydrodynamic Bridge Stress & Extreme-Surge Structural Displacement
      const curRise = sceneStateRef.current.riverRiseM;
      for (let bi = 0; bi < bridgeRenderEntries.length; bi++) {
        const entry = bridgeRenderEntries[bi];
        const targetDmg = evaluateBridgeHydraulicDamage(entry.span.id, curRise);
        entry.smoothDamage = THREE.MathUtils.damp(entry.smoothDamage, targetDmg.damage, 2.2, dtSec);
        if (entry.smoothDamage < 0.004 && targetDmg.damage === 0) {
          entry.smoothDamage = 0;
          entry.status = 'intact';
          entry.group.position.copy(entry.basePos);
          entry.group.rotation.set(0, entry.baseYaw, 0);
        } else {
          entry.status = entry.smoothDamage >= 0.55 ? 'collapsed' : 'stressed';
          const flow = computeRiverFlowVectorXZ(entry.basePos.x, entry.basePos.z, riverWorldPts);
          const ratio = targetDmg.damage > 0.001 ? entry.smoothDamage / targetDmg.damage : entry.smoothDamage;
          const shift = targetDmg.downstreamShift * Math.min(1, ratio);
          const drop = targetDmg.dropY * Math.min(1, ratio);
          const rumble = Math.sin(elapsedSec * 9.5 + bi * 2.1) * 0.014 * entry.smoothDamage;
          entry.group.position.set(
            entry.basePos.x + flow.fx * shift,
            entry.basePos.y - drop + rumble,
            entry.basePos.z + flow.fz * shift,
          );
          entry.group.rotation.set(
            targetDmg.pitchRad * Math.min(1, ratio) + rumble * 0.6,
            entry.baseYaw + targetDmg.yawTwistRad * Math.min(1, ratio),
            targetDmg.rollRad * Math.min(1, ratio) + rumble,
          );
        }
      }

      // 10b. Subtle Elastic Sway for Rooted Riverbank Trees (never uprooted or swept away)
      if (curRise > 1.55 || anyTreesDisplaced) {
        let stillDisplaced = false;
        for (let i = 0; i < dynamicRiparianTrees.length; i++) {
          const dtTree = dynamicRiparianTrees[i];
          const { depthM: bankDepth } = sampleHeightAtWorld(dtTree.baseX, dtTree.baseZ, curFlood.depths);
          const resp = evaluateTreeHydraulicResponse(bankDepth, curRise, dtTree.rootResistance);

          dtTree.uprooted = false;
          dtTree.x = dtTree.baseX;
          dtTree.z = dtTree.baseZ;

          const targetLean = curRise < 1.5 ? 0 : Math.min(0.18, resp.leanRad);
          dtTree.leanRad = THREE.MathUtils.damp(dtTree.leanRad, targetLean, 4.0, dtSec);
          if (dtTree.leanRad < 0.005) dtTree.leanRad = 0;
          else stillDisplaced = true;

          const flow = computeRiverFlowVectorXZ(dtTree.baseX, dtTree.baseZ, riverWorldPts);
          const flowYaw = Math.atan2(flow.fx, flow.fz);
          const s = dtTree.s;
          const yPos = dtTree.baseY;
          const leanX = Math.sin(dtTree.leanRad) * 0.14 * s * flow.fx;
          const leanZ = Math.sin(dtTree.leanRad) * 0.14 * s * flow.fz;
          const tiltRotX = (dtTree.vFrac2 - 0.5) * 0.12 + dtTree.leanRad;

          _dummy.position.set(dtTree.baseX + leanX * 0.35, yPos + 0.15 * s, dtTree.baseZ + leanZ * 0.35);
          _dummy.rotation.set(tiltRotX, flowYaw, (dtTree.vFrac - 0.5) * 0.12);
          _dummy.scale.set(s * 0.96, s * 1.08, s * 0.96);
          _dummy.updateMatrix();
          trunksMesh.setMatrixAt(dtTree.idx, _dummy.matrix);

          _dummy.position.set(dtTree.baseX + leanX * 0.85, yPos + 0.36 * s * Math.cos(dtTree.leanRad * 0.6), dtTree.baseZ + leanZ * 0.85);
          _dummy.rotation.set(tiltRotX * 0.85, flowYaw * 0.85, (dtTree.vFrac2 - 0.5) * 0.14);
          _dummy.scale.set(s * 1.56, s * 1.18, s * 1.48);
          _dummy.updateMatrix();
          crownsMainMesh.setMatrixAt(dtTree.idx, _dummy.matrix);

          _dummy.position.set(
            dtTree.baseX + leanX * 1.1 + Math.cos(dtTree.ang) * 0.09 * s,
            yPos + 0.47 * s * Math.cos(dtTree.leanRad * 0.65),
            dtTree.baseZ + leanZ * 1.1 + Math.sin(dtTree.ang) * 0.09 * s,
          );
          _dummy.rotation.set(tiltRotX * 0.8, flowYaw * 1.3 + 1.1, (dtTree.vFrac - 0.5) * 0.16);
          _dummy.scale.set(s * 1.04, s * 0.86, s * 1.0);
          _dummy.updateMatrix();
          crownsTopMesh.setMatrixAt(dtTree.idx, _dummy.matrix);
        }
        trunksMesh.instanceMatrix.needsUpdate = true;
        crownsMainMesh.instanceMatrix.needsUpdate = true;
        crownsTopMesh.instanceMatrix.needsUpdate = true;
        anyTreesDisplaced = stillDisplaced;
      }

      // 10c. Vehicles & Urban Buses (with Real 05:30–19:00 Santo Domingo Bus Schedule & Cox/FEMA Flood Sweep Physics!)
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const rig = vehicleRigs[i];
        const sw = vehicleSweepStates[i];
        if (v.kind === 'bus' && !busesInService) {
          rig.group.visible = false;
          sw.swept = false;
          continue;
        }
        // Clear ambient traffic vehicles out of the active Bus-vs-Socavón corridor so NO oncoming bus clips the scenario bus
        const activeBusScen = busScenarioRef.current;
        if (activeBusScen && activeBusScen.active) {
          const holePt = sampleTerrainAt(activeBusScen.holeLat, activeBusScen.holeLon);
          const startPt = sampleTerrainAt(activeBusScen.startLat, activeBusScen.startLon);
          const distToCorridor = pointToSegmentDistanceXZ(
            v.x,
            v.z,
            startPt.x,
            startPt.z,
            holePt.x,
            holePt.z,
          );
          if (distToCorridor < 2.2) {
            rig.group.visible = false;
            continue;
          }
        }
        rig.group.visible = true;
        const bridgeSample = resolveSurfaceForMover(v.x, v.z, v.isBridge);
        const onBridgeStructure = v.isBridge && (bridgeSample.onDeck || bridgeSample.inApproach);
        const matchedBridgeEntry = bridgeSample.span
          ? bridgeRenderEntries.find((e) => e.span.id === bridgeSample.span!.id)
          : undefined;
        const onCollapsedBridge =
          Boolean(bridgeSample.onDeck && matchedBridgeEntry && matchedBridgeEntry.status === 'collapsed');

        const checkX = sw.swept ? sw.x : v.x;
        const checkZ = sw.swept ? sw.z : v.z;
        const { groundY: sampleG, depthM: localDepth } = sampleHeightAtWorld(
          checkX,
          checkZ,
          curFlood.depths,
        );
        const effectiveDepth = onBridgeStructure && !onCollapsedBridge ? 0 : localDepth;
        const hydroCheck = isVehicleSweptByFlood(v.kind, effectiveDepth, curRise, onCollapsedBridge);

        if (hydroCheck.swept && curRise >= 1.85) {
          if (!sw.swept) {
            sw.swept = true;
            sw.x = v.x;
            sw.z = v.z;
            sw.vx = 0;
            sw.vz = 0;
            sw.yaw = v.yaw;
            sw.roll = 0;
            sw.pitch = 0;
            sw.spinRate = (i % 2 === 0 ? 1 : -1) * (0.55 + (v.kind === 'bus' ? 0.15 : 0.45));
          }
          const flow = computeRiverFlowVectorXZ(sw.x, sw.z, riverWorldPts);
          const dragSpeed = Math.max(0.85, hydroCheck.metrics.velocityMs * (v.kind === 'bus' ? 0.34 : 0.52));
          sw.vx = THREE.MathUtils.damp(sw.vx, flow.fx * dragSpeed, 2.6, dtSec);
          sw.vz = THREE.MathUtils.damp(sw.vz, flow.fz * dragSpeed, 2.6, dtSec);
          sw.x += sw.vx * dtSec;
          sw.z += sw.vz * dtSec;
          sw.yaw += sw.spinRate * dtSec;
          sw.roll = Math.sin(elapsedSec * 3.4 + i) * 0.28 + (v.kind === 'bus' ? 0.22 : 0.16);
          sw.pitch = Math.cos(elapsedSec * 2.9 + i) * 0.14;

          // If vehicle washes past western boundary of corridor, respawn cleanly on its road
          if (
            sw.x < -WORLD_WIDTH * 0.48 ||
            sw.x > WORLD_WIDTH * 0.48 ||
            sw.z < -WORLD_DEPTH * 0.48 ||
            sw.z > WORLD_DEPTH * 0.48
          ) {
            sw.swept = false;
          } else {
            const waterTopY = sampleG + Math.max(0.08, localDepth * ELEV_SCALE);
            const bob = Math.sin(elapsedSec * 4.5 + i * 1.7) * 0.025;
            rig.group.position.set(sw.x, waterTopY - 0.03 + hydroCheck.buoyancyLift * 0.25 + bob, sw.z);
            rig.group.rotation.order = 'YXZ';
            rig.group.rotation.set(sw.pitch, sw.yaw, sw.roll);
            rig.brakeLightsMat.emissiveIntensity = 2.4;
            continue;
          }
        } else if (sw.swept) {
          // Flood receded back toward Normal -> cleanly restore vehicle onto its normal street lane
          sw.swept = false;
        }

        // Guarantee ZERO vehicles ever clip into any building or landmark footprint
        const safeVeh = onBridgeStructure
          ? { x: v.x, z: v.z }
          : resolveNonCollidingPosition(v.x, v.z, 0.15, buildingAndLandmarkObstacles);
        const roadY = onBridgeStructure
          ? bridgeSample.y
          : sampleGroundYAtWorld(safeVeh.x, safeVeh.z) + 0.062;

        // Smooth pitch alignment along graded bridges and sloped Santo Domingo streets
        const fwdX = Math.sin(v.yaw);
        const fwdZ = Math.cos(v.yaw);
        const aheadY = resolveSurfaceForMover(
          safeVeh.x + fwdX * 0.18,
          safeVeh.z + fwdZ * 0.18,
          v.isBridge,
        ).y;
        const behindY = resolveSurfaceForMover(
          safeVeh.x - fwdX * 0.18,
          safeVeh.z - fwdZ * 0.18,
          v.isBridge,
        ).y;
        const clampedSlope = Math.max(-0.34, Math.min(0.34, (aheadY - behindY) / 0.36));

        rig.group.position.set(safeVeh.x, roadY + 0.004, safeVeh.z);
        rig.group.rotation.order = 'YXZ';
        rig.group.rotation.set(-Math.atan(clampedSlope), v.yaw, 0);

        // Spin all 4 wheels according to actual vehicle velocity
        for (let w = 0; w < rig.wheels.length; w++) {
          rig.wheels[w].rotation.x = v.wheelAngle;
        }
        // Brighten brake lights when waiting at a red light, yielding, or stopped by floodwater
        rig.brakeLightsMat.emissiveIntensity = v.braking || v.signalStopped ? 2.1 : 0.45;
      }
    };

    const enforceCameraGroundBounds = () => {
      const isExtendedMetro =
        Boolean(busScenarioRef.current?.worldHole) ||
        controls.target.x < -16.5 ||
        controls.target.z < -11.5 ||
        camera.position.x < -28.0;
      const targetGroundY = sampleGroundYAtWorld(controls.target.x, controls.target.z);
      const clampedT = clampTargetToCorridor(
        controls.target.x,
        controls.target.y,
        controls.target.z,
        targetGroundY,
        isExtendedMetro,
      );
      controls.target.set(clampedT.x, clampedT.y, clampedT.z);

      const camGroundY = sampleGroundYAtWorld(camera.position.x, camera.position.z);
      const camDist = camera.position.distanceTo(controls.target);
      const minClearance = camDist < 9.5 ? 0.58 : 1.15;
      camera.position.y = clampCameraAboveGround(camera.position.y, camGroundY, minClearance);
    };

    const syncOrbitControlsOnce = () => {
      const prevDamp = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = prevDamp;
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    let loopActive = false;
    let bomboliFlyElapsedSec = 0;

    const tick = () => {
      if (disposed) {
        loopActive = false;
        return;
      }
      if (pausedRef.current || document.hidden) {
        loopActive = false;
        return;
      }
      loopActive = true;
      const now = performance.now();
      const elapsedSec = (now - startTimeMs) / 1000;
      const dt = Math.min(0.12, Math.max(0.001, (now - lastTimeMs) / 1000));
      lastTimeMs = now;

      const curIntroPhase = introPhaseRef.current;

      if (curIntroPhase === 'bomboli') {
        // Serene atmospheric lookout pose on Mirador Cerro Bombolí (620 msnm) looking 106° ESE over Santo Domingo
        const breatheX = Math.sin(elapsedSec * 0.24) * 0.18;
        const breatheY = Math.sin(elapsedSec * 0.19) * 0.06;
        camera.position.set(
          BOMBOLI_INTRO_POSE.pos[0] + breatheX * 0.4,
          BOMBOLI_INTRO_POSE.pos[1] + breatheY,
          BOMBOLI_INTRO_POSE.pos[2] + breatheX,
        );
        controls.target.set(...BOMBOLI_INTRO_POSE.target);
        camera.lookAt(controls.target);
      } else if (curIntroPhase === 'flying') {
        // 3.2s cubic easeInOutCubic fly-over descending ~3.0 km ESE from Cerro Bombolí into Barrio Zaracay (60 FPS)
        bomboliFlyElapsedSec += dt;
        const pose = evaluateBomboliFlyoverPose(bomboliFlyElapsedSec / BOMBOLI_FLYOVER_DURATION_SEC);
        camera.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
        controls.target.set(pose.target.x, pose.target.y, pose.target.z);
        camera.lookAt(controls.target);
        if (pose.done) {
          introPhaseRef.current = 'active';
          controls.enabled = true;
          syncOrbitControlsOnce();
          lastLabelSyncMs = 0;
          onIntroFlyoverCompleteRef.current?.();
        }
      } else if (tourRunning) {
        if (tourIntroActive) {
          tourIntroElapsedSec += dt;
          const pose = interpolateCameraPose(
            camStartPos,
            camStartTarget,
            camGoalPos,
            camGoalTarget,
            tourIntroElapsedSec / CAM_ANIM_DURATION_SEC,
          );
          camera.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
          controls.target.set(pose.target.x, pose.target.y, pose.target.z);
          camera.lookAt(controls.target);
          if (pose.done) {
            tourIntroActive = false;
            tourElapsedSec = 0;
          }
        } else {
          tourElapsedSec += dt;
          const rawPose = evaluateAutoTourPose(tourElapsedSec, AUTO_TOUR_STOPS);
          const safe = sanitizeCameraGoal(
            [rawPose.pos.x, rawPose.pos.y, rawPose.pos.z],
            [rawPose.target.x, rawPose.target.y, rawPose.target.z],
            sampleGroundYAtWorld,
            1.25,
            2.6,
          );
          camera.position.set(safe.pos.x, safe.pos.y, safe.pos.z);
          controls.target.set(safe.target.x, safe.target.y, safe.target.z);
          camera.lookAt(controls.target);
          if (rawPose.stopId !== lastReportedTourStopId) {
            lastReportedTourStopId = rawPose.stopId;
            onTourStopChangeRef.current?.({
              id: rawPose.stopId,
              label: rawPose.label,
              subtitle: rawPose.subtitle,
            });
          }
        }
      } else if (camAnimActive) {
        // C²-continuous deterministic camera transition — never fights OrbitControls damping (zero shake!)
        camAnimElapsedSec += dt;
        const pose = interpolateCameraPose(
          camStartPos,
          camStartTarget,
          camGoalPos,
          camGoalTarget,
          camAnimElapsedSec / CAM_ANIM_DURATION_SEC,
        );
        camera.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
        controls.target.set(pose.target.x, pose.target.y, pose.target.z);
        camera.lookAt(controls.target);
        if (pose.done) {
          camAnimActive = false;
          syncOrbitControlsOnce();
          lastLabelSyncMs = 0;
        }
      } else {
        controls.update();
        enforceCameraGroundBounds();
      }

      waterUniforms.uTime.value = elapsedSec;
      grassUniforms.uTime.value = elapsedSec;
      updateWeatherAnimations(elapsedSec, dt);
      updateStreetLife(elapsedSec, dt);
      cerroBomboli.update(elapsedSec);
      suenoBolivar.update(elapsedSec);
      realisticSocavones.update(elapsedSec);
      poveContainment.update(containmentStageRef.current, elapsedSec, dt, {
        mode: structureTestModeRef.current === 'hormigon_rigido' ? 'rigid_concrete' : 'containment',
        rigidDistress: rigidConcreteDistressRef.current,
      });
      gravityPhysics.update({
        elapsedSec,
        dt,
        riverRiseM: sceneStateRef.current.riverRiseM,
        rain24hMm: sceneStateRef.current.rain24hMm,
        rigidConcreteDistress: rigidConcreteDistressRef.current,
        isRigidConcreteActive: structureTestModeRef.current === 'hormigon_rigido',
        containmentStage: containmentStageRef.current,
        repairedSocavonIds: sceneStateRef.current.repairedSocavonIds,
      });

      // Update Dedicated Bus-vs-Sinkhole Scenarios (3 modes) & Unobstructed Follow Camera
      const busScen = busScenarioRef.current;
      userPinGroup.visible = !(busScen && busScen.active);
      if (busScen && busScen.active) {
        busScenarioGroup.visible = true;
        realisticSocavones.setDynamicFormation(
          busScen.socavonId,
          busScen.holeFormation01,
          busScen.hideBarricades,
        );

        const hasWorldCorridor = Boolean(busScen.worldStart && busScen.worldHole);
        const startW = hasWorldCorridor
          ? { x: busScen.worldStart![0], y: busScen.worldStart![1], z: busScen.worldStart![2] }
          : sampleTerrainAt(busScen.startLat, busScen.startLon);
        const holeW = hasWorldCorridor
          ? { x: busScen.worldHole![0], y: busScen.worldHole![1], z: busScen.worldHole![2] }
          : sampleTerrainAt(busScen.holeLat, busScen.holeLon);
        const busW = hasWorldCorridor
          ? {
              x: startW.x + (holeW.x - startW.x) * busScen.corridorFrac,
              y: startW.y + (holeW.y - startW.y) * busScen.corridorFrac,
              z: startW.z + (holeW.z - startW.z) * busScen.corridorFrac,
            }
          : sampleTerrainAt(busScen.lat, busScen.lon);

        const dirX = holeW.x - startW.x;
        const dirZ = holeW.z - startW.z;
        const yawBus = Math.atan2(dirX, dirZ);
        // Sample exact intact road elevation along the bus's rear axle (so when plunging nose-first, rear tires sit flush on asphalt!)
        const dirLen = Math.hypot(dirX, dirZ) || 1;
        const ux = dirX / dirLen;
        const uz = dirZ / dirLen;
        const sampleRoadSurfaceY = (wx: number, wz: number) =>
          hasWorldCorridor ? holeW.y + 0.012 : sampleGroundYAtWorld(wx, wz) + 0.072;
        const busRoadY =
          busScen.mode === 'colapso_bus' && busScen.holeFormation01 > 0.01
            ? sampleRoadSurfaceY(busW.x - ux * 0.2, busW.z - uz * 0.2)
            : sampleRoadSurfaceY(busW.x, busW.z);

        const isSuenoBus = busScen.socavonId === 'socavon_sueno_bolivar';
        const coachScale = VEHICLE_SCALE * (isSuenoBus ? 1.48 : 1.16);
        scenarioBusRig.group.scale.setScalar(coachScale);
        // Plunge Flota Imbabura deep down the sloped bank right to the flowing water stream inside the giant Bolívar chasm
        const dropScale = isSuenoBus ? 3.45 : 1.24;
        scenarioBusRig.group.position.set(
          busW.x,
          busRoadY + busScen.busDropY * dropScale,
          busW.z,
        );
        scenarioBusRig.group.rotation.order = 'YXZ';
        scenarioBusRig.group.rotation.set(busScen.busPitchRad, yawBus, busScen.busRollRad);

        // Wheel spin proportional to bus speed (stops completely at 0 km/h)
        scenarioWheelSpin += (busScen.speedKmh / 42) * dt * 11.5;
        for (let wi = 0; wi < scenarioBusRig.wheels.length; wi++) {
          scenarioBusRig.wheels[wi].rotation.x = scenarioWheelSpin;
        }

        // Intense crimson brake / hazard lights + emergency headlights
        const hazardPulse = Math.sin(elapsedSec * 14) > 0 ? 1 : 0.3;
        scenarioBusRig.brakeLightsMat.emissiveIntensity =
          busScen.brakeIntensity > 0 ? 1.8 + busScen.brakeIntensity * 3.4 * hazardPulse : 0.35;
        scenarioBusRig.headlightBeam.visible = true;
        scenarioBusRig.headlightBeamMat.opacity = busScen.alertTriggered
          ? 0.26 + 0.18 * hazardPulse
          : 0.22;

        // Traveled path trail (start -> bus)
        const trDx = busW.x - startW.x;
        const trDz = busW.z - startW.z;
        const trLen = Math.max(0.05, Math.hypot(trDx, trDz));
        const trMidX = (startW.x + busW.x) * 0.5;
        const trMidZ = (startW.z + busW.z) * 0.5;
        trailRibbonMesh.visible = true;
        trailRibbonMesh.position.set(trMidX, sampleRoadSurfaceY(trMidX, trMidZ) + 0.016, trMidZ);
        trailRibbonMesh.rotation.y = yawBus;
        trailRibbonMesh.scale.set(1, 1, trLen);
        trailRibbonMat.color.setHex(
          busScen.phase === 'stopped_safe'
            ? 0x10b981
            : busScen.phase === 'collapsing' || busScen.phase === 'fallen_in_hole'
              ? 0xef4444
              : 0x38bdf8,
        );

        // Remaining stopping distance corridor (hidden while road is intact in Scenario 1)
        const remDx = holeW.x - busW.x;
        const remDz = holeW.z - busW.z;
        const totalGap = Math.hypot(remDx, remDz);
        const dirUnitX = totalGap > 1e-4 ? remDx / totalGap : 0;
        const dirUnitZ = totalGap > 1e-4 ? remDz / totalGap : -1;
        const bumperOffset = isSuenoBus ? 0.68 : 0.48;
        const holeLipMargin = isSuenoBus ? 1.92 : 0.66;
        const remLen = Math.max(0.04, totalGap - bumperOffset - holeLipMargin);
        aheadRibbonMesh.visible =
          busScen.mode !== 'colapso_bus' && totalGap > bumperOffset + holeLipMargin + 0.03;
        const remStartX = busW.x + dirUnitX * bumperOffset;
        const remStartZ = busW.z + dirUnitZ * bumperOffset;
        const remMidX = remStartX + dirUnitX * (remLen * 0.5);
        const remMidZ = remStartZ + dirUnitZ * (remLen * 0.5);
        aheadRibbonMesh.position.set(remMidX, sampleRoadSurfaceY(remMidX, remMidZ) + 0.017, remMidZ);
        aheadRibbonMesh.rotation.y = yawBus;
        aheadRibbonMesh.scale.set(1, 1, remLen);
        aheadRibbonMat.color.setHex(
          busScen.phase === 'alert_braking'
            ? 0xef4444
            : busScen.phase === 'stopped_safe'
              ? 0x10b981
              : 0xf59e0b,
        );
        aheadRibbonMat.opacity =
          busScen.phase === 'alert_braking' ? 0.55 + 0.35 * hazardPulse : 0.72;

        // Pulsing danger halo framing OUTSIDE the open hollow sinkhole rim (appears only once hole exists!)
        const holeGroundY = sampleRoadSurfaceY(holeW.x, holeW.z) + 0.024;
        dangerRingMesh.visible = busScen.holeFormation01 > 0.05;
        const ringBaseScale = isSuenoBus ? 3.25 : 1.06;
        const ringPulse =
          ringBaseScale *
          Math.max(0.2, busScen.holeFormation01) *
          (1 + Math.sin(elapsedSec * 7.5) * 0.08);
        dangerRingMesh.position.set(holeW.x, holeGroundY, holeW.z);
        dangerRingMesh.scale.setScalar(ringPulse);
        dangerRingMat.color.setHex(busScen.phase === 'stopped_safe' ? 0x10b981 : 0xef4444);

        // Millimeter-by-millimeter collapsing asphalt & clay debris tumbling down into fresh pit (Scenario 1)
        const showCollapseDebris =
          busScen.mode === 'colapso_bus' &&
          busScen.holeFormation01 > 0.04 &&
          busScen.holeFormation01 < 0.99;
        collapseDebrisGroup.visible = showCollapseDebris;
        if (showCollapseDebris) {
          collapseDebrisGroup.position.set(holeW.x, holeGroundY - 0.01, holeW.z);
          for (let di = 0; di < collapseDebrisItems.length; di++) {
            const item = collapseDebrisItems[di];
            const localU = Math.max(0, Math.min(1, (busScen.holeFormation01 - item.delay01) / 0.65));
            item.mesh.visible = localU > 0.01 && localU < 0.98;
            if (item.mesh.visible) {
              const r = item.radius0 * (1 - localU * 0.45);
              const drop = 0.04 * localU - 0.78 * localU * localU;
              item.mesh.position.set(Math.cos(item.angle) * r, drop, Math.sin(item.angle) * r);
              item.mesh.rotation.set(localU * item.spinX, item.angle, localU * item.spinZ);
            }
          }
        }

        // Animated muddy water impact splash & expanding foam wave ring when coach nose hits crater water
        const splashElapsed = busScen.elapsedSec - 3.78;
        const showSplash =
          busScen.mode === 'colapso_bus' && splashElapsed >= 0 && splashElapsed <= 1.65;
        waterSplashGroup.visible = showSplash;
        if (showSplash) {
          const splashWaterY = holeGroundY - (isSuenoBus ? 1.48 : 0.48);
          const splashSpread = isSuenoBus ? 2.05 : 0.92;
          waterSplashGroup.position.set(
            holeW.x + ux * 0.08,
            splashWaterY,
            holeW.z + uz * 0.08,
          );
          const ringU = Math.min(1, splashElapsed / 1.35);
          splashRingMesh.scale.setScalar((0.5 + ringU * 2.2) * splashSpread);
          splashRingMat.opacity = Math.max(0, (1 - ringU) * 0.78);

          for (let si = 0; si < waterSplashDrops.length; si++) {
            const d = waterSplashDrops[si];
            const lu = splashElapsed - d.delay;
            if (lu <= 0 || lu >= 1.15) {
              d.mesh.visible = false;
            } else {
              const tNorm = lu / 1.15;
              const yArc = d.speedY * lu - 1.45 * lu * lu;
              d.mesh.visible = yArc > -0.25;
              if (d.mesh.visible) {
                const rad = (0.1 + d.speedR * lu) * splashSpread;
                d.mesh.position.set(
                  Math.cos(d.angle) * rad,
                  yArc * splashSpread * 0.75,
                  Math.sin(d.angle) * rad,
                );
                const s = d.size * (1 - tNorm * 0.55) * (isSuenoBus ? 1.25 : 0.85);
                d.mesh.scale.set(s, s * 1.3, s);
              }
            }
          }
          splashDropMat.opacity = Math.max(0, (1 - splashElapsed / 1.55) * 0.85);
        }

        // Unobstructed cinematic framing on scenario start — immediately releases whenever the user drags/zooms/pans OR once the bus settles!
        const scenarioKey = `${busScen.socavonId}:${busScen.mode}`;
        const isFreshScenarioStart =
          !busScenarioWasActive ||
          scenarioKey !== lastBusScenarioKey ||
          busScen.elapsedSec < 0.22;
        if (isFreshScenarioStart) {
          busCamUserOverride = false;
          lastBusScenarioKey = scenarioKey;
        }

        if (curIntroPhase === 'active' && !busCamUserOverride) {
          camAnimActive = false;
          tourRunning = false;
          const isSettled =
            busScen.phase === 'fallen_in_hole' || busScen.phase === 'stopped_safe';
          const isCollapse = busScen.mode === 'colapso_bus';
          const isClosePhase =
            busScen.phase === 'alert_braking' ||
            busScen.phase === 'stopped_safe' ||
            busScen.phase === 'collapsing' ||
            busScen.phase === 'fallen_in_hole';

          // Rear-superior chase angle strictly aligned behind & above the bus over the open roadway
          // so flanking houses and rooftops NEVER occlude the bus or sinkhole in either simulation!
          const focusMix = isCollapse
            ? busScen.phase === 'collapsing' || busScen.phase === 'fallen_in_hole'
              ? 0.82
              : 0.45
            : busScen.phase === 'stopped_safe'
              ? 0.56
              : busScen.phase === 'alert_braking'
                ? 0.52
                : 0.42;

          const targetX = busW.x + (holeW.x - busW.x) * focusMix;
          const targetZ = busW.z + (holeW.z - busW.z) * focusMix;
          const roadRefY = hasWorldCorridor ? holeW.y : sampleGroundYAtWorld(busW.x, busW.z);
          const targetY =
            (hasWorldCorridor ? holeW.y : sampleGroundYAtWorld(targetX, targetZ)) +
            (isSuenoBus ? 0.12 : 0.14);

          // Unit perpendicular strictly small enough to stay over open asphalt (away from roadside houses)
          const perpX = -uz;
          const perpZ = ux;
          const backDist = isSuenoBus
            ? isCollapse
              ? isClosePhase
                ? 5.0
                : 5.4
              : isClosePhase
                ? 4.7
                : 5.1
            : isClosePhase
              ? 2.45
              : 2.85;
          const camHeight = isSuenoBus
            ? isClosePhase
              ? 4.45
              : 4.85
            : isClosePhase
              ? 3.15
              : 3.55;
          const sideDrift = isSuenoBus ? 0.55 : 0.22;

          // Anchor camera directly behind and above the bus position along (-ux, -uz)
          const desiredCamX = busW.x - ux * backDist + perpX * sideDrift;
          const desiredCamY = roadRefY + camHeight;
          const desiredCamZ = busW.z - uz * backDist + perpZ * sideDrift;

          const safeCam = sanitizeCameraGoal(
            [desiredCamX, desiredCamY, desiredCamZ],
            [targetX, targetY, targetZ],
            sampleGroundYAtWorld,
            0.95,
            1.75,
            hasWorldCorridor,
          );
          const lerpFactor = isFreshScenarioStart ? 1.0 : Math.min(1, dt * 4.2);
          _busCamDesired.set(safeCam.pos.x, safeCam.pos.y, safeCam.pos.z);
          _busCamTarget.set(safeCam.target.x, safeCam.target.y, safeCam.target.z);
          camera.position.lerp(_busCamDesired, lerpFactor);
          controls.target.lerp(_busCamTarget, lerpFactor);
          camera.lookAt(controls.target);

          // Automatically release camera lock once the bus settles so the user can freely orbit 360° around the crater
          if (
            isSettled &&
            (busScen.elapsedSec > 5.4 ||
              (camera.position.distanceTo(_busCamDesired) < 0.18 &&
                controls.target.distanceTo(_busCamTarget) < 0.18))
          ) {
            busCamUserOverride = true;
            syncOrbitControlsOnce();
          }
        }
        busScenarioWasActive = true;
      } else if (busScenarioWasActive) {
        busScenarioGroup.visible = false;
        collapseDebrisGroup.visible = false;
        waterSplashGroup.visible = false;
        realisticSocavones.setDynamicFormation(null, 1, false);
        busScenarioWasActive = false;
        busCamUserOverride = false;
        lastBusScenarioKey = '';
        syncOrbitControlsOnce();
      }

      renderer.render(scene, camera);

      if (curIntroPhase === 'active' && now - lastLabelSyncMs > 160) {
        lastLabelSyncMs = now;
        projectLabels();
      }

      if (curIntroPhase === 'active' && now - lastAudioSyncMs > 300) {
        lastAudioSyncMs = now;
        onCameraZoneChangeRef.current?.({ x: controls.target.x, z: controls.target.z });
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    syncIntroPhaseRef.current = (phase: 'bomboli' | 'flying' | 'active') => {
      introPhaseRef.current = phase;
      if (phase === 'bomboli') {
        tourRunning = false;
        tourIntroActive = false;
        camAnimActive = false;
        bomboliFlyElapsedSec = 0;
        controls.enabled = false;
        camera.position.set(...BOMBOLI_INTRO_POSE.pos);
        controls.target.set(...BOMBOLI_INTRO_POSE.target);
        camera.lookAt(controls.target);
        sceneFog.density = 0.0028;
        setLabels([]);
      } else if (phase === 'flying') {
        tourRunning = false;
        tourIntroActive = false;
        camAnimActive = false;
        bomboliFlyElapsedSec = 0;
        controls.enabled = false;
        sceneFog.density = 0.0032;
        setLabels([]);
      } else {
        controls.enabled = true;
        updateDynamicScene();
        lastLabelSyncMs = 0;
      }
    };

    const syncSuspendState = () => {
      if (disposed) return;
      const shouldSuspend = Boolean(pausedRef.current || document.hidden);
      const w = container.clientWidth || 1200;
      const h = container.clientHeight || 720;

      if (shouldSuspend) {
        if (frameId) {
          cancelAnimationFrame(frameId);
          clearTimeout(frameId);
          frameId = 0;
        }
        loopActive = false;
        if (!isBufferSuspended) {
          isBufferSuspended = true;
          renderer.shadowMap.autoUpdate = false;
          // Compress off-screen WebGL drawingBuffer (~80% VRAM reduction) while keeping CSS layout unchanged
          renderer.setPixelRatio(0.5);
          renderer.setSize(w, h, false);
        }
      } else {
        if (isBufferSuspended) {
          isBufferSuspended = false;
          renderer.setPixelRatio(activePixelRatio);
          renderer.setSize(w, h, false);
          if (!isSoftwareGl) {
            renderer.shadowMap.autoUpdate = true;
            renderer.shadowMap.needsUpdate = true;
          }
        }
        if (!loopActive) {
          lastTimeMs = performance.now();
          tick();
        }
      }
    };
    const resumeLoop = () => {
      syncSuspendState();
    };
    resumeLoopRef.current = resumeLoop;
    syncSuspendStateRef.current = syncSuspendState;
    const onVisibilityChange = () => {
      syncSuspendState();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const updateDynamicScene = () => {
      const {
        flood: curFlood,
        riverRiseM: curRise,
        rain24hMm: curRain,
        shelters: curShelters,
        selectedPoint: curPoint,
        route: curRoute,
      } = sceneStateRef.current;

      const flowParams = computeWaterFlowParams(curRise);
      const atmo = computeAtmosphereParams(curRain);
      const filmic = computeFilmicLightingPreset(curRain, getActiveWeatherInput());

      // Compute true equatorial solar direction from live Santo Domingo hour (or calibrated daylight angle)
      const skySunElev = Math.max(-8, Math.min(64, filmic.sunElevationDeg));
      const skyPhi = THREE.MathUtils.degToRad(90 - skySunElev);
      const skyTheta = THREE.MathUtils.degToRad(filmic.sunAzimuthDeg);
      _sunDir.setFromSphericalCoords(1, skyPhi, skyTheta);

      skyUniforms.uSunDir.value.copy(_sunDir);
      skyUniforms.uSunVis.value = filmic.sunVisibility;
      skyUniforms.uSunsetMix.value = filmic.sunsetMix;
      skyUniforms.uNightMix.value = filmic.nightMix;
      skyUniforms.uCloudCover.value = filmic.cloudCover;
      skyUniforms.uTopColor.value.setHex(filmic.skyTopHex);
      skyUniforms.uMidColor.value.setHex(filmic.skyMidHex);
      skyUniforms.uHorizonColor.value.setHex(filmic.skyHorizonHex);

      // Keep shadow-casting keyLight above horizon (switches smoothly to elevated moonlight at night)
      if (filmic.nightMix > 0.72) {
        keyLight.position.set(-14, 24, -28);
      } else {
        const keyElev = Math.max(18, Math.min(64, filmic.sunElevationDeg));
        const keyPhi = THREE.MathUtils.degToRad(90 - keyElev);
        keyLight.position.setFromSphericalCoords(42, keyPhi, skyTheta);
      }
      keyLight.color.setHex(filmic.sunColorHex);
      keyLight.intensity = filmic.sunIntensity;
      hemiLight.color.setHex(filmic.hemiSkyHex);
      hemiLight.groundColor.setHex(filmic.hemiGroundHex);
      hemiLight.intensity = filmic.hemiIntensity;
      rimLight.color.setHex(filmic.rimColorHex);
      rimLight.intensity = filmic.rimIntensity;
      scene.environmentIntensity = filmic.envIntensity;
      renderer.toneMappingExposure = filmic.exposure;
      terrainUniforms.uWetness.value = filmic.wetness;
      boulderMat.roughness = 0.86 - filmic.wetness * 0.36;

      _color.setHex(filmic.fogHex);
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(_color);
      } else {
        scene.background = _color.clone();
      }
      sceneFog.color.copy(_color);
      sceneFog.density =
        introPhaseRef.current === 'active'
          ? atmo.fogDensity + filmic.nightMix * 0.0022
          : 0.0028;

      // Sync photorealistic 3D Socavones layer visibility & repaired states
      const { showSocavones: curShowSoc, repairedSocavonIds: curRepaired } = sceneStateRef.current;
      realisticSocavones.sync(curShowSoc, curRepaired);

      // Dynamically tint the 2 shared volumetric cloud materials (sunlit cumulus -> sunset -> storm overcast -> night sky)
      const cloudToneDark = Math.max(atmo.cloudDarkness, filmic.cloudCover * 0.55);
      cloudBaseMat.color
        .copy(_cloudDayBase)
        .lerp(_cloudStormBase, cloudToneDark)
        .lerp(_colorB.setHex(0x182336), filmic.nightMix * 0.88);
      cloudBaseMat.opacity = (0.36 + filmic.cloudCover * 0.54) * (1 - filmic.nightMix * 0.35);

      cloudCrownMat.color
        .copy(_cloudDayCrown)
        .lerp(_colorB.setHex(0xf8b684), filmic.sunsetMix * 0.65)
        .lerp(_cloudStormCrown, cloudToneDark)
        .lerp(_colorB.setHex(0x24334b), filmic.nightMix * 0.85);
      cloudCrownMat.opacity = (0.44 + filmic.cloudCover * 0.48) * (1 - filmic.nightMix * 0.35);

      // Dynamic wet asphalt reflections + warm dusk/night/storm urban lighting (streetlamps, windows, headlights, point lights)
      roadNetwork.setRainWetness(Math.max(atmo.rainIntensity, filmic.wetness));
      roadNetwork.setDarkness(filmic.darknessFactor);

      const urbanGlow = Math.max(0, Math.min(1, (filmic.darknessFactor - 0.18) / 0.50));
      wallCommMat.emissiveIntensity = urbanGlow * 1.15;
      wallResMat.emissiveIntensity = urbanGlow * 1.0;
      wallModMat.emissiveIntensity = urbanGlow * 1.2;

      const urbanLightIntensity = urbanGlow * (1.75 + filmic.nightMix * 1.15);
      for (let i = 0; i < urbanNightLights.length; i++) {
        urbanNightLights[i].intensity = urbanLightIntensity;
      }

      const headlightGlow = Math.max(0, Math.min(1, (filmic.darknessFactor - 0.14) / 0.44));
      for (let i = 0; i < vehicleRigs.length; i++) {
        vehicleRigs[i].headlightBeam.visible = headlightGlow > 0.05;
        vehicleRigs[i].headlightBeamMat.opacity = headlightGlow * 0.48;
      }

      grassUniforms.uWindVec.value.set(filmic.windX, filmic.windZ);
      grassUniforms.uWindStrength.value = filmic.windStrength;

      // Smoothly transition from strictly channel-confined Normal river (0.0) to active flood overflow (1.0)
      const floodStage = Math.max(0, Math.min(1, (curRise - 1.35) / 0.85));
      waterUniforms.uFlowSpeed.value = flowParams.flowSpeed;
      waterUniforms.uWaveAmp.value = flowParams.waveAmp;
      waterUniforms.uFoamIntensity.value = flowParams.foamIntensity;
      waterUniforms.uSedimentMix.value = Math.max(atmo.sedimentMix, floodStage * 0.94);
      waterUniforms.uSunVis.value = filmic.sunVisibility;
      waterUniforms.uDarkness.value = filmic.darknessFactor;
      waterUniforms.uSunDir.value.copy(_sunDir);
      waterUniforms.uSkyReflectColor.value
        .setHex(filmic.skyMidHex)
        .lerp(_colorB.setHex(filmic.skyHorizonHex), 0.35);
      waterUniforms.uFloodStage.value = floodStage;

      const wPos = waterGeo.attributes.position as THREE.BufferAttribute;
      const wCols = WATER_SEGMENTS_X + 1;
      const wRows = WATER_SEGMENTS_Z + 1;
      for (let r = 0; r < wRows; r++) {
        const fz = r / (wRows - 1);
        for (let c = 0; c < wCols; c++) {
          const fx = c / (wCols - 1);
          const idx = r * wCols + c;
          const groundElev = bilinearSampleGrid(liveTerrain.elevations, rows, cols, fx, fz);
          const groundY = elevToWorldY(groundElev, liveTerrain.minElevation);
          const d = bilinearSampleGrid(curFlood.depths, rows, cols, fx, fz);
          const rm = bilinearSampleGrid(liveTerrain.riverMask, rows, cols, fx, fz);

          if (floodStage < 0.05) {
            // Normal conditions: water flows strictly down inside the carved Río Pove channel bed,
            // NEVER lifting onto banks, Av. Galápagos, boardwalk pilings, or bridge approaches!
            if (rm > 0.42) {
              const normalLift = Math.min(0.11, Math.max(0.035, d * ELEV_SCALE * 0.52));
              wPos.setY(idx, groundY + normalLift);
            } else {
              wPos.setY(idx, groundY - 0.06);
            }
          } else {
            if (d > 0.04 || rm > 0.42) {
              wPos.setY(idx, groundY + Math.max(0.045, d * ELEV_SCALE));
            } else {
              wPos.setY(idx, groundY - 0.04);
            }
          }
        }
      }
      wPos.needsUpdate = true;
      waterGeo.computeVertexNormals();

      packWaterDepthTextureData(
        rows,
        cols,
        curFlood.depths,
        liveTerrain.riverMask,
        flowParams.flowSpeed,
        waterDepthBytes,
      );
      waterDepthTex.needsUpdate = true;

      for (let i = 0; i < gabledHouses.length; i++) {
        const b = gabledHouses[i];
        const d = curFlood.depths[b.row * cols + b.col];
        if (d >= 0.2) {
          _color.setHex(0xb91c1c);
        } else if (d > 0.04) {
          _color.setHex(0xd97706);
        } else {
          _color.setHex(b.roofHex);
        }
        gabledRoofsMesh.setColorAt(i, _color);
      }
      if (gabledRoofsMesh.instanceColor) gabledRoofsMesh.instanceColor.needsUpdate = true;

      for (let i = 0; i < terraceHouses.length; i++) {
        const b = terraceHouses[i];
        const d = curFlood.depths[b.row * cols + b.col];
        if (d >= 0.2) {
          _color.setHex(0xb91c1c);
        } else if (d > 0.04) {
          _color.setHex(0xd97706);
        } else {
          _color.setHex(b.roofHex);
        }
        terraceRoofsMesh.setColorAt(i, _color);
      }
      if (terraceRoofsMesh.instanceColor) terraceRoofsMesh.instanceColor.needsUpdate = true;

      disposeObject3D(sheltersGroup, { disposeTextures: false });
      sheltersGroup.clear();
      for (const s of curShelters) {
        const sp = sampleTerrainAt(s.lat, s.lon);
        const isDry = curFlood.depths[sp.row * cols + sp.col] < 0.15;
        const grp = buildShelterBeaconGroup(isDry, s.category);
        // Keep Parque Zaracay beacon on the SW plaza edge, well clear of the Av. 29 de Mayo sinkhole
        const ox = s.id === 'parque_zaracay' ? -0.9 : 0;
        const oz = s.id === 'parque_zaracay' ? 0.35 : 0;
        grp.position.set(sp.x + ox, sp.y, sp.z + oz);
        if (curRoute.targetShelter?.id === s.id) {
          grp.scale.setScalar(1.15);
        }
        sheltersGroup.add(grp);
      }

      disposeObject3D(userPinGroup, { disposeTextures: false });
      userPinGroup.clear();
      const { row: ur, col: uc, worldPos: uWorldPos } = curPoint;
      const curSocDanger = sceneStateRef.current.selectedPointSocavonDanger;
      const uDepth = curFlood.depths[ur * cols + uc];
      const isPinInDanger = uDepth >= 0.15 || Boolean(curSocDanger?.inDanger);
      const pinGrp = buildUserPinGroup(isPinInDanger);
      if (uWorldPos) {
        pinGrp.position.set(uWorldPos[0], uWorldPos[1], uWorldPos[2]);
      } else {
        const uPos = gridToWorld(ur, uc, rows, cols);
        const uY = elevToWorldY(liveTerrain.elevations[ur * cols + uc] + uDepth, liveTerrain.minElevation);
        pinGrp.position.set(uPos.x, uY, uPos.z);
      }
      userPinGroup.add(pinGrp);

      disposeObject3D(routeGroup, { disposeTextures: false });
      routeGroup.clear();
      if (curRoute.path.length >= 2) {
        const pts = curRoute.path.map((p) => {
          const { x, z } = sampleTerrainAt(p.lat, p.lon);
          const y =
            elevToWorldY(liveTerrain.elevations[p.row * cols + p.col] + p.depthM, liveTerrain.minElevation) +
            0.14;
          return new THREE.Vector3(x, y, z);
        });
        // Follow the validated straight segments. Spline interpolation could cut across an exclusion.
        const routeMat = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x059669,
          emissiveIntensity: 0.45,
          roughness: 0.28,
          metalness: 0.1,
        });
        for (let i = 1; i < pts.length; i++) {
          if (pts[i - 1].equals(pts[i])) continue;
          const segment = new THREE.LineCurve3(pts[i - 1], pts[i]);
          const routeGeo = new THREE.TubeGeometry(segment, 1, 0.085, 8, false);
          routeGroup.add(new THREE.Mesh(routeGeo, routeMat));
        }
      }

      lastLabelSyncMs = 0;
    };

    updateDynamicSceneRef.current = updateDynamicScene;
    applyTerrainElevationRef.current = (nextTerrain: TerrainModel) => {
      if (disposed) return;
      if (nextTerrain.rows !== rows || nextTerrain.cols !== cols) return;
      liveTerrain = nextTerrain;
      syncTerrainMeshHeights();
      updateDynamicScene();
    };
    animateCameraToRef.current = (preset: CameraPresetId) => {
      tourRunning = false;
      tourIntroActive = false;
      const cfg = CAMERA_PRESETS[preset];
      const allowExtendedMetro = preset === 'sueno_bolivar';
      const safe = sanitizeCameraGoal(
        cfg.pos,
        cfg.target,
        sampleGroundYAtWorld,
        1.25,
        2.6,
        allowExtendedMetro,
      );
      logWebGLMemoryStats(renderer, `vista:${preset}`);
      if (isSoftwareGl) {
        camera.position.set(safe.pos.x, safe.pos.y, safe.pos.z);
        controls.target.set(safe.target.x, safe.target.y, safe.target.z);
        camera.lookAt(controls.target);
        syncOrbitControlsOnce();
        lastLabelSyncMs = 0;
      } else {
        camStartPos.x = camera.position.x;
        camStartPos.y = camera.position.y;
        camStartPos.z = camera.position.z;
        camStartTarget.x = controls.target.x;
        camStartTarget.y = controls.target.y;
        camStartTarget.z = controls.target.z;
        camGoalPos.x = safe.pos.x;
        camGoalPos.y = safe.pos.y;
        camGoalPos.z = safe.pos.z;
        camGoalTarget.x = safe.target.x;
        camGoalTarget.y = safe.target.y;
        camGoalTarget.z = safe.target.z;
        camAnimElapsedSec = 0;
        camAnimActive = true;
      }
    };

    animateCameraToCellRef.current = (targetRow: number, targetCol: number) => {
      tourRunning = false;
      tourIntroActive = false;
      const { x, z } = gridToWorld(targetRow, targetCol, rows, cols);
      const groundY = elevToWorldY(liveTerrain.elevations[targetRow * cols + targetCol], liveTerrain.minElevation);
      const desiredTarget: readonly [number, number, number] = [x, groundY + 0.35, z];
      const desiredPos: readonly [number, number, number] = [x + 5.8, groundY + 7.4, z + 8.6];
      const safe = sanitizeCameraGoal(desiredPos, desiredTarget, sampleGroundYAtWorld, 1.25, 2.6);
      if (isSoftwareGl) {
        camera.position.set(safe.pos.x, safe.pos.y, safe.pos.z);
        controls.target.set(safe.target.x, safe.target.y, safe.target.z);
        camera.lookAt(controls.target);
        syncOrbitControlsOnce();
        lastLabelSyncMs = 0;
      } else {
        camStartPos.x = camera.position.x;
        camStartPos.y = camera.position.y;
        camStartPos.z = camera.position.z;
        camStartTarget.x = controls.target.x;
        camStartTarget.y = controls.target.y;
        camStartTarget.z = controls.target.z;
        camGoalPos.x = safe.pos.x;
        camGoalPos.y = safe.pos.y;
        camGoalPos.z = safe.pos.z;
        camGoalTarget.x = safe.target.x;
        camGoalTarget.y = safe.target.y;
        camGoalTarget.z = safe.target.z;
        camAnimElapsedSec = 0;
        camAnimActive = true;
      }
    };

    animateCameraToSocavonRef.current = (socavonId: string) => {
      const anchor = realisticSocavones.getAnchorWorld(socavonId);
      if (!anchor) return;
      tourRunning = false;
      tourIntroActive = false;
      // Use unobstructed corridor camera offset (e.g. Parque Zaracay West or Redondel Sueño de Bolívar SE)
      const corridor = getSocavonScenarioCorridor(socavonId);
      const [ox, oy, oz] = corridor.camCloseOffset;
      const desiredTarget: readonly [number, number, number] = [anchor.x, anchor.y + 0.04, anchor.z];
      const desiredPos: readonly [number, number, number] = [
        anchor.x + ox,
        anchor.y + oy,
        anchor.z + oz,
      ];
      const allowExtendedMetro = Boolean(corridor.worldHole);
      const safe = sanitizeCameraGoal(
        desiredPos,
        desiredTarget,
        sampleGroundYAtWorld,
        0.55,
        1.0,
        allowExtendedMetro,
      );
      if (isSoftwareGl) {
        camera.position.set(safe.pos.x, safe.pos.y, safe.pos.z);
        controls.target.set(safe.target.x, safe.target.y, safe.target.z);
        camera.lookAt(controls.target);
        syncOrbitControlsOnce();
        lastLabelSyncMs = 0;
      } else {
        camStartPos.x = camera.position.x;
        camStartPos.y = camera.position.y;
        camStartPos.z = camera.position.z;
        camStartTarget.x = controls.target.x;
        camStartTarget.y = controls.target.y;
        camStartTarget.z = controls.target.z;
        camGoalPos.x = safe.pos.x;
        camGoalPos.y = safe.pos.y;
        camGoalPos.z = safe.pos.z;
        camGoalTarget.x = safe.target.x;
        camGoalTarget.y = safe.target.y;
        camGoalTarget.z = safe.target.z;
        camAnimElapsedSec = 0;
        camAnimActive = true;
      }
    };

    setAutoTourActiveRef.current = (active: boolean) => {
      if (active) {
        camAnimActive = false;
        tourRunning = true;
        tourElapsedSec = 0;
        const firstStop = AUTO_TOUR_STOPS[0];
        const safe = sanitizeCameraGoal(
          firstStop.pos,
          firstStop.target,
          sampleGroundYAtWorld,
          1.25,
          2.6,
        );
        lastReportedTourStopId = firstStop.id;
        onTourStopChangeRef.current?.({
          id: firstStop.id,
          label: firstStop.label,
          subtitle: firstStop.subtitle,
        });
        if (isSoftwareGl) {
          tourIntroActive = false;
          camera.position.set(safe.pos.x, safe.pos.y, safe.pos.z);
          controls.target.set(safe.target.x, safe.target.y, safe.target.z);
          camera.lookAt(controls.target);
          lastLabelSyncMs = 0;
        } else {
          camStartPos.x = camera.position.x;
          camStartPos.y = camera.position.y;
          camStartPos.z = camera.position.z;
          camStartTarget.x = controls.target.x;
          camStartTarget.y = controls.target.y;
          camStartTarget.z = controls.target.z;
          camGoalPos.x = safe.pos.x;
          camGoalPos.y = safe.pos.y;
          camGoalPos.z = safe.pos.z;
          camGoalTarget.x = safe.target.x;
          camGoalTarget.y = safe.target.y;
          camGoalTarget.z = safe.target.z;
          tourIntroElapsedSec = 0;
          tourIntroActive = true;
        }
      } else {
        if (tourRunning) {
          tourRunning = false;
          tourIntroActive = false;
          syncOrbitControlsOnce();
        }
      }
    };

    const onControlStart = () => {
      camAnimActive = false;
      if (busScenarioRef.current?.active && !busCamUserOverride) {
        busCamUserOverride = true;
        syncOrbitControlsOnce();
      }
      if (tourRunning) {
        tourRunning = false;
        tourIntroActive = false;
        syncOrbitControlsOnce();
        onStopAutoTourRef.current?.();
      }
    };
    const onControlChange = () => {
      if (!camAnimActive && !tourRunning) {
        enforceCameraGroundBounds();
      }
      lastLabelSyncMs = 0;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (introPhaseRef.current !== 'active') return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      // 1. Check direct click on/near any active 3D sinkhole (including Redondel Sueño de Bolívar)
      const curState = sceneStateRef.current;
      const repairedSet = new Set(curState.repairedSocavonIds);
      const allHits = raycaster.intersectObjects(
        [terrainMesh, realisticSocavones.group, suenoBolivar.group, valleyMesh],
        true,
      );
      if (allHits.length > 0) {
        const hitPt = allHits[0].point;
        if (curState.showSocavones) {
          for (const soc of curState.socavones) {
            if (repairedSet.has(soc.id)) continue;
            const anchor = realisticSocavones.getAnchorWorld(soc.id);
            const detectR = soc.id === 'socavon_sueno_bolivar' ? 3.9 : 1.55;
            if (anchor && Math.hypot(hitPt.x - anchor.x, hitPt.z - anchor.z) <= detectR) {
              if (onSelectSocavonPointRef.current) {
                onSelectSocavonPointRef.current(soc);
                return;
              }
            }
          }
        }
      }

      // 2. Fallback to Zaracay core terrain grid selection
      const hits = raycaster.intersectObject(terrainMesh, false);
      if (hits.length > 0) {
        const hitPt = hits[0].point;
        const { row, col } = worldToGrid(hitPt.x, hitPt.z, rows, cols);
        onSelectCellRef.current(row, col);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 1200;
      const h = container.clientHeight || 720;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isBufferSuspended ? 0.5 : activePixelRatio);
      renderer.setSize(w, h);
      lastLabelSyncMs = 0;
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    updateDynamicScene();
    logWebGLMemoryStats(renderer, 'scene_mount');
    if (pausedRef.current || document.hidden) {
      syncSuspendState();
    } else {
      tick();
    }

    return () => {
      disposed = true;
      loopActive = false;
      orthoImg.onload = null;
      orthoImg.onerror = null;
      orthoImg.src = '';
      resumeLoopRef.current = null;
      syncSuspendStateRef.current = null;
      applyTerrainElevationRef.current = null;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();

      // Dispose all explicit subsystem bundles & GPU textures cleanly
      skyEnv.dispose();
      cerroBomboli.dispose();
      suenoBolivar.dispose();
      urbanPlainTex.dispose();
      andeanHills.dispose();
      roadNetwork.dispose();
      textures.dispose();
      orthoTexture?.dispose();
      waterDepthTex.dispose();
      poveContainment.dispose();
      realisticSocavones.dispose();
      gravityPhysics.dispose();
      cloudBaseMat.dispose();
      cloudCrownMat.dispose();

      // Full scene disposal sweep + shared ResourcePool release
      disposeScene(scene, renderer, { disposeTextures: false, disposeShared: false });
      resourcePool.disposeAll();

      renderer.dispose();
      renderer.forceContextLoss();
      container.innerHTML = '';
    };
  }, []);

  useEffect(() => {
    if (!hasMountedTerrainRef.current) {
      hasMountedTerrainRef.current = true;
      return;
    }
    applyTerrainElevationRef.current?.(terrain);
  }, [terrain]);

  useEffect(() => {
    updateDynamicSceneRef.current?.();
  }, [
    flood,
    riverRiseM,
    rain24hMm,
    liveWeather,
    useLiveWeatherAtmo,
    manualHour,
    selectedPoint,
    selectedPointSocavonDanger,
    route,
    shelters,
    repairedSocavonIds,
    showSocavones,
    showSocavonLabels,
  ]);

  useEffect(() => {
    if (cameraTrigger > 0) {
      animateCameraToRef.current?.(cameraPreset);
    }
  }, [cameraPreset, cameraTrigger]);

  useEffect(() => {
    if (focusTrigger > 0 && focusPoint) {
      animateCameraToCellRef.current?.(focusPoint.row, focusPoint.col);
    }
  }, [focusPoint, focusTrigger]);

  useEffect(() => {
    if (focusSocavonTrigger > 0 && focusSocavonId) {
      animateCameraToSocavonRef.current?.(focusSocavonId);
    }
  }, [focusSocavonId, focusSocavonTrigger]);

  useEffect(() => {
    syncSuspendStateRef.current?.();
  }, [paused]);

  useEffect(() => {
    syncIntroPhaseRef.current?.(introPhase);
  }, [introPhase]);

  useEffect(() => {
    setAutoTourActiveRef.current?.(autoTourActive);
  }, [autoTourActive]);

  if (webglError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 p-6 text-center">
        <div className="max-w-sm space-y-2">
          <p className="font-display font-semibold text-slate-900">Vista 3D no disponible</p>
          <p className="text-sm text-slate-600">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full select-none overflow-hidden"
      data-testid="terrain-3d-stage"
      data-ortho-loaded={orthoLoaded ? 'true' : 'false'}
    >
      {/* Dedicated empty Three.js canvas container */}
      <div ref={mountRef} className="w-full h-full cursor-crosshair" />

      {/* Projected DOM labels (non-interactive overlay, no backdrop-filter) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels
          .filter((l) => l.visible)
          .map((l) => (
            <div
              key={l.id}
              style={{
                transform: `translate(${Math.round(l.x)}px, ${Math.round(l.y)}px) translate(-50%, -100%)`,
              }}
              className={`absolute top-0 left-0 px-2 py-0.5 text-[11px] font-medium rounded border whitespace-nowrap ${
                l.kind === 'danger'
                  ? 'bg-rose-600 text-white border-rose-300/80 font-bold shadow-lg z-30'
                  : l.kind === 'socavon'
                    ? 'bg-amber-950/95 text-amber-200 border-amber-500/70 font-semibold z-20'
                    : l.kind === 'user'
                      ? 'bg-slate-900 text-white border-slate-700 z-20'
                      : 'bg-white/95 text-slate-800 border-slate-300 z-10'
              }`}
            >
              {l.text}
            </div>
          ))}
      </div>
    </div>
  );
}
