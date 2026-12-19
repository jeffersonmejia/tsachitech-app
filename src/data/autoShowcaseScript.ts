import type { CameraPresetId } from '../components/TerrainViewport3D';
import type { MobileAlertSeverity } from './mobileAlertData';
import type { ScenarioId, SimulationConditions } from '../sim/inamhi';
import type { ContainmentStage } from '../sim/poveContainmentBuilder';

export type ShowcaseMobileTab = 'inicio' | 'mapa' | 'alertas' | 'ajustes';

export interface ApaReferenceItem {
  id: string;
  authorYear: string;
  title: string;
  publisher: string;
  url: string;
}

export interface AutoShowcaseAction {
  cameraPreset?: CameraPresetId;
  autoTour?: boolean;
  scenarioId?: Exclude<ScenarioId, 'inamhi_vivo'>;
  customConditions?: Partial<SimulationConditions>;
  openMobileApp?: boolean;
  mobileTab?: ShowcaseMobileTab;
  mobileSubTabAtHalf?: ShowcaseMobileTab;
  mobileSeverity?: MobileAlertSeverity | null;
  ensureRadarOpen?: boolean;
  containmentStage?: ContainmentStage;
  containmentStageAtHalf?: ContainmentStage;
  stepLabel?: string;
  stepLabelAtHalf?: string;
}

export interface AutoShowcaseChapter {
  id: string;
  index: number;
  startSec: number;
  durationSec: number;
  endSec: number;
  kicker: string;
  title: string;
  body: string;
  highlight: string;
  references?: ApaReferenceItem[];
  action: AutoShowcaseAction;
}

/** Idle delay on Cerro Bombolí before launching the 4m30s automatic showcase */
export const AUTO_IDLE_START_SEC = 7;

/** Exact duration of the automated presentation mode: 4 minutes 30 seconds (270 seconds) */
export const AUTO_SHOWCASE_TOTAL_SEC = 270;

/** Full APA 7th edition reference list shown on the closing slide */
export const SHOWCASE_APA_REFERENCES: ApaReferenceItem[] = [
  {
    id: 'siata',
    authorYear: 'Área Metropolitana del Valle de Aburrá. (2024).',
    title: 'Sistema de Alerta Temprana de Medellín y el Valle de Aburrá: Apropiación social del riesgo.',
    publisher: 'SIATA.',
    url: 'https://siata.gov.co/',
  },
  {
    id: 'astm',
    authorYear: 'ASTM International. (2022).',
    title: 'Standard specification for double-twisted hexagonal mesh gabions and revet mattresses (ASTM A975-22).',
    publisher: 'ASTM.',
    url: 'https://www.astm.org/a0975-22.html',
  },
  {
    id: 'copenhagen',
    authorYear: 'City of Copenhagen & HOFOR. (2015).',
    title: 'Cloudburst Management Plan: Socio-economic cost-benefit evaluation.',
    publisher: 'Ramboll.',
    url: 'https://en.klimatilpasning.dk/media/665626/cph_-_cloudburst_management_plan.pdf',
  },
  {
    id: 'epmapa',
    authorYear: 'GAD Municipal de Santo Domingo & EPMAPA-SD. (2024).',
    title: 'Plan de mantenimiento pluvial y drenaje urbano sostenible.',
    publisher: 'GAD Santo Domingo.',
    url: 'https://www.santodomingo.gob.ec/',
  },
  {
    id: 'inamhi',
    authorYear: 'Instituto Nacional de Meteorología e Hidrología. (2024).',
    title: 'Boletín de umbrales de precipitación para la Región Litoral.',
    publisher: 'INAMHI.',
    url: 'https://www.inamhi.gob.ec/',
  },
  {
    id: 'maate',
    authorYear: 'Ministerio del Ambiente, Agua y Transición Ecológica. (2023).',
    title: 'Mapa hidrográfico de la demarcación Esmeraldas: Subcuenca Toachi–Chigüilpe–Pove.',
    publisher: 'MAATE.',
    url: 'https://www.ambiente.gob.ec/',
  },
  {
    id: 'pnud',
    authorYear: 'PNUD & Banco Interamericano de Desarrollo. (2023).',
    title: 'Retorno económico de los sistemas de alerta temprana en América Latina.',
    publisher: 'PNUD.',
    url: 'https://www.undp.org/es/latin-america',
  },
  {
    id: 'pub',
    authorYear: "PUB, Singapore's National Water Agency. (2022).",
    title: 'Active, Beautiful, Clean Waters Design Guidelines: Bishan-Ang Mo Kio Park.',
    publisher: 'PUB.',
    url: 'https://www.pub.gov.sg/Public/Places-of-Interest/ABC-Waters',
  },
  {
    id: 'rijks',
    authorYear: 'Rijkswaterstaat. (2019).',
    title: 'Room for the River: Safer river areas in the Netherlands.',
    publisher: 'Ministry of Infrastructure.',
    url: 'https://www.rijkswaterstaat.nl/en/water/water-safety/room-for-the-river',
  },
  {
    id: 'sngr',
    authorYear: 'Secretaría Nacional de Gestión de Riesgos. (2024).',
    title: 'Protocolo comunitario e informe de situación ante lluvias intensas en Santo Domingo.',
    publisher: 'SNGR.',
    url: 'https://www.gestionderiesgos.gob.ec/',
  },
];

