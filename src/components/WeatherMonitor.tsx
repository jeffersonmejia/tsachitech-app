import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, BellRing, CloudRain, ExternalLink, MapPin, RefreshCw, ShieldAlert, ShieldCheck, Waves } from 'lucide-react';
import {
  CACHED_WEATHER_FORECAST,
  SHELTERS,
  WeatherDayForecast,
  ZARACAY_DEFAULT_POINT,
} from '../data/santoDomingoData';
import { buildConditionsFromWeatherDay, classifyInamhiLitoral, computeHydrologySummary } from '../sim/inamhi';
import { buildSantoDomingoTerrain, estimateHydraulicGeometry, latLonToGrid, runBathtubFloodFill } from '../sim/hydrology';
import { findSafeEvacuationRoute } from '../sim/routing';

type ForecastDay = WeatherDayForecast & { inamhi?: ReturnType<typeof classifyInamhiLitoral> };
type ForecastPayload = { source?: 'live' | 'cache'; days?: ForecastDay[]; updatedAt?: string };

function assessForecast(day: ForecastDay | undefined) {
  if (!day) return { level: 'sin_datos' as const, title: 'Sin pronóstico disponible', color: 'slate' as const, message: 'Consulta las fuentes oficiales para revisar las condiciones actuales.' };
  const rain = day.precipitationMm;
  const probability = day.probabilityPct;
  const saturation = day.soilMoisturePct;
  const peakHourMm = Math.max(0, ...(day.hourlyPrecipitationMm ?? [0]));
  if (rain >= 70 || (rain >= 45 && probability >= 70 && saturation >= 80) || (rain >= 35 && saturation >= 90 && probability >= 70)) {
    return { level: 'alto' as const, title: 'Atención preventiva alta', color: 'rose' as const, message: 'El pronóstico combina lluvia intensa con alta probabilidad o suelo muy húmedo. Ten listo tu plan y mantente atento a las autoridades.' };
  }
  if (rain >= 30 || (rain >= 20 && probability >= 60 && saturation >= 75) || peakHourMm >= 15) {
    return { level: 'preparacion' as const, title: 'Prepárate', color: 'amber' as const, message: 'Señal preventiva del prototipo: organiza documentos, contactos y una ruta hacia terreno alto.' };
  }
  if (rain >= 10 || (rain >= 5 && probability >= 50) || (saturation >= 80 && rain >= 5)) {
    return { level: 'vigilancia' as const, title: 'Mantente atento', color: 'sky' as const, message: 'Revisa de nuevo el pronóstico y evita permanecer junto a ríos o quebradas si la lluvia aumenta.' };
  }
  return { level: 'normal' as const, title: 'Sin señal preventiva en este pronóstico', color: 'emerald' as const, message: 'Esto no garantiza que no exista peligro local. Atiende cambios del clima y avisos oficiales.' };
}

function formatTime(value: string | null | undefined) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Guayaquil' }).format(new Date(value));
}

