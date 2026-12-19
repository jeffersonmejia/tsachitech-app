import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryFull,
  Bell,
  Bus,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  CloudRain,
  Navigation,
  Phone,
  PhoneOff,
  QrCode,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Signal,
  Smartphone,
  Volume2,
  VolumeX,
  Waves,
  Wifi,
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
        /* AUTHENTIC MODERN IPHONE 16 PRO TITANIUM CHASSIS */
        <div
          className={`pointer-events-auto relative w-[252px] sm:w-[268px] h-full rounded-[44px] p-[7px] bg-gradient-to-b from-[#3f4148] via-[#1c1d21] to-[#2e3036] shadow-[0_30px_70px_-14px_rgba(0,0,0,0.9)] ring-1 ring-white/20 flex flex-col transition-transform duration-150 ${
            isKlaxonPhase ? 'ring-2 ring-rose-500 shadow-[0_0_40px_rgba(244,63,94,0.45)]' : ''
          } ${vibrating ? '-rotate-1 scale-[1.012]' : 'rotate-0 scale-100'}`}
        >
          {/* Titanium Side Hardware Buttons */}
          <span aria-hidden="true" className="absolute -left-[2.5px] top-[74px] w-[2.5px] h-5 rounded-l bg-zinc-500" />
          <span aria-hidden="true" className="absolute -left-[2.5px] top-[106px] w-[2.5px] h-9 rounded-l bg-zinc-500" />
          <span aria-hidden="true" className="absolute -left-[2.5px] top-[150px] w-[2.5px] h-9 rounded-l bg-zinc-500" />
          <span aria-hidden="true" className="absolute -right-[2.5px] top-[118px] w-[2.5px] h-14 rounded-r bg-zinc-500" />

          {/* Inner Black Bezel + OLED iOS Screen */}
          <div className="relative rounded-[37px] overflow-hidden bg-black p-[2px] flex flex-col flex-1 min-h-0">
            <div
              className="relative rounded-[35px] overflow-hidden text-white flex flex-col flex-1 min-h-0"
              style={{
                background:
                  screen === 'home'
                    ? 'radial-gradient(120% 75% at 15% 10%, #1d3566 0%, #0d162d 42%, #070911 76%, #140f24 100%)'
                    : '#090B10',
              }}
            >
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

              {/* AUTHENTIC iOS STATUS BAR + SLEEK DYNAMIC ISLAND */}
              <div className="relative z-40 px-4 pt-2.5 pb-1.5 flex items-center justify-between text-[11px] font-semibold tracking-tight">
                <span className="text-white/95 tabular-nums w-11">{clockStr}</span>

                {/* Real Minimalist Dynamic Island Pill */}
                <div
                  className={`flex items-center justify-center rounded-full bg-black transition-all duration-200 border border-white/[0.06] ${
                    busScenario.active && !busScenario.alertTriggered
                      ? 'px-2.5 h-[22px] gap-1.5'
                      : 'w-[74px] h-[21px]'
                  }`}
                >
                  {busScenario.active && !busScenario.alertTriggered ? (
                    <>
                      <Bus className="w-2.5 h-2.5 text-amber-400 shrink-0" aria-hidden="true" />
                      <span className="text-[9px] font-mono font-semibold text-white/90 tabular-nums">
                        {isCollapseScenario
                          ? `${Math.round(busScenario.speedKmh)} km/h`
                          : formatDistanceLabel(busScenario.distanceToHoleM)}
                      </span>
                    </>
                  ) : (
                    /* Subtle front TrueDepth camera glass dot */
                    <span className="ml-auto mr-2 w-2.5 h-2.5 rounded-full bg-[#0b1326] ring-1 ring-white/10" />
                  )}
                </div>

                <div className="flex items-center justify-end gap-1 text-white/90 w-11">
                  <Signal className="w-3 h-3" aria-hidden="true" />
                  <Wifi className="w-3 h-3" aria-hidden="true" />
                  <BatteryFull className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              </div>

              {/* PAGE 1: AUTHENTIC MINIMALIST iOS HOME SCREEN (ICON-FIRST, ZERO CLUTTER) */}
              {screen === 'home' && (
                <div className="flex-1 flex flex-col justify-between px-4 pt-4 pb-2.5 min-h-0">
                  {/* Airy Minimalist iOS Lock/Weather Widget */}
                  <div className="text-center pt-1 pb-3">
                    <div className="text-[40px] font-extralight tracking-tight leading-none text-white tabular-nums">
                      {clockStr}
                    </div>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-white/75">
                      <span>Zaracay</span>
                      <span className="opacity-40">·</span>
                      <span className="tabular-nums">{tempC}°</span>
                    </div>
                  </div>

                  {/* Crisp 3-Column iOS Squircle App Icon Grid */}
                  <div className="grid grid-cols-3 gap-x-3 gap-y-4 my-auto px-0.5">
                    {/* Escenario 1: Colapso milimétrico Flota Imbabura en Redondel Sueño de Bolívar */}
                    <button
                      type="button"
                      onClick={() => onStartBusScenario('colapso_bus', 'socavon_sueno_bolivar')}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-[52px] h-[52px] rounded-[14px] bg-gradient-to-br from-[#FF453A] to-[#B91C1C] shadow-[0_8px_20px_-6px_rgba(239,68,68,0.65)] ring-1 ring-white/20 flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <AlertTriangle className="w-6 h-6 text-white" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 tracking-tight">
                        Colapso
                      </span>
                    </button>

                    {/* Escenario 2: Alerta temprana a 1 km */}
                    <button
                      type="button"
                      onClick={() => onStartBusScenario('alerta_1km')}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-[52px] h-[52px] rounded-[14px] bg-gradient-to-br from-[#FF9F0A] to-[#D97706] shadow-[0_8px_20px_-6px_rgba(245,158,11,0.55)] ring-1 ring-white/20 flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <Radio className="w-6 h-6 text-white" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 tracking-tight">
                        Alerta 1km
                      </span>
                    </button>

                    {/* Escenario 3: Frenado preventivo a 350 m */}
                    <button
                      type="button"
                      onClick={() => onStartBusScenario('frenado_preventivo')}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-[52px] h-[52px] rounded-[14px] bg-gradient-to-br from-[#0A84FF] to-[#1D4ED8] shadow-[0_8px_20px_-6px_rgba(10,132,255,0.55)] ring-1 ring-white/20 flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <Bus className="w-6 h-6 text-white" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 tracking-tight">
                        Frenado
                      </span>
                    </button>

                    {/* Alertas */}
                    <button
                      type="button"
                      onClick={() => {
                        setUnreadCount(0);
                        setScreen('alertas');
                      }}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span className="relative w-[52px] h-[52px] rounded-[14px] bg-gradient-to-br from-[#FF375F] to-[#9F1239] shadow-[0_8px_18px_-6px_rgba(244,63,94,0.5)] ring-1 ring-white/20 flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <Bell className="w-6 h-6 text-white" aria-hidden="true" />
                        {alertBadgeCount > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF3B30] text-white text-[10px] font-bold flex items-center justify-center shadow">
                            {alertBadgeCount}
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] font-medium text-white/90 tracking-tight">
                        Alertas
                      </span>
                    </button>

                    {/* Ruta Segura */}
                    <button
                      type="button"
                      onClick={() => setScreen('ruta')}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-[52px] h-[52px] rounded-[14px] bg-gradient-to-br from-[#30D158] to-[#047857] shadow-[0_8px_18px_-6px_rgba(16,185,129,0.5)] ring-1 ring-white/20 flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <Navigation className="w-6 h-6 text-white" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 tracking-tight">
                        Ruta
                      </span>
                    </button>

                    {/* Río Pove 3D */}
                    <button
                      type="button"
                      onClick={() => onSelectCameraPreset('rio_pove')}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-[52px] h-[52px] rounded-[14px] bg-gradient-to-br from-[#32ADE6] to-[#0369A1] shadow-[0_8px_18px_-6px_rgba(14,165,233,0.5)] ring-1 ring-white/20 flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <Waves className="w-6 h-6 text-white" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 tracking-tight">
                        Río Pove
                      </span>
                    </button>

                    {/* Clima */}
                    <button
                      type="button"
                      onClick={() => setScreen('clima')}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-[52px] h-[52px] rounded-[14px] bg-gradient-to-br from-[#64D2FF] to-[#2563EB] shadow-[0_8px_18px_-6px_rgba(59,130,246,0.45)] ring-1 ring-white/20 flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <CloudRain className="w-6 h-6 text-white" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 tracking-tight">
                        Clima
                      </span>
                    </button>

                    {/* App QR */}
                    <button
                      type="button"
                      onClick={onOpenAndroidApp}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-[52px] h-[52px] rounded-[14px] bg-gradient-to-br from-[#BF5AF2] to-[#6D28D9] shadow-[0_8px_18px_-6px_rgba(139,92,246,0.45)] ring-1 ring-white/20 flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <QrCode className="w-6 h-6 text-white" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 tracking-tight">
                        App QR
                      </span>
                    </button>

                    {/* ECU 911 */}
                    <button
                      type="button"
                      onClick={() => setScreen('call911')}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-[52px] h-[52px] rounded-[14px] bg-gradient-to-br from-[#34C759] to-[#15803D] shadow-[0_8px_18px_-6px_rgba(34,197,94,0.45)] ring-1 ring-white/20 flex items-center justify-center transition-transform duration-150 group-active:scale-90">
                        <Phone className="w-6 h-6 text-white" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 tracking-tight">
                        ECU 911
                      </span>
                    </button>
                  </div>

                  {/* Page Dots + Translucent Frosted iOS Dock */}
                  <div className="space-y-2.5 pt-2">
                    <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      <span className="w-1.5 h-1.5 rounded-full bg-white/30" />
                    </div>

                    <div className="grid grid-cols-4 gap-2 p-2 rounded-[22px] bg-white/[0.13] backdrop-blur-xl border border-white/[0.12]">
                      <button
                        type="button"
                        onClick={() => setScreen('call911')}
                        title="ECU 911"
                        aria-label="Abrir ECU 911"
                        className="h-11 rounded-[13px] bg-gradient-to-br from-[#34C759] to-[#16A34A] flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                      >
                        <Phone className="w-5 h-5 text-white" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUnreadCount(0);
                          setScreen('alertas');
                        }}
                        title="Alertas"
                        aria-label="Abrir Alertas"
                        className="h-11 rounded-[13px] bg-gradient-to-br from-[#FF375F] to-[#BE123C] flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                      >
                        <Bell className="w-5 h-5 text-white" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setScreen('ruta')}
                        title="Ruta Segura"
                        aria-label="Abrir Ruta Segura"
                        className="h-11 rounded-[13px] bg-gradient-to-br from-[#0A84FF] to-[#1D4ED8] flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                      >
                        <Navigation className="w-5 h-5 text-white" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRaised(false)}
                        title="Guardar iPhone (Esc)"
                        aria-label="Guardar iPhone"
                        className="h-11 rounded-[13px] bg-white/14 hover:bg-white/22 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                      >
                        <ChevronDown className="w-5 h-5 text-white" aria-hidden="true" />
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
