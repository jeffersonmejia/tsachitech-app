import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CACHED_WEATHER_FORECAST,
  type LiveCurrentWeather,
  type WeatherDayForecast,
} from './data/santoDomingoData';
import {
  SCENARIO_PRESETS,
  buildConditionsFromWeatherDay,
  classifyInamhiLitoral,
  computeHydrologySummary,
} from './sim/inamhi';
import { AndroidApkMaterial3Modal } from './components/AndroidApkMaterial3Modal';

type WeatherDayWithInamhi = WeatherDayForecast & {
  inamhi: ReturnType<typeof classifyInamhiLitoral>;
};

const WEATHER_POLL_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Lightweight standalone mobile app entry point (/app, /telefono, /pwa, /apk, /mobile).
 * Never imports or mounts Three.js / WebGL / Google Maps — renders ONLY the mobile alert app.
 */
export default function PwaStandaloneApp() {
  const [weatherDays, setWeatherDays] = useState<WeatherDayWithInamhi[]>(() =>
    CACHED_WEATHER_FORECAST.map((d) => ({
      ...d,
      inamhi: classifyInamhiLitoral(d.precipitationMm),
    })),
  );
  const [liveWeather, setLiveWeather] = useState<LiveCurrentWeather | null>(null);
  const [weatherSource, setWeatherSource] = useState<'live' | 'cache'>('cache');
  const [weatherUpdatedAt, setWeatherUpdatedAt] = useState<string | null>(null);
  const [isRefreshingWeather, setIsRefreshingWeather] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('zaracay_pwa_dark_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [conditions, setConditions] = useState(SCENARIO_PRESETS.normal.conditions);

  useEffect(() => {
    document.body.style.backgroundColor = darkMode ? '#070E13' : '#F2F2F7';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', darkMode ? '#111B21' : '#059669');
    }
  }, [darkMode]);

  const fetchLiveWeather = useCallback(async () => {
    setIsRefreshingWeather(true);
    try {
      const res = await fetch('/api/weather', { cache: 'no-store' });
      if (!res.ok) throw new Error('Weather fetch failed');
      const data = (await res.json()) as {
        source?: 'live' | 'cache';
        current?: LiveCurrentWeather;
        days?: WeatherDayWithInamhi[];
        updatedAt?: string;
      };
      if (!data.days || data.days.length === 0) return;
      setWeatherDays(data.days);
      setWeatherSource(data.source ?? 'cache');
      setWeatherUpdatedAt(data.updatedAt ?? new Date().toISOString());
      if (data.current) setLiveWeather(data.current);
      const today = data.days[0];
      const liveRainMmHr = data.current?.precipitationMmHr ?? 0;
      const effectiveRain24h =
        liveRainMmHr >= 0.2
          ? Math.max(today.precipitationMm, Math.min(85, 16 + liveRainMmHr * 6))
          : today.precipitationMm;
      setConditions(
        buildConditionsFromWeatherDay(effectiveRain24h, today.soilMoisturePct, 12, 14),
      );
    } catch {
      // Offline / cache fallback already initialized
    } finally {
      setIsRefreshingWeather(false);
    }
  }, []);

  useEffect(() => {
    void fetchLiveWeather();
    const timer = window.setInterval(() => {
      void fetchLiveWeather();
    }, WEATHER_POLL_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [fetchLiveWeather]);

  const hydrology = useMemo(() => computeHydrologySummary(conditions), [conditions]);

  return (
    <div
      className={`fixed inset-0 w-screen h-[100dvh] flex items-center justify-center overflow-hidden transition-colors duration-200 ${
        darkMode ? 'bg-[#070E13]' : 'bg-[#F2F2F7]'
      }`}
    >
      <div
        className={`w-full h-full sm:max-w-[430px] sm:h-[96dvh] sm:max-h-[860px] sm:rounded-[34px] sm:shadow-2xl sm:overflow-hidden sm:border relative transition-colors duration-200 ${
          darkMode ? 'sm:border-white/10' : 'sm:border-black/10'
        }`}
      >
        <AndroidApkMaterial3Modal
          open={true}
          fullscreenMobile={true}
          onClose={() => {}}
          liveWeather={liveWeather}
          weatherDays={weatherDays}
          weatherSource={weatherSource}
          weatherUpdatedAt={weatherUpdatedAt}
          isRefreshingWeather={isRefreshingWeather}
          onRefreshWeather={fetchLiveWeather}
          onDarkModeChange={setDarkMode}
          hydrology={hydrology}
        />
      </div>
    </div>
  );
}
