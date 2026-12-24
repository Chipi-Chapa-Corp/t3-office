import { VOICE_SAMPLE_RATE } from "@t3-office/protocol";

function downsampleToPcm16(input: Float32Array, inputSampleRate: number): Uint8Array<ArrayBuffer> {
  const ratio = inputSampleRate / VOICE_SAMPLE_RATE;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outputLength);
  for (let i = 0; i < outputLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += input[j]!;
      count += 1;
    }
    const sample = count > 0 ? sum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    pcm[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }
  return new Uint8Array(pcm.buffer);
}

export interface MicCaptureSession {
  stop(): void;
}

export async function startBrowserMicCapture(
  onPcm16Chunk: (chunk: Uint8Array<ArrayBuffer>) => void,
  onAudioLevel?: (rms: number) => void,
): Promise<MicCaptureSession> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const audioCtx = new AudioContext();
  const source = audioCtx.createMediaStreamSource(stream);
  const processor = audioCtx.createScriptProcessor(4096, 1, 1);

  processor.onaudioprocess = (event) => {
    const channelData = event.inputBuffer.getChannelData(0);
    if (onAudioLevel) {
      let sumSq = 0;
      for (let i = 0; i < channelData.length; i += 1) {
        const s = channelData[i]!;
        sumSq += s * s;
      }
      onAudioLevel(Math.sqrt(sumSq / Math.max(1, channelData.length)));
    }
    const pcm16 = downsampleToPcm16(channelData, audioCtx.sampleRate);
    onPcm16Chunk(pcm16);
  };

  source.connect(processor);
  processor.connect(audioCtx.destination);

  let stopped = false;
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      processor.disconnect();
      source.disconnect();
      for (const track of stream.getTracks()) {
        track.stop();
      }
      void audioCtx.close();
    },
  };
}
