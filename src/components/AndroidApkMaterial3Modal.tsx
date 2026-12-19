import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ChevronRight,
  CloudRain,
  Copy,
  Download,
  Droplets,
  ExternalLink,
  Home,
  MapPin,
  MessageSquare,
  Moon,
  Navigation,
  Phone,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  Share,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
  Waves,
  WifiOff,
  Wind,
  X,
} from 'lucide-react';
import {
  type BridgePoint,
  type LiveCurrentWeather,
  type ShelterPoint,
  type WeatherDayForecast,
} from '../data/santoDomingoData';
import { classifyInamhiLitoral, type computeHydrologySummary } from '../sim/inamhi';
import {
  ZARACAY_SOCAVONES,
  detectSocavonDangerAtPoint,
  type SocavonRecord,
} from '../data/socavonesAndMaterials';
import {
  MOBILE_ALERT_LEVELS,
  VIRTUAL_ZARACAY_POINTS,
  computeMobileSafeRoute,
  isBridgeClosedAtSeverity,
  mapRealConditionsToSeverity,
  type MobileAlertSeverity,
  type VirtualZaracayPoint,
} from '../data/mobileAlertData';
import { ZaracayOfflineMap2D } from './ZaracayOfflineMap2D';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

type PwaTab = 'inicio' | 'mapa' | 'alertas' | 'ajustes';
type QrTarget = 'pwa' | 'web';

const PUBLIC_SHARED_APP_URL = 'https://tsachitech-app.vercel.app';
const PUBLIC_URL_STORAGE_KEY = 'zaracay_public_share_url_v8';

function playAlertTone(urgent: boolean): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(urgent ? [300, 120, 300, 120, 450] : [180, 90, 180]);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const pulses = urgent ? [880, 660, 920] : [640, 780];
    pulses.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = urgent ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.22);
      gain.gain.setValueAtTime(0.001, now + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(urgent ? 0.14 : 0.08, now + idx * 0.22 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.22);
      osc.stop(now + idx * 0.22 + 0.2);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore autoplay/audio restrictions
  }
}

function sendNativeNotification(title: string, body: string, tag: string): boolean {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (Notification.permission !== 'granted') return false;
    new Notification(title, {
      body,
      tag,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
    });
    return true;
  } catch {
    return false;
  }
}

function isPrivateDevHost(url: string): boolean {
  return /ais-dev-|localhost|127\.0\.0\.1/i.test(url);
}

function getPublicDefaultOriginUrl(): string {
  if (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)) {
    const origin = window.location.origin.replace(/\/+$/, '');
    if (!isPrivateDevHost(origin)) {
      return origin;
    }
  }
  return PUBLIC_SHARED_APP_URL;
}

function normalizePublicBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return getPublicDefaultOriginUrl();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

interface AndroidApkMaterial3ModalProps {
  open: boolean;
  fullscreenMobile?: boolean;
  onClose: () => void;
  liveWeather: LiveCurrentWeather | null;
  weatherDays: WeatherDayForecast[];
  weatherSource: string;
  weatherUpdatedAt?: string | null;
  isRefreshingWeather?: boolean;
  onRefreshWeather?: () => void;
  onDarkModeChange?: (dark: boolean) => void;
  hydrology: ReturnType<typeof computeHydrologySummary>;
  demoTab?: PwaTab | null;
  demoSeverity?: MobileAlertSeverity | null;
  narratorDockedLeft?: boolean;
  repairedSocavonIds?: readonly string[];
}

const NO_REPAIRS: readonly string[] = [];

