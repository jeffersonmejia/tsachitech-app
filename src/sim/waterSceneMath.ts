export interface WaterFlowParams {
  flowSpeed: number;
  waveAmp: number;
  foamIntensity: number;
  floodNorm: number;
}

export interface AtmosphereParams {
  rainIntensity: number; // 0..1
  isSunny: boolean;
  sunVisibility: number; // 0..1
  sunElevationDeg: number;
  cloudDarkness: number; // 0..1
  cloudScale: number;
  turbidity: number;
  rayleigh: number;
  sedimentMix: number; // 0..1 river mud/turbidity
  ambientIntensity: number;
  sunLightIntensity: number;
  fogDensity: number;
}

export interface UrbanBuildingSpec {
  lat: number;
  lon: number;
  widthScale: number;
  depthScale: number;
  floors: number;
  roofHex: number;
  wallHex: number;
  yawRad: number;
  style: 'commercial' | 'residential' | 'modern';
}

export interface LandmarkStructureSpec {
  id: string;
  name: string;
  lat: number;
  lon: number;
  widthM: number;
  depthM: number;
  heightM: number;
  roofHex: number;
  wallHex: number;
  yawRad: number;
  kind:
    | 'pitched'
    | 'courtyard'
    | 'terracotta_wing'
    | 'church'
    | 'banco_pichincha'
    | 'zaracay_commercial'
    | 'municipality'
    | 'plaza_monument'
    | 'tuti_store'
    | 'banco_pacifico'
    | 'botica_sto_domingo'
    | 'banco_guayaquil'
    | 'plaza_artista'
    | 'fybeca_store'
    | 'digital_photo'
    | 'comandato_store'
    | 'plaza_el_colono'
    | 'zaracay_2_plaza'
    | 'supermaxi_store'
    | 'estadio_obando';
}

export interface MovingRouteSpec {
  id: string;
  points: [number, number][]; // [lat, lon]
  closed?: boolean;
  isBridgeCorridor?: boolean;
}

