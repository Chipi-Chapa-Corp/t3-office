interface RampPoint {
  readonly value: number;
  readonly timeOffset: number;
}

interface ToneSpec {
  readonly ctx: AudioContext;
  readonly type: OscillatorType;
  readonly start: number;
  readonly duration: number;
  readonly freqStart: number;
  readonly freqMid?: RampPoint;
  readonly freqEnd?: number;
  readonly peak: number;
  readonly attack: number;
  readonly reverb: boolean;
  readonly target?: AudioNode;
}

interface NoiseSpec {
  readonly ctx: AudioContext;
  readonly buffer: AudioBuffer;
  readonly filterType: BiquadFilterType;
  readonly start: number;
  readonly duration: number;
  readonly freqStart: number;
  readonly freqMid?: RampPoint;
  readonly freqEnd?: number;
  readonly q: number;
  readonly peak: number;
  readonly attack: number;
  readonly reverb: boolean;
  readonly target?: AudioNode;
}

export class OfficeSoundEngine {
  #ctx: AudioContext | null = null;
  #muted = false;
  #masterGain: GainNode | null = null;
  #compressor: DynamicsCompressorNode | null = null;
  #reverbSend: BiquadFilterNode | null = null;
  #convolver: ConvolverNode | null = null;
  #reverbWetGain: GainNode | null = null;
  #trafficSource: AudioBufferSourceNode | null = null;
  #trafficGain: GainNode | null = null;
  #trafficFilter: BiquadFilterNode | null = null;
  #trafficStopTimer: number | null = null;
  #murmurSource: AudioBufferSourceNode | null = null;
  #murmurGain: GainNode | null = null;
  #murmurFilter: BiquadFilterNode | null = null;
  #murmurStopTimer: number | null = null;
  #vinylSource: AudioBufferSourceNode | null = null;
  #vinylGain: GainNode | null = null;
  #vinylFilter: BiquadFilterNode | null = null;
  #vinylPlaying = false;
  #noiseBuffer: AudioBuffer | null = null;
  #whiteNoiseBuffer: AudioBuffer | null = null;
  #visibilityHandler: (() => void) | null = null;

  unlock(): void {
    if (this.#ctx) {
      if (!document.hidden && !this.#muted && this.#ctx.state === "suspended") {
        void this.#ctx.resume();
        if (this.#vinylPlaying) {
          this.#ensureVinylSource();
        }
      }
      return;
    }
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.#ctx = ctx;

    const len = Math.max(1, Math.floor(ctx.sampleRate * 6));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      ch[i] = last * 3.0;
    }
    const fadeSamples = Math.min(Math.floor(ctx.sampleRate * 0.25), Math.floor(len / 4));
    for (let i = 0; i < fadeSamples; i += 1) {
      const w = i / fadeSamples;
      const tailIdx = len - fadeSamples + i;
      const tailVal = ch[tailIdx];
      const headVal = ch[i];
      if (tailVal !== undefined && headVal !== undefined) {
        ch[tailIdx] = tailVal * (1 - w) + headVal * w;
      }
    }
    this.#noiseBuffer = buf;

    const wLen = Math.max(1, Math.floor(ctx.sampleRate * 2));
    const wBuf = ctx.createBuffer(1, wLen, ctx.sampleRate);
    const wCh = wBuf.getChannelData(0);
    for (let i = 0; i < wLen; i += 1) {
      wCh[i] = Math.random() * 2 - 1;
    }
    this.#whiteNoiseBuffer = wBuf;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.92;
    if (typeof ctx.createDynamicsCompressor === "function") {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.14;
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
      this.#compressor = compressor;
    } else {
      masterGain.connect(ctx.destination);
    }
    this.#masterGain = masterGain;

    if (typeof ctx.createConvolver === "function") {
      const irLen = Math.max(1, Math.floor(ctx.sampleRate * 0.38));
      const irBuf = ctx.createBuffer(2, irLen, ctx.sampleRate);
      const lpAlpha = 1 - Math.exp((-2 * Math.PI * 2600) / ctx.sampleRate);
      const preDelaySamples = Math.max(1, Math.floor(ctx.sampleRate * 0.004));
      for (let chIdx = 0; chIdx < 2; chIdx += 1) {
        const data = irBuf.getChannelData(chIdx);
        let lpState = 0;
        const earlyTapA = Math.floor(ctx.sampleRate * (chIdx === 0 ? 0.011 : 0.014));
        const earlyTapB = Math.floor(ctx.sampleRate * (chIdx === 0 ? 0.023 : 0.027));
        for (let i = 0; i < irLen; i += 1) {
          const t = i / ctx.sampleRate;
          const buildUp = i < preDelaySamples ? i / preDelaySamples : 1;
          const tailWindow = 1 - i / irLen;
          const decay = Math.exp(-t / 0.095) * tailWindow;
          const earlyBoost = i === earlyTapA ? 0.36 : i === earlyTapB ? 0.22 : 0;
          const raw = (Math.random() * 2 - 1) * (decay * buildUp + earlyBoost);
          lpState += lpAlpha * (raw - lpState);
          data[i] = lpState * 0.65;
        }
      }

      const reverbSend = ctx.createBiquadFilter();
      reverbSend.type = "lowpass";
      reverbSend.frequency.value = 2600;
      reverbSend.Q.value = 0.707;

      const convolver = ctx.createConvolver();
      convolver.buffer = irBuf;

      const reverbWetGain = ctx.createGain();
      reverbWetGain.gain.value = 0.13;

      reverbSend.connect(convolver);
      convolver.connect(reverbWetGain);
      reverbWetGain.connect(masterGain);

      this.#reverbSend = reverbSend;
      this.#convolver = convolver;
      this.#reverbWetGain = reverbWetGain;
    }

