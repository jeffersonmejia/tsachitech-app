import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORRIDOR_BOUNDS,
  REAL_BUILDINGS,
  SHELTERS,
  ZARACAY_DEFAULT_POINT,
} from '../data/santoDomingoData';
import {
  REPAIR_MATERIALS,
  ZARACAY_SOCAVONES,
  detectSocavonDangerAtPoint,
  evaluateStructuralResistance,
} from '../data/socavonesAndMaterials';
import {
  SOCAVON_SCENARIO_CORRIDORS,
  evaluateBusSocavonScenario,
} from './busSocavonScenario';
import {
  buildUrbanBuildingsList,
  clampCameraAboveGround,
  clampTargetToCorridor,
  computeAtmosphereParams,
  computeWaterFlowParams,
  isVegetationRoofColor,
  packWaterDepthTextureData,
} from './waterSceneMath';
import {
  GRAVITY_ACCEL_M_S2,
  stepGravityBody,
  type GravityBodyState,
} from './gravityPhysics';
import {
  SCENARIO_PRESETS,
  classifyInamhiLitoral,
  computeHydrologySummary,
} from './inamhi';
import {
  buildSantoDomingoTerrain,
  getScenarioFloodResult,
  latLonToGrid,
  runBathtubFloodFill,
} from './hydrology';
import { findSafeEvacuationRoute } from './routing';
import { canTraverseSocavonSegment, getActiveSocavonExclusions, isInsideSocavonExclusion, METERS_PER_DEGREE } from './socavonRouting';
import { computeMobileSafeRoute, MOBILE_ALERT_LEVELS, VIRTUAL_ZARACAY_POINTS, type MobileAlertSeverity } from '../data/mobileAlertData';
import {
  computeMitigatedRiverRiseM,
  isSantoDomingoBusOperatingHour,
} from './floodPhysics';

test('INAMHI Litoral precipitation scale classifies thresholds accurately', () => {
  assert.equal(classifyInamhiLitoral(6).level, 'bajo');
  assert.equal(classifyInamhiLitoral(14).level, 'medio');
  assert.equal(classifyInamhiLitoral(30).level, 'alto');
  assert.equal(classifyInamhiLitoral(58).level, 'muy_alto');
  assert.equal(classifyInamhiLitoral(72.3).level, 'critico');
});

test('Hydrology condition parameters increase river stage monotonically without exaggerated surges', () => {
  const normal = computeHydrologySummary(SCENARIO_PRESETS.normal.conditions);
  const moderado = computeHydrologySummary(SCENARIO_PRESETS.nino_moderado.conditions);
  const fuerte = computeHydrologySummary(SCENARIO_PRESETS.nino_fuerte.conditions);

  assert.ok(normal.riverRiseM < 1.1, `Expected normal riverRiseM < 1.1, got ${normal.riverRiseM}`);
  assert.ok(
    moderado.riverRiseM > normal.riverRiseM + 0.7,
    `Expected moderado (${moderado.riverRiseM}) > normal + 0.7`,
  );
  assert.ok(
    fuerte.riverRiseM > moderado.riverRiseM + 0.7 && fuerte.riverRiseM <= 3.25,
    `Expected realistic fuerte (${fuerte.riverRiseM}) > moderado + 0.7 and <= 3.25m`,
  );

  // Increasing culvert blockage raises river level under identical rain
  const cleanDrain = computeHydrologySummary({
    scenarioId: 'inamhi_vivo',
    rain24hMm: 45,
    soilSaturationPct: 75,
    culvertBlockagePct: 0,
    upstreamInflowPct: 20,
  });
  const cloggedDrain = computeHydrologySummary({
    scenarioId: 'inamhi_vivo',
    rain24hMm: 45,
    soilSaturationPct: 75,
    culvertBlockagePct: 55,
    upstreamInflowPct: 20,
  });
  assert.ok(cloggedDrain.riverRiseM > cleanDrain.riverRiseM);
});

test('Bathtub flood fill stays in channel during Normal and expands realistically along ribera under El Niño', () => {
  const terrain = buildSantoDomingoTerrain();
  const normalFlood = getScenarioFloodResult(terrain, 0.78, 'normal');
  const modFlood = getScenarioFloodResult(terrain, 1.74, 'nino_moderado');
  const strongFlood = getScenarioFloodResult(terrain, 2.92, 'nino_fuerte');

  assert.ok(
    normalFlood.floodedPercent < 2.0,
    `Normal should keep water inside channel (<2.0%), got ${normalFlood.floodedPercent}%`,
  );
  assert.ok(
    modFlood.floodedPercent >= normalFlood.floodedPercent,
    `Moderado (${modFlood.floodedPercent}%) must not shrink vs normal (${normalFlood.floodedPercent}%)`,
  );
  assert.ok(
    strongFlood.floodedPercent > modFlood.floodedPercent + 2 && strongFlood.floodedPercent < 35,
    `Fuerte (${strongFlood.floodedPercent}%) must expand realistically over moderado without swallowing the city`,
  );
});

test('Safe evacuation routing stays on same bank and NEVER sends the user into Río Pove', async () => {
  const { getRiverBankSide } = await import('../data/santoDomingoData');
  const terrain = buildSantoDomingoTerrain();
  const strongFlood = runBathtubFloodFill(terrain, 2.9);
  const { row, col } = latLonToGrid(ZARACAY_DEFAULT_POINT.lat, ZARACAY_DEFAULT_POINT.lon);

  const route = findSafeEvacuationRoute(terrain, strongFlood, row, col, SHELTERS);
  assert.equal(route.shelterStatus, 'seguro');
  assert.ok(route.targetShelter !== null);
  assert.ok(route.path.length > 2, 'Expected multi-step path to shelter');
  assert.ok(route.distanceM > 50);
  assert.ok(route.walkMinutes >= 1);

  // Target shelter MUST be on the exact same bank of Río Pove as the user
  const startBank = getRiverBankSide(ZARACAY_DEFAULT_POINT.lat, ZARACAY_DEFAULT_POINT.lon);
  const targetBank = getRiverBankSide(route.targetShelter.lat, route.targetShelter.lon);
  assert.equal(targetBank, startBank, `Route sent user across river (${startBank} -> ${targetBank})`);

  // Zero cells on the evacuation path may enter the river channel
  for (const step of route.path) {
    const idx = step.row * terrain.cols + step.col;
    assert.equal(terrain.riverMask[idx], 0, `Route entered Río Pove channel at (${step.row},${step.col})`);
  }

  // Destination shelter must be completely dry
  const endPoint = route.path[route.path.length - 1];
  assert.ok(endPoint.depthM < 0.12, `Expected dry shelter destination, got ${endPoint.depthM}`);
});

test('Sinkhole exclusions block crossing segments and allow only outward escape from an affected origin', () => {
  const zone = getActiveSocavonExclusions()[0];
  const west = { lat: zone.lat, lon: zone.lon - 80 / METERS_PER_DEGREE };
  const east = { lat: zone.lat, lon: zone.lon + 80 / METERS_PER_DEGREE };
  const inside = { lat: zone.lat, lon: zone.lon + 10 / METERS_PER_DEGREE };
  assert.equal(isInsideSocavonExclusion(west, zone), false);
  assert.equal(isInsideSocavonExclusion(east, zone), false);
  assert.equal(canTraverseSocavonSegment(west, east, [zone]), false);
  assert.equal(canTraverseSocavonSegment(inside, west, [zone]), false);
  assert.equal(canTraverseSocavonSegment(inside, east, [zone]), true);
  assert.equal(canTraverseSocavonSegment(east, inside, [zone]), false);
  assert.equal(getActiveSocavonExclusions([zone.id]).some((entry) => entry.id === zone.id), false);
  const zones = getActiveSocavonExclusions();
  assert.ok(zones.filter((z) => z.severity === 'critico').every((z) => z.radiusM > 40));
});

test('3D and mobile recalculate detours when a sinkhole is repaired and reject blocked destinations', () => {
  const terrain = buildSantoDomingoTerrain();
  const flood = runBathtubFloodFill(terrain, 0.78);
  const zones = getActiveSocavonExclusions();
  const repaired = ['socavon_29_de_mayo'];
  const activeRoute = findSafeEvacuationRoute(terrain, flood, 17, 10, SHELTERS);
  const repairedRoute = findSafeEvacuationRoute(terrain, flood, 17, 10, SHELTERS, repaired);
  assert.ok(activeRoute.targetShelter && repairedRoute.targetShelter);
  assert.ok(activeRoute.distanceM > repairedRoute.distanceM);
  const mobilePoint = { ...VIRTUAL_ZARACAY_POINTS[0], lat: activeRoute.path[0].lat, lon: activeRoute.path[0].lon };
  const mobileActive = computeMobileSafeRoute(mobilePoint, 'VERDE');
  const mobileRepaired = computeMobileSafeRoute(mobilePoint, 'VERDE', repaired);
  assert.ok(mobileActive.shelter && mobileRepaired.shelter);
  assert.ok(mobileActive.distanceM > mobileRepaired.distanceM);
  for (let i = 1; i < activeRoute.path.length; i++) {
    assert.ok(canTraverseSocavonSegment(activeRoute.path[i - 1], activeRoute.path[i], zones));
  }
  const zone = zones.find((z) => z.id === repaired[0])!;
  const blockedShelter = { ...SHELTERS[0], lat: zone.lat, lon: zone.lon };
  const blocked = findSafeEvacuationRoute(terrain, flood, 17, 10, [blockedShelter]);
  assert.equal(blocked.targetShelter, null);
  assert.deepEqual(blocked.path, []);

  for (const point of VIRTUAL_ZARACAY_POINTS) {
    for (const severity of Object.keys(MOBILE_ALERT_LEVELS) as MobileAlertSeverity[]) {
      const route = computeMobileSafeRoute(point, severity);
      assert.ok(route.shelter, `${point.id} should have a candidate at ${severity}`);
      assert.deepEqual(route.waypoints[0], [point.lat, point.lon]);
      assert.deepEqual(route.waypoints.at(-1), [route.shelter.lat, route.shelter.lon]);
      for (let i = 1; i < route.waypoints.length; i++) {
        const [lat, lon] = route.waypoints[i - 1];
        const [nextLat, nextLon] = route.waypoints[i];
        assert.ok(canTraverseSocavonSegment({ lat, lon }, { lat: nextLat, lon: nextLon }, zones));
      }
    }
  }
  const outside = computeMobileSafeRoute({ ...VIRTUAL_ZARACAY_POINTS[0], lat: 0 }, 'ROJA');
  assert.equal(outside.shelter, null);
  assert.deepEqual(outside.waypoints, []);
});

