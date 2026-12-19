import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudLightning,
  CloudRain,
  Compass,
  Droplets,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Hammer,
  Info,
  Landmark,
  MapPin,
  Moon,
  Mountain,
  Navigation,
  Play,
  RotateCcw,
  Route,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Square,
  Sun,
  Volume2,
  VolumeX,
  Waves,
  Wrench,
} from 'lucide-react';
import {
  LiveCurrentWeather,
  WeatherDayForecast,
  getEcuadorLocalHour,
} from '../data/santoDomingoData';
import {
  HydrologySummary,
  ScenarioId,
  SimulationConditions,
} from '../sim/inamhi';
import { FloodSimulationResult } from '../sim/hydrology';
import { EvacuationRouteResult } from '../sim/routing';
import { getSocavonSafetyRadiusM } from '../sim/socavonRouting';
import { CameraPresetId } from './TerrainViewport3D';
import { ContainmentStage } from '../sim/poveContainmentBuilder';
import {
  MaterialOrigin,
  REPAIR_MATERIALS,
  STRUCTURAL_TEST_SPECS,
  SocavonRecord,
  StructuralEvaluationResult,
  StructuralTestId,
} from '../data/socavonesAndMaterials';

export type ActiveModalId = 'clima' | 'plan' | 'info' | null;
type DockTabId = 'simular' | 'obras' | 'socavones' | 'ruta';

const CAMERA_OPTIONS: { id: CameraPresetId; label: string; Icon: typeof Eye }[] = [
  { id: 'rio_pove', label: 'Río Pove', Icon: Waves },
  { id: 'panoramica', label: 'Panorámica', Icon: Eye },
  { id: 'zaracay', label: 'Parque Zaracay', Icon: Landmark },
  { id: 'municipio', label: 'Municipio', Icon: Building2 },
  { id: 'puente', label: 'Puente Toachi', Icon: Navigation },
  { id: 'contencion', label: 'Contención 3D', Icon: ShieldCheck },
  { id: 'desague', label: 'Desagües', Icon: Droplets },
  { id: 'parque_inundable', label: 'Parque Inundable', Icon: Waves },
  { id: 'sensores', label: 'Sensores SIATA', Icon: Compass },
  { id: 'cenital', label: 'Vista Cenital', Icon: Mountain },
];

const CONTAINMENT_STAGE_LABELS: Array<{ stage: ContainmentStage; label: string }> = [
  { stage: 0, label: '0' },
  { stage: 1, label: '1' },
  { stage: 2, label: '2' },
  { stage: 3, label: '3' },
  { stage: 4, label: '4' },
  { stage: 5, label: '5' },
];

const CONTAINMENT_STAGE_DESC: Record<ContainmentStage, string> = {
  0: 'Sin obra instalada',
  1: 'Geotextil y Colchón Reno en pie de talud',
  2: 'Gaviones PVC escalonados (2 niveles)',
  3: 'Cabezales, clapetas antirreflujo y zanjas permeables',
  4: 'Parque inundable y terrazas verdes',
  5: 'Sensores ultrasónicos y sirenas SIATA',
};

