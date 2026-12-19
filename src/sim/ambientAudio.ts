/**
 * Procedural Spatial Web Audio API ambient soundscape for Barrio Zaracay & Río Pove.
 * Zero external audio files (zero 404 risk): dynamically mixes zone-aware audio based
 * on camera focus (Parque Zaracay crowd murmur + granizado shaved-ice & vendor bell,
 * Río Pove rushing water, urban avenue traffic hum, tropical rain, and INAMHI-coupled
 * multi-layered thunder synchronized with 3D lightning strikes).
 */

export interface AmbientConditions {
  rain24hMm: number;
  riverRiseM: number;
  cameraPos?: { x: number; z: number };
}

export interface SpatialZoneWeights {
  parkWeight: number;
  riverWeight: number;
  avenueWeight: number;
}

export interface InamhiStormParams {
  lightningEnabled: boolean;
  intervalSec: number;
  intensity: number;
}

function distToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/**
 * Computes smooth 0..1 spatial acoustic proximity weights for:
 * - Parque Zaracay / Plaza Cívica / Granizados (`parkWeight`)
 * - Río Pove river channel (`riverWeight`)
 * - Av. Quito / Av. Tsáchilas / Puente Río Toachi urban traffic (`avenueWeight`)
 */
export function computeSpatialZoneWeights(camX: number, camZ: number): SpatialZoneWeights {
  // Parque Zaracay & Plaza Cívica center in world coordinates (~x=-12.4, z=-0.9)
  const distPark = Math.hypot(camX - -12.4, camZ - -0.9);
  const parkWeight = Math.exp(-(distPark * distPark) / (2 * 5.2 * 5.2));

  // Río Pove diagonal river corridor from NE (15.5, -2.5) through Puente Toachi (0.7, 2.0) to SW (-14.0, 6.2)
  const distRiverA = distToSegment2D(camX, camZ, 15.5, -2.5, 0.7, 2.0);
  const distRiverB = distToSegment2D(camX, camZ, 0.7, 2.0, -14.0, 6.2);
  const distRiver = Math.min(distRiverA, distRiverB);
  const riverWeight = Math.exp(-(distRiver * distRiver) / (2 * 6.5 * 6.5));

  // Av. Quito diagonal arterial & Av. Río Toachi north-south bridge arterial
  const distQuito = distToSegment2D(camX, camZ, -16.5, 1.4, 7.2, -11.5);
  const distToachi = distToSegment2D(camX, camZ, -6.5, -8.0, 2.5, 11.5);
  const distAve = Math.min(distQuito, distToachi);
  const avenueWeight = Math.exp(-(distAve * distAve) / (2 * 5.8 * 5.8));

  return {
    parkWeight: Number(Math.max(0, Math.min(1, parkWeight)).toFixed(3)),
    riverWeight: Number(Math.max(0, Math.min(1, riverWeight)).toFixed(3)),
    avenueWeight: Number(Math.max(0, Math.min(1, avenueWeight)).toFixed(3)),
  };
}

/**
 * Couples Santo Domingo electrical storm activity (3D lightning + rolling thunder)
 * directly to INAMHI Litoral 24h precipitation alert tiers:
 * - Bajo/Medio (< 28 mm): dry/light showers, no electrical storm.
 * - Alto (28..54 mm): occasional tropical lightning (~11s).
 * - Muy Alto (55..69 mm): frequent convective lightning (~7.4s).
 * - Crítico (>= 70 mm): intense El Niño electrical storm (~4.8s).
 */