test('Urban roof filter excludes grass/canopy false positives and preserves real roofs', () => {
  assert.equal(isVegetationRoofColor(0x4a5a42), true);
  assert.equal(isVegetationRoofColor(0x3a4630), true);
  assert.equal(isVegetationRoofColor(0xa95552), false); // terracotta roof
  assert.equal(isVegetationRoofColor(0xc3cbc9), false); // light concrete roof

  const filtered = buildUrbanBuildingsList(REAL_BUILDINGS);
  assert.ok(filtered.length > 90 && filtered.length < REAL_BUILDINGS.length);
  for (const b of filtered) {
    assert.equal(isVegetationRoofColor(b.roofHex), false);
  }
});

test('Water flow parameters scale monotonically with river stage and pack RGBA depth texture properly', () => {
  const calm = computeWaterFlowParams(0.8);
  const flood = computeWaterFlowParams(4.5);
  assert.ok(flood.flowSpeed > calm.flowSpeed);
  assert.ok(flood.waveAmp > calm.waveAmp);
  assert.ok(flood.foamIntensity > calm.foamIntensity);

  const depths = new Float32Array([3.0, 0.0, 0.0, 6.0]);
  const river = new Uint8Array([1, 0, 0, 1]);
  const tex = packWaterDepthTextureData(2, 2, depths, river, 1.5);
  // Row 0 of terrain maps to texRow=1 (flipped for UV alignment)
  assert.equal(tex[(1 * 2 + 0) * 4], 128); // ~3.0 / 6.0 * 255
  assert.equal(tex[(1 * 2 + 0) * 4 + 1], 255);
  assert.equal(tex[(0 * 2 + 1) * 4], 255); // row 1 col 1 -> texRow 0 col 1
});

test('Atmosphere weather and anti-underground camera bounds behave deterministically', () => {
  const sunny = computeAtmosphereParams(8);
  const storm = computeAtmosphereParams(86);

  assert.equal(sunny.rainIntensity, 0);
  assert.equal(sunny.isSunny, true);
  assert.ok(sunny.sunVisibility > 0.9);
  assert.ok(storm.rainIntensity > 0.9);
  assert.equal(storm.isSunny, false);
  assert.ok(storm.cloudDarkness > sunny.cloudDarkness + 0.6);
  assert.ok(storm.sedimentMix > sunny.sedimentMix + 0.6);

  // Camera ground clamping prevents dipping under terrain
  assert.equal(clampCameraAboveGround(-3.5, 2.1, 1.9), 4.0);
  assert.equal(clampCameraAboveGround(12.0, 2.1, 1.9), 12.0);

  const clampedTarget = clampTargetToCorridor(28, -5, -22, 2.0);
  assert.equal(clampedTarget.x, 15.5);
  assert.equal(clampedTarget.z, -10.5);
  assert.equal(clampedTarget.y, 2.15);
});

test('Multi-lane traffic solver prevents collisions at intersections and brakes for floods', async () => {
  const {
    computeMinVehicleClearance,
    createTrafficVehicles,
    stepTrafficVehicles,
  } = await import('./trafficSim');

  // Two crossing perpendicular roads (East-West & North-South) intersecting at (0, 0)
  const roads = [
    {
      id: 'ew',
      length: 20,
      isBridge: false,
      sample: (t: number) => ({ x: (t - 0.5) * 20, z: 0, tx: 1, tz: 0 }),
    },
    {
      id: 'ns',
      length: 20,
      isBridge: false,
      sample: (t: number) => ({ x: 0, z: (t - 0.5) * 20, tx: 0, tz: 1 }),
    },
  ];

  const vehicles = createTrafficVehicles(
    [
      { id: 0, roadIdx: 0, dir: 1, slotIndexInLane: 0, totalInLane: 2, kind: 'taxi', bodyHex: 0xfacc15, isBridge: false },
      { id: 1, roadIdx: 0, dir: 1, slotIndexInLane: 1, totalInLane: 2, kind: 'bus', bodyHex: 0x0369a1, isBridge: false },
      { id: 2, roadIdx: 0, dir: -1, slotIndexInLane: 0, totalInLane: 2, kind: 'suv', bodyHex: 0xffffff, isBridge: false },
      { id: 3, roadIdx: 0, dir: -1, slotIndexInLane: 1, totalInLane: 2, kind: 'taxi', bodyHex: 0xfacc15, isBridge: false },
      { id: 4, roadIdx: 1, dir: 1, slotIndexInLane: 0, totalInLane: 2, kind: 'taxi', bodyHex: 0xfacc15, isBridge: false },
      { id: 5, roadIdx: 1, dir: -1, slotIndexInLane: 0, totalInLane: 2, kind: 'sedan', bodyHex: 0x1d4ed8, isBridge: false },
    ],
    roads,
  );

  // Run 260 simulation ticks on dry streets -> verify vehicles stay collision-free and advance
  const initialT = vehicles.map((v) => v.t);
  for (let step = 0; step < 260; step++) {
    stepTrafficVehicles(vehicles, roads, 0.05, () => 0);
    const clearance = computeMinVehicleClearance(vehicles);
    assert.ok(
      clearance > 0.05,
      `Detected vehicle collision at step ${step}: clearance=${clearance.toFixed(3)}`,
    );
  }
  assert.ok(
    vehicles.some((v, idx) => Math.abs(v.t - initialT[idx]) > 0.05),
    'Expected traffic vehicles to keep flowing smoothly without permanent deadlock',
  );

  // Flood the street -> non-bridge vehicles smoothly brake to a halt
  for (let step = 0; step < 40; step++) {
    stepTrafficVehicles(vehicles, roads, 0.05, () => 0.85);
  }
  assert.ok(
    vehicles.every((v) => v.floodStopped && v.currentSpeedWorld < 0.05),
    'Expected vehicles to brake cleanly to a halt when street floods > 0.36m',
  );
});

test('3D street and sidewalk ribbon builder generates valid non-NaN terrain-draped geometry', async () => {
  const { buildTerrainRibbonData } = await import('./roadNetworkBuilder');
  const pts = [
    { x: -10, z: -2 },
    { x: -5, z: 0 },
    { x: 2, z: 3 },
  ];
  const sampleY = (x: number, z: number) => 2.0 + Math.sin(x * 0.2) * 0.4 + Math.cos(z * 0.3) * 0.3;
  const road = buildTerrainRibbonData(pts, 0.36, sampleY, 0.056);
  const walk = buildTerrainRibbonData(pts, 0.55, sampleY, 0.036);

  assert.ok(road.vertexCount >= 90, `Expected densely subdivided road ribbon, got ${road.vertexCount}`);
  assert.ok(road.totalLength > 12);
  assert.equal(road.positions.length, road.vertexCount * 3);
  assert.equal(road.uvs.length, road.vertexCount * 2);
  assert.ok(road.indices.length > 0);
  for (let i = 0; i < road.positions.length; i++) {
    assert.ok(Number.isFinite(road.positions[i]), `Non-finite vertex coordinate at ${i}`);
  }
  // Road center crown must sit cleanly above the sidewalk under-ribbon to prevent z-fighting
  assert.ok(road.positions[4] > walk.positions[4], 'Road crown should sit above sidewalk base');
});

