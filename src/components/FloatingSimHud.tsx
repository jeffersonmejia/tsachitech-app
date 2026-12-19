import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Bus,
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
import { CameraPresetId } from './TerrainViewport3D';
import { ContainmentStage } from '../sim/poveContainmentBuilder';
import {
  MaterialOrigin,
  REPAIR_MATERIALS,
  STRUCTURAL_TEST_SPECS,
  SocavonPointDanger,
  SocavonRecord,
  StructuralEvaluationResult,
  StructuralTestId,
} from '../data/socavonesAndMaterials';
import type { BusScenarioMode } from '../sim/busSocavonScenario';

const BUS_SCENARIO_OPTIONS: Array<{
  id: BusScenarioMode;
  label: string;
  desc: string;
}> = [
  {
    id: 'colapso_bus',
    label: '1. Colapso',
    desc: 'Caso real Flota Imbabura (Disco 34 · IAA-2586): la calzada cede al milímetro al pasar el bus y cae de nariz.',
  },
  {
    id: 'alerta_1km',
    label: '2. Holgura',
    desc: 'Socavón ya abierto: la alerta suena a 1 km y Flota Imbabura frena progresivo con amplia holgura lejos del borde.',
  },
  {
    id: 'frenado_preventivo',
    label: '3. A 350 m',
    desc: 'Aviso preventivo a 350 m del socavón y frenado seguro antes del borde.',
  },
];

export type ActiveModalId = 'clima' | 'plan' | 'info' | null;
type DockTabId = 'simular' | 'obras' | 'socavones' | 'ruta';

