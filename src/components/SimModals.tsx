import { useEffect } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  CloudLightning,
  CloudRain,
  Download,
  Droplets,
  FileText,
  Info,
  MapPin,
  Mountain,
  PhoneCall,
  Route,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import { WeatherDayForecast } from '../data/santoDomingoData';
import {
  HydrologySummary,
  SCENARIO_PRESETS,
  ScenarioId,
  SimulationConditions,
} from '../sim/inamhi';
import { FloodSimulationResult } from '../sim/hydrology';
import { EvacuationRouteResult } from '../sim/routing';
import { ActiveModalId } from './FloatingSimHud';

export interface EvacuationPlanData {
  urgencyLevel: 'ZONA_SEGURA' | 'PREVENTIVO' | 'EVACUACION_INMEDIATA' | string;
  summary: string;
  steps: string[];
  climateOutlook: string;
  safetyTip: string;
}

interface SimModalsProps {
  activeModal: ActiveModalId;
  onClose: () => void;
  conditions: SimulationConditions;
  hydrology: HydrologySummary;
  flood: FloodSimulationResult;
  weatherDays: (WeatherDayForecast & { inamhi: HydrologySummary['inamhi'] })[];
  weatherSource: 'live' | 'cache';
  selectedWeatherDayIdx: number | null;
  selectedLabel: string;
  selectedCoords: { lat: number; lon: number };
  route: EvacuationRouteResult;
  plan: EvacuationPlanData | null;
  error: string | null;
  isGenerating: boolean;
  onSelectScenario: (id: Exclude<ScenarioId, 'inamhi_vivo'>) => void;
  onSelectWeatherDay: (dayIdx: number) => void;
  onUpdateConditions: (patch: Partial<SimulationConditions>) => void;
  onGeneratePlan: () => void;
}