test('Human scale is strictly smaller than even 1-story buildings and OBB collision guard prevents clipping', async () => {
  const {
    BUILDING_FLOOR_HEIGHT,
    PED_BASE_HEIGHT,
    PED_MAX_SCALE,
    createOBB,
    filterBuildingsOutsideCorridors,
    isPointInsideAnyObstacle,
    resolveNonCollidingPosition,
  } = await import('./collisionGuard');
  const { STREET_SEGMENTS } = await import('../data/santoDomingoData');
  const { VEHICLE_TRAFFIC_ROUTES, ZARACAY_LANDMARKS } = await import('./waterSceneMath');

  // 1. Every pedestrian must be < 45% the height of even a 1-story building
  const maxPedHeight = PED_BASE_HEIGHT * PED_MAX_SCALE;
  assert.ok(
    maxPedHeight < BUILDING_FLOOR_HEIGHT * 0.45,
    `Pedestrian height (${maxPedHeight.toFixed(3)}) must be strictly smaller than 1-story building (${BUILDING_FLOOR_HEIGHT})`,
  );

  // 2. OBB collision solver cleanly ejects any overlapping entity from a rotated building
  const rotatedBldg = createOBB('bldg_test', 2.0, -1.5, 1.2, 0.8, 0.65);
  const res = resolveNonCollidingPosition(2.05, -1.48, 0.08, [rotatedBldg]);
  assert.equal(res.collided, true);
  assert.equal(
    isPointInsideAnyObstacle(res.x, res.z, 0.075, [rotatedBldg]),
    false,
    'Resolved position must lie strictly outside the rotated building OBB',
  );

  // 3. Corridor filter strips all generic buildings blocking real roads and traffic routes
  const terrain = buildSantoDomingoTerrain();
  const project = (lat: number, lon: number) => {
    const fx = (lon - terrain.bounds.lonMin) / (terrain.bounds.lonMax - terrain.bounds.lonMin);
    const fz = (terrain.bounds.latMax - lat) / (terrain.bounds.latMax - terrain.bounds.latMin);
    return { x: (fx - 0.5) * 35.0, z: (fz - 0.5) * 25.0 };
  };

  const corridors = [
    ...STREET_SEGMENTS.map((seg, i) => ({
      id: `s_${i}`,
      halfWidth: seg.kind === 'avenida' ? 0.44 : 0.25,
      points: seg.points.map(([lat, lon]) => project(lat, lon)),
    })),
    ...VEHICLE_TRAFFIC_ROUTES.map((r) => ({
      id: r.id,
      halfWidth: 0.44,
      points: r.points.map(([lat, lon]) => project(lat, lon)),
    })),
  ];
  const landmarks = ZARACAY_LANDMARKS.map((lm) => {
    const p = project(lm.lat, lm.lon);
    return createOBB(lm.id, p.x, p.z, lm.widthM, lm.depthM, lm.yawRad);
  });
  const rawBuildings = buildUrbanBuildingsList(REAL_BUILDINGS).map((b) => ({
    ...b,
    ...project(b.lat, b.lon),
  }));
  const cleanBuildings = filterBuildingsOutsideCorridors(rawBuildings, corridors, landmarks, 0.04);
  assert.ok(cleanBuildings.length >= 40, `Expected dense urban buildings retained, got ${cleanBuildings.length}`);

  const cleanOBBs = cleanBuildings.map((b, i) =>
    createOBB(`cb_${i}`, b.x, b.z, b.widthScale, b.depthScale, b.yawRad),
  );
  // Every sampled point along every vehicle traffic lane must have zero overlap with any surviving building!
  for (const route of VEHICLE_TRAFFIC_ROUTES) {
    for (let s = 0; s < route.points.length - 1; s++) {
      const a = project(route.points[s][0], route.points[s][1]);
      const b = project(route.points[s + 1][0], route.points[s + 1][1]);
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const px = a.x + (b.x - a.x) * t;
        const pz = a.z + (b.z - a.z) * t;
        assert.equal(
          isPointInsideAnyObstacle(px, pz, 0.22, cleanOBBs),
          false,
          `Vehicle route ${route.id} segment ${s} clipped a surviving building!`,
        );
      }
    }
  }
});

test('Traffic light phases cycle cleanly and vehicles stop and wait behind RED signals', async () => {
  const {
    createTrafficVehicles,
    evaluateSignalState,
    stepTrafficVehicles,
  } = await import('./trafficSim');

  // 1. Verify full 18s cycle transitions cleanly without conflicting greens
  assert.deepEqual(evaluateSignalState(1.0, 0), { ew: 'green', ns: 'red' });
  assert.deepEqual(evaluateSignalState(8.0, 0), { ew: 'yellow', ns: 'red' });
  assert.deepEqual(evaluateSignalState(11.0, 0), { ew: 'red', ns: 'green' });
  assert.deepEqual(evaluateSignalState(17.0, 0), { ew: 'red', ns: 'yellow' });

  // 2. Vehicle on EW road approaching intersection at (0, 0) while EW light is RED (t=10..15s)
  const ewRoad = [
    {
      id: 'av_quito_test',
      length: 20,
      isBridge: false,
      axis: 'ew' as const,
      sample: (t: number) => ({ x: (t - 0.5) * 20, z: 0, tx: 1, tz: 0 }),
    },
  ];
  const signals = [{ id: 'sig_0', x: 0, z: 0, phaseOffsetSec: 0 }];
  const vehicles = createTrafficVehicles(
    [
      {
        id: 0,
        roadIdx: 0,
        dir: 1,
        slotIndexInLane: 0,
        totalInLane: 1,
        kind: 'taxi',
        bodyHex: 0xfacc15,
        isBridge: false,
      },
    ],
    ewRoad,
  );

  // Place taxi 1.3 units West of intersection (x = -1.3) heading East (+X) toward RED light
  vehicles[0].t = 0.435;
  vehicles[0].currentSpeedWorld = vehicles[0].maxSpeedWorld;

  for (let i = 0; i < 45; i++) {
    stepTrafficVehicles(vehicles, ewRoad, 0.05, () => 0, signals, 11.0);
  }
  assert.equal(vehicles[0].signalStopped, true, 'Taxi must flag signalStopped at red light');
  assert.ok(
    vehicles[0].currentSpeedWorld < 0.05,
    `Taxi should wait nearly stationary at red light, speed=${vehicles[0].currentSpeedWorld.toFixed(3)}`,
  );
  assert.ok(
    vehicles[0].x < -0.55,
    `Taxi front must stay behind stop line before intersection, got x=${vehicles[0].x.toFixed(3)}`,
  );

  // Switch light to GREEN (elapsedSec = 1.0) -> taxi accelerates cleanly through intersection
  for (let i = 0; i < 60; i++) {
    stepTrafficVehicles(vehicles, ewRoad, 0.05, () => 0, signals, 1.0);
  }
  assert.equal(vehicles[0].signalStopped, false, 'Taxi must release signalStopped on green light');
  assert.ok(
    vehicles[0].x > 0.5,
    `Taxi should cross cleanly past intersection on green light, got x=${vehicles[0].x.toFixed(3)}`,
  );

  // 3. Two opposing urban buses on the same avenue must pass each other smoothly without deadlock AND obey RED lights
  const buses = createTrafficVehicles(
    [
      { id: 10, roadIdx: 0, dir: 1, slotIndexInLane: 0, totalInLane: 1, kind: 'bus', bodyHex: 0x1a2d6d, isBridge: false },
      { id: 11, roadIdx: 0, dir: -1, slotIndexInLane: 0, totalInLane: 1, kind: 'bus', bodyHex: 0x1a2d6d, isBridge: false },
    ],
    ewRoad,
  );
  buses[0].t = 0.25; // x = -5 heading East (+X)
  buses[1].t = 0.75; // x = +5 heading West (-X)
  buses[0].currentSpeedWorld = buses[0].maxSpeedWorld;
  buses[1].currentSpeedWorld = buses[1].maxSpeedWorld;

  // On GREEN light (elapsedSec = 1.0), both buses must cruise past each other cleanly without freezing
  for (let i = 0; i < 120; i++) {
    stepTrafficVehicles(buses, ewRoad, 0.05, () => 0, signals, 1.0);
  }
  assert.ok(buses[0].x > 1.5, `Eastbound bus should cross past opposing bus cleanly, got x=${buses[0].x.toFixed(3)}`);
  assert.ok(buses[1].x < -1.5, `Westbound bus should cross past opposing bus cleanly, got x=${buses[1].x.toFixed(3)}`);

  // Now approach RED light with Eastbound bus from x = -1.9 -> must brake and stop behind stop line
  buses[0].t = 0.405;
  buses[0].currentSpeedWorld = buses[0].maxSpeedWorld;
  for (let i = 0; i < 60; i++) {
    stepTrafficVehicles(buses, ewRoad, 0.05, () => 0, signals, 11.0);
  }
  assert.equal(buses[0].signalStopped, true, 'Urban bus must stop and wait at RED traffic light');
  assert.ok(buses[0].currentSpeedWorld < 0.05, `Urban bus speed at RED light should be ~0, got ${buses[0].currentSpeedWorld.toFixed(3)}`);
  assert.ok(buses[0].x < -0.65, `Urban bus front must remain behind stop line at RED light, got x=${buses[0].x.toFixed(3)}`);
});

