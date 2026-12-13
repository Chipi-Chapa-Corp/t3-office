export class OfficeSoundEngine {
  #ctx: AudioContext | null = null;
  #muted = false;
  #trafficSource: AudioBufferSourceNode | null = null;
  #trafficGain: GainNode | null = null;
  #trafficFilter: BiquadFilterNode | null = null;
  #trafficStopTimer: number | null = null;
  #murmurSource: AudioBufferSourceNode | null = null;
  #murmurGain: GainNode | null = null;
  #murmurFilter: BiquadFilterNode | null = null;
  #murmurStopTimer: number | null = null;
  #noiseBuffer: AudioBuffer | null = null;
  #visibilityHandler: (() => void) | null = null;

  unlock(): void {
    if (this.#ctx) {
      if (!document.hidden && !this.#muted && this.#ctx.state === "suspended") {
        void this.#ctx.resume();
      }
      return;
    }
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.#ctx = ctx;

    const len = ctx.sampleRate * 6;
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
      ch[tailIdx] = ch[tailIdx]! * (1 - w) + ch[i]! * w;
    }
    this.#noiseBuffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    filter.connect(gain);
    gain.connect(ctx.destination);

    this.#trafficFilter = filter;
    this.#trafficGain = gain;

    const murmurFilter = ctx.createBiquadFilter();
    murmurFilter.type = "bandpass";
    murmurFilter.frequency.value = 340;
    murmurFilter.Q.value = 1.1;

    const murmurGain = ctx.createGain();
    murmurGain.gain.value = 0;

    murmurFilter.connect(murmurGain);
    murmurGain.connect(ctx.destination);

    this.#murmurFilter = murmurFilter;
    this.#murmurGain = murmurGain;

    const onVisibility = () => {
      if (!this.#ctx) return;
      if (document.hidden) {
        this.#stopTrafficSourceImmediately();
        this.#stopMurmurSourceImmediately();
        if (this.#ctx.state === "running") {
          void this.#ctx.suspend();
        }
      } else if (!this.#muted && this.#ctx.state === "suspended") {
        void this.#ctx.resume();
      }
    };
    this.#visibilityHandler = onVisibility;
    document.addEventListener("visibilitychange", onVisibility);
    if (document.hidden && ctx.state === "running") {
      void ctx.suspend();
    }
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
    src.start(0, Math.random() * 4);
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
    src.start(0, Math.random() * 4);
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

  setMuted(muted: boolean): void {
    this.#muted = muted;
    if (muted) {
      this.#stopTrafficSourceImmediately();
      this.#stopMurmurSourceImmediately();
      if (this.#ctx && this.#ctx.state === "running") {
        void this.#ctx.suspend();
      }
    } else if (!document.hidden && this.#ctx && this.#ctx.state === "suspended") {
      void this.#ctx.resume();
    }
  }

  isMuted(): boolean {
    return this.#muted;
  }

  playFootstep(surface: "wood" | "stone"): void {
    if (this.#muted || !this.#ctx || this.#ctx.state !== "running") return;
    const ctx = this.#ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const baseFreq = surface === "wood" ? 260 : 380;
    const jitter = 0.92 + Math.random() * 0.16;
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.024);

    gain.gain.setValueAtTime(surface === "wood" ? 0.0065 : 0.005, now);
    gain.gain.exponentialRampToValueAtTime(0.0002, now + 0.028);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);

    if (this.#noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.#noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = surface === "wood" ? 950 * jitter : 1650 * jitter;
      bp.Q.value = 2.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0045, now);
      ng.gain.exponentialRampToValueAtTime(0.0002, now + 0.028);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      n.start(now, Math.random() * 1.5, 0.032);
    }
  }

  playSitSound(): void {
    if (this.#muted || !this.#ctx || this.#ctx.state !== "running") return;
    const ctx = this.#ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);

    gain.gain.setValueAtTime(0.028, now);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    if (this.#noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.#noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(520, now);
      lp.frequency.exponentialRampToValueAtTime(190, now + 0.14);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.002, now);
      ng.gain.linearRampToValueAtTime(0.022, now + 0.025);
      ng.gain.exponentialRampToValueAtTime(0.0004, now + 0.14);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(ctx.destination);
      n.start(now, Math.random() * 1.5, 0.15);
    }
  }

  playStandSound(): void {
    if (this.#muted || !this.#ctx || this.#ctx.state !== "running" || !this.#noiseBuffer) return;
    const ctx = this.#ctx;
    const now = ctx.currentTime;

    const n = ctx.createBufferSource();
    n.buffer = this.#noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(1800, now + 0.065);
    bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.014, now + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.0003, now + 0.065);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now, Math.random() * 1.5, 0.07);
  }

  playKeyClick(volume = 1, variant?: "key" | "space" | "enter" | "mouse"): void {
    if (this.#muted || document.hidden || !this.#ctx || this.#ctx.state !== "running" || volume <= 0.001) return;
    const ctx = this.#ctx;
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
    const pitch = 0.84 + Math.random() * 0.34;

    if (kind === "mouse") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1450 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.014);
      gain.gain.setValueAtTime(0.036 * volume, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.0005 * volume), now + 0.016);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.018);
      return;
    }

    const baseFreq = kind === "space" ? 310 : kind === "enter" ? 390 : 520;
    const endFreq = kind === "space" ? 95 : kind === "enter" ? 115 : 145;
    const dur = kind === "space" ? 0.034 : 0.026;
    const noiseFreq = kind === "space" ? 1650 : kind === "enter" ? 2100 : 2750;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === "space" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(baseFreq * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    gain.gain.setValueAtTime((kind === "space" ? 0.062 : 0.052) * volume, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.0006 * volume), now + dur + 0.004);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.008);

    if (this.#noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.#noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.value = noiseFreq * pitch;
      hp.Q.value = kind === "space" ? 1.5 : 2.1;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime((kind === "space" ? 0.036 : 0.044) * volume, now);
      ng.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.0005 * volume), now + 0.022);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(ctx.destination);
      n.start(now, Math.random() * 1.5, 0.028);
    }
  }

  #playBandpassNoise(
    ctx: AudioContext,
    buffer: AudioBuffer,
    start: number,
    duration: number,
    frequency: number,
    q: number,
    peak: number,
    attack: number,
  ): BiquadFilterNode {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(frequency, start);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(peak * 0.005, start + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start, Math.random() * (buffer.duration - duration), duration);
    return filter;
  }

  playTeleportSound(): void {
    const ctx = this.#ctx;
    if (this.#muted || document.hidden || !ctx || ctx.state !== "running" || !this.#noiseBuffer) return;
    const now = ctx.currentTime;
    const sweep = this.#playBandpassNoise(ctx, this.#noiseBuffer, now, 0.24, 450, 0.85, 0.065, 0.08);
    sweep.frequency.exponentialRampToValueAtTime(2400, now + 0.2);

    const shimmer = ctx.createGain();
    shimmer.gain.setValueAtTime(0, now);
    shimmer.gain.linearRampToValueAtTime(0.055, now + 0.012);
    shimmer.gain.exponentialRampToValueAtTime(0.0005, now + 0.232);
    shimmer.gain.linearRampToValueAtTime(0, now + 0.24);
    shimmer.connect(ctx.destination);
    for (const [type, ratio] of [["sine", 1], ["triangle", 1.5]] as const) {
      const tone = ctx.createOscillator();
      tone.type = type;
      tone.frequency.setValueAtTime(360 * ratio, now);
      tone.frequency.exponentialRampToValueAtTime(880 * ratio, now + 0.18);
      tone.connect(shimmer);
      tone.start(now);
      tone.stop(now + 0.24);
    }
  }

  playErrorSparkSound(volume = 0.7): void {
    const ctx = this.#ctx;
    if (this.#muted || document.hidden || !ctx || ctx.state !== "running" || !this.#noiseBuffer || volume <= 0.001) return;
    const now = ctx.currentTime;
    const buzz = ctx.createOscillator();
    buzz.type = "sawtooth";
    const pitch = 135 + Math.random() * 30;
    buzz.frequency.setValueAtTime(pitch, now);
    buzz.frequency.exponentialRampToValueAtTime(pitch - 25, now + 0.09);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.045 * volume, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0003 * volume, now + 0.09);
    buzz.connect(filter).connect(gain).connect(ctx.destination);
    buzz.start(now);
    buzz.stop(now + 0.09);

    let start = now + 0.045;
    for (let i = 0; i < 3; i += 1) {
      const duration = 0.018 + Math.random() * 0.008;
      const frequency = 3800 + Math.random() * 2000;
      this.#playBandpassNoise(ctx, this.#noiseBuffer, start, duration, frequency, 3.5, 0.07 * volume, 0.001);
      start += 0.04 + Math.random() * 0.005;
    }
  }

  playShoutPop(): void {
    if (this.#muted || !this.#ctx || this.#ctx.state !== "running") return;
    const ctx = this.#ctx;
    const now = ctx.currentTime;
    const base = 290 + Math.random() * 110;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.35, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(base * 0.9, now + 0.09);

    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.095);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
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
    this.#stopTrafficSourceImmediately();
    this.#stopMurmurSourceImmediately();
    if (this.#ctx) {
      void this.#ctx.close();
      this.#ctx = null;
      this.#trafficGain = null;
      this.#trafficFilter = null;
      this.#murmurGain = null;
      this.#murmurFilter = null;
      this.#noiseBuffer = null;
    }
  }
}
