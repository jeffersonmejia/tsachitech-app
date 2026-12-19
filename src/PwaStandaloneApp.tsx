import { useEffect, useMemo, useState } from 'react';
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

/**
 * Lightweight standalone PWA entry point (?app=pwa, /pwa, #pwa, or installed standalone).
 * Never imports or mounts Three.js / WebGL / Google Maps — renders ONLY the iOS/WhatsApp PWA.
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
  const [conditions, setConditions] = useState(SCENARIO_PRESETS.normal.conditions);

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
        },
      )
      .catch(() => {
        // Offline / cache fallback already initialized
      });
    return () => {
      active = false;
    };
  }, []);

  const hydrology = useMemo(() => computeHydrologySummary(conditions), [conditions]);

  return (
    <div className="fixed inset-0 w-screen h-[100dvh] bg-[#F2F2F7] flex items-center justify-center overflow-hidden">
      <div className="w-full h-full sm:max-w-[430px] sm:h-[96dvh] sm:max-h-[860px] sm:rounded-[34px] sm:shadow-2xl sm:overflow-hidden sm:border sm:border-black/10 relative">
        <AndroidApkMaterial3Modal
          open={true}
          fullscreenMobile={true}
          onClose={() => {}}
          liveWeather={liveWeather}
          weatherDays={weatherDays}
          weatherSource={weatherSource}
          hydrology={hydrology}
        />
      </div>
    </div>
  );
}