// Iconic architectural buildings & plazas calibrated to real Santo Domingo photography & street grid
export const ZARACAY_LANDMARKS: LandmarkStructureSpec[] = [
  {
    id: 'catedral_ascension',
    name: 'Iglesia Matriz / Ascensión del Señor (Parque Zaracay)',
    lat: -0.25424,
    lon: -79.16964,
    widthM: 0.90,
    depthM: 0.96,
    heightM: 1.15,
    roofHex: 0x9ca3af,
    wallHex: 0xdad6ce,
    yawRad: 0.0,
    kind: 'church',
  },
  {
    id: 'banco_pichincha_zaracay',
    name: 'Edificio Banco Pichincha (Parque Zaracay)',
    lat: -0.25484,
    lon: -79.16964,
    widthM: 0.84,
    depthM: 0.72,
    heightM: 1.24,
    roofHex: 0xe5e7eb,
    wallHex: 0xf8fafc,
    yawRad: 0.0,
    kind: 'banco_pichincha',
  },
  {
    id: 'comercio_norte_iglesia',
    name: 'Galería Comercial Peatonal 3 de Julio',
    lat: -0.25342,
    lon: -79.16964,
    widthM: 0.84,
    depthM: 0.74,
    heightM: 0.88,
    roofHex: 0xb8b2a6,
    wallHex: 0xece5d4,
    yawRad: 0.0,
    kind: 'zaracay_commercial',
  },
  {
    id: 'monumento_zaracay',
    name: 'Parque Zaracay y Monumento a Joaquín Zaracay',
    lat: -0.25449,
    lon: -79.16883,
    widthM: 2.38,
    depthM: 2.52,
    heightM: 0.56,
    roofHex: 0xcbd5e1,
    wallHex: 0xc8c9c7,
    yawRad: 0.0,
    kind: 'plaza_monument',
  },
  {
    id: 'edificio_municipal_sto_domingo',
    name: 'Edificio Municipal de Santo Domingo (GAD Municipal)',
    lat: -0.25443,
    lon: -79.16794,
    widthM: 1.05,
    depthM: 1.84,
    heightM: 1.38,
    roofHex: 0xe5e7eb,
    wallHex: 0xf4f5f7,
    yawRad: 0.0,
    kind: 'municipality',
  },
  {
    id: 'banco_pacifico_quito',
    name: 'Banco del Pacífico (Av. Quito 127)',
    lat: -0.25478,
    lon: -79.16695,
    widthM: 0.82,
    depthM: 0.56,
    heightM: 0.96,
    roofHex: 0x94a3b8,
    wallHex: 0xcbd5e1,
    yawRad: 0.66,
    kind: 'banco_pacifico',
  },
  {
    id: 'botica_sto_domingo',
    name: 'Botica Santo Domingo (Av. Quito × Av. Tsáchilas)',
    lat: -0.25546,
    lon: -79.16876,
    widthM: 0.74,
    depthM: 0.62,
    heightM: 0.9,
    roofHex: 0x64748b,
    wallHex: 0xf8fafc,
    yawRad: 0.04,
    kind: 'botica_sto_domingo',
  },
  {
    id: 'tuti_29_mayo',
    name: 'Supermercado TuTi (Av. 29 de Mayo)',
    lat: -0.25342,
    lon: -79.16885,
    widthM: 0.74,
    depthM: 0.56,
    heightM: 0.5,
    roofHex: 0x0f4c9c,
    wallHex: 0xf1f5f9,
    yawRad: 0.02,
    kind: 'tuti_store',
  },
  {
    id: 'tuti_calazacon',
    name: 'Supermercado TuTi (Av. Abraham Calazacón)',
    lat: -0.25648,
    lon: -79.16142,
    widthM: 0.76,
    depthM: 0.6,
    heightM: 0.48,
    roofHex: 0x0f4c9c,
    wallHex: 0xf1f5f9,
    yawRad: 0.04,
    kind: 'tuti_store',
  },
  {
    id: 'banco_guayaquil_pio_xii',
    name: 'Banco Guayaquil (Redondel Pío XII)',
    lat: -0.25702,
    lon: -79.16582,
    widthM: 0.82,
    depthM: 0.62,
    heightM: 0.72,
    roofHex: 0xd91b7a,
    wallHex: 0xf8fafc,
    yawRad: 0.14,
    kind: 'banco_guayaquil',
  },
  {
    id: 'comercio_av_quito_2',
    name: 'Galería Urbana Av. Quito',
    lat: -0.25338,
    lon: -79.16695,
    widthM: 0.88,
    depthM: 0.62,
    heightM: 0.86,
    roofHex: 0x475569,
    wallHex: 0xd9ddd8,
    yawRad: 0.68,
    kind: 'pitched',
  },
  {
    id: 'supermaxi_av_quito',
    name: 'Supermaxi Santo Domingo (Av. Quito)',
    lat: -0.25252,
    lon: -79.16578,
    widthM: 1.38,
    depthM: 0.92,
    heightM: 0.72,
    roofHex: 0x8b949e,
    wallHex: 0xf1f5f9,
    yawRad: 0.72,
    kind: 'supermaxi_store',
  },
  {
    id: 'pabellon_ferial',
    name: 'Pabellón Cubierto',
    lat: -0.25272,
    lon: -79.16420,
    widthM: 1.04,
    depthM: 0.86,
    heightM: 0.76,
    roofHex: 0x3b423c,
    wallHex: 0xc5c9c3,
    yawRad: 0.72,
    kind: 'pitched',
  },
  {
    id: 'grand_hotel_sto_domingo',
    name: 'Grand Hotel Santo Domingo',
    lat: -0.25426,
    lon: -79.16472,
    widthM: 0.86,
    depthM: 1.18,
    heightM: 1.04,
    roofHex: 0x899694,
    wallHex: 0xdbe0dc,
    yawRad: 0.34,
    kind: 'courtyard',
  },
  {
    id: 'marista_pabellon_sur',
    name: 'U.E. Marista Pío XII Bloque Sur',
    lat: -0.25702,
    lon: -79.16230,
    widthM: 1.24,
    depthM: 0.64,
    heightM: 0.68,
    roofHex: 0x8a4d36,
    wallHex: 0xd9d4c7,
    yawRad: 0.04,
    kind: 'terracotta_wing',
  },
  {
    id: 'marista_pabellon_norte',
    name: 'U.E. Marista Pío XII Bloque Norte',
    lat: -0.25658,
    lon: -79.16218,
    widthM: 1.18,
    depthM: 0.42,
    heightM: 0.62,
    roofHex: 0x91543c,
    wallHex: 0xdcd7ca,
    yawRad: -0.04,
    kind: 'terracotta_wing',
  },
  {
    id: 'mirador_plaza_artista',
    name: 'Mirador Plaza del Artista y Parque Lineal Río Pove',
    lat: -0.25514,
    lon: -79.16736,
    widthM: 0.96,
    depthM: 0.58,
    heightM: 0.72,
    roofHex: 0x334155,
    wallHex: 0x9c786c,
    yawRad: 0.30,
    kind: 'plaza_artista',
  },
  {
    id: 'fybeca_tsachila',
    name: 'Farmacias Fybeca (Av. Quito y Av. de los Tsáchilas)',
    lat: -0.25552,
    lon: -79.16968,
    widthM: 0.74,
    depthM: 0.56,
    heightM: 0.96,
    roofHex: 0x17387a,
    wallHex: 0x17387a,
    yawRad: 0.04,
    kind: 'fybeca_store',
  },
  {
    id: 'digital_photo_tsachilas',
    name: 'Digital Photo Express / Konica (Centro Zaracay)',
    lat: -0.25444,
    lon: -79.16645,
    widthM: 0.74,
    depthM: 0.54,
    heightM: 0.78,
    roofHex: 0x1d32a8,
    wallHex: 0xeef2f6,
    yawRad: 0.66,
    kind: 'digital_photo',
  },
  {
    id: 'comandato_av_quito',
    name: 'Comandato y Moto Power (Av. 29 de Mayo / Av. Quito)',
    lat: -0.25352,
    lon: -79.16768,
    widthM: 0.82,
    depthM: 0.54,
    heightM: 0.88,
    roofHex: 0x15803d,
    wallHex: 0x15803d,
    yawRad: 0.03,
    kind: 'comandato_store',
  },
  {
    id: 'plaza_el_colono',
    name: 'Plaza El Colono y Espacio Artesanal (Río Pove)',
    lat: -0.25538,
    lon: -79.16632,
    widthM: 0.96,
    depthM: 0.54,
    heightM: 0.68,
    roofHex: 0xf1f5f9,
    wallHex: 0xd6cfc2,
    yawRad: 0.28,
    kind: 'plaza_el_colono',
  },
  {
    id: 'cancha_zaracay_2',
    name: 'Espacio Abierto y Cancha Comunitaria Zaracay 2',
    lat: -0.25698,
    lon: -79.16435,
    widthM: 1.04,
    depthM: 0.72,
    heightM: 0.42,
    roofHex: 0x2563eb,
    wallHex: 0xcbd5e1,
    yawRad: 0.04,
    kind: 'zaracay_2_plaza',
  },
  {
    id: 'estadio_obando_pacheco',
    name: 'Estadio Obando y Pacheco',
    lat: -0.25788,
    lon: -79.16375,
    widthM: 1.92,
    depthM: 1.18,
    heightM: 0.36,
    roofHex: 0x2e6f30,
    wallHex: 0xf8fafc,
    yawRad: 0.015,
    kind: 'estadio_obando',
  },
];