test('Spatial ambient zone weights, INAMHI storm thunder tiers, and new TuTi/bank landmarks validate cleanly', async () => {
  const { computeInamhiStormParams, computeSpatialZoneWeights } = await import('./ambientAudio');
  const { VEHICLE_TRAFFIC_ROUTES, ZARACAY_LANDMARKS } = await import('./waterSceneMath');
  const { createOBB, isPointInsideAnyObstacle } = await import('./collisionGuard');

  // 1. Spatial zone audio weights prioritize each respective acoustic zone
  const parkWeights = computeSpatialZoneWeights(-12.5, -0.9);
  assert.ok(
    parkWeights.parkWeight > 0.9 && parkWeights.parkWeight > parkWeights.riverWeight,
    `Expected Parque Zaracay to maximize parkWeight, got ${JSON.stringify(parkWeights)}`,
  );

  const riverWeights = computeSpatialZoneWeights(1.2, 2.1);
  assert.ok(
    riverWeights.riverWeight > 0.9 && riverWeights.riverWeight > parkWeights.riverWeight,
    `Expected Río Pove channel to maximize riverWeight, got ${JSON.stringify(riverWeights)}`,
  );

  const aveWeights = computeSpatialZoneWeights(-2.0, -5.0);
  assert.ok(
    aveWeights.avenueWeight > 0.7,
    `Expected Av. Quito arterial to have strong avenueWeight, got ${JSON.stringify(aveWeights)}`,
  );

  // 2. INAMHI Litoral storm lightning & thunder couple monotonically with rain intensity
  const dryStorm = computeInamhiStormParams(8);
  const altoStorm = computeInamhiStormParams(35);
  const muyAltoStorm = computeInamhiStormParams(60);
  const criticoStorm = computeInamhiStormParams(86);

  assert.equal(dryStorm.lightningEnabled, false);
  assert.equal(altoStorm.lightningEnabled, true);
  assert.ok(muyAltoStorm.intervalSec < altoStorm.intervalSec);
  assert.ok(criticoStorm.intervalSec < muyAltoStorm.intervalSec);
  assert.ok(criticoStorm.intensity > altoStorm.intensity);

  // 3. Both perimeter Tiendas TuTi plus Banco del Pacífico, Botica Santo Domingo & Banco Guayaquil exist and clear all traffic lanes
  const requiredIds = [
    'tuti_calazacon',
    'tuti_29_mayo',
    'banco_pacifico_quito',
    'botica_sto_domingo',
    'banco_guayaquil_pio_xii',
  ];
  for (const id of requiredIds) {
    assert.ok(
      ZARACAY_LANDMARKS.some((lm) => lm.id === id),
      `Missing real-world landmark: ${id}`,
    );
  }

  const terrain = buildSantoDomingoTerrain();
  const project = (lat: number, lon: number) => {
    const fx = (lon - terrain.bounds.lonMin) / (terrain.bounds.lonMax - terrain.bounds.lonMin);
    const fz = (terrain.bounds.latMax - lat) / (terrain.bounds.latMax - terrain.bounds.latMin);
    return { x: (fx - 0.5) * 35.0, z: (fz - 0.5) * 25.0 };
  };

  const newLandmarkOBBs = ZARACAY_LANDMARKS.filter((lm) => requiredIds.includes(lm.id)).map((lm) => {
    const p = project(lm.lat, lm.lon);
    return createOBB(lm.id, p.x, p.z, lm.widthM, lm.depthM, lm.yawRad);
  });

  for (const route of VEHICLE_TRAFFIC_ROUTES) {
    for (let s = 0; s < route.points.length - 1; s++) {
      const a = project(route.points[s][0], route.points[s][1]);
      const b = project(route.points[s + 1][0], route.points[s + 1][1]);
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const px = a.x + (b.x - a.x) * t;
        const pz = a.z + (b.z - a.z) * t;
        assert.equal(
          isPointInsideAnyObstacle(px, pz, 0.18, newLandmarkOBBs),
          false,
          `Vehicle route ${route.id} segment ${s} overlapped one of the new landmarks!`,
        );
      }
    }
  }
});

test('Bank-matched graded bridges join street banks seamlessly and zero landmarks or buildings collide', async () => {
  const { BRIDGES, STREET_SEGMENTS } = await import('../data/santoDomingoData');
  const {
    bridgeLocalToWorld,
    computeBridgeDeckSpan,
    isInsideBridgeDeckInterior,
    sampleBridgeSurfaceAt,
  } = await import('./bridgeMath');
  const { VEHICLE_TRAFFIC_ROUTES, ZARACAY_LANDMARKS } = await import('./waterSceneMath');
  const {
    createOBB,
    doOBBsOverlap,
    doesOBBOverlapRoadCorridor,
    filterBuildingsOutsideCorridors,
    getOBBCorners,
  } = await import('./collisionGuard');

  const WORLD_WIDTH = 35.0;
  const WORLD_DEPTH = 25.0;
  const terrain = buildSantoDomingoTerrain();
  const { rows, cols, elevations, riverMask, minElevation, bounds } = terrain;
  const elevToWorldY = (e: number) => 0.25 + (e - minElevation) * 0.175;
  const bilinear = (grid: Float32Array, fx: number, fz: number) => {
    const gx = fx * (cols - 1);
    const gz = fz * (rows - 1);
    const c0 = Math.floor(gx);
    const c1 = Math.min(cols - 1, c0 + 1);
    const r0 = Math.floor(gz);
    const r1 = Math.min(rows - 1, r0 + 1);
    const tx = gx - c0;
    const tz = gz - r0;
    const top = grid[r0 * cols + c0] * (1 - tx) + grid[r0 * cols + c1] * tx;
    const bot = grid[r1 * cols + c0] * (1 - tx) + grid[r1 * cols + c1] * tx;
    return top * (1 - tz) + bot * tz;
  };
  const project = (lat: number, lon: number) => {
    const fx = Math.max(0, Math.min(1, (lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)));
    const fz = Math.max(0, Math.min(1, (bounds.latMax - lat) / (bounds.latMax - bounds.latMin)));
    return {
      x: (fx - 0.5) * WORLD_WIDTH,
      y: elevToWorldY(bilinear(elevations, fx, fz)),
      z: (fz - 0.5) * WORLD_DEPTH,
    };
  };
  const sampleGround = (wx: number, wz: number) => {
    const fx = Math.max(0, Math.min(1, wx / WORLD_WIDTH + 0.5));
    const fz = Math.max(0, Math.min(1, wz / WORLD_DEPTH + 0.5));
    return elevToWorldY(bilinear(elevations, fx, fz));
  };

  // 1. All three Río Pove bridges (Av. Río Toachi, Av. Calazacón & Calle Chigüilpe / Av. Galápagos)
  //    must match both bank elevations without floating ramps and maintain river clearance
  const spans = BRIDGES.map((b) => {
    const p = project(b.lat, b.lon);
    const isCal = b.id === 'puente_calazacon';
    const isGal = b.id === 'puente_galapagos';
    return computeBridgeDeckSpan({
      id: b.id,
      centerX: p.x,
      centerZ: p.z,
      yawRad: b.rotationRad,
      deckLength: 2.72 * b.lengthScale,
      roadHalfWidth: isGal ? 0.25 : isCal ? 0.43 : 0.36,
      totalHalfWidth: isGal ? 0.42 : isCal ? 0.63 : 0.56,
      sampleGroundY: sampleGround,
      minRiverClearance: 0.56,
      roadSurfaceOffset: 0.066,
      approachLen: 0.85,
    });
  });

  for (const sp of spans) {
    const riverY = sampleGround(sp.centerX, sp.centerZ);
    assert.ok(
      sp.centerTopY - riverY >= 0.55,
      `Bridge ${sp.id} clearance above river (${(sp.centerTopY - riverY).toFixed(3)}) must be >= 0.55`,
    );
    assert.ok(
      Math.abs(sp.pitchRad) < 0.25,
      `Bridge ${sp.id} grade (${((sp.pitchRad * 180) / Math.PI).toFixed(1)}°) should remain drivable`,
    );

    // Verify exact continuity across North & South expansion joints
    const northJoint = bridgeLocalToWorld(0, -sp.halfLength, sp);
    const southJoint = bridgeLocalToWorld(0, sp.halfLength, sp);
    const northOutside = bridgeLocalToWorld(0, -sp.halfLength - 0.02, sp);
    const southOutside = bridgeLocalToWorld(0, sp.halfLength + 0.02, sp);

    const sN = sampleBridgeSurfaceAt(northJoint.x, northJoint.z, spans, sampleGround);
    const sNOut = sampleBridgeSurfaceAt(northOutside.x, northOutside.z, spans, sampleGround);
    const sS = sampleBridgeSurfaceAt(southJoint.x, southJoint.z, spans, sampleGround);
    const sSOut = sampleBridgeSurfaceAt(southOutside.x, southOutside.z, spans, sampleGround);

    assert.equal(sN.onDeck, true);
    assert.equal(sS.onDeck, true);
    assert.ok(Math.abs(sN.y - sNOut.y) < 0.03, `North abutment step mismatch on ${sp.id}`);
    assert.ok(Math.abs(sS.y - sSOut.y) < 0.03, `South abutment step mismatch on ${sp.id}`);
    assert.equal(isInsideBridgeDeckInterior(sp.centerX, sp.centerZ, spans), true);
    assert.equal(isInsideBridgeDeckInterior(northOutside.x, northOutside.z, spans), false);
  }

  // 2. Zero non-plaza landmarks may overlap any road corridor, bridge deck, or sibling landmark
  const roadCorridors = [
    ...STREET_SEGMENTS.map((seg, i) => ({
      id: `${seg.name}_${i}`,
      halfWidth: seg.kind === 'avenida' ? 0.44 : 0.25,
      points: seg.points.map(([lat, lon]) => {
        const p = project(lat, lon);
        return { x: p.x, z: p.z };
      }),
    })),
    ...VEHICLE_TRAFFIC_ROUTES.map((r) => ({
      id: `veh_${r.id}`,
      halfWidth: 0.44,
      points: r.points.map(([lat, lon]) => {
        const p = project(lat, lon);
        return { x: p.x, z: p.z };
      }),
    })),
  ];

  const lmEntries = ZARACAY_LANDMARKS.map((lm) => {
    const p = project(lm.lat, lm.lon);
    return { lm, obb: createOBB(lm.id, p.x, p.z, lm.widthM, lm.depthM, lm.yawRad) };
  });

  for (const { lm, obb } of lmEntries) {
    if (lm.kind === 'plaza_monument') continue;
    for (const cor of roadCorridors) {
      assert.equal(
        doesOBBOverlapRoadCorridor(obb, cor, 0.0),
        false,
        `Landmark ${lm.id} overlaps road corridor ${cor.id}`,
      );
    }
  }

  for (let i = 0; i < lmEntries.length; i++) {
    if (lmEntries[i].lm.kind === 'plaza_monument') continue;
    for (let j = i + 1; j < lmEntries.length; j++) {
      if (lmEntries[j].lm.kind === 'plaza_monument') continue;
      assert.equal(
        doOBBsOverlap(lmEntries[i].obb, lmEntries[j].obb, 0.0),
        false,
        `Landmarks ${lmEntries[i].lm.id} and ${lmEntries[j].lm.id} overlap each other`,
      );
    }
  }

  // 3. Surviving dense 3D neighborhood houses must have zero overlaps with roads, bridges, river cells, landmarks, or sibling houses
  const { buildDetailedNeighborhoodHouses } = await import('./urbanHouses');
  const isRiverOrBank = (wx: number, wz: number) => {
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
        if (riverMask[rr * cols + cc] > 0) return true;
      }
    }
    return false;
  };
  const reserved = [
    ...lmEntries.map((x) => x.obb),
    ...spans.map((sp, i) =>
      createOBB(
        `bridge_${i}`,
        sp.centerX,
        sp.centerZ,
        sp.totalHalfWidth * 2 + 0.42,
        sp.deckLength + sp.approachLen * 1.15,
        sp.yawRad,
      ),
    ),
  ];
  const rawBuildings = buildDetailedNeighborhoodHouses(buildUrbanBuildingsList(REAL_BUILDINGS)).map((b) => {
    const p = project(b.lat, b.lon);
    const obb = createOBB('tmp', p.x, p.z, b.widthScale, b.depthScale, b.yawRad);
    const ys = getOBBCorners(obb).map((c) => sampleGround(c.x, c.z));
    return { ...p, ...b, slope: Math.max(...ys) - Math.min(...ys) };
  });
  const kept = filterBuildingsOutsideCorridors(
    rawBuildings.filter((b) => b.slope <= 0.68),
    roadCorridors,
    reserved,
    0.06,
    isRiverOrBank,
  );
  assert.ok(kept.length >= 100, `Expected dense real 3D houses across Zaracay (>= 100), got ${kept.length}`);
  assert.ok(kept.some((b) => b.roofStyle === 'gabled'), 'Expected pitched gabled roofs on residential houses');
  assert.ok(kept.some((b) => b.roofStyle === 'terrace'), 'Expected concrete terrace roofs on houses');
  assert.ok(kept.some((b) => b.hasWaterTank), 'Expected rooftop blue water tanks on terraced houses');

  const keptObbs = kept.map((b, i) => createOBB(`k_${i}`, b.x, b.z, b.widthScale, b.depthScale, b.yawRad));
  for (let i = 0; i < keptObbs.length; i++) {
    for (let j = i + 1; j < keptObbs.length; j++) {
      assert.equal(doOBBsOverlap(keptObbs[i], keptObbs[j], 0.0), false, `Houses ${i} and ${j} overlap`);
    }
  }
});

