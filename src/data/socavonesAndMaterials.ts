export type SocavonSeverity = 'critico' | 'alto' | 'medio';
export type MaterialOrigin = 'local' | 'importado';
export type StructuralTestId =
  | 'ninguna'
  | 'hormigon_rigido'
  | 'gaviones_pvc'
  | 'integral_5_etapas';

export interface SocavonRecord {
  id: string;
  name: string;
  street: string;
  lat: number;
  lon: number;
  severity: SocavonSeverity;
  depthM: number;
  diameterM: number;
  cause: string;
  source: string;
  recommendedMaterialIds: string[];
  /** True when located in the extended Santo Domingo metro context outside CORRIDOR_BOUNDS (e.g., Redondel Sueño de Bolívar) */
  isMetroExternal?: boolean;
  /** Optional explicit 3D world anchor [x, y, z] for extended metro landmarks */
  worldPos?: [number, number, number];
}

export interface SocavonPointDanger {
  inDanger: boolean;
  socavon: SocavonRecord | null;
  distanceM: number;
}

/**
 * Evaluates whether a clicked GPS coordinate (or 3D map point) sits inside or immediately
 * beside an active (unrepaired) sinkhole (socavón), classifying it as DANGER (PELIGRO).
 */
export function detectSocavonDangerAtPoint(
  lat: number,
  lon: number,
  socavones: SocavonRecord[],
  repairedIds: string[],
  defaultRadiusM = 38,
): SocavonPointDanger {
  const repairedSet = new Set(repairedIds);
  const cosLat = Math.cos((lat * Math.PI) / 180);
  let nearestSoc: SocavonRecord | null = null;
  let nearestDistM = Infinity;

  for (const soc of socavones) {
    if (repairedSet.has(soc.id)) continue;
    const dx = (lon - soc.lon) * 111_320 * cosLat;
    const dz = (lat - soc.lat) * 111_320;
    const distM = Math.hypot(dx, dz);
    const effectiveRadiusM = Math.max(defaultRadiusM, soc.diameterM * 3.0);
    if (distM <= effectiveRadiusM && distM < nearestDistM) {
      nearestDistM = distM;
      nearestSoc = soc;
    }
  }

  return {
    inDanger: nearestSoc !== null,
    socavon: nearestSoc,
    distanceM: nearestSoc ? Math.round(nearestDistM) : Infinity,
  };
}

export interface RepairMaterialItem {
  id: string;
  name: string;
  origin: MaterialOrigin;
  country: string;
  supplier: string;
  websiteUrl: string;
  websiteLabel: string;
  unitCostLabel: string;
  leadTimeLabel: string;
  useCase: string;
  specSummary: string;
}

export interface StructuralTestSpec {
  id: StructuralTestId;
  shortLabel: string;
  title: string;
  materialSummary: string;
  drainageType: string;
  costPerMeterUsd: number;
  defaultContainmentStage: 0 | 2 | 5;
}

export interface StructuralEvaluationResult {
  structureId: StructuralTestId;
  safetyFactor: number;
  hydrostaticKpa: number;
  scourDepthM: number;
  effectiveRiseM: number;
  status: 'optimo' | 'resiste' | 'fisurado' | 'falla';
  statusLabel: string;
  summary: string;
  /** 0..1 visual distress factor used by the 3D rigid-concrete wall to render cracks & tilt */
  visualDistress: number;
}

/**
 * Documented sinkholes (socavones) & bank-scour zones mapped inside Barrio Zaracay
 * and the Río Pove urban corridor in Santo Domingo de los Tsáchilas.
 * Coordinates are calibrated to CORRIDOR_BOUNDS, BRIDGES, and STREET_SEGMENTS.
 */
