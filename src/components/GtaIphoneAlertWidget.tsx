import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bus,
  ChevronRight,
  ChevronUp,
  CloudRain,
  FileText,
  Home,
  Navigation,
  Phone,
  PhoneOff,
  QrCode,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Volume2,
  VolumeX,
  Waves,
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

  const activeHour =
    manualHour !== null
      ? manualHour
      : (liveWeather?.localHour ?? getEcuadorLocalHour(new Date()));
  const clockStr = formatClock(activeHour);
  const statusClockStr = clockStr.replace(/^0(?=\d:)/, '');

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
              body: `Alerta temprana enviada a Flota Imbabura (IAA-2586) en ${busScenario.streetName}.`,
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

  // Quietly record socavón inspection in Notifications feed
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
      ? 8 + busScenario.progress01 * 34
      : 8 + busScenario.progress01 * 48;

  const statusCardStyle =
    liveStatus.tone === 'emergency'
      ? 'bg-gradient-to-br from-rose-950/90 via-rose-900/65 to-[#1b0910] border-rose-500/50'
      : liveStatus.tone === 'warning'
        ? 'bg-gradient-to-br from-amber-950/85 via-amber-900/50 to-[#181208] border-amber-400/40'
        : liveStatus.tone === 'safe'
          ? 'bg-gradient-to-br from-emerald-950/85 via-emerald-900/50 to-[#081712] border-emerald-400/40'
          : 'bg-gradient-to-br from-sky-950/80 via-slate-900/90 to-[#0c1220] border-sky-400/25';

  const statusPillStyle =
    liveStatus.tone === 'emergency'
      ? 'bg-rose-500 text-white'
      : liveStatus.tone === 'warning'
        ? 'bg-amber-400 text-slate-950'
        : liveStatus.tone === 'safe'
          ? 'bg-emerald-400 text-slate-950'
          : 'bg-sky-400/20 text-sky-200 border border-sky-400/30';

  return (
    <div
      aria-label="iPhone Alerta Zaracay PWA"
      className="pointer-events-none fixed right-4 bottom-4 z-30 flex flex-col items-end justify-end"
    >
      {!raised ? (
        <button
          type="button"
          onClick={() => setRaised(true)}
          title="Abrir Alerta Zaracay PWA (tecla ↑)"
          className={`pointer-events-auto group flex items-center gap-2.5 pl-3 pr-3.5 py-2 rounded-full bg-[#090B10]/95 hover:bg-[#131722] text-white border shadow-[0_16px_38px_-10px_rgba(0,0,0,0.75)] transition-all duration-200 active:scale-[0.97] cursor-pointer ${
            liveStatus.tone === 'emergency'
              ? 'border-rose-500/75 ring-2 ring-rose-500/25'
              : 'border-white/14'
          } ${vibrating ? 'animate-bounce' : ''}`}
        >
          <span className="relative flex items-center justify-center w-6 h-6 rounded-full bg-white/10">
            <Smartphone className="w-3.5 h-3.5 text-white" aria-hidden="true" />
          </span>
          <span className="text-[12px] font-semibold tracking-tight">Alerta Zaracay</span>
          <span className="text-[10.5px] font-mono text-white/55">{clockStr}</span>
          {alertBadgeCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[9.5px] font-bold flex items-center justify-center">
              {alertBadgeCount}
            </span>
          )}
          <ChevronUp className="w-3.5 h-3.5 text-white/55 group-hover:text-white" aria-hidden="true" />
        </button>
      ) : (
        /* AUTHENTIC iPHONE PRO PROPORTIONS (~260 x 536 px) — SPACE BLACK TITANIUM CHASSIS */
        <div
          className={`pointer-events-auto relative w-[252px] sm:w-[264px] h-[518px] sm:h-[542px] max-h-[calc(100vh-2rem)] rounded-[46px] p-[5px] bg-gradient-to-b from-[#494b52] via-[#1b1c20] to-[#36383e] shadow-[0_32px_74px_-14px_rgba(0,0,0,0.92)] ring-1 ring-white/25 flex flex-col transition-transform duration-150 ${
            isKlaxonPhase ? 'ring-2 ring-rose-500 shadow-[0_0_40px_rgba(244,63,94,0.45)]' : ''
          } ${vibrating ? '-rotate-1 scale-[1.012]' : 'rotate-0 scale-100'}`}
        >
          {/* Subtle Metallic Antenna Line Breaks */}
          <span aria-hidden="true" className="absolute top-0 left-[52px] w-[5px] h-[5px] bg-zinc-400/55" />
          <span aria-hidden="true" className="absolute bottom-0 left-[52px] w-[5px] h-[5px] bg-zinc-400/55" />
          <span aria-hidden="true" className="absolute top-[50px] right-0 w-[5px] h-[3.5px] bg-zinc-400/50" />
          <span aria-hidden="true" className="absolute bottom-[54px] left-0 w-[5px] h-[3.5px] bg-zinc-400/50" />

          {/* Titanium Side Hardware Buttons (Action, Vol+, Vol-, Power) */}
          <span aria-hidden="true" className="absolute -left-[3px] top-[72px] w-[3px] h-[16px] rounded-l-sm bg-gradient-to-b from-zinc-500 to-zinc-700" />
          <span aria-hidden="true" className="absolute -left-[3px] top-[102px] w-[3px] h-[32px] rounded-l-sm bg-gradient-to-b from-zinc-500 to-zinc-700" />
          <span aria-hidden="true" className="absolute -left-[3px] top-[142px] w-[3px] h-[32px] rounded-l-sm bg-gradient-to-b from-zinc-500 to-zinc-700" />
          <span aria-hidden="true" className="absolute -right-[3px] top-[114px] w-[3px] h-[48px] rounded-r-sm bg-gradient-to-b from-zinc-500 to-zinc-700" />

          {/* Discreet External Minimize Tab */}
          <button
            type="button"
            onClick={() => setRaised(false)}
            title="Guardar iPhone (Esc)"
            aria-label="Guardar iPhone"
            className="absolute -left-[22px] top-[26px] w-[18px] h-[34px] rounded-l-lg bg-zinc-950/90 hover:bg-zinc-900 border border-r-0 border-white/15 text-white/75 hover:text-white flex items-center justify-center shadow-lg cursor-pointer transition-colors"
          >
            <X className="w-2.5 h-2.5" aria-hidden="true" />
          </button>

          {/* Inner Pure Black OLED Bezel */}
          <div className="relative rounded-[41px] overflow-hidden bg-[#040406] p-[5.5px] flex flex-col flex-1 min-h-0">
            <div className="relative rounded-[36px] overflow-hidden text-white flex flex-col flex-1 min-h-0 bg-[#090D16]">
              {/* FULL-SCREEN EMERGENCY TAKEOVER (z-50: below z-[60] Dynamic Island & Home Indicator!) */}
              {showFullscreenBusTakeover && (
                <div
                  role="alertdialog"
                  aria-live="assertive"
                  aria-label="Alerta crítica de socavón"
                  className={`absolute inset-0 z-50 flex flex-col justify-between px-3.5 pt-10 pb-6 transition-colors duration-300 ${
                    isStoppedSafe
                      ? 'bg-gradient-to-b from-[#042818] via-[#051810] to-[#030a07]'
                      : isCollapseScenario
                        ? 'bg-gradient-to-b from-[#7f0a19] via-[#34050b] to-[#0f0204]'
                        : 'bg-gradient-to-b from-[#690718] via-[#2a040b] to-[#0c0204]'
                  }`}
                >
                  {/* Top Badge + Mute */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase tracking-wider ${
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
                    <div className="text-center pt-0.5 space-y-1">
                      <div
                        className={`mx-auto w-11 h-11 rounded-2xl flex items-center justify-center border shadow-xl ${
                          isStoppedSafe
                            ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                            : 'bg-rose-500/25 border-rose-400/80 text-rose-200 animate-bounce'
                        }`}
                      >
                        {isStoppedSafe ? (
                          <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
                        )}
                      </div>

                      <h3 className="text-[14.5px] font-black tracking-tight leading-tight text-white">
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

                      <p className="text-[10px] leading-snug text-white/85 px-0.5">
                        {isCollapseScenario
                          ? isFallen
                            ? `Flota Imbabura (Disco 34 · IAA-2586) cayó en ${busScenario.socavonName}. Despacho ECU 911.`
                            : `El asfalto cede bajo Flota Imbabura (IAA-2586) en ${busScenario.socavonName}.`
                          : isStoppedSafe
                            ? `Flota Imbabura detenida con amplia holgura de ${formatDistanceLabel(busScenario.distanceToHoleM)} antes del socavón.`
                            : isOneKmScenario
                              ? `Frenado progresivo activado con holgura antes de ${busScenario.socavonName}.`
                              : `Socavón abierto a ${formatDistanceLabel(busScenario.distanceToHoleM)} en ${busScenario.socavonName}.`}
                      </p>
                    </div>
                  </div>

                  {/* Live Telemetry + Road Diagram */}
                  <div className="space-y-1.5 my-auto py-1">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="rounded-xl bg-black/45 border border-white/15 px-2 py-1 text-center">
                        <div className="text-[8px] uppercase tracking-wider text-white/60">
                          Velocidad
                        </div>
                        <div
                          className={`text-[16px] font-mono font-black leading-tight ${
                            isStoppedSafe ? 'text-emerald-300' : 'text-white'
                          }`}
                        >
                          {Math.round(busScenario.speedKmh)}
                          <span className="text-[9px] font-normal ml-0.5">km/h</span>
                        </div>
                      </div>
                      <div className="rounded-xl bg-black/45 border border-white/15 px-2 py-1 text-center">
                        <div className="text-[8px] uppercase tracking-wider text-white/60">
                          {isCollapseScenario ? 'Apertura' : 'Holgura'}
                        </div>
                        <div
                          className={`text-[16px] font-mono font-black leading-tight ${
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
                    <div className="rounded-2xl bg-black/50 border border-white/14 p-2 space-y-1">
                      <div className="flex items-center justify-between text-[9px] font-semibold">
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

                      <div className="relative h-20 rounded-xl bg-zinc-950/90 border border-white/10 overflow-hidden px-3 py-1.5 flex flex-col justify-between">
                        <div
                          aria-hidden="true"
                          className="absolute left-1/2 -translate-x-1/2 top-3 bottom-3 w-0.5 border-l border-dashed border-white/25"
                        />

                        {/* Top Sinkhole Marker */}
                        <div className="relative z-10 flex items-center justify-between">
                          <span className="text-[8px] font-bold text-rose-300 uppercase">
                            Socavón
                          </span>
                          <span
                            className="w-4 h-4 rounded-full bg-rose-600/90 border-2 border-rose-300 transition-transform duration-100"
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
                            className={`px-2 py-0.5 rounded-lg border text-[8px] font-black inline-flex items-center gap-1 shadow-lg ${
                              isCollapseScenario && (isCollapsing || isFallen)
                                ? 'bg-rose-500 text-white border-rose-200 rotate-12'
                                : isStoppedSafe
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-200'
                                  : 'bg-sky-500 text-slate-950 border-white'
                            }`}
                          >
                            <Bus className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>IMBABURA 34</span>
                          </div>
                        </div>

                        <div className="relative z-10 flex items-center justify-between text-[7.5px] text-white/45">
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
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onStartBusScenario(busScenario.mode, busScenario.socavonId)
                      }
                      className="flex-1 py-2 px-2 rounded-2xl bg-white/16 hover:bg-white/24 text-white text-[10.5px] font-semibold inline-flex items-center justify-center gap-1.5 border border-white/18 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Repetir</span>
                    </button>
                    <button
                      type="button"
                      onClick={onStopBusScenario}
                      className={`flex-1 py-2 px-2 rounded-2xl text-[10.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        isStoppedSafe
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          : 'bg-black/60 hover:bg-black/80 text-white border border-white/18'
                      }`}
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                      <span>Cerrar</span>
                    </button>
                  </div>
                </div>
              )}

              {/* AUTHENTIC iOS STATUS BAR + DUAL-LENS DYNAMIC ISLAND (z-[60]: ALWAYS VISIBLE ON TOP OF COLLAPSE!) */}
              <div className="relative z-[60] px-4 pt-2.5 pb-1 flex items-center justify-between text-[10.5px] font-semibold tracking-tight pointer-events-none select-none">
                <span className="text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] w-11">
                  {statusClockStr}
                </span>

                {/* Authentic iPhone Pro Dynamic Island — stays visible during collapse with Live Activity indicator */}
                <div
                  className={`flex items-center justify-center rounded-full bg-black transition-all duration-200 shadow-[0_2px_6px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.08] ${
                    busScenario.active
                      ? 'px-2.5 h-[22px] gap-1.5'
                      : 'w-[78px] h-[22px] px-2.5 justify-between'
                  }`}
                >
                  {busScenario.active ? (
                    <>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isStoppedSafe
                            ? 'bg-emerald-400'
                            : busScenario.alertTriggered
                              ? 'bg-rose-500 animate-ping'
                              : 'bg-amber-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-[8.5px] font-mono font-bold text-white/95 tabular-nums tracking-tight">
                        {busScenario.alertTriggered
                          ? isStoppedSafe
                            ? 'A SALVO'
                            : isCollapseScenario
                              ? 'SOS 911'
                              : 'FRENAR'
                          : isCollapseScenario
                            ? `${Math.round(busScenario.speedKmh)} km/h`
                            : formatDistanceLabel(busScenario.distanceToHoleM)}
                      </span>
                      <span
                        aria-hidden="true"
                        className="w-[8px] h-[8px] rounded-full bg-[#0c1428] ring-[1.2px] ring-[#1f2942] flex items-center justify-center shrink-0"
                      >
                        <span className="w-[3px] h-[3px] rounded-full bg-[#244482]/80" />
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-transparent" aria-hidden="true" />
                      {/* Center FaceID IR optical dot */}
                      <span
                        aria-hidden="true"
                        className="w-[6.5px] h-[6.5px] rounded-full bg-[#15171d] ring-1 ring-white/[0.06]"
                      />
                      {/* Right Sapphire TrueDepth Selfie Lens */}
                      <span
                        aria-hidden="true"
                        className="w-[8.5px] h-[8.5px] rounded-full bg-[#0c1428] ring-[1.5px] ring-[#1f2942] flex items-center justify-center"
                      >
                        <span className="w-[3.2px] h-[3.2px] rounded-full bg-[#244482]/75" />
                      </span>
                    </>
                  )}
                </div>

                {/* Right Status Icons: 4-Bar Cellular + LTE + Authentic Horizontal Battery */}
                <div className="flex items-center justify-end gap-1 text-white w-13">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 15 11"
                    className="w-[12px] h-[9px] shrink-0 fill-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]"
                  >
                    <rect x="0.5" y="7.5" width="2.2" height="3" rx="0.7" />
                    <rect x="4" y="5.5" width="2.2" height="5" rx="0.7" />
                    <rect x="7.5" y="3" width="2.2" height="7.5" rx="0.7" />
                    <rect x="11" y="0.5" width="2.2" height="10" rx="0.7" />
                  </svg>
                  <span className="text-[8px] font-bold tracking-tight leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]">
                    LTE
                  </span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 12"
                    className="w-[19px] h-[9.5px] shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]"
                  >
                    <rect
                      x="0.75"
                      y="1"
                      width="19.5"
                      height="10"
                      rx="2.6"
                      fill="none"
                      stroke="rgba(255,255,255,0.78)"
                      strokeWidth="1.2"
                    />
                    <rect x="2.3" y="2.5" width="16.4" height="7" rx="1.4" fill="#ffffff" />
                    <path
                      d="M21.6 4.2 C22.5 4.2 22.8 4.8 22.8 6 C22.8 7.2 22.5 7.8 21.6 7.8 Z"
                      fill="rgba(255,255,255,0.78)"
                    />
                  </svg>
                </div>
              </div>

              {/* PWA CONTENT SHELL (DIRECTLY INSIDE ALERTA ZARACAY PWA) */}
              <div className="relative z-10 flex-1 flex flex-col min-h-0">
                {/* PWA Top Header */}
                <div className="px-3.5 pt-1 pb-2 border-b border-white/[0.08] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center shadow-md shrink-0">
                      <ShieldAlert className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <div className="text-[11.5px] font-bold tracking-tight text-white truncate">
                        {screen === 'home'
                          ? 'Alerta Zaracay'
                          : screen === 'alertas'
                            ? 'Alertas Activas'
                            : screen === 'ruta'
                              ? 'Ruta Segura'
                              : screen === 'clima'
                                ? 'Río Pove y Clima'
                                : 'ECU 911'}
                      </div>
                      <div className="text-[9px] text-white/50 truncate">
                        Santo Domingo · PWA
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAndroidApp}
                    title="Descargar App / Ver código QR"
                    aria-label="Abrir código QR de la app"
                    className="p-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-white/80 hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Scrollable PWA Body */}
                <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 scrollbar-none">
                  {screen === 'home' && (
                    <>
                      {/* Hero Live Alert Status Card */}
                      <button
                        type="button"
                        onClick={() => {
                          setUnreadCount(0);
                          setScreen('alertas');
                        }}
                        className={`w-full text-left rounded-2xl border p-2.5 space-y-1.5 transition-transform active:scale-[0.985] cursor-pointer ${statusCardStyle}`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[8.5px] font-extrabold uppercase tracking-wider ${statusPillStyle}`}
                          >
                            {liveStatus.tone === 'emergency' ? (
                              <AlertTriangle className="w-2.5 h-2.5" aria-hidden="true" />
                            ) : (
                              <Radio className="w-2.5 h-2.5" aria-hidden="true" />
                            )}
                            <span className="truncate max-w-[130px]">{liveStatus.sender}</span>
                          </span>
                          <span className="text-[9px] font-mono text-white/55">{clockStr}</span>
                        </div>
                        <div className="text-[12px] font-bold text-white leading-snug">
                          {liveStatus.title}
                        </div>
                        <p className="text-[9.5px] text-white/75 leading-snug line-clamp-2">
                          {liveStatus.body}
                        </p>
                        <div className="pt-1 border-t border-white/10 flex items-center justify-between text-[9.5px] text-white/70">
                          <span>
                            Río Pove <strong className="font-mono text-white">+{hydrology.riverRiseM.toFixed(2)} m</strong>
                          </span>
                          <span>
                            Lluvia <strong className="font-mono text-white">{Math.round(conditions.rain24hMm)} mm</strong>
                          </span>
                        </div>
                      </button>

                      {/* Citizen Alert Sections List */}
                      <div className="space-y-1.5">
                        <div className="text-[9px] font-semibold uppercase tracking-wider text-white/40 px-0.5">
                          Secciones de alerta
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setUnreadCount(0);
                            setScreen('alertas');
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-left transition-colors cursor-pointer"
                        >
                          <span className="w-7 h-7 rounded-lg bg-rose-500/20 border border-rose-400/30 text-rose-300 flex items-center justify-center shrink-0">
                            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="text-[11px] font-semibold text-white">
                              Alertas y Boletines
                            </div>
                            <div className="text-[9px] text-white/55 truncate">
                              {feed[0]?.title ?? 'Sin boletines pendientes'}
                            </div>
                          </div>
                          {alertBadgeCount > 0 ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold">
                              {alertBadgeCount}
                            </span>
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-white/35 shrink-0" aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setScreen('ruta')}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-left transition-colors cursor-pointer"
                        >
                          <span className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="text-[11px] font-semibold text-white">
                              Ruta Segura a Refugio
                            </div>
                            <div className="text-[9px] text-white/55 truncate">
                              {route.targetShelter?.name ?? 'Punto Seguro'} · {route.walkMinutes} min
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-white/35 shrink-0" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setScreen('clima')}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-left transition-colors cursor-pointer"
                        >
                          <span className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                            <Waves className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="text-[11px] font-semibold text-white">
                              Río Pove y Clima
                            </div>
                            <div className="text-[9px] text-white/55 truncate">
                              {tempC}°C · {hydrology.inamhi.label}
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-white/35 shrink-0" aria-hidden="true" />
                        </button>

                        {/* Quick Bolívar Bus Alert Simulations */}
                        <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-2 space-y-1.5">
                          <div className="flex items-center justify-between text-[9px] font-semibold text-white/60 uppercase tracking-wider">
                            <span className="inline-flex items-center gap-1">
                              <Bus className="w-3 h-3 text-rose-400" aria-hidden="true" />
                              <span>Alerta Vial · Bolívar</span>
                            </span>
                            <span className="text-white/40">Flota Imbabura</span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onStartBusScenario('colapso_bus', 'socavon_sueno_bolivar')}
                              className="py-1.5 px-2 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white text-[9.5px] font-semibold transition-colors cursor-pointer"
                            >
                              Colapso bus
                            </button>
                            <button
                              type="button"
                              onClick={() => onStartBusScenario('alerta_1km', 'socavon_sueno_bolivar')}
                              className="py-1.5 px-2 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-white text-[9.5px] font-semibold transition-colors cursor-pointer"
                            >
                              Alerta holgura
                            </button>
                          </div>
                        </div>

                        {/* Quick Action Row: Plan 72h + ECU 911 */}
                        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={onGenerateAndOpenPlan}
                            className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-white text-[10px] font-semibold transition-colors cursor-pointer"
                          >
                            <FileText className="w-3 h-3 text-amber-300" aria-hidden="true" />
                            <span>Plan 72h</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setScreen('call911')}
                            className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/40 text-rose-200 text-[10px] font-semibold transition-colors cursor-pointer"
                          >
                            <Phone className="w-3 h-3 text-rose-300" aria-hidden="true" />
                            <span>ECU 911</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  {screen === 'alertas' && (
                    <>
                      <div className={`rounded-2xl border p-2.5 space-y-1 ${statusCardStyle}`}>
                        <div className="flex items-center justify-between text-[9px] text-white/65">
                          <span className="inline-flex items-center gap-1 font-semibold text-white">
                            {liveStatus.tone === 'emergency' ? (
                              <ShieldAlert className="w-3 h-3 text-rose-400" aria-hidden="true" />
                            ) : (
                              <Radio className="w-3 h-3 text-sky-400" aria-hidden="true" />
                            )}
                            <span>{liveStatus.sender}</span>
                          </span>
                          <span className="font-mono">ahora</span>
                        </div>
                        <div className="text-[11.5px] font-semibold text-white">{liveStatus.title}</div>
                        <div className="text-[10px] text-white/75 leading-snug">{liveStatus.body}</div>
                      </div>

                      {feed.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl bg-white/[0.05] border border-white/8 px-2.5 py-2"
                        >
                          <div className="flex items-center justify-between text-[8.5px] text-white/50">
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
                          <div className="inline-flex items-center gap-1 text-[9px] font-bold text-rose-300 uppercase tracking-wider">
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
                      <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-2.5 space-y-1.5">
                        <div
                          className={`text-[9.5px] font-semibold uppercase tracking-wider ${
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
                        <div className="text-[12px] font-bold text-white leading-snug">
                          {route.targetShelter?.name ?? 'Punto Seguro Zaracay'}
                        </div>
                        <div className="text-[9.5px] text-white/60">
                          Desde: {selectedPoint.label}
                        </div>
                        <div className="pt-1 grid grid-cols-2 gap-1.5 text-center">
                          <div className="rounded-xl bg-black/40 py-1.5">
                            <div className="text-[12.5px] font-mono font-bold text-emerald-300">
                              {route.walkMinutes} min
                            </div>
                            <div className="text-[8.5px] text-white/50">A pie</div>
                          </div>
                          <div className="rounded-xl bg-black/40 py-1.5">
                            <div className="text-[12.5px] font-mono font-bold text-sky-300">
                              {route.distanceM} m
                            </div>
                            <div className="text-[8.5px] text-white/50">Distancia</div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={onGenerateAndOpenPlan}
                        className="w-full py-2 rounded-xl bg-[#0A84FF] hover:bg-sky-500 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        Ver plan completo 72h
                      </button>
                    </div>
                  )}

                  {screen === 'clima' && (
                    <div className="space-y-2">
                      <div className="rounded-2xl bg-gradient-to-b from-sky-900/60 to-slate-900/90 border border-white/10 p-3 text-center">
                        <div className="text-[10.5px] text-white/70">Barrio Zaracay</div>
                        <div className="text-[34px] font-extralight text-white leading-none my-1 tabular-nums">
                          {tempC}°
                        </div>
                        <div className="text-[10.5px] text-sky-200 font-medium">
                          {hydrology.inamhi.label}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="rounded-xl bg-white/[0.06] border border-white/10 p-2">
                          <div className="text-[8.5px] text-white/50 uppercase">Río Pove</div>
                          <div className="text-[13.5px] font-mono font-bold text-white mt-0.5">
                            +{hydrology.riverRiseM.toFixed(2)} m
                          </div>
                        </div>
                        <div className="rounded-xl bg-white/[0.06] border border-white/10 p-2">
                          <div className="text-[8.5px] text-white/50 uppercase">Lluvia 24h</div>
                          <div className="text-[13.5px] font-mono font-bold text-white mt-0.5">
                            {Math.round(conditions.rain24hMm)} mm
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectCameraPreset('rio_pove')}
                        className="w-full py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-white text-[10.5px] font-semibold transition-colors cursor-pointer"
                      >
                        Enfocar cauce Río Pove en 3D
                      </button>
                    </div>
                  )}

                  {screen === 'call911' && (
                    <div className="h-full flex flex-col items-center justify-between py-3 px-1 text-center">
                      <div className="space-y-1">
                        <div className="mx-auto w-13 h-13 rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
                          <Phone
                            className={`w-5.5 h-5.5 text-emerald-400 ${
                              callState === 'ringing' ? 'animate-bounce' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </div>
                        <p className="text-[14.5px] font-bold text-white pt-1">ECU 911</p>
                        <p className="text-[10px] text-white/60">Emergencias Santo Domingo</p>
                        <p className="text-[11px] font-mono text-emerald-400 pt-0.5">
                          {callState === 'idle'
                            ? 'Listo'
                            : callState === 'ringing'
                              ? 'Llamando...'
                              : `00:${String(callSeconds).padStart(2, '0')}`}
                        </p>
                      </div>

                      {callState === 'connected' && (
                        <div className="w-full rounded-xl bg-white/[0.07] border border-white/10 p-2 text-left text-[9.5px] text-white/85 leading-snug">
                          Ubicación recibida en {selectedPoint.label}. Brigadas alertadas.
                        </div>
                      )}

                      {callState === 'idle' ? (
                        <button
                          type="button"
                          onClick={handleStartCall911}
                          className="w-full py-2.5 rounded-full bg-[#34C759] hover:bg-emerald-400 text-slate-950 font-bold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Llamar 911</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleEndCall911}
                          className="w-full py-2.5 rounded-full bg-[#FF3B30] hover:bg-rose-500 text-white font-bold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <PhoneOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Colgar</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Native Bottom PWA Tab Bar */}
                <nav
                  aria-label="Navegación PWA Alerta Zaracay"
                  className="px-2 pt-1.5 pb-1 bg-[#070A12]/95 border-t border-white/[0.08] grid grid-cols-5 gap-0.5"
                >
                  {(
                    [
                      { id: 'home', label: 'Inicio', Icon: Home },
                      { id: 'alertas', label: 'Alertas', Icon: Bell },
                      { id: 'ruta', label: 'Ruta', Icon: Navigation },
                      { id: 'clima', label: 'Clima', Icon: CloudRain },
                      { id: 'call911', label: '911', Icon: Phone },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = screen === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          if (id === 'alertas') setUnreadCount(0);
                          setScreen(id);
                        }}
                        className={`relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg transition-colors cursor-pointer ${
                          active ? 'text-[#0A84FF]' : 'text-white/45 hover:text-white/80'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="text-[8.5px] font-medium leading-none">{label}</span>
                        {id === 'alertas' && alertBadgeCount > 0 && !active && (
                          <span className="absolute top-0.5 right-2.5 w-1.5 h-1.5 rounded-full bg-rose-500" />
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* AUTHENTIC iOS HOME INDICATOR BAR (z-[60]: ALWAYS VISIBLE ON TOP) */}
              <div className="relative z-[60] pb-1.5 pt-0.5 flex justify-center bg-transparent">
                <button
                  type="button"
                  onClick={() => setScreen('home')}
                  aria-label="Volver al inicio de la PWA"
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