// Real sidewalk/plaza pedestrian paths inside Parque Zaracay, Barrio Zaracay & across bridges
export const PEDESTRIAN_WALK_PATHS: MovingRouteSpec[] = [
  {
    id: 'parque_zaracay_paseo_anillo',
    closed: true,
    points: [
      [-0.25431, -79.16859],
      [-0.25429, -79.16888],
      [-0.25467, -79.16888],
      [-0.25469, -79.16859],
    ],
  },
  {
    id: 'parque_zaracay_pergola',
    points: [
      [-0.25449, -79.16895],
      [-0.25449, -79.16908],
      [-0.25449, -79.16918],
    ],
  },
  {
    id: 'parque_zaracay_este_paseo',
    points: [
      [-0.25426, -79.16854],
      [-0.25449, -79.16854],
      [-0.25472, -79.16854],
    ],
  },
  {
    id: 'av_quito_aceras',
    points: [
      [-0.25506, -79.16985],
      [-0.25486, -79.16775],
      [-0.25340, -79.16582],
      [-0.2516, -79.1638],
    ],
  },
  {
    id: 'puente_toachi_peatonal',
    isBridgeCorridor: true,
    points: [
      [-0.25365, -79.16602],
      [-0.254647, -79.165458],
      [-0.25532, -79.16522],
      [-0.255993, -79.164982],
      [-0.2572, -79.16472],
    ],
  },
  {
    id: 'av_29_mayo_peatonal',
    points: [
      [-0.25395, -79.1698],
      [-0.25398, -79.1682],
      [-0.25402, -79.1668],
    ],
  },
  {
    id: 'calle_valencia_pio_xii',
    points: [
      [-0.25695, -79.1651],
      [-0.25645, -79.1642],
      [-0.2562, -79.1626],
      [-0.2567, -79.1618],
    ],
  },
];