interface RawChapterDef {
  id: string;
  durationSec: number;
  kicker: string;
  title: string;
  body: string;
  highlight: string;
  references?: ApaReferenceItem[];
  action: AutoShowcaseAction;
}

const RAW_CHAPTERS: RawChapterDef[] = [
  {
    id: 'bomboli_zaracay',
    durationSec: 20,
    kicker: 'Río Pove · Barrio Zaracay',
    title: 'Río Pove: del pronóstico a la mitigación temprana',
    body: 'Iniciamos sobre el cauce urbano del Río Pove en Barrio Zaracay. El pronóstico pluvial oficial ya existe (INAMHI, 2024); esta propuesta lo convierte en obras de contención, reparación de socavones y rutas seguras.',
    highlight: 'Río Pove · Barrio Zaracay · De alerta pasiva a mitigación temprana',
    action: {
      scenarioId: 'normal',
      cameraPreset: 'rio_pove',
      autoTour: false,
      openMobileApp: false,
      ensureRadarOpen: true,
      containmentStage: 0,
    },
  },
  {
    id: 'hidrografia_pove',
    durationSec: 22,
    kicker: 'Hidrografía del Río Pove',
    title: 'Conexión urbana hacia el Chigüilpe y Esmeraldas',
    body: 'El Río Pove cruza el centro urbano de este a oeste, confluye en el Río Chigüilpe y drena a la macrocuenca del Río Esmeraldas (MAATE, 2023). Al estrecharse puentes y alcantarillas, el caudal se represa sobre las riberas.',
    highlight: 'Río Pove → Río Chigüilpe → Macrocuenca del Río Esmeraldas',
    action: {
      cameraPreset: 'cenital',
      autoTour: false,
      customConditions: {
        rain24hMm: 14,
        soilSaturationPct: 48,
        culvertBlockagePct: 14,
        upstreamInflowPct: 16,
      },
      openMobileApp: false,
      ensureRadarOpen: true,
      containmentStage: 0,
    },
  },
  {
    id: 'nino_moderado',
    durationSec: 22,
    kicker: 'El Niño Moderado',
    title: 'Suelo saturado y ductos obstruidos',
    body: 'Con 46 mm en 24 h y ductos al 35% de sedimentos, el suelo arcilloso pierde absorción y el cauce sube +1.7 m (GAD Santo Domingo & EPMAPA-SD, 2024). El radar traza rutas peatonales secas sin cruzar puentes.',
    highlight: '46 mm/24 h · Saturación 78% · Obstrucción ductos 35%',
    action: {
      scenarioId: 'nino_moderado',
      cameraPreset: 'puente',
      autoTour: false,
      openMobileApp: false,
      ensureRadarOpen: true,
      containmentStage: 0,
    },
  },
  {
    id: 'nino_fuerte',
    durationSec: 22,
    kicker: 'El Niño Fuerte',
    title: 'Impacto crítico sin obras de contención',
    body: 'Lluvias sobre 70 mm y alcantarillas tapadas al 55% elevan el Pove casi +3 m, socavan estribos e invaden viviendas ribereñas (SNGR, 2024). A continuación ensamblamos en 3D la contención adaptada al suelo local.',
    highlight: '86 mm/24 h · Crecida +2.9 m sin obra · Riesgo en estribos',
    action: {
      scenarioId: 'nino_fuerte',
      cameraPreset: 'panoramica',
      autoTour: false,
      openMobileApp: false,
      ensureRadarOpen: true,
      containmentStage: 0,
    },
  },
  {
    id: 'materiales_contencion',
    durationSec: 30,
    kicker: 'Obra 3D · Pasos 1 y 2',
    title: 'Geotextil, colchón Reno y gaviones PVC',
    body: 'En arcillas expansivas el hormigón rígido se agrieta; en cambio, geotextil no tejido, colchón Reno y gaviones de malla triple torsión PVC con piedra bola local drenan presión hidrostática y se adaptan al talud (ASTM International, 2022).',
    highlight: 'Gavión PVC: $80–$115/m³ · Hormigón ciclópeo: $130–$175/m³',
    action: {
      cameraPreset: 'contencion',
      autoTour: false,
      customConditions: {
        rain24hMm: 34,
        soilSaturationPct: 70,
        culvertBlockagePct: 24,
        upstreamInflowPct: 24,
      },
      openMobileApp: false,
      ensureRadarOpen: true,
      containmentStage: 1,
      containmentStageAtHalf: 2,
      stepLabel: 'Obra 3D · Paso 1 de 5 · Geotextil y colchón Reno',
      stepLabelAtHalf: 'Obra 3D · Paso 2 de 5 · Muros de gaviones PVC',
    },
  },
  {
    id: 'desagues_municipio',
    durationSec: 23,
    kicker: 'Obra 3D · Paso 3',
    title: 'Clapetas antirretorno y drenaje permeable',
    body: 'Instalamos compuertas tipo clapeta en descargas pluviales para impedir reflujo, rejillas autolimpiantes y zanjas con adoquín permeable (GAD Santo Domingo & EPMAPA-SD, 2024). Limpiar ductos al 8% abate el pico de crecida.',
    highlight: 'Clapetas + ductos al 8% reducen la crecida hasta 0.65 m',
    action: {
      cameraPreset: 'desague',
      autoTour: false,
      customConditions: {
        rain24hMm: 44,
        soilSaturationPct: 68,
        culvertBlockagePct: 8,
        upstreamInflowPct: 24,
      },
      openMobileApp: false,
      ensureRadarOpen: true,
      containmentStage: 3,
      stepLabel: 'Obra 3D · Paso 3 de 5 · Clapetas y zanjas permeables',
    },
  },
  {
    id: 'referentes_europa_asia',
    durationSec: 23,
    kicker: 'Obra 3D · Paso 4',
    title: 'Parque lineal inundable y plaza-estanque',
    body: 'Aplicando Room for the River de Países Bajos y el parque Bishan-Ang Mo Kio de Singapur, integramos terrazas verdes y una plaza-estanque que retiene tormentas y sirve al barrio en clima seco (Rijkswaterstaat, 2019; PUB, 2022).',
    highlight: 'Róterdam: plazas-estanque · Singapur: +88% ribera permeable',
    action: {
      cameraPreset: 'parque_inundable',
      autoTour: false,
      customConditions: {
        rain24hMm: 18,
        soilSaturationPct: 52,
        culvertBlockagePct: 10,
        upstreamInflowPct: 14,
      },
      openMobileApp: false,
      ensureRadarOpen: true,
      containmentStage: 4,
      stepLabel: 'Obra 3D · Paso 4 de 5 · Plaza-estanque y terrazas verdes',
    },
  },
  {
    id: 'referentes_dinamarca_latam',
    durationSec: 22,
    kicker: 'Obra 3D · Paso 5',
    title: 'Sensores solares SIATA frente a megaobras',
    body: 'Copenhague ahorró más de $200M USD con drenaje verde frente a túneles grises (City of Copenhagen & HOFOR, 2015), y Medellín demostró que sensores ultrasónicos solares con sirenas comunitarias salvan vidas (SIATA, 2024).',
    highlight: 'Copenhague: -$200M vs. túneles · SIATA: alerta por puente',
    action: {
      cameraPreset: 'sensores',
      autoTour: false,
      customConditions: {
        rain24hMm: 16,
        soilSaturationPct: 50,
        culvertBlockagePct: 10,
        upstreamInflowPct: 14,
      },
      openMobileApp: false,
      ensureRadarOpen: true,
      containmentStage: 5,
      stepLabel: 'Obra 3D · Paso 5 de 5 · Torres solares ultrasónicas SIATA',
    },
  },
  {
    id: 'presupuesto_santo_domingo',
    durationSec: 22,
    kicker: 'Prueba El Niño y presupuesto',
    title: 'Crecida contenida con $2.4M–$3.8M en 3 fases',
    body: 'Bajo lluvia fuerte de 62 mm, la obra completa mantiene el caudal contenido y Zaracay seco. Cofinanciable en 3 fases entre GAD, EPMAPA y BDE: sensores $350K, gaviones $1.2M y parque $1.6M con retorno 4:1 (PNUD & BID, 2023).',
    highlight: '62 mm contenidos en cauce · Retorno 4:1 en daños evitados',
    action: {
      autoTour: false,
      cameraPreset: 'parque_inundable',
      customConditions: {
        rain24hMm: 62,
        soilSaturationPct: 82,
        culvertBlockagePct: 10,
        upstreamInflowPct: 36,
      },
      openMobileApp: false,
      ensureRadarOpen: true,
      containmentStage: 5,
      stepLabel: 'Prueba hidráulica El Niño · Ribera protegida',
    },
  },
  {
    id: 'app_movil_intro',
    durationSec: 22,
    kicker: 'App Ciudadana PWA',
    title: 'Alerta temprana sin cuentas ni internet',
    body: 'La ingeniería se potencia con la App PWA: se abre por código QR sin descargas pesadas, funciona sin conexión y traduce umbrales pluviales del Río Pove en instrucciones claras para cada familia (SIATA, 2024).',
    highlight: 'Instalable en iOS y Android · Sin conexión · Acceso por QR',
    action: {
      autoTour: false,
      openMobileApp: true,
      mobileTab: 'inicio',
      mobileSeverity: 'AMARILLA',
      containmentStage: 5,
    },
  },
  {
    id: 'app_movil_rutas_alertas',
    durationSec: 22,
    kicker: 'Mapa 2D y alertas SMS',
    title: 'Evacuación segura en el mismo margen',
    body: 'En Mapa, el vecino ubica su vivienda, consulta el estado de los puentes y sigue la ruta peatonal al refugio más cercano en su margen. En Alertas recibe avisos escalonados, registro SMS y enlace ECU 911 (SNGR, 2024).',
    highlight: 'Rutas de 2 a 5 min a pie · SMS preventivo · ECU 911',
    action: {
      autoTour: false,
      openMobileApp: true,
      mobileTab: 'mapa',
      mobileSubTabAtHalf: 'alertas',
      mobileSeverity: 'NARANJA',
      containmentStage: 5,
    },
  },
  {
    id: 'referencias_apa',
    durationSec: 20,
    kicker: 'Cierre y referencias',
    title: 'Referencias bibliográficas APA 7.ª edición',
    body: 'Con ingeniería flexible, drenaje permeable, parque inundable y alerta ciudadana, Santo Domingo previene antes de la crecida. Fuentes consultadas:',
    highlight: 'Santo Domingo resiliente · Volviendo al Cerro Bombolí',
    references: SHOWCASE_APA_REFERENCES,
    action: {
      autoTour: false,
      openMobileApp: false,
      scenarioId: 'normal',
      cameraPreset: 'parque_inundable',
      ensureRadarOpen: true,
      containmentStage: 5,
      stepLabel: 'Río Pove resiliente · 5 capas integradas',
    },
  },
];