export const ZARACAY_SOCAVONES: SocavonRecord[] = [
  {
    id: 'socavon_sueno_bolivar',
    name: 'Redondel Sueño de Bolívar · Flota Imbabura',
    street: 'Av. Abraham Calazacón / Redondel Sueño de Bolívar',
    lat: -0.25352,
    lon: -79.19665,
    severity: 'critico',
    depthM: 6.5,
    diameterM: 12.0,
    cause:
      'Caso real (Flota Imbabura Disco 34 · placa IAA-2586): colapso súbito del colector pluvial profundo bajo la calzada junto al Redondel Sueño de Bolívar tras lluvias intensas.',
    source: 'Caso real Santo Domingo / Punto de Noticia / RTU',
    recommendedMaterialIds: ['tensar_interax', 'ideal_gaviones', 'holcim_hormigon', 'maccaferri_geotextil'],
    isMetroExternal: true,
    worldPos: [-65.65, 0.696, -0.73],
  },
  {
    id: 'socavon_puente_toachi',
    name: 'Acceso Sur Puente Av. Río Toachi',
    street: 'Av. Río Toachi (junto al estribo sur del Río Pove)',
    lat: -0.25578,
    lon: -79.16505,
    severity: 'critico',
    depthM: 3.4,
    diameterM: 4.8,
    cause: 'Socavación hidráulica en estribo sur y rotura de colector pluvial en crecidas del Río Pove.',
    source: 'EPMAPA-SD / reportes Zaracay TV',
    recommendedMaterialIds: ['ideal_gaviones', 'holcim_hormigon', 'geobrugg_tecco'],
  },
  {
    id: 'socavon_galapagos_ribera',
    name: 'Descarga Ribera Sur · Av. Galápagos',
    street: 'Av. Galápagos y margen sur Río Pove',
    lat: -0.25586,
    lon: -79.16652,
    severity: 'critico',
    depthM: 3.8,
    diameterM: 5.4,
    cause: 'Erosión lateral en talud de arcilla expansiva y arrastre de finos en descarga sin cabezal.',
    source: 'SNGR / GAD Santo Domingo',
    recommendedMaterialIds: ['maccaferri_geotextil', 'ideal_gaviones', 'huesker_stabilenka'],
  },
  {
    id: 'socavon_29_de_mayo',
    name: 'Av. 29 de Mayo y Av. de los Tsáchilas',
    street: 'Intersección Av. 29 de Mayo (entorno Parque Zaracay)',
    lat: -0.25398,
    lon: -79.16838,
    severity: 'alto',
    depthM: 2.2,
    diameterM: 3.6,
    cause: 'Colapso de pozo y colector antiguo de hormigón bajo tránsito vehicular intenso.',
    source: 'EPMAPA-SD / El Comercio',
    recommendedMaterialIds: ['holcim_hormigon', 'sika_mortero', 'tensar_interax'],
  },
  {
    id: 'socavon_3_de_julio',
    name: 'Peatonal 3 de Julio y Calle Tulcán',
    street: 'Peatonal 3 de Julio (calzada y alcantarillado)',
    lat: -0.25454,
    lon: -79.16958,
    severity: 'alto',
    depthM: 1.9,
    diameterM: 3.2,
    cause: 'Hundimiento de calzada por filtración subterránea y tubería pluvial obsoleta.',
    source: 'Reportes ciudadanos / Zaracay TV',
    recommendedMaterialIds: ['sika_mortero', 'holcim_hormigon', 'tensar_interax'],
  },
  {
    id: 'socavon_calazacon_puente',
    name: 'Acceso Sur Puente Av. Calazacón',
    street: 'Av. Abraham Calazacón y cruce Río Pove',
    lat: -0.25412,
    lon: -79.1611,
    severity: 'medio',
    depthM: 2.6,
    diameterM: 4.0,
    cause: 'Socavación regresiva al pie del talud por estrechamiento hidráulico del puente.',
    source: 'Inspección vial GAD Santo Domingo',
    recommendedMaterialIds: ['maccaferri_geotextil', 'huesker_stabilenka', 'geobrugg_tecco'],
  },
  {
    id: 'socavon_valencia_colector',
    name: 'Colector Av. Luis A. Valencia',
    street: 'Av. Luis A. Valencia (Zaracay Sur)',
    lat: -0.25662,
    lon: -79.16552,
    severity: 'alto',
    depthM: 2.4,
    diameterM: 3.5,
    cause: 'Hundimiento por saturación de arcilla y colapso de alcantarilla de descarga al Pove.',
    source: 'EPMAPA-SD / reportes barriales Zaracay',
    recommendedMaterialIds: ['sika_mortero', 'tensar_interax', 'holcim_hormigon'],
  },
];