export function computeInamhiStormParams(rain24hMm: number): InamhiStormParams {
  const rain = Math.max(0, rain24hMm);
  if (rain < 28) {
    return { lightningEnabled: false, intervalSec: 999, intensity: 0 };
  }
  if (rain < 55) {
    const t = (rain - 28) / 27;
    return {
      lightningEnabled: true,
      intervalSec: Number((12.5 - t * 3.0).toFixed(2)),
      intensity: Number((0.42 + t * 0.24).toFixed(3)),
    };
  }
  if (rain < 70) {
    const t = (rain - 55) / 15;
    return {
      lightningEnabled: true,
      intervalSec: Number((8.4 - t * 2.0).toFixed(2)),
      intensity: Number((0.68 + t * 0.16).toFixed(3)),
    };
  }
  const t = Math.min(1, (rain - 70) / 40);
  return {
    lightningEnabled: true,
    intervalSec: Number((5.6 - t * 1.4).toFixed(2)),
    intensity: Number((0.86 + t * 0.14).toFixed(3)),
  };
}

export class ZaracayAmbientAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private riverFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private breezeGain: GainNode | null = null;
  private parkCrowdGain: GainNode | null = null;
  private avenueGain: GainNode | null = null;
  private whiteNoiseBuf: AudioBuffer | null = null;
  private pinkNoiseBuf: AudioBuffer | null = null;
  private birdTimer: number | null = null;
  private granizadoTimer: number | null = null;
  private pendingThunderTimeouts: number[] = [];
  private enabled = false;
  private lastConditions: AmbientConditions = {
    rain24hMm: 35,
    riverRiseM: 2.0,
    cameraPos: { x: 0, z: -0.5 },
  };
  private noiseSources: AudioBufferSourceNode[] = [];
  private oscillators: OscillatorNode[] = [];

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): boolean {
    if (typeof window === 'undefined') return false;
    if (this.ctx) return true;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);

      // Generate 3-second seamless pink noise + white noise buffers
      const sampleRate = ctx.sampleRate;
      const length = sampleRate * 3;
      const pinkBuf = ctx.createBuffer(2, length, sampleRate);
      const whiteBuf = ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const whiteCh = whiteBuf.getChannelData(0);
      for (let i = 0; i < whiteCh.length; i++) {
        whiteCh[i] = Math.random() * 2 - 1;
      }

      for (let ch = 0; ch < 2; ch++) {
        const data = pinkBuf.getChannelData(ch);
        let b0 = 0,
          b1 = 0,
          b2 = 0,
          b3 = 0,
          b4 = 0,
          b5 = 0,
          b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
          b6 = white * 0.115926;
        }
      }

      this.pinkNoiseBuf = pinkBuf;
      this.whiteNoiseBuf = whiteBuf;

      // Layer 1: Río Pove rushing water (warm low-mid filtered flow)
      const riverSrc = ctx.createBufferSource();
      riverSrc.buffer = pinkBuf;
      riverSrc.loop = true;
      const riverFilter = ctx.createBiquadFilter();
      riverFilter.type = 'bandpass';
      riverFilter.frequency.value = 380;
      riverFilter.Q.value = 0.72;
      const riverGain = ctx.createGain();
      riverGain.gain.value = 0.2;
      riverSrc.connect(riverFilter);
      riverFilter.connect(riverGain);
      riverGain.connect(master);
      riverSrc.start();

      // Layer 2: Tropical rainfall hiss & droplet texture
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = pinkBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 2100;
      rainFilter.Q.value = 0.52;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();

      // Layer 3: Gentle Santo Domingo valley breeze
      const breezeSrc = ctx.createBufferSource();
      breezeSrc.buffer = pinkBuf;
      breezeSrc.loop = true;
      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'lowpass';
      breezeFilter.frequency.value = 500;
      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.045;
      breezeSrc.connect(breezeFilter);
      breezeFilter.connect(breezeGain);
      breezeGain.connect(master);
      breezeSrc.start();

      // Layer 4: Parque Zaracay & Plaza Cívica lively crowd conversation murmur
      // Dual vocal-formant filters (430Hz warm chatter + 1150Hz articulate murmur) with gentle cadence LFO
      const crowdSrc = ctx.createBufferSource();
      crowdSrc.buffer = pinkBuf;
      crowdSrc.loop = true;
      const formantLow = ctx.createBiquadFilter();
      formantLow.type = 'bandpass';
      formantLow.frequency.value = 440;
      formantLow.Q.value = 2.4;
      const formantHigh = ctx.createBiquadFilter();
      formantHigh.type = 'bandpass';
      formantHigh.frequency.value = 1180;
      formantHigh.Q.value = 2.8;
      const crowdModGain = ctx.createGain();
      crowdModGain.gain.value = 0.85;
      const crowdLfo = ctx.createOscillator();
      crowdLfo.type = 'sine';
      crowdLfo.frequency.value = 0.42;
      const crowdLfoDepth = ctx.createGain();
      crowdLfoDepth.gain.value = 0.16;
      crowdLfo.connect(crowdLfoDepth);
      crowdLfoDepth.connect(crowdModGain.gain);
      crowdLfo.start();

      const parkCrowdGain = ctx.createGain();
      parkCrowdGain.gain.value = 0.0001;
      crowdSrc.connect(formantLow);
      crowdSrc.connect(formantHigh);
      formantLow.connect(crowdModGain);
      formantHigh.connect(crowdModGain);
      crowdModGain.connect(parkCrowdGain);
      parkCrowdGain.connect(master);
      crowdSrc.start();

      // Layer 5: Urban Avenue Traffic Hum (Av. Quito / Av. Tsáchilas / Puentes)
      const aveSrc = ctx.createBufferSource();
      aveSrc.buffer = pinkBuf;
      aveSrc.loop = true;
      const aveFilter = ctx.createBiquadFilter();
      aveFilter.type = 'bandpass';
      aveFilter.frequency.value = 165;
      aveFilter.Q.value = 0.9;
      const avenueGain = ctx.createGain();
      avenueGain.gain.value = 0.0001;
      aveSrc.connect(aveFilter);
      aveFilter.connect(avenueGain);
      avenueGain.connect(master);
      aveSrc.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.riverGain = riverGain;
      this.riverFilter = riverFilter;
      this.rainGain = rainGain;
      this.rainFilter = rainFilter;
      this.breezeGain = breezeGain;
      this.parkCrowdGain = parkCrowdGain;
      this.avenueGain = avenueGain;
      this.noiseSources = [riverSrc, rainSrc, breezeSrc, crowdSrc, aveSrc];
      this.oscillators = [crowdLfo];

      this.scheduleAmbientAccents();
      return true;
    } catch {
      return false;
    }
  }

  private scheduleAmbientAccents(): void {
    if (typeof window === 'undefined') return;

    // Sunny tropical birds in Parque Zaracay & riparian trees when dry
    this.birdTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.masterGain) return;
      if (this.lastConditions.rain24hMm > 18) return;
      if (Math.random() > 0.58) return;
      const cam = this.lastConditions.cameraPos ?? { x: 0, z: 0 };
      const weights = computeSpatialZoneWeights(cam.x, cam.z);
      const boost = 0.45 + Math.max(weights.parkWeight, weights.riverWeight) * 0.85;
      this.triggerSoftBirdChirp(boost);
    }, 3400);

    // Parque Zaracay shaved-ice ("granizados") ice-scraping & vendor bell chime when camera is near the park!
    this.granizadoTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.masterGain) return;
      if (this.lastConditions.rain24hMm >= 42) return;
      const cam = this.lastConditions.cameraPos ?? { x: 0, z: 0 };
      const { parkWeight } = computeSpatialZoneWeights(cam.x, cam.z);
      if (parkWeight < 0.22) return;
      if (Math.random() > 0.72) return;
      this.triggerGranizadoAccent(parkWeight);
    }, 4200);
  }

  /**
   * Triggers a realistic multi-layered Santo Domingo tropical thunderstorm crack & rolling echo,
   * synchronized with 3D lightning flashes via speed-of-sound delay (`delaySec`).
   */
  public triggerThunderStrike(intensity = 0.85, delaySec = 0.55): void {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.pinkNoiseBuf || !this.whiteNoiseBuf) {
      return;
    }
    const clampedIntensity = Math.max(0.2, Math.min(1.0, intensity));
    const waitMs = Math.max(80, Math.round(delaySec * 1000));

    const handle = window.setTimeout(() => {
      if (!this.enabled || !this.ctx || !this.masterGain || !this.pinkNoiseBuf || !this.whiteNoiseBuf) {
        return;
      }
      const now = this.ctx.currentTime;

      // 1. Sharp initial high-voltage crackle/snap (close & intense storms)
      const crackSrc = this.ctx.createBufferSource();
      crackSrc.buffer = this.whiteNoiseBuf;
      const crackFilter = this.ctx.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.frequency.setValueAtTime(1400, now);
      crackFilter.frequency.exponentialRampToValueAtTime(320, now + 0.45);
      crackFilter.Q.value = 0.8;
      const crackGain = this.ctx.createGain();
      crackGain.gain.setValueAtTime(0.0001, now);
      crackGain.gain.linearRampToValueAtTime(0.24 * clampedIntensity, now + 0.03);
      crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      crackSrc.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(this.masterGain);
      crackSrc.start(now);
      crackSrc.stop(now + 0.6);

      // 2. Deep undulating sub-bass thunder roll echoing across Santo Domingo foothills
      const rollSrc = this.ctx.createBufferSource();
      rollSrc.buffer = this.pinkNoiseBuf;
      rollSrc.loop = true;
      const rollFilter = this.ctx.createBiquadFilter();
      rollFilter.type = 'lowpass';
      rollFilter.frequency.setValueAtTime(195, now + 0.06);
      rollFilter.frequency.exponentialRampToValueAtTime(62, now + 3.8);

      const rollGain = this.ctx.createGain();
      const peak = 0.58 * clampedIntensity;
      rollGain.gain.setValueAtTime(0.0001, now);
      rollGain.gain.linearRampToValueAtTime(peak, now + 0.18);
      // Secondary acoustic cloud-reflection swell ("trueno retumbando")
      rollGain.gain.linearRampToValueAtTime(peak * 0.48, now + 0.85);
      rollGain.gain.linearRampToValueAtTime(peak * 0.72, now + 1.35);
      rollGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.1);

      rollSrc.connect(rollFilter);
      rollFilter.connect(rollGain);
      rollGain.connect(this.masterGain);
      rollSrc.start(now);
      rollSrc.stop(now + 4.2);

      // 3. Sub-harmonic chest-thump pressure wave (48Hz -> 30Hz)
      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(58, now + 0.05);
      subOsc.frequency.exponentialRampToValueAtTime(30, now + 2.6);
      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.0001, now + 0.05);
      subGain.gain.linearRampToValueAtTime(0.22 * clampedIntensity, now + 0.22);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
      subOsc.connect(subGain);
      subGain.connect(this.masterGain);
      subOsc.start(now + 0.05);
      subOsc.stop(now + 2.9);
    }, waitMs);

    this.pendingThunderTimeouts.push(handle);
    if (this.pendingThunderTimeouts.length > 8) {
      this.pendingThunderTimeouts.shift();
    }
  }

  /**
   * Synthesizes rhythmic shaved-ice block scraping ("shhk-shhk-shhk") & classic vendor cart bell
   * characteristic of Parque Zaracay's granizado tents!
   */
  private triggerGranizadoAccent(parkWeight: number): void {
    if (!this.ctx || !this.masterGain || !this.whiteNoiseBuf) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(1, parkWeight) * 0.9;

    // 3 crisp rhythmic ice-shaver scrapes
    for (let s = 0; s < 3; s++) {
      const t0 = now + s * 0.28;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2900 + s * 260, t0);
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.048 * vol, t0 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.19);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t0);
      src.stop(t0 + 0.21);
    }

    // Occasional bright metallic street-vendor hand bell ("ding-ding")
    if (Math.random() < 0.55) {
      for (const offset of [0.95, 1.18]) {
        const t0 = now + offset;
        const bell = this.ctx.createOscillator();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(1760, t0);
        const bellOver = this.ctx.createOscillator();
        bellOver.type = 'sine';
        bellOver.frequency.setValueAtTime(3520, t0);

        const bg = this.ctx.createGain();
        bg.gain.setValueAtTime(0.0001, t0);
        bg.gain.linearRampToValueAtTime(0.022 * vol, t0 + 0.012);
        bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);

        bell.connect(bg);
        bellOver.connect(bg);
        bg.connect(this.masterGain);
        bell.start(t0);
        bellOver.start(t0);
        bell.stop(t0 + 0.36);
        bellOver.stop(t0 + 0.36);
      }
    }
  }

  private triggerSoftBirdChirp(boost = 1.0): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const baseFreq = 2200 + Math.random() * 900;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, now + 0.18);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.019 * boost, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public setEnabled(nextEnabled: boolean): boolean {
    this.enabled = nextEnabled;
    if (nextEnabled) {
      if (!this.ensureContext()) {
        this.enabled = false;
        return false;
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.58 : 0.0001, now, 0.25);
    }

    if (this.enabled) {
      this.update(this.lastConditions);
    }
    return this.enabled;
  }

  public update(conditions: AmbientConditions): void {
    this.lastConditions = {
      ...this.lastConditions,
      ...conditions,
      cameraPos: conditions.cameraPos ?? this.lastConditions.cameraPos,
    };
    if (
      !this.ctx ||
      !this.riverGain ||
      !this.riverFilter ||
      !this.rainGain ||
      !this.rainFilter ||
      !this.breezeGain ||
      !this.parkCrowdGain ||
      !this.avenueGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const c = this.lastConditions;
    const cam = c.cameraPos ?? { x: 0, z: -0.5 };
    const weights = computeSpatialZoneWeights(cam.x, cam.z);

    const floodNorm = Math.max(0, Math.min(1, (c.riverRiseM - 0.4) / 4.2));
    const rainNorm = c.rain24hMm <= 10 ? 0 : Math.min(1, (c.rain24hMm - 10) / 72);

    // 1. Río Pove roar scales with both river stage and spatial proximity to the channel
    const riverSpatial = 0.35 + weights.riverWeight * 0.95;
    this.riverGain.gain.setTargetAtTime((0.11 + floodNorm * 0.27) * riverSpatial, now, 0.32);
    this.riverFilter.frequency.setTargetAtTime(290 + floodNorm * 350 + weights.riverWeight * 120, now, 0.32);

    // 2. Tropical rainfall patter & downpour roar
    this.rainGain.gain.setTargetAtTime(rainNorm > 0 ? 0.045 + rainNorm * 0.34 : 0.0001, now, 0.35);
    this.rainFilter.frequency.setTargetAtTime(1700 + rainNorm * 1200, now, 0.35);

    // 3. Soft valley breeze when dry
    this.breezeGain.gain.setTargetAtTime(0.058 * (1 - rainNorm * 0.6), now, 0.35);

    // 4. Parque Zaracay crowd conversation murmur (loudest near Parque Zaracay & quieter in heavy downpours)
    const parkCrowdTarget = weights.parkWeight * (1 - rainNorm * 0.7) * 0.22;
    this.parkCrowdGain.gain.setTargetAtTime(Math.max(0.0001, parkCrowdTarget), now, 0.3);

    // 5. Urban avenue traffic hum (Av. Quito / Tsáchilas / Bridges)
    const aveTarget = weights.avenueWeight * (0.085 + (1 - rainNorm * 0.35) * 0.04);
    this.avenueGain.gain.setTargetAtTime(Math.max(0.0001, aveTarget), now, 0.3);
  }

  public dispose(): void {
    if (this.birdTimer !== null) clearInterval(this.birdTimer);
    if (this.granizadoTimer !== null) clearInterval(this.granizadoTimer);
    for (const h of this.pendingThunderTimeouts) clearTimeout(h);
    this.pendingThunderTimeouts = [];
    for (const src of this.noiseSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    }
    for (const osc of this.oscillators) {
      try {
        osc.stop();
      } catch {
        // Ignore already stopped oscillators
      }
    }
    this.noiseSources = [];
    this.oscillators = [];
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