    const trafficFilter = ctx.createBiquadFilter();
    trafficFilter.type = "lowpass";
    trafficFilter.frequency.value = 180;
    trafficFilter.Q.value = 0.75;

    const trafficGain = ctx.createGain();
    trafficGain.gain.value = 0;

    trafficFilter.connect(trafficGain);
    trafficGain.connect(masterGain);

    this.#trafficFilter = trafficFilter;
    this.#trafficGain = trafficGain;

    const murmurFilter = ctx.createBiquadFilter();
    murmurFilter.type = "bandpass";
    murmurFilter.frequency.value = 340;
    murmurFilter.Q.value = 0.95;

    const murmurGain = ctx.createGain();
    murmurGain.gain.value = 0;

    murmurFilter.connect(murmurGain);
    murmurGain.connect(masterGain);

    this.#murmurFilter = murmurFilter;
    this.#murmurGain = murmurGain;

    const vinylFilter = ctx.createBiquadFilter();
    vinylFilter.type = "bandpass";
    vinylFilter.frequency.value = 1050;
    vinylFilter.Q.value = 0.85;

    const vinylGain = ctx.createGain();
    vinylGain.gain.value = 0;

    vinylFilter.connect(vinylGain);
    vinylGain.connect(masterGain);

    this.#vinylFilter = vinylFilter;
    this.#vinylGain = vinylGain;

    const onVisibility = () => {
      if (!this.#ctx) return;
      if (document.hidden) {
        this.#stopTrafficSourceImmediately();
        this.#stopMurmurSourceImmediately();
        this.#stopVinylSourceImmediately();
        if (this.#ctx.state === "running") {
          void this.#ctx.suspend();
        }
      } else if (!this.#muted) {
        if (this.#ctx.state === "suspended") {
          void this.#ctx.resume();
        }
        if (this.#vinylPlaying) {
          this.#ensureVinylSource();
        }
      }
    };
    this.#visibilityHandler = onVisibility;
    document.addEventListener("visibilitychange", onVisibility);
    if (document.hidden && ctx.state === "running") {
      void ctx.suspend();
    }
  }

