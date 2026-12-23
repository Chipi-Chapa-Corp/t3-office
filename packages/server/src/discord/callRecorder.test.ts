import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CallRecorder, type UtteranceDecision, type UtteranceRecord } from "./callRecorder.ts";
import { analyzeCall, toReplayCase } from "./recordingReport.ts";
import { SpeechGate } from "./speechGate.ts";

describe("call recording", () => {
  let directory: string;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "vakhter-recordings-"));
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true });
  });

  const audio = (speakerId: string, startedAt = Date.now()) => ({
    speakerId,
    speakerName: speakerId,
    pcm16: new Uint8Array(3_200).fill(9),
    startedAt,
    speechEndedAt: startedAt + 100,
  });
  const decision: UtteranceDecision = {
    outcome: "ignore",
    turnId: null,
    text: "секретный план",
    phase: "idle",
    endpointMs: 500,
    sttMs: 300,
  };
  const open = (maxBytes = 1e9) => new CallRecorder({ directory, retentionDays: 30, maxBytes });
  const storedFiles = () =>
    fs
      .readdirSync(directory, { recursive: true, encoding: "utf8" })
      .filter((file) => /wav|utterances/.test(file));

  it("stores nothing until people are told about it, and stops when switched off", async () => {
    const recorder = open();
    recorder.recordUtterance(audio("ann"), decision);
    await recorder.flush();
    expect(storedFiles()).toEqual([]);

    recorder.setAnnounced(true);
    recorder.recordUtterance(audio("ann"), decision);
    recorder.setEnabled(false);
    recorder.recordUtterance(audio("ann"), decision);
    await recorder.dispose();
    expect(storedFiles().filter((file) => file.endsWith(".wav"))).toHaveLength(1);
    const reopened = open();
    expect(reopened.isEnabled).toBe(false);
    await reopened.dispose();
  });

  it("forgets a person who opted out and leaves the others", async () => {
    const recorder = open();
    recorder.setAnnounced(true);
    recorder.recordUtterance(audio("ann"), decision);
    recorder.recordUtterance(audio("bob"), decision);
    await recorder.skipSpeaker("ann");
    recorder.recordUtterance(audio("ann"), decision);
    await recorder.dispose();
    const files = storedFiles();
    expect(files.filter((file) => file.endsWith(".wav"))).toHaveLength(1);
    const log = fs.readFileSync(
      path.join(directory, files.find((file) => file.endsWith(".jsonl"))!),
      "utf8",
    );
    expect(log).toContain("bob");
    expect(log).not.toContain("ann");
  });

  it("deletes expired days and the oldest audio above the size limit", async () => {
    const recorder = open();
    recorder.setAnnounced(true);
    const day = 24 * 60 * 60_000;
    for (const daysAgo of [40, 2, 0]) recorder.recordUtterance(audio("ann", Date.now() - daysAgo * day), decision);
    await recorder.dispose();
    await open(4_000).dispose();
    const files = storedFiles();
    expect(files.filter((file) => file.endsWith(".jsonl"))).toHaveLength(2);
    expect(files.filter((file) => file.endsWith(".wav"))).toHaveLength(1);
  });
});

describe("miss report", () => {
  const record = (id: string, patch: Partial<UtteranceRecord>): UtteranceRecord => ({
    id,
    speakerId: "ann",
    speakerName: "Ann",
    startedAt: 0,
    speechEndedAt: 1_000,
    rms: 0.1,
    outcome: "ignore",
    turnId: null,
    text: "обычный разговор",
    phase: "idle",
    endpointMs: 500,
    sttMs: 300,
    ...patch,
  });

  it("finds unheard calls and leaves ordinary talk alone", () => {
    const { misses } = analyzeCall(
      [
        record("talk", { startedAt: 100_000, speechEndedAt: 101_000 }),
        record("misheard", { text: "афис, ты тут", startedAt: 200_000, speechEndedAt: 201_000 }),
        record("before-retry", { text: "эй", startedAt: 300_000, speechEndedAt: 301_000 }),
        record("retry", { text: "офис", outcome: "wake", startedAt: 303_000, speechEndedAt: 304_000 }),
        record("silent", { text: "", outcome: "stt_empty", startedAt: 400_000, speechEndedAt: 402_000 }),
        record("broken", { text: null, outcome: "stt_failed", startedAt: 500_000 }),
      ],
      [],
    );
    expect(misses.map(({ utterance }) => utterance.id)).toEqual([
      "misheard",
      "before-retry",
      "silent",
      "broken",
    ]);
  });

  it("exports a replay case without names or conversation content", () => {
    const exported = JSON.stringify(
      toReplayCase("call", [
        record("call", { text: "Офис, позвони Марине, приём" }),
        record("other", { speakerId: "bob", speakerName: "Bob", text: "пароль 1234", startedAt: 500 }),
      ]),
    );
    expect(exported).toContain("Офис, слово слово, приём");
    expect(exported).not.toMatch(/Ann|ann|Bob|bob|Марин|пароль|1234/);
  });
});

describe("SpeechGate", () => {
  const frame = (peak: number) => new Uint8Array(new Int16Array(960).fill(peak).buffer);

  it("hears the end of a phrase through constant background noise", () => {
    const gate = new SpeechGate();
    const noise = (index: number) => 800 + (index % 5) * 80;
    for (let index = 0; index < 100; index += 1) gate.isSpeech(frame(noise(index)));
    expect(gate.isSpeech(frame(noise(0)))).toBe(false);
    expect(gate.isSpeech(frame(9_000))).toBe(true);
    expect(gate.isSpeech(frame(noise(1)))).toBe(false);
  });

  it("starts on the first frame of quiet speech after silence", () => {
    expect(new SpeechGate().isSpeech(frame(400))).toBe(true);
  });
});
