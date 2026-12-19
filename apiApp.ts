import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  CACHED_WEATHER_FORECAST,
  CORRIDOR_CENTER,
  CORRIDOR_BOUNDS,
  describeWmoWeatherCode,
  getEcuadorLocalHour,
  type LiveCurrentWeather,
  type WeatherDayForecast,
} from './src/data/santoDomingoData.ts';
import { classifyInamhiLitoral } from './src/sim/inamhi.ts';

const DEM_ROWS = 24;
const DEM_COLS = 24;
let elevationGridPromise: Promise<number[]> | null = null;

async function fetchElevationGrid(): Promise<number[]> {
  if (!elevationGridPromise) {
    elevationGridPromise = (async () => {
      const points: { lat: number; lon: number }[] = [];
      for (let row = 0; row < DEM_ROWS; row++) {
        const lat =
          CORRIDOR_BOUNDS.latMax -
          (row / (DEM_ROWS - 1)) * (CORRIDOR_BOUNDS.latMax - CORRIDOR_BOUNDS.latMin);
        for (let col = 0; col < DEM_COLS; col++) {
          const lon =
            CORRIDOR_BOUNDS.lonMin +
            (col / (DEM_COLS - 1)) * (CORRIDOR_BOUNDS.lonMax - CORRIDOR_BOUNDS.lonMin);
          points.push({ lat, lon });
        }
      }

      const elevations: number[] = [];
      for (let offset = 0; offset < points.length; offset += 40) {
        const batch = points.slice(offset, offset + 40);
        const params = new URLSearchParams({
          latitude: batch.map((point) => point.lat.toFixed(7)).join(','),
          longitude: batch.map((point) => point.lon.toFixed(7)).join(','),
        });
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
          const response = await fetch(`https://api.open-meteo.com/v1/elevation?${params}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error(`Elevation API status ${response.status}`);
          const payload = (await response.json()) as { elevation?: number[] };
          if (
            !Array.isArray(payload.elevation) ||
            payload.elevation.length !== batch.length ||
            payload.elevation.some((value) => !Number.isFinite(value))
          ) {
            throw new Error('Invalid elevation response');
          }
          elevations.push(...payload.elevation);
        } finally {
          clearTimeout(timer);
        }
      }
      return elevations;
    })().catch((error) => {
      elevationGridPromise = null;
      throw error;
    });
  }
  return elevationGridPromise;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseIsoLocalHour(isoStr: string | undefined): number {
  if (isoStr) {
    const match = isoStr.match(/T(\d{2}):(\d{2})/);
    if (match) {
      return Number(match[1]) + Number(match[2]) / 60;
    }
  }
  return getEcuadorLocalHour();
}

async function fetchOpenMeteoForecast(): Promise<{
  source: 'live' | 'cache';
  current: LiveCurrentWeather;
  days: (WeatherDayForecast & { inamhi: ReturnType<typeof classifyInamhiLitoral> })[];
}> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${CORRIDOR_CENTER.lat}&longitude=${CORRIDOR_CENTER.lon}` +
    `&current=temperature_2m,relative_humidity_2m,is_day,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m` +
    `&daily=precipitation_sum,rain_sum,precipitation_probability_max,wind_speed_10m_max` +
    `&hourly=soil_moisture_0_to_7cm&timezone=America%2FGuayaquil&forecast_days=3`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!resp.ok) {
      throw new Error(`Open-Meteo status ${resp.status}`);
    }

    const json = (await resp.json()) as {
      current?: {
        time?: string;
        temperature_2m?: number;
        relative_humidity_2m?: number;
        is_day?: number;
        precipitation?: number;
        rain?: number;
        weather_code?: number;
        cloud_cover?: number;
        wind_speed_10m?: number;
        wind_direction_10m?: number;
      };
      daily?: {
        time?: string[];
        precipitation_sum?: number[];
        rain_sum?: number[];
        precipitation_probability_max?: number[];
        wind_speed_10m_max?: number[];
      };
      hourly?: {
        soil_moisture_0_to_7cm?: number[];
      };
    };

    const dates = json.daily?.time ?? [];
    const precip = json.daily?.precipitation_sum ?? [];
    const rain = json.daily?.rain_sum ?? [];
    const probs = json.daily?.precipitation_probability_max ?? [];
    const winds = json.daily?.wind_speed_10m_max ?? [];
    const soilHourly = json.hourly?.soil_moisture_0_to_7cm ?? [];

    if (dates.length < 3) {
      throw new Error('Incomplete forecast payload');
    }

    const labels = ['Hoy (24h)', 'Mañana (+48h)', 'Pasado (+72h)'];
    const days = [0, 1, 2].map((i) => {
      // Average 24h volumetric soil moisture (0.15 - 0.50 m3/m3) mapped to 30% - 95% saturation
      const slice = soilHourly.slice(i * 24, (i + 1) * 24).filter((v) => typeof v === 'number');
      const avgVol = slice.length > 0 ? slice.reduce((a, b) => a + b, 0) / slice.length : 0.34;
      const soilPct = Math.max(30, Math.min(95, Math.round(((avgVol - 0.12) / 0.34) * 65 + 30)));
      const pMm = Math.round((precip[i] ?? 0) * 10) / 10;

      return {
        date: dates[i],
        label: labels[i],
        precipitationMm: pMm,
        rainMm: Math.round((rain[i] ?? pMm) * 10) / 10,
        probabilityPct: Math.round(probs[i] ?? 70),
        windMaxKmh: Math.round(winds[i] ?? 15),
        soilMoisturePct: soilPct,
        inamhi: classifyInamhiLitoral(pMm),
      };
    });

    const cur = json.current ?? {};
    const localHour = parseIsoLocalHour(cur.time);
    const weatherCode = Math.round(cur.weather_code ?? 2);
    const current: LiveCurrentWeather = {
      temperatureC: Math.round((cur.temperature_2m ?? 24) * 10) / 10,
      humidityPct: Math.round(cur.relative_humidity_2m ?? 82),
      precipitationMmHr: Math.round((cur.precipitation ?? cur.rain ?? 0) * 10) / 10,
      rain24hTodayMm: days[0].precipitationMm,
      weatherCode,
      weatherLabel: describeWmoWeatherCode(weatherCode),
      cloudCoverPct: Math.max(0, Math.min(100, Math.round(cur.cloud_cover ?? 55))),
      windSpeedKmh: Math.round((cur.wind_speed_10m ?? days[0].windMaxKmh * 0.55) * 10) / 10,
      windDirectionDeg: Math.round(cur.wind_direction_10m ?? 225),
      isDay: typeof cur.is_day === 'number' ? cur.is_day === 1 : localHour >= 6.1 && localHour <= 18.3,
      localHour,
      observedAt: cur.time ?? new Date().toISOString(),
    };

    return { source: 'live', current, days };
  } catch {
    const localHour = getEcuadorLocalHour();
    const isDay = localHour >= 6.1 && localHour <= 18.3;
    const today = CACHED_WEATHER_FORECAST[0];
    return {
      source: 'cache',
      current: {
        temperatureC: isDay ? 25.2 : 20.8,
        humidityPct: 84,
        precipitationMmHr: today.precipitationMm > 20 ? 2.4 : 0.4,
        rain24hTodayMm: today.precipitationMm,
        weatherCode: today.precipitationMm > 20 ? 61 : 2,
        weatherLabel: today.precipitationMm > 20 ? 'Lluvia' : 'Parcialmente nublado',
        cloudCoverPct: today.precipitationMm > 20 ? 78 : 52,
        windSpeedKmh: Math.round(today.windMaxKmh * 0.6),
        windDirectionDeg: 225,
        isDay,
        localHour,
        observedAt: new Date().toISOString(),
      },
      days: CACHED_WEATHER_FORECAST.map((d) => ({
        ...d,
        inamhi: classifyInamhiLitoral(d.precipitationMm),
      })),
    };
  }
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/weather', async (_req: Request, res: Response) => {
    const forecast = await fetchOpenMeteoForecast();
    res.json({
      ...forecast,
      corridor: 'Santo Domingo, Río Pove',
      updatedAt: new Date().toISOString(),
    });
  });

  app.get('/api/elevation', async (_req: Request, res: Response) => {
    try {
      const elevations = await fetchElevationGrid();
      res.json({
        rows: DEM_ROWS,
        cols: DEM_COLS,
        elevations,
        dataset: 'Copernicus DEM GLO-90 (2021 release)',
        resolutionMeters: 90,
        verticalUnits: 'meters above sea level',
        attribution: 'Elevation data: Copernicus DEM via Open-Meteo Elevation API',
        sourceUrl: 'https://open-meteo.com/en/docs/elevation-api',
      });
    } catch {
      res.status(503).json({ error: 'No se pudo obtener el modelo de elevación Copernicus.' });
    }
  });

  app.post('/api/evacuation-plan', async (req: Request, res: Response) => {
    const body = req.body as {
      locationLabel?: string;
      lat?: number;
      lon?: number;
      elevationM?: number;
      depthM?: number;
      scenarioLabel?: string;
      riverRiseM?: number;
      inamhiLabel?: string;
      rain24hMm?: number;
      soilSaturationPct?: number;
      culvertBlockagePct?: number;
      shelterName?: string;
      shelterAddress?: string;
      distanceM?: number;
      walkMinutes?: number;
      streetsUsed?: string[];
      upcomingSummary?: string;
    };

    if (
      typeof body.lat !== 'number' ||
      typeof body.lon !== 'number' ||
      typeof body.depthM !== 'number' ||
      !body.shelterName
    ) {
      res.status(400).json({
        error: 'Datos de ubicación o refugio incompletos para generar el plan de evacuación.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Falta configurar la clave del servicio en Settings > Secrets para generar el plan de evacuación.',
      });
      return;
    }

    const prompt = [
      `Eres un especialista en gestión de riesgos y evacuación comunitaria en Santo Domingo de los Tsáchilas, Ecuador (Barrio Zaracay y corredor del Río Pove).`,
      `Redacta un plan de evacuación claro, directo y accionable en español para una familia ubicada en este punto:`,
      `- Ubicación / sector: ${body.locationLabel ?? 'Punto seleccionado en el barrio'} (${body.lat.toFixed(5)}, ${body.lon.toFixed(5)})`,
      `- Elevación del terreno: ${body.elevationM ?? 'N/D'} m s.n.m.`,
      `- Escenario simulado: ${body.scenarioLabel ?? 'Personalizado'} (crecida del Río Pove: +${body.riverRiseM ?? 0} m)`,
      `- Profundidad de agua estimada en el punto: ${body.depthM.toFixed(2)} m`,
      `- Alerta INAMHI Región Litoral: ${body.inamhiLabel ?? 'N/D'} (${body.rain24hMm ?? 0} mm/24h, saturación de suelo ${body.soilSaturationPct ?? 0}%, obstrucción de alcantarillado/palizada ${body.culvertBlockagePct ?? 0}%)`,
      `- Refugio seguro asignado (cota alta sin inundación): ${body.shelterName} (${body.shelterAddress ?? 'Santo Domingo'})`,
      `- Distancia de ruta segura: ${body.distanceM ?? 0} m (~${body.walkMinutes ?? 0} min a pie)`,
      `- Vías principales de la ruta calculada: ${(body.streetsUsed ?? []).join(', ') || 'Vías altas locales'}`,
      `- Condiciones climáticas próximas (48-72h): ${body.upcomingSummary ?? 'Lluvias moderadas a fuertes previstas'}`,
      `Reglas:`,
      `1) En "summary" usa un tono concreto similar a: "Tu punto en [sector] registra [profundidad] m de agua en [escenario]. Sal por [calle] hacia [refugio], a [X] minutos a pie." Si la profundidad es < 0.15 m, indica claramente que la vivienda está en zona seca pero qué precaución tomar si sube el nivel.`,
      `2) En "steps" entrega 3 o 4 pasos cortos y prácticos nombrando las calles reales y el refugio.`,
      `3) En "climateOutlook" explica cómo impactan las próximas lluvias INAMHI y el nivel de saturación/palizada.`,
      `4) En "safetyTip" da 1 recomendación esencial de autoprotección (corte eléctrico, documentos, no cruzar corrientes, ECU 911).`,
      `5) No uses el carácter "·" en ningún campo.`,
    ].join('\n');

    try {
      const schemaConfig = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            urgencyLevel: {
              type: Type.STRING,
              description: 'Uno de: ZONA_SEGURA, PREVENTIVO, EVACUACION_INMEDIATA',
            },
            summary: {
              type: Type.STRING,
              description: 'Resumen directo en 1-2 oraciones claras para el ciudadano.',
            },
            steps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Lista de 3 a 4 pasos concretos de evacuación por calles reales.',
            },
            climateOutlook: {
              type: Type.STRING,
              description: 'Breve análisis acoplado a las próximas lluvias INAMHI y condiciones del cauce.',
            },
            safetyTip: {
              type: Type.STRING,
              description: 'Recomendación práctica de seguridad inmediata.',
            },
          },
          required: ['urgencyLevel', 'summary', 'steps', 'climateOutlook', 'safetyTip'],
        },
      };

      const attemptModels: { model: string; thinking?: ThinkingLevel }[] = [
        { model: 'gemini-3.5-flash-lite' },
        { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW },
        { model: 'gemini-3.1-flash-lite' },
        { model: 'gemini-3.5-flash-lite' },
      ];

      let lastErr: unknown = null;
      let rawText = '';

      for (let i = 0; i < attemptModels.length; i++) {
        const candidate = attemptModels[i];
        try {
          const response = await ai.models.generateContent({
            model: candidate.model,
            contents: prompt,
            config: {
              ...(candidate.thinking
                ? { thinkingConfig: { thinkingLevel: candidate.thinking } }
                : {}),
              ...schemaConfig,
            },
          });
          rawText = (response.text ?? '').trim();
          if (rawText) break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isAuthErr = /API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(msg);
          if (isAuthErr || i === attemptModels.length - 1) {
            throw err;
          }
          await new Promise((resolve) => setTimeout(resolve, 450 * (i + 1)));
        }
      }

      if (!rawText) {
        throw lastErr ?? new Error('Respuesta vacía del servicio');
      }

      const cleanedJson = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed = JSON.parse(cleanedJson);
      res.json({ plan: parsed });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Error generando el plan';
      let friendlyMsg =
        'El servicio de generación está temporalmente congestionado. Intenta nuevamente en unos segundos.';
      if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(rawMsg)) {
        friendlyMsg = 'Verifica la clave GEMINI_API_KEY en Settings > Secrets.';
      } else if (/RESOURCE_EXHAUSTED|429/i.test(rawMsg)) {
        friendlyMsg =
          'Se alcanzó el límite temporal de solicitudes. Espera unos segundos e inténtalo de nuevo.';
      }
      res.status(502).json({
        error: `No se pudo generar el plan de evacuación: ${friendlyMsg}`,
      });
    }
  });
  return app;
}
