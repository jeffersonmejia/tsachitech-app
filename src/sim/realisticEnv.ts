import * as THREE from 'three';
import { releaseCanvasAfterGpuUpload } from './webglMemory';

export interface WeatherLightingInput {
  cloudCoverPct?: number;
  /** Fractional local hour in America/Guayaquil (0..24), e.g. 14.5 = 14:30 */
  localHour?: number;
  isDay?: boolean;
  windSpeedKmh?: number;
  windDirectionDeg?: number;
}

export interface FilmicLightingPreset {
  sunColorHex: number;
  sunIntensity: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunVisibility: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  rimColorHex: number;
  rimIntensity: number;
  skyTopHex: number;
  skyMidHex: number;
  skyHorizonHex: number;
  fogHex: number;
  exposure: number;
  bloomStrength: number;
  bloomThreshold: number;
  envIntensity: number;
  wetness: number;
  /** 0 = bright midday, ~0.48 = dark heavy storm, 1 = night (drives streetlamps, windows & headlights) */
  darknessFactor: number;
  /** 0 = daylight, 1 = full night (drives stars & moonlight) */
  nightMix: number;
  /** 0..1 warm horizon scatter during sunrise/sunset */
  sunsetMix: number;
  /** Normalized cloud cover 0..1 */
  cloudCover: number;
  /** Horizontal wind vector & normalized strength (0..1) */
  windX: number;
  windZ: number;
  windStrength: number;
}

function lerpHex(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const rr = Math.round(ar + (br - ar) * c);
  const rg = Math.round(ag + (bg - ag) * c);
  const rb = Math.round(ab + (bb - ab) * c);
  return (rr << 16) | (rg << 8) | rb;
}

/**
 * Computes physically-calibrated outdoor tropical lighting, equatorial solar position,
 * ACES Filmic exposure, wind vector, city darkness illumination factor, and PBR surface
 * wetness across both live Santo Domingo weather (sun/clouds/dusk/night/wind) and INAMHI
 * precipitation scenarios.
 */
