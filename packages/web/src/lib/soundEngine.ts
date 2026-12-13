export class OfficeSoundEngine {
  #ctx: AudioContext | null = null;
  #muted = false;
  #trafficGain: GainNode | null = null;
  #trafficFilter: BiquadFilterNode | null = null;
  #noiseBuffer: AudioBuffer | null = null;

  unlock(): void {
    if (this.#ctx) {
      if (this.#ctx.state === "suspended") {
        void this.#ctx.resume();
      }
      return;
    }
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.#ctx = ctx;

    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      ch[i] = last * 3.2;
    }
    this.#noiseBuffer = buf;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 260;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.#trafficFilter = filter;
    this.#trafficGain = gain;
  }

  setMuted(muted: boolean): void {
    this.#muted = muted;
    if (muted && this.#trafficGain && this.#ctx) {
      this.#trafficGain.gain.setTargetAtTime(0, this.#ctx.currentTime, 0.08);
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
    const baseFreq = surface === "wood" ? 135 : 225;
    const jitter = 0.9 + Math.random() * 0.2;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseFreq * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);

    gain.gain.setValueAtTime(surface === "wood" ? 0.055 : 0.042, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);

    if (this.#noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.#noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = surface === "wood" ? 720 * jitter : 1400 * jitter;
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.03, now);
      ng.gain.exponentialRampToValueAtTime(0.0005, now + 0.045);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      n.start(now, Math.random() * 1.5, 0.05);
    }
  }

  playKeyClick(volume = 1): void {
    if (this.#muted || !this.#ctx || this.#ctx.state !== "running") return;
    const ctx = this.#ctx;
    const now = ctx.currentTime;
    const pitch = 0.88 + Math.random() * 0.26;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.024);

    gain.gain.setValueAtTime(0.045 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.028);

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
      ng.gain.setValueAtTime(0.038 * volume, now);
      ng.gain.exponentialRampToValueAtTime(0.0005, now + 0.022);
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

  updateTraffic(closestCarDistWorld: number): void {
    if (!this.#ctx || !this.#trafficGain || !this.#trafficFilter) return;
    if (this.#muted || this.#ctx.state !== "running") {
      this.#trafficGain.gain.setTargetAtTime(0, this.#ctx.currentTime, 0.1);
      return;
    }
    const proximity = Math.max(0, Math.min(1, 1 - (closestCarDistWorld - 8) / 34));
    const targetGain = 0.004 + proximity * proximity * 0.048;
    const targetFreq = 180 + proximity * 520;
    this.#trafficGain.gain.setTargetAtTime(targetGain, this.#ctx.currentTime, 0.14);
    this.#trafficFilter.frequency.setTargetAtTime(targetFreq, this.#ctx.currentTime, 0.14);
  }

  dispose(): void {
    if (this.#ctx) {
      void this.#ctx.close();
      this.#ctx = null;
      this.#trafficGain = null;
      this.#trafficFilter = null;
      this.#noiseBuffer = null;
    }
  }
}
