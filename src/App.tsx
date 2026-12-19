import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CACHED_WEATHER_FORECAST,
  LiveCurrentWeather,
  SHELTERS,
  WeatherDayForecast,
  ZARACAY_DEFAULT_POINT,
} from './data/santoDomingoData';
import {
  SCENARIO_PRESETS,
  ScenarioId,
  SimulationConditions,
  buildConditionsFromWeatherDay,
  classifyInamhiLitoral,
  computeHydrologySummary,
} from './sim/inamhi';
import {
  buildSantoDomingoTerrain,
  getScenarioFloodResult,
  gridToLatLon,
  latLonToGrid,
} from './sim/hydrology';
import { findSafeEvacuationRoute } from './sim/routing';
import { ZaracayAmbientAudio } from './sim/ambientAudio';
import { computeMitigatedRiverRiseM, stepProgressiveConditions } from './sim/floodPhysics';
import { AUTO_TOUR_STOPS } from './sim/cameraTour';
import { CameraPresetId, TerrainViewport3D } from './components/TerrainViewport3D';
import { ActiveModalId, FloatingSimHud } from './components/FloatingSimHud';
import { EvacuationPlanData, SimModals } from './components/SimModals';
import { AndroidApkMaterial3Modal } from './components/AndroidApkMaterial3Modal';
import { GoogleMapsRadarPanel } from './components/GoogleMapsRadarPanel';
import { BomboliIntroOverlay } from './components/BomboliIntroOverlay';
import { AutoShowcaseNarrator } from './components/AutoShowcaseNarrator';
import {
  GtaIphoneAlertWidget,
  unlockEmergencyAlertAudio,
} from './components/GtaIphoneAlertWidget';
import {
  BUS_SCENARIO_TARGET,
  INITIAL_BUS_SCENARIO_TELEMETRY,
  evaluateBusSocavonScenario,
  type BusScenarioMode,
  type BusSocavonTelemetry,
} from './sim/busSocavonScenario';
import {
  AUTO_IDLE_START_SEC,
  AUTO_SHOWCASE_CHAPTERS,
  AUTO_SHOWCASE_TOTAL_SEC,
  getShowcaseChapterAt,
} from './data/autoShowcaseScript';
import type { ContainmentStage } from './sim/poveContainmentBuilder';
import {
  STRUCTURAL_TEST_SPECS,
  ZARACAY_SOCAVONES,
  detectSocavonDangerAtPoint,
  evaluateStructuralResistance,
  type SocavonRecord,
  type StructuralTestId,
} from './data/socavonesAndMaterials';

type WeatherDayWithInamhi = WeatherDayForecast & {
  inamhi: ReturnType<typeof classifyInamhiLitoral>;
};