export function WeatherMonitor({ onHome, onSimulator }: { onHome: () => void; onSimulator: () => void }) {
  const [terrain, setTerrain] = useState(() => buildSantoDomingoTerrain());
  const [forecast, setForecast] = useState<ForecastPayload>(() => ({
    source: 'cache',
    days: CACHED_WEATHER_FORECAST.map((d) => ({ ...d, inamhi: classifyInamhiLitoral(d.precipitationMm) })),
  }));
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(
    () => typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const previousAlertRankRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/elevation', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('DEM no disponible')))
      .then((data: { rows?: number; cols?: number; elevations?: number[] }) => {
        if (!active || data.rows !== 24 || data.cols !== 24 || !Array.isArray(data.elevations) || data.elevations.length !== 576) return;
        if (data.elevations.some((value) => !Number.isFinite(value))) return;
        setTerrain(buildSantoDomingoTerrain(data as { rows: number; cols: number; elevations: number[] }));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    let timer = 0;
    const refresh = async () => {
      if (active) setIsRefreshing(true);
      try {
        const response = await fetch('/api/weather', { cache: 'no-store' });
        if (!response.ok) throw new Error('Pronóstico no disponible');
        const data = (await response.json()) as ForecastPayload;
        if (active && data.days?.length) {
          setForecast(data);
          setCheckedAt(new Date().toISOString());
          setRefreshError(false);
        }
      } catch {
        if (active) setRefreshError(true);
      } finally {
        if (active) setIsRefreshing(false);
      }
    };
    void refresh();
    timer = window.setInterval(() => void refresh(), 15 * 60 * 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibilityChange); };
  }, []);

  const day = forecast.days?.[0];
  const live = forecast.source === 'live' && Boolean(checkedAt) && Date.now() - new Date(checkedAt!).getTime() < 30 * 60 * 1000;
  const assessment = useMemo(() => live ? assessForecast(day) : assessForecast(undefined), [day, live]);
  const alertRank = assessment.level === 'alto' ? 3 : assessment.level === 'preparacion' ? 2 : 0;

  const sendBrowserAlert = (title: string, body: string) => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const notification = new Notification(title, { body, tag: 'zaracay-preventive-alert' });
    notification.onclick = () => window.focus();
  };

  useEffect(() => {
    if (!live) {
      previousAlertRankRef.current = null;
      return;
    }
    const previousRank = previousAlertRankRef.current;
    if (previousRank !== null ? alertRank > previousRank : alertRank >= 2) {
      if (alertRank < 2 || notificationPermission !== 'granted') {
        previousAlertRankRef.current = alertRank;
        return;
      }
      sendBrowserAlert(
        `Zaracay · ${assessment.title}`,
        `${day?.precipitationMm ?? 0} mm de lluvia pronosticada. Abre el monitoreo para revisar las acciones y la ruta candidata.`,
      );
    }
    previousAlertRankRef.current = alertRank;
  }, [alertRank, assessment.title, day?.precipitationMm, live, notificationPermission]);

  const enableBrowserAlerts = async () => {
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission === 'granted' && live && alertRank >= 2) {
        sendBrowserAlert(
          `Zaracay · ${assessment.title}`,
          `${day?.precipitationMm ?? 0} mm de lluvia pronosticada. Abre el monitoreo para revisar las acciones y la ruta candidata.`,
        );
      }
    } catch {
      setNotificationPermission('denied');
    }
  };
  const routePlan = useMemo(() => {
    if (!live || !day) return null;
    const geometry = estimateHydraulicGeometry(terrain);
    const conditions = buildConditionsFromWeatherDay(day.precipitationMm, day.soilMoisturePct, 25, 25, day.hourlyPrecipitationMm);
    const hydrology = computeHydrologySummary(conditions, geometry);
    const flood = runBathtubFloodFill(terrain, hydrology.riverRiseM);
    const start = latLonToGrid(ZARACAY_DEFAULT_POINT.lat, ZARACAY_DEFAULT_POINT.lon, terrain.bounds, terrain.rows, terrain.cols);
    const route = findSafeEvacuationRoute(terrain, flood, start.row, start.col, SHELTERS);
    return { route, hydrology };
  }, [day, live, terrain]);

  const earliestRainHour = useMemo(() => {
    const hours = day?.hourlyPrecipitationMm ?? [];
    const index = hours.findIndex((mm) => mm >= 5);
    if (index < 0) return null;
    const forecastTime = day?.hourlyForecastTimes?.[index];
    return forecastTime
      ? new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Guayaquil' }).format(new Date(forecastTime))
      : null;
  }, [day]);

  const colorClasses = {
    rose: 'border-rose-300 bg-rose-50 text-rose-950',
    amber: 'border-amber-300 bg-amber-50 text-amber-950',
    sky: 'border-sky-300 bg-sky-50 text-sky-950',
    emerald: 'border-emerald-300 bg-emerald-50 text-emerald-950',
    slate: 'border-slate-300 bg-slate-50 text-slate-900',
  }[assessment.color];
  const shouldShowRoute = assessment.level === 'alto' || assessment.level === 'preparacion';
  const nextAction = assessment.level === 'alto'
    ? ['Prepara mochila, medicinas y documentos; mantén el teléfono cargado.', 'Identifica una salida hacia terreno alto y avisa a tu familia.', 'Si hay desborde, agua subiendo rápidamente o una orden oficial, aléjate del cauce y sigue a las autoridades; llama al 911 ante peligro inmediato.']
    : assessment.level === 'preparacion'
      ? ['Acuerda con tu familia dónde reunirse y cómo comunicarse.', 'Guarda documentos, agua, linterna y medicinas en un lugar accesible.', 'Revisa otra vez el pronóstico y las alertas oficiales; evacúa cuando lo indiquen las autoridades o si la zona presenta peligro inmediato.']
      : ['Mantén el teléfono cargado y revisa cambios del pronóstico.', 'No te acerques al cauce para observar una crecida.', 'Consulta el nivel oficial de alerta antes de decidir una evacuación.'];

  return (
    <main className="min-h-screen bg-[#f5f7f4] text-[#17251f] lg:flex">
      <aside className="flex w-full shrink-0 items-center justify-between border-b border-[#dfe6de] bg-[#fbfcf9] px-5 py-3 lg:fixed lg:inset-y-0 lg:left-0 lg:w-[218px] lg:flex-col lg:items-stretch lg:border-b-0 lg:border-r lg:px-5 lg:py-7">
        <button onClick={onHome} className="flex items-center gap-3 text-left lg:items-start">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#173d34] text-[#d7e9b6]"><Waves className="h-5 w-5" /></span>
          <span><span className="block font-display text-sm font-bold">Zaracay</span><span className="block text-[10px] uppercase tracking-[.18em] text-[#718078]">Resiliente</span></span>
        </button>
        <div className="flex items-center gap-2 lg:mt-14 lg:flex-col lg:items-stretch lg:gap-2">
          <p className="hidden px-3 pb-2 text-[9px] font-bold uppercase tracking-[.2em] text-[#849184] lg:block">Espacio comunitario</p>
          <button className="rounded-xl bg-[#e8ddca] px-3 py-2.5 text-left text-xs font-semibold text-[#294238] lg:text-sm"><CloudRain className="mr-2 inline h-4 w-4 text-[#c15f3c]" /> Monitoreo</button>
          <button onClick={onSimulator} className="rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[#5d6c62] transition hover:bg-[#edf2e9] lg:text-sm"><Waves className="mr-2 inline h-4 w-4" /> Simulador 3D</button>
        </div>
        <div className="hidden lg:mt-auto lg:block">
          <div className="border-t border-[#ded4c2] pt-4">
            <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#849184]">Ubicación</p>
            <p className="mt-2 text-xs font-semibold">Río Pove</p><p className="text-[11px] text-[#718078]">Santo Domingo, Ecuador</p>
          </div>
          <button onClick={onHome} className="mt-5 text-xs font-medium text-[#5d6c62] hover:text-[#352d25]"><ArrowLeft className="mr-2 inline h-3.5 w-3.5" /> Volver al inicio</button>
        </div>
        <span className="flex items-center gap-1.5 text-[10px] text-[#718078] lg:hidden"><span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-[#698652]' : 'bg-[#c15f3c]'}`} />{live ? 'En vivo' : 'Sin datos en vivo'}</span>
      </aside>

      <div className="min-w-0 flex-1 px-4 py-6 sm:px-7 lg:ml-[218px] lg:px-10 lg:py-9 xl:px-14">
        <div className="mx-auto max-w-[1180px]">
          <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#6d9050]">Panel de situación <span className="mx-1 text-[#cbd4c8]">/</span> Comunidad Zaracay</p><h1 className="mt-2 font-display text-2xl font-bold tracking-[-.04em] sm:text-3xl">Monitoreo preventivo</h1><p className="mt-1 text-xs text-[#718078]">Una lectura sencilla de las condiciones y los próximos pasos.</p></div>
            <div className="hidden items-center gap-2 text-[10px] font-semibold uppercase tracking-[.12em] text-[#718078] sm:flex"><span className={`h-2 w-2 rounded-full ${live ? 'bg-[#698652]' : 'bg-[#c15f3c]'}`} />{live ? 'Pronóstico consultado' : 'Pronóstico no disponible'}</div>
          </header>

          <section className="grid overflow-hidden rounded-2xl bg-[#dcebd2] text-[#18382d] shadow-[0_12px_30px_rgba(23,61,52,.10)] md:grid-cols-[1fr_230px]">
            <div className="p-5 sm:p-7">
              <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#527453]/80">Estado preventivo · Prototipo</p>
              <div className="mt-2 flex items-center gap-3"><h2 className="font-display text-2xl font-bold tracking-[-.04em] sm:text-3xl">{assessment.title}</h2><ShieldAlert className="h-5 w-5 shrink-0 text-[#527453]/75" /></div>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[#345448]/90">{assessment.message}</p>
              {!live && <p className="mt-3 text-[11px] font-semibold text-[#345448]/85">Sin datos recientes · Consulta las alertas oficiales del INAMHI.</p>}
            </div>
            <div className="flex items-center justify-between border-t border-[#b9cdb0] bg-[#c9dfbd] px-5 py-4 md:flex-col md:items-start md:justify-center md:border-l md:border-t-0 md:px-6">
              <p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#527453]/80">Lluvia prevista · 24 h</p>
              <p className="font-display text-3xl font-bold tracking-tight">{live ? day?.precipitationMm ?? 0 : '—'} <span className="text-sm font-semibold">{live ? 'mm' : ''}</span></p>
              {live && <p className="text-[11px] text-[#713b2a]/80">Probabilidad {day?.probabilityPct ?? 0}%</p>}
            </div>
          </section>

          {!live && <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6c88f] bg-[#fbf3df] px-4 py-3 text-xs leading-5 text-[#72562e]"><p><strong>Pronóstico sin confirmar.</strong> Se muestran datos solo cuando la consulta en vivo se verifica.</p><a className="shrink-0 font-bold underline underline-offset-2" href="https://servicios.inamhi.gob.ec/alertas/" target="_blank" rel="noreferrer">Consultar INAMHI <ExternalLink className="ml-1 inline h-3 w-3" /></a></section>}

          <div className="mt-5 grid gap-4 xl:grid-cols-[1.08fr_.92fr]">
            <section className="rounded-2xl border border-[#dfe6de] bg-white p-5 sm:p-6">
              <div className="flex items-start justify-between"><div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#849184]">Guía comunitaria</p><h2 className="mt-1 font-display text-lg font-bold tracking-[-.02em]">Qué hacer ahora</h2></div><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#edf3e6] text-[#58794a]"><BellRing className="h-4 w-4" /></span></div>
              <ol className="mt-4 divide-y divide-[#e5eae1]">
                {nextAction.map((item, index) => <li key={item} className="flex gap-3 py-3 text-[13px] leading-5 text-[#4f6057]"><span className="font-display text-xs font-bold text-[#6d9050]">0{index + 1}</span><span>{item}</span></li>)}
              </ol>
              {live && shouldShowRoute && routePlan?.route.targetShelter && <div className="mt-3 rounded-xl bg-[#f1f5ef] p-4">
                <p className="flex items-center gap-2 text-xs font-bold text-[#294238]"><MapPin className="h-4 w-4 text-[#58794a]" /> Ruta candidata desde {ZARACAY_DEFAULT_POINT.name}</p>
                <p className="mt-2 text-xs leading-5 text-[#4f6057]">Hacia <strong>{routePlan.route.targetShelter.name}</strong> · {routePlan.route.distanceM} m · aprox. {routePlan.route.walkMinutes} min.</p>
                <p className="mt-1 text-[10px] leading-4 text-[#718078]">Vías modeladas: {routePlan.route.streetsUsed.join(' → ') || 'Salida hacia terreno alto'}.</p>
                <p className="mt-2 border-t border-[#dce5d9] pt-2 text-[10px] font-medium leading-4 text-[#53694f]">Ruta ilustrativa, no oficial. Confirma calle y destino con las autoridades; nunca cruces agua en movimiento.</p>
              </div>}
              {live && shouldShowRoute && routePlan && !routePlan.route.targetShelter && <p className="mt-3 rounded-xl bg-[#f7f5e9] p-3 text-xs leading-5 text-[#5d624d]">No se encontró una ruta candidata segura en el modelo. Consulta al COE/GAD sobre una ruta oficial.</p>}
            </section>

            <section className="rounded-2xl border border-[#dfe6de] bg-white p-5 sm:p-6">
              <div className="flex items-start justify-between"><div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#849184]">Pronóstico consultado</p><h2 className="mt-1 font-display text-lg font-bold tracking-[-.02em]">Próximos días</h2></div><CloudRain className="mt-1 h-5 w-5 text-[#58794a]" /></div>
              <div className="mt-4 space-y-2">
                {(live ? forecast.days ?? [] : []).map((item, index) => <div key={item.date} className="flex items-center justify-between gap-3 rounded-xl bg-[#f1f5ef] px-3.5 py-3"><div className="min-w-0"><p className="text-xs font-bold text-[#294238]">{item.label}</p><p className="mt-1 truncate text-[10px] text-[#718078]">Prob. lluvia {item.probabilityPct}% · humedad modelada {item.soilMoisturePct}%</p></div><p className="shrink-0 font-display text-lg font-bold text-[#294238]">{item.precipitationMm}<span className="ml-1 text-[10px] font-medium">mm</span></p></div>)}
                {!live && <p className="rounded-xl bg-[#f1f5ef] px-3.5 py-3 text-xs leading-5 text-[#718078]">No se muestran datos guardados como si fueran actuales.</p>}
              </div>
              {live && <div className="mt-3 flex items-start gap-2 border-t border-[#e3dacb] pt-3 text-[10px] leading-4 text-[#6d685c]"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#71885a]" />{earliestRainHour ? `Posible hora con lluvia ≥5 mm: ${earliestRainHour}.` : 'No aparece una hora con lluvia ≥5 mm en el perfil consultado.'}</div>}
            </section>
          </div>

          <section className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#dfe6de] bg-white px-4 py-4 sm:px-5">
            <div><p className="text-xs font-semibold text-[#294238]">{live ? 'Fuente: pronóstico Open-Meteo' : 'En espera de consulta en vivo'}</p><p className="mt-1 text-[10px] text-[#718078]">Actualización automática cada 15 min · {checkedAt ? `Última consulta ${formatTime(checkedAt)}.` : 'Sin consulta confirmada.'}</p></div>
            <div className="flex flex-wrap gap-2">
              {notificationPermission === 'default' && <button onClick={() => void enableBrowserAlerts()} className="rounded-lg border border-[#dce5d9] px-3 py-2 text-[11px] font-semibold text-[#345448] hover:bg-[#f1f5ef]"><BellRing className="mr-1 inline h-3.5 w-3.5" /> Activar avisos</button>}
              {notificationPermission === 'granted' && <span className="self-center text-[10px] font-semibold text-[#637c4d]">Avisos activados</span>}
              {notificationPermission === 'denied' && <span className="self-center text-[10px] text-[#718078]">Permiso bloqueado</span>}
              {notificationPermission === 'unsupported' && <span className="self-center text-[10px] text-[#718078]">Avisos no disponibles</span>}
              <button onClick={() => { setIsRefreshing(true); fetch('/api/weather', { cache: 'no-store' }).then(async (r) => { if (!r.ok) throw new Error(); const d = await r.json() as ForecastPayload; setForecast(d); setCheckedAt(new Date().toISOString()); setRefreshError(false); }).catch(() => setRefreshError(true)).finally(() => setIsRefreshing(false)); }} disabled={isRefreshing} className="rounded-lg border border-[#dce5d9] px-3 py-2 text-[11px] font-semibold text-[#345448] hover:bg-[#f1f5ef] disabled:opacity-50"><RefreshCw className={`mr-1 inline h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} /> Actualizar</button>
              <a href="https://servicios.inamhi.gob.ec/alertas/" target="_blank" rel="noreferrer" className="rounded-lg bg-[#173d34] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#28594b]">Alertas oficiales <ExternalLink className="ml-1 inline h-3 w-3" /></a>
            </div>
          </section>
          <p className="mt-4 pb-5 text-[10px] leading-5 text-[#78857b]">La señal preventiva usa umbrales de demostración y no es una alerta oficial. Open-Meteo ofrece un pronóstico modelado, no una observación local. Ante una emergencia llama al ECU 911 y sigue las instrucciones de las autoridades.</p>
        </div>
      </div>
    </main>
  );
}