export function computeFilmicLightingPreset(
  rain24hMm: number,
  weather?: WeatherLightingInput,
): FilmicLightingPreset {
  const r = Math.max(0, Math.min(120, rain24hMm));
  const storm = Math.max(0, Math.min(1, (r - 10) / 68));
  const wetness = Math.max(0, Math.min(1, (r - 12) / 42));

  // Real cloud cover combines live Open-Meteo cloud_cover with rain-driven storm overcast
  const liveCloud =
    typeof weather?.cloudCoverPct === 'number'
      ? Math.max(0, Math.min(1, weather.cloudCoverPct / 100))
      : Math.max(0.18, Math.min(1, 0.22 + storm * 0.78));
  const cloudCover = Math.max(liveCloud, storm * 0.92);

  // Equatorial Santo Domingo solar arc (sunrise ~06:05, solar noon ~12:15, sunset ~18:20)
  const localHour = typeof weather?.localHour === 'number' ? ((weather.localHour % 24) + 24) % 24 : 10.6;
  const dayProgress = (localHour - 6.0) / 12.25; // 0 = sunrise East, 0.5 = midday, 1 = sunset West
  const rawSinElev = Math.sin(Math.max(-0.35, Math.min(1.35, dayProgress)) * Math.PI);
  const isNightHour = localHour < 5.75 || localHour > 18.55;
  const rawSunElevDeg = isNightHour ? -18 : rawSinElev * 66;

  // Keep visible sun naturally arched across the sky dome (East in morning -> North-High midday -> West in afternoon)
  const sunElevationDeg = isNightHour ? -18 : Math.max(-4, rawSunElevDeg);
  // Azimuth in Three.js spherical coordinates (90 = +X East, 180 = -Z North, 270 = -X West)
  const clampedDay = Math.max(0, Math.min(1, dayProgress));
  const sunAzimuthDeg = 82 + clampedDay * 196;

  // Smooth daylight / sunset / night curves
  const nightMix =
    weather?.isDay === false && isNightHour
      ? 1.0
      : Math.max(0, Math.min(1, (8 - sunElevationDeg) / 14));
  const sunsetMix = Math.max(
    0,
    Math.min(1, (1 - Math.abs(sunElevationDeg - 7) / 15) * (1 - nightMix * 0.85) * (1 - storm * 0.7)),
  );
  const dayBright = 1 - nightMix;

  // Sun disc visibility: clear when sunny day, softly veiled behind dense clouds/rain, off at night
  const sunVisibility = Math.max(
    0,
    Math.min(1, dayBright * (1 - cloudCover * 0.72) * (1 - storm * 0.65)),
  );

  // City illumination darkness factor (triggers warm streetlamps, building windows & headlights)
  const darknessFactor = Math.max(
    0,
    Math.min(1, Math.max(nightMix * 0.98 + sunsetMix * 0.42, storm * 0.68 + cloudCover * 0.16)),
  );

  // Sky palette: luminous equatorial blue -> golden sunset -> overcast storm slate -> deep tropical night
  const clearTop = lerpHex(0x1b56a6, 0x2a4576, sunsetMix);
  const clearMid = lerpHex(0x5292d4, 0x9b7466, sunsetMix);
  const clearHoriz = lerpHex(0xd4e7f7, 0xf2ad72, sunsetMix);

  const overcastTop = lerpHex(clearTop, 0x3b4a5a, cloudCover * 0.78);
  const overcastMid = lerpHex(clearMid, 0x5d6e7e, cloudCover * 0.76);
  const overcastHoriz = lerpHex(clearHoriz, 0x8b9aa8, cloudCover * 0.72);

  const skyTopHex = lerpHex(overcastTop, 0x060c1a, nightMix);
  const skyMidHex = lerpHex(overcastMid, 0x0e1930, nightMix);
  const skyHorizonHex = lerpHex(overcastHoriz, 0x1a263e, nightMix);
  const fogHex = lerpHex(lerpHex(0xc9dfef, 0x768594, cloudCover * 0.78), 0x141e30, nightMix);

  // Key light: warm midday sun -> amber golden hour -> cool storm diffuse -> subtle silver moonlight
  const daySunColor = lerpHex(lerpHex(0xfff4de, 0xffa85c, sunsetMix), 0xb7c6d6, cloudCover * 0.72);
  const sunColorHex = lerpHex(daySunColor, 0x6f8db8, nightMix);
  const sunIntensity =
    dayBright * (2.15 - cloudCover * 1.05 - storm * 0.42) * (0.45 + 0.55 * Math.max(0.1, sunElevationDeg / 45)) +
    nightMix * 0.34;

  const hemiSkyHex = lerpHex(lerpHex(0x88bef2, 0x6c7e90, cloudCover * 0.78), 0x1c2b48, nightMix);
  const hemiGroundHex = lerpHex(lerpHex(0x3a4731, 0x262f28, storm), 0x10151c, nightMix);
  const hemiIntensity = dayBright * (0.86 - cloudCover * 0.18 - storm * 0.12) + nightMix * 0.28;

  const rimColorHex = lerpHex(lerpHex(0xb4d4f2, 0x7c90a6, cloudCover * 0.7), 0x30486e, nightMix);
  const rimIntensity = dayBright * (0.42 - storm * 0.14) + nightMix * 0.18;

  // Real meteorological wind vector (direction is "coming from" in meteorological degrees)
  const windKmh =
    typeof weather?.windSpeedKmh === 'number'
      ? Math.max(2, weather.windSpeedKmh)
      : 8 + storm * 28;
  const windDirRad = (((weather?.windDirectionDeg ?? 225) + 180) * Math.PI) / 180;
  const windX = Math.sin(windDirRad);
  const windZ = -Math.cos(windDirRad);
  const windStrength = Math.max(0.08, Math.min(1, windKmh / 42));

  return {
    sunColorHex,
    sunIntensity,
    sunElevationDeg,
    sunAzimuthDeg,
    sunVisibility,
    hemiSkyHex,
    hemiGroundHex,
    hemiIntensity,
    rimColorHex,
    rimIntensity,
    skyTopHex,
    skyMidHex,
    skyHorizonHex,
    fogHex,
    // Keep calibrated non-blown-out exposure and restrained IBL so matte textures never shine like plastic
    exposure: 0.98 - storm * 0.08 - nightMix * 0.12,
    bloomStrength: 0.14 + darknessFactor * 0.22,
    bloomThreshold: 0.94 - darknessFactor * 0.18,
    envIntensity: 0.54 - cloudCover * 0.14 - nightMix * 0.24,
    wetness,
    darknessFactor,
    nightMix,
    sunsetMix,
    cloudCover,
    windX,
    windZ,
    windStrength,
  };
}

