import * as THREE from 'three';
import {
  createNormalMapFromHeightCanvas,
  createSoftContactShadowTexture,
} from './realisticEnv';
import {
  releaseCanvasAfterGpuUpload,
  releaseScratchCanvas,
} from './webglMemory';

export interface ZaracayTextureBundle {
  facadeCommercial: THREE.CanvasTexture;
  facadeResidential: THREE.CanvasTexture;
  facadeModernGlass: THREE.CanvasTexture;
  facadeChurch: THREE.CanvasTexture;
  churchStoneWall: THREE.CanvasTexture;
  churchTowerClock: THREE.CanvasTexture;
  churchReliefPanel: THREE.CanvasTexture;
  bancoPichinchaSign: THREE.CanvasTexture;
  bancoPichinchaFacade: THREE.CanvasTexture;
  municipioFacade: THREE.CanvasTexture;
  municipioCrest: THREE.CanvasTexture;
  flagEcuador: THREE.CanvasTexture;
  flagSantoDomingo: THREE.CanvasTexture;
  flagProvincia: THREE.CanvasTexture;
  facadeBump: THREE.CanvasTexture;
  facadeNormal: THREE.CanvasTexture;
  facadeRoughness: THREE.CanvasTexture;
  facadeEmissive: THREE.CanvasTexture;
  roofZinc: THREE.CanvasTexture;
  roofTerracotta: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  roofNormal: THREE.CanvasTexture;
  bridgeAsphalt: THREE.CanvasTexture;
  streetAsphaltAvenida: THREE.CanvasTexture;
  streetAsphaltCalle: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalkTile: THREE.CanvasTexture;
  zebraCrosswalk: THREE.CanvasTexture;
  plazaPaver: THREE.CanvasTexture;
  busLivery: THREE.CanvasTexture;
  busEjecutransSide: THREE.CanvasTexture;
  busEjecutransFront: THREE.CanvasTexture;
  busEjecutransRoof: THREE.CanvasTexture;
  busFlotaImbaburaSide: THREE.CanvasTexture;
  busFlotaImbaburaFront: THREE.CanvasTexture;
  busFlotaImbaburaRoof: THREE.CanvasTexture;
  foliageCanopyAlpha: THREE.CanvasTexture;
  broadTropicalLeafAlpha: THREE.CanvasTexture;
  treeBark: THREE.CanvasTexture;
  treeBarkBump: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  concreteWeathered: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
  riverbedStone: THREE.CanvasTexture;
  riverbedNormal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  waterFoam: THREE.CanvasTexture;
  grassTurf: THREE.CanvasTexture;
  grassTurfNormal: THREE.CanvasTexture;
  contactShadowSoft: THREE.CanvasTexture;
  sunGlow: THREE.CanvasTexture;
  cloudPuffSoft: THREE.CanvasTexture;
  valleyGround: THREE.CanvasTexture;
  fallbackGround: THREE.CanvasTexture;
  vendorParasolStriped: THREE.CanvasTexture;
  tutiFacade: THREE.CanvasTexture;
  bancoPacificoFacade: THREE.CanvasTexture;
  boticaFacade: THREE.CanvasTexture;
  bancoGuayaquilFacade: THREE.CanvasTexture;
  granizadosBanner: THREE.CanvasTexture;
  woodBoardwalk: THREE.CanvasTexture;
  curbYellowBlack: THREE.CanvasTexture;
  terracottaPaver: THREE.CanvasTexture;
  plazaArtistaBanner: THREE.CanvasTexture;
  muralParqueLineal: THREE.CanvasTexture;
  muralTaludGalapagos: THREE.CanvasTexture;
  fybecaFacade: THREE.CanvasTexture;
  digitalPhotoFacade: THREE.CanvasTexture;
  comandatoFacade: THREE.CanvasTexture;
  supermaxiFacade: THREE.CanvasTexture;
  epmtSdSign: THREE.CanvasTexture;
  bambooFascia: THREE.CanvasTexture;
  npcFaces: THREE.CanvasTexture[];
  dispose: () => void;
}

function hashSeed(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  wrapTRepeat = false,
  generateMipmaps = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = generateMipmaps ? Math.min(8, maxAnisotropy) : 1;
  tex.generateMipmaps = generateMipmaps;
  if (!generateMipmaps) {
    tex.minFilter = THREE.LinearFilter;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = wrapTRepeat || repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!];
}

/**
 * Facade 1: Authentic Santo Domingo centro commercial buildings (Av. Quito & Parque Zaracay)
 */
function createCommercialFacade(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#ece7dc';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(hashSeed(i * 3.1) * 512, hashSeed(i * 7.7) * 512, 6, 4);
  }

  const floors = 3;
  const fh = 512 / floors;
  const awningColors = ['#1d4ed8', '#b91c1c', '#0f766e', '#d97706'];

  for (let f = 0; f < floors; f++) {
    const y0 = Math.round(f * fh);
    ctx.fillStyle = '#cfc9bc';
    ctx.fillRect(0, y0, 512, 12);
    ctx.fillStyle = '#f8f5ef';
    ctx.fillRect(0, y0 + 12, 512, 4);

    if (f < 2) {
      for (let w = 0; w < 4; w++) {
        const wx = 26 + w * 122;
        const wy = y0 + 30;
        const ww = 76;
        const wh = 88;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(wx, wy, ww, wh);
        const grad = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        grad.addColorStop(0, '#5b7a99');
        grad.addColorStop(0.48, '#334c66');
        grad.addColorStop(1, '#1e293b');
        ctx.fillStyle = grad;
        ctx.fillRect(wx + 5, wy + 5, ww - 10, wh - 10);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(wx + ww / 2 - 2, wy + 4, 4, wh - 8);
        ctx.fillRect(wx + 4, wy + wh * 0.45, ww - 8, 3);
        ctx.fillStyle = '#334155';
        ctx.fillRect(wx - 4, wy + wh - 24, ww + 8, 4);
        for (let bx = wx; bx <= wx + ww; bx += 11) {
          ctx.fillRect(bx, wy + wh - 24, 2, 24);
        }
        ctx.fillStyle = '#e5e0d5';
        ctx.fillRect(wx - 6, wy + wh, ww + 12, 7);
        // Subtle humid tropical rain-runoff drip stains under concrete window sills
        const dripGrad = ctx.createLinearGradient(0, wy + wh + 7, 0, wy + wh + 32);
        dripGrad.addColorStop(0, 'rgba(38, 44, 48, 0.24)');
        dripGrad.addColorStop(1, 'rgba(38, 44, 48, 0)');
        ctx.fillStyle = dripGrad;
        ctx.fillRect(wx - 4, wy + wh + 7, ww + 8, 25);
        // Subtle interior curtain/blind variation inside glass panes
        ctx.fillStyle = (f + w) % 2 === 0 ? 'rgba(255, 244, 214, 0.16)' : 'rgba(15, 23, 42, 0.24)';
        ctx.fillRect(wx + 6, wy + 6, (ww - 12) * 0.45, wh - 12);
      }
    } else {
      for (let s = 0; s < 4; s++) {
        const sx = 18 + s * 124;
        const sy = y0 + 24;
        const sw = 104;
        const sh = 136;
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(sx, sy + 24, sw, sh - 24);
        ctx.fillStyle = '#475569';
        ctx.fillRect(sx + 6, sy + 32, sw - 12, sh - 44);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.24)';
        ctx.fillRect(sx + 10, sy + 38, sw - 20, 48);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(sx, sy - 6, sw, 18);
        ctx.fillStyle = awningColors[s % awningColors.length];
        ctx.fillRect(sx + 6, sy - 2, sw - 12, 10);
        ctx.fillStyle = awningColors[s % awningColors.length];
        ctx.fillRect(sx - 2, sy + 14, sw + 4, 18);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        for (let st = 0; st < sw; st += 18) {
          ctx.fillRect(sx + st, sy + 14, 7, 18);
        }
      }
    }
  }
  // Subtle sidewalk-level splashback & ground ambient-occlusion darkening
  const baseAo = ctx.createLinearGradient(0, 448, 0, 512);
  baseAo.addColorStop(0, 'rgba(20, 26, 30, 0)');
  baseAo.addColorStop(1, 'rgba(20, 26, 30, 0.34)');
  ctx.fillStyle = baseAo;
  ctx.fillRect(0, 448, 512, 64);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Facade 2: Residential Barrio Zaracay concrete/stucco houses with tropical weathering
 */
function createResidentialFacade(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#e5ded2';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1100; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(65,58,48,0.05)' : 'rgba(255,255,255,0.045)';
    ctx.fillRect(hashSeed(i * 4.3) * 512, hashSeed(i * 6.9) * 512, 6 + hashSeed(i) * 6, 4);
  }
  // Subtle roof-eave top shadow & humid vertical rain streaks
  const topEave = ctx.createLinearGradient(0, 0, 0, 38);
  topEave.addColorStop(0, 'rgba(28, 34, 40, 0.32)');
  topEave.addColorStop(1, 'rgba(28, 34, 40, 0)');
  ctx.fillStyle = topEave;
  ctx.fillRect(0, 0, 512, 38);

  const rows = 2;
  const fh = 512 / rows;
  for (let f = 0; f < rows; f++) {
    const y0 = f * fh;
    ctx.fillStyle = '#cfc8bb';
    ctx.fillRect(0, y0, 512, 14);
    ctx.fillStyle = 'rgba(30, 36, 42, 0.16)';
    ctx.fillRect(0, y0 + 14, 512, 8);
    for (let w = 0; w < 3; w++) {
      const wx = 38 + w * 158;
      const wy = y0 + 54;
      const ww = 104;
      const wh = f === 1 && w === 1 ? 168 : 112;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx, wy, ww, wh);
      if (f === 1 && w === 1) {
        ctx.fillStyle = '#633d24';
        ctx.fillRect(wx + 8, wy + 8, ww - 16, wh - 8);
        ctx.fillStyle = '#3f2414';
        ctx.fillRect(wx + 18, wy + 22, ww - 36, 56);
      } else {
        const glassG = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        glassG.addColorStop(0, '#506f8c');
        glassG.addColorStop(0.5, '#2b445e');
        glassG.addColorStop(1, '#162536');
        ctx.fillStyle = glassG;
        ctx.fillRect(wx + 6, wy + 6, ww - 12, wh - 12);
        // Warm interior curtain hints
        ctx.fillStyle = w % 2 === 0 ? 'rgba(255, 240, 200, 0.14)' : 'rgba(15, 23, 42, 0.22)';
        ctx.fillRect(wx + 8, wy + 8, 36, wh - 16);
        ctx.fillStyle = '#d8dee6';
        ctx.fillRect(wx + ww / 2 - 2, wy + 4, 4, wh - 8);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(wx + 4, wy + wh * 0.5, ww - 8, 3);
      }
      ctx.strokeStyle = '#f2eee6';
      ctx.lineWidth = 6;
      ctx.strokeRect(wx - 3, wy - 3, ww + 6, wh + 6);
      // Sill runoff stain
      const stain = ctx.createLinearGradient(0, wy + wh + 4, 0, wy + wh + 28);
      stain.addColorStop(0, 'rgba(42, 48, 44, 0.22)');
      stain.addColorStop(1, 'rgba(42, 48, 44, 0)');
      ctx.fillStyle = stain;
      ctx.fillRect(wx - 2, wy + wh + 4, ww + 4, 24);
    }
  }
  const baseAo = ctx.createLinearGradient(0, 444, 0, 512);
  baseAo.addColorStop(0, 'rgba(24, 28, 24, 0)');
  baseAo.addColorStop(1, 'rgba(24, 28, 24, 0.36)');
  ctx.fillStyle = baseAo;
  ctx.fillRect(0, 444, 512, 68);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Facade 3: Modern Hotel / Municipal / Office architectural curtain-glass facade
 */
function createModernGlassFacade(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#d5dce3';
  ctx.fillRect(0, 0, 512, 512);

  const floors = 4;
  const fh = 512 / floors;
  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    ctx.fillStyle = '#bec7d0';
    ctx.fillRect(0, y0, 512, 34);
    ctx.fillStyle = '#e5ebf0';
    ctx.fillRect(0, y0 + 28, 512, 6);

    const grad = ctx.createLinearGradient(0, y0 + 34, 0, y0 + fh);
    grad.addColorStop(0, '#17304d');
    grad.addColorStop(0.42, '#35648c');
    grad.addColorStop(0.75, '#1f4161');
    grad.addColorStop(1, '#122438');
    ctx.fillStyle = grad;
    ctx.fillRect(14, y0 + 34, 484, fh - 38);

    // Subtle interior office ceiling strip highlights & window blinds behind reflective glazing
    for (let x = 14; x < 494; x += 60) {
      if (hashSeed(f * 13 + x * 0.17) > 0.45) {
        ctx.fillStyle = 'rgba(245, 242, 224, 0.16)';
        ctx.fillRect(x + 6, y0 + 40, 48, 26);
      }
      ctx.fillStyle = '#b9c4cf';
      ctx.fillRect(x, y0 + 34, 5, fh - 38);
    }
  }
  const baseAo = ctx.createLinearGradient(0, 456, 0, 512);
  baseAo.addColorStop(0, 'rgba(15, 23, 34, 0)');
  baseAo.addColorStop(1, 'rgba(15, 23, 34, 0.30)');
  ctx.fillStyle = baseAo;
  ctx.fillRect(0, 456, 512, 56);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Authentic Iglesia Matriz de Santo Domingo (La Ascensión del Señor) light-grey/warm-stone concrete texture
 * matching real Parque Zaracay photography (subtle weathered concrete panels & warm travertine mottling).
 */
function createChurchStoneWallTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#d8d5cf';
  ctx.fillRect(0, 0, 512, 512);

  // Weathered vertical tropical rain patina & subtle warm stone mottling
  for (let i = 0; i < 900; i++) {
    const x = hashSeed(i * 3.7) * 512;
    const y = hashSeed(i * 8.3) * 512;
    const w = 10 + hashSeed(i * 5.1) * 28;
    const h = 14 + hashSeed(i * 9.7) * 44;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(128, 114, 102, 0.065)'
        : i % 3 === 1
          ? 'rgba(255, 252, 246, 0.08)'
          : 'rgba(92, 86, 82, 0.05)';
    ctx.fillRect(x, y, w, h);
  }

  // Subtle horizontal concrete formwork seams
  ctx.strokeStyle = 'rgba(110, 104, 96, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  return finalizeTexture(c, maxAniso, true);
}

/**
 * Side nave facade for Iglesia Matriz (cream stone & vertical recessed windows)
 */
function createChurchFacade(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#ddd8ce';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(120, 110, 96, 0.18)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#bfb7a8';
  ctx.fillRect(0, 14, 512, 18);
  ctx.fillRect(0, 248, 512, 14);

  for (let i = 0; i < 4; i++) {
    const cx = 64 + i * 128;
    for (const cy of [130, 370]) {
      ctx.fillStyle = '#2d3748';
      ctx.fillRect(cx - 24, cy - 42, 48, 86);
      ctx.fillStyle = '#5c6b7a';
      ctx.fillRect(cx - 18, cy - 36, 36, 74);
      ctx.strokeStyle = '#efeae0';
      ctx.lineWidth = 4;
      ctx.strokeRect(cx - 24, cy - 42, 48, 86);
    }
  }
  return finalizeTexture(c, maxAniso, true);
}

/**
 * Iconic circular black-and-white tower clock on the Iglesia Matriz central bell tower
 */
function createChurchTowerClockTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  // Dark metallic outer bezel
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();

  // Crisp off-white clock dial
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fill();

  // Inner dial ring
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  // 12 hour markers
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const isCardinal = h % 3 === 0;
    const r0 = isCardinal ? 70 : 78;
    const r1 = 94;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = isCardinal ? 9 : 5;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Classic clock hands (~10:10 iconic pose)
  ctx.strokeStyle = '#0f172a';
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 - 46, 128 - 26);
  ctx.stroke();

  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + 58, 128 - 34);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(128, 128, 10, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Framed golden-ochre sacred Ascension relief / mural panel below the clock on Iglesia Matriz
 */
function createChurchReliefPanelTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 320);
  // Dark stone outer frame
  ctx.fillStyle = '#786e63';
  ctx.fillRect(0, 0, 256, 320);
  ctx.fillStyle = '#b49a6c';
  ctx.fillRect(14, 14, 228, 292);

  // Warm celestial gold-ochre background
  const grad = ctx.createLinearGradient(0, 20, 0, 300);
  grad.addColorStop(0, '#d9b56a');
  grad.addColorStop(0.55, '#c48f47');
  grad.addColorStop(1, '#7a4b2a');
  ctx.fillStyle = grad;
  ctx.fillRect(22, 22, 212, 276);

  // Radiant halo sunbeams at top
  ctx.fillStyle = 'rgba(255, 245, 200, 0.55)';
  ctx.beginPath();
  ctx.arc(128, 108, 56, 0, Math.PI * 2);
  ctx.fill();

  // Stylized sacred Ascension central figure & robed crimson/white drapery
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.moveTo(128, 92);
  ctx.lineTo(176, 260);
  ctx.lineTo(80, 260);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(128, 96);
  ctx.lineTo(156, 255);
  ctx.lineTo(100, 255);
  ctx.closePath();
  ctx.fill();

  // Head + outstretched arms silhouette
  ctx.fillStyle = '#e5b892';
  ctx.beginPath();
  ctx.arc(128, 86, 16, 0, Math.PI * 2);
  ctx.fill();

  // Flanking angels/clouds at lower corners
  ctx.fillStyle = 'rgba(245, 232, 204, 0.72)';
  ctx.beginPath();
  ctx.arc(62, 236, 26, 0, Math.PI * 2);
  ctx.arc(194, 236, 26, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Iconic bright yellow "BANCO PICHINCHA" fascia sign seen immediately left of Iglesia Matriz in Parque Zaracay
 */
function createBancoPichinchaSignTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 96);

  // Subtle top/bottom trim edges
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 512, 7);
  ctx.fillRect(0, 89, 512, 7);

  // Iconic Banco Pichincha navy-blue geometric emblem + crisp bold typography
  ctx.fillStyle = '#0f2952';
  ctx.fillRect(46, 24, 34, 48);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(54, 32, 18, 22);

  ctx.fillStyle = '#0f2952';
  ctx.font = 'bold 42px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BANCO PICHINCHA', 94, 51);

  return finalizeTexture(c, maxAniso, true, 1, 1, false, false);
}

/**
 * Crisp white horizontal concrete & dark continuous glass ribbon facade matching Banco Pichincha Parque Zaracay
 */
function createBancoPichinchaFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f5f6f7';
  ctx.fillRect(0, 0, 512, 512);

  const floors = 4;
  const fh = 512 / floors;
  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    // Bright white concrete horizontal spandrel slab
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, y0, 512, 46);
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(0, y0 + 44, 512, 5);

    // Deep dark reflective office glass ribbon
    const grad = ctx.createLinearGradient(0, y0 + 49, 0, y0 + fh);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e293b');
    grad.addColorStop(1, '#0b1220');
    ctx.fillStyle = grad;
    ctx.fillRect(14, y0 + 49, 484, fh - 51);

    // Subtle white vertical concrete columns dividing the window band
    ctx.fillStyle = '#eef2f6';
    for (let x = 14; x <= 498; x += 96) {
      ctx.fillRect(x, y0 + 46, 8, fh - 46);
    }
  }
  return finalizeTexture(c, maxAniso, true);
}

/**
 * Exact front facade of the Edificio Municipal / GAD Municipal de Santo Domingo
 * matching the user's photo: white modernist slabs, two dark tinted ribbon windows,
 * vibrant geometric origami Colibrí Tsáchila mural, and navy "Municipio SANTO DOMINGO" lettering.
 */
function createMunicipioFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512);
  // Crisp off-white tropical concrete wall with subtle weathering
  ctx.fillStyle = '#f2f3f5';
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90,98,110,0.03)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(hashSeed(i * 4.1) * 1024, hashSeed(i * 7.3) * 512, 16, 12);
  }

  // Two continuous dark-tinted horizontal glass ribbon windows (2nd and 3rd floors)
  const drawRibbon = (y: number, h: number) => {
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#131b26');
    grad.addColorStop(0.55, '#243242');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(16, y, 992, h);
    // Subtle dark aluminum mullions
    ctx.fillStyle = '#334155';
    for (let x = 16; x <= 1008; x += 76) {
      ctx.fillRect(x, y, 4, h);
    }
    // Crisp white concrete sill edge
    ctx.fillStyle = '#d8dde3';
    ctx.fillRect(16, y + h, 992, 6);
  };
  drawRibbon(76, 98);
  drawRibbon(262, 98);

  // Iconic Colorful Origami / Geometric Colibrí Tsáchila spanning center-right facade (exact match to photo!)
  const poly = (pts: [number, number][], fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
  };
  // Upper red-orange head crest & beak pointing left
  poly([[500, 82], [608, 12], [604, 82]], '#dc2626');
  poly([[608, 12], [680, 26], [648, 82], [604, 82]], '#f59e0b');
  poly([[680, 26], [718, 82], [648, 82]], '#0ea5e9');
  // Long emerald-teal sweeping upper wing stretching right above upper ribbon
  poly([[718, 82], [966, 62], [758, 96]], '#0d9488');
  // Mid-section geometric blue/cyan/violet chest between the two window ribbons
  poly([[624, 174], [818, 174], [790, 224], [690, 210]], '#1d4ed8');
  poly([[624, 174], [790, 224], [748, 264]], '#0284c7');
  poly([[748, 264], [790, 224], [786, 294]], '#0ea5e9');
  // Lower colorful tail feather below lower ribbon
  poly([[760, 360], [824, 360], [858, 492], [796, 434]], '#ef4444');
  poly([[760, 360], [802, 360], [822, 444], [776, 412]], '#facc15');
  poly([[802, 360], [824, 360], [842, 424]], '#16a34a');

  // Crisp Navy-Blue Typography on lower white spandrel above open pedestrian gallery
  ctx.fillStyle = '#1e3a5f';
  ctx.font = '600 34px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Municipio', 112, 414);

  ctx.fillStyle = '#0f2952';
  ctx.font = '800 72px Inter, Arial, sans-serif';
  ctx.fillText('SANTO DOMINGO', 106, 476);

  ctx.fillStyle = '#334155';
  ctx.font = '600 26px Inter, Arial, sans-serif';
  ctx.fillText('de los Tsáchilas', 492, 502);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Official Escudo del Cantón Santo Domingo de los Colorados (matching wiki_5_Escudo_del_Cant_n_Santo_Domingo_de_los_Colorados.png):
 * Golden flaming torch crown, white arched motto banner, red/green split shield border,
 * golden field with crimson-red Tsáchila bust + white cotton crown, blue lower dome with green palm, and golden lower orb.
 */
function createMunicipioCrestTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  // 1. Golden flaming cauldron torch at top
  const flameGrad = ctx.createRadialGradient(256, 78, 12, 256, 70, 72);
  flameGrad.addColorStop(0, '#fef08a');
  flameGrad.addColorStop(0.55, '#f97316');
  flameGrad.addColorStop(1, '#ea580c');
  ctx.fillStyle = flameGrad;
  ctx.beginPath();
  ctx.moveTo(204, 114);
  ctx.quadraticCurveTo(186, 62, 212, 42);
  ctx.quadraticCurveTo(222, 64, 240, 36);
  ctx.quadraticCurveTo(260, 10, 274, 18);
  ctx.quadraticCurveTo(286, 44, 304, 48);
  ctx.quadraticCurveTo(322, 74, 306, 114);
  ctx.closePath();
  ctx.fill();

  // Golden torch cup & stem
  const goldGrad = ctx.createLinearGradient(196, 112, 316, 178);
  goldGrad.addColorStop(0, '#a16207');
  goldGrad.addColorStop(0.45, '#eab308');
  goldGrad.addColorStop(1, '#854d0e');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(194, 112, 124, 14);
  ctx.beginPath();
  ctx.arc(256, 126, 54, 0, Math.PI);
  ctx.fill();
  ctx.fillRect(240, 172, 32, 24);

  // Bottom golden vertical finial & orb below shield tip
  ctx.fillStyle = '#a16207';
  ctx.fillRect(247, 456, 18, 28);
  ctx.beginPath();
  ctx.arc(256, 484, 20, 0, Math.PI * 2);
  ctx.fill();

  // 2. Outer shield split border: bright red (left) & deep forest green (right)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(74, 214);
  ctx.quadraticCurveTo(256, 158, 438, 214);
  ctx.quadraticCurveTo(432, 390, 256, 468);
  ctx.quadraticCurveTo(80, 390, 74, 214);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = '#ef120c';
  ctx.fillRect(70, 155, 186, 320);
  ctx.fillStyle = '#064e0b';
  ctx.fillRect(256, 155, 190, 320);

  // Top curved white motto arch
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(74, 214);
  ctx.quadraticCurveTo(256, 158, 438, 214);
  ctx.lineTo(410, 242);
  ctx.quadraticCurveTo(256, 194, 102, 242);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp black outer shield stroke
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(74, 214);
  ctx.quadraticCurveTo(256, 158, 438, 214);
  ctx.quadraticCurveTo(432, 390, 256, 468);
  ctx.quadraticCurveTo(80, 390, 74, 214);
  ctx.closePath();
  ctx.stroke();

  // 3. Inner golden shield field
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(116, 240);
  ctx.quadraticCurveTo(256, 198, 396, 240);
  ctx.quadraticCurveTo(388, 370, 256, 432);
  ctx.quadraticCurveTo(124, 370, 116, 240);
  ctx.closePath();
  ctx.fillStyle = '#f5be0b';
  ctx.fill();
  ctx.clip();

  // Sculpted crimson-red Tsáchila bust with white misili crown band
  ctx.fillStyle = '#d90404';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  // Shoulders & chest
  ctx.beginPath();
  ctx.moveTo(148, 378);
  ctx.quadraticCurveTo(186, 332, 216, 326);
  ctx.lineTo(290, 326);
  ctx.quadraticCurveTo(334, 330, 360, 382);
  ctx.lineTo(356, 412);
  ctx.lineTo(152, 412);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Neck & head
  ctx.beginPath();
  ctx.ellipse(238, 286, 36, 44, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Iconic white cotton crown band atop red achiote hair
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(238, 244, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Facial shadow lines
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(212, 276);
  ctx.lineTo(258, 276);
  ctx.moveTo(222, 298);
  ctx.lineTo(252, 298);
  ctx.stroke();

  // Lower sky-blue arched dome with green tropical palm tree
  ctx.fillStyle = '#0284e8';
  ctx.beginPath();
  ctx.moveTo(156, 378);
  ctx.quadraticCurveTo(256, 336, 356, 378);
  ctx.lineTo(256, 440);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Lush green palm in center of blue arch
  ctx.fillStyle = '#15803d';
  ctx.fillRect(252, 386, 7, 30);
  for (let f = -3; f <= 3; f++) {
    ctx.strokeStyle = f % 2 === 0 ? '#16a34a' : '#22c55e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(256, 390);
    ctx.quadraticCurveTo(256 + f * 12, 368 - Math.abs(f) * 2, 256 + f * 18, 378 + Math.abs(f) * 3);
    ctx.stroke();
  }
  ctx.restore();

  // Inner shield outline
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(116, 240);
  ctx.quadraticCurveTo(256, 198, 396, 240);
  ctx.quadraticCurveTo(388, 370, 256, 432);
  ctx.quadraticCurveTo(124, 370, 116, 240);
  ctx.closePath();
  ctx.stroke();

  // Curved motto text on white top banner
  ctx.fillStyle = '#09090b';
  ctx.font = '900 18px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SANTO DOMINGO DE LOS COLORADOS', 256, 206);

  return finalizeTexture(c, maxAniso, true);
}

function createFlagTexture(
  kind: 'ecuador' | 'santodomingo' | 'provincia',
  maxAniso: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 160);
  if (kind === 'ecuador') {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 256, 80);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 80, 256, 40);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 120, 256, 40);
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(128, 82, 18, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'santodomingo') {
    // Green & red diagonal Santo Domingo cantonal flag with white stripe
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(256, 0);
    ctx.lineTo(0, 160);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(0, 160);
    ctx.lineTo(256, 0);
    ctx.stroke();
  } else {
    // Red & green provincial flag with central golden emblem
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 256, 80);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 80, 256, 80);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(128, 80, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, maxAniso, true);
}

/**
 * Generates an ultra-crisp, high-contrast road-surface street name banner painted directly onto 3D asphalt.
 */