export function AndroidApkMaterial3Modal({
  open,
  fullscreenMobile = false,
  onClose,
  liveWeather,
  weatherDays,
  weatherSource,
  weatherUpdatedAt = null,
  isRefreshingWeather = false,
  onRefreshWeather,
  onDarkModeChange,
  hydrology,
  demoTab = null,
  demoSeverity = null,
  narratorDockedLeft = false,
  repairedSocavonIds = NO_REPAIRS,
}: AndroidApkMaterial3ModalProps) {
  const [tab, setTab] = useState<PwaTab>('inicio');
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('zaracay_pwa_dark_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [activePoint, setActivePoint] = useState<VirtualZaracayPoint>(VIRTUAL_ZARACAY_POINTS[0]);
  const [severityOverride, setSeverityOverride] = useState<MobileAlertSeverity | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('zaracay_pwa_dark_v1', String(dark));
    } catch {
      // ignore
    }
    onDarkModeChange?.(dark);
  }, [dark, onDarkModeChange]);

  // Sync live phone tab & alert level when driven by the 5-minute automatic showcase
  useEffect(() => {
    if (!open || fullscreenMobile) return;
    if (demoTab) {
      setTab(demoTab);
    }
  }, [open, fullscreenMobile, demoTab]);

  useEffect(() => {
    if (!open || fullscreenMobile) return;
    if (demoSeverity !== null) {
      setSeverityOverride(demoSeverity);
    }
  }, [open, fullscreenMobile, demoSeverity]);
  const [offlineSaved, setOfflineSaved] = useState<boolean>(() => {
    try {
      return localStorage.getItem('zaracay_pwa_offline_v1') === 'true';
    } catch {
      return true;
    }
  });
  const [smsPhone, setSmsPhone] = useState<string>(() => {
    try {
      return localStorage.getItem('zaracay_pwa_sms_v1') || '';
    } catch {
      return '';
    }
  });
  const [smsSaved, setSmsSaved] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem('zaracay_pwa_sms_v1'));
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const [selectedShelterNote, setSelectedShelterNote] = useState<ShelterPoint | null>(null);
  const [selectedBridgeNote, setSelectedBridgeNote] = useState<BridgePoint | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);

  // Public no-login URL for QR codes & links (never defaults to private Google-auth ais-dev)
  const [qrTarget, setQrTarget] = useState<QrTarget>('pwa');
  const [publicBaseUrl, setPublicBaseUrl] = useState<string>(() => {
    const publicOrigin = getPublicDefaultOriginUrl();
    try {
      localStorage.removeItem('zaracay_live_app_url_v6');
      const saved = localStorage.getItem(PUBLIC_URL_STORAGE_KEY);
      if (saved && /^https?:\/\//i.test(saved) && !isPrivateDevHost(saved)) {
        return normalizePublicBaseUrl(saved);
      }
    } catch {
      // ignore
    }
    return publicOrigin;
  });
  const [qrDataUrlPwa, setQrDataUrlPwa] = useState<string>('');
  const [qrDataUrlWeb, setQrDataUrlWeb] = useState<string>('');
  const [copiedQr, setCopiedQr] = useState<QrTarget | null>(null);
  const [soundAlertsEnabled, setSoundAlertsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('zaracay_pwa_sound_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const lastAlertKeyRef = useRef<string>('');

  const { canInstallNative, isInstalled, isIOS, installApp } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const liveSeverity = useMemo(
    () => mapRealConditionsToSeverity(hydrology.inamhi.level, hydrology.riverRiseM),
    [hydrology],
  );
  const activeSeverity: MobileAlertSeverity = severityOverride ?? liveSeverity;
  const levelInfo = MOBILE_ALERT_LEVELS[activeSeverity];
  const isAlertRed = activeSeverity === 'ROJA' || activeSeverity === 'NARANJA';

  const effectiveRiverRise = useMemo(() => {
    if (!severityOverride) return hydrology.riverRiseM;
    if (severityOverride === 'VERDE') return 0.4;
    if (severityOverride === 'AMARILLA') return 1.4;
    if (severityOverride === 'NARANJA') return 2.4;
    return 3.5;
  }, [severityOverride, hydrology.riverRiseM]);

  const activeRoute = useMemo(
    () => computeMobileSafeRoute(activePoint, activeSeverity, repairedSocavonIds, effectiveRiverRise),
    [activePoint, activeSeverity, repairedSocavonIds, effectiveRiverRise],
  );
  const todayForecast = weatherDays[0];

  const activeSocavones = useMemo<SocavonRecord[]>(() => {
    const repairedSet = new Set(repairedSocavonIds);
    return ZARACAY_SOCAVONES.filter((s) => !repairedSet.has(s.id));
  }, [repairedSocavonIds]);

  const socavonDanger = useMemo(
    () =>
      detectSocavonDangerAtPoint(
        activePoint.lat,
        activePoint.lon,
        ZARACAY_SOCAVONES,
        [...repairedSocavonIds],
        90,
      ),
    [activePoint.lat, activePoint.lon, repairedSocavonIds],
  );

  const forecastWithInamhi = useMemo(
    () =>
      weatherDays.slice(0, 3).map((d) => ({
        ...d,
        inamhi: classifyInamhiLitoral(d.precipitationMm),
      })),
    [weatherDays],
  );

  const upcomingStormDay = useMemo(
    () =>
      forecastWithInamhi.find(
        (d) => d.inamhi.level === 'alto' || d.inamhi.level === 'muy_alto' || d.inamhi.level === 'critico',
      ) ?? null,
    [forecastWithInamhi],
  );

  const publicWebUrl = `${normalizePublicBaseUrl(publicBaseUrl)}/`;
  const publicPwaUrl = `${normalizePublicBaseUrl(publicBaseUrl)}/app`;

  const googleMapsDirectionsUrl = activeRoute.shelter
    ? `https://www.google.com/maps/dir/?api=1&origin=${activePoint.lat.toFixed(6)},${activePoint.lon.toFixed(6)}&destination=${activeRoute.shelter.lat.toFixed(6)},${activeRoute.shelter.lon.toFixed(6)}&travelmode=walking`
    : `https://www.google.com/maps/search/?api=1&query=${activePoint.lat.toFixed(6)},${activePoint.lon.toFixed(6)}`;

  const whatsappShareUrl = useMemo(() => {
    const shelterPart = activeRoute.shelter
      ? `Refugio sugerido: ${activeRoute.shelter.name} (${activeRoute.walkMinutes} min).`
      : 'Consultando ruta segura.';
    const socavonPart = socavonDanger.inDanger && socavonDanger.socavon
      ? ` PELIGRO socavón cercano: ${socavonDanger.socavon.name} (${socavonDanger.distanceM} m).`
      : '';
    const msg = `Alerta Zaracay · Nivel ${activeSeverity} (Río Pove +${effectiveRiverRise.toFixed(2)} m). Sector: ${activePoint.name} (${activePoint.lat.toFixed(5)}, ${activePoint.lon.toFixed(5)}). ${shelterPart}${socavonPart} App: ${publicPwaUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [activeRoute, activeSeverity, effectiveRiverRise, activePoint, socavonDanger, publicPwaUrl]);

  // Trigger real audio/vibration/browser notification when escalating to high alert or entering a sinkhole zone
  useEffect(() => {
    if (!fullscreenMobile) return;
    if (socavonDanger.inDanger && socavonDanger.socavon) {
      const key = `socavon:${socavonDanger.socavon.id}`;
      if (lastAlertKeyRef.current !== key) {
        lastAlertKeyRef.current = key;
        if (soundAlertsEnabled) playAlertTone(true);
        sendNativeNotification(
          'PELIGRO: Socavón activo cercano',
          `${socavonDanger.socavon.name} a ${socavonDanger.distanceM} m. Aléjate de ${socavonDanger.socavon.street}.`,
          'zaracay-socavon',
        );
      }
      return;
    }
    if (activeSeverity === 'ROJA' || activeSeverity === 'NARANJA') {
      const key = `sev:${activeSeverity}`;
      if (lastAlertKeyRef.current !== key) {
        lastAlertKeyRef.current = key;
        if (soundAlertsEnabled) playAlertTone(true);
        sendNativeNotification(
          `Alerta ${activeSeverity} · Río Pove (+${effectiveRiverRise.toFixed(1)} m)`,
          activeRoute.shelter
            ? `Evacúa hacia ${activeRoute.shelter.name} (${activeRoute.walkMinutes} min a pie).`
            : 'Aléjate de la ribera del Río Pove y evita zonas con socavones.',
          'zaracay-river',
        );
      }
    }
  }, [
    fullscreenMobile,
    activeSeverity,
    effectiveRiverRise,
    activeRoute.shelter,
    activeRoute.walkMinutes,
    socavonDanger,
    soundAlertsEnabled,
  ]);

  useEffect(() => {
    if (!open && !fullscreenMobile) return;
    let cancelled = false;
    const qrOpts: QRCode.QRCodeToDataURLOptions = {
      width: 320,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    };
    Promise.all([
      QRCode.toDataURL(publicPwaUrl, qrOpts),
      QRCode.toDataURL(publicWebUrl, qrOpts),
    ])
      .then(([urlPwa, urlWeb]) => {
        if (!cancelled) {
          setQrDataUrlPwa(urlPwa);
          setQrDataUrlWeb(urlWeb);
        }
      })
      .catch(() => {
        // ignore QR error
      });
    return () => {
      cancelled = true;
    };
  }, [open, fullscreenMobile, publicPwaUrl, publicWebUrl]);

  // Official alert feed (live river, 72h INAMHI forecast, and real sinkhole warnings)
  const chatAlerts = useMemo(() => {
    const timeStr = new Date().toLocaleTimeString('es-EC', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const alerts: { id: string; sender: string; urgent: boolean; text: string; time: string }[] = [];

    if (socavonDanger.inDanger && socavonDanger.socavon) {
      alerts.push({
        id: 'soc-near',
        sender: 'ALERTA SOCAVÓN · Proximidad',
        urgent: true,
        text: `Estás a ${socavonDanger.distanceM} m de "${socavonDanger.socavon.name}" (${socavonDanger.socavon.depthM} m prof.). Evita circular por ${socavonDanger.socavon.street}.`,
        time: timeStr,
      });
    }

    if (!activeRoute.shelter) {
      alerts.push({
        id: 'blocked',
        sender: 'Alerta Río Pove',
        urgent: true,
        text: 'No hay ruta candidata disponible. Evita los socavones activos y consulta una ruta oficial.',
        time: timeStr,
      });
    } else if (activeSeverity === 'ROJA') {
      alerts.push(
        {
          id: 'r1',
          sender: 'Alerta Río Pove · Oficial',
          urgent: true,
          text: `Desbordamiento activo (+${effectiveRiverRise.toFixed(1)} m). Evacúa de inmediato hacia ${activeRoute.shelter.name} (${activeRoute.walkMinutes} min).`,
          time: timeStr,
        },
        {
          id: 'r2',
          sender: 'Tránsito Zaracay',
          urgent: true,
          text: 'Puentes sobre el Río Pove cerrados por creciente. No cruces el cauce; mantente en tu misma orilla.',
          time: timeStr,
        },
      );
    } else if (activeSeverity === 'NARANJA') {
      alerts.push({
        id: 'n1',
        sender: 'Alerta Río Pove · Oficial',
        urgent: true,
        text: `Nivel alto (+${effectiveRiverRise.toFixed(1)} m). Aléjate de la ribera y ten lista tu ruta hacia ${activeRoute.shelter.name}.`,
        time: timeStr,
      });
    } else if (activeSeverity === 'AMARILLA') {
      alerts.push({
        id: 'a1',
        sender: 'Monitoreo Río Pove',
        urgent: false,
        text: `Caudal en ascenso (+${effectiveRiverRise.toFixed(1)} m). Precaución cerca del sendero ecológico y quebradas.`,
        time: timeStr,
      });
    } else {
      alerts.push({
        id: 'v1',
        sender: 'Monitoreo Río Pove',
        urgent: false,
        text: `Cauce estable (+${effectiveRiverRise.toFixed(1)} m). Refugio asignado: ${activeRoute.shelter.name} (${activeRoute.walkMinutes} min a pie).`,
        time: timeStr,
      });
    }

    if (upcomingStormDay) {
      alerts.push({
        id: 'storm-72h',
        sender: `Pronóstico INAMHI · ${upcomingStormDay.label}`,
        urgent: upcomingStormDay.inamhi.level === 'muy_alto' || upcomingStormDay.inamhi.level === 'critico',
        text: `Se prevén ${Math.round(upcomingStormDay.precipitationMm)} mm de lluvia (${upcomingStormDay.probabilityPct}% prob.) — Nivel ${upcomingStormDay.inamhi.label}. ${upcomingStormDay.inamhi.advisory}`,
        time: timeStr,
      });
    }

    if (activeSocavones.length > 0) {
      const critCount = activeSocavones.filter((s) => s.severity === 'critico').length;
      alerts.push({
        id: 'soc-summary',
        sender: 'Vialidad Santo Domingo · EPMAPA/SNGR',
        urgent: critCount > 0,
        text: `${activeSocavones.length} socavones activos registrados (${critCount} críticos, incl. Redondel Sueño de Bolívar y accesos al Río Pove). Revisa el listado abajo antes de movilizarte.`,
        time: timeStr,
      });
    }

    return alerts;
  }, [activeSeverity, effectiveRiverRise, activeRoute, socavonDanger, upcomingStormDay, activeSocavones]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  if (!open && !fullscreenMobile) return null;

  const handleToggleSoundAlerts = () => {
    const next = !soundAlertsEnabled;
    setSoundAlertsEnabled(next);
    try {
      localStorage.setItem('zaracay_pwa_sound_v1', String(next));
    } catch {
      // ignore
    }
    if (next) playAlertTone(false);
    showToast(next ? 'Sonido y vibración de alerta activados.' : 'Sonido de alerta silenciado.');
  };

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Este navegador no soporta notificaciones push; usando sonido y aviso en pantalla.');
      if (soundAlertsEnabled) playAlertTone(false);
      return;
    }
    if (Notification.permission === 'granted') {
      if (soundAlertsEnabled) playAlertTone(false);
      sendNativeNotification(
        'Alertas activas · Alerta Zaracay',
        `Monitoreo en vivo activo para ${activePoint.name}. Nivel actual: ${activeSeverity}.`,
        'zaracay-check',
      );
      showToast('Notificaciones activas en este dispositivo.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        if (soundAlertsEnabled) playAlertTone(false);
        sendNativeNotification(
          'Alertas activadas · Alerta Zaracay',
          'Recibirás avisos inmediatos por crecida del Río Pove o socavones cercanos.',
          'zaracay-enabled',
        );
        showToast('Notificaciones reales activadas.');
      } else {
        showToast('Permiso de notificaciones denegado en el navegador.');
      }
    } catch {
      showToast('No se pudo solicitar permiso de notificaciones.');
    }
  };

  const handleTestRealAlert = () => {
    playAlertTone(true);
    const title = `ALERTA ${activeSeverity} · Río Pove (+${effectiveRiverRise.toFixed(2)} m)`;
    const body = activeRoute.shelter
      ? `Sector ${activePoint.name}: dirígete a ${activeRoute.shelter.name} (${activeRoute.walkMinutes} min).`
      : `Sector ${activePoint.name}: aléjate de la ribera y zonas con socavones.`;
    const sent = sendNativeNotification(title, body, 'zaracay-test');
    showToast(
      sent
        ? 'Alerta enviada (notificación + sonido/vibración).'
        : 'Alerta ejecutada (sonido/vibración). Activa notificaciones para aviso del sistema.',
    );
  };

  const handleInstallClick = async () => {
    if (isInstalled) {
      showToast('App ya instalada en tu teléfono.');
      return;
    }
    if (canInstallNative) {
      const outcome = await installApp();
      if (outcome === 'accepted') {
        showToast('Alerta Zaracay instalada en tu inicio.');
      }
      return;
    }
    setShowIosGuide(true);
  };

  const handleSaveOffline = () => {
    const next = !offlineSaved;
    setOfflineSaved(next);
    try {
      localStorage.setItem('zaracay_pwa_offline_v1', String(next));
    } catch {
      // ignore
    }
    showToast(next ? 'Mapa y rutas guardados sin señal.' : 'Caché offline desactivada.');
  };

  const handleSaveSms = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = smsPhone.replace(/[^\d+]/g, '');
    if (cleaned.length < 9) {
      showToast('Ingresa un número celular válido (ej. 0991234567).');
      return;
    }
    setSmsPhone(cleaned);
    setSmsSaved(true);
    try {
      localStorage.setItem('zaracay_pwa_sms_v1', cleaned);
    } catch {
      // ignore
    }
    showToast('Número registrado para alertas SMS.');
  };

  const handleCopyUrl = (target: QrTarget) => {
    const url = target === 'pwa' ? publicPwaUrl : publicWebUrl;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedQr(target);
    showToast('Enlace copiado.');
    window.setTimeout(() => setCopiedQr(null), 1800);
  };

  const handleSelectMapLatLon = (lat: number, lon: number) => {
    setActivePoint({
      id: 'mapa_manual',
      name: 'Punto marcado en mapa',
      sector: 'Barrio Zaracay',
      lat,
      lon,
      elevationM: 551,
      riskTier: 2,
      primaryExitStreet: 'Vía principal hacia cota alta',
      criticalBridgeId: 'puente_galapagos',
      criticalBridgeName: 'Puente Av. Galápagos',
    });
    setSelectedShelterNote(null);
    setSelectedBridgeNote(null);
  };

  const handleRequestGps = () => {
    if (!navigator.geolocation) {
      setActivePoint(VIRTUAL_ZARACAY_POINTS[0]);
      showToast('Ubicación centrada en Barrio Zaracay.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const inZaracay =
          latitude >= -0.264 &&
          latitude <= -0.242 &&
          longitude >= -79.186 &&
          longitude <= -79.160;
        if (inZaracay) {
          handleSelectMapLatLon(latitude, longitude);
          showToast('Ubicación GPS actualizada.');
        } else {
          setActivePoint(VIRTUAL_ZARACAY_POINTS[0]);
          showToast('Fuera de Zaracay: usando sector de referencia.');
        }
      },
      () => {
        setActivePoint(VIRTUAL_ZARACAY_POINTS[0]);
        showToast('Centrado en Parque Zaracay.');
      },
      { timeout: 3500 },
    );
  };

  // Crisp iOS / WhatsApp semantic tokens
  const surfaceBg = dark ? 'bg-[#0B141A] text-[#E9EDEF]' : 'bg-[#F2F2F7] text-[#111827]';
  const cardBg = dark
    ? 'bg-[#111B21] border border-[#222E35]'
    : 'bg-white border border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)]';
  const dividerColor = dark ? 'border-[#222E35]' : 'border-[#E5E5EA]';
  const mutedText = dark ? 'text-[#8696A0]' : 'text-[#6B7280]';

  const statusHeroStyle = isAlertRed
    ? 'bg-gradient-to-br from-[#DC2626] to-[#B91C1C] text-white'
    : activeSeverity === 'AMARILLA'
      ? 'bg-gradient-to-br from-[#D97706] to-[#B45309] text-white'
      : 'bg-gradient-to-br from-[#00A884] to-[#047857] text-white';

  const StatusHeroIcon =
    activeSeverity === 'ROJA'
      ? Siren
      : activeSeverity === 'NARANJA'
        ? Waves
        : activeSeverity === 'AMARILLA'
          ? AlertTriangle
          : ShieldCheck;

  // The iOS / WhatsApp Phone Screen Body
  const phoneScreen = (
    <div
      className={`flex flex-col ${surfaceBg} ${
        fullscreenMobile
          ? 'w-full h-full min-h-[100dvh]'
          : 'w-[375px] h-[730px] max-h-[86vh] rounded-[42px] border-[8px] border-zinc-900 shadow-2xl overflow-hidden relative'
      }`}
    >
      {/* iOS Top Navigation Bar */}
      <header
        className={`shrink-0 px-4 pt-3 pb-2.5 flex items-center justify-between border-b ${dividerColor} ${
          dark ? 'bg-[#111B21]' : 'bg-white'
        }`}
        style={fullscreenMobile ? { paddingTop: 'max(0.75rem, env(safe-area-inset-top))' } : undefined}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
              isAlertRed ? 'bg-rose-600 text-white' : 'bg-[#00A884] text-white'
            }`}
          >
            <Waves className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold tracking-tight leading-tight truncate">
              Alerta Zaracay
            </h2>
            <p className={`text-[11px] leading-tight truncate ${mutedText}`}>
              {!isOnline
                ? 'Sin conexión · Modo offline'
                : isAlertRed
                  ? 'Alerta activa · Río Pove'
                  : 'Río Pove · Santo Domingo'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onRefreshWeather && (
            <button
              type="button"
              onClick={onRefreshWeather}
              aria-label="Actualizar clima en vivo"
              title="Actualizar clima en vivo"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                dark ? 'bg-zinc-800 text-slate-200' : 'bg-[#F2F2F7] text-slate-600'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingWeather ? 'animate-spin text-[#00A884]' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleSoundAlerts}
            aria-label={soundAlertsEnabled ? 'Silenciar alertas' : 'Activar sonido de alertas'}
            title={soundAlertsEnabled ? 'Sonido de alerta activo' : 'Sonido silenciado'}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              soundAlertsEnabled
                ? 'bg-[#00A884]/15 text-[#00A884]'
                : dark
                  ? 'bg-zinc-800 text-slate-400'
                  : 'bg-[#F2F2F7] text-slate-400'
            }`}
          >
            {soundAlertsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          {!isInstalled && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="px-2.5 py-1.5 rounded-full text-[11px] font-semibold bg-[#00A884] hover:bg-[#059669] text-white flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Instalar</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDark((v) => !v)}
            aria-label="Cambiar tema"
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              dark ? 'bg-zinc-800 text-amber-300' : 'bg-[#F2F2F7] text-slate-600'
            }`}
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Offline Banner (only shown when actually offline) */}
      {!isOnline && (
        <div className="shrink-0 px-4 py-1.5 bg-amber-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Sin señal · Mapa y rutas disponibles sin internet</span>
        </div>
      )}

      {/* Main Scrollable Sectioned Viewport */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3">
        {/* TAB 1: INICIO — Real-time River + INAMHI 72h + Socavones + Actionable Evacuation */}
        {tab === 'inicio' && (
          <>
            {/* Proximity Danger Alert Banner when near an active sinkhole */}
            {socavonDanger.inDanger && socavonDanger.socavon && (
              <div className="rounded-2xl p-3.5 bg-rose-600 text-white shadow-sm flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 animate-pulse" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wide opacity-90">
                    PELIGRO · Socavón activo a {socavonDanger.distanceM} m
                  </p>
                  <p className="text-[13px] font-bold leading-snug">{socavonDanger.socavon.name}</p>
                  <p className="text-[11.5px] opacity-90 leading-snug mt-0.5">
                    {socavonDanger.socavon.street} · Prof. {socavonDanger.socavon.depthM} m. Aléjate de la calzada.
                  </p>
                </div>
              </div>
            )}

            {/* Card 1: Live River & Weather Status Hero */}
            <div className={`rounded-2xl p-4 shadow-sm ${statusHeroStyle}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide bg-white/20 px-2.5 py-0.5 rounded-full">
                  <StatusHeroIcon className="w-3.5 h-3.5" />
                  {levelInfo.label}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-black/15 px-2 py-0.5 rounded-full">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      weatherSource === 'live' ? 'bg-emerald-300 animate-pulse' : 'bg-amber-300'
                    }`}
                  />
                  {weatherSource === 'live' ? 'EN VIVO' : 'CACHÉ'} ·{' '}
                  {liveWeather ? `${Math.round(liveWeather.temperatureC)} °C` : '24 °C'}
                </span>
              </div>

              <div className="mt-3 flex items-baseline justify-between">
                <div>
                  <p className="text-[11px] opacity-80">Nivel del Río Pove</p>
                  <p className="text-[30px] font-extrabold font-mono-tabular leading-tight">
                    +{effectiveRiverRise.toFixed(2)} m
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] opacity-80">Lluvia 24h</p>
                  <p className="text-[18px] font-bold font-mono-tabular">
                    {Math.round(todayForecast?.precipitationMm ?? todayForecast?.rainMm ?? 18)} mm
                  </p>
                </div>
              </div>

              {/* Compact live telemetry row */}
              <div className="mt-2.5 pt-2.5 border-t border-white/15 grid grid-cols-3 gap-2 text-[11px]">
                <div className="flex items-center gap-1 opacity-90">
                  <Droplets className="w-3.5 h-3.5 shrink-0" />
                  <span>Hum. {liveWeather?.humidityPct ?? 78}%</span>
                </div>
                <div className="flex items-center gap-1 opacity-90 justify-center">
                  <Wind className="w-3.5 h-3.5 shrink-0" />
                  <span>{Math.round(liveWeather?.windSpeedKmh ?? 8)} km/h</span>
                </div>
                <div className="flex items-center gap-1 opacity-90 justify-end">
                  <CloudRain className="w-3.5 h-3.5 shrink-0" />
                  <span>Suelo {Math.round(todayForecast?.soilMoisturePct ?? 72)}%</span>
                </div>
              </div>

              <p className="mt-2 text-[12px] leading-snug opacity-95">
                {!activeRoute.shelter
                  ? 'Sin ruta candidata disponible. Consulta una ruta oficial.'
                  : isAlertRed
                    ? 'Aléjate de la ribera del Río Pove y dirígete a tu refugio en cota alta.'
                    : activeSeverity === 'AMARILLA'
                      ? 'Lluvia moderada en cabecera. Mantente atento a posibles avisos.'
                      : liveWeather
                        ? `${liveWeather.weatherLabel} en Barrio Zaracay.${weatherUpdatedAt ? ` Actualizado ${new Date(weatherUpdatedAt).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}.` : ''}`
                        : 'Condiciones estables en Barrio Zaracay. Vías y puentes habilitados.'}
              </p>
            </div>

            {/* Card 2: 72h INAMHI Early-Warning Forecast Strip */}
            {forecastWithInamhi.length > 0 && (
              <div className={`rounded-2xl p-3.5 ${cardBg}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[11px] font-semibold uppercase tracking-wide ${mutedText}`}>
                    Pronóstico INAMHI · 72 horas
                  </span>
                  {upcomingStormDay && (
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400">
                      Aviso {upcomingStormDay.label.split(' ')[0]}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {forecastWithInamhi.map((day) => {
                    const isHigh =
                      day.inamhi.level === 'alto' ||
                      day.inamhi.level === 'muy_alto' ||
                      day.inamhi.level === 'critico';
                    return (
                      <div
                        key={day.date}
                        className={`rounded-xl p-2 text-center border ${
                          isHigh
                            ? dark
                              ? 'bg-orange-950/40 border-orange-500/40'
                              : 'bg-orange-50 border-orange-200'
                            : dark
                              ? 'bg-[#182229] border-[#222E35]'
                              : 'bg-[#F8FAFC] border-slate-200/70'
                        }`}
                      >
                        <p className={`text-[10.5px] font-semibold truncate ${mutedText}`}>
                          {day.label.split(' ')[0]}
                        </p>
                        <p className="text-[15px] font-extrabold font-mono-tabular mt-0.5">
                          {Math.round(day.precipitationMm)} mm
                        </p>
                        <p
                          className={`text-[10px] font-bold mt-0.5 truncate ${
                            isHigh ? 'text-orange-600 dark:text-orange-400' : 'text-[#00A884]'
                          }`}
                        >
                          {day.inamhi.label.replace(' INAMHI', '')}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Card 3: Closest Safe Shelter + Google Maps + WhatsApp + Emergency Numbers */}
            <div className={`rounded-2xl overflow-hidden ${cardBg}`}>
              <button
                type="button"
                onClick={() => setTab('mapa')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-black/[0.02] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                    <Navigation className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className={`text-[11px] font-medium ${mutedText}`}>Refugio seguro más cercano</p>
                    <p className="text-[14px] font-semibold truncate">{activeRoute.shelter?.name ?? 'Sin ruta candidata'}</p>
                    <p className={`text-[12px] font-medium ${activeRoute.shelter ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {activeRoute.shelter ? `${activeRoute.walkMinutes} min a pie · ${activeRoute.distanceM} m · evita socavones` : 'Consulta una ruta oficial'}
                    </p>
                  </div>
                </div>
                <ChevronRight className={`w-4 h-4 shrink-0 ${mutedText}`} />
              </button>

              {/* Direct Action Buttons: Google Maps + WhatsApp Alert */}
              <div className={`border-t ${dividerColor} px-3.5 py-2.5 grid grid-cols-2 gap-2`}>
                <a
                  href={googleMapsDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 px-2.5 rounded-xl bg-[#00A884] hover:bg-[#059669] text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Ruta Google Maps</span>
                </a>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`py-2 px-2.5 rounded-xl text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    dark
                      ? 'bg-[#202C33] hover:bg-[#2A3942] text-[#E9EDEF]'
                      : 'bg-[#F2F2F7] hover:bg-slate-200 text-slate-800'
                  }`}
                >
                  <Send className="w-3.5 h-3.5 shrink-0 text-[#00A884]" />
                  <span>Enviar WhatsApp</span>
                </a>
              </div>

              {/* Emergency Quick-Dial Strip */}
              <div className={`border-t ${dividerColor} px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11.5px]`}>
                <a
                  href="tel:911"
                  className="inline-flex items-center gap-1 font-bold text-rose-600 hover:underline"
                >
                  <Phone className="w-3.5 h-3.5" />
                  ECU-911
                </a>
                <a
                  href="tel:102"
                  className={`inline-flex items-center gap-1 font-semibold hover:underline ${mutedText}`}
                >
                  Bomberos 102
                </a>
                <a
                  href="tel:131"
                  className={`inline-flex items-center gap-1 font-semibold hover:underline ${mutedText}`}
                >
                  Cruz Roja 131
                </a>
              </div>
            </div>

            {/* Card 3: Clean Sector Picker (iOS grouped list) */}
            <div className={`rounded-2xl p-3.5 ${cardBg}`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-[11px] font-semibold uppercase tracking-wide ${mutedText}`}>
                  Tu sector en Zaracay
                </span>
                <button
                  type="button"
                  onClick={handleRequestGps}
                  className="text-[11.5px] font-semibold text-[#00A884] hover:underline cursor-pointer"
                >
                  Usar GPS
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {VIRTUAL_ZARACAY_POINTS.slice(0, 4).map((pt) => {
                  const selected = pt.id === activePoint.id;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => setActivePoint(pt)}
                      className={`px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#00A884] text-white'
                          : dark
                            ? 'bg-[#202C33] text-[#D1D7DB]'
                            : 'bg-[#F2F2F7] text-[#374151]'
                      }`}
                    >
                      {pt.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subtle Scenario Test Toggle (1 clean row, never cluttered) */}
            <div className={`rounded-2xl px-3.5 py-2.5 flex items-center justify-between ${cardBg}`}>
              <span className={`text-[12px] font-medium ${mutedText}`}>Nivel de alerta</span>
              <div className="flex items-center gap-1">
                {(['VERDE', 'AMARILLA', 'ROJA'] as MobileAlertSeverity[]).map((sev) => {
                  const active = activeSeverity === sev;
                  const activeCls =
                    sev === 'ROJA'
                      ? 'bg-rose-600 text-white'
                      : sev === 'AMARILLA'
                        ? 'bg-amber-500 text-white'
                        : 'bg-[#00A884] text-white';
                  return (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverityOverride(sev === liveSeverity ? null : sev)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? activeCls
                          : dark
                            ? 'bg-[#202C33] text-slate-300'
                            : 'bg-[#F2F2F7] text-slate-600'
                      }`}
                    >
                      {sev === 'VERDE' ? 'Normal' : sev === 'AMARILLA' ? 'Media' : 'Roja'}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: MAPA — Clean map + 1 compact bottom route card */}
        {tab === 'mapa' && (
          <>
            <ZaracayOfflineMap2D
              dark={dark}
              severity={activeSeverity}
              riverRiseM={effectiveRiverRise}
              activePoint={activePoint}
              route={activeRoute}
              offlineReady={offlineSaved}
              onSelectPointByLatLon={handleSelectMapLatLon}
              onSelectShelter={(s) => {
                setSelectedShelterNote(s);
                setSelectedBridgeNote(null);
              }}
              onSelectBridge={(b) => {
                setSelectedBridgeNote(b);
                setSelectedShelterNote(null);
              }}
              onRequestGps={handleRequestGps}
            />

            {/* Single compact route card */}
            <div className={`rounded-2xl p-3.5 ${cardBg}`}>
              {selectedBridgeNote ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold">{selectedBridgeNote.name}</p>
                    <p className={`text-[11.5px] ${mutedText}`}>
                      {isBridgeClosedAtSeverity(selectedBridgeNote.id, activeSeverity)
                        ? 'Paso cerrado por crecida del Río Pove.'
                        : 'Puente habilitado al tránsito.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedBridgeNote(null)}
                    className={`p-1.5 rounded-full ${dark ? 'bg-zinc-800' : 'bg-slate-100'} cursor-pointer`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : selectedShelterNote ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold">{selectedShelterNote.name}</p>
                    <p className="text-[11.5px] text-emerald-600 font-medium">
                      Punto seguro en cota alta · {selectedShelterNote.addressNote}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedShelterNote(null)}
                    className={`p-1.5 rounded-full ${dark ? 'bg-zinc-800' : 'bg-slate-100'} cursor-pointer`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-[11px] font-medium ${mutedText}`}>
                      Ruta seca desde {activePoint.name}
                    </p>
                    <p className="text-[14px] font-semibold truncate">{activeRoute.shelter?.name ?? 'Sin ruta candidata'}</p>
                    <p className={`text-[12px] font-medium ${activeRoute.shelter ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {activeRoute.shelter ? `${activeRoute.walkMinutes} min · ${activeRoute.distanceM} m · misma orilla` : 'Consulta una ruta oficial'}
                    </p>
                    {activeRoute.startInsideSocavon && <p className="text-[11px] text-rose-600">Tu punto está dentro de una zona de exclusión.</p>}
                    <p className={`text-[11px] ${mutedText}`}>{activeRoute.exclusions.length} zonas de exclusión por socavones activos (radios simulados).</p>
                  </div>
                </div>
              )}
            </div>

            <p className={`text-center text-[11px] ${mutedText}`}>
              Toca cualquier punto del mapa para recalcular tu ruta.
            </p>
          </>
        )}

        {/* TAB 3: ALERTAS — Real Browser Notifications + Sound/Vibration + Live Feed + Active Sinkholes */}
        {tab === 'alertas' && (
          <>
            {/* Real Alert Controls Card */}
            <div className={`rounded-2xl p-3.5 space-y-2.5 ${cardBg}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BellRing className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="text-[13px] font-bold truncate">Sistema de Alerta Real</span>
                </div>
                <span
                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    notifPermission === 'granted'
                      ? 'bg-emerald-500/15 text-emerald-600'
                      : 'bg-amber-500/15 text-amber-600'
                  }`}
                >
                  {notifPermission === 'granted' ? 'Push activo' : 'Sin permiso push'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleEnableNotifications}
                  className="py-2 px-2.5 rounded-xl bg-[#00A884] hover:bg-[#059669] text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{notifPermission === 'granted' ? 'Verificar push' : 'Activar avisos'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleTestRealAlert}
                  className="py-2 px-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Siren className="w-3.5 h-3.5" />
                  <span>Probar alerta</span>
                </button>
              </div>
            </div>

            <div
              className={`rounded-2xl p-3 space-y-2.5 ${
                dark ? 'bg-[#0B141A] border border-[#222E35]' : 'bg-[#EFEAE2] border border-black/5'
              }`}
            >
              <div className="flex justify-center">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium ${
                    dark ? 'bg-[#182229] text-[#8696A0]' : 'bg-white/90 text-slate-600 shadow-xs'
                  }`}
                >
                  Hoy · Canal Oficial Zaracay
                </span>
              </div>

              {chatAlerts.map((msg) => (
                <div
                  key={msg.id}
                  className={`max-w-[94%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-xs ${
                    msg.urgent
                      ? dark
                        ? 'bg-[#3B1518] border border-rose-500/40 text-rose-50'
                        : 'bg-[#FFF1F2] border border-rose-200 text-rose-950'
                      : dark
                        ? 'bg-[#202C33] text-[#E9EDEF]'
                        : 'bg-white text-slate-800'
                  }`}
                >
                  <p
                    className={`text-[11px] font-bold mb-0.5 ${
                      msg.urgent ? 'text-rose-600 dark:text-rose-400' : 'text-[#00A884]'
                    }`}
                  >
                    {msg.sender}
                  </p>
                  <p className="text-[12.5px] leading-snug">{msg.text}</p>
                  <div className="mt-1 flex items-center justify-end gap-1 opacity-60 text-[10px]">
                    <span>{msg.time}</span>
                    <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
                  </div>
                </div>
              ))}
            </div>

            {/* Active Sinkholes & Road Hazards List (Real Santo Domingo data) */}
            <div className={`rounded-2xl p-3.5 space-y-2.5 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  Socavones activos ({activeSocavones.length})
                </span>
                <span className={`text-[10.5px] font-medium ${mutedText}`}>Evitar tránsito</span>
              </div>
              <div className="space-y-2">
                {activeSocavones.slice(0, 5).map((soc) => {
                  const sevBadge =
                    soc.severity === 'critico'
                      ? 'bg-rose-600 text-white'
                      : soc.severity === 'alto'
                        ? 'bg-orange-500 text-white'
                        : 'bg-amber-500 text-white';
                  return (
                    <div
                      key={soc.id}
                      className={`rounded-xl p-2.5 border ${
                        dark ? 'bg-[#182229] border-[#222E35]' : 'bg-[#F8FAFC] border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-bold leading-tight">{soc.name}</p>
                          <p className={`text-[11px] mt-0.5 ${mutedText}`}>{soc.street}</p>
                        </div>
                        <span className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase shrink-0 ${sevBadge}`}>
                          {soc.severity}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                        <span className={mutedText}>
                          Prof. {soc.depthM} m · Diám. {soc.diameterM} m
                        </span>
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${soc.lat},${soc.lon}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#00A884] hover:underline inline-flex items-center gap-1"
                        >
                          <span>Ver punto</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Clean SMS Alerts Grouped Card */}
            <form onSubmit={handleSaveSms} className={`rounded-2xl p-3.5 space-y-2.5 ${cardBg}`}>
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#00A884]" />
                <span className="text-[13px] font-semibold">Alertas por SMS (sin internet)</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="tel"
                  value={smsPhone}
                  onChange={(e) => setSmsPhone(e.target.value)}
                  placeholder="099 123 4567"
                  className={`flex-1 min-w-0 px-3 py-2 rounded-xl text-[13px] outline-none border ${
                    dark
                      ? 'bg-[#202C33] border-[#2A3942] text-white'
                      : 'bg-[#F2F2F7] border-transparent text-slate-900'
                  }`}
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-[#00A884] hover:bg-[#059669] text-white text-[12.5px] font-semibold cursor-pointer"
                >
                  {smsSaved ? 'Activo' : 'Guardar'}
                </button>
              </div>
            </form>
          </>
        )}

        {/* TAB 4: INSTALAR / AJUSTES — Clean PWA install + Public QRs */}
        {tab === 'ajustes' && (
          <>
            {/* Install PWA card */}
            <div className={`rounded-2xl p-4 space-y-3 ${cardBg}`}>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#00A884] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-bold">Instalar como App (PWA)</p>
                  <p className={`text-[12px] ${mutedText}`}>
                    Funciona en iPhone y Android sin tiendas ni APK.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full py-2.5 rounded-xl bg-[#00A884] hover:bg-[#059669] text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isInstalled ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>App instalada</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>{isIOS ? 'Cómo instalar en iPhone' : 'Instalar en pantalla de inicio'}</span>
                  </>
                )}
              </button>
            </div>

            {/* Public QR Share Card inside mobile PWA too */}
            <div className={`rounded-2xl p-4 space-y-3 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-[#00A884]" />
                  Código QR público
                </span>
                <div
                  className={`flex rounded-lg p-0.5 text-[11px] font-semibold ${
                    dark ? 'bg-[#202C33]' : 'bg-[#F2F2F7]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setQrTarget('pwa')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer ${
                      qrTarget === 'pwa'
                        ? 'bg-[#00A884] text-white'
                        : mutedText
                    }`}
                  >
                    App PWA
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrTarget('web')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer ${
                      qrTarget === 'web'
                        ? 'bg-[#00A884] text-white'
                        : mutedText
                    }`}
                  >
                    Web 3D
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center py-1">
                <div className="w-48 h-48 rounded-2xl bg-white p-2 border border-black/10 flex items-center justify-center">
                  {(qrTarget === 'pwa' ? qrDataUrlPwa : qrDataUrlWeb) && (
                    <img
                      src={qrTarget === 'pwa' ? qrDataUrlPwa : qrDataUrlWeb}
                      alt={qrTarget === 'pwa' ? 'Código QR App Móvil PWA' : 'Código QR Gemelo 3D'}
                      className="w-full h-full object-contain rounded-lg"
                    />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyUrl(qrTarget)}
                  className="mt-2.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#00A884] hover:underline cursor-pointer"
                >
                  {copiedQr === qrTarget ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedQr === qrTarget ? 'Enlace copiado' : 'Copiar enlace público'}</span>
                </button>
              </div>
            </div>

            {/* Grouped iOS Toggles */}
            <div className={`rounded-2xl overflow-hidden ${cardBg}`}>
              <button
                type="button"
                onClick={handleSaveOffline}
                className="w-full px-4 py-3 flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Radio className="w-4 h-4 text-[#00A884]" />
                  <span className="text-[13px] font-medium">Mapa y refugios offline</span>
                </div>
                <span
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    offlineSaved ? 'bg-[#00A884] justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Toast feedback */}
      {toast && (
        <div className="pointer-events-none absolute bottom-20 left-4 right-4 z-30 flex justify-center">
          <div className="px-3.5 py-2 rounded-full bg-zinc-900/95 text-white text-[12px] font-medium shadow-lg">
            {toast}
          </div>
        </div>
      )}

      {/* iOS Safari Install Guide Sheet */}
      {showIosGuide && (
        <div
          className="absolute inset-0 z-40 bg-black/45 flex items-end justify-center p-3"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className={`w-full rounded-2xl p-4 space-y-3 ${dark ? 'bg-[#1F2C34] text-white' : 'bg-white text-slate-900'}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-[14px] font-bold">Instalar Alerta Zaracay</p>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="p-1 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className={`text-[12.5px] space-y-2 ${mutedText}`}>
              <li className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#00A884]/15 text-[#00A884] text-[11px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  En iPhone/Safari toca <Share className="w-3.5 h-3.5 inline mx-0.5" /> <strong>Compartir</strong> (o menú ⋮ en Chrome).
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#00A884]/15 text-[#00A884] text-[11px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  Elige <strong>“Agregar a pantalla de inicio”</strong> o <strong>“Instalar app”</strong>.
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#00A884]/15 text-[#00A884] text-[11px] font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>Se abrirá como app nativa a pantalla completa y sin internet.</span>
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* Clean iOS / WhatsApp Bottom Tab Bar (4 tabs, 100% lucide-react) */}
      <nav
        className={`shrink-0 grid grid-cols-4 border-t ${dividerColor} ${
          dark ? 'bg-[#111B21]' : 'bg-white'
        }`}
        style={fullscreenMobile ? { paddingBottom: 'max(0.4rem, env(safe-area-inset-bottom))' } : undefined}
      >
        {(
          [
            { id: 'inicio', label: 'Inicio', Icon: Home },
            { id: 'mapa', label: 'Mapa', Icon: MapPin },
            { id: 'alertas', label: 'Alertas', Icon: Bell },
            { id: 'ajustes', label: 'Instalar', Icon: QrCode },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-2.5 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active
                  ? isAlertRed && id === 'alertas'
                    ? 'text-rose-600'
                    : 'text-[#00A884]'
                  : mutedText
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.9} />
                {id === 'alertas' && isAlertRed && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-rose-600" />
                )}
              </div>
              <span className="text-[10.5px] font-semibold">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  // Mobile fullscreen PWA mode (direct URL /?app=pwa, /pwa, or installed standalone)
  if (fullscreenMobile) {
    return (
      <div className="w-full h-full overflow-hidden">
        {phoneScreen}
      </div>
    );
  }

  // Desktop preview modal: Live iOS/WhatsApp Phone on the left + Clean Public QR Panel on the right
  return (
    <div
      className={`fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto transition-all duration-300 ${
        narratorDockedLeft ? 'lg:pl-[376px]' : ''
      }`}
      onClick={onClose}
    >
      <div
        className="relative flex flex-col lg:flex-row items-center gap-6 max-w-4xl w-full justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista de app móvil"
          className="absolute -top-2 right-0 lg:top-0 lg:-right-2 z-20 w-9 h-9 rounded-full bg-white/95 text-slate-800 hover:bg-white shadow-lg flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left: Interactive iOS / WhatsApp PWA Preview */}
        <div className="shrink-0">{phoneScreen}</div>

        {/* Right: Clean, Focused Public QR + PWA Card */}
        <div className="w-full max-w-[340px] rounded-3xl bg-white text-slate-900 p-5 shadow-2xl border border-slate-200 space-y-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold mb-2">
              <Smartphone className="w-3.5 h-3.5" />
              <span>PWA Instalable · iOS y Android</span>
            </div>
            <h3 className="text-[18px] font-bold tracking-tight">Escanea y abre en tu celular</h3>
            <p className="text-[12.5px] text-slate-500 mt-1">
              Sin APK ni descargas pesadas. Funciona directo en el navegador y se instala como app.
            </p>
          </div>

          {/* Segmented QR Selector: App PWA vs Web 3D */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 text-[12px] font-semibold">
            <button
              type="button"
              onClick={() => setQrTarget('pwa')}
              className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                qrTarget === 'pwa'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              App Móvil (PWA)
            </button>
            <button
              type="button"
              onClick={() => setQrTarget('web')}
              className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                qrTarget === 'web'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Gemelo 3D (Web)
            </button>
          </div>

          {/* Crisp High-Contrast QR Box (pure black on white + ISO quiet zone for instant mobile scan) */}
          <div className="flex flex-col items-center bg-slate-50 rounded-2xl p-4 border border-slate-200/80">
            <div className="w-52 h-52 rounded-xl bg-white p-1.5 shadow-xs border border-slate-200 flex items-center justify-center">
              {(qrTarget === 'pwa' ? qrDataUrlPwa : qrDataUrlWeb) && (
                <img
                  src={qrTarget === 'pwa' ? qrDataUrlPwa : qrDataUrlWeb}
                  alt={qrTarget === 'pwa' ? 'Código QR App Móvil PWA' : 'Código QR Gemelo 3D'}
                  className="w-full h-full object-contain rounded-lg"
                />
              )}
            </div>
            <p className="mt-2.5 text-[11.5px] font-semibold text-slate-700">
              {qrTarget === 'pwa' ? 'Escanea para abrir la App Móvil' : 'Escanea para abrir la Vista 3D'}
            </p>
            <p className="mt-0.5 text-[10px] font-mono text-slate-500 max-w-full truncate px-2">
              {qrTarget === 'pwa' ? publicPwaUrl : publicWebUrl}
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyUrl(qrTarget)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedQr === qrTarget ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedQr === qrTarget ? 'Copiado' : 'Copiar link'}</span>
              </button>
              <a
                href={qrTarget === 'pwa' ? publicPwaUrl : publicWebUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11.5px] font-semibold inline-flex items-center gap-1"
              >
                <span>Abrir</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Compact editable public link */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-medium text-slate-500">URL pública (sin sesión)</label>
              <button
                type="button"
                onClick={() => {
                  const def = getPublicDefaultOriginUrl();
                  setPublicBaseUrl(def);
                  try {
                    localStorage.setItem(PUBLIC_URL_STORAGE_KEY, def);
                  } catch {
                    // ignore
                  }
                }}
                className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-[10px] font-semibold text-emerald-700 cursor-pointer"
              >
                Restablecer pública
              </button>
            </div>
            <input
              type="url"
              value={publicBaseUrl}
              onChange={(e) => {
                setPublicBaseUrl(e.target.value);
                try {
                  localStorage.setItem(PUBLIC_URL_STORAGE_KEY, e.target.value);
                } catch {
                  // ignore
                }
              }}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11.5px] font-mono text-slate-700 outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