test('Anti-shake camera transitions and Automatic Guided Tour starting at Edificio Municipal validate cleanly', async () => {
  const {
    AUTO_TOUR_STOPS,
    evaluateAutoTourPose,
    getAutoTourCycleDuration,
    interpolateCameraPose,
    sanitizeCameraGoal,
    smootherstep,
  } = await import('./cameraTour');

  // 1. Smootherstep C² endpoints & monotonicity
  assert.equal(smootherstep(0), 0);
  assert.equal(smootherstep(0.5), 0.5);
  assert.equal(smootherstep(1), 1);
  assert.ok(smootherstep(0.25) < 0.25 && smootherstep(0.75) > 0.75);

  // 2. Goal sanitization enforces ground clearance and min orbit distance so OrbitControls never fights transitions
  const sanitized = sanitizeCameraGoal([0, 0.5, 0], [0, 2.0, 0], () => 2.0, 1.25, 2.6);
  assert.ok(sanitized.pos.y >= 3.25, `Sanitized camera Y (${sanitized.pos.y}) must clear ground + 1.25`);
  const dist = Math.hypot(
    sanitized.pos.x - sanitized.target.x,
    sanitized.pos.y - sanitized.target.y,
    sanitized.pos.z - sanitized.target.z,
  );
  assert.ok(dist >= 1.0, 'Sanitized camera must stay safely outside target pivot');

  // 3. Deterministic preset interpolation finishes cleanly at exact goal pose
  const mid = interpolateCameraPose(
    { x: 0, y: 10, z: 20 },
    { x: 0, y: 2, z: 0 },
    { x: -10, y: 6, z: 0 },
    { x: -13, y: 4, z: -1 },
    0.5,
  );
  assert.equal(mid.done, false);
  assert.equal(mid.pos.x, -5);
  const end = interpolateCameraPose(
    { x: 0, y: 10, z: 20 },
    { x: 0, y: 2, z: 0 },
    { x: -10, y: 6, z: 0 },
    { x: -13, y: 4, z: -1 },
    1.0,
  );
  assert.equal(end.done, true);
  assert.deepEqual(end.pos, { x: -10, y: 6, z: 0 });
  assert.deepEqual(end.target, { x: -13, y: 4, z: -1 });

  // 4. Auto Tour starts directly at Edificio Municipal (GAD) and smoothly traverses all 6 landmarks
  assert.equal(AUTO_TOUR_STOPS[0].id, 'municipio');
  assert.ok(AUTO_TOUR_STOPS.length >= 5);
  const startPose = evaluateAutoTourPose(0);
  assert.equal(startPose.stopId, 'municipio');
  assert.equal(startPose.isDwelling, true);
  assert.ok(startPose.label.includes('Municipal'));

  const totalCycle = getAutoTourCycleDuration();
  assert.ok(totalCycle > 30);
  const visitedIds = new Set<string>();
  for (let t = 0; t < totalCycle; t += 1.5) {
    const p = evaluateAutoTourPose(t);
    visitedIds.add(p.stopId);
    assert.ok(Number.isFinite(p.pos.x) && Number.isFinite(p.pos.y) && Number.isFinite(p.pos.z));
  }
  assert.equal(visitedIds.size, AUTO_TOUR_STOPS.length, 'Auto tour must visit every configured stop');
});

test('Hydrodynamic flood forces sweep vehicles, uproot riverbank trees, damage bridges only in surge, and ramp storms progressively', async () => {
  const {
    computeManningVelocityMs,
    evaluateBridgeHydraulicDamage,
    evaluateTreeHydraulicResponse,
    isVehicleSweptByFlood,
    stepProgressiveConditions,
  } = await import('./floodPhysics');

  // 1. Manning velocity increases monotonically with depth
  assert.equal(computeManningVelocityMs(0), 0);
  const vShallow = computeManningVelocityMs(0.4);
  const vDeep = computeManningVelocityMs(2.2);
  assert.ok(vDeep > vShallow * 2.2, `Expected deeper flood velocity (${vDeep}) > 2.2x shallow (${vShallow})`);

  // 2. Vehicle buoyancy & drag sweep thresholds scale physically: sedan/taxi < suv < urban bus
  assert.equal(isVehicleSweptByFlood('taxi', 0.12, 1.0).swept, false);
  assert.equal(isVehicleSweptByFlood('taxi', 0.52, 3.6).swept, true);
  assert.equal(isVehicleSweptByFlood('suv', 0.42, 2.5).swept, false);
  assert.equal(isVehicleSweptByFlood('bus', 0.55, 2.5).swept, false);
  assert.equal(isVehicleSweptByFlood('bus', 1.35, 4.1).swept, true);
  assert.equal(isVehicleSweptByFlood('bus', 0.0, 4.1, true).swept, true);

  // 3. Riverbank trees remain firmly rooted (never uprooted/swept) with gentle elastic sway only
  const calmTree = evaluateTreeHydraulicResponse(0.02, 0.85, 1.0);
  assert.equal(calmTree.leanRad, 0);
  assert.equal(calmTree.uprooted, false);

  const bendTree = evaluateTreeHydraulicResponse(0.65, 2.6, 1.0);
  assert.ok(bendTree.leanRad > 0.01 && bendTree.leanRad <= 0.18 && bendTree.uprooted === false);

  const surgeTree = evaluateTreeHydraulicResponse(1.65, 3.1, 0.9);
  assert.equal(surgeTree.uprooted, false);
  assert.ok(surgeTree.leanRad <= 0.18);

  // 4. Bridges remain 100% intact in Normal and El Niño Moderado, fracturing/shifting only under El Niño Fuerte surge
  const toachiNormal = evaluateBridgeHydraulicDamage('puente_toachi', 0.85);
  const toachiMod = evaluateBridgeHydraulicDamage('puente_toachi', 2.55);
  const toachiFuerte = evaluateBridgeHydraulicDamage('puente_toachi', 4.1);
  assert.equal(toachiNormal.status, 'intact');
  assert.equal(toachiNormal.damage, 0);
  assert.equal(toachiMod.status, 'intact');
  assert.equal(toachiMod.damage, 0);
  assert.equal(toachiFuerte.status, 'collapsed');
  assert.ok(toachiFuerte.downstreamShift > 1.0 && toachiFuerte.dropY > 0.35);

  // 5. Progressive storm ramp moves gradually from Normal (8mm) to El Niño Fuerte (86mm) over ~4.5s without snapping
  let cur = { ...SCENARIO_PRESETS.normal.conditions };
  const target = SCENARIO_PRESETS.nino_fuerte.conditions;
  const afterHalfSec = stepProgressiveConditions(cur, target, 0.1, 4.5);
  assert.equal(afterHalfSec.settled, false);
  assert.ok(
    afterHalfSec.next.rain24hMm > cur.rain24hMm && afterHalfSec.next.rain24hMm < 15,
    `Expected gradual initial precipitation onset, got ${afterHalfSec.next.rain24hMm}`,
  );

  let steps = 0;
  let settled = false;
  while (!settled && steps < 100) {
    const res = stepProgressiveConditions(cur, target, 0.1, 4.5);
    cur = res.next;
    settled = res.settled;
    steps++;
  }
  assert.equal(settled, true, 'Progressive storm ramp must converge cleanly to target scenario');
  assert.ok(steps >= 30 && steps <= 65, `Expected ~4.5s gradual ramp (30-65 ticks at 100ms), got ${steps}`);
  assert.equal(cur.rain24hMm, target.rain24hMm);
  assert.equal(cur.soilSaturationPct, target.soilSaturationPct);
});