export function SimModals({
  activeModal,
  onClose,
  conditions,
  hydrology,
  flood,
  weatherDays,
  weatherSource,
  selectedWeatherDayIdx,
  selectedLabel,
  selectedCoords,
  route,
  plan,
  error,
  isGenerating,
  onSelectScenario,
  onSelectWeatherDay,
  onUpdateConditions,
  onGeneratePlan,
}: SimModalsProps) {
  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, onClose]);

  if (!activeModal) return null;

  const handleExportTxt = () => {
    if (!plan) return;
    const content = [
      'MONITOREO BARRIO ZARACAY Y RÍO POVE (SANTO DOMINGO)',
      `Ubicación evaluada: ${selectedLabel}`,
      `Alerta INAMHI: ${hydrology.inamhi.label} (${hydrology.inamhi.rangeLabel})`,
      `Nivel del Río Pove: +${hydrology.riverRiseM.toFixed(2)} m`,
      `Refugio asignado: ${route.targetShelter?.name ?? 'N/D'} (${route.distanceM} m, ${route.walkMinutes} min a pie)`,
      '',
      `NIVEL DE URGENCIA: ${plan.urgencyLevel}`,
      plan.summary,
      '',
      'PASOS DE EVACUACIÓN:',
      ...plan.steps.map((s, i) => `${i + 1}. ${s}`),
      '',
      `PRONÓSTICO PRÓXIMO: ${plan.climateOutlook}`,
      `RECOMENDACIÓN CLAVE: ${plan.safetyTip}`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plan-evacuacion-zaracay-rio-pove.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const urgencyStyle =
    plan?.urgencyLevel === 'EVACUACION_INMEDIATA'
      ? 'text-rose-700 bg-rose-50 border-rose-200'
      : plan?.urgencyLevel === 'PREVENTIVO'
        ? 'text-amber-700 bg-amber-50 border-amber-200'
        : 'text-emerald-700 bg-emerald-50 border-emerald-200';

  const urgencyLabel =
    plan?.urgencyLevel === 'EVACUACION_INMEDIATA'
      ? 'Evacuación inmediata'
      : plan?.urgencyLevel === 'PREVENTIVO'
        ? 'Alerta preventiva'
        : 'Zona segura';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-4 bg-white border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 text-blue-700 shrink-0">
              {activeModal === 'clima' && <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />}
              {activeModal === 'plan' && <FileText className="w-4 h-4 text-emerald-700" aria-hidden="true" />}
              {activeModal === 'info' && <Info className="w-4 h-4 text-slate-700" aria-hidden="true" />}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {activeModal === 'clima' && 'Condiciones INAMHI y Parámetros Hidrológicos'}
                {activeModal === 'plan' && 'Plan de Evacuación Personalizado'}
                {activeModal === 'info' && 'Metodología y Fuentes del Gemelo 3D'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                {activeModal === 'clima' &&
                  `Pronóstico Open-Meteo (${weatherSource === 'live' ? 'en vivo' : 'caché local'}) y escala Región Litoral`}
                {activeModal === 'plan' && (
                  <>
                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                    <span>
                      {selectedLabel} ({selectedCoords.lat.toFixed(5)}, {selectedCoords.lon.toFixed(5)})
                    </span>
                  </>
                )}
                {activeModal === 'info' && 'Zona única calibrada: Barrio Zaracay y Ribera del Río Pove'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-5">
          {activeModal === 'clima' && (
            <>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <CloudRain className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                  <span>Escenario Base</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(['normal', 'nino_moderado', 'nino_fuerte'] as const).map((id) => {
                    const active = conditions.scenarioId === id;
                    const Icon =
                      id === 'normal'
                        ? Sun
                        : id === 'nino_moderado'
                          ? CloudRain
                          : CloudLightning;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectScenario(id)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-slate-900 shadow-sm font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{SCENARIO_PRESETS[id].shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                  <span>Pronóstico 72h Santo Domingo</span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {weatherDays.map((day, idx) => {
                    const isSelected =
                      selectedWeatherDayIdx === idx && conditions.scenarioId === 'inamhi_vivo';
                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => onSelectWeatherDay(idx)}
                        className={`p-3 text-left rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/70'
                            : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-[11px] font-medium text-slate-600">{day.label}</div>
                        <div className="text-sm font-bold font-mono-tabular text-slate-900 mt-0.5 flex items-center gap-1">
                          <Droplets className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                          <span>{day.precipitationMm.toFixed(1)} mm</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between gap-1">
                          <span>Suelo {day.soilMoisturePct}%</span>
                          <span className="font-medium text-slate-700">
                            {day.inamhi.label.replace(' INAMHI', '')}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={`p-3.5 rounded-xl border text-xs space-y-1 ${hydrology.inamhi.badgeClasses}`}>
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    Nivel {hydrology.inamhi.label}
                  </span>
                  <span className="font-mono-tabular">{hydrology.inamhi.rangeLabel}</span>
                </div>
                <p className="leading-snug opacity-90">{hydrology.inamhi.advisory}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="modal-rain" className="font-medium text-slate-700">
                      Lluvia 24h (clima y lluvia 3D)
                    </label>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {conditions.rain24hMm} mm
                    </span>
                  </div>
                  <input
                    id="modal-rain"
                    type="range"
                    min={0}
                    max={120}
                    step={1}
                    value={conditions.rain24hMm}
                    onChange={(e) =>
                      onUpdateConditions({
                        scenarioId: 'inamhi_vivo',
                        rain24hMm: Number(e.target.value),
                      })
                    }
                    className="w-full accent-blue-700 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="modal-soil" className="font-medium text-slate-700">
                      Saturación suelo (C={hydrology.runoffCoeff.toFixed(2)})
                    </label>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {conditions.soilSaturationPct}%
                    </span>
                  </div>
                  <input
                    id="modal-soil"
                    type="range"
                    min={20}
                    max={95}
                    step={1}
                    value={conditions.soilSaturationPct}
                    onChange={(e) =>
                      onUpdateConditions({
                        scenarioId: 'inamhi_vivo',
                        soilSaturationPct: Number(e.target.value),
                      })
                    }
                    className="w-full accent-blue-700 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="modal-blockage" className="font-medium text-slate-700">
                      Palizada en ductos
                    </label>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {conditions.culvertBlockagePct}%
                    </span>
                  </div>
                  <input
                    id="modal-blockage"
                    type="range"
                    min={0}
                    max={60}
                    step={5}
                    value={conditions.culvertBlockagePct}
                    onChange={(e) =>
                      onUpdateConditions({
                        scenarioId: 'inamhi_vivo',
                        culvertBlockagePct: Number(e.target.value),
                      })
                    }
                    className="w-full accent-blue-700 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="modal-upstream" className="font-medium text-slate-700">
                      Aporte estribaciones
                    </label>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {conditions.upstreamInflowPct}%
                    </span>
                  </div>
                  <input
                    id="modal-upstream"
                    type="range"
                    min={0}
                    max={50}
                    step={5}
                    value={conditions.upstreamInflowPct}
                    onChange={(e) =>
                      onUpdateConditions({
                        scenarioId: 'inamhi_vivo',
                        upstreamInflowPct: Number(e.target.value),
                      })
                    }
                    className="w-full accent-blue-700 cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div>
                  <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Waves className="w-3 h-3 text-blue-600" aria-hidden="true" />
                    Nivel cauce
                  </div>
                  <div className="text-sm font-bold font-mono-tabular text-slate-900">
                    +{hydrology.riverRiseM.toFixed(2)} m
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-sky-600" aria-hidden="true" />
                    Área anegada
                  </div>
                  <div className="text-sm font-bold font-mono-tabular text-slate-900">
                    {flood.floodedPercent.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Mountain className="w-3 h-3 text-slate-600" aria-hidden="true" />
                    Máx. lámina
                  </div>
                  <div className="text-sm font-bold font-mono-tabular text-slate-900">
                    {flood.maxDepthM.toFixed(2)} m
                  </div>
                </div>
              </div>
            </>
          )}

          {activeModal === 'plan' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                    Estado
                  </div>
                  <div
                    className={`font-semibold mt-0.5 ${
                      route.isStartFlooded || route.startInsideSocavon ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {route.startInsideSocavon ? 'Zona de exclusión' : route.isStartFlooded
                      ? `Inundado (${route.startDepthM.toFixed(2)} m)`
                      : 'Zona seca'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Mountain className="w-3 h-3" aria-hidden="true" />
                    Cota DEM
                  </div>
                  <div className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                    {route.startElevationM.toFixed(1)} m s.n.m.
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                    Refugio asignado
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5 truncate">
                    {route.targetShelter?.name ?? 'Sin ruta candidata'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-blue-700" aria-hidden="true" />
                    Ruta segura
                  </div>
                  <div className="font-mono-tabular font-semibold text-emerald-700 mt-0.5">
                    {route.targetShelter ? `${route.distanceM} m (${route.walkMinutes} min)` : 'No disponible'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-600 flex items-center gap-1.5">
                  <Route className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>
                    Vías sugeridas:{' '}
                    <span className="font-medium text-slate-800">{route.streetsUsed.join(' → ')}</span>
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {plan && (
                    <button
                      type="button"
                      onClick={handleExportTxt}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Exportar .TXT</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onGeneratePlan}
                    disabled={isGenerating}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isGenerating ? 'Actualizando plan...' : plan ? 'Actualizar Plan' : 'Generar Plan'}
                    </span>
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 break-words"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {isGenerating && !plan && (
                <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600 flex items-center gap-2.5">
                  <Route className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  <span>
                    Evaluando cota en Barrio Zaracay, lámina del Río Pove, condiciones INAMHI y ruta
                    peatonal más segura...
                  </span>
                </div>
              )}

              {plan && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border ${urgencyStyle}`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {urgencyLabel}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-slate-600">
                        <Waves className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                        {hydrology.inamhi.label} (+{hydrology.riverRiseM.toFixed(2)} m)
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 leading-relaxed">{plan.summary}</p>
                    <ol className="space-y-2 text-xs text-slate-700 list-decimal list-inside">
                      {plan.steps.map((step, i) => (
                        <li key={i} className="leading-relaxed">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5">
                      <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                        <CloudRain className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                        <span>Perspectiva INAMHI (48–72h)</span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{plan.climateOutlook}</p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5">
                      <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        <span>Acción de Autoprotección</span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{plan.safetyTip}</p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {activeModal === 'info' && (
            <div className="space-y-4 text-xs text-slate-600 leading-relaxed">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-blue-700" aria-hidden="true" />
                  <span>Cartografía Real y Fidelidad Urbana</span>
                </h3>
                <p>
                  Ortofoto Esri World Imagery (Zoom 18) sobre elevaciones Copernicus DEM GLO-30 y
                  radar interactivo Google Maps en el corredor del Barrio Zaracay (-0.2582° a
                  -0.2513°, -79.1702° a -79.1606°, referencia OSM nodo 5368813494 en -0.25589,
                  -79.16618). Incluye viviendas de ladera sobre pilotes y escalinatas en Zaracay 5,
                  espacio abierto y cancha de Zaracay 2, Plaza El Colono y Espacio Artesanal,
                  Mirador Plaza del Artista, Peatonal 3 de Julio adoquinada, Parque y Monumento a
                  Joaquín Zaracay, Edificio Municipal, Iglesia Matriz, Banco Pichincha, U.E. Marista
                  Pío XII y puentes reales sobre el Río Pove.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>Referencias Documentales y de Campo</span>
                </h3>
                <ul className="space-y-1 text-[11px] text-slate-600 list-disc list-inside">
                  <li>
                    <strong>FLACSO Andes (2019)</strong>: trabajo de campo y morfología urbana del
                    sector Zaracay 5.
                  </li>
                  <li>
                    <strong>FAU – Universidad Central del Ecuador (UCE)</strong>: tesis de
                    arquitectura sobre Zaracay 5, planos históricos y borde hídrico del Río Pove.
                  </li>
                  <li>
                    <strong>Contested Cities Ecuador (2019)</strong>: configuración urbana de Santo
                    Domingo y viviendas en la ribera del Barrio Zaracay.
                  </li>
                  <li>
                    <strong>Prensa y archivo local (2021–2026)</strong>: Barrio Zaracay 2 y espacio
                    abierto (El Diario, 2021), Parque Zaracay (Wikimedia Commons, 2022), Peatonal 3
                    de Julio (Radio Macarena, 2025) y Plaza El Colono / espacio artesanal (El
                    Diario, 2026).
                  </li>
                  <li>
                    <strong>OpenStreetMap &amp; Callejero</strong>: nodo de referencia Barrio
                    Zaracay (5368813494), red vial y puentes sobre el Río Pove.
                  </li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Waves className="w-4 h-4 text-sky-700" aria-hidden="true" />
                  <span>Hidrología, Atmósfera y Plan de Evacuación</span>
                </h3>
                <p>
                  Propagación conectada desde el cauce del Río Pove modulada por lluvia 24h,
                  saturación del suelo, palizada en ductos y estribaciones. El cielo, sol, nubes
                  volumétricas, lluvia 3D, reflejos en asfalto mojado y el sonido ambiental responden
                  en tiempo real, y el plan de evacuación se visualiza directamente en pantalla.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-950 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5 text-amber-800" aria-hidden="true" />
                  <span>Uso preventivo y emergencias</span>
                </div>
                <p>
                  Sistema de monitoreo preventivo acoplado a la escala INAMHI Región Litoral y datos
                  meteorológicos Open-Meteo en Santo Domingo. En una emergencia real, comunícate con
                  el <strong>ECU 911</strong>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