let cursor = 0;
export const AUTO_SHOWCASE_CHAPTERS: AutoShowcaseChapter[] = RAW_CHAPTERS.map((raw, idx) => {
  const startSec = cursor;
  const endSec = cursor + raw.durationSec;
  cursor = endSec;
  return {
    ...raw,
    index: idx,
    startSec,
    endSec,
  };
});

export function getShowcaseChapterAt(elapsedSec: number): {
  chapter: AutoShowcaseChapter;
  chapterElapsedSec: number;
  chapterProgress: number;
  inSecondHalf: boolean;
} {
  const clamped = Math.max(0, Math.min(AUTO_SHOWCASE_TOTAL_SEC - 0.001, elapsedSec));
  for (let i = 0; i < AUTO_SHOWCASE_CHAPTERS.length; i++) {
    const ch = AUTO_SHOWCASE_CHAPTERS[i];
    if (clamped >= ch.startSec && clamped < ch.endSec) {
      const chapterElapsedSec = clamped - ch.startSec;
      const chapterProgress = ch.durationSec > 0 ? chapterElapsedSec / ch.durationSec : 1;
      return {
        chapter: ch,
        chapterElapsedSec,
        chapterProgress,
        inSecondHalf: chapterProgress >= 0.5,
      };
    }
  }
  const last = AUTO_SHOWCASE_CHAPTERS[AUTO_SHOWCASE_CHAPTERS.length - 1];
  return {
    chapter: last,
    chapterElapsedSec: last.durationSec,
    chapterProgress: 1,
    inSecondHalf: true,
  };
}

export function formatShowcaseClock(totalSec: number): string {
  const safe = Math.max(0, Math.min(AUTO_SHOWCASE_TOTAL_SEC, Math.floor(totalSec)));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