// Real Santo Domingo arterial traffic routes (taxis & urban buses aligned with 3D roads)
export const VEHICLE_TRAFFIC_ROUTES: MovingRouteSpec[] = [
  {
    id: 'trafico_av_quito',
    points: [
      [-0.25512, -79.17015],
      [-0.25492, -79.1678],
      [-0.25345, -79.16585],
      [-0.2514, -79.1635],
    ],
  },
  {
    id: 'trafico_rio_toachi',
    isBridgeCorridor: true,
    points: [
      [-0.25248, -79.16732],
      [-0.25365, -79.16602],
      [-0.254647, -79.165458],
      [-0.25532, -79.16522],
      [-0.255993, -79.164982],
      [-0.25725, -79.16472],
      [-0.2581, -79.16462],
    ],
  },
  {
    id: 'trafico_calazacon',
    isBridgeCorridor: true,
    points: [
      [-0.2514, -79.16145],
      [-0.252888, -79.161211],
      [-0.2536, -79.16115],
      [-0.254312, -79.161089],
      [-0.2562, -79.16105],
      [-0.2581, -79.16092],
    ],
  },
  {
    id: 'trafico_tsachilas',
    points: [
      [-0.25145, -79.16842],
      [-0.25405, -79.16838],
      [-0.2565, -79.16825],
    ],
  },
];

/**
 * Distinguishes real urban roof materials (concrete, zinc, terracotta, painted metal)
 * from grass fields, lawns, and tropical tree canopies sampled in raw aerial pixels.
 */
export function isVegetationRoofColor(roofHex: number): boolean {
  const r = (roofHex >> 16) & 0xff;
  const g = (roofHex >> 8) & 0xff;
  const b = roofHex & 0xff;
  const isPureGreenDominant = g > r + 6 && g > b + 6 && r < 145;
  const isOliveGrass = g >= r && g > b + 16 && r < 135;
  return isPureGreenDominant || isOliveGrass;
}

/**
 * Checks whether a point lies inside Zaracay's open green fields, Parque Zaracay ensemble,
 * or river canopy corridor so no stray generic cube clips into landmarks or green pitches.
 */