  #activeContext(): AudioContext | null {
    const ctx = this.#ctx;
    if (this.#muted || document.hidden || !ctx || ctx.state !== "running") {
      return null;
    }
    return ctx;
  }

  #routeOutput(node: AudioNode, sendReverb: boolean): void {
    if (!this.#masterGain) return;
    node.connect(this.#masterGain);
    if (sendReverb && this.#reverbSend) {
      node.connect(this.#reverbSend);
    }
  }

  #createLowpassBus(
    ctx: AudioContext,
    start: number,
    freqStart: number,
    q: number,
    reverb: boolean,
  ): BiquadFilterNode {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(freqStart, start);
    filter.Q.setValueAtTime(q, start);
    this.#routeOutput(filter, reverb);
    return filter;
  }

  #playTone(spec: ToneSpec): OscillatorNode {
    const osc = spec.ctx.createOscillator();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.freqStart, spec.start);
    if (spec.freqMid !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        spec.freqMid.value,
        spec.start + spec.freqMid.timeOffset,
      );
    }
    if (spec.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(spec.freqEnd, spec.start + spec.duration);
    }

    const attack = Math.min(spec.attack, spec.duration * 0.45);
    const floor = Math.max(0.0001, spec.peak * 0.004);
    const gain = spec.ctx.createGain();
    gain.gain.setValueAtTime(0, spec.start);
    gain.gain.linearRampToValueAtTime(spec.peak, spec.start + attack);
    gain.gain.exponentialRampToValueAtTime(floor, spec.start + spec.duration);

    osc.connect(gain);
    if (spec.target !== undefined) {
      gain.connect(spec.target);
    } else {
      this.#routeOutput(gain, spec.reverb);
    }
    osc.start(spec.start);
    osc.stop(spec.start + spec.duration + 0.004);
    return osc;
  }

  #playFilteredNoise(spec: NoiseSpec): BiquadFilterNode {
    const source = spec.ctx.createBufferSource();
    source.buffer = spec.buffer;

    const filter = spec.ctx.createBiquadFilter();
    filter.type = spec.filterType;
    filter.frequency.setValueAtTime(spec.freqStart, spec.start);
    if (spec.freqMid !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        spec.freqMid.value,
        spec.start + spec.freqMid.timeOffset,
      );
    }
    if (spec.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(spec.freqEnd, spec.start + spec.duration);
    }
    filter.Q.setValueAtTime(spec.q, spec.start);

    const attack = Math.min(spec.attack, spec.duration * 0.45);
    const floor = Math.max(0.0001, spec.peak * 0.004);
    const gain = spec.ctx.createGain();
    gain.gain.setValueAtTime(0, spec.start);
    gain.gain.linearRampToValueAtTime(spec.peak, spec.start + attack);
    gain.gain.exponentialRampToValueAtTime(floor, spec.start + spec.duration);

    source.connect(filter);
    filter.connect(gain);
    if (spec.target !== undefined) {
      gain.connect(spec.target);
    } else {
      this.#routeOutput(gain, spec.reverb);
    }
    const maxOffset = Math.max(0, spec.buffer.duration - spec.duration);
    source.start(spec.start, Math.random() * maxOffset, spec.duration);
    return filter;
  }

  #ensureTrafficSource(): void {
    if (!this.#ctx || !this.#noiseBuffer || !this.#trafficFilter) return;
    if (this.#trafficStopTimer !== null) {
      window.clearTimeout(this.#trafficStopTimer);
      this.#trafficStopTimer = null;
    }
    if (this.#trafficSource) return;
    const src = this.#ctx.createBufferSource();
    src.buffer = this.#noiseBuffer;
    src.loop = true;
    src.connect(this.#trafficFilter);
    src.start(this.#ctx.currentTime, Math.random() * 4);
    this.#trafficSource = src;
  }

  #stopTrafficSourceImmediately(): void {
    if (this.#trafficStopTimer !== null) {
      window.clearTimeout(this.#trafficStopTimer);
      this.#trafficStopTimer = null;
    }
    if (this.#trafficGain && this.#ctx) {
      this.#trafficGain.gain.cancelScheduledValues(this.#ctx.currentTime);
      this.#trafficGain.gain.setValueAtTime(0, this.#ctx.currentTime);
    }
    if (this.#trafficSource) {
      try {
        this.#trafficSource.stop();
      } catch {
      }
      this.#trafficSource.disconnect();
      this.#trafficSource = null;
    }
  }

  #scheduleTrafficStop(): void {
    if (!this.#trafficSource || this.#trafficStopTimer !== null) return;
    this.#trafficStopTimer = window.setTimeout(() => {
      this.#trafficStopTimer = null;
      this.#stopTrafficSourceImmediately();
    }, 450);
  }

  #ensureMurmurSource(): void {
    if (!this.#ctx || !this.#noiseBuffer || !this.#murmurFilter) return;
    if (this.#murmurStopTimer !== null) {
      window.clearTimeout(this.#murmurStopTimer);
      this.#murmurStopTimer = null;
    }
    if (this.#murmurSource) return;
    const src = this.#ctx.createBufferSource();
    src.buffer = this.#noiseBuffer;
    src.loop = true;
    src.connect(this.#murmurFilter);
    src.start(this.#ctx.currentTime, Math.random() * 4);
    this.#murmurSource = src;
  }

  #stopMurmurSourceImmediately(): void {
    if (this.#murmurStopTimer !== null) {
      window.clearTimeout(this.#murmurStopTimer);
      this.#murmurStopTimer = null;
    }
    if (this.#murmurGain && this.#ctx) {
      this.#murmurGain.gain.cancelScheduledValues(this.#ctx.currentTime);
      this.#murmurGain.gain.setValueAtTime(0, this.#ctx.currentTime);
    }
    if (this.#murmurSource) {
      try {
        this.#murmurSource.stop();
      } catch {
      }
      this.#murmurSource.disconnect();
      this.#murmurSource = null;
    }
  }

  #scheduleMurmurStop(): void {
    if (!this.#murmurSource || this.#murmurStopTimer !== null) return;
    this.#murmurStopTimer = window.setTimeout(() => {
      this.#murmurStopTimer = null;
      this.#stopMurmurSourceImmediately();
    }, 450);
  }

  #ensureVinylSource(): void {
    if (!this.#ctx || !this.#noiseBuffer || !this.#vinylFilter || !this.#vinylGain) return;
    if (this.#muted || document.hidden || this.#ctx.state === "closed") return;
    if (this.#vinylSource) return;
    const now = this.#ctx.currentTime;
    const src = this.#ctx.createBufferSource();
    src.buffer = this.#noiseBuffer;
    src.loop = true;
    src.connect(this.#vinylFilter);
    src.start(now, Math.random() * 4);
    this.#vinylGain.gain.cancelScheduledValues(now);
    this.#vinylGain.gain.setValueAtTime(0, now);
    this.#vinylGain.gain.setTargetAtTime(0.0075, now, 0.22);
    this.#vinylSource = src;
  }

  #stopVinylSourceImmediately(): void {
    if (this.#vinylGain && this.#ctx) {
      this.#vinylGain.gain.cancelScheduledValues(this.#ctx.currentTime);
      this.#vinylGain.gain.setValueAtTime(0, this.#ctx.currentTime);
    }
    if (this.#vinylSource) {
      try {
        this.#vinylSource.stop();
      } catch {
      }
      this.#vinylSource.disconnect();
      this.#vinylSource = null;
    }
  }

  setMuted(muted: boolean): void {
    this.#muted = muted;
    if (muted) {
      this.#stopTrafficSourceImmediately();
      this.#stopMurmurSourceImmediately();
      this.#stopVinylSourceImmediately();
      if (this.#ctx && this.#ctx.state === "running") {
        void this.#ctx.suspend();
      }
    } else if (!document.hidden && this.#ctx) {
      if (this.#ctx.state === "suspended") {
        void this.#ctx.resume();
      }
      if (this.#vinylPlaying) {
        this.#ensureVinylSource();
      }
    }
  }

  isMuted(): boolean {
    return this.#muted;
  }

  playFootstep(surface: "wood" | "stone"): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const pitch = 0.92 + Math.random() * 0.16;
    const vel = 0.9 + Math.random() * 0.2;
    const toeDelay = 0.015 + Math.random() * 0.006;

    if (surface === "wood") {
      this.#playTone({
        ctx,
        type: "sine",
        start: now,
        duration: 0.036,
        freqStart: 118 * pitch,
        freqEnd: 62 * pitch,
        peak: 0.026 * vel,
        attack: 0.002,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.024,
        freqStart: 430 * pitch,
        freqEnd: 290 * pitch,
        q: 2.1,
        peak: 0.015 * vel,
        attack: 0.0018,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + toeDelay,
        duration: 0.018,
        freqStart: 980 * pitch,
        q: 1.5,
        peak: 0.006 * vel,
        attack: 0.0015,
        reverb: false,
      });
      return;
    }

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.024,
      freqStart: 168 * pitch,
      freqEnd: 88 * pitch,
      peak: 0.018 * vel,
      attack: 0.0015,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.02,
      freqStart: 1620 * pitch,
      freqEnd: 1180 * pitch,
      q: 2.0,
      peak: 0.012 * vel,
      attack: 0.0012,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + toeDelay,
      duration: 0.015,
      freqStart: 2750 * pitch,
      q: 1.6,
      peak: 0.0052 * vel,
      attack: 0.001,
      reverb: true,
    });
  }

  playSitSound(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.14,
      freqStart: 104,
      freqEnd: 48,
      peak: 0.042,
      attack: 0.008,
      reverb: false,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: now + 0.014,
      duration: 0.075,
      freqStart: 192,
      freqEnd: 134,
      peak: 0.012,
      attack: 0.008,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#noiseBuffer,
      filterType: "lowpass",
      start: now,
      duration: 0.165,
      freqStart: 760,
      freqEnd: 210,
      q: 0.9,
      peak: 0.03,
      attack: 0.026,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.018,
      duration: 0.095,
      freqStart: 1420,
      freqEnd: 880,
      q: 1.3,
      peak: 0.011,
      attack: 0.016,
      reverb: true,
    });
  }

  playStandSound(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.088,
      freqStart: 58,
      freqEnd: 108,
      peak: 0.024,
      attack: 0.008,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#noiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.098,
      freqStart: 680,
      freqEnd: 1480,
      q: 1.2,
      peak: 0.021,
      attack: 0.018,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.016,
      duration: 0.068,
      freqStart: 1550,
      freqEnd: 2280,
      q: 1.4,
      peak: 0.0095,
      attack: 0.012,
      reverb: true,
    });
  }

  playKeyClick(volume = 1, variant?: "key" | "space" | "enter" | "mouse"): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer || !Number.isFinite(volume) || volume <= 0.001) {
      return;
    }
    const v = Math.min(1.4, volume);
    const now = ctx.currentTime;
    const kind =
      variant ??
      (Math.random() < 0.14
        ? "space"
        : Math.random() < 0.09
          ? "enter"
          : Math.random() < 0.08
            ? "mouse"
            : "key");
    const pitch = 0.9 + Math.random() * 0.2;

    if (kind === "mouse") {
      this.#playTone({
        ctx,
        type: "triangle",
        start: now,
        duration: 0.009,
        freqStart: 780 * pitch,
        freqEnd: 410 * pitch,
        peak: 0.018 * v,
        attack: 0.0006,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.0065,
        freqStart: 3450 * pitch,
        q: 2.3,
        peak: 0.036 * v,
        attack: 0.0005,
        reverb: false,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + 0.04,
        duration: 0.0055,
        freqStart: 2750 * pitch,
        q: 2.1,
        peak: 0.017 * v,
        attack: 0.0005,
        reverb: false,
      });
      return;
    }

    const thockStart = kind === "space" ? 195 : kind === "enter" ? 245 : 310;
    const thockEnd = kind === "space" ? 96 : kind === "enter" ? 124 : 162;
    const thockDur = kind === "space" ? 0.028 : kind === "enter" ? 0.023 : 0.018;
    const thockPeak = (kind === "space" ? 0.066 : kind === "enter" ? 0.056 : 0.044) * v;
    const stemFreq = kind === "space" ? 1480 : kind === "enter" ? 1780 : 2150;
    const stemPeak = (kind === "space" ? 0.044 : kind === "enter" ? 0.046 : 0.042) * v;

    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: thockDur,
      freqStart: thockStart * pitch,
      freqEnd: thockEnd * pitch,
      peak: thockPeak,
      attack: 0.001,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.009,
      freqStart: stemFreq * pitch,
      freqEnd: stemFreq * 0.78 * pitch,
      q: 1.45,
      peak: stemPeak,
      attack: 0.0006,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.026 + Math.random() * 0.01,
      duration: 0.006,
      freqStart: 2350 * pitch,
      q: 1.7,
      peak: 0.014 * v,
      attack: 0.0005,
      reverb: false,
    });
  }

  playShoutPop(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const base = 275 + Math.random() * 75;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.088,
      freqStart: base,
      freqMid: { value: base * 1.92, timeOffset: 0.036 },
      freqEnd: base * 1.62,
      peak: 0.046,
      attack: 0.003,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.044,
      freqStart: base * 2,
      freqEnd: base * 3.1,
      peak: 0.014,
      attack: 0.002,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.012,
      freqStart: 1380,
      q: 2.2,
      peak: 0.013,
      attack: 0.001,
      reverb: true,
    });
  }

  playTeleportSound(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.34,
      freqStart: 320,
      freqMid: { value: 2100, timeOffset: 0.17 },
      freqEnd: 680,
      q: 1.15,
      peak: 0.038,
      attack: 0.075,
      reverb: true,
    });

    const bus = this.#createLowpassBus(ctx, now, 1450, 0.85, true);
    bus.frequency.exponentialRampToValueAtTime(3900, now + 0.16);
    bus.frequency.exponentialRampToValueAtTime(1750, now + 0.38);

    const chord = [349.23, 440, 523.25, 659.25, 783.99];
    for (let i = 0; i < chord.length; i += 1) {
      const freq = chord[i];
      if (freq === undefined) continue;
      const noteStart = now + i * 0.016;
      this.#playTone({
        ctx,
        type: i % 2 === 0 ? "sine" : "triangle",
        start: noteStart,
        duration: 0.32 - i * 0.018,
        freqStart: freq * 0.975,
        freqEnd: freq * 1.004,
        peak: 0.024,
        attack: 0.022,
        reverb: true,
        target: bus,
      });
    }
  }

  playErrorSparkSound(volume = 0.7): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer || !Number.isFinite(volume) || volume <= 0.001) return;
    const v = Math.min(1.4, volume);
    const now = ctx.currentTime;
    const pitch = 124 + Math.random() * 24;

    const metalBus = ctx.createBiquadFilter();
    metalBus.type = "bandpass";
    metalBus.frequency.setValueAtTime(1180, now);
    metalBus.Q.setValueAtTime(2.2, now);
    this.#routeOutput(metalBus, true);

    this.#playTone({
      ctx,
      type: "sawtooth",
      start: now,
      duration: 0.078,
      freqStart: pitch,
      freqEnd: pitch * 0.76,
      peak: 0.032 * v,
      attack: 0.002,
      reverb: true,
      target: metalBus,
    });
    this.#playTone({
      ctx,
      type: "square",
      start: now + 0.004,
      duration: 0.056,
      freqStart: pitch * 2.74,
      freqEnd: pitch * 2.28,
      peak: 0.018 * v,
      attack: 0.0015,
      reverb: true,
      target: metalBus,
    });

    const offsets = [0, 0.019, 0.044, 0.076];
    for (const offset of offsets) {
      const sparkStart = now + offset + Math.random() * 0.006;
      const sparkFreq = 2850 + Math.random() * 2050;
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: sparkStart,
        duration: 0.011 + Math.random() * 0.006,
        freqStart: sparkFreq,
        q: 3.0,
        peak: 0.056 * v,
        attack: 0.0007,
        reverb: true,
      });
    }
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now + 0.015,
      duration: 0.068,
      freqStart: 3900,
      freqEnd: 2400,
      q: 1.6,
      peak: 0.016 * v,
      attack: 0.006,
      reverb: true,
    });
  }

  playSlotSpinStart(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.068,
      freqStart: 148,
      freqEnd: 54,
      peak: 0.068,
      attack: 0.002,
      reverb: false,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.04,
      freqStart: 690,
      freqEnd: 410,
      peak: 0.034,
      attack: 0.0015,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.019,
      freqStart: 1280,
      q: 2.2,
      peak: 0.042,
      attack: 0.001,
      reverb: true,
    });

    const springBus = this.#createLowpassBus(ctx, now + 0.042, 2100, 0.9, true);
    this.#playTone({
      ctx,
      type: "triangle",
      start: now + 0.045,
      duration: 0.165,
      freqStart: 330,
      freqEnd: 790,
      peak: 0.018,
      attack: 0.015,
      reverb: true,
      target: springBus,
    });

    const ratchetTimes = [0.048, 0.076, 0.102, 0.126, 0.148, 0.168];
    for (let i = 0; i < ratchetTimes.length; i += 1) {
      const offset = ratchetTimes[i];
      if (offset === undefined) continue;
      const toothStart = now + offset;
      const toothFreq = 960 + i * 220;
      this.#playTone({
        ctx,
        type: "triangle",
        start: toothStart,
        duration: 0.014,
        freqStart: toothFreq,
        freqEnd: toothFreq * 0.72,
        peak: 0.022,
        attack: 0.0008,
        reverb: true,
        target: springBus,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: toothStart,
        duration: 0.009,
        freqStart: 1850 + i * 240,
        q: 2.6,
        peak: 0.026,
        attack: 0.0006,
        reverb: true,
      });
    }
  }

  playSlotTick(step = 0): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const clampedStep = Number.isFinite(step) ? Math.max(-12, Math.min(36, step)) : 0;
    const ratio = Math.pow(2, clampedStep / 28);

    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.018,
      freqStart: 420 * ratio,
      freqEnd: 230 * ratio,
      peak: 0.042,
      attack: 0.0008,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.012,
      freqStart: 1380 * ratio,
      freqEnd: 960 * ratio,
      peak: 0.022,
      attack: 0.0006,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.008,
      freqStart: 2350 * ratio,
      q: 2.4,
      peak: 0.028,
      attack: 0.0005,
      reverb: true,
    });
  }

  playSlotJackpot(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    const brassBus = this.#createLowpassBus(ctx, now, 3200, 0.85, true);
    this.#playTone({
      ctx,
      type: "triangle",
      start: now,
      duration: 0.62,
      freqStart: 261.63,
      peak: 0.046,
      attack: 0.012,
      reverb: true,
      target: brassBus,
    });

    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i];
      if (freq === undefined) continue;
      const start = now + i * 0.048;
      this.#playTone({
        ctx,
        type: "triangle",
        start,
        duration: 0.52,
        freqStart: freq,
        peak: 0.035,
        attack: 0.008,
        reverb: true,
        target: brassBus,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start,
        duration: 0.2,
        freqStart: freq * 2,
        peak: 0.015,
        attack: 0.004,
        reverb: true,
      });
    }

    for (let i = 0; i < 8; i += 1) {
      const coinStart = now + 0.085 + i * 0.058 + Math.random() * 0.016;
      const coinFreq = 2680 + (i % 4) * 340 + Math.random() * 140;
      this.#playTone({
        ctx,
        type: "sine",
        start: coinStart,
        duration: 0.075,
        freqStart: coinFreq,
        peak: 0.018,
        attack: 0.001,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: coinStart,
        duration: 0.018,
        freqStart: 3950 + (i % 3) * 380,
        q: 3.2,
        peak: 0.02,
        attack: 0.0008,
        reverb: true,
      });
    }
  }

  playSlotWin(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const chimeBus = this.#createLowpassBus(ctx, now, 3400, 0.75, true);
    const notes = [523.25, 659.25, 783.99];

    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i];
      if (freq === undefined) continue;
      const start = now + i * 0.076;
      const dur = i === 2 ? 0.38 : 0.26;
      this.#playTone({
        ctx,
        type: "sine",
        start,
        duration: dur,
        freqStart: freq,
        peak: 0.044,
        attack: 0.005,
        reverb: true,
        target: chimeBus,
      });
      this.#playTone({
        ctx,
        type: "triangle",
        start,
        duration: 0.055,
        freqStart: freq * 2,
        peak: 0.014,
        attack: 0.002,
        reverb: true,
        target: chimeBus,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start,
        duration: 0.009,
        freqStart: 1850 + i * 220,
        q: 2.0,
        peak: 0.012,
        attack: 0.0008,
        reverb: true,
      });
    }
  }

  playSlotLose(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const tones = [
      { start: now, freqStart: 196, freqEnd: 191, duration: 0.15 },
      { start: now + 0.128, freqStart: 146.83, freqEnd: 138.5, duration: 0.24 },
    ];

    for (const tone of tones) {
      this.#playTone({
        ctx,
        type: "sine",
        start: tone.start,
        duration: tone.duration,
        freqStart: tone.freqStart,
        freqEnd: tone.freqEnd,
        peak: 0.064,
        attack: 0.004,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: tone.start,
        duration: 0.038,
        freqStart: tone.freqStart * 3.98,
        peak: 0.016,
        attack: 0.0015,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: tone.start,
        duration: 0.014,
        freqStart: 540,
        q: 1.8,
        peak: 0.022,
        attack: 0.0012,
        reverb: true,
      });
    }
  }

  playEspressoSteam(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    const steamCeil = this.#createLowpassBus(ctx, now, 4100, 0.7, true);
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.76,
      freqStart: 1450,
      freqMid: { value: 2720, timeOffset: 0.28 },
      freqEnd: 1780,
      q: 1.15,
      peak: 0.04,
      attack: 0.068,
      reverb: true,
      target: steamCeil,
    });

    const bubbleOffsets = [0.09, 0.185, 0.29, 0.395, 0.51, 0.625];
    for (const offset of bubbleOffsets) {
      const start = now + offset + Math.random() * 0.022;
      const baseFreq = 250 + Math.random() * 160;
      this.#playTone({
        ctx,
        type: "sine",
        start,
        duration: 0.028 + Math.random() * 0.008,
        freqStart: baseFreq,
        freqEnd: baseFreq * 2.1,
        peak: 0.019,
        attack: 0.003,
        reverb: true,
      });
    }
  }

  playPaperRustle(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    const strokes = [
      { offset: 0, duration: 0.075, freqStart: 1320, freqEnd: 2380, peak: 0.028 },
      { offset: 0.062, duration: 0.088, freqStart: 2150, freqEnd: 1420, peak: 0.03 },
      { offset: 0.138, duration: 0.064, freqStart: 1620, freqEnd: 2520, peak: 0.024 },
    ];
    for (const stroke of strokes) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + stroke.offset,
        duration: stroke.duration,
        freqStart: stroke.freqStart,
        freqEnd: stroke.freqEnd,
        q: 1.35,
        peak: stroke.peak,
        attack: 0.012,
        reverb: true,
      });
    }

    const clinkStart = now + 0.105;
    this.#playTone({
      ctx,
      type: "sine",
      start: clinkStart,
      duration: 0.115,
      freqStart: 2180,
      peak: 0.017,
      attack: 0.001,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: clinkStart,
      duration: 0.065,
      freqStart: 3490,
      peak: 0.009,
      attack: 0.0008,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: clinkStart,
      duration: 0.007,
      freqStart: 2650,
      q: 2.5,
      peak: 0.014,
      attack: 0.0006,
      reverb: true,
    });
  }

  playBookFlip(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    for (let i = 0; i < 4; i += 1) {
      const start = now + i * 0.046 + Math.random() * 0.006;
      const taper = 1 - i * 0.08;
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start,
        duration: 0.034,
        freqStart: (2380 + i * 90) * (0.95 + Math.random() * 0.1),
        freqEnd: 1320,
        q: 1.7,
        peak: 0.029 * taper,
        attack: 0.003,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: start + 0.004,
        duration: 0.026,
        freqStart: 620,
        q: 1.2,
        peak: 0.011 * taper,
        attack: 0.003,
        reverb: false,
      });
    }
  }

  playPlantRustle(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#noiseBuffer || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playFilteredNoise({
      ctx,
      buffer: this.#noiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.17,
      freqStart: 480,
      freqEnd: 320,
      q: 1.1,
      peak: 0.014,
      attack: 0.028,
      reverb: true,
    });

    const leaves = [
      { offset: 0, duration: 0.11, freqStart: 1550, freqEnd: 2650, peak: 0.021 },
      { offset: 0.052, duration: 0.125, freqStart: 2750, freqEnd: 1850, peak: 0.024 },
      { offset: 0.112, duration: 0.105, freqStart: 1950, freqEnd: 2850, peak: 0.018 },
    ];
    for (const leaf of leaves) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + leaf.offset,
        duration: leaf.duration,
        freqStart: leaf.freqStart,
        freqEnd: leaf.freqEnd,
        q: 1.25,
        peak: leaf.peak,
        attack: 0.024,
        reverb: true,
      });
    }
  }

  playLampSwitch(on: boolean): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    if (on) {
      this.#playTone({
        ctx,
        type: "triangle",
        start: now,
        duration: 0.014,
        freqStart: 920,
        freqEnd: 540,
        peak: 0.034,
        attack: 0.0007,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.008,
        freqStart: 2920,
        q: 2.4,
        peak: 0.04,
        attack: 0.0005,
        reverb: true,
      });

      const latchStart = now + 0.026;
      this.#playTone({
        ctx,
        type: "triangle",
        start: latchStart,
        duration: 0.017,
        freqStart: 1380,
        freqEnd: 860,
        peak: 0.042,
        attack: 0.0007,
        reverb: true,
      });
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: latchStart,
        duration: 0.009,
        freqStart: 3580,
        q: 2.5,
        peak: 0.046,
        attack: 0.0005,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: latchStart,
        duration: 0.035,
        freqStart: 240,
        freqEnd: 320,
        peak: 0.011,
        attack: 0.004,
        reverb: true,
      });
      return;
    }

    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.0065,
      freqStart: 2100,
      q: 2.1,
      peak: 0.02,
      attack: 0.0005,
      reverb: true,
    });
    const restStart = now + 0.016;
    this.#playTone({
      ctx,
      type: "triangle",
      start: restStart,
      duration: 0.022,
      freqStart: 640,
      freqEnd: 310,
      peak: 0.044,
      attack: 0.0008,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "sine",
      start: restStart,
      duration: 0.026,
      freqStart: 188,
      freqEnd: 94,
      peak: 0.03,
      attack: 0.001,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: restStart,
      duration: 0.011,
      freqStart: 1820,
      q: 2.0,
      peak: 0.036,
      attack: 0.0007,
      reverb: true,
    });
  }

  playWhiteboardDraw(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    const strokes = [
      { offset: 0, duration: 0.072, freqStart: 1280, freqEnd: 2150, peak: 0.026 },
      { offset: 0.088, duration: 0.066, freqStart: 2220, freqEnd: 1440, peak: 0.028 },
      { offset: 0.168, duration: 0.044, freqStart: 1760, freqEnd: 2420, peak: 0.023 },
    ];
    for (const stroke of strokes) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + stroke.offset,
        duration: stroke.duration,
        freqStart: stroke.freqStart,
        freqEnd: stroke.freqEnd,
        q: 3.5,
        peak: stroke.peak,
        attack: 0.008,
        reverb: true,
      });
    }
    this.#playTone({
      ctx,
      type: "sine",
      start: now + 0.008,
      duration: 0.055,
      freqStart: 1680,
      freqEnd: 2080,
      peak: 0.0055,
      attack: 0.01,
      reverb: true,
    });
  }

  playArcadeCoin(): void {
    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.042,
      freqStart: 2480,
      peak: 0.028,
      attack: 0.001,
      reverb: true,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.012,
      freqStart: 3400,
      q: 2.8,
      peak: 0.032,
      attack: 0.0007,
      reverb: true,
    });

    const chuteStart = now + 0.056;
    this.#playTone({
      ctx,
      type: "sine",
      start: chuteStart,
      duration: 0.068,
      freqStart: 3120,
      peak: 0.03,
      attack: 0.001,
      reverb: true,
    });
    this.#playTone({
      ctx,
      type: "triangle",
      start: chuteStart,
      duration: 0.028,
      freqStart: 320,
      freqEnd: 145,
      peak: 0.036,
      attack: 0.001,
      reverb: false,
    });

    const chipBus = this.#createLowpassBus(ctx, now + 0.1, 2900, 0.8, true);
    const notes = [659.25, 783.99, 987.77, 1318.51];
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i];
      if (freq === undefined) continue;
      const start = now + 0.105 + i * 0.05;
      const duration = i === 3 ? 0.165 : 0.052;
      this.#playTone({
        ctx,
        type: "square",
        start,
        duration,
        freqStart: freq,
        peak: 0.032,
        attack: 0.002,
        reverb: true,
        target: chipBus,
      });
    }
  }

  playVinylToggle(playing: boolean): void {
    if (!playing) {
      this.#vinylPlaying = false;
      this.#stopVinylSourceImmediately();
      const ctx = this.#activeContext();
      if (!ctx || !this.#whiteNoiseBuffer) return;
      const now = ctx.currentTime;

      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now,
        duration: 0.01,
        freqStart: 2150,
        q: 2.2,
        peak: 0.026,
        attack: 0.0006,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now,
        duration: 0.022,
        freqStart: 340,
        freqEnd: 180,
        peak: 0.024,
        attack: 0.001,
        reverb: true,
      });
      this.#playTone({
        ctx,
        type: "sine",
        start: now + 0.038,
        duration: 0.032,
        freqStart: 112,
        freqEnd: 62,
        peak: 0.02,
        attack: 0.002,
        reverb: false,
      });
      return;
    }

    const ctx = this.#activeContext();
    if (!ctx || !this.#whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    this.#vinylPlaying = true;
    this.#stopVinylSourceImmediately();
    this.#ensureVinylSource();

    this.#playTone({
      ctx,
      type: "sine",
      start: now,
      duration: 0.055,
      freqStart: 122,
      freqEnd: 46,
      peak: 0.052,
      attack: 0.002,
      reverb: false,
    });
    this.#playFilteredNoise({
      ctx,
      buffer: this.#whiteNoiseBuffer,
      filterType: "bandpass",
      start: now,
      duration: 0.009,
      freqStart: 2350,
      q: 2.6,
      peak: 0.028,
      attack: 0.0006,
      reverb: true,
    });

    const popOffsets = [0.028, 0.095, 0.21, 0.36];
    for (const offset of popOffsets) {
      this.#playFilteredNoise({
        ctx,
        buffer: this.#whiteNoiseBuffer,
        filterType: "bandpass",
        start: now + offset,
        duration: 0.0055,
        freqStart: 1950 + Math.random() * 1100,
        q: 2.8,
        peak: 0.016,
        attack: 0.0005,
        reverb: true,
      });
    }

    const rhodesBus = this.#createLowpassBus(ctx, now + 0.05, 1150, 0.9, true);
    rhodesBus.frequency.exponentialRampToValueAtTime(1620, now + 0.26);
    rhodesBus.frequency.exponentialRampToValueAtTime(920, now + 0.92);

    const chord = [174.61, 220, 261.63, 329.63, 392];
    for (let i = 0; i < chord.length; i += 1) {
      const freq = chord[i];
      if (freq === undefined) continue;
      const start = now + 0.055 + i * 0.016;
      this.#playTone({
        ctx,
        type: "sine",
        start,
        duration: 0.82 - i * 0.025,
        freqStart: freq * 1.003,
        freqMid: { value: freq * 0.997, timeOffset: 0.36 },
        freqEnd: freq * 1.001,
        peak: 0.026,
        attack: 0.045,
        reverb: true,
        target: rhodesBus,
      });
      this.#playTone({
        ctx,
        type: "triangle",
        start,
        duration: 0.11,
        freqStart: freq * 2,
        peak: 0.009,
        attack: 0.004,
        reverb: true,
        target: rhodesBus,
      });
    }
  }

  updateTraffic(closestCarDistWorld: number, distToOuterEdgeWorld = 99): void {
    if (!this.#ctx || !this.#trafficGain || !this.#trafficFilter) return;
    if (
      this.#muted ||
      document.hidden ||
      this.#ctx.state !== "running" ||
      distToOuterEdgeWorld >= 5.5 ||
      closestCarDistWorld >= 18
    ) {
      this.#trafficGain.gain.setTargetAtTime(0, this.#ctx.currentTime, 0.08);
      this.#scheduleTrafficStop();
      return;
    }
    this.#ensureTrafficSource();
    const edgeFactor = Math.max(0, Math.min(1, 1 - distToOuterEdgeWorld / 5.5));
    const carFactor = Math.max(0, Math.min(1, 1 - (closestCarDistWorld - 4) / 14));
    const targetGain = edgeFactor * (0.18 + 0.82 * carFactor * carFactor) * 0.036;
    const targetFreq = 180 + carFactor * 340;
    this.#trafficGain.gain.setTargetAtTime(targetGain, this.#ctx.currentTime, 0.14);
    this.#trafficFilter.frequency.setTargetAtTime(targetFreq, this.#ctx.currentTime, 0.14);
  }

  updateOfficeMurmur(workingAgentsNearby: number, closestDistWorld: number): void {
    if (!this.#ctx || !this.#murmurGain || !this.#murmurFilter) return;
    if (
      this.#muted ||
      document.hidden ||
      this.#ctx.state !== "running" ||
      workingAgentsNearby < 2 ||
      closestDistWorld >= 16
    ) {
      this.#murmurGain.gain.setTargetAtTime(0, this.#ctx.currentTime, 0.14);
      this.#scheduleMurmurStop();
      return;
    }
    this.#ensureMurmurSource();
    const crowd = Math.min(1, (workingAgentsNearby - 1) / 5);
    const prox = Math.max(0, Math.min(1, 1 - closestDistWorld / 16));
    const targetGain = (0.004 + crowd * 0.012) * (0.35 + 0.65 * prox);
    const targetFreq = 260 + crowd * 220;
    this.#murmurGain.gain.setTargetAtTime(targetGain, this.#ctx.currentTime, 0.25);
    this.#murmurFilter.frequency.setTargetAtTime(targetFreq, this.#ctx.currentTime, 0.25);
  }

  dispose(): void {
    if (this.#visibilityHandler) {
      document.removeEventListener("visibilitychange", this.#visibilityHandler);
      this.#visibilityHandler = null;
    }
    this.#vinylPlaying = false;
    this.#stopTrafficSourceImmediately();
    this.#stopMurmurSourceImmediately();
    this.#stopVinylSourceImmediately();
    if (this.#ctx) {
      void this.#ctx.close();
      this.#ctx = null;
      this.#masterGain = null;
      this.#compressor = null;
      this.#reverbSend = null;
      this.#convolver = null;
      this.#reverbWetGain = null;
      this.#trafficGain = null;
      this.#trafficFilter = null;
      this.#murmurGain = null;
      this.#murmurFilter = null;
      this.#vinylGain = null;
      this.#vinylFilter = null;
      this.#noiseBuffer = null;
      this.#whiteNoiseBuffer = null;
    }
  }
}