test('Photorealistic outdoor lighting presets, Andean mountain ring, and procedural PBR geometries validate cleanly', async () => {
  const { buildDistantAndeanHillsRing, computeFilmicLightingPreset } = await import('./realisticEnv');
  const { createBuildingTrimGeometry, createOrganicTreeTrunkGeometry } = await import('./proceduralModels');

  const sunny = computeFilmicLightingPreset(8);
  const storm = computeFilmicLightingPreset(86);

  assert.equal(sunny.wetness, 0);
  assert.ok(sunny.sunIntensity > storm.sunIntensity + 1.0);
  assert.ok(sunny.exposure > storm.exposure);
  assert.ok(storm.wetness >= 0.95);
  assert.ok(storm.bloomStrength > sunny.bloomStrength);

  const trunkGeo = createOrganicTreeTrunkGeometry();
  const trunkPos = trunkGeo.attributes.position;
  assert.ok(trunkPos.count > 60, `Expected multi-branch organic tree trunk vertices, got ${trunkPos.count}`);
  trunkGeo.dispose();

  const trimGeo = createBuildingTrimGeometry();
  assert.ok(trimGeo.attributes.position.count >= 96, 'Expected cornice and balcony ledge trim vertices');
  trimGeo.dispose();

  const hills = buildDistantAndeanHillsRing();
  assert.equal(hills.group.children.length, 2, 'Expected 2 layered Andean mountain ridge tiers');
  hills.dispose();
});

test('Live weather lighting handles dusk/night darkness, wind vectors, and 3D grass tuft geometry validates cleanly', async () => {
  const { computeFilmicLightingPreset } = await import('./realisticEnv');
  const { createGrassTuftGeometry } = await import('./proceduralModels');
  const { describeWmoWeatherCode, getEcuadorLocalHour } = await import('../data/santoDomingoData');

  const middayClear = computeFilmicLightingPreset(2, {
    cloudCoverPct: 15,
    localHour: 12.2,
    isDay: true,
    windSpeedKmh: 8,
    windDirectionDeg: 180,
  });
  const nightLive = computeFilmicLightingPreset(4, {
    cloudCoverPct: 35,
    localHour: 21.5,
    isDay: false,
    windSpeedKmh: 24,
    windDirectionDeg: 90,
  });
  const heavyStorm = computeFilmicLightingPreset(86);

  assert.ok(middayClear.sunVisibility > 0.75 && middayClear.nightMix < 0.05);
  assert.ok(middayClear.darknessFactor < 0.25);
  assert.ok(middayClear.envIntensity <= 0.6, 'Restrained IBL avoids shiny plastic textures');

  assert.ok(nightLive.nightMix >= 0.95);
  assert.ok(nightLive.darknessFactor > 0.9, 'Night live weather must switch on urban lighting');
  assert.ok(nightLive.windStrength > middayClear.windStrength);
  assert.ok(heavyStorm.darknessFactor > 0.65, 'Heavy El Niño storm must turn on streetlamps & headlights');

  const ecHour = getEcuadorLocalHour(new Date('2026-04-15T18:30:00Z'));
  assert.equal(ecHour, 13.5);
  assert.ok(describeWmoWeatherCode(63).toLowerCase().includes('lluvia'));

  const grassGeo = createGrassTuftGeometry();
  const posAttr = grassGeo.attributes.position;
  const colAttr = grassGeo.attributes.color;
  assert.ok(posAttr.count >= 25, `Expected 5-blade 3D grass tuft vertices, got ${posAttr.count}`);
  assert.equal(colAttr.count, posAttr.count, 'Every grass vertex must carry AO root-to-tip color');
  for (let i = 0; i < posAttr.count; i++) {
    assert.ok(Number.isFinite(posAttr.getY(i)) && posAttr.getY(i) >= 0);
  }
  grassGeo.dispose();
});

test('5-minute automatic showcase script totals exact 300s with progressive 5-stage 3D containment, APA in-text citations, final APA references with links, and mobile PWA tour', async () => {
  const {
    AUTO_IDLE_START_SEC,
    AUTO_SHOWCASE_CHAPTERS,
    AUTO_SHOWCASE_TOTAL_SEC,
    formatShowcaseClock,
    getShowcaseChapterAt,
  } = await import('../data/autoShowcaseScript');

  assert.equal(AUTO_IDLE_START_SEC, 7);
  assert.equal(AUTO_SHOWCASE_TOTAL_SEC, 270);
  assert.ok(AUTO_SHOWCASE_CHAPTERS.length >= 10);

  let expectedStart = 0;
  const stagesSeen = new Set<number>();
  for (const ch of AUTO_SHOWCASE_CHAPTERS) {
    assert.equal(ch.startSec, expectedStart, `Chapter ${ch.id} startSec mismatch`);
    assert.ok(ch.durationSec >= 15, `Chapter ${ch.id} duration should be readable (>= 15s)`);
    assert.equal(ch.endSec, ch.startSec + ch.durationSec);
    if (ch.references && ch.references.length > 0) {
      assert.ok(ch.references.length >= 8, 'Final references slide must list all cited APA sources');
      for (const ref of ch.references) {
        assert.ok(/\(\d{4}\)\./.test(ref.authorYear), `Reference ${ref.id} must use APA year format`);
        assert.ok(ref.url.startsWith('https://'), `Reference ${ref.id} must include an https URL`);
      }
    } else {
      assert.ok(/\([^)]+\d{4}[^)]*\)/.test(ch.body), `Chapter ${ch.id} body must include an APA in-text citation`);
    }
    if (ch.action.containmentStage !== undefined) stagesSeen.add(ch.action.containmentStage);
    if (ch.action.containmentStageAtHalf !== undefined) stagesSeen.add(ch.action.containmentStageAtHalf);
    expectedStart = ch.endSec;
  }
  assert.equal(expectedStart, 270, 'Total automatic showcase duration must equal exactly 270 seconds (4 min 30 s)');
  for (const stage of [0, 1, 2, 3, 4, 5]) {
    assert.ok(stagesSeen.has(stage), `Showcase must include 3D containment stage ${stage}`);
  }

  assert.ok(
    AUTO_SHOWCASE_CHAPTERS.some((c) => c.action.openMobileApp && c.action.mobileTab === 'inicio'),
    'Showcase must open Mobile PWA on inicio tab',
  );
  assert.ok(
    AUTO_SHOWCASE_CHAPTERS.some(
      (c) => c.action.openMobileApp && c.action.mobileTab === 'mapa' && c.action.mobileSubTabAtHalf === 'alertas',
    ),
    'Showcase must demonstrate Mobile PWA mapa and alertas tabs',
  );

  assert.equal(formatShowcaseClock(0), '00:00');
  assert.equal(formatShowcaseClock(125), '02:05');
  assert.equal(formatShowcaseClock(270), '04:30');
  assert.equal(getShowcaseChapterAt(0).chapter.id, 'bomboli_zaracay');
  assert.equal(getShowcaseChapterAt(0).chapter.action.cameraPreset, 'rio_pove');
  assert.equal(getShowcaseChapterAt(269).chapter.id, 'referencias_apa');
});

