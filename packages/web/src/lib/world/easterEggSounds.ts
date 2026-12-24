let sharedContext: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedContext || sharedContext.state === "closed") {
    sharedContext = new Ctor();
  }
  if (sharedContext.state === "suspended") {
    void sharedContext.resume().catch(() => undefined);
  }
  return sharedContext;
}

function tone(
  ctx: AudioContext,
  freq: number,
  start: number,
  duration: number,
  gain: number,
  type: OscillatorType = "triangle",
  endFreq?: number,
): void {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, start + Math.min(0.03, duration * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noiseBurst(ctx: AudioContext, start: number, duration: number, gain: number, filterHz: number): void {
  const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(filterHz, start);
  filter.Q.setValueAtTime(1.4, start);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  source.start(start);
}

export function playTimeJump(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, 180, t, 0.55, 0.14, "sawtooth", 1480);
  tone(ctx, 360, t + 0.05, 0.5, 0.1, "sine", 2400);
  noiseBurst(ctx, t + 0.48, 0.7, 0.26, 420);
  tone(ctx, 95, t + 0.48, 0.75, 0.2, "triangle", 36);
}

export function playPortalWhoosh(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, 240, t, 0.28, 0.12, "sine", 780);
  tone(ctx, 720, t + 0.12, 0.28, 0.1, "triangle", 260);
  noiseBurst(ctx, t, 0.34, 0.1, 1100);
}

export function playBonfireLit(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const [freq, delay, gain] of [[220, 0, 0.12], [329.63, 0.04, 0.1], [440, 0.08, 0.1], [659.25, 0.14, 0.08], [880, 0.2, 0.06]] as const) {
    tone(ctx, freq, t + delay, 2.2, gain, "sine");
  }
  noiseBurst(ctx, t, 0.85, 0.14, 650);
}

export function playAllStarRiff(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes: readonly [number, number, number][] = [
    [392.0, 0, 0.22],
    [587.33, 0.24, 0.14],
    [493.88, 0.38, 0.14],
    [493.88, 0.54, 0.18],
    [440.0, 0.74, 0.14],
    [392.0, 0.9, 0.14],
    [392.0, 1.06, 0.14],
    [523.25, 1.22, 0.22],
    [493.88, 1.46, 0.14],
    [493.88, 1.62, 0.14],
    [440.0, 1.78, 0.14],
    [440.0, 1.94, 0.14],
    [392.0, 2.1, 0.32],
  ];
  for (const [freq, at, dur] of notes) {
    tone(ctx, freq, t + at, dur, 0.12, "square");
    tone(ctx, freq * 0.5, t + at, dur, 0.08, "triangle");
  }
}

export function playTardisVworp(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 3; i += 1) {
    const at = t + i * 0.55;
    noiseBurst(ctx, at, 0.46, 0.14, 520 + i * 160);
    tone(ctx, 110 + i * 18, at, 0.48, 0.11, "sawtooth", 68 + i * 12);
    tone(ctx, 220, at + 0.08, 0.35, 0.05, "sine", 145);
  }
}

export function playZarathustra(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, 130.81, t, 0.85, 0.14, "sawtooth");
  tone(ctx, 196.0, t + 0.85, 0.85, 0.15, "sawtooth");
  tone(ctx, 261.63, t + 1.7, 1.4, 0.16, "sawtooth");
  tone(ctx, 329.63, t + 1.85, 1.25, 0.1, "triangle");
}

export function playAngelicChoir(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const [freq, delay] of [[261.63, 0], [329.63, 0.06], [392.0, 0.12], [493.88, 0.18], [587.33, 0.24], [783.99, 0.32]] as const) {
    tone(ctx, freq, t + delay, 2.0, 0.075, "sine");
  }
}