const CAMERA_OPTIONS: { id: CameraPresetId; label: string; Icon: typeof Eye }[] = [
  { id: 'rio_pove', label: 'Río Pove', Icon: Waves },
  { id: 'sueno_bolivar', label: 'Sueño de Bolívar', Icon: Landmark },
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
  selectedPointSocavonDanger?: SocavonPointDanger;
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
  onToggleShowSocavones: () => void;
  onFocusSocavon: (socavon: SocavonRecord) => void;
  selectedBusMode: BusScenarioMode;
  activeBusSocavonId?: string | null;
  onSelectBusMode: (mode: BusScenarioMode) => void;
  onStartBusScenario: (mode?: BusScenarioMode, socavonId?: string) => void;
  onStopBusScenario?: () => void;
  busScenarioActive?: boolean;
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
  selectedPointSocavonDanger,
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
  onToggleShowSocavones,
  onFocusSocavon,
  selectedBusMode,
  activeBusSocavonId = null,
  onSelectBusMode,
  onStartBusScenario,
  onStopBusScenario,
  busScenarioActive = false,
}: FloatingSimHudProps) {
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const [dockTab, setDockTab] = useState<DockTabId>('simular');
  const [socavonSubTab, setSocavonSubTab] = useState<'puntos' | 'materiales'>('puntos');
  const [selectedSocavonId, setSelectedSocavonId] = useState<string>(socavones[0]?.id ?? '');
  const [materialOriginFilter, setMaterialOriginFilter] = useState<MaterialOrigin>('local');
  const [filterBySocavon, setFilterBySocavon] = useState(false);

  const bottomBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocPointerDown = (ev: PointerEvent) => {
      if (bottomBarRef.current && !bottomBarRef.current.contains(ev.target as Node)) {
        setCameraMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onDocPointerDown);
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
      ? 'text-rose-200 bg-rose-950/65 border-rose-500/35'
      : structuralEval.status === 'fisurado'
        ? 'text-amber-200 bg-amber-950/65 border-amber-500/35'
        : 'text-emerald-200 bg-emerald-950/65 border-emerald-500/35';

  const riskTone =
    hydrology.inamhi.level === 'critico' || hydrology.inamhi.level === 'muy_alto'
      ? 'text-rose-400'
      : hydrology.inamhi.level === 'alto'
        ? 'text-amber-400'
        : 'text-emerald-400';

  return (
    <>
      {/* ZERO TOP CONTROLS: Minimalist Pitch-Black Bottom Bar + Upward Popovers */}
      <aside
        aria-label="Controles del simulador"
        className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 max-w-[calc(100vw-2rem)]"
      >
        <div ref={bottomBarRef} className="pointer-events-none flex flex-col items-center gap-2">
          {/* Subtle Auto-Tour Stop Caption directly above bottom bar */}
          {autoTourActive && tourStopInfo && !cameraMenuOpen && !dockExpanded && (
            <div className="pointer-events-auto px-3 py-1 rounded-full bg-[#090B10]/94 text-white border border-white/12 text-[10.5px] flex items-center gap-2 shadow-lg">
              <span className="font-semibold">{tourStopInfo.label}</span>
              <span className="text-white/35">·</span>
              <span className="text-white/65 truncate max-w-[220px]">{tourStopInfo.subtitle}</span>
            </div>
          )}

          {/* Camera Views Popover opening UPWARD (Minimalist Black) */}
          {cameraMenuOpen && !dockExpanded && (
            <div className="pointer-events-auto w-[260px] bg-[#090B10]/96 text-white border border-white/12 rounded-2xl p-2 shadow-[0_22px_52px_-12px_rgba(0,0,0,0.82)]">
              <div className="px-2 pb-1.5 mb-1 border-b border-white/10 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  Vistas
                </span>
                {onOpenBomboliView && (
                  <button
                    type="button"
                    onClick={() => {
                      setCameraMenuOpen(false);
                      onOpenBomboliView();
                    }}
                    className="text-[10px] font-medium text-white/75 hover:text-white cursor-pointer"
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
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-white/16 text-white border border-white/20'
                          : 'text-white/65 hover:bg-white/[0.07] hover:text-white border border-transparent'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Minimalist Pitch-Black Controles Drawer opening UPWARD */}
          {dockExpanded && (
            <div className="pointer-events-auto w-[min(348px,calc(100vw-2rem))] bg-[#090B10]/96 text-white border border-white/12 rounded-2xl shadow-[0_24px_58px_-14px_rgba(0,0,0,0.86)] overflow-hidden flex flex-col">
              {/* Minimalist Header */}
              <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[12px] font-semibold tracking-tight text-white">
                    Controles
                  </span>
                  <span className="text-white/25 text-[10px]">·</span>
                  <span className={`text-[11px] font-medium truncate ${riskTone}`}>
                    {hydrology.inamhi.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onToggleDock}
                  aria-label="Contraer controles"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-medium text-white/55 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Minimalist 4-Tab Segmented Bar */}
              <div
                role="tablist"
                aria-label="Secciones de control"
                className="grid grid-cols-4 gap-1 p-1.5 bg-black/40 border-b border-white/8"
              >
                {(
                  [
                    { id: 'simular', label: 'Clima', Icon: CloudRain },
                    { id: 'obras', label: 'Obras', Icon: Hammer },
                    { id: 'socavones', label: 'Socavón', Icon: Wrench },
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
                      className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-xl text-[11px] font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-white/14 text-white border border-white/15'
                          : 'text-white/50 hover:text-white/85 border border-transparent'
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Minimalist Tab Content */}
              <div className="p-3.5 space-y-3 max-h-[min(54vh,380px)] overflow-y-auto">
                {/* TAB 1: CLIMA / SIMULAR */}
                {dockTab === 'simular' && (
                  <>
                    <section className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-medium text-white/45 uppercase tracking-wider">
                          Escenario
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenModal('clima')}
                          className="text-[10.5px] font-medium text-white/60 hover:text-white cursor-pointer"
                        >
                          Avanzado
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
                              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white/18 text-white border-white/30'
                                  : 'bg-white/[0.03] text-white/65 border-white/10 hover:bg-white/[0.08] hover:text-white'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    <section className="space-y-1.5 pt-2 border-t border-white/8">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-white/65">Lluvia 24 h</span>
                        <span className="font-mono font-semibold text-white">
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
                        className="w-full h-1 accent-white cursor-pointer"
                      />
                      <div className="grid grid-cols-3 gap-2 text-[10px] text-white/45 pt-0.5">
                        <div>
                          Suelo <strong className="text-white/85">{Math.round(conditions.soilSaturationPct)}%</strong>
                        </div>
                        <div className="text-center">
                          Ductos <strong className="text-white/85">{Math.round(conditions.culvertBlockagePct)}%</strong>
                        </div>
                        <div className="text-right">
                          Inundado <strong className="text-white/85">{flood.floodedPercent.toFixed(0)}%</strong>
                        </div>
                      </div>
                    </section>

                    <section className="space-y-1.5 pt-2 border-t border-white/8">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-[11px] text-white/65">
                          <Clock className="w-3 h-3 text-white/45" aria-hidden="true" />
                          <span>Hora</span>
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-white">
                          {formatHourClock(activeHour)}{' '}
                          <span className="font-sans text-[10px] font-normal text-white/45">
                            {manualHour === null ? 'EC' : 'Manual'}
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
                        className="w-full h-1 accent-white cursor-pointer"
                      />
                      <div className="grid grid-cols-5 gap-1">
                        <button
                          type="button"
                          onClick={() => onChangeManualHour(null)}
                          className={`py-1 rounded-lg border text-[10px] font-medium transition-colors cursor-pointer ${
                            manualHour === null
                              ? 'bg-white/18 text-white border-white/25'
                              : 'bg-white/[0.03] text-white/55 border-white/10 hover:text-white'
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
                              className={`py-1 rounded-lg border text-[10px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white/18 text-white border-white/25'
                                  : 'bg-white/[0.03] text-white/55 border-white/10 hover:text-white'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {weatherDays.length > 0 && (
                      <section className="space-y-1.5 pt-2 border-t border-white/8">
                        <span className="text-[10.5px] font-medium text-white/45 uppercase tracking-wider">
                          Pronóstico 72 h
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
                                    ? 'bg-white/18 text-white border-white/30'
                                    : 'bg-white/[0.03] text-white/65 border-white/10 hover:bg-white/[0.07]'
                                }`}
                              >
                                <div className="text-[9.5px] opacity-65 truncate">{day.label}</div>
                                <div className="text-[11px] font-mono font-semibold">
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

                {/* TAB 2: OBRAS */}
                {dockTab === 'obras' && (
                  <>
                    <section className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-medium text-white/45 uppercase tracking-wider">
                          Contención Río Pove
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectCameraPreset('contencion')}
                          className="text-[10.5px] font-medium text-white/65 hover:text-white cursor-pointer"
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
                              className={`py-1.5 px-1 rounded-xl border text-[10.5px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white/18 text-white border-white/30'
                                  : 'bg-white/[0.03] text-white/60 border-white/10 hover:text-white'
                              }`}
                            >
                              {spec.shortLabel}
                            </button>
                          );
                        })}
                      </div>

                      <div className={`rounded-xl border p-2.5 space-y-2 ${statusTone}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold">
                            {structuralEval.status === 'falla' || structuralEval.status === 'fisurado' ? (
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{structuralEval.statusLabel}</span>
                          </span>
                          <span className="font-mono text-[10.5px] font-bold">
                            FS {structuralEval.safetyFactor.toFixed(2)}
                          </span>
                        </div>

                        <p className="text-[10.5px] leading-snug opacity-85">{structuralEval.summary}</p>

                        <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/12 text-[10px]">
                          <div>
                            <div className="opacity-65">Subpresión</div>
                            <div className="font-mono font-semibold">{structuralEval.hydrostaticKpa} kPa</div>
                          </div>
                          <div>
                            <div className="opacity-65">Socavación</div>
                            <div className="font-mono font-semibold">{structuralEval.scourDepthM} m</div>
                          </div>
                          <div>
                            <div className="opacity-65">Crecida neta</div>
                            <div className="font-mono font-semibold">+{structuralEval.effectiveRiseM} m</div>
                          </div>
                        </div>

                        {structureTestMode === 'hormigon_rigido' && targetScenarioId !== 'nino_fuerte' && (
                          <button
                            type="button"
                            onClick={() => onSelectScenario('nino_fuerte')}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-white/15 hover:bg-white/22 text-white text-[10.5px] font-semibold transition-colors cursor-pointer"
                          >
                            Probar con El Niño Fuerte
                          </button>
                        )}
                      </div>
                    </section>

                    {onSelectContainmentStage && structureTestMode !== 'hormigon_rigido' && (
                      <section className="space-y-1.5 pt-2 border-t border-white/8">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="text-white/45 uppercase tracking-wider">Etapas 3D</span>
                          <span className="font-mono text-white/75">{containmentStage}/5</span>
                        </div>
                        <div className="grid grid-cols-6 gap-1">
                          {CONTAINMENT_STAGE_LABELS.map(({ stage, label }) => {
                            const active = containmentStage === stage;
                            return (
                              <button
                                key={stage}
                                type="button"
                                onClick={() => onSelectContainmentStage(stage)}
                                className={`py-1.5 rounded-lg border text-[10.5px] font-mono font-semibold transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-white/18 text-white border-white/30'
                                    : 'bg-white/[0.03] text-white/60 border-white/10 hover:text-white'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[10.5px] text-white/60">
                          {CONTAINMENT_STAGE_DESC[containmentStage]}
                        </p>
                      </section>
                    )}
                  </>
                )}

                {/* TAB 3: SOCAVONES */}
                {dockTab === 'socavones' && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex rounded-xl bg-white/[0.05] border border-white/8 p-0.5">
                        <button
                          type="button"
                          onClick={() => setSocavonSubTab('puntos')}
                          className={`px-2.5 py-1 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${
                            socavonSubTab === 'puntos'
                              ? 'bg-white/16 text-white'
                              : 'text-white/50 hover:text-white'
                          }`}
                        >
                          Puntos ({activeSocavonesCount}/{socavones.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSocavonSubTab('materiales')}
                          className={`px-2.5 py-1 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${
                            socavonSubTab === 'materiales'
                              ? 'bg-white/16 text-white'
                              : 'text-white/50 hover:text-white'
                          }`}
                        >
                          Materiales
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={onToggleShowSocavones}
                        title={showSocavones ? 'Ocultar socavones en 3D' : 'Mostrar socavones en 3D'}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/10 text-[10px] font-medium text-white/55 hover:text-white cursor-pointer"
                      >
                        {showSocavones ? (
                          <Eye className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <EyeOff className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>3D</span>
                      </button>
                    </div>

                    {socavonSubTab === 'puntos' ? (
                      <div className="space-y-2.5">
                        {/* Flota Imbabura Bus Simulator right inside Controles -> Socavón */}
                        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1.5 text-[9.5px] font-semibold text-white/75 uppercase tracking-wider">
                              <Bus className="w-3 h-3 text-rose-400" aria-hidden="true" />
                              <span>Flota Imbabura · Disco 34 (IAA-2586)</span>
                            </div>
                            {busScenarioActive && onStopBusScenario && (
                              <button
                                type="button"
                                onClick={onStopBusScenario}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600/90 hover:bg-rose-500 text-white text-[9.5px] font-semibold cursor-pointer"
                              >
                                <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                <span>Detener</span>
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            {BUS_SCENARIO_OPTIONS.map((opt) => {
                              const active = selectedBusMode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => onSelectBusMode(opt.id)}
                                  className={`py-1.5 px-1.5 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-white/18 text-white border-white/30'
                                      : 'bg-white/[0.03] text-white/60 border-white/10 hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                          <p className="text-[10px] text-white/60 leading-snug">
                            {BUS_SCENARIO_OPTIONS.find((o) => o.id === selectedBusMode)?.desc}
                          </p>
                        </div>

                        <div className="space-y-1">
                          {socavones.map((soc) => {
                            const isRunningHere = busScenarioActive && activeBusSocavonId === soc.id;
                            const isSelected = selectedSocavon?.id === soc.id;
                            const isSuenoBolivar = soc.id === 'socavon_sueno_bolivar';
                            return (
                              <div
                                key={soc.id}
                                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
                                  isRunningHere
                                    ? 'bg-rose-950/60 border-rose-500/50'
                                    : isSuenoBolivar
                                      ? 'bg-rose-950/25 border-rose-400/30 hover:border-rose-400/55'
                                      : isSelected
                                        ? 'bg-white/[0.08] border-white/20'
                                        : 'bg-white/[0.03] border-white/8 hover:border-white/15'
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
                                        soc.severity === 'critico' ? 'bg-rose-500' : 'bg-amber-400'
                                      }`}
                                      aria-hidden="true"
                                    />
                                    <span className="text-[11px] font-semibold text-white truncate">
                                      {soc.name}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-white/50 truncate pl-3">
                                    {isSuenoBolivar
                                      ? `Caso real · Prof. ${soc.depthM} m · Ø ${soc.diameterM} m`
                                      : `${soc.street} · Prof. ${soc.depthM} m`}
                                  </div>
                                </button>

                                {isSuenoBolivar ? (
                                  <div className="shrink-0 flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedSocavonId(soc.id);
                                        if (isRunningHere && selectedBusMode === 'colapso_bus' && onStopBusScenario) {
                                          onStopBusScenario();
                                        } else {
                                          onSelectBusMode('colapso_bus');
                                          onStartBusScenario('colapso_bus', soc.id);
                                        }
                                      }}
                                      title="Escenario 1: Colapso al paso de Flota Imbabura"
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[9.5px] font-semibold border transition-colors cursor-pointer ${
                                        isRunningHere && selectedBusMode === 'colapso_bus'
                                          ? 'bg-rose-600 text-white border-rose-300'
                                          : 'bg-rose-600/80 text-white border-rose-400/50 hover:bg-rose-600'
                                      }`}
                                    >
                                      {isRunningHere && selectedBusMode === 'colapso_bus' ? (
                                        <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                      ) : (
                                        <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                      )}
                                      <span>Colapso</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedSocavonId(soc.id);
                                        if (isRunningHere && selectedBusMode === 'alerta_1km' && onStopBusScenario) {
                                          onStopBusScenario();
                                        } else {
                                          onSelectBusMode('alerta_1km');
                                          onStartBusScenario('alerta_1km', soc.id);
                                        }
                                      }}
                                      title="Escenario 2: Socavón ya abierto + alerta temprana con frenado progresivo y holgura"
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[9.5px] font-semibold border transition-colors cursor-pointer ${
                                        isRunningHere && selectedBusMode === 'alerta_1km'
                                          ? 'bg-emerald-500 text-slate-950 border-emerald-200'
                                          : 'bg-emerald-600/80 text-white border-emerald-400/50 hover:bg-emerald-500'
                                      }`}
                                    >
                                      {isRunningHere && selectedBusMode === 'alerta_1km' ? (
                                        <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                      ) : (
                                        <ShieldCheck className="w-2.5 h-2.5" aria-hidden="true" />
                                      )}
                                      <span>Alerta</span>
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedSocavonId(soc.id);
                                      if (isRunningHere && onStopBusScenario) {
                                        onStopBusScenario();
                                      } else {
                                        onStartBusScenario(selectedBusMode, soc.id);
                                      }
                                    }}
                                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${
                                      isRunningHere
                                        ? 'bg-rose-600 text-white border-rose-400/60'
                                        : 'bg-white/14 text-white border-white/18 hover:bg-white/24'
                                    }`}
                                  >
                                    {isRunningHere ? (
                                      <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                    ) : (
                                      <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                    )}
                                    <span>{isRunningHere ? 'Parar' : 'Simular'}</span>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {selectedSocavon && (
                          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-white truncate">
                                {selectedSocavon.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setFilterBySocavon(true);
                                  setSocavonSubTab('materiales');
                                }}
                                className="text-[10px] font-medium text-sky-400 hover:text-sky-300 shrink-0 cursor-pointer"
                              >
                                Materiales →
                              </button>
                            </div>
                            <p className="text-[10px] text-white/65 leading-snug">
                              {selectedSocavon.cause}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMaterialOriginFilter('local')}
                            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[10.5px] font-medium transition-colors cursor-pointer ${
                              materialOriginFilter === 'local'
                                ? 'bg-white/18 text-white border-white/25'
                                : 'bg-white/[0.03] text-white/60 border-white/10 hover:text-white'
                            }`}
                          >
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            <span>Local · EC</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setMaterialOriginFilter('importado')}
                            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[10.5px] font-medium transition-colors cursor-pointer ${
                              materialOriginFilter === 'importado'
                                ? 'bg-white/18 text-white border-white/25'
                                : 'bg-white/[0.03] text-white/60 border-white/10 hover:text-white'
                            }`}
                          >
                            <Globe className="w-3 h-3" aria-hidden="true" />
                            <span>Exterior</span>
                          </button>
                        </div>

                        {filterBySocavon && selectedSocavon && (
                          <div className="flex items-center justify-between text-[10px] px-2 py-1 rounded-lg bg-sky-950/60 text-sky-200 border border-sky-500/30">
                            <span className="truncate">
                              Para: <strong>{selectedSocavon.name}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => setFilterBySocavon(false)}
                              className="font-semibold underline ml-2 shrink-0 cursor-pointer"
                            >
                              Todos
                            </button>
                          </div>
                        )}

                        <div className="space-y-1.5">
                          {visibleMaterials.map((mat) => (
                            <div
                              key={mat.id}
                              className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 space-y-1"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold text-white leading-tight">
                                    {mat.name}
                                  </div>
                                  <div className="text-[10px] text-white/50">
                                    {mat.supplier} · {mat.country}
                                  </div>
                                </div>
                                <a
                                  href={mat.websiteUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/18 text-white text-[10px] font-medium transition-colors"
                                >
                                  <span>Ver</span>
                                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                </a>
                              </div>

                              <p className="text-[10px] text-white/65 leading-snug">{mat.useCase}</p>

                              <div className="flex items-center justify-between text-[9.5px] text-white/45 pt-0.5">
                                <span>
                                  {mat.unitCostLabel} · {mat.leadTimeLabel}
                                </span>
                                <span className="font-mono">{mat.websiteLabel}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* TAB 4: RUTA */}
                {dockTab === 'ruta' && (
                  <section className="space-y-2.5">
                    {selectedPointSocavonDanger?.inDanger && selectedPointSocavonDanger.socavon && (
                      <div className="rounded-xl border border-rose-500/60 bg-rose-950/60 p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-rose-200 uppercase tracking-wide">
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
                            <span>PELIGRO · SOCAVÓN DETECTADO</span>
                          </span>
                          <span className="text-[9.5px] font-mono text-rose-200/80">
                            {selectedPointSocavonDanger.distanceM} m
                          </span>
                        </div>
                        <p className="text-[10.5px] text-rose-100/90 leading-snug">
                          <strong>{selectedPointSocavonDanger.socavon.name}</strong> (prof.{' '}
                          {selectedPointSocavonDanger.socavon.depthM} m · Ø{' '}
                          {selectedPointSocavonDanger.socavon.diameterM} m). Evita circular por esta zona.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            onStartBusScenario(
                              selectedBusMode,
                              selectedPointSocavonDanger.socavon!.id,
                            )
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-semibold transition-colors cursor-pointer"
                        >
                          <Bus className="w-3 h-3" aria-hidden="true" />
                          <span>Simular Flota Imbabura aquí</span>
                        </button>
                      </div>
                    )}

                    <div
                      className={`rounded-xl border p-2.5 space-y-1.5 ${
                        selectedPointSocavonDanger?.inDanger || route.isStartFlooded
                          ? 'border-rose-500/40 bg-rose-950/25'
                          : 'border-white/10 bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-white truncate">
                          {selectedPoint.label}
                        </span>
                        <span
                          className={`text-[10px] font-semibold shrink-0 ${
                            selectedPointSocavonDanger?.inDanger || route.isStartFlooded
                              ? 'text-rose-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {selectedPointSocavonDanger?.inDanger
                            ? 'PELIGRO · Socavón'
                            : route.isStartFlooded
                              ? 'Inundada'
                              : 'Seca'}
                        </span>
                      </div>

                      {route.targetShelter ? (
                        <div className="text-[10.5px] text-white/65 space-y-0.5">
                          <div>
                            Refugio: <strong className="text-white">{route.targetShelter.name}</strong>
                          </div>
                          <div className="text-[10px] text-white/50">
                            {route.distanceM} m · {route.walkMinutes} min a pie
                          </div>
                        </div>
                      ) : (
                        <div className="text-[10.5px] text-white/55 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                          <span>Toca una calle en 3D para trazar la ruta.</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => (hasPlan ? onOpenModal('plan') : onGenerateAndOpenPlan())}
                        disabled={isGenerating}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/14 hover:bg-white/22 disabled:opacity-60 text-white text-[11px] font-semibold border border-white/15 transition-colors cursor-pointer"
                      >
                        {hasPlan ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isGenerating
                            ? 'Generando...'
                            : hasPlan
                              ? 'Ver plan'
                              : 'Generar plan'}
                        </span>
                      </button>

                      {!isDefaultPoint && (
                        <button
                          type="button"
                          onClick={onResetDefaultPoint}
                          title="Volver al punto base"
                          className="p-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/10 text-white/75 cursor-pointer"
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

          {/* ULTRA-MINIMALIST PURE BLACK BOTTOM BAR */}
          <div className="pointer-events-auto flex items-center gap-1 px-1.5 py-1.5 rounded-full bg-[#090B10]/95 text-white border border-white/12 shadow-[0_18px_42px_-10px_rgba(0,0,0,0.82)]">
            <button
              type="button"
              onClick={() => {
                setCameraMenuOpen(false);
                onToggleDock();
              }}
              aria-expanded={dockExpanded}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                dockExpanded
                  ? 'bg-white/18 text-white'
                  : 'bg-white/[0.07] hover:bg-white/14 text-white/95'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-white/80" aria-hidden="true" />
              <span>Controles</span>
              <span className="text-[10px] font-mono text-white/50 pl-1 hidden sm:inline">
                +{hydrology.riverRiseM.toFixed(1)}m
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (dockExpanded) onToggleDock();
                setCameraMenuOpen((v) => !v);
              }}
              title="Cambiar vista de cámara"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                cameraMenuOpen
                  ? 'bg-white/18 text-white'
                  : 'text-white/70 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{activeCameraLabel}</span>
            </button>

            {onToggleAutoShowcase && (
              <button
                type="button"
                onClick={onToggleAutoShowcase}
                title="Presentación automática"
                aria-label={autoShowcaseActive ? 'Detener presentación' : 'Iniciar presentación'}
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  autoShowcaseActive
                    ? 'bg-sky-500/25 text-sky-300'
                    : 'text-white/65 hover:bg-white/10 hover:text-white'
                }`}
              >
                {autoShowcaseActive ? (
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleAutoTour}
              title="Recorrido orbital 3D"
              aria-label="Recorrido orbital"
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                autoTourActive
                  ? 'bg-emerald-500/25 text-emerald-300'
                  : 'text-white/65 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenAndroidApp}
              title="App ciudadana y QR"
              aria-label="Abrir App ciudadana"
              className="p-1.5 rounded-full text-white/65 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Silenciar audio' : 'Activar audio'}
              aria-label={soundEnabled ? 'Silenciar audio' : 'Activar audio'}
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-white/16 text-white'
                  : 'text-white/60 hover:bg-white/10 hover:text-white'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenModal('info')}
              title="Información técnica"
              aria-label="Información técnica"
              className="p-1.5 rounded-full text-white/60 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