/**
 * Verified real suppliers (Local Ecuador + International Import) with official websites.
 */
export const REPAIR_MATERIALS: RepairMaterialItem[] = [
  {
    id: 'holcim_hormigon',
    name: "Hormigón hidráulico f'c 280–350 kg/cm²",
    origin: 'local',
    country: 'Ecuador',
    supplier: 'Holcim Ecuador',
    websiteUrl: 'https://www.holcim.com.ec',
    websiteLabel: 'holcim.com.ec',
    unitCostLabel: '$135 – $165 / m³',
    leadTimeLabel: 'Entrega local 24–48 h',
    useCase: 'Cabezales, losas viales y muros con sub-drenaje.',
    specSummary: 'Cemento hidráulico resistente a sulfatos y humedad tropical.',
  },
  {
    id: 'sika_mortero',
    name: 'Mortero estructural SikaGrout e inyección',
    origin: 'local',
    country: 'Ecuador',
    supplier: 'Sika Ecuador',
    websiteUrl: 'https://ecu.sika.com',
    websiteLabel: 'ecu.sika.com',
    unitCostLabel: '$28 – $45 / saco 25 kg',
    leadTimeLabel: 'Stock nacional 24 h',
    useCase: 'Sellado de socavones, colectores y fisuras activas.',
    specSummary: 'Mortero sin retracción y resinas impermeabilizantes de fraguado rápido.',
  },
  {
    id: 'ideal_gaviones',
    name: 'Gaviones triple torsión PVC y Colchón Reno',
    origin: 'local',
    country: 'Ecuador',
    supplier: 'Ideal Alambrec Bekaert',
    websiteUrl: 'https://idealalambrec.somosgrupoag.com',
    websiteLabel: 'idealalambrec.somosgrupoag.com',
    unitCostLabel: '$85 – $120 / m³ instalado',
    leadTimeLabel: 'Entrega local 3–5 días',
    useCase: 'Contención flexible de riberas y pie de talud.',
    specSummary: 'Malla hexagonal galvanizada + recubrimiento PVC anticorrosivo.',
  },
  {
    id: 'maccaferri_geotextil',
    name: 'Gavión ASTM A975 + Geotextil MacTex',
    origin: 'local',
    country: 'Ecuador',
    supplier: 'Maccaferri Ecuador',
    websiteUrl: 'https://www.maccaferri.com',
    websiteLabel: 'maccaferri.com',
    unitCostLabel: '$95 – $135 / m³ + filtro',
    leadTimeLabel: 'Stock regional 4–7 días',
    useCase: 'Filtro anti-arrastre en arcillas expansivas del Río Pove.',
    specSummary: 'Geotextil no tejido 300 g/m² combinado con colchón anti-socavación.',
  },
  {
    id: 'tensar_interax',
    name: 'Geomalla triaxial InterAx',
    origin: 'importado',
    country: 'EE. UU. / Reino Unido',
    supplier: 'Tensar International',
    websiteUrl: 'https://www.tensarcorp.com',
    websiteLabel: 'tensarcorp.com',
    unitCostLabel: '$8 – $14 / m² CIF',
    leadTimeLabel: 'Importación 3–5 semanas',
    useCase: 'Estabilización de bases viales sobre socavones profundos.',
    specSummary: 'Confinamiento triaxial de áridos; reduce espesor de relleno y asentamientos.',
  },
  {
    id: 'huesker_stabilenka',
    name: 'Geotextil alto módulo Stabilenka / SoilTain',
    origin: 'importado',
    country: 'Alemania',
    supplier: 'HUESKER Synthetic',
    websiteUrl: 'https://www.huesker.com',
    websiteLabel: 'huesker.com',
    unitCostLabel: '$16 – $28 / m² CIF',
    leadTimeLabel: 'Importación 4–6 semanas',
    useCase: 'Refuerzo basal en arcillas saturadas y control de socavación.',
    specSummary: 'Alta resistencia a tracción con mínima deformación bajo presión hídrica.',
  },
  {
    id: 'geobrugg_tecco',
    name: 'Malla acero ultra-alta resistencia TECCO',
    origin: 'importado',
    country: 'Suiza',
    supplier: 'Geobrugg',
    websiteUrl: 'https://www.geobrugg.com',
    websiteLabel: 'geobrugg.com',
    unitCostLabel: '$48 – $75 / m² CIF',
    leadTimeLabel: 'Importación 5–7 semanas',
    useCase: 'Estabilización activa de taludes críticos y estribos de puente.',
    specSummary: 'Acero de 1770 N/mm² con recubrimiento anticorrosivo para taludes empinados.',
  },
];