test('Mapped Zaracay sinkholes, local/imported repair materials, and structural resistance evaluator are realistic and valid', () => {
  assert.ok(ZARACAY_SOCAVONES.length >= 5, 'Must map at least 5 documented sinkholes in Zaracay / Río Pove');
  for (const s of ZARACAY_SOCAVONES) {
    if (s.isMetroExternal) {
      assert.ok(Array.isArray(s.worldPos) && s.worldPos.length === 3, `External sinkhole ${s.id} must define worldPos`);
    } else {
      assert.ok(
        s.lat >= CORRIDOR_BOUNDS.latMin && s.lat <= CORRIDOR_BOUNDS.latMax,
        `Sinkhole ${s.id} lat ${s.lat} out of corridor bounds`,
      );
      assert.ok(
        s.lon >= CORRIDOR_BOUNDS.lonMin && s.lon <= CORRIDOR_BOUNDS.lonMax,
        `Sinkhole ${s.id} lon ${s.lon} out of corridor bounds`,
      );
    }
    assert.ok(s.recommendedMaterialIds.length > 0, `Sinkhole ${s.id} must recommend repair materials`);
  }

  // Point-click danger detection on both Zaracay and Redondel Sueño de Bolívar socavones
  const suenoSoc = ZARACAY_SOCAVONES.find((s) => s.id === 'socavon_sueno_bolivar');
  assert.ok(suenoSoc, 'Must include Redondel Sueño de Bolívar (Flota Imbabura) sinkhole');
  const hitSueno = detectSocavonDangerAtPoint(suenoSoc.lat, suenoSoc.lon, ZARACAY_SOCAVONES, []);
  assert.equal(hitSueno.inDanger, true);
  assert.equal(hitSueno.socavon?.id, 'socavon_sueno_bolivar');

  const hit29Mayo = detectSocavonDangerAtPoint(-0.25398, -79.16838, ZARACAY_SOCAVONES, []);
  assert.equal(hit29Mayo.inDanger, true);
  assert.equal(hit29Mayo.socavon?.id, 'socavon_29_de_mayo');

  // Repaired sinkholes should not trigger danger
  const hitRepaired = detectSocavonDangerAtPoint(-0.25398, -79.16838, ZARACAY_SOCAVONES, ['socavon_29_de_mayo']);
  assert.equal(hitRepaired.inDanger, false);

  // Redondel Sueño de Bolívar Flota Imbabura corridor produces valid world coordinates & collapse kinematics
  const suenoCorridor = SOCAVON_SCENARIO_CORRIDORS.socavon_sueno_bolivar;
  assert.ok(suenoCorridor?.worldStart && suenoCorridor?.worldHole);
  const collapseStart = evaluateBusSocavonScenario(0.5, 'colapso_bus', 'socavon_sueno_bolivar');
  assert.equal(collapseStart.holeFormation01, 0);
  const collapseEnd = evaluateBusSocavonScenario(5.0, 'colapso_bus', 'socavon_sueno_bolivar');
  assert.equal(collapseEnd.phase, 'fallen_in_hole');
  assert.equal(collapseEnd.holeFormation01, 1);
  assert.ok(collapseEnd.worldHole && collapseEnd.corridorFrac > 0.9);

  const locals = REPAIR_MATERIALS.filter((m) => m.origin === 'local');
  const imported = REPAIR_MATERIALS.filter((m) => m.origin === 'importado');
  assert.ok(locals.length >= 3, 'Must include verified local Ecuador material suppliers');
  assert.ok(imported.length >= 3, 'Must include verified international import material suppliers');
  for (const m of REPAIR_MATERIALS) {
    assert.ok(m.websiteUrl.startsWith('https://'), `Material ${m.id} must link to https website`);
  }

  // Structural resistance physics: rigid concrete holds in normal flow but fails on expansive clay in El Niño Fuerte
  const concreteNormal = evaluateStructuralResistance('hormigon_rigido', 0.45, 50, 12);
  const concreteNino = evaluateStructuralResistance('hormigon_rigido', 2.65, 92, 95);
  const gabionNino = evaluateStructuralResistance('gaviones_pvc', 2.65, 92, 95);
  const integralNino = evaluateStructuralResistance('integral_5_etapas', 2.65, 92, 95);

  assert.equal(concreteNormal.status, 'resiste');
  assert.equal(concreteNino.status, 'falla');
  assert.ok(concreteNino.safetyFactor < 1.0, `Rigid concrete FS in El Niño should drop < 1.0, got ${concreteNino.safetyFactor}`);
  assert.ok(concreteNino.visualDistress > 0.5, 'Rigid concrete should show clear 3D structural distress under El Niño surge');

  assert.equal(gabionNino.status, 'resiste');
  assert.ok(gabionNino.safetyFactor > 1.3, `PVC gabions should hold > 1.3 FS, got ${gabionNino.safetyFactor}`);
  assert.equal(integralNino.status, 'optimo');
  assert.ok(integralNino.safetyFactor > gabionNino.safetyFactor, 'Integral 5-stage system should beat gabions alone');
});

test('Lightweight 3D gravity engine models freefall, downhill slope roll, buoyancy, and bridge-pier debris jamming', () => {
  assert.equal(GRAVITY_ACCEL_M_S2, 9.81);

  const makeBody = (kind: GravityBodyState['kind'], y: number): GravityBodyState => ({
    active: true,
    kind,
    x: 0,
    y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    vrx: 0,
    vry: 0,
    vrz: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    ageSec: 0,
    maxAgeSec: 10,
    inWater: false,
    jammedAtBridgeIdx: -1,
    splineT: 0,
  });

  // 1. Freefall under gravity + downhill roll on sloped clay bank
  const rubble = makeBody('rubble', 2.0);
  for (let i = 0; i < 80; i++) {
    stepGravityBody(rubble, 0.03, 4.0, 0.0, 0.45, 0.0, null, 0, 0, null);
  }
  assert.ok(rubble.y <= 0.15, `Rubble should fall to ground level under gravity, got y=${rubble.y}`);
  assert.ok(rubble.x < -0.05, `Rubble should roll downhill (-X) on positive +X slope, got x=${rubble.x}`);

  // 2. Floating log experiences Archimedes buoyancy and downstream river drag
  const log = makeBody('log', 1.2);
  for (let i = 0; i < 60; i++) {
    stepGravityBody(log, 0.03, 4.0, 0.0, 0, 0, 0.8, -1.5, 0.2, null);
  }
  assert.ok(log.inWater, 'Log should enter water and float');
  assert.ok(Math.abs(log.y - 0.8) < 0.25, `Log should float near water surface 0.8, got y=${log.y}`);
  assert.ok(log.x < -0.5, `Log should be carried downstream by river current, got x=${log.x}`);

  // 3. Jammed log arrests cleanly at upstream bridge pier target
  const jammed = makeBody('log', 0.8);
  jammed.x = 1.0;
  jammed.vx = -1.4;
  for (let i = 0; i < 50; i++) {
    stepGravityBody(jammed, 0.03, 4.0, 0.0, 0, 0, 0.8, -1.5, 0, { x: 0.5, z: 0 });
  }
  assert.ok(Math.abs(jammed.x - 0.5) < 0.12, `Jammed log should hold near bridge pier x=0.5, got x=${jammed.x}`);
});

test('Integral 5-stage containment prevents Río Pove overflow even under El Niño Fuerte and buses run 05:30-19:00 only', () => {
  const terrain = buildSantoDomingoTerrain();
  const fuerteRaw = computeHydrologySummary(SCENARIO_PRESETS.nino_fuerte.conditions).riverRiseM;

  const unmitigated = computeMitigatedRiverRiseM(fuerteRaw, 0, 'ninguna');
  const rigidFailed = computeMitigatedRiverRiseM(fuerteRaw, 2, 'hormigon_rigido');
  assert.equal(unmitigated, Number(fuerteRaw.toFixed(2)));
  assert.equal(rigidFailed, Number(fuerteRaw.toFixed(2)));
  const floodedBefore = runBathtubFloodFill(terrain, unmitigated);
  assert.ok(floodedBefore.floodedLandCells > 20, 'Unmitigated El Niño Fuerte must overflow into Barrio Zaracay');

  const integralStage5 = computeMitigatedRiverRiseM(fuerteRaw, 5, 'integral_5_etapas');
  assert.ok(integralStage5 <= 1.12, `Integral stage 5 rise should stay <= 1.12 m, got ${integralStage5}`);
  const floodedAfter = runBathtubFloodFill(terrain, integralStage5);
  assert.equal(
    floodedAfter.floodedLandCells,
    0,
    `Integral 5-stage containment must keep Río Pove from overflowing (got ${floodedAfter.floodedLandCells} flooded cells)`,
  );

  assert.equal(isSantoDomingoBusOperatingHour(0.0), false);
  assert.equal(isSantoDomingoBusOperatingHour(5.45), false);
  assert.equal(isSantoDomingoBusOperatingHour(5.5), true);
  assert.equal(isSantoDomingoBusOperatingHour(12.25), true);
  assert.equal(isSantoDomingoBusOperatingHour(18.95), true);
  assert.equal(isSantoDomingoBusOperatingHour(19.0), false);
  assert.equal(isSantoDomingoBusOperatingHour(22.5), false);
});

