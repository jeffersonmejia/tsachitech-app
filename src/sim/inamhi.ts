export type ScenarioId = 'normal' | 'nino_moderado' | 'nino_fuerte' | 'inamhi_vivo';

export type InamhiAlertLevel = 'bajo' | 'medio' | 'alto' | 'muy_alto' | 'critico';

export interface InamhiTierInfo {
  level: InamhiAlertLevel;
  label: string;
  rangeLabel: string;
  advisory: string;
  badgeClasses: string;
  accentHex: string;
}

export interface SimulationConditions {
  scenarioId: ScenarioId;
  rain24hMm: number;
  soilSaturationPct: number;
  culvertBlockagePct: number;
  upstreamInflowPct: number;
}

export interface HydrologySummary {
  inamhi: InamhiTierInfo;
  runoffCoeff: number;
  blockageMultiplier: number;
  effectiveRainMm: number;
  riverRiseM: number;
}

export const SCENARIO_PRESETS: Record<
  Exclude<ScenarioId, 'inamhi_vivo'>,
  {
    label: string;
    shortLabel: string;
    description: string;
    conditions: SimulationConditions;
  }
> = {
  normal: {
    label: 'Normal',
    shortLabel: 'Normal',
    description: 'Caudal contenido dentro del cauce del Río Pove.',
    conditions: {
      scenarioId: 'normal',
      rain24hMm: 8,
      soilSaturationPct: 35,
      culvertBlockagePct: 5,
      upstreamInflowPct: 5,
    },
  },
  nino_moderado: {
    label: 'El Niño moderado',
    shortLabel: 'El Niño Mod.',
    description: 'Desbordamiento en riberas bajas de Zaracay y Marina Peñaherrera.',
    conditions: {
      scenarioId: 'nino_moderado',
      rain24hMm: 38,
      soilSaturationPct: 70,
      culvertBlockagePct: 25,
      upstreamInflowPct: 20,
    },
  },
  nino_fuerte: {
    label: 'El Niño fuerte',
    shortLabel: 'El Niño Fuerte',
    description: 'Crecida extrema con saturación de suelo y taponamiento de ductos.',
    conditions: {
      scenarioId: 'nino_fuerte',
      rain24hMm: 86,
      soilSaturationPct: 90,
      culvertBlockagePct: 45,
      upstreamInflowPct: 40,
    },
  },
};

/**
 * Maps 24h accumulated rainfall (mm) to official INAMHI Región Litoral warning thresholds:
 * - Bajo: < 10 mm
 * - Medio: 10 - 18 mm
 * - Alto: 19 - 41 mm
 * - Muy Alto: 42 - 70 mm
 * - Crítico: > 70 mm
 */
export function classifyInamhiLitoral(rain24hMm: number): InamhiTierInfo {
  if (rain24hMm > 70) {
    return {
      level: 'critico',
      label: 'Crítico INAMHI',
      rangeLabel: '> 70 mm / 24h',
      advisory: 'Peligro extremo: lluvias torrenciales y alto riesgo de desbordamiento del Río Pove.',
      badgeClasses: 'text-rose-700 bg-rose-50 border-rose-200',
      accentHex: '#be123c',
    };
  }
  if (rain24hMm >= 42) {
    return {
      level: 'muy_alto',
      label: 'Muy Alto INAMHI',
      rangeLabel: '42 – 70 mm / 24h',
      advisory: 'Peligro alto para personas y bienes en márgenes del cauce; activar evacuación preventiva.',
      badgeClasses: 'text-orange-700 bg-orange-50 border-orange-200',
      accentHex: '#c2410c',
    };
  }
  if (rain24hMm >= 19) {
    return {
      level: 'alto',
      label: 'Alto INAMHI',
      rangeLabel: '19 – 41 mm / 24h',
      advisory: 'Fenómeno peligroso: precaución por crecida rápida de esteros y riberas urbanas.',
      badgeClasses: 'text-amber-700 bg-amber-50 border-amber-200',
      accentHex: '#b45309',
    };
  }
  if (rain24hMm >= 10) {
    return {
      level: 'medio',
      label: 'Medio INAMHI',
      rangeLabel: '10 – 18 mm / 24h',
      advisory: 'Amenaza moderada: acumulación puntual de agua en puntos bajos y sumideros.',
      badgeClasses: 'text-sky-700 bg-sky-50 border-sky-200',
      accentHex: '#0369a1',
    };
  }
  return {
    level: 'bajo',
    label: 'Bajo INAMHI',
    rangeLabel: '< 10 mm / 24h',
    advisory: 'Condiciones normales: cauce estable sin amenaza hidrológica significativa.',
    badgeClasses: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    accentHex: '#047857',
  };
}

/**
 * Rational-method inspired hydrologic conversion from INAMHI rain + local catchment conditions
 * to Río Pove water stage rise (meters above channel bed).
 */
export function computeHydrologySummary(conditions: SimulationConditions): HydrologySummary {
  const rain = Math.max(0, Math.min(140, conditions.rain24hMm));
  const sat = Math.max(20, Math.min(95, conditions.soilSaturationPct));
  const block = Math.max(0, Math.min(60, conditions.culvertBlockagePct));
  const upstream = Math.max(0, Math.min(50, conditions.upstreamInflowPct));

  // Urban runoff coefficient C scales from 0.34 (dry soil) to 0.86 (saturated soil)
  const runoffCoeff = 0.20 + (sat / 100) * 0.70;
  // Culvert/debris blockage amplifies local stage up to +27%
  const blockageMultiplier = 1 + (block / 100) * 0.45;
  // Effective runoff equivalent including upstream foothills inflow
  const effectiveRainMm = rain * runoffCoeff * (1 + upstream / 100);

  // Calibrated realistically to Río Pove channel & ribera in Barrio Zaracay:
  // ~8 mm normal -> ~0.78 m (in-channel), ~38 mm moderado -> ~1.74 m (low banks), ~86 mm fuerte -> ~2.92 m (ribera surge)
  const rawRise = 0.44 + Math.pow(effectiveRainMm, 0.56) * 0.165 * blockageMultiplier;
  const riverRiseM = Math.round(Math.max(0.4, Math.min(3.25, rawRise)) * 100) / 100;

  return {
    inamhi: classifyInamhiLitoral(rain),
    runoffCoeff: Math.round(runoffCoeff * 100) / 100,
    blockageMultiplier: Math.round(blockageMultiplier * 100) / 100,
    effectiveRainMm: Math.round(effectiveRainMm * 10) / 10,
    riverRiseM,
  };
}

export function buildConditionsFromWeatherDay(
  rain24hMm: number,
  soilMoisturePct: number,
  culvertBlockagePct = 25,
  upstreamInflowPct = 25,
): SimulationConditions {
  return {
    scenarioId: 'inamhi_vivo',
    rain24hMm: Math.round(rain24hMm * 10) / 10,
    soilSaturationPct: Math.max(30, Math.min(95, Math.round(soilMoisturePct))),
    culvertBlockagePct,
    upstreamInflowPct,
  };
}