/**
 * Generates a natural outdoor tropical Sky + Andean Horizon + Chocó Earth Bounce
 * PMREM environment cubemap. Calibrated luminance avoids overly glossy specular sheen
 * on matte walls/concrete while giving glass, wet asphalt, river water, and vehicles
 * authentic outdoor sky reflections.
 */
export function buildTropicalSkyEnvironment(renderer: THREE.WebGLRenderer): {
  texture: THREE.Texture;
  dispose: () => void;
} {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const envGeo = new THREE.SphereGeometry(40, 32, 20);
  const envMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 zenith = vec3(0.12, 0.30, 0.60);
        vec3 midSky = vec3(0.32, 0.54, 0.78);
        vec3 horizon = vec3(0.70, 0.77, 0.84);
        vec3 groundHorizon = vec3(0.18, 0.24, 0.16);
        vec3 groundNadir = vec3(0.08, 0.11, 0.08);

        vec3 col;
        if (y >= 0.0) {
          vec3 lower = mix(horizon, midSky, smoothstep(0.0, 0.35, y));
          col = mix(lower, zenith, smoothstep(0.24, 0.88, y));
        } else {
          col = mix(groundHorizon, groundNadir, smoothstep(0.0, 0.65, -y));
        }

        // Restrained natural solar lobe (avoid fake harsh white reflections on matte surfaces)
        vec3 sunDir = normalize(vec3(0.75, 0.48, -0.44));
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(0.95, 0.88, 0.74) * pow(sunDot, 16.0) * 0.42;
        col += vec3(1.65, 1.50, 1.25) * smoothstep(0.992, 0.999, sunDot);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const envMesh = new THREE.Mesh(envGeo, envMat);
  envScene.add(envMesh);

  const renderTarget = pmrem.fromScene(envScene, 0.035);
  envGeo.dispose();
  envMat.dispose();
  pmrem.dispose();

  return {
    texture: renderTarget.texture,
    dispose: () => {
      renderTarget.dispose();
    },
  };
}

/**
 * Generates a real tangent-space RGB normal map (THREE.NoColorSpace) from a grayscale
 * heightfield canvas using a 3x3 Sobel operator. Gives crisp sunlit micro-relief across
 * asphalt, concrete, stucco facades, roofs, bark, and volcanic riverbed rock.
 */
export function createNormalMapFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrapTRepeat = true,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = wrapTRepeat || repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Generates a soft Gaussian radial ambient-occlusion shadow texture (256x256)
 * used underneath buildings, landmarks, vehicles, and trees so every object sits
 * firmly grounded instead of floating like bare blocks.
 */