export function playMatrixPill(isRed: boolean): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  if (isRed) {
    const arp = [220, 261.63, 329.63, 440, 523.25, 659.25, 880];
    arp.forEach((f, i) => tone(ctx, f, t + i * 0.045, 0.16, 0.08, "sawtooth"));
    tone(ctx, 110, t + 0.25, 0.85, 0.16, "triangle", 48);
  } else {
    tone(ctx, 392, t, 0.45, 0.08, "sine");
    tone(ctx, 329.63, t + 0.2, 0.55, 0.07, "sine");
  }
}

export function playGooseHonk(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, 430, t, 0.22, 0.15, "sawtooth", 340);
  tone(ctx, 860, t, 0.2, 0.08, "square", 660);
}

export function playThisIsFine(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  noiseBurst(ctx, t, 0.5, 0.09, 1400);
  tone(ctx, 523.25, t + 0.08, 0.18, 0.09, "sine");
  tone(ctx, 659.25, t + 0.24, 0.3, 0.09, "sine");
}

export function playStonks(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  [330, 392, 494, 587, 784, 1046.5].forEach((f, i) => tone(ctx, f, t + i * 0.06, 0.2, 0.09, "triangle"));
}

export function playTwinPeaks(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const [f, d] of [[220, 0], [261.63, 0.22], [329.63, 0.44], [415.3, 0.66]] as const) {
    tone(ctx, f, t + d, 1.4, 0.08, "sine");
  }
}

export function playKonamiFanfare(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const melody: readonly [number, number, number][] = [
    [523.25, 0, 0.1],
    [659.25, 0.1, 0.1],
    [783.99, 0.2, 0.1],
    [1046.5, 0.3, 0.18],
    [783.99, 0.5, 0.1],
    [1046.5, 0.62, 0.36],
  ];
  for (const [f, at, dur] of melody) tone(ctx, f, t + at, dur, 0.11, "square");
}

export function playWasted(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, 115, t, 1.35, 0.22, "sine", 38);
  tone(ctx, 174, t + 0.04, 1.1, 0.12, "triangle", 72);
  noiseBurst(ctx, t, 0.4, 0.16, 260);
}

export function playMemePop(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, 360, t, 0.12, 0.1, "triangle", 640);
  tone(ctx, 540, t + 0.1, 0.16, 0.09, "sine", 820);
}

export function playTwinPeaksTheme(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes: readonly [number, number, number][] = [
    [174.61, 0, 0.55],
    [220.0, 0.35, 0.55],
    [261.63, 0.7, 0.65],
    [329.63, 1.05, 0.9],
    [293.66, 1.5, 0.9],
  ];
  for (const [f, at, dur] of notes) {
    tone(ctx, f, t + at, dur, 0.11, "sine");
    tone(ctx, f * 0.5, t + at, dur, 0.07, "triangle");
  }
}

export function playHogwartsChime(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes: readonly [number, number, number][] = [
    [493.88, 0, 0.24],
    [659.25, 0.22, 0.36],
    [783.99, 0.54, 0.16],
    [739.99, 0.7, 0.24],
    [659.25, 0.94, 0.42],
    [987.77, 1.32, 0.24],
    [880.0, 1.56, 0.55],
    [739.99, 2.08, 0.65],
  ];
  for (const [f, at, dur] of notes) {
    tone(ctx, f, t + at, dur, 0.09, "sine");
    tone(ctx, f * 2, t + at, dur * 0.6, 0.03, "triangle");
  }
}

export function playDeadlockSoul(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, 587.33, t, 0.18, 0.11, "triangle", 1174.66);
  tone(ctx, 880, t + 0.09, 0.28, 0.1, "sine", 1318.5);
  tone(ctx, 146.83, t, 0.45, 0.14, "sine", 98);
}

export function playValheimHorn(): void {
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(ctx, 146.83, t, 1.4, 0.13, "sawtooth", 142);
  tone(ctx, 220.0, t + 0.15, 1.35, 0.1, "triangle");
  tone(ctx, 293.66, t + 0.32, 1.2, 0.08, "sine");
  noiseBurst(ctx, t, 0.9, 0.06, 360);
}
