import { SAMPLE_RATE, type Signal } from "../../audio/dsp.ts";
import { pressRecord } from "../../audio/pressRecord.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { LiveRoom } from "../venue.ts";
import type { Pins } from "./pins.ts";
import { type Recording, writeRecording } from "./recording.ts";

const VOLUME = 0.55;
const EASES = 0.06;
const LEAD = 0.04;
const LEFT_ALONE = { after: 0.5, stops: 1.5 } as const;

function pressPins(pins: Pins): Promise<AudioBuffer> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./pins.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Signal>) => {
      worker.terminate();
      const record = new AudioBuffer({ length: data.length, sampleRate: SAMPLE_RATE });
      record.copyToChannel(data, 0);
      resolve(record);
    };
    worker.postMessage(pins);
  });
}

interface Sounding {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
}

export class Turntable {
  readonly #room: Pick<LiveRoom, "play">;
  #title: string | null = null;
  #record: AudioBuffer | null = null;
  #sounding: Sounding | null = null;

  constructor(room: Pick<LiveRoom, "play">) {
    this.#room = room;
  }

  play(recording: Recording, elapsed: number, share: number, at: Vec): void {
    const title = writeRecording(recording);
    if (title !== this.#title) this.#lay(recording, title);
    const record = this.#record;
    if (record) this.#room.play((ctx, volume) => this.#tune(ctx, record, elapsed, volume * share * VOLUME), at);
  }

  #lay(recording: Recording, title: string): void {
    this.lift();
    this.#title = title;
    void (recording.kind === "album" ? pressRecord(recording.album) : pressPins(recording.pins)).then((record) => {
      if (this.#title === title) this.#record = record;
    });
  }

  lift(): void {
    if (this.#sounding) this.#sounding.source.stop();
    [this.#title, this.#record, this.#sounding] = [null, null, null];
  }

  #tune(ctx: BaseAudioContext, record: AudioBuffer, elapsed: number, loudness: number): AudioNode {
    const { source, gain } = (this.#sounding ??= this.#start(ctx, record, elapsed));
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(loudness, now, EASES);
    gain.gain.setTargetAtTime(0, now + LEFT_ALONE.after, EASES);
    source.stop(now + LEFT_ALONE.stops);
    return gain;
  }

  #start(ctx: BaseAudioContext, buffer: AudioBuffer, elapsed: number): Sounding {
    const [source, gain] = [ctx.createBufferSource(), ctx.createGain()];
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain);
    source.start(ctx.currentTime + LEAD, (elapsed + LEAD) % buffer.duration);
    const sounding = { source, gain };
    source.onended = () => {
      if (this.#sounding === sounding) this.#sounding = null;
    };
    return sounding;
  }
}
