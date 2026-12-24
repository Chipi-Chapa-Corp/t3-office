import { vi } from "vitest";
import type { T3HostSummary, T3Message, T3ThreadStatus } from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";
import type { UtteranceDecision } from "./callRecorder.ts";
import { VakhterSession } from "./vakhterSession.ts";

const SILENCE_END_MS = 400;
const SPEECH_MS_PER_CHARACTER = 60;

export interface AgentStep {
  readonly afterMs: number;
  readonly says?: string;
  readonly finishes?: boolean;
}

export interface SpokenPhrase {
  readonly speaker: string;
  readonly text: string | null;
  readonly wholeCommand?: string;
  readonly terms?: string;
  readonly termsMs?: number;
  readonly speechMs: number;
  readonly sttMs: number;
  readonly endpointMs?: number;
}

export interface SentCommand {
  readonly how: "launch" | "new turn" | "steer";
  readonly text: string;
  readonly at: number;
}

export function loudPcm16(durationMs: number): Uint8Array {
  const samples = new Int16Array(16 * durationMs);
  samples.forEach((_, index) => {
    samples[index] = Math.round(Math.sin(index / 6) * 12_000);
  });
  return new Uint8Array(samples.buffer);
}

export function summaryOf(owner: string, more: Partial<T3HostSummary> = {}): T3HostSummary {
  return {
    id: `host-${owner}`,
    name: `${owner} laptop`,
    ownerName: owner,
    mode: "direct",
    connected: true,
    enabled: true,
    speechAvailable: true,
    localSpeechReady: true,
    ttsAvailable: true,
    projects: [],
    providers: [],
    threadsCount: 0,
    lastError: null,
    ...more,
  };
}

export function makeMessage(id: string, text: string, role: "user" | "assistant" = "assistant"): T3Message {
  return {
    id,
    role,
    author: role,
    text,
    createdAt: new Date().toISOString(),
    attachments: [],
    toolName: null,
    status: "completed",
  };
}

export function hear(session: VakhterSession, speakerId: string, speakerName: string, startedAt: number, pcm16 = loudPcm16(400)): void {
  session.enqueueUtterance({ speakerId, speakerName, pcm16, startedAt, speechEndedAt: Date.now() });
}

export function simulateCall(owner: string, turns: readonly (readonly AgentStep[])[]) {
  const startedAt = Date.now();
  const elapsed = () => Date.now() - startedAt;
  const messages: T3Message[] = [];
  const sent: SentCommand[] = [];
  const played: { readonly text: string; readonly at: number }[] = [];
  const chimes: { readonly kind: string; readonly at: number }[] = [];
  const outcomes: UtteranceDecision[] = [];
  const pendingTurns = [...turns];
  const phrases: SpokenPhrase[] = [];
  let threadStatus: T3ThreadStatus = "idle";
  let stopPlayback: () => void = () => undefined;

  const addMessage = (role: "user" | "assistant", text: string) => {
    messages.push(makeMessage(`m${messages.length}`, text, role));
  };
  const runTurn = async () => {
    threadStatus = "running";
    for (const step of pendingTurns.shift() ?? []) {
      await new Promise((resolve) => setTimeout(resolve, step.afterMs));
      if (step.says) addMessage("assistant", step.says);
      if (step.finishes) threadStatus = "completed";
    }
  };

  const adapter = {
    id: `host-${owner}`,
    name: `${owner} laptop`,
    ownerName: owner,
    mode: "direct",
    launchThread: vi.fn(async ({ message, title }: { message?: string; title: string }) => {
      if (!title.startsWith("Вахтёр")) return "agent-thread";
      sent.push({ how: "launch", text: message!, at: elapsed() });
      addMessage("user", message!);
      void runTurn();
      return "vakhter-thread";
    }),
    sendMessage: async (_threadId: string, text: string) => {
      const how = threadStatus === "running" ? "steer" : "new turn";
      sent.push({ how, text, at: elapsed() });
      addMessage("user", text);
      if (how === "new turn") void runTurn();
    },
    archiveThread: async () => undefined,
    unarchiveThread: async () => undefined,
    readThread: async () => ({ messages: [...messages], threadStatus }),
    synthesizeSpeech: async (text: string) => ({
      mimeType: "audio/mpeg",
      bytes: new TextEncoder().encode(text),
    }),
  };

  const session = new VakhterSession({
    enabled: true,
    hosts: {
      getHostSummaries: () => [summaryOf(owner)],
      getAdapter: () => adapter as unknown as T3HostAdapter,
      isHostOwner: (_hostId, _userId, name) => name === owner,
    },
    transcribeSpeech: async (pcm16) => {
      const heard: SpokenPhrase[] = [];
      for (let offset = 0; offset < pcm16.byteLength; ) {
        const phrase = phrases[pcm16[offset]!]!;
        heard.push(phrase);
        offset += loudPcm16(phrase.speechMs).byteLength;
      }
      await new Promise((resolve) => setTimeout(resolve, heard.at(-1)!.sttMs));
      if (heard.some(({ text }) => text === null)) throw new Error("STT failed");
      return heard.length === 1
        ? heard[0]!.text!
        : (heard.at(-1)!.wholeCommand ?? heard.map(({ text }) => text).join(" "));
    },
    transcribeTerms: async (pcm16) => {
      const { terms = "", termsMs = 0 } = phrases[pcm16[0]!]!;
      await new Promise((resolve) => setTimeout(resolve, termsMs));
      return terms;
    },
    recorder: {
      recordUtterance: (_audio, decision) => outcomes.push(decision),
      recordTurn: () => undefined,
    },
  });
  session.attachChannel({
    guildId: "guild",
    channelName: "Call",
    output: {
      playEncodedAudio: (bytes, _mimeType, onStart) => {
        const text = new TextDecoder().decode(bytes);
        played.push({ text, at: elapsed() });
        onStart?.();
        return new Promise((resolve) => {
          stopPlayback = resolve;
          setTimeout(resolve, text.length * SPEECH_MS_PER_CHARACTER);
        });
      },
      stopPlayback: () => stopPlayback(),
      playChime: async (kind) => {
        chimes.push({ kind, at: elapsed() });
      },
    },
  });

  return {
    session,
    adapter,
    hostSummary: summaryOf(owner),
    sent,
    played,
    chimes,
    outcomes,
    finishTurn(): void {
      addMessage("assistant", "Готово.");
      threadStatus = "completed";
    },
    async say(phrase: SpokenPhrase): Promise<void> {
      const { speaker, speechMs } = phrase;
      const pcm16 = loudPcm16(speechMs);
      pcm16[0] = phrases.push(phrase) - 1;
      const phraseStartedAt = Date.now();
      session.setSpeakerActive(speaker, speaker, true);
      session.setAudioBuffering(speaker, speaker, true);
      await new Promise((resolve) => setTimeout(resolve, speechMs));
      const speechEndedAt = Date.now();
      session.setSpeakerActive(speaker, speaker, false);
      await new Promise((resolve) => setTimeout(resolve, phrase.endpointMs ?? SILENCE_END_MS));
      session.enqueueUtterance({
        speakerId: speaker,
        speakerName: speaker,
        pcm16,
        startedAt: phraseStartedAt,
        speechEndedAt,
      });
      session.setAudioBuffering(speaker, speaker, false);
    },
  };
}
