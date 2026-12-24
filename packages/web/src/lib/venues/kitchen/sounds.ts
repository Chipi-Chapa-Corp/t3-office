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