export default function App() {
  const [terrain, setTerrain] = useState(() => buildSantoDomingoTerrain());
  const [elevationStatus, setElevationStatus] = useState<'loading' | 'copernicus' | 'offline'>(
    'loading',
  );

  const [conditions, setConditions] = useState<SimulationConditions>(
    SCENARIO_PRESETS.normal.conditions,
  );
  const [targetConditions, setTargetConditions] = useState<SimulationConditions>(
    SCENARIO_PRESETS.normal.conditions,
  );
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('panoramica');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [autoTourActive, setAutoTourActive] = useState(false);
  const [tourStopInfo, setTourStopInfo] = useState<{ label: string; subtitle: string } | null>(
    null,
  );
  const [introPhase, setIntroPhase] = useState<'bomboli' | 'flying' | 'active'>('bomboli');
  const [focusMarkerTrigger, setFocusMarkerTrigger] = useState(0);
  const [focusSocavonId, setFocusSocavonId] = useState<string | null>(null);
  const [focusSocavonTrigger, setFocusSocavonTrigger] = useState(0);
  const [activeModal, setActiveModal] = useState<ActiveModalId>(null);
  const [fullscreenMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    const pathname = window.location.pathname.toLowerCase();
    if (pathname === '/pwa' || pathname.startsWith('/pwa/')) return true;
    const params = new URLSearchParams(window.location.search);
    const appParam = params.get('app');
    if (appParam === 'pwa' || appParam === 'android') return true;
    if (window.location.hash.toLowerCase().includes('pwa')) return true;
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    return isStandalone && window.innerWidth < 768;
  });
  const [androidModalOpen, setAndroidModalOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    const pathname = window.location.pathname.toLowerCase();
    if (pathname === '/pwa' || pathname.startsWith('/pwa/')) return true;
    const params = new URLSearchParams(window.location.search);
    const appParam = params.get('app');
    return appParam === 'pwa' || appParam === 'android' || window.location.hash.toLowerCase().includes('pwa');
  });
  const [dockExpanded, setDockExpanded] = useState(false);
  const [radarOpen, setRadarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  // 7-second Cerro Bombolí auto-start + 5-minute (300 s) synchronized autonomous tour
  const [autoModeEnabled, setAutoModeEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem('zaracay_auto_showcase_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [autoShowcaseActive, setAutoShowcaseActive] = useState(false);
  const [autoShowcasePaused, setAutoShowcasePaused] = useState(false);
  const [autoShowcaseElapsedSec, setAutoShowcaseElapsedSec] = useState(0);
  const [idleCountdownSec, setIdleCountdownSec] = useState<number | null>(AUTO_IDLE_START_SEC);
  const [manualContainmentStage, setManualContainmentStage] = useState<ContainmentStage>(0);
  const [manualHour, setManualHour] = useState<number | null>(null);
  const [structureTestMode, setStructureTestMode] = useState<StructuralTestId>('ninguna');
  const [repairedSocavonIds, setRepairedSocavonIds] = useState<string[]>([]);
  const [showSocavones, setShowSocavones] = useState(true);
  const [selectedBusMode, setSelectedBusMode] = useState<BusScenarioMode>('colapso_bus');
  const [busScenario, setBusScenario] = useState<BusSocavonTelemetry>(
    INITIAL_BUS_SCENARIO_TELEMETRY,
  );
  const busScenarioRunSeqRef = useRef(0);
  const activeBusModeRef = useRef<BusScenarioMode>('colapso_bus');
  const activeBusSocavonIdRef = useRef<string>(BUS_SCENARIO_TARGET.socavonId);
  const [busScenarioRunId, setBusScenarioRunId] = useState(0);
  const lastAppliedShowcaseStepRef = useRef<string>('');
  const showcaseFinishedRef = useRef(false);

  const handleStartBusScenario = (mode?: BusScenarioMode, socavonId?: string) => {
    const chosenMode = mode ?? selectedBusMode;
    const chosenSocavonId = socavonId ?? BUS_SCENARIO_TARGET.socavonId;
    activeBusModeRef.current = chosenMode;
    activeBusSocavonIdRef.current = chosenSocavonId;
    setSelectedBusMode(chosenMode);
    unlockEmergencyAlertAudio();
    setShowSocavones(true);
    setRepairedSocavonIds((prev) => prev.filter((id) => id !== chosenSocavonId));
    setAutoTourActive(false);
    setTourStopInfo(null);
    setAutoShowcaseActive(false);
    setAutoShowcasePaused(false);
    setDockExpanded(false);
    setActiveModal(null);
    setAndroidModalOpen(false);
    setRadarOpen(true);
    setIntroPhase('active');
    busScenarioRunSeqRef.current += 1;
    setBusScenario(evaluateBusSocavonScenario(0, chosenMode, chosenSocavonId));
    setBusScenarioRunId(busScenarioRunSeqRef.current);
  };

  const handleStopBusScenario = () => {
    setBusScenarioRunId(0);
    setBusScenario(INITIAL_BUS_SCENARIO_TELEMETRY);
  };

  useEffect(() => {
    if (busScenarioRunId === 0) return;
    const startMs = performance.now();
    const activeMode = activeBusModeRef.current;
    const activeSocId = activeBusSocavonIdRef.current;
    const id = window.setInterval(() => {
      const elapsedSec = (performance.now() - startMs) / 1000;
      const next = evaluateBusSocavonScenario(elapsedSec, activeMode, activeSocId);
      setBusScenario(next);
      if (elapsedSec >= BUS_SCENARIO_TARGET.maxScenarioSec) {
        window.clearInterval(id);
      }
    }, 33);
    return () => window.clearInterval(id);
  }, [busScenarioRunId]);

  const handleToggleAutoMode = () => {
    setAutoModeEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('zaracay_auto_showcase_enabled', String(next));
      } catch {
        // Ignore storage quota / privacy restrictions
      }
      if (!next) {
        setIdleCountdownSec(null);
      }
      return next;
    });
  };

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const audioRef = useRef<ZaracayAmbientAudio | null>(null);
  const cameraZoneRef = useRef<{ x: number; z: number }>({ x: 0, z: -0.5 });
  const latestAudioStateRef = useRef({ rain24hMm: conditions.rain24hMm, riverRiseM: 0.93 });

  const [weatherDays, setWeatherDays] = useState<WeatherDayWithInamhi[]>(() =>
    CACHED_WEATHER_FORECAST.map((d) => ({
      ...d,
      inamhi: classifyInamhiLitoral(d.precipitationMm),
    })),
  );
  const [liveWeather, setLiveWeather] = useState<LiveCurrentWeather | null>(null);
  const [useLiveWeatherAtmo, setUseLiveWeatherAtmo] = useState(true);
  const [weatherSource, setWeatherSource] = useState<'live' | 'cache'>('cache');
  const [selectedWeatherDayIdx, setSelectedWeatherDayIdx] = useState<number | null>(0);
  const userOverrodeWeatherRef = useRef(false);

  const defaultCell = useMemo(
    () => latLonToGrid(ZARACAY_DEFAULT_POINT.lat, ZARACAY_DEFAULT_POINT.lon, terrain.bounds),
    [terrain.bounds],
  );
  const [isDefaultPoint, setIsDefaultPoint] = useState(true);
  const [selectedPoint, setSelectedPoint] = useState<{
    row: number;
    col: number;
    lat: number;
    lon: number;
    label: string;
    worldPos?: [number, number, number];
  }>({
    row: defaultCell.row,
    col: defaultCell.col,
    lat: ZARACAY_DEFAULT_POINT.lat,
    lon: ZARACAY_DEFAULT_POINT.lon,
    label: ZARACAY_DEFAULT_POINT.name,
  });

  const [evacuationPlan, setEvacuationPlan] = useState<EvacuationPlanData | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    const audio = new ZaracayAmbientAudio();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/weather')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Weather fetch failed'))))
      .then(
        (data: {
          source?: 'live' | 'cache';
          current?: LiveCurrentWeather;
          days?: WeatherDayWithInamhi[];
        }) => {
          if (!active || !data.days || data.days.length === 0) return;
          setWeatherDays(data.days);
          setWeatherSource(data.source ?? 'cache');
          if (data.current) {
            setLiveWeather(data.current);
          }

          // Apply today's actual live Santo Domingo weather immediately on load unless the user already picked a preset
          if (!userOverrodeWeatherRef.current) {
            const today = data.days[0];
            const liveRainMmHr = data.current?.precipitationMmHr ?? 0;
            const effectiveRain24h =
              liveRainMmHr >= 0.2
                ? Math.max(today.precipitationMm, Math.min(85, 16 + liveRainMmHr * 6))
                : today.precipitationMm;
            const liveTodayConditions = buildConditionsFromWeatherDay(
              effectiveRain24h,
              today.soilMoisturePct,
              12,
              14,
            );
            setConditions(liveTodayConditions);
            setTargetConditions(liveTodayConditions);
            setSelectedWeatherDayIdx(0);
            setUseLiveWeatherAtmo(true);
          }
        },
      )
      .catch(() => {
        // Keep pre-cached forecast silently
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/elevation')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Elevation fetch failed'))))
      .then((data: { rows?: number; cols?: number; elevations?: number[] }) => {
        if (
          !active ||
          data.rows !== 24 ||
          data.cols !== 24 ||
          !Array.isArray(data.elevations) ||
          data.elevations.length !== 24 * 24 ||
          data.elevations.some((value) => !Number.isFinite(value))
        ) {
          if (active) setElevationStatus('offline');
          return;
        }
        setTerrain(
          buildSantoDomingoTerrain(
            data as { rows: number; cols: number; elevations: number[] },
          ),
        );
        setElevationStatus('copernicus');
      })
      .catch(() => {
        if (active) setElevationStatus('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  const isRampingScenario =
    Math.abs(conditions.rain24hMm - targetConditions.rain24hMm) >= 0.05 ||
    Math.abs(conditions.soilSaturationPct - targetConditions.soilSaturationPct) >= 0.05 ||
    Math.abs(conditions.culvertBlockagePct - targetConditions.culvertBlockagePct) >= 0.05 ||
    Math.abs(conditions.upstreamInflowPct - targetConditions.upstreamInflowPct) >= 0.05;

  // Smoothly ramp precipitation, soil saturation, culvert blockage, and river surge over ~4.5s
  useEffect(() => {
    if (!isRampingScenario) return;
    let lastTickMs = performance.now();
    const timerId = window.setInterval(() => {
      const now = performance.now();
      const dtSec = Math.min(0.2, Math.max(0.02, (now - lastTickMs) / 1000));
      lastTickMs = now;
      setConditions((prev) => {
        const { next } = stepProgressiveConditions(prev, targetConditions, dtSec, 4.5);
        return next;
      });
    }, 100);
    return () => window.clearInterval(timerId);
  }, [isRampingScenario, targetConditions]);

  const showcaseState = useMemo(
    () => getShowcaseChapterAt(autoShowcaseElapsedSec),
    [autoShowcaseElapsedSec],
  );

  const activeContainmentStage: ContainmentStage = useMemo(() => {
    if (!autoShowcaseActive) return manualContainmentStage;
    const { chapter, inSecondHalf } = showcaseState;
    if (inSecondHalf && chapter.action.containmentStageAtHalf !== undefined) {
      return chapter.action.containmentStageAtHalf;
    }
    return chapter.action.containmentStage ?? 0;
  }, [autoShowcaseActive, manualContainmentStage, showcaseState]);

  const activeContainmentStepLabel = useMemo(() => {
    if (!autoShowcaseActive) return null;
    const { chapter, inSecondHalf } = showcaseState;
    if (inSecondHalf && chapter.action.stepLabelAtHalf) {
      return chapter.action.stepLabelAtHalf;
    }
    return chapter.action.stepLabel ?? null;
  }, [autoShowcaseActive, showcaseState]);

  const rawHydrology = useMemo(() => computeHydrologySummary(conditions), [conditions]);

  const effectiveStructureMode: StructuralTestId = autoShowcaseActive
    ? activeContainmentStage >= 5
      ? 'integral_5_etapas'
      : activeContainmentStage >= 1
        ? 'gaviones_pvc'
        : 'ninguna'
    : structureTestMode;

  // Real hydraulic containment: Integral 5-stage system (gabions + bypass + Waterplaza) holds Río Pove inside its channel
  const mitigatedRiverRiseM = useMemo(
    () =>
      computeMitigatedRiverRiseM(
        rawHydrology.riverRiseM,
        activeContainmentStage,
        effectiveStructureMode,
      ),
    [rawHydrology.riverRiseM, activeContainmentStage, effectiveStructureMode],
  );
  const hasContainmentMitigation = Math.abs(mitigatedRiverRiseM - rawHydrology.riverRiseM) > 0.01;

  const hydrology = useMemo(
    () => ({
      ...rawHydrology,
      riverRiseM: mitigatedRiverRiseM,
    }),
    [rawHydrology, mitigatedRiverRiseM],
  );

  latestAudioStateRef.current = {
    rain24hMm: conditions.rain24hMm,
    riverRiseM: hydrology.riverRiseM,
  };

  useEffect(() => {
    audioRef.current?.update({
      rain24hMm: conditions.rain24hMm,
      riverRiseM: hydrology.riverRiseM,
      cameraPos: cameraZoneRef.current,
    });
  }, [conditions.rain24hMm, hydrology.riverRiseM]);

  // Quantize intermediate river stage steps during progressive storm ramps for smooth flood expansion without frame drops
  const floodQueryRiseM = isRampingScenario
    ? Math.round(hydrology.riverRiseM * 16) / 16
    : hydrology.riverRiseM;

  const flood = useMemo(() => {
    const cacheKey =
      !isRampingScenario &&
      conditions.scenarioId !== 'inamhi_vivo' &&
      !hasContainmentMitigation
        ? conditions.scenarioId
        : undefined;
    return getScenarioFloodResult(terrain, floodQueryRiseM, cacheKey);
  }, [terrain, conditions.scenarioId, floodQueryRiseM, isRampingScenario, hasContainmentMitigation]);

  const route = useMemo(
    () =>
      findSafeEvacuationRoute(
        terrain,
        flood,
        selectedPoint.row,
        selectedPoint.col,
        SHELTERS,
      ),
    [terrain, flood, selectedPoint.row, selectedPoint.col],
  );

  const selectedPointSocavonDanger = useMemo(
    () =>
      detectSocavonDangerAtPoint(
        selectedPoint.lat,
        selectedPoint.lon,
        ZARACAY_SOCAVONES,
        repairedSocavonIds,
      ),
    [selectedPoint.lat, selectedPoint.lon, repairedSocavonIds],
  );

  const handleToggleSound = () => {
    const next = !soundEnabled;
    const actual = audioRef.current?.setEnabled(next) ?? false;
    setSoundEnabled(actual);
    if (actual) {
      audioRef.current?.update({
        rain24hMm: conditions.rain24hMm,
        riverRiseM: hydrology.riverRiseM,
        cameraPos: cameraZoneRef.current,
      });
    }
  };

  const handleSelectScenario = (id: Exclude<ScenarioId, 'inamhi_vivo'>) => {
    userOverrodeWeatherRef.current = true;
    setUseLiveWeatherAtmo(false);
    const nextTarget = SCENARIO_PRESETS[id].conditions;
    setTargetConditions(nextTarget);
    setConditions((prev) => ({ ...prev, scenarioId: id }));
    setSelectedWeatherDayIdx(null);
    setEvacuationPlan(null);
    setPlanError(null);
  };

  const handleSelectWeatherDay = (dayIdx: number) => {
    const day = weatherDays[dayIdx];
    if (!day) return;
    userOverrodeWeatherRef.current = true;
    setUseLiveWeatherAtmo(dayIdx === 0 && Boolean(liveWeather));
    setSelectedWeatherDayIdx(dayIdx);
    const liveRainBoost =
      dayIdx === 0 && liveWeather && liveWeather.precipitationMmHr >= 0.2
        ? Math.max(day.precipitationMm, Math.min(85, 16 + liveWeather.precipitationMmHr * 6))
        : day.precipitationMm;
    const nextTarget = buildConditionsFromWeatherDay(
      liveRainBoost,
      day.soilMoisturePct,
      targetConditions.culvertBlockagePct,
      targetConditions.upstreamInflowPct,
    );
    setTargetConditions(nextTarget);
    setConditions((prev) => ({ ...prev, scenarioId: 'inamhi_vivo' }));
    setEvacuationPlan(null);
    setPlanError(null);
  };

  const handleUpdateConditions = (patch: Partial<SimulationConditions>) => {
    userOverrodeWeatherRef.current = true;
    setConditions((prev) => {
      const merged = { ...prev, ...patch };
      setTargetConditions(merged);
      return merged;
    });
    setSelectedWeatherDayIdx(null);
    setEvacuationPlan(null);
    setPlanError(null);
  };

  const handleResetDefaultPoint = () => {
    setIsDefaultPoint(true);
    setSelectedPoint({
      row: defaultCell.row,
      col: defaultCell.col,
      lat: ZARACAY_DEFAULT_POINT.lat,
      lon: ZARACAY_DEFAULT_POINT.lon,
      label: ZARACAY_DEFAULT_POINT.name,
    });
    setEvacuationPlan(null);
    setPlanError(null);
  };

  const handleSelectCell = (row: number, col: number, focusCamera = false) => {
    const { lat, lon } = gridToLatLon(row, col, terrain.bounds);
    const street = terrain.streetNames[row * terrain.cols + col];
    const socDanger = detectSocavonDangerAtPoint(lat, lon, ZARACAY_SOCAVONES, repairedSocavonIds);
    setIsDefaultPoint(false);
    setSelectedPoint({
      row,
      col,
      lat,
      lon,
      label:
        socDanger.inDanger && socDanger.socavon
          ? `PELIGRO · Socavón (${socDanger.socavon.name})`
          : street
            ? `${street}`
            : `Zaracay (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
    });
    if (focusCamera) {
      setAutoTourActive(false);
      setTourStopInfo(null);
      setFocusMarkerTrigger((n) => n + 1);
    }
    setEvacuationPlan(null);
    setPlanError(null);
  };

  const handleSelectSocavonPoint = (socavon: SocavonRecord) => {
    const clampedLat = Math.max(
      terrain.bounds.latMin + 0.00005,
      Math.min(terrain.bounds.latMax - 0.00005, socavon.lat),
    );
    const clampedLon = Math.max(
      terrain.bounds.lonMin + 0.00005,
      Math.min(terrain.bounds.lonMax - 0.00005, socavon.lon),
    );
    const cell = latLonToGrid(clampedLat, clampedLon, terrain.bounds);
    setIsDefaultPoint(false);
    setSelectedPoint({
      row: cell.row,
      col: cell.col,
      lat: socavon.lat,
      lon: socavon.lon,
      label: `PELIGRO · Socavón (${socavon.name})`,
      worldPos: socavon.worldPos,
    });
    setEvacuationPlan(null);
    setPlanError(null);
  };

  const handleSelectCameraPreset = (preset: CameraPresetId) => {
    setAutoTourActive(false);
    setTourStopInfo(null);
    setCameraPreset(preset);
    setCameraTrigger((n) => n + 1);
  };

  const handleToggleAutoTour = () => {
    setAutoTourActive((prev) => {
      const next = !prev;
      if (next) {
        const firstStop = AUTO_TOUR_STOPS[0];
        setTourStopInfo({ label: firstStop.label, subtitle: firstStop.subtitle });
      } else {
        setTourStopInfo(null);
      }
      return next;
    });
  };

  const startAutoShowcase = (fromBomboli = true) => {
    lastAppliedShowcaseStepRef.current = '';
    showcaseFinishedRef.current = false;
    setBusScenarioRunId(0);
    setBusScenario(INITIAL_BUS_SCENARIO_TELEMETRY);
    setActiveModal(null);
    setAndroidModalOpen(false);
    setAutoTourActive(false);
    setTourStopInfo(null);
    setIdleCountdownSec(null);
    setAutoShowcaseElapsedSec(0);
    setAutoShowcasePaused(false);
    setAutoShowcaseActive(true);
    setRadarOpen(true);
    setDockExpanded(false);
    if (fromBomboli) {
      setIntroPhase('flying');
    } else {
      setIntroPhase('active');
    }
  };

  const stopAutoShowcase = (returnToBomboli = false) => {
    lastAppliedShowcaseStepRef.current = '';
    showcaseFinishedRef.current = false;
    setAutoShowcaseActive(false);
    setAutoShowcasePaused(false);
    setAutoShowcaseElapsedSec(0);
    setAndroidModalOpen(false);
    setAutoTourActive(false);
    setTourStopInfo(null);
    if (returnToBomboli) {
      userOverrodeWeatherRef.current = true;
      setUseLiveWeatherAtmo(false);
      setTargetConditions(SCENARIO_PRESETS.normal.conditions);
      setConditions(SCENARIO_PRESETS.normal.conditions);
      setIntroPhase('bomboli');
      setIdleCountdownSec(autoModeEnabled ? AUTO_IDLE_START_SEC : null);
    }
  };

  // 7-second idle countdown on Cerro Bombolí intro -> auto-launches 5-minute guided tour only when autoModeEnabled is ON
  useEffect(() => {
    if (
      fullscreenMobile ||
      introPhase !== 'bomboli' ||
      !autoModeEnabled ||
      autoShowcaseActive ||
      androidModalOpen
    ) {
      setIdleCountdownSec(null);
      return;
    }
    const startMs = performance.now();
    setIdleCountdownSec(AUTO_IDLE_START_SEC);
    const id = window.setInterval(() => {
      const elapsed = (performance.now() - startMs) / 1000;
      const remaining = Math.max(0, AUTO_IDLE_START_SEC - elapsed);
      setIdleCountdownSec(remaining);
      if (remaining <= 0.02) {
        window.clearInterval(id);
        startAutoShowcase(true);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [fullscreenMobile, introPhase, autoModeEnabled, autoShowcaseActive, androidModalOpen]);

  // 5-minute (300 s) synchronized autonomous timeline clock (runs cleanly once landed in Zaracay)
  useEffect(() => {
    if (!autoShowcaseActive || autoShowcasePaused || introPhase !== 'active') return;
    let lastMs = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, Math.max(0.02, (now - lastMs) / 1000));
      lastMs = now;
      setAutoShowcaseElapsedSec((prev) => {
        const next = prev + dt;
        if (next >= AUTO_SHOWCASE_TOTAL_SEC) {
          if (!showcaseFinishedRef.current) {
            showcaseFinishedRef.current = true;
            window.setTimeout(() => stopAutoShowcase(true), 0);
          }
          return AUTO_SHOWCASE_TOTAL_SEC;
        }
        return next;
      });
    }, 150);
    return () => window.clearInterval(id);
  }, [autoShowcaseActive, autoShowcasePaused, introPhase]);

  // Re-apply active chapter camera if real Copernicus DEM replaces terrain mid-showcase
  useEffect(() => {
    if (autoShowcaseActive && introPhase === 'active') {
      lastAppliedShowcaseStepRef.current = '';
    }
  }, [terrain]);

  // Automatic 3D camera, hydrological controls, drainage mitigation, and Mobile PWA choreography
  useEffect(() => {
    if (!autoShowcaseActive || introPhase !== 'active') return;
    const { chapter } = showcaseState;
    if (lastAppliedShowcaseStepRef.current === chapter.id) return;
    lastAppliedShowcaseStepRef.current = chapter.id;

    const { action } = chapter;

    if (action.ensureRadarOpen) {
      setRadarOpen(true);
    }

    if (action.scenarioId) {
      userOverrodeWeatherRef.current = true;
      setUseLiveWeatherAtmo(false);
      const presetCond = SCENARIO_PRESETS[action.scenarioId].conditions;
      setTargetConditions(presetCond);
      setConditions((prev) => ({ ...prev, scenarioId: action.scenarioId! }));
      setSelectedWeatherDayIdx(null);
    } else if (action.customConditions) {
      userOverrodeWeatherRef.current = true;
      setUseLiveWeatherAtmo(false);
      setTargetConditions((prev) => ({
        ...prev,
        scenarioId: 'inamhi_vivo',
        ...action.customConditions,
      }));
      setConditions((prev) => ({ ...prev, scenarioId: 'inamhi_vivo' }));
      setSelectedWeatherDayIdx(null);
    }

    if (action.openMobileApp) {
      setAutoTourActive(false);
      setTourStopInfo(null);
      setAndroidModalOpen(true);
    } else {
      setAndroidModalOpen(false);
      if (action.autoTour) {
        setAutoTourActive(true);
        const firstStop = AUTO_TOUR_STOPS[0];
        setTourStopInfo({ label: firstStop.label, subtitle: firstStop.subtitle });
      } else if (action.cameraPreset) {
        setAutoTourActive(false);
        setTourStopInfo(null);
        setCameraPreset(action.cameraPreset);
        setCameraTrigger((n) => n + 1);
      }
    }
  }, [autoShowcaseActive, introPhase, showcaseState, terrain]);

  const activeShowcaseMobileTab = useMemo(() => {
    if (!autoShowcaseActive) return null;
    const { chapter, inSecondHalf } = showcaseState;
    if (!chapter.action.openMobileApp) return null;
    if (inSecondHalf && chapter.action.mobileSubTabAtHalf) {
      return chapter.action.mobileSubTabAtHalf;
    }
    return chapter.action.mobileTab ?? 'inicio';
  }, [autoShowcaseActive, showcaseState]);

  const activeShowcaseMobileSeverity = useMemo(() => {
    if (!autoShowcaseActive) return null;
    return showcaseState.chapter.action.mobileSeverity ?? null;
  }, [autoShowcaseActive, showcaseState]);

  const handleJumpShowcaseChapter = (delta: -1 | 1) => {
    const nextIdx = Math.max(
      0,
      Math.min(AUTO_SHOWCASE_CHAPTERS.length - 1, showcaseState.chapter.index + delta),
    );
    lastAppliedShowcaseStepRef.current = '';
    setAutoShowcaseElapsedSec(AUTO_SHOWCASE_CHAPTERS[nextIdx].startSec + 0.05);
  };

  const buildInstantEvacuationPlan = (scenarioLabel: string): EvacuationPlanData => {
    const shelterName = route.targetShelter?.name ?? 'Punto seguro en cota alta';
    const mainStreets =
      route.streetsUsed.length > 0 ? route.streetsUsed.join(' → ') : 'vías altas de Barrio Zaracay';
    const urgencyLevel: EvacuationPlanData['urgencyLevel'] =
      route.startDepthM >= 0.45
        ? 'EVACUACION_INMEDIATA'
        : route.startDepthM >= 0.15 || hydrology.riverRiseM >= 2.2
          ? 'PREVENTIVO'
          : 'ZONA_SEGURA';

    const summary =
      route.startDepthM >= 0.15
        ? `Tu punto en ${selectedPoint.label} registra ${route.startDepthM.toFixed(2)} m de agua en ${scenarioLabel}. Evacúa de inmediato por ${mainStreets} hacia ${shelterName}, a ${route.distanceM} m (${route.walkMinutes} min a pie).`
        : `Tu punto en ${selectedPoint.label} se mantiene en zona seca (${route.startElevationM.toFixed(1)} m s.n.m.) bajo ${scenarioLabel} con crecida de +${hydrology.riverRiseM.toFixed(2)} m en el Río Pove. Si el nivel sube, dirígete por ${mainStreets} hacia ${shelterName} (${route.walkMinutes} min a pie).`;

    const steps =
      urgencyLevel === 'ZONA_SEGURA'
        ? [
            `Mantén preparada tu mochila de emergencia y vigila el cauce del Río Pove y los boletines INAMHI (${hydrology.inamhi.label}).`,
            `Reconoce la salida más directa hacia cota alta tomando ${mainStreets}.`,
            `En caso de lluvia intensa o alerta de desbordamiento, trasládate a pie hacia ${shelterName} (${route.distanceM} m, ${route.walkMinutes} min).`,
          ]
        : [
            `Corta la energía eléctrica y el gas de tu vivienda y toma documentos personales, agua y linterna.`,
            `Sal a pie sin cruzar zonas con corriente fuerte siguiendo la ruta segura por ${mainStreets}.`,
            `Llega al punto de refugio en cota alta: ${shelterName} (${route.distanceM} m, aprox. ${route.walkMinutes} min a pie).`,
            `Reporta novedades al ECU 911 y espera confirmación oficial del GAD Municipal de Santo Domingo antes de retornar.`,
          ];

    const climateOutlook = `Escala INAMHI Región Litoral: ${hydrology.inamhi.label} (${conditions.rain24hMm} mm en 24h, saturación de suelo ${conditions.soilSaturationPct}% y obstrucción en ductos del ${conditions.culvertBlockagePct}%).`;
    const safetyTip =
      'Nunca intentes cruzar el Río Pove ni calles con agua por encima de los tobillos; ante cualquier emergencia en Santo Domingo llama de inmediato al ECU 911.';

    return {
      urgencyLevel,
      summary,
      steps,
      climateOutlook,
      safetyTip,
    };
  };

  const handleGeneratePlan = async () => {
    setActiveModal('plan');
    setPlanError(null);

    const scenarioLabel =
      conditions.scenarioId === 'inamhi_vivo'
        ? selectedWeatherDayIdx !== null
          ? `Pronóstico INAMHI (${weatherDays[selectedWeatherDayIdx]?.label})`
          : 'Condiciones Hidrometeorológicas Personalizadas'
        : SCENARIO_PRESETS[conditions.scenarioId].label;

    // Show accurate visual evacuation plan immediately on screen (no waiting or Drive required)
    setEvacuationPlan(buildInstantEvacuationPlan(scenarioLabel));
    setIsGenerating(true);

    const upcomingSummary = weatherDays
      .map((d) => `${d.label}: ${d.precipitationMm.toFixed(1)} mm (${d.inamhi.label})`)
      .join(' | ');

    try {
      const response = await fetch('/api/evacuation-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationLabel: selectedPoint.label,
          lat: selectedPoint.lat,
          lon: selectedPoint.lon,
          elevationM: route.startElevationM,
          depthM: route.startDepthM,
          scenarioLabel,
          riverRiseM: hydrology.riverRiseM,
          inamhiLabel: hydrology.inamhi.label,
          rain24hMm: conditions.rain24hMm,
          soilSaturationPct: conditions.soilSaturationPct,
          culvertBlockagePct: conditions.culvertBlockagePct,
          shelterName: route.targetShelter?.name ?? 'Punto seguro en cota alta',
          shelterAddress: route.targetShelter?.addressNote ?? 'Santo Domingo',
          distanceM: route.distanceM,
          walkMinutes: route.walkMinutes,
          streetsUsed: route.streetsUsed,
          upcomingSummary,
        }),
      });

      const payload = (await response.json()) as {
        plan?: EvacuationPlanData;
      };

      if (response.ok && payload.plan) {
        setEvacuationPlan(payload.plan);
      }
    } catch {
      // Keep the instant hydrologic evacuation plan displayed cleanly on screen
    } finally {
      setIsGenerating(false);
    }
  };

  // Fast-path for mobile PWA (?app=pwa, ?app=android, or installed standalone on phone):
  // skip mounting heavy 3D Three.js viewport and Google Maps completely for instant performance.
  if (fullscreenMobile) {
    return (
      <AndroidApkMaterial3Modal
        open={true}
        fullscreenMobile={true}
        onClose={() => setAndroidModalOpen(false)}
        liveWeather={liveWeather}
        weatherDays={weatherDays}
        weatherSource={weatherSource}
        hydrology={hydrology}
      />
    );
  }

  const isRadarFloodAlert =
    hydrology.riverRiseM >= 1.8 ||
    route.isStartFlooded ||
    hydrology.inamhi.level === 'muy_alto' ||
    hydrology.inamhi.level === 'critico';

  const structuralEval = useMemo(
    () =>
      evaluateStructuralResistance(
        effectiveStructureMode,
        rawHydrology.riverRiseM,
        conditions.soilSaturationPct,
        conditions.rain24hMm,
      ),
    [effectiveStructureMode, rawHydrology.riverRiseM, conditions.soilSaturationPct, conditions.rain24hMm],
  );

  const handleSelectStructureTest = (mode: StructuralTestId) => {
    setStructureTestMode(mode);
    const spec = STRUCTURAL_TEST_SPECS.find((s) => s.id === mode);
    if (spec) {
      setManualContainmentStage(spec.defaultContainmentStage);
    }
    if (mode !== 'ninguna') {
      handleSelectCameraPreset('contencion');
    }
  };

  const handleSelectContainmentStage = (stage: ContainmentStage) => {
    setManualContainmentStage(stage);
    if (stage === 0) {
      setStructureTestMode('ninguna');
    } else if (stage >= 4) {
      setStructureTestMode('integral_5_etapas');
    } else {
      setStructureTestMode('gaviones_pvc');
    }
    if (stage === 1 || stage === 2) {
      handleSelectCameraPreset('contencion');
    } else if (stage === 3) {
      handleSelectCameraPreset('desague');
    } else if (stage === 4) {
      handleSelectCameraPreset('parque_inundable');
    } else if (stage === 5) {
      handleSelectCameraPreset('sensores');
    }
  };

  const handleFocusSocavon = (socavon: SocavonRecord) => {
    setAutoTourActive(false);
    setTourStopInfo(null);
    setShowSocavones(true);
    setFocusSocavonId(socavon.id);
    setFocusSocavonTrigger((n) => n + 1);
  };

  return (
    <main
      id="simulador"
      data-scenario={targetConditions.scenarioId}
      data-river-rise={hydrology.riverRiseM.toFixed(2)}
      data-rain-mm={Math.round(conditions.rain24hMm)}
      data-ramping={isRampingScenario ? 'true' : 'false'}
      data-auto-tour={autoTourActive ? 'true' : 'false'}
      data-camera-preset={cameraPreset}
      data-sound-enabled={soundEnabled ? 'true' : 'false'}
      className="relative w-screen h-screen overflow-hidden bg-slate-900 select-none"
    >
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <TerrainViewport3D
        terrain={terrain}
        flood={flood}
        riverRiseM={hydrology.riverRiseM}
        rain24hMm={conditions.rain24hMm}
        liveWeather={liveWeather}
        useLiveWeatherAtmo={useLiveWeatherAtmo}
        shelters={SHELTERS}
        selectedPoint={selectedPoint}
        selectedPointSocavonDanger={selectedPointSocavonDanger}
        route={route}
        onSelectCell={(r, c) => handleSelectCell(r, c, true)}
        onSelectSocavonPoint={handleSelectSocavonPoint}
        cameraPreset={cameraPreset}
        cameraTrigger={cameraTrigger}
        focusPoint={{ row: selectedPoint.row, col: selectedPoint.col }}
        focusTrigger={focusMarkerTrigger}
        paused={androidModalOpen || activeModal !== null}
        introPhase={introPhase}
        onIntroFlyoverComplete={() => setIntroPhase('active')}
        autoTourActive={autoTourActive}
        onStopAutoTour={() => {
          setAutoTourActive(false);
          setTourStopInfo(null);
        }}
        onTourStopChange={(stop) => {
          setTourStopInfo({ label: stop.label, subtitle: stop.subtitle });
        }}
        onCameraZoneChange={(pos) => {
          cameraZoneRef.current = pos;
          audioRef.current?.update({
            rain24hMm: latestAudioStateRef.current.rain24hMm,
            riverRiseM: latestAudioStateRef.current.riverRiseM,
            cameraPos: pos,
          });
        }}
        onThunderStrike={(intensity, delaySec) => {
          audioRef.current?.triggerThunderStrike(intensity, delaySec);
        }}
        containmentStage={activeContainmentStage}
        manualHour={manualHour}
        structureTestMode={effectiveStructureMode}
        rigidConcreteDistress={
          effectiveStructureMode === 'hormigon_rigido' ? structuralEval.visualDistress : 0
        }
        socavones={ZARACAY_SOCAVONES}
        repairedSocavonIds={repairedSocavonIds}
        showSocavones={showSocavones}
        showSocavonLabels={false}
        focusSocavonId={focusSocavonId}
        focusSocavonTrigger={focusSocavonTrigger}
        busScenario={busScenario}
      />

      {/* Cerro Bombolí Hero Intro Overlay (auto-launches 5-minute guided tour after 7 s idle when enabled) */}
      <BomboliIntroOverlay
        visible={introPhase !== 'active'}
        fadingOut={introPhase === 'flying'}
        autoModeEnabled={autoModeEnabled}
        idleCountdownSec={idleCountdownSec}
        onToggleAutoMode={handleToggleAutoMode}
        onEnterZaracay={() => {
          setIdleCountdownSec(null);
          setAutoShowcaseActive(false);
          setIntroPhase('flying');
        }}
      />

      {introPhase === 'active' && (
        <>
          <GoogleMapsRadarPanel
            open={radarOpen}
            onToggleOpen={() => setRadarOpen((v) => !v)}
            terrain={terrain}
            shelters={SHELTERS}
            selectedPoint={selectedPoint}
            selectedPointSocavonDanger={selectedPointSocavonDanger}
            route={route}
            riverRiseM={hydrology.riverRiseM}
            isFloodAlert={isRadarFloodAlert}
            onSelectCell={(r, c) => handleSelectCell(r, c, true)}
            socavones={ZARACAY_SOCAVONES}
            repairedSocavonIds={repairedSocavonIds}
            onSelectSocavon={(soc) => {
              handleSelectSocavonPoint(soc);
              handleFocusSocavon(soc);
            }}
            busScenario={busScenario}
          />

          <AutoShowcaseNarrator
            visible={autoShowcaseActive}
            chapter={showcaseState.chapter}
            chapterProgress={showcaseState.chapterProgress}
            elapsedSec={autoShowcaseElapsedSec}
            paused={autoShowcasePaused}
            radarOpen={radarOpen}
            mobileModalOpen={androidModalOpen}
            containmentStepLabel={activeContainmentStepLabel}
            onTogglePause={() => setAutoShowcasePaused((p) => !p)}
            onPrevChapter={() => handleJumpShowcaseChapter(-1)}
            onNextChapter={() => handleJumpShowcaseChapter(1)}
            onStop={() => stopAutoShowcase(false)}
          />

          <FloatingSimHud
            conditions={conditions}
            targetScenarioId={targetConditions.scenarioId}
            hydrology={hydrology}
            flood={flood}
            weatherDays={weatherDays}
            liveWeather={liveWeather}
            useLiveWeatherAtmo={useLiveWeatherAtmo}
            selectedWeatherDayIdx={selectedWeatherDayIdx}
            isDefaultPoint={isDefaultPoint}
            selectedPoint={selectedPoint}
            selectedPointSocavonDanger={selectedPointSocavonDanger}
            route={route}
            cameraPreset={cameraPreset}
            autoTourActive={autoTourActive}
            tourStopInfo={tourStopInfo}
            dockExpanded={dockExpanded}
            soundEnabled={soundEnabled}
            hasPlan={Boolean(evacuationPlan)}
            isGenerating={isGenerating}
            autoShowcaseActive={autoShowcaseActive}
            onToggleAutoShowcase={() => {
              if (autoShowcaseActive) {
                stopAutoShowcase(false);
              } else {
                startAutoShowcase(false);
              }
            }}
            containmentStage={activeContainmentStage}
            onSelectContainmentStage={handleSelectContainmentStage}
            manualHour={manualHour}
            onChangeManualHour={setManualHour}
            structureTestMode={effectiveStructureMode}
            structuralEval={structuralEval}
            onSelectStructureTest={handleSelectStructureTest}
            socavones={ZARACAY_SOCAVONES}
            repairedSocavonIds={repairedSocavonIds}
            showSocavones={showSocavones}
            onToggleShowSocavones={() => setShowSocavones((v) => !v)}
            onFocusSocavon={handleFocusSocavon}
            selectedBusMode={selectedBusMode}
            activeBusSocavonId={busScenario.active ? busScenario.socavonId : null}
            onSelectBusMode={setSelectedBusMode}
            onStartBusScenario={handleStartBusScenario}
            onToggleDock={() => setDockExpanded((v) => !v)}
            onToggleSound={handleToggleSound}
            onToggleAutoTour={handleToggleAutoTour}
            onSelectCameraPreset={handleSelectCameraPreset}
            onOpenBomboliView={() => {
              stopAutoShowcase(false);
              handleStopBusScenario();
              setAutoTourActive(false);
              setTourStopInfo(null);
              setIntroPhase('bomboli');
            }}
            onSelectScenario={handleSelectScenario}
            onSelectWeatherDay={handleSelectWeatherDay}
            onUpdateConditions={handleUpdateConditions}
            onResetDefaultPoint={handleResetDefaultPoint}
            onOpenModal={(m) => setActiveModal(m)}
            onOpenAndroidApp={() => setAndroidModalOpen(true)}
            onGenerateAndOpenPlan={handleGeneratePlan}
            onStopBusScenario={handleStopBusScenario}
            busScenarioActive={busScenario.active}
          />

          <GtaIphoneAlertWidget
            conditions={conditions}
            hydrology={hydrology}
            route={route}
            selectedPoint={selectedPoint}
            selectedPointSocavonDanger={selectedPointSocavonDanger}
            liveWeather={liveWeather}
            manualHour={manualHour}
            containmentStage={activeContainmentStage}
            soundEnabled={soundEnabled}
            focusSocavonId={focusSocavonId}
            repairedSocavonIds={repairedSocavonIds}
            socavones={ZARACAY_SOCAVONES}
            busScenario={busScenario}
            onStartBusScenario={handleStartBusScenario}
            onStopBusScenario={handleStopBusScenario}
            onOpenAndroidApp={() => setAndroidModalOpen(true)}
            onGenerateAndOpenPlan={handleGeneratePlan}
            onSelectCameraPreset={handleSelectCameraPreset}
          />
        </>
      )}

      <SimModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        conditions={conditions}
        hydrology={hydrology}
        flood={flood}
        weatherDays={weatherDays}
        weatherSource={weatherSource}
        selectedWeatherDayIdx={selectedWeatherDayIdx}
        selectedLabel={selectedPoint.label}
        selectedCoords={{ lat: selectedPoint.lat, lon: selectedPoint.lon }}
        route={route}
        plan={evacuationPlan}
        error={planError}
        isGenerating={isGenerating}
        onSelectScenario={handleSelectScenario}
        onSelectWeatherDay={handleSelectWeatherDay}
        onUpdateConditions={handleUpdateConditions}
        onGeneratePlan={handleGeneratePlan}
      />

      <AndroidApkMaterial3Modal
        open={androidModalOpen}
        fullscreenMobile={fullscreenMobile}
        onClose={() => {
          setAndroidModalOpen(false);
          if (autoShowcaseActive) {
            stopAutoShowcase(false);
          }
        }}
        liveWeather={liveWeather}
        weatherDays={weatherDays}
        weatherSource={weatherSource}
        hydrology={hydrology}
        demoTab={activeShowcaseMobileTab}
        demoSeverity={activeShowcaseMobileSeverity}
        narratorDockedLeft={autoShowcaseActive}
      />
    </main>
  );
}
