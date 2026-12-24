import { on } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import WebSocket from "ws";
import type {
  ClientMessage,
  FurnitureKind,
  ServerMessage,
  T3Message,
  T3SubagentNode,
  T3ThreadStatus,
  T3ThreadSummary,
} from "@t3-office/protocol";
import { DemoT3HostAdapter } from "@t3-office/t3-bridge";
import { startOfficeServer } from "../../server/src/index.ts";

export interface PerfWorld {
  readonly rooms: number;
  readonly subagentsPerRoom: number;
  readonly walkers: number;
  readonly historyLength: number;
}

export const PERF_WORLDS = {
  live: { rooms: 2, subagentsPerRoom: 0, walkers: 2, historyLength: 80 },
  crowd: { rooms: 12, subagentsPerRoom: 4, walkers: 10, historyLength: 200 },
} satisfies Record<string, PerfWorld>;

const HALLWAY_FURNITURE =
  "jukebox 186 2022 0|sofa 454 2024 0|spray_rack 908 2024 0|arcade 778 2040 0|slot_machine 866 2024 0|plant 946 2024 0|plant 386 2024 0|plant 96 2128 180|plant 386 2128 180|espresso_bar 436 2128 180|synth_station 496 2124 180|mop_bucket 904 2128 180|vending_machine 844 2128 180|plant 946 2128 180|aquarium 946 2076 90|neon_sign 824 2024 0|floor_lamp 138 2128 0|bookshelf 532 2024 0|beanbag 546 2126 0|ping_pong 656 2076 0|chess_table 784 2126 0|armchair 221 2024 346";
const ROOM_FURNITURE =
  "plant 98 2206 0|floor_lamp 98 2266 0|fireplace 112 2320 270|coffee_table 190 2305 0|aquarium 432 2204 0|espresso_bar 462 2270 90|synth_station 382 2256 0|arcade 458 2330 90|beanbag 370 2322 0|plant 96 2534 0|floor_lamp 466 2534 0";

const PARAGRAPH =
  "Measured the render loop with the **frame profiler** and moved the `updateMatrixWorld` calls behind a dirty flag, so idle rigs cost nothing.";
const CODE_BLOCK =
  "```ts\nfor (const rig of rigs) {\n  if (!rig.dirty) continue;\n  rig.root.updateMatrixWorld();\n}\n```";
const TABLE = "| scene | before | after |\n| --- | --- | --- |\n| hallway | 9.4 ms | 0.8 ms |\n| room | 7.1 ms | 0.6 ms |";
const STREAM_WORDS = `${PARAGRAPH}\n\n- first step\n- second step\n\n${CODE_BLOCK}\n\n${TABLE}\n\n`.repeat(12).split(" ");
const STATUSES: readonly T3ThreadStatus[] = ["running", "idle", "running", "failed", "running", "waiting"];

function buildThreads(world: PerfWorld): T3ThreadSummary[] {
  return Array.from({ length: world.rooms }, (_, room) => {
    const id = `perf-${room}`;
    const subagents: T3SubagentNode[] = Array.from({ length: world.subagentsPerRoom }, (__, sub) => ({
      id: `${id}-sub-${sub}`,
      parentThreadId: id,
      childThreadId: `${id}-child-${sub}`,
      title: `Worker ${room}.${sub}`,
      role: "Subagent",
      status: STATUSES[(room + sub) % STATUSES.length]!,
      writable: true,
      provider: sub % 2 === 0 ? "claude" : "codex",
      lastActivity: "Working",
    }));
    return {
      id,
      hostId: "demo-t3",
      projectId: "proj-core",
      projectName: "t3-office",
      title: `Perf room ${room}`,
      status: STATUSES[room % STATUSES.length]!,
      updatedAt: "2026-12-23T00:00:00.000Z",
      model: "claude-sonnet-4",
      provider: room % 2 === 0 ? "claude" : "codex",
      branch: "main",
      lastActivity: "Working",
      runtimeMode: "full-access",
      interactionMode: "default",
      subagents,
    };
  });
}

function buildHistory(length: number): T3Message[] {
  return Array.from({ length }, (_, index) => ({
    id: `perf-message-${index}`,
    role: index % 4 === 0 ? "user" : "assistant",
    author: null,
    text:
      index % 4 === 0
        ? `Please look at step ${index}.`
        : `${PARAGRAPH}\n\n${index % 3 === 0 ? CODE_BLOCK : PARAGRAPH}\n\n${index % 5 === 0 ? TABLE : ""}`,
    createdAt: "2026-12-23T00:00:00.000Z",
    attachments: [],
    toolName: null,
    status: "completed",
  }));
}