export function createStreetNameDecalTexture(
  label: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 112);
  ctx.clearRect(0, 0, 512, 112);

  // Clean high-contrast rounded dark asphalt plaque with thin bright street-sign outline
  const rx = 14;
  const ry = 14;
  const rw = 484;
  const rh = 84;
  const rad = 18;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, rad);
  ctx.fill();

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Subtle top cyan/blue municipal street accent strip
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(36, 22, 440, 4);

  const upper = label.toUpperCase();
  const fontSize = upper.length > 22 ? 32 : upper.length > 16 ? 38 : 44;
  ctx.font = `800 ${fontSize}px Inter, system-ui, -apple-system, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
  ctx.fillText(upper, 258, 63);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(upper, 256, 61);

  return finalizeTexture(c, maxAniso, true, 1, 1, false, false);
}

function createFacadePbrMaps(
  maxAniso: number,
): [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(256, 256);
  const [r, rctx] = makeCanvas(256, 256);
  const [e, ectx] = makeCanvas(256, 256);

  // Stucco wall height + genuine matte stucco roughness (0.96 -> 246) + pure black emissive walls
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, 256, 256);
  rctx.fillStyle = '#f5f5f5';
  rctx.fillRect(0, 0, 256, 256);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  // Subtle fine stucco grain on height
  for (let i = 0; i < 900; i++) {
    const gx = hashSeed(i * 5.7) * 256;
    const gy = hashSeed(i * 9.3) * 256;
    const v = 186 + Math.floor(hashSeed(i * 3.1) * 28);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(gx, gy, 3, 3);
  }

  const floors = 3;
  const fh = 256 / floors;
  const warmTones = ['#ffd994', '#ffe7b8', '#ffca78', '#fff1d0'];
  for (let f = 0; f < floors; f++) {
    const y0 = Math.round(f * fh);
    // Protruding floor slab cornice
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, y0, 256, 7);
    rctx.fillStyle = '#efefef';
    rctx.fillRect(0, y0, 256, 7);
    for (let w = 0; w < 4; w++) {
      // Recessed window opening (dark in height, realistic architectural glass roughness ~0.26)
      ctx.fillStyle = '#303030';
      ctx.fillRect(13 + w * 61, y0 + 16, 38, 44);
      rctx.fillStyle = '#444444';
      rctx.fillRect(15 + w * 61, y0 + 18, 34, 40);
      // Protruding concrete sill
      ctx.fillStyle = '#f2f2f2';
      ctx.fillRect(11 + w * 61, y0 + 60, 42, 4);

      // Warm lit interior windows (~62% lit, ground floor storefronts slightly brighter) for dusk/night/storm
      const litRoll = hashSeed(f * 13.7 + w * 7.3 + 2.1);
      if (litRoll > (f === 2 ? 0.22 : 0.38)) {
        const g = ectx.createLinearGradient(0, y0 + 18, 0, y0 + 58);
        const col = warmTones[(f * 4 + w) % warmTones.length];
        g.addColorStop(0, col);
        g.addColorStop(1, '#d99a4e');
        ectx.fillStyle = g;
        ectx.fillRect(16 + w * 61, y0 + 19, 32, 38);
        // Dark window mullion crosshair so lit panes look genuinely architectural
        ectx.fillStyle = '#181410';
        ectx.fillRect(16 + w * 61 + 15, y0 + 19, 2, 38);
        ectx.fillRect(16 + w * 61, y0 + 19 + 18, 32, 2);
      }
    }
  }

  const bump = finalizeTexture(c, maxAniso, false);
  const normal = createNormalMapFromHeightCanvas(c, 2.2, maxAniso, 1, 1, false);
  const roughness = finalizeTexture(r, maxAniso, false);
  const emissive = finalizeTexture(e, maxAniso, true);
  return [bump, normal, roughness, emissive];
}

function createCorrugatedZincRoof(
  maxAniso: number,
): [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#d4dadf';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = 'rgba(26, 36, 52, 0.18)';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(x + 3, 0, 2, 256);

    bctx.fillStyle = '#383838';
    bctx.fillRect(x, 0, 4, 256);
    bctx.fillStyle = '#dcdcdc';
    bctx.fillRect(x + 4, 0, 4, 256);
  }
  // Subtle tropical oxidation & rain weathering patches on zinc sheets
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(118, 78, 52, 0.12)' : 'rgba(54, 64, 74, 0.1)';
    ctx.fillRect(
      hashSeed(i * 6.7) * 256,
      hashSeed(i * 11.3) * 256,
      8 + hashSeed(i * 2.1) * 16,
      14 + hashSeed(i * 4.9) * 32,
    );
  }
  ctx.fillStyle = 'rgba(100, 82, 68, 0.14)';
  ctx.fillRect(0, 126, 256, 4);
  ctx.strokeStyle = 'rgba(255,255,255,0.38)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 248);

  return [
    finalizeTexture(c, maxAniso, true),
    finalizeTexture(b, maxAniso, false),
    createNormalMapFromHeightCanvas(b, 2.8, maxAniso, 1, 1, true),
  ];
}

function createTerracottaTileRoof(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#9c4a32';
  ctx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    for (let col = 0; col < 16; col++) {
      const x = col * 16 + (row % 2 === 0 ? 0 : 8);
      const tone = 0.84 + hashSeed(row * 17 + col * 31) * 0.28;
      ctx.fillStyle = `rgb(${Math.round(162 * tone)}, ${Math.round(76 * tone)}, ${Math.round(52 * tone)})`;
      ctx.fillRect(x - 6, y, 14, 14);
      ctx.fillStyle = 'rgba(38, 16, 10, 0.34)';
      ctx.fillRect(x - 6, y + 13, 14, 3);
    }
  }
  return finalizeTexture(c, maxAniso, true, 2, 2, true);
}

function createAsphaltRoadTexture(maxAniso: number, style: 'avenida' | 'calle' | 'bridge'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = style === 'calle' ? '#3d444d' : '#313740';
  ctx.fillRect(0, 0, 256, 512);

  // Fine mineral asphalt aggregate grain (bright quartz flecks + dark bitumen pores)
  for (let i = 0; i < 4200; i++) {
    const shade = 36 + Math.floor(hashSeed(i * 11.7) * 44);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(hashSeed(i * 2.3) * 256, hashSeed(i * 5.1) * 512, 2, 2);
  }
  // Subtle patched bitumen repair seams & fine thermal cracks
  ctx.strokeStyle = 'rgba(16, 20, 24, 0.55)';
  ctx.lineWidth = 1.6;
  for (let k = 0; k < 5; k++) {
    let cx = 28 + hashSeed(k * 13.7) * 200;
    let cy = hashSeed(k * 7.3) * 460;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (hashSeed(k * 19 + s * 3.1) - 0.5) * 34;
      cy += 14 + hashSeed(k * 11 + s * 5.7) * 22;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  // Realistic darkened rubber/oil tire wear lanes & gutter dirt along edges
  const tireGradL = ctx.createLinearGradient(34, 0, 98, 0);
  tireGradL.addColorStop(0, 'rgba(15, 19, 24, 0)');
  tireGradL.addColorStop(0.5, 'rgba(15, 19, 24, 0.30)');
  tireGradL.addColorStop(1, 'rgba(15, 19, 24, 0)');
  ctx.fillStyle = tireGradL;
  ctx.fillRect(34, 0, 64, 512);

  const tireGradR = ctx.createLinearGradient(158, 0, 222, 0);
  tireGradR.addColorStop(0, 'rgba(15, 19, 24, 0)');
  tireGradR.addColorStop(0.5, 'rgba(15, 19, 24, 0.30)');
  tireGradR.addColorStop(1, 'rgba(15, 19, 24, 0)');
  ctx.fillStyle = tireGradR;
  ctx.fillRect(158, 0, 64, 512);

  // Subtle shoulder sediment near curbs
  ctx.fillStyle = 'rgba(72, 66, 54, 0.18)';
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(242, 0, 14, 512);

  if (style === 'avenida' || style === 'bridge') {
    // Slightly rain-weathered thermoplastic double yellow center divider
    ctx.fillStyle = '#eab308';
    ctx.fillRect(121, 0, 5, 512);
    ctx.fillRect(130, 0, 5, 512);
    ctx.fillStyle = '#d8dee6';
    ctx.fillRect(13, 0, 5, 512);
    ctx.fillRect(238, 0, 5, 512);
  } else {
    ctx.fillStyle = '#e5ebf1';
    for (let y = 18; y < 512; y += 96) {
      ctx.fillRect(124, y, 7, 52);
    }
    ctx.fillStyle = 'rgba(216, 224, 232, 0.58)';
    ctx.fillRect(11, 0, 5, 512);
    ctx.fillRect(240, 0, 5, 512);
  }
  // Subtle micro-wear speckles breaking up perfectly flat paint stripes
  for (let w = 0; w < 220; w++) {
    ctx.fillStyle = 'rgba(42, 48, 56, 0.35)';
    ctx.fillRect(118 + hashSeed(w * 3.7) * 20, hashSeed(w * 8.9) * 512, 3, 3);
  }

  return finalizeTexture(c, maxAniso, true, 1, style === 'bridge' ? 2 : 1, true);
}

/**
 * Generates paired asphalt PBR tangent-space normal map + roughness map (smoother worn tire
 * tracks & organic standing-water puddle variations vs coarse asphalt aggregate shoulders).
 */
function createAsphaltPbrMaps(maxAniso: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [hCanv, hCtx] = makeCanvas(256, 256);
  const [rCanv, rCtx] = makeCanvas(256, 256);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, 256, 256);
  // Matte mineral aggregate asphalt default (~0.93 roughness when dry; wet reflections are driven dynamically by rain)
  rCtx.fillStyle = '#ededed';
  rCtx.fillRect(0, 0, 256, 256);

  // Fine stone aggregate height bumps
  for (let i = 0; i < 4500; i++) {
    const x = hashSeed(i * 3.1 + 1.2) * 256;
    const y = hashSeed(i * 7.7 + 4.3) * 256;
    const v = 74 + Math.floor(hashSeed(i * 5.9) * 116);
    hCtx.fillStyle = `rgb(${v},${v},${v})`;
    hCtx.fillRect(x, y, 2, 2);
  }
  // Very subtle matte tire wear track variation (never shiny puddles in dry weather)
  rCtx.fillStyle = 'rgba(205, 205, 205, 0.35)';
  rCtx.fillRect(44, 0, 44, 256);
  rCtx.fillRect(168, 0, 44, 256);

  const normal = createNormalMapFromHeightCanvas(hCanv, 1.7, maxAniso, 1, 2, true);
  releaseScratchCanvas(hCanv);
  const roughness = finalizeTexture(rCanv, maxAniso, false, 1, 2, true);
  return [normal, roughness];
}

function createSidewalkTileTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  // Authentic Santo Domingo terracotta-red & weathered grey adoquín sidewalk pavers
  ctx.fillStyle = '#9c786c';
  ctx.fillRect(0, 0, 256, 256);

  const brickW = 32;
  const brickH = 16;
  for (let row = 0; row < 16; row++) {
    const y = row * brickH;
    const offset = (row % 2) * (brickW / 2);
    for (let col = -1; col <= 8; col++) {
      const x = col * brickW + offset;
      const n = hashSeed(row * 29.1 + col * 13.7);
      const isGrey = n > 0.68;
      if (isGrey) {
        const g = 136 + Math.floor(n * 34);
        ctx.fillStyle = `rgb(${g + 4},${g},${g - 3})`;
      } else {
        const r = 148 + Math.floor(n * 36);
        const g = 104 + Math.floor(n * 24);
        const b = 92 + Math.floor(n * 20);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      }
      ctx.fillRect(x + 1.5, y + 1.5, brickW - 3, brickH - 3);
    }
  }

  // Subtle grime & rain dampness across mortar joints
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(35,32,28,0.12)' : 'rgba(220,210,200,0.08)';
    ctx.fillRect(hashSeed(i * 3.1) * 256, hashSeed(i * 9.3) * 256, 4, 3);
  }

  // Authentic Santo Domingo solid municipal yellow-painted concrete curb borders!
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(238, 0, 18, 256);
  // Weathered concrete edge wear along the yellow paint
  ctx.fillStyle = 'rgba(71, 64, 48, 0.28)';
  ctx.fillRect(16, 0, 4, 256);
  ctx.fillRect(236, 0, 4, 256);

  return finalizeTexture(c, maxAniso, true, 1, 1, true);
}

/**
 * Interlocking warm terracotta & beige adoquín pavers for Mirador Plaza del Artista & bridge walkways.
 */
function createTerracottaPaverTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b7466';
  ctx.fillRect(0, 0, 256, 256);

  const bw = 28;
  const bh = 14;
  for (let r = 0; r < 19; r++) {
    const y = r * bh;
    const off = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= 10; col++) {
      const x = col * bw + off;
      const s = hashSeed(r * 17.3 + col * 31.1);
      const red = Math.round(156 + s * 36);
      const grn = Math.round(118 + s * 28);
      const blu = Math.round(98 + s * 22);
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(x + 1.4, y + 1.4, bw - 2.8, bh - 2.8);
    }
  }
  // Decorative grey stone drainage band down one side matching 111 C. Río Pilatón photo
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(204, 0, 24, 256);
  ctx.strokeStyle = 'rgba(55, 65, 81, 0.35)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 24) {
    ctx.beginPath();
    ctx.moveTo(204, y);
    ctx.lineTo(228, y);
    ctx.stroke();
  }
  return finalizeTexture(c, maxAniso, true, 3, 2, true);
}

/**
 * Authentic "PLAZA DEL ARTISTA - Santo Domingo" billboard sign mounted on the cantilevered canopy.
 */
function createPlazaArtistaBannerTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 224);
  const bg = ctx.createLinearGradient(0, 0, 512, 224);
  bg.addColorStop(0, '#c7d2e8');
  bg.addColorStop(0.55, '#dfe6f2');
  bg.addColorStop(1, '#b8c4d9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 224);

  // Subtle decorative musical/artist silhouette art on right half
  ctx.fillStyle = 'rgba(71, 85, 105, 0.18)';
  ctx.beginPath();
  ctx.arc(386, 108, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.arc(374, 96, 46, 0, Math.PI * 2);
  ctx.fill();

  // Crisp header text
  ctx.fillStyle = '#1e293b';
  ctx.font = '900 44px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('PLAZA DEL', 28, 26);
  ctx.fillText('ARTISTA', 28, 72);

  ctx.fillStyle = '#334155';
  ctx.font = 'italic 600 22px Georgia, serif';
  ctx.fillText('Mirador Río Pove', 30, 128);

  // Santo Domingo municipal dark footer badge with colorful accent bars
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 174, 512, 50);
  const colors = ['#ef4444', '#facc15', '#22c55e', '#0ea5e9', '#a855f7'];
  for (let i = 0; i < colors.length; i++) {
    ctx.fillStyle = colors[i];
    ctx.fillRect(i * 104, 168, 104, 8);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px Inter, Arial, sans-serif';
  ctx.fillText('Santo Domingo', 30, 187);

  return finalizeTexture(c, maxAniso, true, 1, 1, false, false);
}

/**
 * Vibrant civic mural painted across the stepped concrete retaining walls & stairs of Parque Lineal Río Pove
 * (exact color energy of the Street View murals along Av. Galápagos & below Plaza del Artista).
 */
function createMuralParqueLinealTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  // Sky-cyan to violet tropical gradient base
  const bg = ctx.createLinearGradient(0, 0, 1024, 0);
  bg.addColorStop(0, '#4c1d95');
  bg.addColorStop(0.22, '#0284c7');
  bg.addColorStop(0.45, '#15803d');
  bg.addColorStop(0.68, '#0ea5e9');
  bg.addColorStop(0.86, '#7c3aed');
  bg.addColorStop(1, '#be185d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // Flowing multi-colored Tsáchila heritage ribbons & swirling organic waves
  const waveColors = ['#facc15', '#ec4899', '#22c55e', '#f97316', '#38bdf8', '#ef4444'];
  for (let w = 0; w < waveColors.length; w++) {
    ctx.strokeStyle = waveColors[w];
    ctx.lineWidth = 14 + (w % 3) * 6;
    ctx.beginPath();
    for (let x = 0; x <= 1024; x += 32) {
      const y = 132 + Math.sin(x * 0.012 + w * 1.1) * 64 + Math.cos(x * 0.025 - w) * 24;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Stylized warm ochre/coral portraits, tropical leaves & floral medallions seen on the retaining wall
  const medallions: Array<[number, number, number, string, string]> = [
    [140, 118, 66, '#f97316', '#fde047'],
    [355, 134, 72, '#ec4899', '#fef08a'],
    [590, 112, 76, '#f59e0b', '#fb7185'],
    [825, 128, 68, '#22c55e', '#38bdf8'],
  ];
  for (const [cx, cy, rad, colA, colB] of medallions) {
    ctx.fillStyle = colA;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colB;
    ctx.beginPath();
    ctx.arc(cx - 10, cy - 8, rad * 0.56, 0, Math.PI * 2);
    ctx.fill();
    // Expressive dark mural outlines
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Lush painted green foliage along lower edge & concrete rain-weathering patina
  ctx.fillStyle = '#166534';
  for (let x = 0; x < 1024; x += 48) {
    ctx.beginPath();
    ctx.arc(x + 24, 246, 36 + hashSeed(x) * 18, Math.PI, 0);
    ctx.fill();
  }
  const dirt = ctx.createLinearGradient(0, 210, 0, 256);
  dirt.addColorStop(0, 'rgba(30, 28, 22, 0)');
  dirt.addColorStop(1, 'rgba(30, 28, 22, 0.45)');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, 210, 1024, 46);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Iconic colorful diagonal-striped geometric mural painted along the steep south embankment of Av. Galápagos
 * (matching image_0c8c96c6.png left-side sloped concrete wall!).
 */
function createMuralTaludGalapagosTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#52525b';
  ctx.fillRect(0, 0, 512, 256);

  const stripes = [
    '#0f766e',
    '#b91c1c',
    '#eab308',
    '#1d4ed8',
    '#be185d',
    '#15803d',
    '#ea580c',
    '#4338ca',
  ];
  const sw = 42;
  ctx.save();
  ctx.translate(-90, 0);
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = stripes[i % stripes.length];
    ctx.beginPath();
    ctx.moveTo(i * sw, 0);
    ctx.lineTo((i + 1) * sw, 0);
    ctx.lineTo((i + 1) * sw + 130, 256);
    ctx.lineTo(i * sw + 130, 256);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Horizontal masonry courses & humid moss/rain weathering so it looks painted on real concrete embankment
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 18; y < 256; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  const topGrass = ctx.createLinearGradient(0, 0, 0, 48);
  topGrass.addColorStop(0, 'rgba(46, 72, 34, 0.72)');
  topGrass.addColorStop(1, 'rgba(46, 72, 34, 0)');
  ctx.fillStyle = topGrass;
  ctx.fillRect(0, 0, 512, 48);

  return finalizeTexture(c, maxAniso, true, 2, 1, true);
}

/**
 * Farmacias Fybeca (Av. de los Tsáchilas & Av. Quito) deep navy blue corner building matching Street View photo.
 */
function createFybecaFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Upper Santo Domingo warm concrete stories with wrought-iron balcony grilles
  ctx.fillStyle = '#d6cfc4';
  ctx.fillRect(0, 0, 512, 240);
  for (let row = 0; row < 2; row++) {
    const y = 20 + row * 102;
    ctx.fillStyle = '#334155';
    ctx.fillRect(24, y, 464, 72);
    ctx.fillStyle = '#64748b';
    for (let x = 28; x < 484; x += 22) {
      ctx.fillRect(x, y + 36, 3, 36);
    }
    ctx.fillStyle = '#475569';
    ctx.fillRect(22, y + 34, 468, 5);
  }

  // Deep royal/navy blue Fybeca fascia & ground-floor corner wrap
  ctx.fillStyle = '#17387a';
  ctx.fillRect(0, 238, 512, 274);
  // Purple/blue upper dental clinic accent stripe ("Any Dent" band seen in photo)
  ctx.fillStyle = '#2e2b7a';
  ctx.fillRect(0, 238, 512, 54);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'italic 700 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CENTRO ODONTOLÓGICO', 256, 266);

  // Iconic bold white/red "FARMACIAS Fybeca" sign panel
  ctx.fillStyle = '#112a63';
  ctx.fillRect(18, 298, 476, 72);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(18, 362, 476, 10);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 54px Inter, Arial, sans-serif';
  ctx.fillText('Fybeca', 256, 336);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 13px Arial, sans-serif';
  ctx.fillText('FARMACIAS', 256, 306);

  // Bright glass pharmacy display windows & corner glass entry door
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(26, 384, 178, 122);
  ctx.fillRect(308, 384, 178, 122);
  ctx.fillStyle = '#38bdf8';
  ctx.globalAlpha = 0.22;
  ctx.fillRect(32, 390, 166, 110);
  ctx.fillRect(314, 390, 166, 110);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(218, 392, 76, 118);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(218, 392, 76, 118);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Digital Photo Express / Konica royal-blue corner commercial building on Av. de los Tsáchilas & C. Dominicos.
 */
function createDigitalPhotoFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 384);
  // Crisp off-white concrete upper shell with vibrant royal blue Konica fascia bands
  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, 512, 384);

  // Top bold royal-blue fascia band
  ctx.fillStyle = '#1d32a8';
  ctx.fillRect(0, 0, 512, 92);
  // Konica rainbow-arc emblem
  const arcCols = ['#ef4444', '#facc15', '#22c55e', '#38bdf8'];
  for (let i = 0; i < arcCols.length; i++) {
    ctx.strokeStyle = arcCols[i];
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(88, 62, 34 - i * 6, Math.PI, 0);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Digital', 142, 30);
  ctx.font = '800 34px Arial, Helvetica, sans-serif';
  ctx.fillText('Photo Express', 142, 64);

  // 2nd floor dark tinted windows framed in royal blue
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(28, 108, 210, 96);
  ctx.fillRect(274, 108, 210, 96);
  ctx.strokeStyle = '#1d32a8';
  ctx.lineWidth = 8;
  ctx.strokeRect(28, 108, 210, 96);
  ctx.strokeRect(274, 108, 210, 96);

  // Mid-floor royal-blue sign band
  ctx.fillStyle = '#1d32a8';
  ctx.fillRect(0, 218, 512, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Konica · Digital Photo Express', 256, 246);

  // Ground-floor bright blue columns + glass shopfront
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 272, 512, 112);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(36, 286, 134, 98);
  ctx.fillRect(194, 286, 124, 98);
  ctx.fillRect(342, 286, 134, 98);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Comandato & Moto Power vibrant Av. Quito commercial block (vivid green/blue + orange retail bays).
 */
function createComandatoFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Left half: Comandato vibrant green & blue commercial facade
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 270, 512);
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 240, 270, 82);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('COMANDATO', 135, 282);
  // Upper dark glass panes
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(20, 38, 230, 82);
  ctx.fillRect(20, 140, 230, 82);
  // Open retail ground floor
  ctx.fillStyle = '#111827';
  ctx.fillRect(20, 342, 230, 166);
  ctx.fillStyle = 'rgba(254, 240, 138, 0.25)';
  ctx.fillRect(26, 350, 218, 96);

  // Right half: Moto Power vivid orange showroom facade
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(270, 0, 242, 512);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(270, 236, 242, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px Inter, Arial, sans-serif';
  ctx.fillText('MOTO POWER', 391, 274);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(290, 42, 202, 82);
  ctx.fillRect(290, 140, 202, 80);
  ctx.fillStyle = '#111827';
  ctx.fillRect(290, 336, 202, 172);
  ctx.fillStyle = 'rgba(255, 237, 213, 0.22)';
  ctx.fillRect(296, 344, 190, 94);

  return finalizeTexture(c, maxAniso, true);
}

function createZebraCrosswalkTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = '#f8fafc';
  for (let x = 14; x < 246; x += 38) {
    ctx.fillRect(x, 14, 22, 100);
  }
  return finalizeTexture(c, maxAniso, true);
}

function createPlazaPaverTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#c8c9c7';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle light-grey concrete plaza stone grain matching Parque Zaracay photo
  for (let i = 0; i < 1600; i++) {
    const shade = 186 + Math.floor(hashSeed(i * 5.7) * 30);
    ctx.fillStyle = `rgb(${shade},${shade},${shade - 2})`;
    ctx.fillRect(hashSeed(i * 2.1) * 512, hashSeed(i * 8.9) * 512, 4, 4);
  }

  // Subtle square tile joint lines
  ctx.strokeStyle = 'rgba(115, 118, 120, 0.22)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 32) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  return finalizeTexture(c, maxAniso, true, 2, 2, true);
}

function createBusLiveryTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 82, 256, 46);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 72, 256, 10);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 66, 256, 6);

  for (let i = 0; i < 6; i++) {
    const wx = 12 + i * 39;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(wx, 18, 33, 42);
    ctx.fillStyle = '#475569';
    ctx.fillRect(wx + 3, 21, 27, 16);
  }
  return finalizeTexture(c, maxAniso, true);
}

/**
 * Generates 4 distinct crisp NPC facial textures mapped onto SphereGeometry (face centered at u=0.5,
 * rotated -PI/2 around Y on the mesh so eyes, brows, nose & smile face +Z forward!).
 */
function createNpcFaceTextures(maxAniso: number): THREE.CanvasTexture[] {
  const presets = [
    { skin: '#e6b894', cheek: '#d98f76', hair: '#1c1917', lips: '#a95550', mustache: false, glasses: false },
    { skin: '#cf956c', cheek: '#b87656', hair: '#181412', lips: '#8f473e', mustache: true, glasses: false },
    { skin: '#ecc6a4', cheek: '#df9988', hair: '#3b2416', lips: '#b85458', mustache: false, glasses: false },
    { skin: '#be835a', cheek: '#a66948', hair: '#111827', lips: '#824039', mustache: false, glasses: true },
  ];

  return presets.map((p) => {
    const [c, ctx] = makeCanvas(256, 256);

    // Base skin tone across entire head
    ctx.fillStyle = p.skin;
    ctx.fillRect(0, 0, 256, 256);

    // Hair coverage on top & back of sphere (so zero bald gaps behind 3D hair cap)
    ctx.fillStyle = p.hair;
    ctx.fillRect(0, 0, 256, 86);
    ctx.fillRect(0, 0, 68, 178);
    ctx.fillRect(188, 0, 68, 178);

    // Rounded hairline curve across forehead
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.ellipse(128, 118, 62, 52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft sideburns framing cheeks
    ctx.fillStyle = p.hair;
    ctx.fillRect(66, 92, 10, 42);
    ctx.fillRect(180, 92, 10, 42);

    // Subtle warm cheek blush
    ctx.fillStyle = p.cheek;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(98, 146, 12, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(158, 146, 12, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Eyebrows
    ctx.strokeStyle = p.hair;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(96, 108);
    ctx.quadraticCurveTo(108, 103, 120, 108);
    ctx.moveTo(136, 108);
    ctx.quadraticCurveTo(148, 103, 160, 108);
    ctx.stroke();

    // Eyes (white sclera + dark brown iris + pupil + bright specular catchlight + upper eyelid)
    for (const ex of [108, 148]) {
      // Sclera
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, 122, 10.5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Iris
      ctx.fillStyle = '#3b2314';
      ctx.beginPath();
      ctx.arc(ex, 122, 5.2, 0, Math.PI * 2);
      ctx.fill();
      // Pupil
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(ex, 122, 2.8, 0, Math.PI * 2);
      ctx.fill();
      // Catchlight glint
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 1.8, 120, 1.5, 0, Math.PI * 2);
      ctx.fill();
      // Upper lash line
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(ex, 121.5, 11, 6.5, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }

    // Optional stylish frames
    if (p.glasses) {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.strokeRect(94, 113, 28, 18);
      ctx.strokeRect(134, 113, 28, 18);
      ctx.beginPath();
      ctx.moveTo(122, 121);
      ctx.lineTo(134, 121);
      ctx.stroke();
    }

    // Subtle shaded nose bridge & nostrils
    ctx.strokeStyle = 'rgba(90, 52, 32, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(128, 122);
    ctx.lineTo(126, 140);
    ctx.quadraticCurveTo(128, 143, 132, 140);
    ctx.stroke();

    // Optional neat mustache
    if (p.mustache) {
      ctx.fillStyle = p.hair;
      ctx.beginPath();
      ctx.moveTo(111, 151);
      ctx.quadraticCurveTo(128, 144, 145, 151);
      ctx.quadraticCurveTo(128, 154, 111, 151);
      ctx.fill();
    }

    // Warm friendly lips / smile
    ctx.strokeStyle = p.lips;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(114, 159);
    ctx.quadraticCurveTo(128, 168, 142, 159);
    ctx.stroke();

    // Subtle white teeth hint inside smile
    ctx.fillStyle = '#fffaf5';
    ctx.beginPath();
    ctx.ellipse(128, 161, 7, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    return finalizeTexture(c, maxAniso, true);
  });
}

function createSunGlowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  // Soft layered atmospheric Mie solar corona + warm golden lens flare rays
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255, 254, 240, 1)');
  grad.addColorStop(0.14, 'rgba(255, 247, 200, 0.95)');
  grad.addColorStop(0.32, 'rgba(254, 230, 138, 0.58)');
  grad.addColorStop(0.62, 'rgba(253, 214, 110, 0.18)');
  grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate sunbeam starburst rays
  ctx.save();
  ctx.translate(128, 128);
  for (let i = 0; i < 12; i++) {
    ctx.rotate((Math.PI * 2) / 12);
    const rayGrad = ctx.createLinearGradient(0, 0, 118, 0);
    rayGrad.addColorStop(0, 'rgba(255, 252, 225, 0.32)');
    rayGrad.addColorStop(0.6, 'rgba(254, 240, 168, 0.08)');
    rayGrad.addColorStop(1, 'rgba(254, 240, 168, 0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(118, 0);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Soft, organic, volumetric cumulus cloud billboard texture with bright sunlit top rim,
 * soft feathered edges, and subtle shaded underbelly (replaces solid sphere clouds!).
 */
function createCloudPuffSoftTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  // Layered soft billowing lobes forming an authentic fluffy tropical cumulus puff
  const lobes: Array<[number, number, number, number, string, string]> = [
    [128, 146, 94, 0.45, 'rgba(205, 218, 232, 0.68)', 'rgba(180, 196, 214, 0)'],
    [82, 134, 68, 0.65, 'rgba(232, 240, 248, 0.85)', 'rgba(220, 230, 242, 0)'],
    [174, 136, 70, 0.65, 'rgba(232, 240, 248, 0.85)', 'rgba(220, 230, 242, 0)'],
    [126, 108, 76, 0.85, 'rgba(255, 255, 255, 0.96)', 'rgba(245, 250, 255, 0)'],
    [98, 102, 56, 0.78, 'rgba(255, 255, 255, 0.92)', 'rgba(248, 250, 255, 0)'],
    [156, 106, 58, 0.78, 'rgba(255, 255, 255, 0.92)', 'rgba(248, 250, 255, 0)'],
    [128, 86, 48, 0.7, 'rgba(255, 254, 248, 0.95)', 'rgba(255, 254, 248, 0)'],
  ];

  for (const [cx, cy, r, alpha, inner, outer] of lobes) {
    ctx.globalAlpha = alpha;
    const g = ctx.createRadialGradient(cx, cy - r * 0.14, r * 0.1, cx, cy, r);
    g.addColorStop(0, inner);
    g.addColorStop(0.58, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return releaseCanvasAfterGpuUpload(tex);
}

function createValleyGroundTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Deep Chocó-Andino humid tropical forest base
  ctx.fillStyle = '#2d4728';
  ctx.fillRect(0, 0, 512, 512);

  // Layered organic mossy soil & shadowed canopy depressions
  for (let i = 0; i < 620; i++) {
    const x = hashSeed(i * 3.3 + 1.1) * 512;
    const y = hashSeed(i * 7.1 + 2.2) * 512;
    const r = 8 + hashSeed(i * 5.9 + 3.3) * 24;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(22, 42, 20, 0.42)'
        : i % 3 === 0
          ? 'rgba(62, 96, 46, 0.34)'
          : 'rgba(84, 118, 56, 0.25)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunlit tree-crown foliage clusters & subtle hillside texture grain
  for (let i = 0; i < 480; i++) {
    const x = hashSeed(i * 11.7 + 4.4) * 512;
    const y = hashSeed(i * 13.3 + 5.5) * 512;
    const r = 3 + hashSeed(i * 17.1 + 6.6) * 8;
    ctx.fillStyle =
      i % 9 === 0
        ? 'rgba(132, 158, 72, 0.32)'
        : i % 4 === 0
          ? 'rgba(34, 68, 32, 0.4)'
          : 'rgba(96, 134, 64, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, maxAniso, true, 16, 14, true);
}

/**
 * Authentic Santo Domingo urban transit bus side livery: CIA. EJECUTRANS S.A. (units #58 / #84)
 * Matching attached photos: metallic silver-grey hull, bold sweeping vibrant orange (#f24c1e)
 * lower wave, deep navy blue (#1a2d6d) sweeping curve, tinted window band with silhouettes,
 * "ENTRADA" & "SALIDA" doors, "CIA. EJECUTRANS" lettering, and tricolor rear corner stripe.
 */
function createBusEjecutransSideTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);

  // Metallic silver-grey body base
  const bodyGrad = ctx.createLinearGradient(0, 0, 0, 256);
  bodyGrad.addColorStop(0, '#eef2f6');
  bodyGrad.addColorStop(0.5, '#cfd6df');
  bodyGrad.addColorStop(1, '#adb7c4');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, 512, 256);

  // Crisp white upper roof edge & Ecuador/SD tricolor rear stripe (left = rear, right = front)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 26);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(10, 14, 34, 14);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(44, 14, 34, 14);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(78, 14, 34, 14);

  // Bold sweeping vibrant orange lower wave across rear & middle body
  ctx.fillStyle = '#f24c1e';
  ctx.beginPath();
  ctx.moveTo(0, 142);
  ctx.quadraticCurveTo(135, 138, 224, 198);
  ctx.quadraticCurveTo(310, 242, 412, 212);
  ctx.lineTo(412, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  // Deep navy blue (#1a2d6d) sweeping curve soaring from mid-body toward front door
  ctx.fillStyle = '#1a2d6d';
  ctx.beginPath();
  ctx.moveTo(156, 142);
  ctx.quadraticCurveTo(265, 148, 434, 174);
  ctx.lineTo(434, 214);
  ctx.quadraticCurveTo(322, 188, 268, 232);
  ctx.quadraticCurveTo(212, 198, 156, 142);
  ctx.closePath();
  ctx.fill();

  // Dynamic silver-white swoop accent slicing through the navy & orange wave
  ctx.fillStyle = '#d8dee8';
  ctx.beginPath();
  ctx.moveTo(186, 152);
  ctx.quadraticCurveTo(254, 194, 304, 214);
  ctx.quadraticCurveTo(260, 238, 218, 216);
  ctx.closePath();
  ctx.fill();

  // Narrow orange upper pinstripe along window beltline
  ctx.fillStyle = '#f24c1e';
  ctx.fillRect(0, 134, 464, 7);

  // Continuous dark tinted panoramic passenger window ribbon
  const winGrad = ctx.createLinearGradient(0, 28, 0, 132);
  winGrad.addColorStop(0, '#090d14');
  winGrad.addColorStop(0.45, '#1e293b');
  winGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = winGrad;
  ctx.fillRect(8, 30, 496, 102);

  // Subtle seated passenger silhouettes & bright sky glare reflections inside windows
  for (let w = 0; w < 8; w++) {
    const wx = 18 + w * 60;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.fillRect(wx + 4, 36, 48, 26);
    if (w > 0 && w < 7) {
      ctx.fillStyle = w % 2 === 0 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(248, 250, 252, 0.2)';
      ctx.beginPath();
      ctx.arc(wx + 24, 92, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(wx + 13, 102, 22, 24);
    }
    // Vertical black window mullions
    ctx.fillStyle = '#090d14';
    ctx.fillRect(wx - 4, 30, 5, 102);
  }

  // Front "ENTRADA" & Rear "SALIDA" folding transit doors + glowing red header decals
  ctx.fillStyle = '#111827';
  ctx.fillRect(452, 34, 48, 206);
  ctx.fillRect(68, 38, 48, 198);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 3;
  ctx.strokeRect(454, 54, 44, 182);
  ctx.strokeRect(70, 56, 44, 176);

  ctx.fillStyle = '#f97316';
  ctx.font = '900 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENTRADA', 476, 46);
  ctx.fillText('SALIDA', 92, 50);

  // Crisp "CIA. EJECUTRANS" lettering + unit number "58" in orange/white on navy band
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 22px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CIA. EJECUTRANS', 240, 180);
  ctx.fillStyle = '#f97316';
  ctx.font = '900 18px Arial, sans-serif';
  ctx.fillText('58', 422, 180);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 10px Arial, sans-serif';
  ctx.fillText('SANTO DOMINGO', 244, 196);

  // Dark semicircular wheel-arch cutouts
  ctx.fillStyle = '#18181b';
  for (const wx of [146, 396]) {
    ctx.beginPath();
    ctx.arc(wx, 256, 36, Math.PI, 0);
    ctx.fill();
  }

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Authentic front facade of CIA. EJECUTRANS S.A. Hino 500 Santo Domingo urban bus:
 * Blue/orange windshield brow ("CIA. EJECUTRANS S.A."), route placard ("16 SHOPPING / CENTRO PARQUE"),
 * twin wipers, silver nose with blue/orange curved smile, chrome Hino emblem, and LED headlights.
 */
function createBusEjecutransFrontTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);

  // Metallic silver nose body
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#eef2f6');
  grad.addColorStop(0.55, '#cbd5e1');
  grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Sleek dark upper roof brow + orange accent line
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillStyle = '#f24c1e';
  ctx.fillRect(10, 20, 236, 6);

  // Large wraparound dark tinted front windshield
  const wGrad = ctx.createLinearGradient(0, 32, 0, 152);
  wGrad.addColorStop(0, '#10203a');
  wGrad.addColorStop(0.45, '#1e334d');
  wGrad.addColorStop(1, '#0b1322');
  ctx.fillStyle = wGrad;
  ctx.beginPath();
  ctx.roundRect(14, 32, 228, 122, 10);
  ctx.fill();

  // Blue top windshield banner: "CIA. EJECUTRANS S.A." in bold orange/white
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(18, 34, 220, 22);
  ctx.fillStyle = '#f97316';
  ctx.font = '900 15px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CIA. EJECUTRANS S.A.', 128, 46);

  // Authentic white route placard behind windshield ("16 SHOPPING / CENTRO PARQUE")
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fillRect(42, 114, 114, 34);
  ctx.fillStyle = '#dc2626';
  ctx.font = '900 13px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('16', 46, 125);
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 9px Arial, sans-serif';
  ctx.fillText('SHOPPING', 66, 124);
  ctx.fillText('CENTRO PARQUE', 46, 136);
  ctx.fillText('AV. 29 MAYO', 46, 145);

  // Twin windshield wipers
  ctx.strokeStyle = '#090d14';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(108, 156);
  ctx.lineTo(132, 92);
  ctx.moveTo(164, 156);
  ctx.lineTo(148, 92);
  ctx.stroke();

  // Iconic Hino 500 curved navy-blue & vibrant orange nose smile graphics
  ctx.fillStyle = '#1a2d6d';
  ctx.beginPath();
  ctx.moveTo(16, 162);
  ctx.quadraticCurveTo(128, 186, 240, 162);
  ctx.lineTo(222, 194);
  ctx.quadraticCurveTo(128, 212, 34, 194);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f24c1e';
  ctx.beginPath();
  ctx.moveTo(122, 192);
  ctx.quadraticCurveTo(192, 190, 244, 166);
  ctx.lineTo(234, 192);
  ctx.quadraticCurveTo(186, 210, 122, 206);
  ctx.closePath();
  ctx.fill();

  // Chrome Hino H-emblem centered on nose
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(128, 190, 16, 11, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(118, 187, 20, 4);

  // Swept bright LED headlights + lower chrome intake grille + license plate
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.moveTo(12, 196);
  ctx.lineTo(66, 210);
  ctx.lineTo(54, 224);
  ctx.lineTo(10, 214);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(244, 196);
  ctx.lineTo(190, 210);
  ctx.lineTo(202, 224);
  ctx.lineTo(246, 214);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(78, 214, 100, 22);
  ctx.fillStyle = '#cbd5e1';
  for (let gy = 218; gy <= 230; gy += 6) {
    ctx.fillRect(82, gy, 92, 2);
  }
  // Ecuadorian plate "PUE-152"
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(98, 239, 60, 14);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(98, 239, 60, 4);
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 9px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PUE-152', 128, 249);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * White roof texture for Ejecutrans bus with authentic "PUE-152" roof identification code & panel seams.
 */
function createBusEjecutransRoofTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle roof metal panel seams
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  ctx.lineWidth = 3;
  for (let y = 48; y < 512; y += 72) {
    ctx.beginPath();
    ctx.moveTo(12, y);
    ctx.lineTo(244, y);
    ctx.stroke();
  }
  // Silver front aerodynamic brow & emergency roof hatch
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 46);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.strokeRect(72, 344, 112, 84);

  // Authentic roof registration code "PUE-152" visible from elevated / panoramic views!
  ctx.save();
  ctx.translate(128, 228);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#334155';
  ctx.font = '800 44px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PUE-152', 0, 0);
  ctx.restore();

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Authentic interprovincial coach side livery: FLOTA IMBABURA (Disco 34 · IAA-2586),
 * matching the real Santo Domingo Redondel Sueño de Bolívar sinkhole photos:
 * pearl-white body, double-tier panoramic dark windows, sweeping crimson-red flame/wing graphic,
 * royal-blue diagonal rear stripe, and "Flota Imbabura" side script.
 */
function createBusFlotaImbaburaSideTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);

  // Clean pearl-white interprovincial coach hull
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle lower metallic grey shadow & royal-blue bottom skirt stripe
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 214, 512, 42);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 232, 512, 16);

  // Upper panoramic dark tinted passenger windows (double-row interprovincial coach look)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(18, 28, 434, 74);
  // Subtle sky reflection gradient on upper tinted glass
  const glassGrad = ctx.createLinearGradient(0, 28, 0, 102);
  glassGrad.addColorStop(0, 'rgba(148, 163, 184, 0.32)');
  glassGrad.addColorStop(0.55, 'rgba(30, 41, 59, 0.12)');
  glassGrad.addColorStop(1, 'rgba(15, 23, 42, 0.45)');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(18, 28, 434, 74);

  // Window pillars + subtle seated passenger silhouettes
  ctx.fillStyle = '#1e293b';
  for (let x = 22; x < 448; x += 48) {
    ctx.fillRect(x, 28, 5, 74);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.18)';
    ctx.beginPath();
    ctx.arc(x + 24, 62, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
  }

  // Lower deck / luggage bay smoked window band
  ctx.fillStyle = '#111827';
  ctx.fillRect(72, 144, 246, 48);
  for (let x = 114; x < 316; x += 44) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, 144, 4, 48);
  }

  // Iconic sweeping ROYAL-BLUE diagonal rear tail band (Photo 1 & 2)
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.moveTo(418, 10);
  ctx.lineTo(512, 10);
  ctx.lineTo(512, 248);
  ctx.lineTo(354, 248);
  ctx.closePath();
  ctx.fill();

  // Inner lighter cobalt highlight inside rear tail band
  ctx.fillStyle = '#2563eb';
  ctx.beginPath();
  ctx.moveTo(446, 10);
  ctx.lineTo(486, 10);
  ctx.lineTo(426, 248);
  ctx.lineTo(388, 248);
  ctx.closePath();
  ctx.fill();

  // Iconic CRIMSON-RED flame / wing graphic curving up from lower chassis across windows (Photos 1, 2, 3)
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  ctx.moveTo(290, 236);
  ctx.quadraticCurveTo(368, 178, 396, 108);
  ctx.quadraticCurveTo(426, 46, 444, 16);
  ctx.lineTo(462, 28);
  ctx.quadraticCurveTo(432, 114, 390, 176);
  ctx.quadraticCurveTo(352, 224, 326, 242);
  ctx.closePath();
  ctx.fill();

  // Secondary red flame tongues matching the authentic Flota Imbabura motif
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(318, 168);
  ctx.quadraticCurveTo(348, 116, 378, 56);
  ctx.lineTo(392, 68);
  ctx.quadraticCurveTo(372, 122, 354, 168);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(344, 198);
  ctx.quadraticCurveTo(388, 148, 422, 72);
  ctx.lineTo(434, 86);
  ctx.quadraticCurveTo(396, 158, 366, 206);
  ctx.closePath();
  ctx.fill();

  // Crisp white mid-deck stripe with bold italic "Flota Imbabura" typography
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(48, 106, 290, 34);
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'italic 800 25px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Flota Imbabura', 60, 124);

  // Subtle disco badge near front boarding door
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(14, 128, 32, 92);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 14px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('34', 30, 154);

  // Wheel arch cutouts
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.arc(102, 248, 32, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(388, 248, 32, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(446, 248, 28, Math.PI, 0);
  ctx.fill();

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Authentic front mask of Flota Imbabura (Disco 34 · IAA-2586):
 * dark panoramic windshield, bold white "FLOTA IMBABURA" header, disco "34",
 * Ecuadorian accent stripe, and modern LED quad headlamps.
 */
function createBusFlotaImbaburaFrontTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);

  // Dark glossy front fiberglass fascia & pearl-white outer pillars
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#0b1120';
  ctx.fillRect(14, 12, 228, 194);

  // Tiny Ecuadorian / Imbabura accent stripe at upper brow
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(88, 14, 28, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(116, 14, 24, 6);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(140, 14, 28, 6);

  // Header signage "FLOTA IMBABURA" + Disco "34" (Photo 3 & 4)
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 13px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FLOTA', 128, 34);
  ctx.font = '900 22px Arial, Helvetica, sans-serif';
  ctx.fillText('IMBABURA', 128, 56);

  // Upper & lower panoramic windshields with subtle reflection
  const windGrad = ctx.createLinearGradient(0, 70, 0, 178);
  windGrad.addColorStop(0, '#1e293b');
  windGrad.addColorStop(0.45, '#0f172a');
  windGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = windGrad;
  ctx.fillRect(22, 72, 212, 102);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(22, 114);
  ctx.lineTo(234, 114);
  ctx.stroke();

  // Disco "34" right beneath the windshield
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 24px Arial, Helvetica, sans-serif';
  ctx.fillText('34', 128, 192);

  // Lower white bumper with dark intake grille, quad LED headlamps & license plate IAA-2586
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 206, 256, 50);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(72, 214, 112, 22);

  // Quad bright white LED headlamps
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(16, 214, 44, 18);
  ctx.fillRect(196, 214, 44, 18);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(16, 234, 24, 8);
  ctx.fillRect(216, 234, 24, 8);

  // Plate "IAA-2586"
  ctx.fillStyle = '#facc15';
  ctx.fillRect(94, 238, 68, 14);
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 10px monospace';
  ctx.fillText('IAA-2586', 128, 246);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Authentic pearl-white coach roof of Flota Imbabura with bold "IAA 2586" roof plate
 * and black front/rear AC & emergency escape hatches (Photos 2, 3, 4).
 */
function createBusFlotaImbaburaRoofTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle roof panel seams
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
  ctx.lineWidth = 3;
  for (let y = 52; y < 512; y += 74) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(242, y);
    ctx.stroke();
  }

  // Rear blue/red roofline wrap edge
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 476, 256, 36);

  // Front dark AC / ventilation pod (clearly visible in overhead Photo 4!)
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(92, 66, 72, 92);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(102, 76, 52, 40);

  // Rear black emergency escape hatch
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(88, 384, 80, 62);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(96, 392, 64, 46);

  // Bold unmistakable roof registration "IAA 2586" (Photos 2, 3 & 4!)
  ctx.save();
  ctx.translate(128, 266);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#1e293b';
  ctx.font = '900 46px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IAA 2586', 0, 0);
  ctx.restore();

  return finalizeTexture(c, maxAniso, true);
}

/**
 * High-detail 512x512 alpha-cutout Chocó-Andino tropical foliage branch & leaf cluster texture.
 * Renders 195 layered, individually veined glossy emerald & sunlit lime tropical leaves with
 * crisp midribs, pinnate lateral venation, deep shaded interior foliage, and dew highlights
 * matching Santo Domingo's Sendero Ecológico del Río Pove riparian monte.
 */
function createFoliageCanopyAlphaTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const half = size * 0.5;
  const [c, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  // Organic dark woody twigs anchoring the branch cluster
  ctx.strokeStyle = '#332418';
  ctx.lineCap = 'round';
  for (let b = 0; b < 9; b++) {
    const a = (b / 9) * Math.PI * 2 + 0.24;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(half, half + 8);
    ctx.quadraticCurveTo(
      half + Math.cos(a + 0.24) * 86,
      half + 8 + Math.sin(a + 0.24) * 86,
      half + Math.cos(a) * 184,
      half + 8 + Math.sin(a) * 184,
    );
    ctx.stroke();
  }

  // Rich Santo Domingo tropical emerald -> vibrant sunlit lime-green palette
  const leafPalette = [
    { base: '#0a2612', lit: '#154420', vein: 'rgba(130, 198, 96, 0.26)' },
    { base: '#0f3819', lit: '#1d5b28', vein: 'rgba(148, 214, 104, 0.30)' },
    { base: '#154d20', lit: '#257530', vein: 'rgba(166, 228, 114, 0.34)' },
    { base: '#1d6527', lit: '#328f39', vein: 'rgba(182, 238, 124, 0.38)' },
    { base: '#277c2d', lit: '#44aa43', vein: 'rgba(196, 244, 134, 0.42)' },
    { base: '#379434', lit: '#5ec24c', vein: 'rgba(212, 250, 148, 0.46)' },
    { base: '#4ea93b', lit: '#82d656', vein: 'rgba(226, 255, 166, 0.50)' },
  ];

  // Draw 196 overlapping veined tropical leaflets from deep interior core outward to sunlit outer tips
  const leaves: Array<{
    lx: number;
    ly: number;
    len: number;
    wid: number;
    rot: number;
    depthFrac: number;
    seed: number;
  }> = [];

  for (let i = 0; i < 196; i++) {
    const radial = Math.sqrt(hashSeed(i * 4.7 + 0.2)) * 204;
    const angle = hashSeed(i * 9.3 + 1.4) * Math.PI * 2;
    const lx = half + Math.cos(angle) * radial;
    const ly = half + Math.sin(angle) * radial;
    const len = 32 + hashSeed(i * 6.1 + 2.7) * 44;
    const wid = 13 + hashSeed(i * 8.9 + 3.1) * 16;
    const rot = angle + (hashSeed(i * 11.3) - 0.5) * 1.15;
    const depthFrac = Math.min(1, Math.max(0, radial / 210 + (half - ly) / 560 + 0.08));
    leaves.push({ lx, ly, len, wid, rot, depthFrac, seed: i });
  }

  // Paint darker inner shadow leaves first, bright sunlit veined leaves on top
  leaves.sort((a, b) => a.depthFrac - b.depthFrac);

  for (const lf of leaves) {
    const colIdx = Math.min(
      leafPalette.length - 1,
      Math.max(0, Math.floor(lf.depthFrac * (leafPalette.length - 1) + hashSeed(lf.seed * 3.1) * 1.1)),
    );
    const pal = leafPalette[colIdx];

    ctx.save();
    ctx.translate(lf.lx, lf.ly);
    ctx.rotate(lf.rot);

    // Subtle directional sunlit gradient across leaf blade
    const grad = ctx.createLinearGradient(-lf.len * 0.45, -lf.wid * 0.6, lf.len * 0.55, lf.wid * 0.6);
    grad.addColorStop(0, pal.base);
    grad.addColorStop(0.62, pal.lit);
    grad.addColorStop(1, pal.base);

    // Organic tropical pointed leaf silhouette with subtle drip-tip
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-lf.len * 0.46, 0);
    ctx.bezierCurveTo(-lf.len * 0.14, -lf.wid * 1.08, lf.len * 0.26, -lf.wid * 0.88, lf.len * 0.58, 0);
    ctx.bezierCurveTo(lf.len * 0.26, lf.wid * 0.88, -lf.len * 0.14, lf.wid * 1.08, -lf.len * 0.46, 0);
    ctx.closePath();
    ctx.fill();

    // Crisp darker organic leaf rim for natural separation between stacked leaves
    ctx.strokeStyle = 'rgba(6, 22, 10, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Glossy sunlit top-lobe sheen (captures humid Santo Domingo rainforest leaf luster)
    if (lf.depthFrac > 0.32) {
      ctx.fillStyle = 'rgba(218, 255, 174, 0.12)';
      ctx.beginPath();
      ctx.ellipse(lf.len * 0.04, -lf.wid * 0.26, lf.len * 0.28, lf.wid * 0.24, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Prominent central midrib vein
    ctx.strokeStyle = pal.vein;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-lf.len * 0.42, 0);
    ctx.quadraticCurveTo(lf.len * 0.05, -lf.wid * 0.04, lf.len * 0.49, 0);
    ctx.stroke();

    // Fine pinnate lateral veins radiating toward tip
    ctx.lineWidth = 0.85;
    for (let v = -2; v <= 3; v++) {
      const vx = lf.len * (v * 0.13);
      const span = Math.max(0.25, 1 - Math.abs(v - 0.3) * 0.24) * lf.wid * 0.72;
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.quadraticCurveTo(vx + lf.len * 0.07, -span * 0.55, vx + lf.len * 0.14, -span);
      ctx.moveTo(vx, 0);
      ctx.quadraticCurveTo(vx + lf.len * 0.07, span * 0.55, vx + lf.len * 0.14, span);
      ctx.stroke();
    }

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Ultra-detailed 512x512 broad tropical veined leaf texture (bijao / platanillo / oreja de elefante)
 * modeled directly after the glossy deeply-veined emerald leaves along Santo Domingo's
 * Sendero Ecológico del Río Pove: bright pale-lime central midrib, corrugated pinnate lateral
 * veins with subtle groove shadows, undulating margin, drip-tip, and young lime-green shoots.
 */
function createBroadTropicalLeafAlphaTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  // Helper to paint a high-detail veined broad tropical leaf at (cx, baseY) rising upward
  const paintBroadLeaf = (
    cx: number,
    baseY: number,
    length: number,
    halfWidth: number,
    rot: number,
    palette: {
      deep: string;
      mid: string;
      bright: string;
      midrib: string;
      vein: string;
      groove: string;
    },
    veinPairs: number,
  ) => {
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.rotate(rot);

    // Petiole / fleshy green leaf stem at base
    ctx.strokeStyle = palette.midrib;
    ctx.lineWidth = Math.max(5, halfWidth * 0.11);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(0, -length * 0.06);
    ctx.stroke();

    // Organic slightly undulating broad elliptic-ovate leaf outline
    const buildLeafPath = () => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(
        -halfWidth * 0.72,
        -length * 0.06,
        -halfWidth * 1.08,
        -length * 0.36,
        -halfWidth * 0.96,
        -length * 0.62,
      );
      ctx.bezierCurveTo(
        -halfWidth * 0.84,
        -length * 0.84,
        -halfWidth * 0.32,
        -length * 0.94,
        0,
        -length,
      );
      ctx.bezierCurveTo(
        halfWidth * 0.32,
        -length * 0.94,
        halfWidth * 0.86,
        -length * 0.82,
        halfWidth * 0.96,
        -length * 0.60,
      );
      ctx.bezierCurveTo(
        halfWidth * 1.08,
        -length * 0.34,
        halfWidth * 0.70,
        -length * 0.06,
        0,
        0,
      );
      ctx.closePath();
    };

    // Rich sunlit emerald-to-jade gradient across the lamina
    const grad = ctx.createLinearGradient(-halfWidth, -length * 0.25, halfWidth * 0.8, -length * 0.85);
    grad.addColorStop(0, palette.deep);
    grad.addColorStop(0.45, palette.mid);
    grad.addColorStop(0.82, palette.bright);
    grad.addColorStop(1, palette.mid);

    buildLeafPath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Clip interior venation & glossy specular highlights to exact leaf silhouette
    ctx.save();
    buildLeafPath();
    ctx.clip();

    // Soft longitudinal shading fold along right half of the midrib for 3D depth
    const foldGrad = ctx.createLinearGradient(-halfWidth, 0, halfWidth, 0);
    foldGrad.addColorStop(0, 'rgba(6, 36, 16, 0.22)');
    foldGrad.addColorStop(0.46, 'rgba(180, 255, 168, 0.14)');
    foldGrad.addColorStop(0.50, 'rgba(12, 48, 22, 0.24)');
    foldGrad.addColorStop(0.56, 'rgba(205, 255, 175, 0.18)');
    foldGrad.addColorStop(1, 'rgba(4, 28, 12, 0.26)');
    ctx.fillStyle = foldGrad;
    ctx.fillRect(-halfWidth * 1.2, -length * 1.05, halfWidth * 2.4, length * 1.15);

    // Corrugated pinnate lateral veins (dark crease shadow + crisp pale lime raised vein)
    for (let i = 1; i <= veinPairs; i++) {
      const t = i / (veinPairs + 1.15);
      const y0 = -length * (0.06 + t * 0.85);
      const widthEnv = Math.sin(Math.pow(t, 0.82) * Math.PI);
      const reach = halfWidth * (0.34 + 0.72 * widthEnv);
      const sweep = length * (0.075 + 0.055 * (1 - t));

      for (const side of [-1, 1]) {
        // Subtle shadow groove underneath each lateral vein
        ctx.strokeStyle = palette.groove;
        ctx.lineWidth = Math.max(2.0, 4.4 * (1 - t * 0.45));
        ctx.beginPath();
        ctx.moveTo(0, y0 + 2.5);
        ctx.quadraticCurveTo(
          side * reach * 0.56,
          y0 - sweep * 0.32 + 2.5,
          side * reach,
          y0 - sweep + 2.5,
        );
        ctx.stroke();

        // Raised pale lime-emerald vein ridge
        ctx.strokeStyle = palette.vein;
        ctx.lineWidth = Math.max(1.2, 2.8 * (1 - t * 0.5));
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.quadraticCurveTo(
          side * reach * 0.56,
          y0 - sweep * 0.36,
          side * reach,
          y0 - sweep,
        );
        ctx.stroke();
      }
    }

    // Micro tropical wax specular sheen on upper curved lobes
    const sheen = ctx.createRadialGradient(
      -halfWidth * 0.34,
      -length * 0.52,
      8,
      -halfWidth * 0.34,
      -length * 0.52,
      halfWidth * 0.65,
    );
    sheen.addColorStop(0, 'rgba(224, 255, 206, 0.24)');
    sheen.addColorStop(1, 'rgba(224, 255, 206, 0.0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-halfWidth * 1.2, -length * 1.05, halfWidth * 2.4, length * 1.15);

    // Prominent tapering pale-lime central midrib
    ctx.strokeStyle = palette.groove;
    ctx.lineWidth = Math.max(4, halfWidth * 0.095);
    ctx.beginPath();
    ctx.moveTo(2, 4);
    ctx.quadraticCurveTo(-2, -length * 0.48, 0, -length * 0.96);
    ctx.stroke();

    for (let seg = 0; seg < 14; seg++) {
      const t0 = seg / 14;
      const t1 = (seg + 1) / 14;
      const yA = -length * t0 * 0.96;
      const yB = -length * t1 * 0.96;
      ctx.strokeStyle = palette.midrib;
      ctx.lineWidth = Math.max(1.4, (halfWidth * 0.082) * (1 - t0 * 0.78));
      ctx.beginPath();
      ctx.moveTo(Math.sin(t0 * Math.PI) * -2, yA);
      ctx.lineTo(Math.sin(t1 * Math.PI) * -2, yB);
      ctx.stroke();
    }

    ctx.restore();

    // Clean crisp botanical outline edge
    buildLeafPath();
    ctx.strokeStyle = 'rgba(8, 38, 16, 0.55)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.restore();
  };

  // Back flanking broad emerald leaves for natural bushy fullness
  paintBroadLeaf(
    180,
    476,
    330,
    98,
    -0.36,
    {
      deep: '#0b441f',
      mid: '#146b2e',
      bright: '#228e3c',
      midrib: '#9ce062',
      vein: 'rgba(154, 224, 108, 0.55)',
      groove: 'rgba(5, 34, 15, 0.36)',
    },
    10,
  );
  paintBroadLeaf(
    336,
    474,
    318,
    94,
    0.38,
    {
      deep: '#0e4c21',
      mid: '#1b7a33',
      bright: '#2ca143',
      midrib: '#a6e668',
      vein: 'rgba(164, 232, 112, 0.55)',
      groove: 'rgba(5, 36, 15, 0.36)',
    },
    10,
  );

  // Hero central broad deeply-veined Sendero Ecológico emerald leaf
  paintBroadLeaf(
    256,
    486,
    442,
    134,
    0.02,
    {
      deep: '#0a5b28',
      mid: '#16873b',
      bright: '#29b44e',
      midrib: '#b8f078',
      vein: 'rgba(176, 240, 128, 0.64)',
      groove: 'rgba(6, 46, 19, 0.40)',
    },
    13,
  );

  // Bright sunlit chartreuse-lime young leaflets peeking at the base (just like the Río Pove photo)
  paintBroadLeaf(
    344,
    488,
    185,
    56,
    0.58,
    {
      deep: '#417e1b',
      mid: '#67ab25',
      bright: '#92cf38',
      midrib: '#d7f888',
      vein: 'rgba(210, 246, 124, 0.62)',
      groove: 'rgba(38, 72, 14, 0.32)',
    },
    8,
  );
  paintBroadLeaf(
    166,
    492,
    168,
    52,
    -0.55,
    {
      deep: '#387419',
      mid: '#5a9d24',
      bright: '#84c436',
      midrib: '#ccf480',
      vein: 'rgba(198, 242, 118, 0.58)',
      groove: 'rgba(30, 64, 14, 0.32)',
    },
    7,
  );

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Deeply fissured humid tropical hardwood bark + matching linear bump & Sobel normal maps.
 */
function createTreeBarkTextures(
  maxAniso: number,
): [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#473427';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Vertical bark ridges, dark fissures & tropical lichen/moss flecks
  for (let i = 0; i < 280; i++) {
    const x = hashSeed(i * 5.3) * 256;
    const y = hashSeed(i * 9.7) * 256;
    const w = 2 + hashSeed(i * 3.1) * 7;
    const h = 24 + hashSeed(i * 7.9) * 84;
    const isDark = i % 2 === 0;
    ctx.fillStyle = isDark ? 'rgba(24, 16, 10, 0.58)' : 'rgba(112, 90, 68, 0.36)';
    ctx.fillRect(x, y, w, h);

    bctx.fillStyle = isDark ? '#282828' : '#d8d8d8';
    bctx.fillRect(x, y, w, h);
  }
  for (let m = 0; m < 70; m++) {
    const mx = hashSeed(m * 13.7 + 2) * 256;
    const my = hashSeed(m * 19.1 + 4) * 256;
    ctx.fillStyle = 'rgba(56, 86, 40, 0.36)';
    ctx.beginPath();
    ctx.ellipse(mx, my, 4 + hashSeed(m * 4.3) * 7, 3 + hashSeed(m * 6.7) * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return [
    finalizeTexture(c, maxAniso, true, 1, 2, true),
    finalizeTexture(b, maxAniso, false, 1, 2, true),
    createNormalMapFromHeightCanvas(b, 3.0, maxAniso, 1, 2, true),
  ];
}

/**
 * Weathered tropical poured concrete texture + paired Sobel normal map.
 */
function createWeatheredConcreteTexture(
  maxAniso: number,
): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(256, 256);
  const [h, hctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c4c9cf';
  ctx.fillRect(0, 0, 256, 256);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1400; i++) {
    const shade = 152 + Math.floor(hashSeed(i * 4.7) * 66);
    const gx = hashSeed(i * 2.9) * 256;
    const gy = hashSeed(i * 6.3) * 256;
    const gw = 3 + hashSeed(i) * 5;
    const gh = 3 + hashSeed(i * 8.1) * 5;
    ctx.fillStyle = `rgba(${shade}, ${shade + 1}, ${shade + 2}, 0.34)`;
    ctx.fillRect(gx, gy, gw, gh);
    const hv = 96 + Math.floor(hashSeed(i * 4.7) * 72);
    hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hctx.fillRect(gx, gy, gw, gh);
  }
  // Subtle humid rain-runoff streaks & formwork seams
  for (let s = 0; s < 26; s++) {
    const sx = hashSeed(s * 17.3) * 256;
    const g = ctx.createLinearGradient(sx, 0, sx, 165);
    g.addColorStop(0, 'rgba(58, 66, 70, 0.24)');
    g.addColorStop(1, 'rgba(58, 66, 70, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, 0, 4 + hashSeed(s * 3.7) * 6, 165);
  }
  ctx.strokeStyle = 'rgba(72, 80, 88, 0.26)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 126);
  ctx.strokeRect(1, 128, 254, 126);
  hctx.strokeStyle = '#3c3c3c';
  hctx.lineWidth = 2;
  hctx.strokeRect(1, 1, 254, 126);
  hctx.strokeRect(1, 128, 254, 126);

  const normalTex = createNormalMapFromHeightCanvas(h, 2.0, maxAniso, 2, 2, true);
  releaseScratchCanvas(h);
  return [
    finalizeTexture(c, maxAniso, true, 2, 2, true),
    normalTex,
  ];
}

/**
 * Wet dark Andean volcanic basalt & mossy river-stone texture + Sobel normal map.
 */
function createRiverbedStoneTexture(maxAniso: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(256, 256);
  const [h, hctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#373632';
  ctx.fillRect(0, 0, 256, 256);
  hctx.fillStyle = '#404040';
  hctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 150; i++) {
    const x = hashSeed(i * 3.7 + 1) * 256;
    const y = hashSeed(i * 8.1 + 2) * 256;
    const rx = 8 + hashSeed(i * 5.3) * 18;
    const ry = 6 + hashSeed(i * 6.9) * 14;
    const rot = hashSeed(i * 2.1) * Math.PI;
    const shade = 52 + Math.floor(hashSeed(i * 11.7) * 62);
    ctx.fillStyle = `rgb(${shade + 6}, ${shade + 2}, ${shade - 4})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 20, 16, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const hv = 135 + Math.floor(hashSeed(i * 9.3) * 95);
    hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hctx.beginPath();
    hctx.ellipse(x, y, rx * 0.9, ry * 0.9, rot, 0, Math.PI * 2);
    hctx.fill();
  }
  // Damp green riverbank moss patches
  for (let m = 0; m < 52; m++) {
    ctx.fillStyle = 'rgba(48, 82, 34, 0.38)';
    ctx.beginPath();
    ctx.arc(hashSeed(m * 14.3) * 256, hashSeed(m * 19.7) * 256, 5 + hashSeed(m * 5.1) * 10, 0, Math.PI * 2);
    ctx.fill();
  }

  const normalTex = createNormalMapFromHeightCanvas(h, 2.8, maxAniso, 2, 2, true);
  releaseScratchCanvas(h);
  return [
    finalizeTexture(c, maxAniso, true, 2, 2, true),
    normalTex,
  ];
}

function createFallbackGroundTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#5c7252';
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return releaseCanvasAfterGpuUpload(tex);
}

/**
 * Colorful striped market/beach parasol texture matching the vendor umbrella beside Parque Zaracay's pergola.
 */
function createVendorParasolTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const stripes = ['#ef4444', '#facc15', '#0ea5e9', '#f8fafc', '#22c55e', '#f97316', '#3b82f6', '#facc15'];
  const sw = 256 / stripes.length;
  for (let i = 0; i < stripes.length; i++) {
    ctx.fillStyle = stripes[i];
    ctx.fillRect(i * sw, 0, sw + 1, 128);
  }
  // Subtle dark scalloped rim & seam lines between umbrella panels
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fillRect(0, 118, 256, 10);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i < stripes.length; i++) {
    ctx.beginPath();
    ctx.moveTo(i * sw, 0);
    ctx.lineTo(i * sw, 128);
    ctx.stroke();
  }
  return finalizeTexture(c, maxAniso, true);
}

/**
 * Authentic Ecuadorian Supermercado TuTi storefront facade:
 * Royal cobalt blue (#0f4c9c) fascia + bold yellow (#facc15) band, crisp "TuTi" signage,
 * large glass entrance doors, roll-up shutter bay, and yellow promo posters.
 */
function createTutiFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  // Lower clean light-grey/white concrete plinth & blue commercial siding
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 320);

  // Iconic deep royal-blue upper fascia band
  ctx.fillStyle = '#0f4c9c';
  ctx.fillRect(0, 0, 512, 124);

  // Iconic bright yellow accent divider stripe below blue fascia
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 118, 512, 18);

  // Subtle blue side columns framing the storefront
  ctx.fillStyle = '#0f4c9c';
  ctx.fillRect(0, 136, 36, 184);
  ctx.fillRect(476, 136, 36, 184);

  // Crisp bold "TuTi" illuminated logo mark centered on the fascia
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.roundRect(148, 18, 216, 86, 16);
  ctx.fill();
  ctx.fillStyle = '#0f4c9c';
  ctx.beginPath();
  ctx.roundRect(156, 26, 200, 70, 12);
  ctx.fill();

  ctx.font = '900 58px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#facc15';
  ctx.fillText('Tu', 222, 64);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Ti', 292, 64);

  // Glass sliding entrance doors + interior bright grocery aisle glow
  const glassGrad = ctx.createLinearGradient(54, 152, 54, 308);
  glassGrad.addColorStop(0, '#1e3a5f');
  glassGrad.addColorStop(0.45, '#3b6ea5');
  glassGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(54, 154, 246, 158);
  // Aluminum mullions & sliding door frames
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 6;
  ctx.strokeRect(54, 154, 246, 158);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(136, 154, 6, 158);
  ctx.fillRect(218, 154, 6, 158);

  // Yellow-blue promotional poster windows on the right side
  ctx.fillStyle = '#0f4c9c';
  ctx.fillRect(320, 158, 136, 148);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(332, 172, 112, 48);
  ctx.fillStyle = '#0f4c9c';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('PRECIOS', 388, 198);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText('BAJOS', 388, 244);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(338, 264, 100, 26);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Banco del Pacífico (Av. Quito 127) facade:
 * Silver-grey brushed Alucobond panels, corporate sky/navy blue bands, tinted glass windows,
 * crisp "BANCO DEL PACÍFICO" header signage, and ground-floor ATM alcove bays.
 */
function createBancoPacificoFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Brushed silver-grey Alucobond cladding
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical & horizontal Alucobond panel joints
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Corporate Banco del Pacífico cobalt-cyan header band
  ctx.fillStyle = '#0056a4';
  ctx.fillRect(0, 18, 512, 64);
  ctx.fillStyle = '#00a1e4';
  ctx.fillRect(0, 74, 512, 10);

  // Stylized wave emblem + crisp white typography
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(48, 48, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BANCO DEL PACÍFICO', 80, 48);

  // 2 upper stories of modern tinted reflective office windows
  for (const wy of [118, 246]) {
    const g = ctx.createLinearGradient(0, wy, 0, wy + 84);
    g.addColorStop(0, '#0f2942');
    g.addColorStop(0.5, '#1d4b75');
    g.addColorStop(1, '#0c1f33');
    ctx.fillStyle = g;
    ctx.fillRect(28, wy, 456, 84);
    ctx.fillStyle = '#94a3b8';
    for (let mx = 28; mx <= 484; mx += 76) {
      ctx.fillRect(mx, wy, 6, 84);
    }
  }

  // Ground-floor glass lobby & blue ATM alcove frames
  ctx.fillStyle = '#0056a4';
  ctx.fillRect(24, 368, 464, 144);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(42, 384, 210, 128);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(274, 388, 88, 112);
  ctx.fillRect(380, 388, 88, 112);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(286, 408, 64, 48);
  ctx.fillRect(392, 408, 64, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAJEROS', 318, 400);
  ctx.fillText('CAJEROS', 424, 400);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Botica Santo Domingo (esquina Av. Quito x Av. de los Tsáchilas):
 * Classic 3-story white & pharmacy-green facade, horizontal red/white "BOTICA SANTO DOMINGO" banner,
 * upper residential/office windows, and open sidewalk pharmacy counter below.
 */
function createBoticaFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Crisp white painted concrete stucco
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 512);

  // Classic pharmacy green horizontal cornice & pilaster accents
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillRect(0, 168, 512, 12);
  ctx.fillRect(0, 326, 512, 16);

  // Upper 2 floors traditional windows with light frames
  for (const wy of [46, 204]) {
    for (let i = 0; i < 4; i++) {
      const wx = 32 + i * 118;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx, wy, 82, 92);
      ctx.fillStyle = '#476885';
      ctx.fillRect(wx + 6, wy + 6, 70, 80);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(wx + 39, wy + 4, 4, 84);
      ctx.fillRect(wx + 4, wy + 44, 74, 4);
    }
  }

  // Prominent red & white horizontal "BOTICA SANTO DOMINGO" sign above ground floor
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(14, 342, 484, 54);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 346, 476, 46);

  // Green pharmacy cross icon
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(30, 352, 34, 34);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(42, 356, 10, 26);
  ctx.fillRect(34, 364, 26, 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 28px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BOTICA SANTO DOMINGO', 76, 370);

  // Ground-floor open bright pharmacy counter & lit medicine shelving
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(22, 404, 468, 104);
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(34, 414, 444, 52);
  // Subtle pharmacy counter desk & green stripe
  ctx.fillStyle = '#15803d';
  ctx.fillRect(34, 466, 444, 42);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(34, 466, 444, 8);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Banco Guayaquil (Redondel Pío XII corner):
 * Modern 2-story corporate magenta/fuchsia (#d91b7a) & crisp white building with dark glass panes
 * and illuminated "BANCO GUAYAQUIL" signage.
 */
function createBancoGuayaquilFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 384);
  // Crisp white architectural shell
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 384);

  // Bold iconic Banco Guayaquil magenta/fuchsia top & left corner wrap
  ctx.fillStyle = '#d91b7a';
  ctx.fillRect(0, 0, 512, 92);
  ctx.fillRect(0, 0, 74, 384);

  // Crisp white "BANCO GUAYAQUIL" header sign
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BANCO GUAYAQUIL', 94, 48);

  // Modern 2nd-floor panoramic glass band
  const g1 = ctx.createLinearGradient(0, 114, 0, 214);
  g1.addColorStop(0, '#0f172a');
  g1.addColorStop(0.55, '#273b54');
  g1.addColorStop(1, '#111827');
  ctx.fillStyle = g1;
  ctx.fillRect(94, 114, 394, 100);
  ctx.fillStyle = '#cbd5e1';
  for (let mx = 94; mx <= 488; mx += 98) {
    ctx.fillRect(mx, 114, 5, 100);
  }

  // Ground-floor double glass lobby & magenta ATM portal
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(94, 240, 260, 140);
  ctx.fillStyle = '#d91b7a';
  ctx.fillRect(374, 240, 114, 140);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(392, 264, 78, 54);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(402, 274, 58, 34);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Colorful Parque Zaracay shaved-ice ("GRANIZADOS") folding tent valence banner texture
 */
function createGranizadosBannerTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 86, 512, 10);

  // Cute stylized colorful granizado cups flanking the text
  for (const cx of [54, 458]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - 14, 52);
    ctx.lineTo(cx + 14, 52);
    ctx.lineTo(cx + 9, 80);
    ctx.lineTo(cx - 9, 80);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx - 6, 48, 10, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(cx + 6, 48, 10, Math.PI, 0);
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GRANIZADOS', 256, 50);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Varnished tropical timber planks ("madera barnizada") for the Caminería Ecológica Río Pove
 */
function createWoodBoardwalkTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(0, 0, 256, 256);

  const plankH = 24;
  for (let row = 0; row < 12; row++) {
    const y = row * plankH;
    const tone = 0.86 + hashSeed(row * 17.3) * 0.28;
    ctx.fillStyle = `rgb(${Math.round(145 * tone)}, ${Math.round(92 * tone)}, ${Math.round(48 * tone)})`;
    ctx.fillRect(0, y, 256, plankH - 3);
    // Subtle wood grain streaks
    ctx.fillStyle = 'rgba(58, 32, 12, 0.22)';
    for (let g = 0; g < 4; g++) {
      ctx.fillRect(0, y + 3 + g * 5, 256, 1.5);
    }
    // Dark gap seam between wooden planks
    ctx.fillStyle = '#3b2314';
    ctx.fillRect(0, y + plankH - 3, 256, 3);
  }
  return finalizeTexture(c, maxAniso, true, 1, 8, true);
}

/**
 * Alternating yellow-and-black painted Ecuadorian municipal bridge & roundabout safety curb
 */
function createCurbYellowBlackTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  const stripeW = 32;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#1e293b';
    ctx.fillRect(i * stripeW, 0, stripeW, 64);
  }
  // Subtle concrete wear along top/bottom edge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, 0, 256, 6);
  return finalizeTexture(c, maxAniso, true, 4, 1, true);
}

/**
 * Supermaxi Santo Domingo (Av. Quito) signature charcoal-steel entrance grid with translucent
 * frosted square panels and bold bright-red "SUPERMAXI" signage (matching real photo).
 */
function createSupermaxiFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  // Charcoal steel frame base
  ctx.fillStyle = '#272c34';
  ctx.fillRect(0, 0, 512, 256);

  // 8×3 architectural grid of frosted light-grey & muted slate panels
  const cols = 8;
  const rows = 3;
  const cellW = 512 / cols;
  const cellH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const shade = (r + col) % 3 === 0 ? '#a7aab3' : (r * 3 + col) % 2 === 0 ? '#979ba4' : '#b7bac3';
      ctx.fillStyle = shade;
      ctx.fillRect(col * cellW + 4, r * cellH + 4, cellW - 8, cellH - 8);
      // Subtle translucent bevel
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(col * cellW + 4, r * cellH + 4, cellW - 8, 6);
    }
  }

  // Deep drop shadow + iconic bold red "SUPERMAXI" lettering across center
  ctx.font = '900 72px "Arial Black", Impact, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fillText('SUPERMAXI', 259, 132);
  ctx.fillStyle = '#dc0a14';
  ctx.fillText('SUPERMAXI', 256, 128);
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 2;
  ctx.strokeText('SUPERMAXI', 256, 128);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Black LED street gantry sign reading "EPMT-SD" beside Parque Zaracay (matching wiki_2_Parque_Zaracay.jpg).
 */
function createEpmtSdSignTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, 250, 58);

  // Glowing LED blue/white matrix text
  ctx.fillStyle = '#38bdf8';
  ctx.font = '900 34px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EPMT-SD', 128, 33);
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '900 32px "Courier New", monospace';
  ctx.fillText('EPMT-SD', 128, 33);

  return finalizeTexture(c, maxAniso, true);
}

/**
 * Vertical natural golden bamboo / timber slats fascia panel under Sendero Ecológico Río Pove boardwalk.
 */
function createBambooFasciaTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#b4874b';
  ctx.fillRect(0, 0, 256, 128);

  const slatW = 16;
  for (let i = 0; i < 16; i++) {
    const x = i * slatW;
    const tone = 0.85 + hashSeed(i * 19.7) * 0.28;
    ctx.fillStyle = `rgb(${Math.round(202 * tone)}, ${Math.round(156 * tone)}, ${Math.round(92 * tone)})`;
    ctx.fillRect(x + 1, 0, slatW - 2.5, 128);
    // Bamboo vertical highlight
    ctx.fillStyle = 'rgba(255, 245, 220, 0.22)';
    ctx.fillRect(x + 4, 0, 3, 128);
    // Dark seam between slats
    ctx.fillStyle = '#3b2614';
    ctx.fillRect(x + slatW - 1.8, 0, 1.8, 128);
  }
  return finalizeTexture(c, maxAniso, true, 3, 1, false);
}

/**
 * Seamless 512x512 multi-scale turbulent river ripple heightfield -> Sobel tangent-space normal map.
 * Tileable via periodic trigonometric harmonics + wrapped soft wavelets so scrolling river water
 * has authentic crisp ripples, capillary wavelets, and directional current structure with zero seams.
 */
function createWaterNormalTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [hCanv, hCtx] = makeCanvas(size, size);
  const img = hCtx.createImageData(size, size);
  const dst = img.data;
  const TAU = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * TAU;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * TAU;
      // Elongated along U (downstream flow) with cross-stream ripples & choppy eddies
      const w1 = Math.sin(u * 2 + v * 3 + 0.4) * 0.24;
      const w2 = Math.cos(u * 3 - v * 5 + 1.2) * 0.2;
      const w3 = Math.sin(u * 5 + v * 7 + Math.sin(v * 3) * 0.9) * 0.16;
      const w4 = Math.cos(u * 8 - v * 11 + Math.cos(u * 4) * 0.7) * 0.12;
      const w5 = Math.sin(u * 13 + v * 17 + 2.1) * 0.09;
      const w6 = Math.cos(u * 19 - v * 23 + 0.8) * 0.06;
      const h = Math.max(0, Math.min(1, 0.5 + w1 + w2 + w3 + w4 + w5 + w6));
      const byte = Math.round(h * 255);
      const idx = (y * size + x) * 4;
      dst[idx] = byte;
      dst[idx + 1] = byte;
      dst[idx + 2] = byte;
      dst[idx + 3] = 255;
    }
  }
  hCtx.putImageData(img, 0, 0);
  const normalTex = createNormalMapFromHeightCanvas(hCanv, 3.2, maxAniso, 1, 1, true);
  releaseScratchCanvas(hCanv);
  return normalTex;
}

/**
 * Seamless 256x256 organic river flow streaks, lacy whitewater rapids & turbulent sediment foam map.
 */
function createWaterFoamTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  // Tileable directional current filaments & turbulent foam wisps (wrapped across 256x256 edges)
  for (let i = 0; i < 160; i++) {
    const x = hashSeed(i * 4.7 + 0.3) * size;
    const y = hashSeed(i * 9.1 + 1.7) * size;
    const len = 18 + hashSeed(i * 3.3) * 58;
    const thick = 1.5 + hashSeed(i * 7.9) * 5.5;
    const alpha = 0.09 + hashSeed(i * 11.3) * 0.26;
    const curve = (hashSeed(i * 5.1) - 0.5) * 16;

    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(x + ox + len * 0.5, y + oy + curve, x + ox + len, y + oy);
        ctx.stroke();
      }
    }
  }

  // Fine aerated cellular foam flecks
  for (let i = 0; i < 380; i++) {
    const x = hashSeed(i * 13.7 + 2.3) * size;
    const y = hashSeed(i * 19.3 + 4.1) * size;
    const rad = 1.2 + hashSeed(i * 6.7) * 3.4;
    const alpha = 0.12 + hashSeed(i * 8.9) * 0.32;
    ctx.fillStyle = `rgba(245, 250, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, maxAniso, false, 1, 1, true);
}

/**
 * Seamless 512x512 photographic Santo Domingo broad-blade tropical grass turf (grama tropical)
 * plus matching Sobel normal map. Features deep shaded root/soil cavities, thousands of
 * criss-crossing tapered broad grass blades in rich chartreuse-emerald tones, crisp sunlit
 * tips, and subtle dry organic thatch strands so lawns and riverbanks read with close-up detail.
 */
function createGrassTurfTextures(
  maxAniso: number,
): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [hCanvas, hCtx] = makeCanvas(size, size);

  // Deep shaded organic soil & dark grass-root cavity base
  ctx.fillStyle = '#1d3312';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#242424';
  hCtx.fillRect(0, 0, size, size);

  // Subtle tileable sunlit/shaded turf micro-mottling
  for (let i = 0; i < 55; i++) {
    const x = hashSeed(i * 6.1 + 0.7) * size;
    const y = hashSeed(i * 11.3 + 1.9) * size;
    const rad = 32 + hashSeed(i * 3.9) * 74;
    const pick = i % 3;
    const col =
      pick === 0
        ? 'rgba(54, 102, 26, 0.26)'
        : pick === 1
          ? 'rgba(20, 42, 12, 0.34)'
          : 'rgba(84, 134, 34, 0.22)';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 4, x + ox, y + oy, rad);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(34, 62, 18, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Helper to paint tile-wrapped tapered curved broad grass blades across 3 depth layers
  const drawBladeWrapped = (
    x: number,
    y: number,
    len: number,
    wid: number,
    ang: number,
    curve: number,
    baseCol: string,
    tipCol: string,
    heightTone: string,
  ) => {
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const perpX = -sinA;
    const perpY = cosA;

    const midX = cosA * len * 0.55 + perpX * curve;
    const midY = sinA * len * 0.55 + perpY * curve;
    const tipX = cosA * len + perpX * curve * 1.45;
    const tipY = sinA * len + perpY * curve * 1.45;

    const offsetsX = x < 24 ? [0, size] : x > size - 24 ? [0, -size] : [0];
    const offsetsY = y < 24 ? [0, size] : y > size - 24 ? [0, -size] : [0];

    for (const ox of offsetsX) {
      for (const oy of offsetsY) {
        const bx = x + ox;
        const by = y + oy;

        // Subtle root-shadow drop underneath upper blades for crisp depth separation
        ctx.fillStyle = 'rgba(12, 24, 8, 0.32)';
        ctx.beginPath();
        ctx.moveTo(bx - perpX * wid * 0.55 + 1.2, by - perpY * wid * 0.55 + 1.5);
        ctx.quadraticCurveTo(
          bx + midX - perpX * wid * 0.32 + 1.2,
          by + midY - perpY * wid * 0.32 + 1.5,
          bx + tipX + 1.2,
          by + tipY + 1.5,
        );
        ctx.quadraticCurveTo(
          bx + midX + perpX * wid * 0.32 + 1.2,
          by + midY + perpY * wid * 0.32 + 1.5,
          bx + perpX * wid * 0.55 + 1.2,
          by + perpY * wid * 0.55 + 1.5,
        );
        ctx.closePath();
        ctx.fill();

        const g = ctx.createLinearGradient(bx, by, bx + tipX, by + tipY);
        g.addColorStop(0, baseCol);
        g.addColorStop(1, tipCol);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(bx - perpX * wid * 0.55, by - perpY * wid * 0.55);
        ctx.quadraticCurveTo(
          bx + midX - perpX * wid * 0.35,
          by + midY - perpY * wid * 0.35,
          bx + tipX,
          by + tipY,
        );
        ctx.quadraticCurveTo(
          bx + midX + perpX * wid * 0.35,
          by + midY + perpY * wid * 0.35,
          bx + perpX * wid * 0.55,
          by + perpY * wid * 0.55,
        );
        ctx.closePath();
        ctx.fill();

        // Matching heightfield stroke for realistic blade-level normal map
        hCtx.strokeStyle = heightTone;
        hCtx.lineWidth = Math.max(1.2, wid * 0.85);
        hCtx.beginPath();
        hCtx.moveTo(bx, by);
        hCtx.quadraticCurveTo(bx + midX, by + midY, bx + tipX, by + tipY);
        hCtx.stroke();
      }
    }
  };

  // Layer 1 (2400 deep-shaded under-blades creating dense matted carpet & dark pockets)
  const deepPairs: Array<[string, string]> = [
    ['#1b3511', '#2d5719'],
    ['#214014', '#38681d'],
    ['#274917', '#3f7321'],
  ];
  for (let i = 0; i < 2400; i++) {
    const x = hashSeed(i * 3.71 + 0.3) * size;
    const y = hashSeed(i * 7.13 + 1.7) * size;
    const len = 10 + hashSeed(i * 2.19) * 14;
    const wid = 2.6 + hashSeed(i * 5.41) * 1.8;
    const ang = hashSeed(i * 11.73) * Math.PI * 2;
    const curve = (hashSeed(i * 13.1) - 0.5) * 4.5;
    const pair = deepPairs[i % deepPairs.length];
    drawBladeWrapped(x, y, len, wid, ang, curve, pair[0], pair[1], '#646464');
  }

  // Layer 2 (3200 mid-canopy broad fresh Santo Domingo grass blades + ~3.5% organic dry thatch)
  const midPairs: Array<[string, string]> = [
    ['#2f5d1a', '#559528'],
    ['#396f1e', '#66aa2e'],
    ['#427e22', '#73b934'],
    ['#36681d', '#5ea12b'],
    ['#488725', '#7ec23a'],
  ];
  for (let i = 0; i < 3200; i++) {
    const seed = i + 3000;
    const x = hashSeed(seed * 4.31 + 0.5) * size;
    const y = hashSeed(seed * 8.77 + 2.1) * size;
    const len = 11 + hashSeed(seed * 2.93) * 16;
    const wid = 2.4 + hashSeed(seed * 5.31) * 1.9;
    const ang = hashSeed(seed * 12.19) * Math.PI * 2;
    const curve = (hashSeed(seed * 15.7) - 0.5) * 5.2;
    const isDryStraw = hashSeed(seed * 19.3) < 0.038;
    const pair = isDryStraw ? ['#6e693e', '#aba268'] : midPairs[i % midPairs.length];
    drawBladeWrapped(x, y, len, wid, ang, curve, pair[0], pair[1], '#a8a8a8');
  }

  // Layer 3 (1850 bright sunlit chartreuse-lime upper grass tips & central rib highlights)
  const topPairs: Array<[string, string]> = [
    ['#4e8e26', '#86cb3e'],
    ['#5aa02b', '#98d94c'],
    ['#63ab30', '#a7e35a'],
    ['#448222', '#7ac037'],
  ];
  for (let i = 0; i < 1850; i++) {
    const seed = i + 7000;
    const x = hashSeed(seed * 5.17 + 1.1) * size;
    const y = hashSeed(seed * 9.43 + 3.3) * size;
    const len = 9 + hashSeed(seed * 3.11) * 14;
    const wid = 1.9 + hashSeed(seed * 6.23) * 1.6;
    const ang = hashSeed(seed * 14.37) * Math.PI * 2;
    const curve = (hashSeed(seed * 17.9) - 0.5) * 5.4;
    const pair = topPairs[i % topPairs.length];
    drawBladeWrapped(x, y, len, wid, ang, curve, pair[0], pair[1], '#efefef');
  }

  const albedoTex = finalizeTexture(c, maxAniso, true, 1, 1, true);
  const normalTex = createNormalMapFromHeightCanvas(hCanvas, 2.6, maxAniso);
  releaseScratchCanvas(hCanvas);
  return [albedoTex, normalTex];
}

export function createZaracayTextureBundle(maxAnisotropy: number): ZaracayTextureBundle {
  const facadeCommercial = createCommercialFacade(maxAnisotropy);
  const facadeResidential = createResidentialFacade(maxAnisotropy);
  const facadeModernGlass = createModernGlassFacade(maxAnisotropy);
  const facadeChurch = createChurchFacade(maxAnisotropy);
  const churchStoneWall = createChurchStoneWallTexture(maxAnisotropy);
  const churchTowerClock = createChurchTowerClockTexture(maxAnisotropy);
  const churchReliefPanel = createChurchReliefPanelTexture(maxAnisotropy);
  const bancoPichinchaSign = createBancoPichinchaSignTexture(maxAnisotropy);
  const bancoPichinchaFacade = createBancoPichinchaFacadeTexture(maxAnisotropy);
  const municipioFacade = createMunicipioFacadeTexture(maxAnisotropy);
  const municipioCrest = createMunicipioCrestTexture(maxAnisotropy);
  const flagEcuador = createFlagTexture('ecuador', maxAnisotropy);
  const flagSantoDomingo = createFlagTexture('santodomingo', maxAnisotropy);
  const flagProvincia = createFlagTexture('provincia', maxAnisotropy);
  const [facadeBump, facadeNormal, facadeRoughness, facadeEmissive] = createFacadePbrMaps(maxAnisotropy);
  const [roofZinc, roofBump, roofNormal] = createCorrugatedZincRoof(maxAnisotropy);
  const roofTerracotta = createTerracottaTileRoof(maxAnisotropy);
  const bridgeAsphalt = createAsphaltRoadTexture(maxAnisotropy, 'bridge');
  const streetAsphaltAvenida = createAsphaltRoadTexture(maxAnisotropy, 'avenida');
  const streetAsphaltCalle = createAsphaltRoadTexture(maxAnisotropy, 'calle');
  const [asphaltNormal, asphaltRoughness] = createAsphaltPbrMaps(maxAnisotropy);
  const sidewalkTile = createSidewalkTileTexture(maxAnisotropy);
  const zebraCrosswalk = createZebraCrosswalkTexture(maxAnisotropy);
  const plazaPaver = createPlazaPaverTexture(maxAnisotropy);
  const busLivery = createBusLiveryTexture(maxAnisotropy);
  const busEjecutransSide = createBusEjecutransSideTexture(maxAnisotropy);
  const busEjecutransFront = createBusEjecutransFrontTexture(maxAnisotropy);
  const busEjecutransRoof = createBusEjecutransRoofTexture(maxAnisotropy);
  const busFlotaImbaburaSide = createBusFlotaImbaburaSideTexture(maxAnisotropy);
  const busFlotaImbaburaFront = createBusFlotaImbaburaFrontTexture(maxAnisotropy);
  const busFlotaImbaburaRoof = createBusFlotaImbaburaRoofTexture(maxAnisotropy);
  const foliageCanopyAlpha = createFoliageCanopyAlphaTexture(maxAnisotropy);
  const broadTropicalLeafAlpha = createBroadTropicalLeafAlphaTexture(maxAnisotropy);
  const [treeBark, treeBarkBump, barkNormal] = createTreeBarkTextures(maxAnisotropy);
  const [concreteWeathered, concreteNormal] = createWeatheredConcreteTexture(maxAnisotropy);
  const [riverbedStone, riverbedNormal] = createRiverbedStoneTexture(maxAnisotropy);
  const waterNormal = createWaterNormalTexture(maxAnisotropy);
  const waterFoam = createWaterFoamTexture(maxAnisotropy);
  const [grassTurf, grassTurfNormal] = createGrassTurfTextures(maxAnisotropy);
  const contactShadowSoft = createSoftContactShadowTexture();
  const sunGlow = createSunGlowTexture();
  const cloudPuffSoft = createCloudPuffSoftTexture();
  const valleyGround = createValleyGroundTexture(maxAnisotropy);
  const fallbackGround = createFallbackGroundTexture();
  const vendorParasolStriped = createVendorParasolTexture(maxAnisotropy);
  const tutiFacade = createTutiFacadeTexture(maxAnisotropy);
  const bancoPacificoFacade = createBancoPacificoFacadeTexture(maxAnisotropy);
  const boticaFacade = createBoticaFacadeTexture(maxAnisotropy);
  const bancoGuayaquilFacade = createBancoGuayaquilFacadeTexture(maxAnisotropy);
  const granizadosBanner = createGranizadosBannerTexture(maxAnisotropy);
  const woodBoardwalk = createWoodBoardwalkTexture(maxAnisotropy);
  const curbYellowBlack = createCurbYellowBlackTexture(maxAnisotropy);
  const terracottaPaver = createTerracottaPaverTexture(maxAnisotropy);
  const plazaArtistaBanner = createPlazaArtistaBannerTexture(maxAnisotropy);
  const muralParqueLineal = createMuralParqueLinealTexture(maxAnisotropy);
  const muralTaludGalapagos = createMuralTaludGalapagosTexture(maxAnisotropy);
  const fybecaFacade = createFybecaFacadeTexture(maxAnisotropy);
  const digitalPhotoFacade = createDigitalPhotoFacadeTexture(maxAnisotropy);
  const comandatoFacade = createComandatoFacadeTexture(maxAnisotropy);
  const supermaxiFacade = createSupermaxiFacadeTexture(maxAnisotropy);
  const epmtSdSign = createEpmtSdSignTexture(maxAnisotropy);
  const bambooFascia = createBambooFasciaTexture(maxAnisotropy);
  const npcFaces = createNpcFaceTextures(maxAnisotropy);

  const all: THREE.Texture[] = [
    facadeCommercial,
    facadeResidential,
    facadeModernGlass,
    facadeChurch,
    churchStoneWall,
    churchTowerClock,
    churchReliefPanel,
    bancoPichinchaSign,
    bancoPichinchaFacade,
    municipioFacade,
    municipioCrest,
    flagEcuador,
    flagSantoDomingo,
    flagProvincia,
    facadeBump,
    facadeNormal,
    facadeRoughness,
    facadeEmissive,
    roofZinc,
    roofTerracotta,
    roofBump,
    roofNormal,
    bridgeAsphalt,
    streetAsphaltAvenida,
    streetAsphaltCalle,
    asphaltNormal,
    asphaltRoughness,
    sidewalkTile,
    zebraCrosswalk,
    plazaPaver,
    busLivery,
    busEjecutransSide,
    busEjecutransFront,
    busEjecutransRoof,
    busFlotaImbaburaSide,
    busFlotaImbaburaFront,
    busFlotaImbaburaRoof,
    foliageCanopyAlpha,
    broadTropicalLeafAlpha,
    treeBark,
    treeBarkBump,
    barkNormal,
    concreteWeathered,
    concreteNormal,
    riverbedStone,
    riverbedNormal,
    waterNormal,
    waterFoam,
    grassTurf,
    grassTurfNormal,
    contactShadowSoft,
    sunGlow,
    cloudPuffSoft,
    valleyGround,
    fallbackGround,
    vendorParasolStriped,
    tutiFacade,
    bancoPacificoFacade,
    boticaFacade,
    bancoGuayaquilFacade,
    granizadosBanner,
    woodBoardwalk,
    curbYellowBlack,
    terracottaPaver,
    plazaArtistaBanner,
    muralParqueLineal,
    muralTaludGalapagos,
    fybecaFacade,
    digitalPhotoFacade,
    comandatoFacade,
    supermaxiFacade,
    epmtSdSign,
    bambooFascia,
    ...npcFaces,
  ];

  return {
    facadeCommercial,
    facadeResidential,
    facadeModernGlass,
    facadeChurch,
    churchStoneWall,
    churchTowerClock,
    churchReliefPanel,
    bancoPichinchaSign,
    bancoPichinchaFacade,
    municipioFacade,
    municipioCrest,
    flagEcuador,
    flagSantoDomingo,
    flagProvincia,
    facadeBump,
    facadeNormal,
    facadeRoughness,
    facadeEmissive,
    roofZinc,
    roofTerracotta,
    roofBump,
    roofNormal,
    bridgeAsphalt,
    streetAsphaltAvenida,
    streetAsphaltCalle,
    asphaltNormal,
    asphaltRoughness,
    sidewalkTile,
    zebraCrosswalk,
    plazaPaver,
    busLivery,
    busEjecutransSide,
    busEjecutransFront,
    busEjecutransRoof,
    busFlotaImbaburaSide,
    busFlotaImbaburaFront,
    busFlotaImbaburaRoof,
    foliageCanopyAlpha,
    broadTropicalLeafAlpha,
    treeBark,
    treeBarkBump,
    barkNormal,
    concreteWeathered,
    concreteNormal,
    riverbedStone,
    riverbedNormal,
    waterNormal,
    waterFoam,
    grassTurf,
    grassTurfNormal,
    contactShadowSoft,
    sunGlow,
    cloudPuffSoft,
    valleyGround,
    fallbackGround,
    vendorParasolStriped,
    tutiFacade,
    bancoPacificoFacade,
    boticaFacade,
    bancoGuayaquilFacade,
    granizadosBanner,
    woodBoardwalk,
    curbYellowBlack,
    terracottaPaver,
    plazaArtistaBanner,
    muralParqueLineal,
    muralTaludGalapagos,
    fybecaFacade,
    digitalPhotoFacade,
    comandatoFacade,
    supermaxiFacade,
    epmtSdSign,
    bambooFascia,
    npcFaces,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