function formatHourClock(hourFloat: number): string {
  const normalized = ((hourFloat % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.round((normalized - h) * 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

interface FloatingSimHudProps {
  conditions: SimulationConditions;
  targetScenarioId: ScenarioId;
  hydrology: HydrologySummary;
  flood: FloodSimulationResult;
  weatherDays: (WeatherDayForecast & { inamhi: HydrologySummary['inamhi'] })[];
  liveWeather?: LiveCurrentWeather | null;
  useLiveWeatherAtmo?: boolean;
  selectedWeatherDayIdx: number | null;
  isDefaultPoint: boolean;
  selectedPoint: { row: number; col: number; label: string };
  route: EvacuationRouteResult;
  cameraPreset: CameraPresetId;
  autoTourActive: boolean;
  tourStopInfo: { label: string; subtitle: string } | null;
  dockExpanded: boolean;
  soundEnabled: boolean;
  hasPlan: boolean;
  isGenerating: boolean;
  onToggleDock: () => void;
  onToggleSound: () => void;
  onToggleAutoTour: () => void;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
  onOpenBomboliView?: () => void;
  onSelectScenario: (id: Exclude<ScenarioId, 'inamhi_vivo'>) => void;
  onSelectWeatherDay: (dayIdx: number) => void;
  onUpdateConditions: (patch: Partial<SimulationConditions>) => void;
  onResetDefaultPoint: () => void;
  onOpenModal: (modal: Exclude<ActiveModalId, null>) => void;
  onOpenAndroidApp: () => void;
  onGenerateAndOpenPlan: () => void;
  autoShowcaseActive?: boolean;
  onToggleAutoShowcase?: () => void;
  containmentStage?: ContainmentStage;
  onSelectContainmentStage?: (stage: ContainmentStage) => void;
  manualHour: number | null;
  onChangeManualHour: (hour: number | null) => void;
  structureTestMode: StructuralTestId;
  structuralEval: StructuralEvaluationResult;
  onSelectStructureTest: (mode: StructuralTestId) => void;
  socavones: SocavonRecord[];
  repairedSocavonIds: string[];
  showSocavones: boolean;
  showSocavonLabels: boolean;
  onToggleShowSocavones: () => void;
  onToggleShowSocavonLabels: () => void;
  onToggleRepairSocavon: (id: string) => void;
  onFocusSocavon: (socavon: SocavonRecord) => void;
}

export function FloatingSimHud({
  conditions,
  targetScenarioId,
  hydrology,
  flood,
  weatherDays,
  liveWeather = null,
  selectedWeatherDayIdx,
  isDefaultPoint,
  selectedPoint,
  route,
  cameraPreset,
  autoTourActive,
  tourStopInfo,
  dockExpanded,
  soundEnabled,
  hasPlan,
  isGenerating,
  onToggleDock,
  onToggleSound,
  onToggleAutoTour,
  onSelectCameraPreset,
  onOpenBomboliView,
  onSelectScenario,
  onSelectWeatherDay,
  onUpdateConditions,
  onResetDefaultPoint,
  onOpenModal,
  onOpenAndroidApp,
  onGenerateAndOpenPlan,
  autoShowcaseActive = false,
  onToggleAutoShowcase,
  containmentStage = 0,
  onSelectContainmentStage,
  manualHour,
  onChangeManualHour,
  structureTestMode,
  structuralEval,
  onSelectStructureTest,
  socavones,
  repairedSocavonIds,
  showSocavones,
  showSocavonLabels,
  onToggleShowSocavones,
  onToggleShowSocavonLabels,
  onToggleRepairSocavon,
  onFocusSocavon,
}: FloatingSimHudProps) {
  const [islandExpanded, setIslandExpanded] = useState(false);
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const [dockTab, setDockTab] = useState<DockTabId>('simular');
  const [socavonSubTab, setSocavonSubTab] = useState<'puntos' | 'materiales'>('puntos');
  const [selectedSocavonId, setSelectedSocavonId] = useState<string>(socavones[0]?.id ?? '');
  const [materialOriginFilter, setMaterialOriginFilter] = useState<MaterialOrigin>('local');
  const [filterBySocavon, setFilterBySocavon] = useState(false);

  const islandRef = useRef<HTMLDivElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const openIsland = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setIslandExpanded(true);
  };

  const scheduleCloseIsland = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setIslandExpanded(false);
      setCameraMenuOpen(false);
    }, 180);
  };

  useEffect(() => {
    const onDocPointerDown = (ev: PointerEvent) => {
      if (islandRef.current && !islandRef.current.contains(ev.target as Node)) {
        setCameraMenuOpen(false);
        setIslandExpanded(false);
      }
    };
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onDocPointerDown);
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, []);

  const activeHour =
    manualHour !== null
      ? manualHour
      : (liveWeather?.localHour ?? getEcuadorLocalHour(new Date()));

  const selectedSocavon = useMemo(
    () => socavones.find((s) => s.id === selectedSocavonId) ?? socavones[0] ?? null,
    [socavones, selectedSocavonId],
  );

  const visibleMaterials = useMemo(() => {
    const byOrigin = REPAIR_MATERIALS.filter((m) => m.origin === materialOriginFilter);
    if (!filterBySocavon || !selectedSocavon) return byOrigin;
    const filtered = byOrigin.filter((m) =>
      selectedSocavon.recommendedMaterialIds.includes(m.id),
    );
    return filtered.length > 0 ? filtered : byOrigin;
  }, [materialOriginFilter, filterBySocavon, selectedSocavon]);

  const activeSocavonesCount = socavones.length - repairedSocavonIds.length;
  const activeCameraLabel =
    CAMERA_OPTIONS.find((c) => c.id === cameraPreset)?.label ?? 'Vistas';

  const statusTone =
    structuralEval.status === 'falla'
      ? 'text-rose-700 bg-rose-50 border-rose-200'
      : structuralEval.status === 'fisurado'
        ? 'text-amber-800 bg-amber-50 border-amber-200'
        : 'text-emerald-800 bg-emerald-50 border-emerald-200';

  const riskTone =
    hydrology.inamhi.level === 'critico' || hydrology.inamhi.level === 'muy_alto'
      ? 'text-rose-700'
      : hydrology.inamhi.level === 'alto'
        ? 'text-amber-700'
        : 'text-emerald-700';

  return (
    <>
      {/* TOP DYNAMIC ISLAND: Pure black capsule expanding smoothly on hover — zero duplication with bottom Controles */}
      <header className="pointer-events-none fixed top-3 inset-x-0 z-30 flex flex-col items-center px-3">
        <div
          ref={islandRef}
          onMouseEnter={openIsland}
          onMouseLeave={scheduleCloseIsland}
          className="pointer-events-auto relative flex flex-col items-center"
        >
          <div
            onClick={() => setIslandExpanded((v) => !v)}
            className={`flex items-center bg-[#090B10] text-white border border-white/12 rounded-full shadow-[0_14px_34px_-8px_rgba(0,0,0,0.62)] transition-all duration-300 ease-out cursor-pointer ${
              islandExpanded ? 'px-3.5 py-1.5 gap-2' : 'px-4 py-1.5 gap-2'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[12.5px] font-semibold tracking-tight text-white whitespace-nowrap">
                Barrio Zaracay
              </span>
              <span className="text-white/35 text-[11px]" aria-hidden="true">
                ·
              </span>
              <span className="text-[11.5px] text-white/75 whitespace-nowrap">Río Pove</span>
            </div>

            {islandExpanded && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1 pl-2 ml-1 border-l border-white/15"
              >
                {/* Camera Presets */}
                <button
                  type="button"
                  onClick={() => setCameraMenuOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                    cameraMenuOpen
                      ? 'bg-white text-slate-950'
                      : 'text-white/85 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{activeCameraLabel}</span>
                  <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
                </button>

                {/* 5-min Automatic Presentation */}
                {onToggleAutoShowcase && (
                  <button
                    type="button"
                    onClick={onToggleAutoShowcase}
                    title="Presentación automática de 5 minutos"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                      autoShowcaseActive
                        ? 'bg-sky-500 text-white'
                        : 'text-white/85 hover:bg-white/12 hover:text-white'
                    }`}
                  >
                    {autoShowcaseActive ? (
                      <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                    )}
                    <span className="hidden md:inline">
                      {autoShowcaseActive ? 'Detener' : 'Presentar'}
                    </span>
                  </button>
                )}

                {/* Orbit Auto-Tour */}
                <button
                  type="button"
                  onClick={onToggleAutoTour}
                  title="Recorrido orbital 3D"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                    autoTourActive
                      ? 'bg-emerald-500 text-white'
                      : 'text-white/85 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden lg:inline">Tour</span>
                </button>

                {/* Mobile PWA & QR */}
                <button
                  type="button"
                  onClick={onOpenAndroidApp}
                  title="App móvil ciudadana y QR"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium text-white/85 hover:bg-white/12 hover:text-white transition-colors cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden lg:inline">App</span>
                </button>

                {/* Sound Toggle */}
                <button
                  type="button"
                  onClick={onToggleSound}
                  title={soundEnabled ? 'Silenciar audio ambiental' : 'Activar audio ambiental'}
                  aria-label={soundEnabled ? 'Silenciar audio' : 'Activar audio'}
                  className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                    soundEnabled
                      ? 'bg-white/18 text-white'
                      : 'text-white/75 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                {/* Guide / Technical Info */}
                <button
                  type="button"
                  onClick={() => onOpenModal('info')}
                  title="Guía técnica y fuentes"
                  aria-label="Información técnica"
                  className="p-1.5 rounded-full text-white/75 hover:bg-white/12 hover:text-white transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Camera Views Popover anchored under Dynamic Island */}
          {islandExpanded && cameraMenuOpen && (
            <div
              onMouseEnter={openIsland}
              className="mt-2 w-[264px] bg-[#0B0E14]/96 text-white border border-white/12 rounded-2xl p-2 shadow-[0_20px_48px_-10px_rgba(0,0,0,0.68)]"
            >
              <div className="px-2 pb-1.5 mb-1 border-b border-white/10 flex items-center justify-between">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-white/55">
                  Vistas de cámara
                </span>
                {onOpenBomboliView && (
                  <button
                    type="button"
                    onClick={() => {
                      setCameraMenuOpen(false);
                      setIslandExpanded(false);
                      onOpenBomboliView();
                    }}
                    className="text-[10.5px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    Cerro Bombolí
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {CAMERA_OPTIONS.map(({ id, label, Icon }) => {
                  const active = cameraPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onSelectCameraPreset(id);
                        setCameraMenuOpen(false);
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11.5px] font-medium text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-slate-950'
                          : 'text-white/80 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subtle Auto-Tour Stop Caption */}
          {autoTourActive && tourStopInfo && !cameraMenuOpen && (
            <div className="mt-2 px-3.5 py-1.5 rounded-full bg-[#090B10]/90 text-white border border-white/10 text-[11px] flex items-center gap-2 shadow-lg">
              <span className="font-semibold">{tourStopInfo.label}</span>
              <span className="text-white/40">·</span>
              <span className="text-white/75 truncate max-w-[240px]">{tourStopInfo.subtitle}</span>
            </div>
          )}
        </div>
      </header>

      {/* BOTTOM-RIGHT UNIFIED WHITE CONTROLES DRAWER (Collapsed by default, compact, well-sectioned) */}
      <aside
        aria-label="Controles del simulador"
        className="pointer-events-none fixed right-4 bottom-4 z-30 flex flex-col items-end"
      >
        {!dockExpanded ? (
          <button
            type="button"
            onClick={onToggleDock}
            aria-expanded={false}
            className="pointer-events-auto inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white/95 hover:bg-white text-slate-900 border border-slate-200/90 shadow-[0_14px_32px_-8px_rgba(15,23,42,0.28)] transition-all duration-150 active:scale-[0.98] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-slate-700" aria-hidden="true" />
            <span className="text-[12.5px] font-semibold tracking-tight">Controles</span>
            <span className="text-[11px] font-mono text-slate-500 border-l border-slate-200 pl-2">
              +{hydrology.riverRiseM.toFixed(1)}m · {formatHourClock(activeHour)}
            </span>
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          </button>
        ) : (
          <div className="pointer-events-auto w-[min(368px,calc(100vw-2rem))] bg-white/96 text-slate-900 border border-slate-200/90 rounded-2xl shadow-[0_22px_54px_-14px_rgba(15,23,42,0.34)] overflow-hidden flex flex-col">
            {/* Compact Header */}
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[12.5px] font-semibold text-slate-900">Controles</span>
                <span className="text-[11px] text-slate-400">·</span>
                <span className={`text-[11px] font-semibold truncate ${riskTone}`}>
                  {hydrology.inamhi.label}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleDock}
                aria-label="Contraer controles"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <span>Ocultar</span>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Clean 4-Tab Segmented Bar */}
            <div
              role="tablist"
              aria-label="Secciones de control"
              className="grid grid-cols-4 gap-1 p-1.5 bg-slate-50/90 border-b border-slate-100"
            >
              {(
                [
                  { id: 'simular', label: 'Simular', Icon: CloudRain },
                  { id: 'obras', label: 'Obras', Icon: Hammer },
                  { id: 'socavones', label: 'Socavones', Icon: Wrench },
                  { id: 'ruta', label: 'Ruta', Icon: Route },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = dockTab === id;
                return (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setDockTab(id)}
                    className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-xl text-[11.5px] font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-200/80'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Compact Tab Content Area (height-capped so 3D viewport stays dominant) */}
            <div className="p-3.5 space-y-3 max-h-[min(58vh,410px)] overflow-y-auto">
              {/* TAB 1: SIMULAR (Escenarios + Lluvia + Hora del Día + 72h) */}
              {dockTab === 'simular' && (
                <>
                  {/* Scenario Selector */}
                  <section className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-500">Escenario pluvial</span>
                      <button
                        type="button"
                        onClick={() => onOpenModal('clima')}
                        className="text-[11px] font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                      >
                        Parámetros avanzados
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'normal', label: 'Normal', Icon: Cloud },
                          { id: 'nino_moderado', label: 'Niño Mod.', Icon: CloudRain },
                          { id: 'nino_fuerte', label: 'Niño Fuerte', Icon: CloudLightning },
                        ] as const
                      ).map(({ id, label, Icon }) => {
                        const active = targetScenarioId === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onSelectScenario(id)}
                            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[11.5px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Rain 24h Slider + Compact Live Telemetry Row */}
                  <section className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-semibold text-slate-700">Lluvia acumulada (24 h)</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {Math.round(conditions.rain24hMm)} mm · +{hydrology.riverRiseM.toFixed(2)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Lluvia acumulada en 24 horas"
                      min={0}
                      max={135}
                      step={1}
                      value={Math.round(conditions.rain24hMm)}
                      onChange={(e) => onUpdateConditions({ rain24hMm: Number(e.target.value) })}
                      className="w-full h-1.5 accent-slate-900 cursor-pointer"
                    />
                    <div className="grid grid-cols-3 gap-2 text-[10.5px] text-slate-500 pt-0.5">
                      <div>
                        Suelo <strong className="text-slate-800">{Math.round(conditions.soilSaturationPct)}%</strong>
                      </div>
                      <div className="text-center">
                        Ductos <strong className="text-slate-800">{Math.round(conditions.culvertBlockagePct)}%</strong>
                      </div>
                      <div className="text-right">
                        Inundado <strong className="text-slate-800">{flood.floodedPercent.toFixed(0)}%</strong>
                      </div>
                    </div>
                  </section>

                  {/* Hour-of-Day Interactive Selector */}
                  <section className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-slate-700">
                        <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span>Hora del día</span>
                      </span>
                      <span className="font-mono text-[11.5px] font-semibold text-slate-900">
                        {formatHourClock(activeHour)}{' '}
                        <span className="font-sans text-[10px] font-normal text-slate-500">
                          {manualHour === null ? 'Ecuador' : 'Manual'}
                        </span>
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Hora del día en Santo Domingo"
                      min={0}
                      max={23.5}
                      step={0.5}
                      value={Number((Math.round(activeHour * 2) / 2).toFixed(1))}
                      onChange={(e) => onChangeManualHour(Number(e.target.value))}
                      className="w-full h-1.5 accent-slate-900 cursor-pointer"
                    />
                    <div className="grid grid-cols-5 gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeManualHour(null)}
                        className={`py-1 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                          manualHour === null
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Actual
                      </button>
                      {(
                        [
                          { h: 6.2, label: '06h', Icon: Sun },
                          { h: 12.5, label: '12h', Icon: Sun },
                          { h: 18.0, label: '18h', Icon: Sun },
                          { h: 21.0, label: '21h', Icon: Moon },
                        ] as const
                      ).map(({ h, label }) => {
                        const active = manualHour !== null && Math.abs(manualHour - h) < 0.6;
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => onChangeManualHour(h)}
                            className={`py-1 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Compact 72h INAMHI Forecast Strip */}
                  {weatherDays.length > 0 && (
                    <section className="space-y-1.5 pt-2 border-t border-slate-100">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Pronóstico 72 h (Santo Domingo)
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {weatherDays.slice(0, 3).map((day, idx) => {
                          const active = selectedWeatherDayIdx === idx;
                          return (
                            <button
                              key={day.date}
                              type="button"
                              onClick={() => onSelectWeatherDay(idx)}
                              className={`px-2 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-slate-50/70 text-slate-700 border-slate-200/80 hover:bg-slate-100'
                              }`}
                            >
                              <div className="text-[10px] opacity-75 truncate">{day.label}</div>
                              <div className="text-[11.5px] font-mono font-semibold">
                                {day.precipitationMm.toFixed(0)} mm
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </>
              )}

              {/* TAB 2: OBRAS (Simulador estructural real + Contención 3D paso a paso) */}
              {dockTab === 'obras' && (
                <>
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Prueba de resistencia en Río Pove
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectCameraPreset('contencion')}
                        className="text-[11px] font-medium text-sky-600 hover:text-sky-700 cursor-pointer"
                      >
                        Enfocar ribera
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      {STRUCTURAL_TEST_SPECS.map((spec) => {
                        const active = structureTestMode === spec.id;
                        return (
                          <button
                            key={spec.id}
                            type="button"
                            onClick={() => onSelectStructureTest(spec.id)}
                            className={`py-1.5 px-1 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {spec.shortLabel}
                          </button>
                        );
                      })}
                    </div>

                    {/* Structural Evaluation Readout Card */}
                    <div className={`rounded-xl border p-2.5 space-y-2 ${statusTone}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
                          {structuralEval.status === 'falla' || structuralEval.status === 'fisurado' ? (
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{structuralEval.statusLabel}</span>
                        </span>
                        <span className="font-mono text-[11px] font-bold">
                          FS {structuralEval.safetyFactor.toFixed(2)}
                        </span>
                      </div>

                      <p className="text-[11px] leading-snug opacity-90">{structuralEval.summary}</p>

                      <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-current/15 text-[10.5px]">
                        <div>
                          <div className="opacity-70">Subpresión</div>
                          <div className="font-mono font-semibold">{structuralEval.hydrostaticKpa} kPa</div>
                        </div>
                        <div>
                          <div className="opacity-70">Socavación</div>
                          <div className="font-mono font-semibold">{structuralEval.scourDepthM} m</div>
                        </div>
                        <div>
                          <div className="opacity-70">Crecida neta</div>
                          <div className="font-mono font-semibold">+{structuralEval.effectiveRiseM} m</div>
                        </div>
                      </div>

                      {structureTestMode === 'hormigon_rigido' && targetScenarioId !== 'nino_fuerte' && (
                        <button
                          type="button"
                          onClick={() => onSelectScenario('nino_fuerte')}
                          className="w-full py-1.5 px-2.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          Probar resistencia con El Niño Fuerte
                        </button>
                      )}
                    </div>
                  </section>

                  {/* Progressive 5-Stage 3D Construction Stepper */}
                  {onSelectContainmentStage && structureTestMode !== 'hormigon_rigido' && (
                    <section className="space-y-1.5 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-500">
                          Construcción 3D paso a paso
                        </span>
                        <span className="font-mono text-slate-600">Etapa {containmentStage}/5</span>
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {CONTAINMENT_STAGE_LABELS.map(({ stage, label }) => {
                          const active = containmentStage === stage;
                          return (
                            <button
                              key={stage}
                              type="button"
                              onClick={() => onSelectContainmentStage(stage)}
                              className={`py-1.5 rounded-lg border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {CONTAINMENT_STAGE_DESC[containmentStage]}
                      </p>
                    </section>
                  )}
                </>
              )}

              {/* TAB 3: SOCAVONES (Mapeo real + Reparación + Catálogo Local / Exterior sin saturar) */}
              {dockTab === 'socavones' && (
                <>
                  {/* Clean Sub-Switch preventing vertical overload */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
                      <button
                        type="button"
                        onClick={() => setSocavonSubTab('puntos')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          socavonSubTab === 'puntos'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Mapeados ({activeSocavonesCount}/{socavones.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSocavonSubTab('materiales')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          socavonSubTab === 'materiales'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Materiales y compra
                      </button>
                    </div>

                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={onToggleShowSocavonLabels}
                        title={
                          showSocavonLabels
                            ? 'Ocultar etiquetas de socavones'
                            : 'Mostrar etiquetas de socavones'
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-medium cursor-pointer transition-colors ${
                          showSocavonLabels
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span>Etiquetas</span>
                      </button>

                      <button
                        type="button"
                        onClick={onToggleShowSocavones}
                        title={showSocavones ? 'Ocultar socavones en 3D' : 'Mostrar socavones en 3D'}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-[10.5px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        {showSocavones ? (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>3D</span>
                      </button>
                    </div>
                  </div>

                  {socavonSubTab === 'puntos' ? (
                    <div className="space-y-2">
                      <div className="space-y-1">
                        {socavones.map((soc) => {
                          const isRepaired = repairedSocavonIds.includes(soc.id);
                          const isSelected = selectedSocavon?.id === soc.id;
                          return (
                            <div
                              key={soc.id}
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
                                isSelected
                                  ? 'bg-slate-50 border-slate-300'
                                  : 'bg-white border-slate-200/80 hover:border-slate-300'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSocavonId(soc.id);
                                  onFocusSocavon(soc);
                                }}
                                className="flex-1 min-w-0 text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      isRepaired
                                        ? 'bg-emerald-500'
                                        : soc.severity === 'critico'
                                          ? 'bg-rose-600'
                                          : 'bg-amber-500'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span className="text-[11.5px] font-semibold text-slate-900 truncate">
                                    {soc.name}
                                  </span>
                                </div>
                                <div className="text-[10.5px] text-slate-500 truncate pl-3">
                                  {soc.street} · Prof. {soc.depthM} m
                                </div>
                                {!isRepaired && <div className="text-[10.5px] text-amber-700 pl-3">Radio simulado: {getSocavonSafetyRadiusM(soc).toFixed(1)} m</div>}
                              </button>

                              <button
                                type="button"
                                onClick={() => onToggleRepairSocavon(soc.id)}
                                className={`shrink-0 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                                  isRepaired
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                                }`}
                              >
                                {isRepaired ? 'Reparado' : 'Reparar'}
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {selectedSocavon && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-800 truncate">
                              {selectedSocavon.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setFilterBySocavon(true);
                                setSocavonSubTab('materiales');
                              }}
                              className="text-[10.5px] font-semibold text-sky-600 hover:text-sky-700 shrink-0 cursor-pointer"
                            >
                              Ver materiales →
                            </button>
                          </div>
                          <p className="text-[10.5px] text-slate-600 leading-snug">
                            {selectedSocavon.cause}
                          </p>
                          <div className="text-[10px] text-slate-400">
                            Fuente: {selectedSocavon.source}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Clean Material Catalog: Local Ecuador vs. International Import */
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setMaterialOriginFilter('local')}
                          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                            materialOriginFilter === 'local'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Local · Ecuador</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setMaterialOriginFilter('importado')}
                          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                            materialOriginFilter === 'importado'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Importación · Exterior</span>
                        </button>
                      </div>

                      {filterBySocavon && selectedSocavon && (
                        <div className="flex items-center justify-between text-[10.5px] px-2 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200/70">
                          <span className="truncate">
                            Recomendados para: <strong>{selectedSocavon.name}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setFilterBySocavon(false)}
                            className="font-semibold underline ml-2 shrink-0 cursor-pointer"
                          >
                            Ver todos
                          </button>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        {visibleMaterials.map((mat) => (
                          <div
                            key={mat.id}
                            className="rounded-xl border border-slate-200/90 bg-white p-2.5 space-y-1"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[11.5px] font-semibold text-slate-900 leading-tight">
                                  {mat.name}
                                </div>
                                <div className="text-[10.5px] text-slate-500">
                                  {mat.supplier} · {mat.country}
                                </div>
                              </div>
                              <a
                                href={mat.websiteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10.5px] font-semibold transition-colors"
                              >
                                <span>Comprar</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            </div>

                            <p className="text-[10.5px] text-slate-600 leading-snug">{mat.useCase}</p>

                            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                              <span>
                                {mat.unitCostLabel} · {mat.leadTimeLabel}
                              </span>
                              <span className="font-mono text-slate-500">{mat.websiteLabel}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* TAB 4: RUTA (Evacuación peatonal sin cruzar el Río Pove) */}
              {dockTab === 'ruta' && (
                <section className="space-y-2.5">
                  <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-slate-900 truncate">
                        {selectedPoint.label}
                      </span>
                      <span
                        className={`text-[10.5px] font-semibold shrink-0 ${
                          route.isStartFlooded || route.startInsideSocavon ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {route.startInsideSocavon ? 'Zona de exclusión' : route.isStartFlooded ? 'Zona inundada' : 'Zona seca'}
                      </span>
                    </div>

                    {route.targetShelter ? (
                      <div className="text-[11px] text-slate-600 space-y-0.5">
                        <div>
                          Refugio seguro:{' '}
                          <strong className="text-slate-900">{route.targetShelter.name}</strong>
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          {route.distanceM} m · {route.walkMinutes} min caminando (mismo margen)
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                        <span>No se encontró una ruta candidata que evite los peligros del modelo.</span>
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500">{activeSocavonesCount} zonas de exclusión por socavones activos (radios simulados).</p>
                  {route.startInsideSocavon && <p className="text-[11px] text-rose-700">El punto seleccionado está dentro de una zona de exclusión.</p>}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (hasPlan ? onOpenModal('plan') : onGenerateAndOpenPlan())}
                      disabled={isGenerating}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-[11.5px] font-semibold transition-colors cursor-pointer"
                    >
                      {hasPlan ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {isGenerating
                          ? 'Generando plan...'
                          : hasPlan
                            ? 'Ver Plan de Evacuación'
                            : 'Generar Plan de Evacuación'}
                      </span>
                    </button>

                    {!isDefaultPoint && (
                      <button
                        type="button"
                        onClick={onResetDefaultPoint}
                        title="Volver al punto base de Barrio Zaracay"
                        className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
