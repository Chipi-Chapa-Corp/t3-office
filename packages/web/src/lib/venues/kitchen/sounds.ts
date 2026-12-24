const LOUDEST = 0.05;

export function bubble(ctx: BaseAudioContext, volume: number): AudioNode {
  const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
  const [now, pitch, seconds] = [ctx.currentTime, 170 + Math.random() * 260, 0.05 + Math.random() * 0.07];
  tone.frequency.setValueAtTime(pitch, now);
  tone.frequency.exponentialRampToValueAtTime(pitch * 2.1, now + seconds);
  envelope.gain.setValueAtTime(0, now);
  envelope.gain.linearRampToValueAtTime(volume * LOUDEST, now + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  tone.connect(envelope);
  tone.start(now);
  tone.stop(now + seconds);
  return envelope;
}

export function slurp(ctx: BaseAudioContext, volume: number): AudioNode {
  const seconds = 0.5 + Math.random() * 0.12;
  const breath = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const samples = breath.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = (Math.random() * 2 - 1) * (0.55 + 0.45 * Math.sin((i / ctx.sampleRate) * 190));
  const [source, throat, envelope] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  source.buffer = breath;
  throat.type = "bandpass";
  throat.Q.value = 3.2;
  throat.frequency.setValueAtTime(700, ctx.currentTime);
  throat.frequency.exponentialRampToValueAtTime(2900, ctx.currentTime + seconds);
  envelope.gain.setValueAtTime(0, ctx.currentTime);
  envelope.gain.linearRampToValueAtTime(volume * 0.3, ctx.currentTime + 0.05);
  envelope.gain.linearRampToValueAtTime(0, ctx.currentTime + seconds);
  source.connect(throat).connect(envelope);
  source.start();
  return envelope;
}

export const pluck = (hertz: number, isLow: boolean) =>
  function pluck(ctx: BaseAudioContext, volume: number): AudioNode {
    const [seconds, envelope] = [isLow ? 3.2 : 1.6, ctx.createGain()];
    for (const [partial, share] of [[1, 1], [2.01, 0.32], [3.98, 0.1]] as const) {
      const [tone, body] = [ctx.createOscillator(), ctx.createGain()];
      tone.type = "triangle";
      tone.frequency.value = hertz * partial;
      body.gain.setValueAtTime(share, ctx.currentTime);
      body.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds / partial);
      tone.connect(body).connect(envelope);
      tone.start();
      tone.stop(ctx.currentTime + seconds);
    }
    envelope.gain.value = volume * (isLow ? 0.16 : 0.12);
    return envelope;
  };
