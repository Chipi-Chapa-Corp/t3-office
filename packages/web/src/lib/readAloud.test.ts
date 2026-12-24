// @vitest-environment happy-dom
import { createElement } from "react";
import type { OfficeZone, T3Message } from "@t3-office/protocol";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentPanel } from "../components/AgentPanel.tsx";
import { toggleReadAloud } from "./readAloud.ts";

const noop = () => {};

class FakeSource extends EventTarget {
  buffer: { duration: number } | null = null;
  connect = noop;
  start = vi.fn(() => startedSources.push(this));
}
const startedSources: FakeSource[] = [];
const contexts: FakeAudioContext[] = [];
let resume: () => Promise<void>;
let rejectResume: ((reason: Error) => void) | null;

class FakeAudioContext {
  currentTime = 0;
  destination = {};
  resume = () => resume();
  close = vi.fn(async () => rejectResume?.(new Error("Closed before resume completed")));
  volume = { gain: { value: 1 }, connect: noop };
  constructor() {
    contexts.push(this);
  }
  createGain() {
    return this.volume;
  }
  createBuffer(_: number, length: number, rate: number) {
    const samples = new Float32Array(length);
    return { duration: length / rate, getChannelData: () => samples };
  }
  createBufferSource() {
    return new FakeSource();
  }
}

const zone: OfficeZone = {
  id: "room",
  kind: "cubicle",
  rect: { x: 0, y: 0, w: 1, h: 1 },
  roomId: "room",
  hostId: "laptop",
  threadId: "thread",
  targetThreadId: "thread",
  subagentId: null,
  label: "Agent",
  subtitle: null,
  status: null,
  writable: true,
  accentColor: "#38bdf8",
  provider: null,
  agentSeat: null,
};

function agentMessage(id: string): T3Message {
  return {
    id,
    role: "assistant",
    author: "Agent",
    text: `Text of ${id}`,
    createdAt: "2026-12-23T22:00:00Z",
    attachments: [],
    toolName: null,
    status: "completed",
  };
}

const onReadAloudError = vi.fn();
let volumeFollower: ((volume: number) => void) | null;
let masterVolume: number;

function onReadAloud(messageId: string, text: string): void {
  toggleReadAloud(messageId, text, {
    followVolume: (follower) => {
      volumeFollower = follower;
      follower(masterVolume);
      return () => {
        volumeFollower = null;
      };
    },
    onError: onReadAloudError,
  });
}

function openChat() {
  render(
    createElement(AgentPanel, {
      activeZone: zone,
      occupantCount: 1,
      messages: [agentMessage("first"), agentMessage("second")],
      activity: [],
      threadStatus: null,
      loadingMessages: false,
      isRoomOwner: false,
      roomUnlocked: true,
      roomPrivate: false,
      roomOffline: false,
      roomOwnerName: "",
      userColorByName: new Map(),
      onReadAloud,
      onSettleRoom: noop,
      onToggleRoomLock: noop,
      children: null,
    }),
  );
}

function speech(): { response: Response; send(bytes: number): void; end(): void } {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
  return {
    response: new Response(body),
    send: (bytes) => controller.enqueue(new Uint8Array(bytes)),
    end: () => controller.close(),
  };
}

describe("read aloud button", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal("AudioContext", FakeAudioContext);
    resume = async () => {};
    rejectResume = null;
    masterVolume = 1;
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    startedSources.length = 0;
    contexts.length = 0;
    onReadAloudError.mockReset();
  });

  it("shows preparation at once, plays before the speech is complete, and returns to idle", async () => {
    const { response, send, end } = speech();
    vi.stubGlobal("fetch", vi.fn(async () => response));
    openChat();
    fireEvent.click(screen.getAllByTitle("Read aloud")[0]!);
    screen.getByTitle(/Preparing/);

    send(3);
    send(3);
    await screen.findByTitle("Stop reading");
    await vi.waitFor(() => expect(startedSources).toHaveLength(2));
    end();
    await vi.advanceTimersByTimeAsync(0);
    startedSources.at(-1)!.dispatchEvent(new Event("ended"));
    await vi.waitFor(() => expect(screen.getAllByTitle("Read aloud")).toHaveLength(2));
    expect(contexts[0]!.close).toHaveBeenCalled();
    expect(onReadAloudError).not.toHaveBeenCalled();
  });

  it("stops on the second click and switches on a click at another message", async () => {
    const signals: AbortSignal[] = [];
    resume = () => new Promise((_, reject) => void (rejectResume = reject));
    vi.stubGlobal("fetch", (_: string, init: RequestInit) => {
      signals.push(init.signal!);
      return new Promise(noop);
    });
    openChat();
    const [first, second] = screen.getAllByRole("button", { name: "Read aloud" });
    fireEvent.click(first!);
    fireEvent.click(second!);
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);
    expect(first!.title).toBe("Read aloud");
    fireEvent.click(second!);
    expect(signals[1]!.aborted).toBe(true);
    expect(second!.title).toBe("Read aloud");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(onReadAloudError).not.toHaveBeenCalled();
  });

  it("follows the master volume until it is stopped, and says so when the office is muted", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(noop)));
    openChat();
    const button = screen.getAllByRole("button", { name: "Read aloud" })[0]!;
    masterVolume = 0.4;
    fireEvent.click(button);
    expect(contexts[0]!.volume.gain.value).toBe(0.4);
    volumeFollower!(0);
    expect(contexts[0]!.volume.gain.value).toBe(0);
    fireEvent.click(button);
    expect(volumeFollower).toBeNull();
    expect(onReadAloudError).not.toHaveBeenCalled();

    masterVolume = 0;
    fireEvent.click(button);
    expect(onReadAloudError).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("sound is off"));
    expect(button.title).toBe("Read aloud");
    expect(volumeFollower).toBeNull();
  });

  it.each([
    ["the server refuses", async () => new Response("No voice here.", { status: 503 }), async () => {}, "No voice here."],
    ["the server is silent", () => new Promise(noop), async () => {}, "did not start speaking"],
    ["the browser blocks sound", async () => speech().response, () => new Promise<void>(noop), "blocking sound"],
  ])("tells why when %s", async (_, fetchSpeech, resumeAudio, reason) => {
    resume = resumeAudio;
    vi.stubGlobal("fetch", fetchSpeech);
    openChat();
    fireEvent.click(screen.getAllByTitle("Read aloud")[0]!);
    await vi.advanceTimersByTimeAsync(15_100);
    expect(onReadAloudError).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(reason));
    expect(screen.getAllByTitle("Read aloud")).toHaveLength(2);
  });
});