export const STRUCTURAL_TEST_SPECS: StructuralTestSpec[] = [
  {
    id: 'ninguna',
    shortLabel: 'Sin obra',
    title: 'Talud natural de arcilla',
    materialSummary: 'Margen expuesta sin revestimiento ni drenaje.',
    drainageType: 'Sin drenaje',
    costPerMeterUsd: 0,
    defaultContainmentStage: 0,
  },
  {
    id: 'hormigon_rigido',
    shortLabel: 'Hormigón',
    title: 'Muro de hormigón rígido',
    materialSummary: "Muro ciclópeo/armado f'c 280 kg/cm² sobre arcilla.",
    drainageType: 'Impermeable (acumula subpresión)',
    costPerMeterUsd: 980,
    defaultContainmentStage: 0,
  },
  {
    id: 'gaviones_pvc',
    shortLabel: 'Gaviones',
    title: 'Gaviones PVC + Colchón Reno',
    materialSummary: 'Jaulas flexibles ASTM A975 + geotextil filtrante.',
    drainageType: 'Permeable (drena 85% subpresión)',
    costPerMeterUsd: 620,
    defaultContainmentStage: 2,
  },
  {
    id: 'integral_5_etapas',
    shortLabel: 'Integral',
    title: 'Sistema Integral 5 Etapas',
    materialSummary: 'Gaviones + clapetas + parque inundable + SIATA.',
    drainageType: 'Drenaje dual + laminación de crecida',
    costPerMeterUsd: 890,
    defaultContainmentStage: 5,
  },
];

/**
 * Evaluates geotechnical & hydraulic stability along the Río Pove expansive volcanic clay banks.
 * Captures the real failure mode of rigid impermeable concrete walls under high hydrostatic pore
 * pressure & basal scour during El Niño events, compared against permeable PVC gabions.
 */