export function isOpenGreenParkOrPitch(lat: number, lon: number): boolean {
  // Parque Zaracay + Iglesia Matriz + Banco Pichincha + Edificio Municipal ensemble
  if (lat > -0.25515 && lat < -0.25390 && lon > -79.16995 && lon < -79.16758) return true;
  // Open athletic field east of Av. Quito
  if (lat > -0.2535 && lat < -0.2521 && lon > -79.1643 && lon < -79.1626) return true;
  // U.E. Marista Pío XII green soccer field & Estadio Obando y Pacheco southern pitch
  if (lat > -0.25755 && lat < -0.25645 && lon > -79.16345 && lon < -79.16245) return true;
  if (lat > -0.25818 && lat < -0.25745 && lon > -79.1651 && lon < -79.1628) return true;
  // Redondel de la Pío XII roundabout interior
  if (Math.hypot(lat - -0.25742, lon - -79.16532) < 0.00038) return true;
  return false;
}

// Authentic Santo Domingo architectural plaster palette (warm cream, ochre, soft terracotta, mint-stone, concrete)
const WALL_PALETTE = [
  0xeae4d6,
  0xe2d4be,
  0xdfd8cb,
  0xd5dcd7,
  0xe6d0be,
  0xdce2e8,
  0xe8dec9,
  0xd7d4cc,
];

export function buildUrbanBuildingsList(
  rawBuildings: readonly [number, number, number, number, number][],
): UrbanBuildingSpec[] {
  const out: UrbanBuildingSpec[] = [];
  for (let i = 0; i < rawBuildings.length; i++) {
    const [lat, lon, scaleXZ, floors, roofHex] = rawBuildings[i];
    if (isVegetationRoofColor(roofHex)) continue;
    if (isOpenGreenParkOrPitch(lat, lon)) continue;

    // Slight rectangular block proportion & street-grid alignment (west grid vs diagonal Av. Quito)
    const isDiagonalQuito = lon > -79.1682 && lat > -0.2548;
    const isCentroComercial = lon < -79.1662 && lat > -0.2554;
    const baseYaw = isDiagonalQuito ? 0.68 : 0.03;
    const aspectBoost = i % 2 === 0 ? 1.12 : 0.88;
    const depthBoost = i % 2 === 0 ? 0.86 : 1.14;
    const clampedFloors = Math.min(3, Math.max(1, floors));
    const style: UrbanBuildingSpec['style'] =
      clampedFloors >= 3 && (isDiagonalQuito || i % 5 === 0)
        ? 'modern'
        : isCentroComercial || isDiagonalQuito
          ? 'commercial'
          : 'residential';

    out.push({
      lat,
      lon,
      widthScale: 0.33 * scaleXZ * aspectBoost,
      depthScale: 0.33 * scaleXZ * depthBoost,
      floors: clampedFloors,
      roofHex,
      wallHex: WALL_PALETTE[i % WALL_PALETTE.length],
      yawRad: baseYaw + ((i % 5) - 2) * 0.025,
      style,
    });
  }
  return out;
}

/**
 * Couples Río Pove surface wave amplitude, flow particle velocity, and foam intensity
 * directly to the hydrological river stage rise.
 */
export function computeWaterFlowParams(riverRiseM: number): WaterFlowParams {
  const floodNorm = Math.max(0, Math.min(1, (riverRiseM - 0.4) / 3.4));
  return {
    flowSpeed: Number((0.68 + floodNorm * 1.24).toFixed(3)),
    waveAmp: Number((0.46 + floodNorm * 0.72).toFixed(3)),
    foamIntensity: Number((0.24 + floodNorm * 0.62).toFixed(3)),
    floodNorm: Number(floodNorm.toFixed(3)),
  };
}

/**
 * Maps 24h precipitation (mm) to dynamic sky, sun visibility, cloud darkness,
 * falling rain intensity, and Río Pove muddy sediment turbidity.
 */
