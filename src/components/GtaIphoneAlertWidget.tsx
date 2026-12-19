import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  ChevronLeft,
  ChevronUp,
  Phone,
  PhoneOff,
  Radio,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LiveCurrentWeather, getEcuadorLocalHour } from '../data/santoDomingoData';
import type { SocavonPointDanger, SocavonRecord } from '../data/socavonesAndMaterials';
import type { HydrologySummary, SimulationConditions } from '../sim/inamhi';
import type { EvacuationRouteResult } from '../sim/routing';
import type { ContainmentStage } from '../sim/poveContainmentBuilder';
import type { BusScenarioMode, BusSocavonTelemetry } from '../sim/busSocavonScenario';
import type { CameraPresetId } from './TerrainViewport3D';

type PhoneScreen = 'home' | 'alertas' | 'ruta' | 'clima' | 'call911';
type AlertTone = 'emergency' | 'warning' | 'safe' | 'info';

interface PhoneNotification {
  id: string;
  tone: AlertTone;
  sender: string;
  title: string;
  body: string;
  time: string;
}

interface GtaIphoneAlertWidgetProps {
  conditions: SimulationConditions;
  hydrology: HydrologySummary;
  route: EvacuationRouteResult;
  selectedPoint: { label: string; lat: number; lon: number };
  selectedPointSocavonDanger?: SocavonPointDanger;
  liveWeather: LiveCurrentWeather | null;
  manualHour: number | null;
  containmentStage: ContainmentStage;
  soundEnabled: boolean;
  focusSocavonId: string | null;
  repairedSocavonIds: string[];
  socavones: SocavonRecord[];
  busScenario: BusSocavonTelemetry;
  onStartBusScenario: (mode?: BusScenarioMode, socavonId?: string) => void;
  onStopBusScenario: () => void;
  onOpenAndroidApp: () => void;
  onGenerateAndOpenPlan: () => void;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
}

function formatClock(hourDecimal: number): string {
  const norm = ((hourDecimal % 24) + 24) % 24;
  const hh = Math.floor(norm);
  const mm = Math.floor((norm - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function formatDistanceLabel(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  if (meters >= 100) {
    return `${Math.round(meters)} m`;
  }
  return `${meters.toFixed(1)} m`;
}

/**
 * Shared AudioContext unlocked on user gesture so loud emergency klaxon plays reliably.
 */
let sharedAlertAudioCtx: AudioContext | null = null;

export function unlockEmergencyAlertAudio(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    if (!sharedAlertAudioCtx || sharedAlertAudioCtx.state === 'closed') {
      sharedAlertAudioCtx = new AudioCtx();
    }
    if (sharedAlertAudioCtx.state === 'suspended') {
      sharedAlertAudioCtx.resume().catch(() => {});
    }
  } catch {
    // Ignore browser audio restriction
  }
}

function playPhoneAlertChime(tone: AlertTone): void {
  if (typeof window === 'undefined') return;
  unlockEmergencyAlertAudio();
  const ctx = sharedAlertAudioCtx;
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.11, now);
    master.connect(ctx.destination);

    const freqs =
      tone === 'emergency'
        ? [880, 960, 880, 960]
        : tone === 'warning'
          ? [740, 880]
          : tone === 'safe'
            ? [587.3, 880]
            : [659.2, 783.9];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = tone === 'emergency' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.12);
      g.gain.setValueAtTime(0.001, now + idx * 0.12);
      g.gain.exponentialRampToValueAtTime(0.7, now + idx * 0.12 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.11);
      osc.connect(g);
      g.connect(master);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.12);
    });
  } catch {
    // Ignore audio errors
  }
}

/**
 * Plays a loud, unmistakable dual-tone EAS / vehicle collision-avoidance emergency klaxon burst.
 */
function playLoudCollisionKlaxonPulse(): void {
  if (typeof window === 'undefined') return;
  unlockEmergencyAlertAudio();
  const ctx = sharedAlertAudioCtx;
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.42, now);
    master.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.connect(master);

    const freqs = [880, 1175];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.setValueAtTime(f * 1.12, now + 0.11);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.45, now + 0.015);
      g.gain.setValueAtTime(0.45, now + 0.19);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  } catch {
    // Ignore audio errors
  }
}