export function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(10, 16, 22, 0.72)');
  grad.addColorStop(0.45, 'rgba(12, 18, 26, 0.44)');
  grad.addColorStop(0.75, 'rgba(14, 20, 28, 0.16)');
  grad.addColorStop(1, 'rgba(14, 20, 28, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Builds a 2-tier layered distant Andean foothills / Cordillera Occidental mountain ridge ring
 * surrounding Santo Domingo's valley plain (r = 74..136) so panoramic vistas fade naturally
 * into atmospheric mountain ridges instead of a flat horizon board.
 */
export function buildDistantAndeanHillsRing(): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const buildRidgeTier = (opts: {
    innerR: number;
    outerR: number;
    peakHeight: number;
    baseY: number;
    radialSegs: number;
    phase: number;
    lowColor: THREE.Color;
    highColor: THREE.Color;
  }) => {
    const segs = opts.radialSegs;
    const rings = 3; // inner foot, ridge crest, outer foot
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const c = new THREE.Color();

    for (let rIdx = 0; rIdx < rings; rIdx++) {
      const radius =
        rIdx === 0 ? opts.innerR : rIdx === 1 ? (opts.innerR + opts.outerR) * 0.52 : opts.outerR;
      for (let i = 0; i <= segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        // Multi-octave organic Andean mountain ridgeline (taller toward East Cordillera Occidental!)
        const eastBoost = 0.72 + 0.58 * Math.max(0, Math.cos(theta - 0.15));
        const wave =
          0.5 +
          0.26 * Math.sin(theta * 5 + opts.phase) +
          0.16 * Math.cos(theta * 11 - opts.phase * 1.4) +
          0.1 * Math.sin(theta * 21 + opts.phase * 0.7) +
          0.06 * Math.cos(theta * 35 + opts.phase * 2.1);

        const ridgeH = rIdx === 1 ? Math.max(0.8, wave * opts.peakHeight * eastBoost) : 0;
        const y = opts.baseY + ridgeH;
        positions.push(Math.cos(theta) * radius, y, Math.sin(theta) * radius);

        const hFrac = rIdx === 1 ? Math.min(1, ridgeH / (opts.peakHeight * 1.25)) : 0;
        c.copy(opts.lowColor).lerp(opts.highColor, hFrac);
        colors.push(c.r, c.g, c.b);
      }
    }

    const stride = segs + 1;
    for (let rIdx = 0; rIdx < rings - 1; rIdx++) {
      for (let i = 0; i < segs; i++) {
        const a = rIdx * stride + i;
        const b = a + 1;
        const d = (rIdx + 1) * stride + i;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    geometries.push(geo);
    materials.push(mat);
    group.add(new THREE.Mesh(geo, mat));
  };

  // Near verdant Chocó piedmont foothills encircling the wider Santo Domingo urban basin
  buildRidgeTier({
    innerR: 92,
    outerR: 132,
    peakHeight: 15.5,
    baseY: -0.4,
    radialSegs: 96,
    phase: 0.4,
    lowColor: new THREE.Color(0x3a5236),
    highColor: new THREE.Color(0x4e6e4c),
  });

  // Far misty Cordillera Occidental mountain silhouettes
  buildRidgeTier({
    innerR: 126,
    outerR: 186,
    peakHeight: 29.0,
    baseY: -0.8,
    radialSegs: 112,
    phase: 2.1,
    lowColor: new THREE.Color(0x526972),
    highColor: new THREE.Color(0x7892a4),
  });

  return {
    group,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

/**
 * Subtle cinematic GTA V-inspired outdoor color grading & vignette ShaderPass:
 * gentle micro-contrast S-curve, warm sunlit highlights / cool atmospheric shadows,
 * subtle lens edge vignette, and micro-dither to prevent sky banding.
 */
export const FILMIC_COLOR_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uStormMix: { value: 0.0 },
    uVignette: { value: 0.14 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uStormMix;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(texel.rgb, vec3(0.0));

      // Safe HDR-aware filmic S-curve: apply polynomial ONLY inside [0, 1] so bright HDR highlights NEVER invert negative (fixes cyan/blue/yellow blobs!)
      vec3 sdr = clamp(col, 0.0, 1.0);
      vec3 hdrExcess = max(col - vec3(1.0), vec3(0.0));
      vec3 curvedSdr = mix(sdr, sdr * sdr * (3.0 - 2.0 * sdr), 0.14);
      col = curvedSdr + hdrExcess;

      // Gentle outdoor split-tone: sunlit warm golden highlights, cool slate shadows
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 warmHigh = vec3(1.015, 1.004, 0.985);
      vec3 coolShadow = mix(vec3(0.97, 0.99, 1.02), vec3(0.93, 0.97, 1.02), uStormMix);
      col *= mix(coolShadow, warmHigh, smoothstep(0.18, 0.78, clamp(luma, 0.0, 1.0)));

      // Subtle saturation polish (clamped non-negative)
      float sat = mix(1.05, 0.95, uStormMix);
      col = max(mix(vec3(luma), col, sat), vec3(0.0));

      // Subtle natural camera vignette
      vec2 centered = vUv - 0.5;
      float distSq = dot(centered, centered);
      col *= 1.0 - distSq * uVignette * 2.0;

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};
