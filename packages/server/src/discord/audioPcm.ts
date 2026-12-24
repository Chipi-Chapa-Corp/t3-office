export type IntercomChimeKind = "wake" | "ack" | "cancel" | "error";

export function downsample48kStereoTo16kMono(pcm48kStereo: Uint8Array): Uint8Array {
  const bytesPerStereoFrame = 4;
  const stereoFrames = Math.floor(pcm48kStereo.byteLength / bytesPerStereoFrame);
  const outSamples = Math.floor(stereoFrames / 3);
  if (outSamples <= 0) return new Uint8Array(0);

  const inView = new DataView(
    pcm48kStereo.buffer,
    pcm48kStereo.byteOffset,
    stereoFrames * bytesPerStereoFrame,
  );
  const out = new Uint8Array(outSamples * 2);
  const outView = new DataView(out.buffer);

  for (let i = 0; i < outSamples; i += 1) {
    let sum = 0;
    const baseFrame = i * 3;
    for (let k = 0; k < 3; k += 1) {
      const byteOffset = (baseFrame + k) * bytesPerStereoFrame;
      const left = inView.getInt16(byteOffset, true);
      const right = inView.getInt16(byteOffset + 2, true);
      sum += (left + right) * 0.5;
    }
    const sample = Math.max(-32768, Math.min(32767, Math.round(sum / 3)));
    outView.setInt16(i * 2, sample, true);
  }

  return out;
}

export function computePcm16Rms(pcm16: Uint8Array): number {
  const sampleCount = Math.floor(pcm16.byteLength / 2);
  if (sampleCount === 0) return 0;
  const view = new DataView(pcm16.buffer, pcm16.byteOffset, sampleCount * 2);
  let sumSquares = 0;
  for (let i = 0; i < sampleCount; i += 1) {
    const normalized = view.getInt16(i * 2, true) / 32768;
    sumSquares += normalized * normalized;
  }
  return Math.sqrt(sumSquares / sampleCount);
}

interface ToneNote {
  readonly freqHz: number;
  readonly startSec: number;
  readonly durationSec: number;
  readonly gain: number;
}

const CHIME_NOTES: Record<IntercomChimeKind, readonly ToneNote[]> = {
  wake: [
    { freqHz: 659.25, startSec: 0, durationSec: 0.085, gain: 0.16 },
    { freqHz: 880, startSec: 0.075, durationSec: 0.125, gain: 0.18 },
  ],
  ack: [
    { freqHz: 523.25, startSec: 0, durationSec: 0.07, gain: 0.14 },
    { freqHz: 659.25, startSec: 0.06, durationSec: 0.07, gain: 0.14 },
    { freqHz: 783.99, startSec: 0.12, durationSec: 0.11, gain: 0.16 },
  ],
  cancel: [
    { freqHz: 440, startSec: 0, durationSec: 0.085, gain: 0.14 },
    { freqHz: 329.63, startSec: 0.08, durationSec: 0.12, gain: 0.14 },
  ],
  error: [
    { freqHz: 261.63, startSec: 0, durationSec: 0.11, gain: 0.16 },
    { freqHz: 220, startSec: 0.12, durationSec: 0.16, gain: 0.16 },
  ],
};

export function generateIntercomChimePcm48kStereo(kind: IntercomChimeKind): Uint8Array {
  const sampleRate = 48_000;
  const notes = CHIME_NOTES[kind];
  let totalSec = 0;
  for (const n of notes) {
    totalSec = Math.max(totalSec, n.startSec + n.durationSec);
  }
  const totalFrames = Math.ceil((totalSec + 0.02) * sampleRate);
  const out = new Uint8Array(totalFrames * 4);
  const view = new DataView(out.buffer);

  for (let i = 0; i < totalFrames; i += 1) {
    const t = i / sampleRate;
    let value = 0;
    for (const note of notes) {
      const local = t - note.startSec;
      if (local < 0 || local > note.durationSec) continue;
      const attack = Math.min(1, local / 0.008);
      const release = Math.min(1, (note.durationSec - local) / 0.045);
      const env = attack * release;
      value += Math.sin(2 * Math.PI * note.freqHz * local) * note.gain * env;
    }
    const clamped = Math.max(-0.95, Math.min(0.95, value));
    const sample = Math.round(clamped * 32767);
    const offset = i * 4;
    view.setInt16(offset, sample, true);
    view.setInt16(offset + 2, sample, true);
  }

  return out;
}

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/file:\/\/\S+/gi, "")
    .replace(/(?:^|\s)\/[A-Za-z0-9._/-]{6,}/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[-*+]\s+/gm, "")
    .replace(/^\d+\.\s+/gm, "")
    .replace(/[*_~>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