export function evaluateStructuralResistance(
  structureId: StructuralTestId,
  riverRiseM: number,
  soilSaturationPct: number,
  rain24hMm: number,
): StructuralEvaluationResult {
  const satNorm = Math.max(0.2, Math.min(1, soilSaturationPct / 100));
  const rainFactor = Math.max(0, Math.min(1.3, rain24hMm / 135));
  const baseHydrostaticKpa = Math.max(
    4,
    riverRiseM * 9.81 * 0.85 + satNorm * 14.5 + rainFactor * 6.5,
  );

  if (structureId === 'ninguna') {
    const scourDepthM = Number((0.28 + riverRiseM * 0.56 + rainFactor * 0.35).toFixed(2));
    const fs = Math.max(0.38, Number((1.16 - riverRiseM * 0.28 - satNorm * 0.18).toFixed(2)));
    const status = fs < 0.85 ? 'falla' : fs < 1.05 ? 'fisurado' : 'resiste';
    return {
      structureId,
      safetyFactor: fs,
      hydrostaticKpa: Number(baseHydrostaticKpa.toFixed(1)),
      scourDepthM,
      effectiveRiseM: Number(riverRiseM.toFixed(2)),
      status,
      statusLabel:
        status === 'falla'
          ? 'Socavación activa'
          : status === 'fisurado'
            ? 'Erosión de margen'
            : 'Estable en caudal bajo',
      summary:
        status === 'falla'
          ? 'La arcilla expansiva saturada colapsa y ensancha socavones junto a viviendas y puentes.'
          : 'Sin contención, el pie de talud pierde finos con cada crecida del Río Pove.',
      visualDistress: Math.max(0, Math.min(1, (1.15 - fs) / 0.7)),
    };
  }

  if (structureId === 'hormigon_rigido') {
    // Impermeable concrete traps pore pressure behind the wall & suffers toe scour on volcanic clay
    const trappedHydroKpa = baseHydrostaticKpa * 1.18;
    const scourDepthM = Number((0.18 + riverRiseM * 0.44 + rainFactor * 0.25).toFixed(2));
    const fs = Math.max(
      0.56,
      Number((1.62 - riverRiseM * 0.34 - Math.max(0, satNorm - 0.55) * 0.72).toFixed(2)),
    );
    const status = fs < 0.96 ? 'falla' : fs < 1.2 ? 'fisurado' : 'resiste';
    return {
      structureId,
      safetyFactor: fs,
      hydrostaticKpa: Number(trappedHydroKpa.toFixed(1)),
      scourDepthM,
      effectiveRiseM: Number(riverRiseM.toFixed(2)),
      status,
      statusLabel:
        status === 'falla'
          ? 'Falla por subpresión y descalce'
          : status === 'fisurado'
            ? 'Fisuración y asentamiento'
            : 'Resiste en lluvia normal',
      summary:
        status === 'falla'
          ? 'En El Niño no resiste: la subpresión atrapada y la socavación de base fisuran y vuelcan el muro rígido.'
          : status === 'fisurado'
            ? 'La arcilla expansiva saturada genera empujes diferenciales y grietas en juntas del hormigón.'
            : 'Soporta caudal ordinario, pero carece de flexibilidad ante crecidas extremas en suelo arcilloso.',
      visualDistress: Math.max(0, Math.min(1, (1.28 - fs) / 0.62)),
    };
  }

  if (structureId === 'gaviones_pvc') {
    // Permeable gabions dissipate ~82% of behind-wall pore pressure and Reno mattress arrests toe scour
    const relievedHydroKpa = baseHydrostaticKpa * 0.24;
    const scourDepthM = Number((0.06 + riverRiseM * 0.09).toFixed(2));
    const fs = Math.max(
      1.32,
      Number((2.08 - riverRiseM * 0.21 - Math.max(0, satNorm - 0.7) * 0.22).toFixed(2)),
    );
    return {
      structureId,
      safetyFactor: fs,
      hydrostaticKpa: Number(relievedHydroKpa.toFixed(1)),
      scourDepthM,
      effectiveRiseM: Number((riverRiseM * 0.92).toFixed(2)),
      status: 'resiste',
      statusLabel: 'Resiste sin fracturarse',
      summary:
        'Drena la subpresión a través de la piedra bola y el Colchón Reno impide la socavación del pie de talud.',
      visualDistress: 0,
    };
  }

  // integral_5_etapas: Gaviones + Clapetas + Parque Inundable + SIATA
  const effectiveRiseM = Number((riverRiseM * 0.72).toFixed(2));
  const relievedHydroKpa = baseHydrostaticKpa * 0.16;
  const scourDepthM = Number((0.04 + effectiveRiseM * 0.06).toFixed(2));
  const fs = Math.max(
    1.78,
    Number((2.42 - effectiveRiseM * 0.18 - Math.max(0, satNorm - 0.75) * 0.14).toFixed(2)),
  );
  return {
    structureId,
    safetyFactor: fs,
    hydrostaticKpa: Number(relievedHydroKpa.toFixed(1)),
    scourDepthM,
    effectiveRiseM,
    status: 'optimo',
    statusLabel: 'Protección integral óptima',
    summary:
      'Lamina el pico de crecida en el parque inundable, bloquea reflujos con clapetas y estabiliza ambas márgenes.',
    visualDistress: 0,
  };
}