export function computeAtmosphereParams(rain24hMm: number): AtmosphereParams {
  const rain = Math.max(0, Math.min(140, rain24hMm));
  // Completely dry/sunny when <= 10 mm/24h (Bajo INAMHI / Normal scenario)
  const rainIntensity = rain <= 10 ? 0 : Math.min(1, (rain - 10) / 72);
  const isSunny = rain < 16;
  const sunVisibility = Math.max(0.06, Math.min(1, 1 - Math.max(0, rain - 10) / 40));
  const cloudDarkness = Math.max(0.03, Math.min(0.88, 0.03 + rainIntensity * 0.85));
  const cloudScale = 0.78 + Math.min(0.55, (rain / 80) * 0.55);
  const sedimentMix = Math.max(0.12, Math.min(0.92, 0.12 + rainIntensity * 0.8));

  return {
    rainIntensity: Number(rainIntensity.toFixed(3)),
    isSunny,
    sunVisibility: Number(sunVisibility.toFixed(3)),
    sunElevationDeg: Number((14 - rainIntensity * 6).toFixed(1)),
    cloudDarkness: Number(cloudDarkness.toFixed(3)),
    cloudScale: Number(cloudScale.toFixed(3)),
    turbidity: Number((2.0 + rainIntensity * 8.0).toFixed(2)),
    rayleigh: Number((1.95 - rainIntensity * 1.45).toFixed(2)),
    sedimentMix: Number(sedimentMix.toFixed(3)),
    ambientIntensity: Number((1.05 - rainIntensity * 0.42).toFixed(2)),
    sunLightIntensity: Number((1.7 - rainIntensity * 1.18).toFixed(2)),
    fogDensity: Number((0.0022 + rainIntensity * 0.0042).toFixed(4)),
  };
}

/**
 * Prevents the 3D OrbitControls camera from ever dipping beneath the terrain surface.
 */
export function clampCameraAboveGround(
  posY: number,
  groundY: number,
  minClearance = 1.9,
): number {
  return Math.max(posY, groundY + minClearance);
}

/**
 * Clamps OrbitControls target inside Barrio Zaracay boundaries (or the wider Santo Domingo
 * metro basin including Cerro Bombolí and Redondel Sueño de Bolívar when `extendedMetro` is true)
 * so panning cannot fly under or off-world.
 */
export function clampTargetToCorridor(
  x: number,
  y: number,
  z: number,
  groundY: number,
  extendedMetro = false,
): { x: number; y: number; z: number } {
  if (extendedMetro) {
    return {
      x: Math.max(-94.0, Math.min(24.0, x)),
      y: Math.max(groundY + 0.15, Math.min(groundY + 18.0, y)),
      z: Math.max(-36.0, Math.min(24.0, z)),
    };
  }
  return {
    x: Math.max(-15.5, Math.min(15.5, x)),
    y: Math.max(groundY + 0.15, Math.min(groundY + 6.5, y)),
    z: Math.max(-10.5, Math.min(10.5, z)),
  };
}

/**
 * Packs per-cell hydrological depth, river-channel mask, and normalized velocity
 * into an RGBA byte texture (row 0 = top/north for UV alignment with rotated PlaneGeometry).
 */
export function packWaterDepthTextureData(
  rows: number,
  cols: number,
  depths: Float32Array,
  riverMask: Uint8Array,
  flowSpeed: number,
  target?: Uint8Array,
): Uint8Array {
  const out = target ?? new Uint8Array(rows * cols * 4);
  const velByte = Math.round(Math.max(0.2, Math.min(1, flowSpeed / 2.4)) * 255);
  for (let r = 0; r < rows; r++) {
    // PlaneGeometry rotated -PI/2 has v=1 at north (row 0) and v=0 at south (row rows-1),
    // and DataTexture flipY=false stores row 0 at bottom (v=0) — flip row index for exact 1:1 alignment.
    const texRow = rows - 1 - r;
    for (let c = 0; c < cols; c++) {
      const srcIdx = r * cols + c;
      const dstIdx = (texRow * cols + c) * 4;
      const d = depths[srcIdx];
      const depthByte = Math.round(Math.max(0, Math.min(1, d / 6.0)) * 255);
      out[dstIdx] = depthByte;
      out[dstIdx + 1] = riverMask[srcIdx] === 1 ? 255 : 0;
      out[dstIdx + 2] = velByte;
      out[dstIdx + 3] = 255;
    }
  }
  return out;
}
