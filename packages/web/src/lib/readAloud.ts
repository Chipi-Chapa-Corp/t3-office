import { useSyncExternalStore } from "react";
import { READ_ALOUD_SAMPLE_RATE } from "@t3-office/protocol";
import { withBasePath } from "./appUrl.ts";

const RESPONSE_TIMEOUT_MS = 15_000;
const MAX_BUFFERED_SECONDS = 20;
const REFILL_BELOW_SECONDS = 10;
const SCHEDULING_MARGIN_SECONDS = 0.02;

export type ReadAloudPhase = "idle" | "preparing" | "speaking";

interface ReadAloudOptions {
  readonly followVolume: (follower: (volume: number) => void) => () => void;
  readonly onError: (message: string) => void;
}

interface Reading {
  readonly messageId: string;
  readonly controller: AbortController;
  readonly audio: AudioContext;
  readonly volume: GainNode;
  readonly unfollowVolume: () => void;
  phase: ReadAloudPhase;
}

let current: Reading | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function update(reading: Reading | null): void {
  current = reading;
  for (const listener of listeners) listener();
}

export function useReadAloudPhase(messageId: string): ReadAloudPhase {
  return useSyncExternalStore(subscribe, () =>
    current?.messageId === messageId ? current.phase : "idle",
  );
}

function stop(reading: Reading): void {
  update(null);
  reading.controller.abort();
  reading.unfollowVolume();
  void reading.audio.close();
}

async function play(reading: Reading, text: string): Promise<void> {
  const { controller, audio } = reading;
  const aborted = new Promise<never>((_, reject) => {
    controller.signal.addEventListener("abort", () => reject(controller.signal.reason));
  });
  const within = async <T>(work: Promise<T>, timeoutReason: string): Promise<T> => {
    const timer = setTimeout(
      () => controller.abort(new Error(timeoutReason)),
      RESPONSE_TIMEOUT_MS,
    );
    try {
      return await Promise.race([work, aborted]);
    } finally {
      clearTimeout(timer);
    }
  };

  const unlocked = audio.resume();
  unlocked.catch(() => undefined);
  const response = await within(
    fetch(withBasePath("/api/read-aloud"), {
      method: "POST",
      body: text,
      signal: controller.signal,
    }),
    "The office server did not start speaking in time. Try again.",
  );
  if (!response.ok) throw new Error(await response.text());
  await within(unlocked, "The browser is blocking sound on this page. Allow it and try again.");

  const reader = response.body!.getReader();
  let playAt = 0;
  let lastSource: AudioBufferSourceNode | null = null;
  let oddByte = new Uint8Array(0);
  while (true) {
    const { done, value } = await within(reader.read(), "The speech stopped arriving. Try again.");
    if (done) break;
    const bytes = new Uint8Array(oddByte.byteLength + value.byteLength);
    bytes.set(oddByte);
    bytes.set(value, oddByte.byteLength);
    const samples = Math.floor(bytes.byteLength / 2);
    oddByte = bytes.slice(samples * 2);
    if (samples === 0) continue;

    const pcm16 = new DataView(bytes.buffer);
    const buffer = audio.createBuffer(1, samples, READ_ALOUD_SAMPLE_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples; i += 1) {
      channel[i] = pcm16.getInt16(i * 2, true) / 32768;
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(reading.volume);
    playAt = Math.max(playAt, audio.currentTime + SCHEDULING_MARGIN_SECONDS);
    source.start(playAt);
    playAt += buffer.duration;
    lastSource = source;
    if (reading.phase === "preparing") {
      reading.phase = "speaking";
      update(reading);
    }

    const buffered = playAt - audio.currentTime;
    if (buffered > MAX_BUFFERED_SECONDS) {
      const pause = (buffered - REFILL_BELOW_SECONDS) * 1000;
      await Promise.race([new Promise((resolve) => setTimeout(resolve, pause)), aborted]);
    }
  }
  if (lastSource) {
    const finished = new Promise((resolve) => lastSource.addEventListener("ended", resolve));
    await Promise.race([finished, aborted]);
  }
}

export function toggleReadAloud(
  messageId: string,
  text: string,
  { followVolume, onError }: ReadAloudOptions,
): void {
  const previous = current;
  if (previous) stop(previous);
  if (previous?.messageId === messageId) return;

  const audio = new AudioContext({ sampleRate: READ_ALOUD_SAMPLE_RATE });
  const volume = audio.createGain();
  volume.connect(audio.destination);
  const reading: Reading = {
    messageId,
    controller: new AbortController(),
    audio,
    volume,
    unfollowVolume: followVolume((level) => {
      volume.gain.value = level;
    }),
    phase: "preparing",
  };
  if (volume.gain.value === 0) {
    stop(reading);
    onError("Office sound is off. Turn up the master volume to hear this message.");
    return;
  }
  update(reading);
  play(reading, text)
    .catch((err: unknown) => {
      if (current === reading) onError(err instanceof Error ? err.message : String(err));
    })
    .finally(() => {
      if (current === reading) stop(reading);
    });
}