function installPerfAdapter(world: PerfWorld): { toggleSubagent(): void } {
  let threads = buildThreads(world);
  const history = buildHistory(world.historyLength);
  const startedAt = Date.now();
  const refreshDemo = DemoT3HostAdapter.prototype.refresh;
  DemoT3HostAdapter.prototype.refresh = async function refresh() {
    const { summary } = await refreshDemo.call(this);
    return { summary: { ...summary, threadsCount: threads.length }, threads };
  };
  const readDemo = DemoT3HostAdapter.prototype.readThread;
  DemoT3HostAdapter.prototype.readThread = async function readThread(threadId) {
    const base = await readDemo.call(this, threadId);
    const streamedWords = Math.floor((Date.now() - startedAt) / 40) % STREAM_WORDS.length;
    const streaming: T3Message = {
      id: "perf-streaming",
      role: "assistant",
      author: null,
      text: STREAM_WORDS.slice(0, streamedWords + 1).join(" "),
      createdAt: "2026-12-23T00:00:00.000Z",
      attachments: [],
      toolName: null,
      status: "running",
    };
    return { ...base, messages: [...history, streaming], threadStatus: "running" };
  };
  const [first, ...others] = threads;
  const { subagents } = first!;
  return {
    toggleSubagent() {
      const isPresent = threads[0]!.subagents.length === subagents.length;
      threads = [{ ...first!, subagents: isPresent ? subagents.slice(1) : subagents }, ...others];
    },
  };
}

function writeState(world: PerfWorld): string {
  const lines = [HALLWAY_FURNITURE, ROOM_FURNITURE].flatMap((block) => block.split("|"));
  const furniture = lines.map((line, index) => {
    const [kind, x, y, degrees] = line.split(" ");
    return {
      id: `perf-furniture-${index}`,
      kind: kind as FurnitureKind,
      x: Number(x),
      y: Number(y),
      rotation: (Number(degrees) * Math.PI) / 180,
      lit: true,
    };
  });
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-perf-"));
  const stateFile = path.join(directory, "state.json");
  fs.writeFileSync(stateFile, JSON.stringify({ hosts: [], furniture }));
  return stateFile;
}

interface Walker {
  step(): void;
  leave(): void;
}

const WALK_PACE = 0.05;
export const WALK_STEP_MS = 55;

async function startWalker(port: number, index: number): Promise<Walker> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/room`);
  const send = (message: ClientMessage) => ws.send(JSON.stringify(message));
  let phase = index * 37 * WALK_PACE;
  ws.on("open", () => send({ type: "join", name: `Walker ${index}`, externalUserId: `perf-walker-${index}` }));
  for await (const [data] of on(ws, "message")) if (String(data).includes(`"Walker ${index}"`)) break;
  return {
    step() {
      phase += WALK_PACE;
      send({
        type: "move",
        x: Math.round(520 + Math.cos(phase) * 380),
        y: Math.round(2076 + Math.sin(phase * 2) * 34),
        facing: Math.sin(phase) > 0 ? "left" : "right",
      });
    },
    leave: () => ws.close(),
  };
}

export interface PerfOffice {
  readonly port: number;
  toggleSubagent(): void;
  stepWalkers(): void;
  close(): Promise<void>;
}

export async function startPerfOffice(world: PerfWorld, paced = true): Promise<PerfOffice> {
  const { toggleSubagent } = installPerfAdapter(world);
  const server = await startOfficeServer({ port: 0, demoMode: true, stateFile: writeState(world) });
  const walkers: Walker[] = [];
  for (let index = 0; index < world.walkers; index += 1) walkers.push(await startWalker(server.port, index));
  const stepWalkers = () => {
    for (const walker of walkers) walker.step();
  };
  const timer = paced ? setInterval(stepWalkers, WALK_STEP_MS) : undefined;
  return {
    port: server.port,
    toggleSubagent,
    stepWalkers,
    async close() {
      clearInterval(timer);
      for (const walker of walkers) walker.leave();
      await server.close();
    },
  };
}

export class Spectator {
  readonly #ws: WebSocket;
  readonly #avatars = new Map<string, { readonly id: string; readonly name: string; readonly x: number; readonly y: number }>();
  readonly #departures: string[] = [];
  #zones: Extract<ServerMessage, { type: "welcome" }>["layout"]["zones"] = [];

  constructor(port: number) {
    this.#ws = new WebSocket(`ws://127.0.0.1:${port}/ws/room`);
    this.#ws.on("open", () =>
      this.#ws.send(JSON.stringify({ type: "join", name: "Spectator", externalUserId: "perf-spectator" })),
    );
    this.#ws.on("message", (data) => {
      const message = JSON.parse(String(data)) as ServerMessage;
      if (message.type === "welcome" || message.type === "state_sync") {
        this.#zones = message.layout.zones;
        for (const avatar of message.avatars) this.#avatars.set(avatar.id, avatar);
      } else if (message.type === "avatar_updated") {
        this.#avatars.set(message.avatar.id, message.avatar);
      } else if (message.type === "avatar_left") {
        this.#departures.push(message.avatarId);
      }
    });
  }

  position(name: string): { readonly x: number; readonly y: number } {
    return this.#find(name);
  }

  #find(name: string) {
    const avatar = [...this.#avatars.values()].find((candidate) => candidate.name === name);
    if (!avatar) throw new Error(`${name} is not in the office`);
    return avatar;
  }

  departures(name: string): number {
    const { id } = this.#find(name);
    return this.#departures.filter((departed) => departed === id).length;
  }

  desk(threadId: string) {
    const zone = this.#zones.find((candidate) => candidate.kind === "main_desk" && candidate.targetThreadId === threadId);
    if (!zone) throw new Error(`No desk for ${threadId}`);
    return zone;
  }

  close(): void {
    this.#ws.close();
  }
}