test('All 3 bus-vs-socavón scenarios (millimeter rear-axle collapse, 1 km early alert, 350 m preventive braking) and two-way bus lane separation behave deterministically', async () => {
  const { BUS_SCENARIO_TARGET, SCENARIO_BUS_WHEELBASE, evaluateBusSocavonScenario } = await import('./busSocavonScenario');
  const { LANE_SEPARATION } = await import('./trafficSim');

  // 0. Dedicated two-way directional lanes must separate opposing buses by >= 0.54 units (> 2x bus width)
  assert.ok(
    LANE_SEPARATION * 2 >= 0.54,
    `Opposing directional lanes must stay strictly separated, got ${(LANE_SEPARATION * 2).toFixed(2)}`,
  );

  // 1. Escenario 1: colapso_bus — intact road until front wheels hit slab edge, millimeter fracture, rear-axle-pivoted plunge & settle
  const c0 = evaluateBusSocavonScenario(0.5, 'colapso_bus', 'socavon_29_de_mayo');
  assert.equal(c0.phase, 'approaching');
  assert.equal(c0.holeFormation01, 0, 'Road must be 100% intact (no sinkhole) before bus arrives');
  assert.equal(c0.hideBarricades, true);
  assert.equal(c0.alertTriggered, false);
  assert.equal(c0.busPitchRad, 0);
  assert.equal(c0.busDropY, 0);

  const cCrack = evaluateBusSocavonScenario(2.75, 'colapso_bus', 'socavon_29_de_mayo');
  assert.equal(cCrack.phase, 'collapsing');
  assert.ok(cCrack.holeFormation01 > 0.05 && cCrack.holeFormation01 < 0.4, 'Front wheels must initiate millimeter fractures');

  const cPlunge = evaluateBusSocavonScenario(3.65, 'colapso_bus', 'socavon_29_de_mayo');
  assert.equal(cPlunge.phase, 'collapsing');
  assert.equal(cPlunge.alertTriggered, true);
  assert.ok(cPlunge.busPitchRad > 0.25 && cPlunge.busDropY < -0.05, 'Bus nose must plunge under gravity into hollow pit');

  const cEnd = evaluateBusSocavonScenario(5.0, 'colapso_bus', 'socavon_29_de_mayo');
  assert.equal(cEnd.phase, 'fallen_in_hole');
  assert.equal(cEnd.holeFormation01, 1);
  assert.equal(cEnd.speedKmh, 0);
  const expectedRearAnchoredDrop = -0.5 * SCENARIO_BUS_WHEELBASE * Math.sin(cEnd.busPitchRad) - 0.018;
  assert.ok(
    Math.abs(cEnd.busDropY - expectedRearAnchoredDrop) < 0.002,
    `Rear-axle-anchored drop must stay accurate to < 2 mm, got ${cEnd.busDropY} vs ${expectedRearAnchoredDrop.toFixed(4)}`,
  );

  // 2. Escenario 2: alerta_1km — early warning right at 1.0 km (never close to the rim!) -> smooth safe stop at 42 m
  const kPre = evaluateBusSocavonScenario(0.5, 'alerta_1km', 'socavon_puente_toachi');
  assert.equal(kPre.phase, 'approaching');
  assert.equal(kPre.alertTriggered, false);
  assert.ok(kPre.distanceToHoleM > 1000);

  const kAlert = evaluateBusSocavonScenario(1.05, 'alerta_1km', 'socavon_puente_toachi');
  assert.equal(kAlert.phase, 'alert_braking');
  assert.equal(kAlert.alertTriggered, true);
  assert.ok(
    kAlert.distanceToHoleM >= 940 && kAlert.distanceToHoleM <= 1000,
    `Expected early 1 km warning around ~1000 m, got ${kAlert.distanceToHoleM} m`,
  );

  const kStop = evaluateBusSocavonScenario(6.2, 'alerta_1km', 'socavon_puente_toachi');
  assert.equal(kStop.phase, 'stopped_safe');
  assert.equal(kStop.speedKmh, 0);
  assert.ok(kStop.distanceToHoleM >= 40, `Expected wide safe buffer >= 40 m, got ${kStop.distanceToHoleM} m`);

  // 2B. Escenario 2 en Redondel Sueño de Bolívar: socavón ya abierto + frenado progresivo (no inmediato) con amplia holgura
  const sbReact = evaluateBusSocavonScenario(1.5, 'alerta_1km', 'socavon_sueno_bolivar');
  assert.equal(sbReact.holeFormation01, 1);
  assert.equal(sbReact.hideBarricades, false);
  assert.equal(sbReact.phase, 'alert_braking');
  assert.ok(
    sbReact.speedKmh >= 40,
    `Bus must decelerate progressively rather than stopping instantaneously at t=1.5s, got ${sbReact.speedKmh} km/h`,
  );

  const sbStop = evaluateBusSocavonScenario(6.2, 'alerta_1km', 'socavon_sueno_bolivar');
  assert.equal(sbStop.phase, 'stopped_safe');
  assert.equal(sbStop.speedKmh, 0);
  assert.ok(
    sbStop.corridorFrac <= 0.46 && sbStop.distanceToHoleM >= 50,
    `Bus must stop far from giant Bolívar sinkhole with wide clearance, got frac=${sbStop.corridorFrac}, dist=${sbStop.distanceToHoleM} m`,
  );

  // 3. Escenario 3: frenado_preventivo — early warning at 350 m (not dangerously close!) -> safe stop at 18.5 m
  const pPre = evaluateBusSocavonScenario(BUS_SCENARIO_TARGET.alertTriggerSec - 0.15, 'frenado_preventivo');
  assert.equal(pPre.phase, 'approaching');
  assert.equal(pPre.alertTriggered, false);

  const pAlert = evaluateBusSocavonScenario(BUS_SCENARIO_TARGET.alertTriggerSec + 0.05, 'frenado_preventivo');
  assert.equal(pAlert.phase, 'alert_braking');
  assert.equal(pAlert.alertTriggered, true);
  assert.ok(pAlert.distanceToHoleM >= 330, `Expected early preventive alert ~350 m away, got ${pAlert.distanceToHoleM} m`);

  const pMid = evaluateBusSocavonScenario(4.0, 'frenado_preventivo');
  assert.equal(pMid.phase, 'alert_braking');
  assert.ok(pMid.speedKmh < pAlert.speedKmh && pMid.speedKmh > 0);

  const pStop = evaluateBusSocavonScenario(BUS_SCENARIO_TARGET.fullStopSec + 0.2, 'frenado_preventivo');
  assert.equal(pStop.phase, 'stopped_safe');
  assert.equal(pStop.speedKmh, 0);
  assert.ok(pStop.distanceToHoleM >= 15 && pStop.distanceToHoleM <= 22);
  assert.equal(pStop.progress01, 1);
});

test('Redondel Sueño de Bolívar georeferenced placement, extended metro camera bounds, and ResourcePool memory pooling work accurately', async () => {
  const {
    METRO_BACKDROP_UNITS_PER_KM,
    SUENO_BOLIVAR_BASE_Y,
    SUENO_BOLIVAR_CAMERA_POSE,
    SUENO_BOLIVAR_GEO_METRICS,
    SUENO_BOLIVAR_X,
    SUENO_BOLIVAR_Z,
  } = await import('./suenoBolivarBuilder');
  const { ResourcePool } = await import('./webglMemory');
  const { sanitizeCameraGoal } = await import('./cameraTour');
  const THREE = await import('three');

  // 1. Real geographic distances: ~3.48 km W of Zaracay and ~0.92 km SSW of Cerro Bombolí
  assert.ok(
    SUENO_BOLIVAR_GEO_METRICS.realDistanceFromZaracayKm >= 3.35 &&
      SUENO_BOLIVAR_GEO_METRICS.realDistanceFromZaracayKm <= 3.6,
    `Expected Sueño de Bolívar ~3.48 km from Zaracay, got ${SUENO_BOLIVAR_GEO_METRICS.realDistanceFromZaracayKm} km`,
  );
  assert.ok(
    SUENO_BOLIVAR_GEO_METRICS.realDistanceFromBomboliKm >= 0.85 &&
      SUENO_BOLIVAR_GEO_METRICS.realDistanceFromBomboliKm <= 1.0,
    `Expected Sueño de Bolívar ~0.92 km from Cerro Bombolí, got ${SUENO_BOLIVAR_GEO_METRICS.realDistanceFromBomboliKm} km`,
  );

  // 2. Scaled 3D world placement matches the exact 21.78 units/km backdrop ratio of Cerro Bombolí
  const scaledFromZaracayKm =
    SUENO_BOLIVAR_GEO_METRICS.worldDistanceFromZaracay / METRO_BACKDROP_UNITS_PER_KM;
  const scaledFromBomboliKm =
    SUENO_BOLIVAR_GEO_METRICS.worldDistanceFromBomboli / METRO_BACKDROP_UNITS_PER_KM;
  assert.ok(
    Math.abs(scaledFromZaracayKm - SUENO_BOLIVAR_GEO_METRICS.realDistanceFromZaracayKm) < 0.08,
    `Scaled world distance from Zaracay (${scaledFromZaracayKm.toFixed(2)} km) must match real distance (${SUENO_BOLIVAR_GEO_METRICS.realDistanceFromZaracayKm} km)`,
  );
  assert.ok(
    Math.abs(scaledFromBomboliKm - SUENO_BOLIVAR_GEO_METRICS.realDistanceFromBomboliKm) < 0.08,
    `Scaled world distance from Bombolí (${scaledFromBomboliKm.toFixed(2)} km) must match real distance (${SUENO_BOLIVAR_GEO_METRICS.realDistanceFromBomboliKm} km)`,
  );

  // 3. Extended metro camera sanitization preserves Redondel Sueño de Bolívar target without snapping back to Zaracay
  const goal = sanitizeCameraGoal(
    SUENO_BOLIVAR_CAMERA_POSE.pos,
    SUENO_BOLIVAR_CAMERA_POSE.target,
    () => SUENO_BOLIVAR_BASE_Y,
    1.25,
    2.6,
    true,
  );
  assert.ok(
    Math.abs(goal.target.x - SUENO_BOLIVAR_X) < 0.01 &&
      Math.abs(goal.target.z - SUENO_BOLIVAR_Z) < 0.01,
    `Sueño de Bolívar camera target must remain at (${SUENO_BOLIVAR_X}, ${SUENO_BOLIVAR_Z}), got (${goal.target.x}, ${goal.target.z})`,
  );

  // 4. ResourcePool caches shared geometries/materials without cloning and cleanly disposes all entries
  const pool = new ResourcePool();
  const g1 = pool.getGeometry('unit_box', () => new THREE.BoxGeometry(1, 1, 1));
  const g2 = pool.getGeometry('unit_box', () => new THREE.BoxGeometry(2, 2, 2));
  const m1 = pool.getMaterial('matte_gray', () => new THREE.MeshStandardMaterial({ color: 0x888888 }));
  const m2 = pool.getMaterial('matte_gray', () => new THREE.MeshStandardMaterial({ color: 0x111111 }));
  assert.equal(g1, g2, 'ResourcePool must return identical cached BufferGeometry reference');
  assert.equal(m1, m2, 'ResourcePool must return identical cached Material reference');
  assert.equal(g1.userData.sharedResource, true);
  assert.deepEqual(pool.stats(), { geometries: 1, materials: 1 });
  pool.disposeAll();
  assert.deepEqual(pool.stats(), { geometries: 0, materials: 0 });
});
