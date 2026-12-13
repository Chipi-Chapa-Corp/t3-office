export class OfficeSoundEngine {
  #ctx: AudioContext | null = null;
  #muted = false;
  #trafficSource: AudioBufferSourceNode | null = null;
  #trafficGain: GainNode | null = null;
  #trafficFilter: BiquadFilterNode | null = null;
  #trafficStopTimer: number | null = null;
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

    const onVisibility = () => {
      if (!this.#ctx) return;
      if (document.hidden) {
        this.#stopTrafficSourceImmediately();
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

  setMuted(muted: boolean): void {
    this.#muted = muted;
    if (muted) {
      this.#stopTrafficSourceImmediately();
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

  playKeyClick(volume = 1): void {
    if (this.#muted || !this.#ctx || this.#ctx.state !== "running" || volume <= 0.001) return;
    const ctx = this.#ctx;
    const now = ctx.currentTime;
    const pitch = 0.88 + Math.random() * 0.26;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.024);

    gain.gain.setValueAtTime(0.028 * volume, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.0004 * volume), now + 0.028);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);

    if (this.#noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.#noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.value = 2400 * pitch;
      hp.Q.value = 2.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.022 * volume, now);
      ng.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.0003 * volume), now + 0.022);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(ctx.destination);
      n.start(now, Math.random() * 1.5, 0.028);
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
      distToOuterEdgeWorld > 3.2 ||
      closestCarDistWorld >= 14
    ) {
      this.#trafficGain.gain.setTargetAtTime(0, this.#ctx.currentTime, 0.08);
      this.#scheduleTrafficStop();
      return;
    }
    const edgeFactor = Math.max(0, Math.min(1, 1 - distToOuterEdgeWorld / 3.2));
    const carFactor = Math.max(0, Math.min(1, 1 - (closestCarDistWorld - 4) / 10));
    const targetGain = edgeFactor * carFactor * carFactor * 0.014;
    if (targetGain <= 0.0004) {
      this.#trafficGain.gain.setTargetAtTime(0, this.#ctx.currentTime, 0.08);
      this.#scheduleTrafficStop();
      return;
    }
    this.#ensureTrafficSource();
    const targetFreq = 140 + carFactor * 160;
    this.#trafficGain.gain.setTargetAtTime(targetGain, this.#ctx.currentTime, 0.14);
    this.#trafficFilter.frequency.setTargetAtTime(targetFreq, this.#ctx.currentTime, 0.14);
  }

  dispose(): void {
    if (this.#visibilityHandler) {
      document.removeEventListener("visibilitychange", this.#visibilityHandler);
      this.#visibilityHandler = null;
    }
    this.#stopTrafficSourceImmediately();
    if (this.#ctx) {
      void this.#ctx.close();
      this.#ctx = null;
      this.#trafficGain = null;
      this.#trafficFilter = null;
      this.#noiseBuffer = null;
    }
  }
}