export function GtaIphoneAlertWidget({
  conditions,
  hydrology,
  route,
  selectedPoint,
  selectedPointSocavonDanger,
  liveWeather,
  manualHour,
  containmentStage,
  soundEnabled,
  focusSocavonId,
  repairedSocavonIds,
  socavones,
  busScenario,
  onStartBusScenario,
  onStopBusScenario,
  onOpenAndroidApp,
  onGenerateAndOpenPlan,
  onSelectCameraPreset,
}: GtaIphoneAlertWidgetProps) {
  const [raised, setRaised] = useState(true);
  const [screen, setScreen] = useState<PhoneScreen>('home');
  const [vibrating, setVibrating] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [callState, setCallState] = useState<'idle' | 'ringing' | 'connected'>('idle');
  const [callSeconds, setCallSeconds] = useState(0);
  const [feed, setFeed] = useState<PhoneNotification[]>([]);
  const [alarmMuted, setAlarmMuted] = useState(false);

  const lastAlertTierRef = useRef<string>('normal');
  const lastSocavonFocusRef = useRef<string | null>(null);
  const lastRepairedCountRef = useRef<number>(repairedSocavonIds.length);
  const lastBusPhaseRef = useRef<string>('idle');
  const vibTimerRef = useRef<number | null>(null);
  const callConnectTimerRef = useRef<number | null>(null);

  const [camCycleIdx, setCamCycleIdx] = useState(0);

  const activeHour =
    manualHour !== null
      ? manualHour
      : (liveWeather?.localHour ?? getEcuadorLocalHour(new Date()));
  const clockStr = formatClock(activeHour);
  const statusClockStr = clockStr.replace(/^0(?=\d:)/, '');
  const normHour = ((activeHour % 24) + 24) % 24;
  const clockMinutes = (normHour - Math.floor(normHour)) * 60;
  const clockHourDeg = ((normHour % 12) / 12) * 360;
  const clockMinDeg = (clockMinutes / 60) * 360;
  const nowDate = new Date();
  const calDayNames = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const calDayName = calDayNames[nowDate.getDay()] ?? 'LUN';
  const calDayNum = nowDate.getDate();

  const handleCycleCamera = () => {
    const presets: CameraPresetId[] = ['panoramica', 'rio_pove', 'zaracay'];
    const next = (camCycleIdx + 1) % presets.length;
    setCamCycleIdx(next);
    onSelectCameraPreset(presets[next]);
  };

  const liveStatus = useMemo<{
    tier: string;
    tone: AlertTone;
    sender: string;
    title: string;
    body: string;
  }>(() => {
    if (selectedPointSocavonDanger?.inDanger && selectedPointSocavonDanger.socavon) {
      const soc = selectedPointSocavonDanger.socavon;
      return {
        tier: `socavon_danger_${soc.id}`,
        tone: 'emergency',
        sender: 'ALERTA VIAL · SOCAVÓN',
        title: 'PELIGRO · SOCAVÓN DETECTADO',
        body: `Tu punto está sobre/junto a ${soc.name} (prof. ${soc.depthM} m). Aléjate de la calzada y reporta al ECU 911.`,
      };
    }
    const shelterName = route.targetShelter?.name ?? 'cota alta Zaracay';
    if (containmentStage >= 4 && conditions.rain24hMm >= 35 && !route.isStartFlooded) {
      return {
        tier: 'contained_storm',
        tone: 'safe',
        sender: 'GAD Santo Domingo',
        title: 'Cauce Río Pove estabilizado',
        body: `Obras Etapa ${containmentStage}/5 contienen crecida (+${hydrology.riverRiseM.toFixed(2)} m) sin desbordamiento.`,
      };
    }
    if (hydrology.riverRiseM >= 2.15 || route.isStartFlooded) {
      return {
        tier: 'emergency',
        tone: 'emergency',
        sender: 'SNGRE · ECU-911',
        title: 'EVACUACIÓN INMEDIATA',
        body: `Río Pove +${hydrology.riverRiseM.toFixed(2)} m. Dirígete a ${shelterName} (${route.walkMinutes} min).`,
      };
    }
    if (hydrology.riverRiseM >= 1.45 || conditions.rain24hMm >= 35) {
      return {
        tier: 'warning',
        tone: 'warning',
        sender: 'INAMHI · Zaracay',
        title: 'Alerta de crecida Río Pove',
        body: `Nivel +${hydrology.riverRiseM.toFixed(2)} m y lluvia ${Math.round(conditions.rain24hMm)} mm.`,
      };
    }
    return {
      tier: 'normal',
      tone: 'info',
      sender: 'Monitoreo Río Pove',
      title: 'Cauce en nivel normal',
      body: `Nivel +${hydrology.riverRiseM.toFixed(2)} m · ${hydrology.inamhi.label}.`,
    };
  }, [
    selectedPointSocavonDanger,
    containmentStage,
    conditions.rain24hMm,
    hydrology.riverRiseM,
    hydrology.inamhi.label,
    route.isStartFlooded,
    route.targetShelter?.name,
    route.walkMinutes,
  ]);

  const pushNotification = (notif: PhoneNotification, autoOpenAlertas: boolean) => {
    setFeed((prev) => [notif, ...prev].slice(0, 6));
    if (autoOpenAlertas) {
      setRaised(true);
      setScreen('alertas');
      setUnreadCount(0);
    } else {
      setUnreadCount((c) => Math.min(9, c + 1));
    }

    setVibrating(true);
    if (vibTimerRef.current !== null) window.clearTimeout(vibTimerRef.current);
    vibTimerRef.current = window.setTimeout(() => setVibrating(false), 620);

    if (soundEnabled) {
      playPhoneAlertChime(notif.tone);
    }
  };

  useEffect(() => {
    setFeed([
      {
        id: 'init-status',
        tone: liveStatus.tone,
        sender: liveStatus.sender,
        title: liveStatus.title,
        body: liveStatus.body,
        time: clockStr,
      },
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (lastAlertTierRef.current === liveStatus.tier) return;
    const prevTier = lastAlertTierRef.current;
    lastAlertTierRef.current = liveStatus.tier;

    const shouldAutoOpen =
      liveStatus.tier === 'emergency' ||
      liveStatus.tier.startsWith('socavon_danger_') ||
      (liveStatus.tier === 'contained_storm' && prevTier !== 'normal');

    pushNotification(
      {
        id: `tier-${liveStatus.tier}-${Date.now()}`,
        tone: liveStatus.tone,
        sender: liveStatus.sender,
        title: liveStatus.title,
        body: liveStatus.body,
        time: clockStr,
      },
      shouldAutoOpen,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveStatus.tier]);

  // Bus Scenarios: auto-raise iPhone, trigger vibration & log entry
  useEffect(() => {
    if (!busScenario.active) {
      lastBusPhaseRef.current = 'idle';
      setAlarmMuted(false);
      return;
    }

    setRaised(true);

    if (busScenario.phase !== lastBusPhaseRef.current) {
      lastBusPhaseRef.current = busScenario.phase;

      if (busScenario.phase === 'approaching') {
        setAlarmMuted(false);
      } else if (busScenario.phase === 'alert_braking') {
        setVibrating(true);
        if (vibTimerRef.current !== null) window.clearTimeout(vibTimerRef.current);
        vibTimerRef.current = window.setTimeout(() => setVibrating(false), 2400);
        const is1Km = busScenario.mode === 'alerta_1km';
        setFeed((prev) =>
          [
            {
              id: `bus-alert-${Date.now()}`,
              tone: 'emergency' as AlertTone,
              sender: is1Km ? 'FLOTA IMBABURA · 1 KM' : 'FLOTA IMBABURA · 350 M',
              title: is1Km ? 'Socavón detectado a 1 km' : 'Frenado preventivo Disco 34',
              body: `Alerta enviada a Flota Imbabura (IAA-2586) en ${busScenario.streetName}.`,
              time: clockStr,
            },
            ...prev,
          ].slice(0, 6),
        );
      } else if (busScenario.phase === 'collapsing') {
        setVibrating(true);
        if (vibTimerRef.current !== null) window.clearTimeout(vibTimerRef.current);
        vibTimerRef.current = window.setTimeout(() => setVibrating(false), 2600);
        setFeed((prev) =>
          [
            {
              id: `bus-collapse-${Date.now()}`,
              tone: 'emergency' as AlertTone,
              sender: 'SNGRE · FLOTA IMBABURA',
              title: '¡Bus Disco 34 cae en socavón!',
              body: `Colapso súbito bajo Flota Imbabura (IAA-2586) en ${busScenario.socavonName}. Despachando ECU 911.`,
              time: clockStr,
            },
            ...prev,
          ].slice(0, 6),
        );
      } else if (busScenario.phase === 'stopped_safe') {
        setVibrating(false);
        if (!alarmMuted) {
          playPhoneAlertChime('safe');
        }
      } else if (busScenario.phase === 'fallen_in_hole') {
        setVibrating(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busScenario.active, busScenario.phase]);

  // Continuous LOUD collision/collapse klaxon during active danger phases (stops automatically once settled)
  const isKlaxonPhase =
    busScenario.active &&
    busScenario.alertTriggered &&
    (busScenario.phase === 'alert_braking' || busScenario.phase === 'collapsing');

  useEffect(() => {
    if (!isKlaxonPhase || alarmMuted) {
      return;
    }
    playLoudCollisionKlaxonPulse();
    const id = window.setInterval(() => {
      playLoudCollisionKlaxonPulse();
    }, 340);
    return () => window.clearInterval(id);
  }, [isKlaxonPhase, alarmMuted]);

  // Quietly record socavón inspection in Notifications feed without polluting Home Screen
  useEffect(() => {
    if (!focusSocavonId || focusSocavonId === lastSocavonFocusRef.current) return;
    lastSocavonFocusRef.current = focusSocavonId;
    const soc = socavones.find((s) => s.id === focusSocavonId);
    if (!soc) return;
    setFeed((prev) =>
      [
        {
          id: `soc-${soc.id}-${Date.now()}`,
          tone: 'warning' as AlertTone,
          sender: 'Vialidad Zaracay',
          title: soc.name,
          body: `Hundimiento de ${soc.diameterM.toFixed(1)} m × ${soc.depthM.toFixed(1)} m.`,
          time: clockStr,
        },
        ...prev,
      ].slice(0, 6),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSocavonId]);

  useEffect(() => {
    lastRepairedCountRef.current = repairedSocavonIds.length;
  }, [repairedSocavonIds.length]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (ev.key === 'ArrowUp') {
        setRaised(true);
      } else if (ev.key === 'Escape' && raised) {
        setRaised(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [raised]);

  useEffect(() => {
    if (callState !== 'connected') {
      setCallSeconds(0);
      return;
    }
    const id = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [callState]);

  useEffect(() => {
    return () => {
      if (vibTimerRef.current !== null) window.clearTimeout(vibTimerRef.current);
      if (callConnectTimerRef.current !== null) window.clearTimeout(callConnectTimerRef.current);
    };
  }, []);

  const handleStartCall911 = () => {
    setCallState('ringing');
    if (soundEnabled) playPhoneAlertChime('warning');
    if (callConnectTimerRef.current !== null) window.clearTimeout(callConnectTimerRef.current);
    callConnectTimerRef.current = window.setTimeout(() => {
      setCallState('connected');
    }, 1400);
  };

  const handleEndCall911 = () => {
    if (callConnectTimerRef.current !== null) window.clearTimeout(callConnectTimerRef.current);
    setCallState('idle');
  };

  const showFullscreenBusTakeover = busScenario.active && busScenario.alertTriggered;
  const isCollapseScenario = busScenario.mode === 'colapso_bus';
  const isOneKmScenario = busScenario.mode === 'alerta_1km';
  const isFallen = busScenario.phase === 'fallen_in_hole';
  const isCollapsing = busScenario.phase === 'collapsing';
  const isStoppedSafe = busScenario.phase === 'stopped_safe';

  const tempC = liveWeather ? Math.round(liveWeather.temperatureC) : 23;
  const alertBadgeCount =
    unreadCount > 0 ? unreadCount : liveStatus.tone === 'emergency' ? 1 : 0;

  // Vertical bus diagram position inside takeover screen
  const busDiagramBottomPct = isCollapseScenario
    ? 8 + busScenario.progress01 * 72
    : isOneKmScenario
      ? 8 + busScenario.progress01 * 38
      : 8 + busScenario.progress01 * 50;

  return (
    <div
      aria-label="iPhone de alertas ciudadanas"
      className={`pointer-events-none fixed right-4 bottom-4 z-30 flex flex-col items-end ${
        raised ? 'top-4 justify-stretch' : 'justify-end'
      }`}
    >
      {!raised ? (
        <button
          type="button"
          onClick={() => setRaised(true)}
          title="Abrir iPhone (tecla ↑)"
          className={`pointer-events-auto group flex items-center gap-2.5 pl-3 pr-3.5 py-2 rounded-full bg-[#090B10]/95 hover:bg-[#131722] text-white border shadow-[0_16px_38px_-10px_rgba(0,0,0,0.75)] transition-all duration-200 active:scale-[0.97] cursor-pointer ${
            liveStatus.tone === 'emergency'
              ? 'border-rose-500/75 ring-2 ring-rose-500/25'
              : 'border-white/14'
          } ${vibrating ? 'animate-bounce' : ''}`}
        >
          <span className="relative flex items-center justify-center w-6 h-6 rounded-full bg-white/10">
            <Smartphone className="w-3.5 h-3.5 text-white" aria-hidden="true" />
          </span>
          <span className="text-[12px] font-semibold tracking-tight">iPhone</span>
          <span className="text-[10.5px] font-mono text-white/55">{clockStr}</span>
          {alertBadgeCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[9.5px] font-bold flex items-center justify-center">
              {alertBadgeCount}
            </span>
          )}
          <ChevronUp className="w-3.5 h-3.5 text-white/55 group-hover:text-white" aria-hidden="true" />
        </button>
      ) : (
        /* MILLIMETER-ACCURATE SPACE BLACK TITANIUM iPHONE PRO CHASSIS */
        <div
          className={`pointer-events-auto relative w-[258px] sm:w-[272px] h-full rounded-[48px] p-[5px] bg-gradient-to-b from-[#494b52] via-[#1b1c20] to-[#36383e] shadow-[0_32px_74px_-14px_rgba(0,0,0,0.92)] ring-1 ring-white/25 flex flex-col transition-transform duration-150 ${
            isKlaxonPhase ? 'ring-2 ring-rose-500 shadow-[0_0_40px_rgba(244,63,94,0.45)]' : ''
          } ${vibrating ? '-rotate-1 scale-[1.012]' : 'rotate-0 scale-100'}`}
        >
          {/* Subtle Metallic Antenna Line Breaks */}
          <span aria-hidden="true" className="absolute top-0 left-[54px] w-[5px] h-[5px] bg-zinc-400/55" />
          <span aria-hidden="true" className="absolute bottom-0 left-[54px] w-[5px] h-[5px] bg-zinc-400/55" />
          <span aria-hidden="true" className="absolute top-[52px] right-0 w-[5px] h-[3.5px] bg-zinc-400/50" />
          <span aria-hidden="true" className="absolute bottom-[56px] left-0 w-[5px] h-[3.5px] bg-zinc-400/50" />

          {/* Titanium Side Hardware Buttons (Mute, Vol+, Vol-, Power) */}
          <span aria-hidden="true" className="absolute -left-[3px] top-[76px] w-[3px] h-[18px] rounded-l-sm bg-gradient-to-b from-zinc-500 to-zinc-700" />
          <span aria-hidden="true" className="absolute -left-[3px] top-[108px] w-[3px] h-[34px] rounded-l-sm bg-gradient-to-b from-zinc-500 to-zinc-700" />
          <span aria-hidden="true" className="absolute -left-[3px] top-[150px] w-[3px] h-[34px] rounded-l-sm bg-gradient-to-b from-zinc-500 to-zinc-700" />
          <span aria-hidden="true" className="absolute -right-[3px] top-[120px] w-[3px] h-[52px] rounded-r-sm bg-gradient-to-b from-zinc-500 to-zinc-700" />

          {/* Discreet External Minimize Pill (keeps OLED display 100% pure iOS) */}
          <button
            type="button"
            onClick={() => setRaised(false)}
            title="Guardar iPhone (Esc)"
            aria-label="Guardar iPhone"
            className="absolute -left-[22px] top-[28px] w-[18px] h-[34px] rounded-l-lg bg-zinc-950/90 hover:bg-zinc-900 border border-r-0 border-white/15 text-white/75 hover:text-white flex items-center justify-center shadow-lg cursor-pointer transition-colors"
          >
            <X className="w-2.5 h-2.5" aria-hidden="true" />
          </button>

          {/* Inner Pure Black OLED Bezel */}
          <div className="relative rounded-[43px] overflow-hidden bg-[#040406] p-[6px] flex flex-col flex-1 min-h-0">
            <div className="relative rounded-[37px] overflow-hidden text-white flex flex-col flex-1 min-h-0 bg-[#090B10]">
              {/* AUTHENTIC iOS 16 ORB WALLPAPER (exact blue-teal-gold-emerald overlapping spheres) */}
              {screen === 'home' && (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 260 540"
                  preserveAspectRatio="xMidYMid slice"
                  className="pointer-events-none absolute inset-0 w-full h-full select-none"
                >
                  <defs>
                    <linearGradient id="ios16Sky" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#1e8be0" />
                      <stop offset="48%" stopColor="#1c97ba" />
                      <stop offset="100%" stopColor="#1462ad" />
                    </linearGradient>
                    <radialGradient id="ios16OrbMain" cx="44%" cy="42%" r="60%">
                      <stop offset="0%" stopColor="#4eb2b0" />
                      <stop offset="38%" stopColor="#9ac3b0" />
                      <stop offset="68%" stopColor="#dfbf8b" />
                      <stop offset="88%" stopColor="#f5a73c" />
                      <stop offset="100%" stopColor="#ef8922" />
                    </radialGradient>
                    <radialGradient id="ios16OrbBlueShadow" cx="56%" cy="56%" r="55%">
                      <stop offset="0%" stopColor="#0f4d9c" stopOpacity="0.96" />
                      <stop offset="55%" stopColor="#1c64b5" stopOpacity="0.88" />
                      <stop offset="100%" stopColor="#2687d1" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id="ios16GoldSweep" x1="0%" y1="0%" x2="88%" y2="92%">
                      <stop offset="0%" stopColor="#f7d21c" />
                      <stop offset="55%" stopColor="#e6b012" />
                      <stop offset="100%" stopColor="#c4940e" />
                    </linearGradient>
                    <radialGradient id="ios16TealLobe" cx="35%" cy="30%" r="72%">
                      <stop offset="0%" stopColor="#72cfc1" />
                      <stop offset="48%" stopColor="#2b9b96" />
                      <stop offset="100%" stopColor="#104e68" />
                    </radialGradient>
                    <radialGradient id="ios16TopRightGlow" cx="68%" cy="32%" r="58%">
                      <stop offset="0%" stopColor="#29a7df" stopOpacity="0.82" />
                      <stop offset="52%" stopColor="#3567c7" stopOpacity="0.68" />
                      <stop offset="100%" stopColor="#1d449c" stopOpacity="0" />
                    </radialGradient>
                    <filter id="ios16Soft" x="-15%" y="-15%" width="130%" height="130%">
                      <feGaussianBlur stdDeviation="8" />
                    </filter>
                  </defs>
                  {/* Base cerulean sky */}
                  <rect width="260" height="540" fill="url(#ios16Sky)" />
                  {/* Deep royal blue right-bottom backdrop */}
                  <path d="M 110 265 L 260 225 L 260 540 L 90 540 Z" fill="#0d4a96" />
                  {/* Upper right cerulean-cobalt highlight wave */}
                  <ellipse cx="215" cy="190" rx="115" ry="125" fill="url(#ios16TopRightGlow)" />
                  {/* Golden-yellow sweeping lower crescent */}
                  <path
                    d="M -25 270 C 45 315, 130 345, 225 545 L 95 545 C 25 460, -10 385, -35 335 Z"
                    fill="url(#ios16GoldSweep)"
                  />
                  {/* Bottom-left luminous turquoise-emerald curved lobe */}
                  <path
                    d="M -25 365 C 48 395, 76 472, 128 545 L -25 545 Z"
                    fill="url(#ios16TealLobe)"
                  />
                  {/* Subtle cobalt crescent shadow directly beneath the big glass orb */}
                  <ellipse
                    cx="132"
                    cy="346"
                    rx="132"
                    ry="70"
                    fill="url(#ios16OrbBlueShadow)"
                    filter="url(#ios16Soft)"
                  />
                  {/* Central iconic overlapping iOS 16 luminous orb */}
                  <circle cx="122" cy="212" r="144" fill="url(#ios16OrbMain)" />
                  {/* Top-left translucent sky glaze blending the orb upper curve smoothly */}
                  <ellipse
                    cx="82"
                    cy="92"
                    rx="145"
                    ry="96"
                    fill="#1e8ee0"
                    opacity="0.62"
                    filter="url(#ios16Soft)"
                  />
                  {/* Right-mid cool cobalt glaze on upper-right edge */}
                  <ellipse
                    cx="228"
                    cy="184"
                    rx="72"
                    ry="86"
                    fill="#2b67c9"
                    opacity="0.46"
                    filter="url(#ios16Soft)"
                  />
                </svg>
              )}
              {/* FULL-SCREEN EMERGENCY TAKEOVER (sobrepone TODO en el celular) */}
              {showFullscreenBusTakeover && (
                <div
                  role="alertdialog"
                  aria-live="assertive"
                  aria-label="Alerta crítica de socavón"
                  className={`absolute inset-0 z-50 flex flex-col justify-between px-3.5 pt-9 pb-3.5 transition-colors duration-300 ${
                    isStoppedSafe
                      ? 'bg-gradient-to-b from-[#042818] via-[#051810] to-[#030a07]'
                      : isCollapseScenario
                        ? 'bg-gradient-to-b from-[#7f0a19] via-[#34050b] to-[#0f0204]'
                        : 'bg-gradient-to-b from-[#690718] via-[#2a040b] to-[#0c0204]'
                  }`}
                >
                  {/* Top Badge + Mute */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                          isStoppedSafe
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-rose-500 text-white'
                        }`}
                      >
                        {isStoppedSafe ? (
                          <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>
                          {isCollapseScenario
                            ? isFallen
                              ? 'COLAPSO · ECU 911'
                              : 'COLAPSO EN CURSO'
                            : isStoppedSafe
                              ? 'PREVENCIÓN EXITOSA'
                              : isOneKmScenario
                                ? 'ALERTA A 1 KM'
                                : 'ALERTA A 350 M'}
                        </span>
                      </span>

                      {isKlaxonPhase && (
                        <button
                          type="button"
                          onClick={() => setAlarmMuted((m) => !m)}
                          title={alarmMuted ? 'Activar alarma' : 'Silenciar alarma'}
                          className="p-1.5 rounded-full bg-black/45 hover:bg-black/70 text-white cursor-pointer"
                        >
                          {alarmMuted ? (
                            <VolumeX className="w-3.5 h-3.5 text-white/70" aria-hidden="true" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
                          )}
                        </button>
                      )}
                    </div>

                    {/* Priority Warning Core */}
                    <div className="text-center pt-1 space-y-1.5">
                      <div
                        className={`mx-auto w-13 h-13 rounded-2xl flex items-center justify-center border shadow-xl ${
                          isStoppedSafe
                            ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                            : 'bg-rose-500/25 border-rose-400/80 text-rose-200 animate-bounce'
                        }`}
                      >
                        {isStoppedSafe ? (
                          <ShieldCheck className="w-7 h-7" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-7 h-7" aria-hidden="true" />
                        )}
                      </div>

                      <h3 className="text-[15.5px] font-black tracking-tight leading-tight text-white">
                        {isCollapseScenario
                          ? isFallen
                            ? 'FLOTA IMBABURA EN SOCAVÓN'
                            : '¡CALZADA COLAPSANDO!'
                          : isStoppedSafe
                            ? 'FLOTA IMBABURA A SALVO'
                            : isOneKmScenario
                              ? 'SOCAVÓN A 1 KM · REDUZCA'
                              : '¡FRENE AHORA! SOCAVÓN'}
                      </h3>

                      <p className="text-[10.5px] leading-snug text-white/85 px-0.5">
                        {isCollapseScenario
                          ? isFallen
                            ? `Flota Imbabura (Disco 34 · IAA-2586) cayó en ${busScenario.socavonName}. Despacho ECU 911 activo.`
                            : `El asfalto cede milímetro a milímetro bajo Flota Imbabura (IAA-2586) en ${busScenario.socavonName}.`
                          : isStoppedSafe
                            ? `Flota Imbabura (Disco 34) detenida con margen de ${formatDistanceLabel(busScenario.distanceToHoleM)} antes del socavón.`
                            : isOneKmScenario
                              ? `Aviso temprano a 1 km para Flota Imbabura (IAA-2586) antes de ${busScenario.socavonName}.`
                              : `Socavón abierto a ${formatDistanceLabel(busScenario.distanceToHoleM)} en ${busScenario.socavonName}.`}
                      </p>
                    </div>
                  </div>

                  {/* Live Telemetry + Road Diagram */}
                  <div className="space-y-2 my-auto py-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="rounded-xl bg-black/45 border border-white/15 px-2 py-1.5 text-center">
                        <div className="text-[8.5px] uppercase tracking-wider text-white/60">
                          Velocidad
                        </div>
                        <div
                          className={`text-[17px] font-mono font-black leading-tight ${
                            isStoppedSafe ? 'text-emerald-300' : 'text-white'
                          }`}
                        >
                          {Math.round(busScenario.speedKmh)}
                          <span className="text-[9.5px] font-normal ml-0.5">km/h</span>
                        </div>
                      </div>
                      <div className="rounded-xl bg-black/45 border border-white/15 px-2 py-1.5 text-center">
                        <div className="text-[8.5px] uppercase tracking-wider text-white/60">
                          {isCollapseScenario ? 'Apertura' : 'Al socavón'}
                        </div>
                        <div
                          className={`text-[17px] font-mono font-black leading-tight ${
                            isStoppedSafe ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {isCollapseScenario
                            ? `${Math.round(busScenario.holeFormation01 * 100)}%`
                            : formatDistanceLabel(busScenario.distanceToHoleM)}
                        </div>
                      </div>
                    </div>

                    {/* Vertical Road Diagram */}
                    <div className="rounded-2xl bg-black/50 border border-white/14 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[9.5px] font-semibold">
                        <span className="text-white/75 truncate max-w-[130px]">
                          {busScenario.streetName}
                        </span>
                        <span
                          className={
                            isStoppedSafe ? 'text-emerald-300' : 'text-rose-300'
                          }
                        >
                          {isCollapseScenario
                            ? isFallen
                              ? 'CAÍDO'
                              : 'COLAPSO'
                            : isStoppedSafe
                              ? 'DETENIDO'
                              : 'FRENANDO'}
                        </span>
                      </div>

                      <div className="relative h-24 rounded-xl bg-zinc-950/90 border border-white/10 overflow-hidden px-3 py-2 flex flex-col justify-between">
                        <div
                          aria-hidden="true"
                          className="absolute left-1/2 -translate-x-1/2 top-3 bottom-3 w-0.5 border-l border-dashed border-white/25"
                        />

                        {/* Top Sinkhole Marker */}
                        <div className="relative z-10 flex items-center justify-between">
                          <span className="text-[8.5px] font-bold text-rose-300 uppercase">
                            Socavón
                          </span>
                          <span
                            className="w-5 h-5 rounded-full bg-rose-600/90 border-2 border-rose-300 transition-transform duration-100"
                            style={{
                              transform: `scale(${Math.max(0.25, busScenario.holeFormation01)})`,
                            }}
                          />
                        </div>

                        {!isCollapseScenario && (
                          <div
                            aria-hidden="true"
                            className="relative z-10 border-t border-dashed border-emerald-400/70 w-full"
                          />
                        )}

                        {/* Animated Bus Badge */}
                        <div
                          className="absolute left-1/2 -translate-x-1/2 z-20 transition-all duration-100"
                          style={{ bottom: `${busDiagramBottomPct}%` }}
                        >
                          <div
                            className={`px-2 py-0.5 rounded-lg border text-[8.5px] font-black inline-flex items-center gap-1 shadow-lg ${
                              isCollapseScenario && (isCollapsing || isFallen)
                                ? 'bg-rose-500 text-white border-rose-200 rotate-12'
                                : isStoppedSafe
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-200'
                                  : 'bg-sky-500 text-slate-950 border-white'
                            }`}
                          >
                            <Bus className="w-3 h-3" aria-hidden="true" />
                            <span>IMBABURA 34</span>
                          </div>
                        </div>

                        <div className="relative z-10 flex items-center justify-between text-[8px] text-white/45">
                          <span>Ruta</span>
                          <span>
                            {isCollapseScenario
                              ? `Hundimiento ${Math.round(busScenario.holeFormation01 * 100)}%`
                              : `Freno ${Math.round(busScenario.brakeIntensity * 100)}%`}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Takeover Buttons */}
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onStartBusScenario(busScenario.mode, busScenario.socavonId)
                      }
                      className="flex-1 py-2.5 px-2.5 rounded-2xl bg-white/16 hover:bg-white/24 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 border border-white/18 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Repetir</span>
                    </button>
                    <button
                      type="button"
                      onClick={onStopBusScenario}
                      className={`flex-1 py-2.5 px-2.5 rounded-2xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        isStoppedSafe
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          : 'bg-black/60 hover:bg-black/80 text-white border border-white/18'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Cerrar</span>
                    </button>
                  </div>
                </div>
              )}

              {/* AUTHENTIC iOS STATUS BAR + DUAL-LENS DYNAMIC ISLAND + 4-BAR LTE BATTERY */}
              <div className="relative z-40 px-4 pt-2.5 pb-1 flex items-center justify-between text-[11px] font-semibold tracking-tight">
                <span className="text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)] w-12">
                  {statusClockStr}
                </span>

                {/* Authentic iPhone Pro Dynamic Island with Visible Dual Optical Lenses */}
                <div
                  className={`flex items-center justify-center rounded-full bg-black transition-all duration-200 shadow-[0_1px_4px_rgba(0,0,0,0.6)] ${
                    busScenario.active && !busScenario.alertTriggered
                      ? 'px-2.5 h-[22px] gap-1.5'
                      : 'w-[80px] h-[22px] px-2.5 justify-between'
                  }`}
                >
                  {busScenario.active && !busScenario.alertTriggered ? (
                    <>
                      <Bus className="w-2.5 h-2.5 text-amber-400 shrink-0" aria-hidden="true" />
                      <span className="text-[9px] font-mono font-semibold text-white/95 tabular-nums">
                        {isCollapseScenario
                          ? `${Math.round(busScenario.speedKmh)} km/h`
                          : formatDistanceLabel(busScenario.distanceToHoleM)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="w-2 h-2 rounded-full bg-transparent" aria-hidden="true" />
                      {/* Center FaceID IR optical dot */}
                      <span
                        aria-hidden="true"
                        className="w-[7px] h-[7px] rounded-full bg-[#15171d] ring-1 ring-white/[0.06]"
                      />
                      {/* Right Sapphire TrueDepth Selfie Lens */}
                      <span
                        aria-hidden="true"
                        className="w-[9px] h-[9px] rounded-full bg-[#0c1428] ring-[1.5px] ring-[#1f2942] flex items-center justify-center"
                      >
                        <span className="w-[3.5px] h-[3.5px] rounded-full bg-[#244482]/75" />
                      </span>
                    </>
                  )}
                </div>

                {/* Right Status Icons: 4-Bar Cellular + LTE + Authentic Horizontal Battery */}
                <div className="flex items-center justify-end gap-1 text-white w-14">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 15 11"
                    className="w-[13px] h-[9.5px] shrink-0 fill-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]"
                  >
                    <rect x="0.5" y="7.5" width="2.2" height="3" rx="0.7" />
                    <rect x="4" y="5.5" width="2.2" height="5" rx="0.7" />
                    <rect x="7.5" y="3" width="2.2" height="7.5" rx="0.7" />
                    <rect x="11" y="0.5" width="2.2" height="10" rx="0.7" />
                  </svg>
                  <span className="text-[8.5px] font-bold tracking-tight leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]">
                    LTE
                  </span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 12"
                    className="w-[20px] h-[10px] shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]"
                  >
                    <rect
                      x="0.75"
                      y="1"
                      width="19.5"
                      height="10"
                      rx="2.6"
                      fill="none"
                      stroke="rgba(255,255,255,0.75)"
                      strokeWidth="1.2"
                    />
                    <rect x="2.3" y="2.5" width="16.4" height="7" rx="1.4" fill="#ffffff" />
                    <path
                      d="M21.6 4.2 C22.5 4.2 22.8 4.8 22.8 6 C22.8 7.2 22.5 7.8 21.6 7.8 Z"
                      fill="rgba(255,255,255,0.75)"
                    />
                  </svg>
                </div>
              </div>

              {/* PAGE 1: AUTHENTIC iOS 16 4x4 HOME SCREEN (MATCHING REFERENCE IMAGE MILLIMETER-BY-MILLIMETER) */}
              {screen === 'home' && (
                <div className="relative z-10 flex-1 flex flex-col justify-between px-3 pt-3 pb-1.5 min-h-0">
                  {/* 4x4 Crisp Apple-Style Squircle App Icon Grid */}
                  <div className="grid grid-cols-4 gap-x-2 gap-y-3 content-start">
                    {/* 1. FaceTime Green -> Colapso Bus Sueño de Bolívar */}
                    <button
                      type="button"
                      onClick={() => onStartBusScenario('colapso_bus', 'socavon_sueno_bolivar')}
                      title="Simular Colapso Flota Imbabura (Sueño de Bolívar)"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-gradient-to-b from-[#5ef574] to-[#19c939] shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 32 32" className="w-[27px] h-[27px] fill-white" aria-hidden="true">
                          <rect x="4" y="9" width="16" height="14" rx="3.2" />
                          <path d="M21 13.4 L27.5 9.8 C28.2 9.4 29 9.9 29 10.7 L29 21.3 C29 22.1 28.2 22.6 27.5 22.2 L21 18.6 Z" />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Colapso
                      </span>
                    </button>

                    {/* 2. Calendar White -> Clima / Horario */}
                    <button
                      type="button"
                      onClick={() => setScreen('clima')}
                      title="Clima y Horario Zaracay"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-white shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex flex-col items-center justify-center pt-0.5 transition-transform duration-150 group-active:scale-90">
                        <span className="text-[8px] font-bold text-[#ff3b30] leading-none tracking-wide">
                          {calDayName}
                        </span>
                        <span className="text-[22px] font-light text-[#1c1c1e] leading-none mt-0.5 tabular-nums">
                          {calDayNum}
                        </span>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Clima
                      </span>
                    </button>

                    {/* 3. Photos Rainbow Flower -> Río Pove 3D */}
                    <button
                      type="button"
                      onClick={() => onSelectCameraPreset('rio_pove')}
                      title="Ver Río Pove 3D"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-white shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 40 40" className="w-[36px] h-[36px]" aria-hidden="true">
                          <g transform="translate(20,20)">
                            <ellipse cx="0" cy="-9.5" rx="4.4" ry="7.4" fill="#ff9500" opacity="0.88" />
                            <ellipse cx="0" cy="-9.5" rx="4.4" ry="7.4" fill="#ffcc00" opacity="0.88" transform="rotate(45)" />
                            <ellipse cx="0" cy="-9.5" rx="4.4" ry="7.4" fill="#34c759" opacity="0.85" transform="rotate(90)" />
                            <ellipse cx="0" cy="-9.5" rx="4.4" ry="7.4" fill="#32ade6" opacity="0.85" transform="rotate(135)" />
                            <ellipse cx="0" cy="-9.5" rx="4.4" ry="7.4" fill="#007aff" opacity="0.85" transform="rotate(180)" />
                            <ellipse cx="0" cy="-9.5" rx="4.4" ry="7.4" fill="#af52de" opacity="0.85" transform="rotate(225)" />
                            <ellipse cx="0" cy="-9.5" rx="4.4" ry="7.4" fill="#ff2d55" opacity="0.85" transform="rotate(270)" />
                            <ellipse cx="0" cy="-9.5" rx="4.4" ry="7.4" fill="#ff3b30" opacity="0.85" transform="rotate(315)" />
                          </g>
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Río Pove
                      </span>
                    </button>

                    {/* 4. Camera Silver -> Cambiar Cámara 3D */}
                    <button
                      type="button"
                      onClick={handleCycleCamera}
                      title="Cambiar ángulo de cámara 3D"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-gradient-to-b from-[#e5e7eb] to-[#9ca3af] shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 36 36" className="w-[30px] h-[30px]" aria-hidden="true">
                          <path
                            d="M12.5 9.5 L14.5 7 L21.5 7 L23.5 9.5 L29.5 9.5 C31.1 9.5 32.5 10.9 32.5 12.5 L32.5 25.5 C32.5 27.1 31.1 28.5 29.5 28.5 L6.5 28.5 C4.9 28.5 3.5 27.1 3.5 25.5 L3.5 12.5 C3.5 10.9 4.9 9.5 6.5 9.5 Z"
                            fill="#27272a"
                          />
                          <circle cx="18" cy="19" r="6.6" fill="#18181b" stroke="#9ca3af" strokeWidth="1.6" />
                          <circle cx="18" cy="19" r="3.2" fill="#3f3f46" />
                          <circle cx="27.5" cy="13.5" r="1.4" fill="#facc15" />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Cámara
                      </span>
                    </button>

                    {/* 5. Mail Sky Blue -> Alerta Temprana 1 km */}
                    <button
                      type="button"
                      onClick={() => onStartBusScenario('alerta_1km')}
                      title="Simular Alerta Preventiva a 1 km"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-gradient-to-b from-[#2f96ff] to-[#1a68f2] shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 36 36" className="w-[29px] h-[29px]" aria-hidden="true">
                          <rect x="4" y="9" width="28" height="18" rx="2.8" fill="#ffffff" />
                          <path
                            d="M5 10.5 L18 20 L31 10.5"
                            fill="none"
                            stroke="#1e75f5"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Alerta 1km
                      </span>
                    </button>

                    {/* 6. Notes Yellow/White -> Plan 72h */}
                    <button
                      type="button"
                      onClick={onGenerateAndOpenPlan}
                      title="Abrir Plan Familiar 72h"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-white overflow-hidden shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex flex-col transition-transform duration-150 group-active:scale-90">
                        <span className="h-[13px] w-full bg-gradient-to-b from-[#ffd426] to-[#f4bc0a] border-b border-dashed border-amber-600/40" />
                        <span className="flex-1 flex flex-col justify-evenly px-1.5 py-1">
                          <span className="h-[1px] w-full bg-zinc-200" />
                          <span className="h-[1px] w-full bg-zinc-200" />
                          <span className="h-[1px] w-full bg-zinc-200" />
                        </span>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Plan 72h
                      </span>
                    </button>

                    {/* 7. Reminders 3-Dot -> Frenado Preventivo 350 m */}
                    <button
                      type="button"
                      onClick={() => onStartBusScenario('frenado_preventivo')}
                      title="Simular Frenado Preventivo a 350 m"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-white shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex flex-col justify-center gap-[5px] px-2 transition-transform duration-150 group-active:scale-90">
                        <span className="flex items-center gap-1.5">
                          <span className="w-[7px] h-[7px] rounded-full border-[1.5px] border-[#0a84ff] flex items-center justify-center">
                            <span className="w-[3px] h-[3px] rounded-full bg-[#0a84ff]" />
                          </span>
                          <span className="flex-1 h-[1.5px] rounded bg-zinc-200" />
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-[7px] h-[7px] rounded-full border-[1.5px] border-[#ff3b30] flex items-center justify-center">
                            <span className="w-[3px] h-[3px] rounded-full bg-[#ff3b30]" />
                          </span>
                          <span className="flex-1 h-[1.5px] rounded bg-zinc-200" />
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-[7px] h-[7px] rounded-full border-[1.5px] border-[#ff9500] flex items-center justify-center">
                            <span className="w-[3px] h-[3px] rounded-full bg-[#ff9500]" />
                          </span>
                          <span className="flex-1 h-[1.5px] rounded bg-zinc-200" />
                        </span>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Frenado
                      </span>
                    </button>

                    {/* 8. Clock Live Analog -> Hora / Clima */}
                    <button
                      type="button"
                      onClick={() => setScreen('clima')}
                      title={`Hora local Santo Domingo (${clockStr})`}
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-[#141416] shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 40 40" className="w-[38px] h-[38px]" aria-hidden="true">
                          <circle cx="20" cy="20" r="17.5" fill="#ffffff" />
                          <text x="20" y="9" textAnchor="middle" fontSize="5" fontWeight="700" fill="#111">12</text>
                          <text x="32.5" y="21.8" textAnchor="middle" fontSize="5" fontWeight="700" fill="#111">3</text>
                          <text x="20" y="34.5" textAnchor="middle" fontSize="5" fontWeight="700" fill="#111">6</text>
                          <text x="7.5" y="21.8" textAnchor="middle" fontSize="5" fontWeight="700" fill="#111">9</text>
                          <line
                            x1="20"
                            y1="20"
                            x2="20"
                            y2="11.5"
                            stroke="#111111"
                            strokeWidth="2"
                            strokeLinecap="round"
                            transform={`rotate(${clockHourDeg} 20 20)`}
                          />
                          <line
                            x1="20"
                            y1="20"
                            x2="20"
                            y2="7.5"
                            stroke="#111111"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            transform={`rotate(${clockMinDeg} 20 20)`}
                          />
                          <line
                            x1="20"
                            y1="22"
                            x2="20"
                            y2="7.5"
                            stroke="#ff9500"
                            strokeWidth="0.9"
                            strokeLinecap="round"
                            transform={`rotate(${(clockMinDeg * 3) % 360} 20 20)`}
                          />
                          <circle cx="20" cy="20" r="1.6" fill="#ff9500" />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Reloj
                      </span>
                    </button>

                    {/* 9. Apple News White/Red N -> Noticias & Alertas */}
                    <button
                      type="button"
                      onClick={() => {
                        setUnreadCount(0);
                        setScreen('alertas');
                      }}
                      title="Noticias y Reportes Flota Imbabura"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="relative w-[46px] h-[46px] rounded-[11px] bg-white shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 36 36" className="w-[28px] h-[28px]" aria-hidden="true">
                          <path d="M8 7 L14.5 7 L28 24.5 L28 29 L21.5 29 L8 11.5 Z" fill="#fa2d48" />
                          <path d="M8 17.5 L15 26.5 L15 29 L8 29 Z" fill="#fa2d48" />
                          <path d="M21 7 L28 7 L28 18.5 L21 9.5 Z" fill="#fa2d48" />
                        </svg>
                        {alertBadgeCount > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#ff3b30] text-white text-[9.5px] font-bold flex items-center justify-center shadow">
                            {alertBadgeCount}
                          </span>
                        )}
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Noticias
                      </span>
                    </button>

                    {/* 10. Black TV Icon -> Vista Panorámica 3D */}
                    <button
                      type="button"
                      onClick={() => onSelectCameraPreset('panoramica')}
                      title="Vista Panorámica 3D Santo Domingo"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-gradient-to-b from-[#252528] to-[#0c0c0e] shadow-[0_4px_10px_rgba(0,0,0,0.28)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <span className="text-[14px] font-bold tracking-tight text-white">3D tv</span>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Vista 3D
                      </span>
                    </button>

                    {/* 11. Podcasts Purple Waves -> Alertas EAS */}
                    <button
                      type="button"
                      onClick={() => {
                        setUnreadCount(0);
                        setScreen('alertas');
                      }}
                      title="Radio y Alertas INAMHI / ECU 911"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-gradient-to-b from-[#c45ef8] to-[#7b1fd2] shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 36 36" className="w-[28px] h-[28px]" aria-hidden="true">
                          <circle cx="18" cy="17" r="11" fill="none" stroke="white" strokeWidth="2.1" opacity="0.7" />
                          <circle cx="18" cy="17" r="7" fill="none" stroke="white" strokeWidth="2.1" opacity="0.9" />
                          <circle cx="18" cy="15.5" r="2.6" fill="white" />
                          <path d="M15.2 21.2 C15.2 19.6 16.5 18.8 18 18.8 C19.5 18.8 20.8 19.6 20.8 21.2 L19.8 29 L16.2 29 Z" fill="white" />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Alertas
                      </span>
                    </button>

                    {/* 12. App Store Blue A -> App Android / QR */}
                    <button
                      type="button"
                      onClick={onOpenAndroidApp}
                      title="Descargar App Alerta Zaracay (QR)"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-gradient-to-b from-[#2fb8ff] to-[#0867f5] shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 36 36" className="w-[29px] h-[29px]" aria-hidden="true">
                          <path d="M18 7.5 L10 26.5" stroke="white" strokeWidth="3" strokeLinecap="round" />
                          <path d="M18 7.5 L26 26.5" stroke="white" strokeWidth="3" strokeLinecap="round" />
                          <path d="M8.5 22 L27.5 22" stroke="white" strokeWidth="3" strokeLinecap="round" />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        App QR
                      </span>
                    </button>

                    {/* 13. Apple Maps Colorful -> Ruta Segura */}
                    <button
                      type="button"
                      onClick={() => setScreen('ruta')}
                      title="Mapa de Ruta Segura"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-[#e5f5d6] overflow-hidden shadow-[0_4px_10px_rgba(0,0,0,0.22)] relative flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 44 44" className="w-full h-full" aria-hidden="true">
                          <rect width="44" height="44" fill="#a8e27c" />
                          <rect x="0" y="0" width="22" height="24" fill="#f3f4f6" />
                          <path d="M 14 0 L 14 44" stroke="#3b82f6" strokeWidth="5.5" />
                          <path d="M 0 18 L 44 36" stroke="#facc15" strokeWidth="4.2" />
                          <path d="M 22 0 L 44 26" stroke="#ffffff" strokeWidth="4" />
                          <path d="M 0 28 L 22 20" stroke="#f472b6" strokeWidth="3.5" />
                          <circle cx="14" cy="24" r="8.2" fill="#007aff" stroke="#ffffff" strokeWidth="1.8" />
                          <path d="M14 19 L17.6 27.5 L14 25.5 L10.4 27.5 Z" fill="#ffffff" />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Mapa
                      </span>
                    </button>

                    {/* 14. Health White + Red Heart -> ECU 911 */}
                    <button
                      type="button"
                      onClick={() => setScreen('call911')}
                      title="Llamada de Emergencia ECU 911"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-white shadow-[0_4px_10px_rgba(0,0,0,0.22)] relative transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 36 36" className="w-full h-full" aria-hidden="true">
                          <path
                            d="M23.5 22.8 C23.5 22.8 15.5 17.6 15.5 12.6 C15.5 10.1 17.4 8.3 19.7 8.3 C21.3 8.3 22.7 9.2 23.5 10.6 C24.3 9.2 25.7 8.3 27.3 8.3 C29.6 8.3 31.5 10.1 31.5 12.6 C31.5 17.6 23.5 22.8 23.5 22.8 Z"
                            fill="#ff2d55"
                          />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        ECU 911
                      </span>
                    </button>

                    {/* 15. Wallet Black + Layered Cards -> Redondel Sueño de Bolívar Socavón */}
                    <button
                      type="button"
                      onClick={() => onStartBusScenario('frenado_preventivo', 'socavon_sueno_bolivar')}
                      title="Simular Prevención en Redondel Sueño de Bolívar"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-[#18181b] shadow-[0_4px_10px_rgba(0,0,0,0.25)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 36 36" className="w-[32px] h-[32px]" aria-hidden="true">
                          <rect x="4" y="8" width="28" height="20" rx="3.5" fill="#d4d4d8" />
                          <rect x="5.5" y="9.5" width="25" height="5" rx="1.5" fill="#38bdf8" />
                          <rect x="5.5" y="12.5" width="25" height="5" rx="1.5" fill="#facc15" />
                          <rect x="5.5" y="15.5" width="25" height="5" rx="1.5" fill="#4ade80" />
                          <rect x="5.5" y="18.2" width="25" height="4.5" rx="1.2" fill="#f87171" />
                          <path
                            d="M4 19.5 L13.5 19.5 C14.5 21.8 21.5 21.8 22.5 19.5 L32 19.5 L32 25 C32 26.8 30.6 28 28.8 28 L7.2 28 C5.4 28 4 26.8 4 25 Z"
                            fill="#e4e4e7"
                          />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Socavón
                      </span>
                    </button>

                    {/* 16. Settings Metallic Gear -> Estado Hidrológico */}
                    <button
                      type="button"
                      onClick={() => setScreen('clima')}
                      title="Estado Hidrológico y Ajustes"
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="w-[46px] h-[46px] rounded-[11px] bg-gradient-to-b from-[#d4d4d8] to-[#71717a] shadow-[0_4px_10px_rgba(0,0,0,0.22)] flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <svg viewBox="0 0 40 40" className="w-[36px] h-[36px]" aria-hidden="true">
                          <circle cx="20" cy="20" r="15" fill="none" stroke="#27272a" strokeWidth="3.2" strokeDasharray="3.1 2.1" />
                          <circle cx="20" cy="20" r="10.5" fill="#3f3f46" stroke="#d4d4d8" strokeWidth="1.8" />
                          <circle cx="20" cy="20" r="4.8" fill="#18181b" stroke="#e4e4e7" strokeWidth="1.5" />
                        </svg>
                      </span>
                      <span className="text-[9px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] tracking-tight leading-none">
                        Ajustes
                      </span>
                    </button>
                  </div>

                  {/* Floating Translucent Search Pill + Frosted 4-Icon iOS Dock */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          setUnreadCount(0);
                          setScreen('alertas');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-[3.5px] rounded-full bg-white/25 hover:bg-white/35 backdrop-blur-md text-[9.5px] font-medium text-white shadow-sm cursor-pointer transition-colors"
                      >
                        <Search className="w-2.5 h-2.5 text-white/95" aria-hidden="true" />
                        <span>Search</span>
                      </button>
                    </div>

                    {/* Exact Frosted Translucent 4-Icon Dock (Phone, Safari, Messages, Music/Siren) */}
                    <div className="grid grid-cols-4 gap-2 px-2.5 py-2 rounded-[24px] bg-white/[0.24] backdrop-blur-xl shadow-[0_6px_18px_rgba(0,0,0,0.18)]">
                      {/* Dock 1: Green Phone -> ECU 911 */}
                      <button
                        type="button"
                        onClick={() => setScreen('call911')}
                        title="Llamar ECU 911"
                        aria-label="Abrir ECU 911"
                        className="h-[46px] rounded-[11px] bg-gradient-to-b from-[#5ef574] to-[#19c939] shadow flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                      >
                        <svg viewBox="0 0 32 32" className="w-[24px] h-[24px] fill-white" aria-hidden="true">
                          <path d="M10.4 5.5 C9.4 5.5 7 7.1 6.7 9.6 C6.3 13.4 9.5 18.6 13.4 22.5 C17.3 26.4 22.5 29.6 26.3 29.2 C28.8 28.9 30.4 26.5 30.4 25.5 C30.4 24.7 26.6 21.8 25.4 21.3 C24.4 20.9 23.1 22.1 22.1 22.8 C20.4 22.1 17.8 20.1 16 18.3 C14.2 16.5 12.2 13.9 11.5 12.2 C12.2 11.2 13.4 9.9 13 8.9 C12.5 7.7 11.2 5.5 10.4 5.5 Z" />
                        </svg>
                      </button>

                      {/* Dock 2: White/Blue Safari Compass -> Ruta Segura */}
                      <button
                        type="button"
                        onClick={() => setScreen('ruta')}
                        title="Ruta Segura"
                        aria-label="Abrir Ruta Segura"
                        className="h-[46px] rounded-[11px] bg-white shadow flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                      >
                        <svg viewBox="0 0 38 38" className="w-[36px] h-[36px]" aria-hidden="true">
                          <circle cx="19" cy="19" r="15.5" fill="#1d9bf0" />
                          <circle cx="19" cy="19" r="14" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" strokeDasharray="1.2 2.4" />
                          <polygon points="19,8 22.2,19 19,17.2 15.8,19" fill="#ff3b30" transform="rotate(38 19 19)" />
                          <polygon points="19,30 22.2,19 19,20.8 15.8,19" fill="#ffffff" transform="rotate(38 19 19)" />
                        </svg>
                      </button>

                      {/* Dock 3: Green Messages Bubble -> Alertas */}
                      <button
                        type="button"
                        onClick={() => {
                          setUnreadCount(0);
                          setScreen('alertas');
                        }}
                        title="Mensajes y Alertas"
                        aria-label="Abrir Alertas"
                        className="h-[46px] rounded-[11px] bg-gradient-to-b from-[#5ef574] to-[#19c939] shadow flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                      >
                        <svg viewBox="0 0 36 36" className="w-[26px] h-[26px] fill-white" aria-hidden="true">
                          <path d="M18 7 C10.8 7 5 11.9 5 18 C5 21.1 6.5 23.9 9 25.9 C8.6 27.6 7.5 29.1 6.4 30 C9.1 29.9 11.8 28.9 13.7 27.9 C15.1 28.3 16.5 28.5 18 28.5 C25.2 28.5 31 23.6 31 18 C31 11.9 25.2 7 18 7 Z" />
                        </svg>
                      </button>

                      {/* Dock 4: Pink-Red Music Note -> Alerta 1 km Sueño de Bolívar + Sirena */}
                      <button
                        type="button"
                        onClick={() => {
                          if (soundEnabled) playPhoneAlertChime('warning');
                          onStartBusScenario('alerta_1km', 'socavon_sueno_bolivar');
                        }}
                        title="Probar Alerta Temprana 1 km (Sueño de Bolívar)"
                        aria-label="Probar Alerta 1 km en Sueño de Bolívar"
                        className="h-[46px] rounded-[11px] bg-gradient-to-b from-[#ff5c7c] to-[#fa233b] shadow flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                      >
                        <svg viewBox="0 0 36 36" className="w-[24px] h-[24px] fill-white" aria-hidden="true">
                          <path d="M25.5 7 L14 9.6 L14 23.2 C13.2 22.8 12.1 22.6 11 22.9 C8.8 23.4 7.4 25.2 7.8 27 C8.2 28.8 10.3 29.8 12.5 29.3 C14.5 28.8 15.8 27.3 15.8 25.6 L15.8 14.3 L24.2 12.4 L24.2 20.8 C23.4 20.4 22.3 20.2 21.2 20.5 C19 21 17.6 22.8 18 24.6 C18.4 26.4 20.5 27.4 22.7 26.9 C24.7 26.4 26 24.9 26 23.2 L26 7.8 C26 7.3 25.8 6.9 25.5 7 Z" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-APP SCREENS WITH NATIVE iOS BACK HEADER */}
              {screen !== 'home' && (
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="px-3 py-1.5 border-b border-white/10 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setScreen('home')}
                      className="inline-flex items-center gap-0.5 text-[11.5px] font-medium text-[#0A84FF] hover:text-sky-300 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4 -ml-1" aria-hidden="true" />
                      <span>Inicio</span>
                    </button>
                    <span className="text-[11.5px] font-semibold text-white">
                      {screen === 'alertas'
                        ? 'Alertas'
                        : screen === 'ruta'
                          ? 'Ruta Segura'
                          : screen === 'clima'
                            ? 'Clima'
                            : 'ECU 911'}
                    </span>
                    <span className="w-11" />
                  </div>

                  <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 scrollbar-none">
                    {screen === 'alertas' && (
                      <>
                        <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-2.5 space-y-1">
                          <div className="flex items-center justify-between text-[9.5px] text-white/60">
                            <span className="inline-flex items-center gap-1 font-semibold text-white/85">
                              {liveStatus.tone === 'emergency' ? (
                                <ShieldAlert className="w-3 h-3 text-rose-400" aria-hidden="true" />
                              ) : (
                                <Radio className="w-3 h-3 text-sky-400" aria-hidden="true" />
                              )}
                              <span>{liveStatus.sender}</span>
                            </span>
                            <span className="font-mono">ahora</span>
                          </div>
                          <div className="text-[12px] font-semibold text-white">{liveStatus.title}</div>
                          <div className="text-[10.5px] text-white/75 leading-snug">{liveStatus.body}</div>
                        </div>

                        {feed.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-xl bg-white/[0.05] border border-white/8 px-2.5 py-2"
                          >
                            <div className="flex items-center justify-between text-[9px] text-white/50">
                              <span className="font-semibold text-white/80 truncate max-w-[130px]">
                                {item.sender}
                              </span>
                              <span className="font-mono">{item.time}</span>
                            </div>
                            <div className="text-[10.5px] font-semibold text-white mt-0.5">
                              {item.title}
                            </div>
                            <div className="text-[9.5px] text-white/65 leading-snug mt-0.5">
                              {item.body}
                            </div>
                          </div>
                        ))}
                      </>
                    )}

                    {screen === 'ruta' && (
                      <div className="space-y-2">
                        {selectedPointSocavonDanger?.inDanger && selectedPointSocavonDanger.socavon && (
                          <div className="rounded-2xl bg-rose-950/75 border border-rose-500/60 p-2.5 space-y-1">
                            <div className="inline-flex items-center gap-1 text-[9.5px] font-bold text-rose-300 uppercase tracking-wider">
                              <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                              <span>PELIGRO · SOCAVÓN</span>
                            </div>
                            <div className="text-[11px] font-bold text-white leading-snug">
                              {selectedPointSocavonDanger.socavon.name}
                            </div>
                            <div className="text-[9.5px] text-rose-100/80 leading-snug">
                              Prof. {selectedPointSocavonDanger.socavon.depthM} m · Evita transitar por este punto.
                            </div>
                          </div>
                        )}
                        <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-3 space-y-1.5">
                          <div
                            className={`text-[10px] font-semibold uppercase tracking-wider ${
                              selectedPointSocavonDanger?.inDanger || route.isStartFlooded
                                ? 'text-rose-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {selectedPointSocavonDanger?.inDanger
                              ? 'Zona en peligro (Socavón)'
                              : route.isStartFlooded
                                ? 'Zona inundada'
                                : 'Punto seguro'}
                          </div>
                          <div className="text-[12.5px] font-bold text-white leading-snug">
                            {route.targetShelter?.name ?? 'Punto Seguro Zaracay'}
                          </div>
                          <div className="text-[10px] text-white/60">
                            Desde: {selectedPoint.label}
                          </div>
                          <div className="pt-1.5 grid grid-cols-2 gap-1.5 text-center">
                            <div className="rounded-xl bg-black/40 py-1.5">
                              <div className="text-[13px] font-mono font-bold text-emerald-300">
                                {route.walkMinutes} min
                              </div>
                              <div className="text-[9px] text-white/50">A pie</div>
                            </div>
                            <div className="rounded-xl bg-black/40 py-1.5">
                              <div className="text-[13px] font-mono font-bold text-sky-300">
                                {route.distanceM} m
                              </div>
                              <div className="text-[9px] text-white/50">Distancia</div>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={onGenerateAndOpenPlan}
                          className="w-full py-2.5 rounded-2xl bg-[#0A84FF] hover:bg-sky-500 text-white text-[11.5px] font-semibold transition-colors cursor-pointer"
                        >
                          Ver plan completo
                        </button>
                      </div>
                    )}

                    {screen === 'clima' && (
                      <div className="space-y-2">
                        <div className="rounded-2xl bg-gradient-to-b from-sky-900/60 to-slate-900/90 border border-white/10 p-3.5 text-center">
                          <div className="text-[11px] text-white/70">Barrio Zaracay</div>
                          <div className="text-[36px] font-extralight text-white leading-none my-1 tabular-nums">
                            {tempC}°
                          </div>
                          <div className="text-[11px] text-sky-200 font-medium">
                            {hydrology.inamhi.label}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="rounded-xl bg-white/[0.06] border border-white/10 p-2.5">
                            <div className="text-[9px] text-white/50 uppercase">Río Pove</div>
                            <div className="text-[14px] font-mono font-bold text-white mt-0.5">
                              +{hydrology.riverRiseM.toFixed(2)} m
                            </div>
                          </div>
                          <div className="rounded-xl bg-white/[0.06] border border-white/10 p-2.5">
                            <div className="text-[9px] text-white/50 uppercase">Lluvia 24h</div>
                            <div className="text-[14px] font-mono font-bold text-white mt-0.5">
                              {Math.round(conditions.rain24hMm)} mm
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {screen === 'call911' && (
                      <div className="h-full flex flex-col items-center justify-between py-4 px-1 text-center">
                        <div className="space-y-1.5">
                          <div className="mx-auto w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
                            <Phone
                              className={`w-6 h-6 text-emerald-400 ${
                                callState === 'ringing' ? 'animate-bounce' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </div>
                          <p className="text-[15px] font-bold text-white pt-1">ECU 911</p>
                          <p className="text-[10.5px] text-white/60">Emergencias Santo Domingo</p>
                          <p className="text-[11px] font-mono text-emerald-400 pt-1">
                            {callState === 'idle'
                              ? 'Listo'
                              : callState === 'ringing'
                                ? 'Llamando...'
                                : `00:${String(callSeconds).padStart(2, '0')}`}
                          </p>
                        </div>

                        {callState === 'connected' && (
                          <div className="w-full rounded-xl bg-white/[0.07] border border-white/10 p-2.5 text-left text-[10px] text-white/85 leading-snug">
                            Ubicación recibida en {selectedPoint.label}. Brigadas alertadas.
                          </div>
                        )}

                        {callState === 'idle' ? (
                          <button
                            type="button"
                            onClick={handleStartCall911}
                            className="w-full py-2.5 rounded-full bg-[#34C759] hover:bg-emerald-400 text-slate-950 font-bold text-[11.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Llamar 911</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleEndCall911}
                            className="w-full py-2.5 rounded-full bg-[#FF3B30] hover:bg-rose-500 text-white font-bold text-[11.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <PhoneOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Colgar</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* AUTHENTIC iOS HOME INDICATOR BAR */}
              <div className="relative z-40 pb-2 pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => setScreen('home')}
                  aria-label="Ir al inicio del iPhone"
                  className="w-24 h-1 rounded-full bg-white/80 hover:bg-white transition-colors cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
