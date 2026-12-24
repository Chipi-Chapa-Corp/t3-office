import type { Ask, AskAnswers, AvatarState } from "@t3-office/protocol";
import { buildOfficeNavGrid, isNavPointWalkable } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findSpotBeside } from "./besidePerson.ts";
import { HostRegistry } from "./hostRegistry.ts";
import { startOfficeServer } from "./index.ts";
import { buildOfficeLayout } from "./layout.ts";
import { OfficeState } from "./officeState.ts";
import { ASK_REFRESH_MS, RobotCalls, SETTLED_MS, UNNOTICED_MS, VISIT_MS } from "./robotCalls.ts";
import { TestSocket } from "./testSocket.ts";

const layout = buildOfficeLayout(
  ["a", "b", "c"].map((id) => ({
    id,
    hostId: "host",
    projectId: "project",
    projectName: "project",
    title: `Room ${id}`,
    status: "running",
    updatedAt: "2026-12-24T12:00:00Z",
    model: "model",
    provider: "claude",
    branch: null,
    lastActivity: null,
    subagents: [],
  })),
);
const hall = { x: layout.hallwayRect.x + layout.hallwayRect.w / 2, y: layout.hallwayRect.y + layout.hallwayRect.h / 2 };
const question = (id: string): Ask => ({
  kind: "question",
  id,
  questions: [{ id: "q", header: "Cache", question: "Where?", options: [], multiSelect: false, allowCustomAnswer: true }],
});

function createPerson(id: string, at: { x: number; y: number }): AvatarState {
  return { ...new OfficeState(new HostRegistry()).addAvatar({ id, name: id }), ...at };
}

describe("robots that wait for an answer", () => {
  let owner: AvatarState;
  let guest: AvatarState;
  let asks: Map<string, Ask[]>;
  let answers: AskAnswers[];
  let calls: RobotCalls;
  let now: number;

  const pass = async (ms: number) => {
    for (const end = now + ms; now < end; ) {
      now += 1_000;
      calls.tick(now);
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  const visits = () => calls.list().filter(({ visit }) => visit !== null);

  beforeEach(() => {
    now = 1_000_000;
    owner = createPerson("owner", hall);
    guest = createPerson("guest", { x: hall.x + 200, y: hall.y });
    asks = new Map();
    answers = [];
    calls = new RobotCalls({
      layout: () => layout,
      furniture: () => [],
      avatars: () => [owner, guest],
      ownerOf: () => owner,
      angleOf: () => 0,
      listAsks: async (_, threadId) => asks.get(threadId) ?? [],
      answerAsk: async (_, threadId, _askId, given) => {
        asks.delete(threadId);
        answers.push(given);
      },
      onChange: () => {},
    });
  });

  const wait = async (threadId: string) => {
    asks.set(threadId, [question(threadId)]);
    await calls.notice("host", threadId, 1, now);
  };

  it("raise a hand at once and come over only when nobody noticed", async () => {
    await wait("a");
    expect(calls.list()).toMatchObject([{ personId: "owner", visit: null }]);
    await pass(UNNOTICED_MS - 2_000);
    expect(visits()).toHaveLength(0);
    await pass(3_000);
    expect(visits()).toHaveLength(1);
  });

  it("show what they ask to their person alone", async () => {
    await wait("a");
    expect(calls.asksFor("owner").map(({ ask }) => ask.id)).toEqual(["a"]);
    expect(calls.asksFor("guest")).toEqual([]);
    await expect(calls.answer("guest", "a", { q: "x" })).rejects.toThrow();
    expect(answers).toEqual([]);
  });

  it("come one at a time, the longest waiting first", async () => {
    await wait("b");
    await pass(2_000);
    await wait("a");
    await pass(UNNOTICED_MS + 5_000);
    expect(calls.list()).toHaveLength(2);
    expect(visits()).toHaveLength(1);
    const [visitor] = visits();
    expect(calls.asksFor("owner").find(({ zoneId }) => zoneId === visitor!.zoneId)?.ask.id).toBe("b");
    await calls.answer("owner", "b", { q: "x" });
    await pass(2_000);
    expect(calls.list()).toHaveLength(1);
    expect(visits()).toHaveLength(1);
  });

  it("go back when sent away or ignored, keep the hand up and do not come again", async () => {
    await wait("a");
    await pass(UNNOTICED_MS + SETTLED_MS);
    calls.sendBack("owner", "a");
    await pass(VISIT_MS * 2);
    expect(calls.list()).toMatchObject([{ visit: null }]);

    await wait("b");
    await pass(UNNOTICED_MS + VISIT_MS + 5_000);
    expect(calls.list()).toHaveLength(2);
    expect(visits()).toHaveLength(0);
  });

  it("notice an answer given elsewhere", async () => {
    await wait("a");
    await pass(UNNOTICED_MS + SETTLED_MS);
    asks.delete("a");
    await pass(ASK_REFRESH_MS + 1_000);
    expect(calls.list()).toEqual([]);
  });

  it("stay at the desk when their person does not want to be disturbed, is outside or keeps walking", async () => {
    await wait("a");
    owner.doNotDisturb = true;
    await pass(UNNOTICED_MS * 2);
    expect(visits()).toHaveLength(0);
    owner.doNotDisturb = false;
    owner.x = -5_000;
    await pass(10_000);
    expect(visits()).toHaveLength(0);
    for (let step = 0; step < 10; step += 1) {
      owner.x = hall.x + step * 20;
      await pass(1_000);
    }
    expect(visits()).toHaveLength(0);
    await pass(SETTLED_MS + 1_000);
    expect(visits()).toHaveLength(1);
    owner.doNotDisturb = true;
    await pass(1_000);
    expect(visits()).toHaveLength(0);
  });

  it("cannot get an approval answered here", async () => {
    asks.set("a", [{ kind: "approval", id: "a", prompt: "pnpm install" }]);
    await calls.notice("host", "a", 1, now);
    await expect(calls.answer("owner", "a", {})).rejects.toThrow("T3 Code");
    expect(calls.list()).toHaveLength(1);
  });
});

describe("the place a visiting robot takes", () => {
  it("is free, beside the person and never in front of them or in a door", () => {
    const grid = buildOfficeNavGrid(layout);
    const doors = layout.rooms.map(({ doorRect }) => doorRect);
    let found = 0;
    for (const { rect } of layout.rooms) {
      for (let x = rect.x + 20; x < rect.x + rect.w; x += 30) {
        for (let y = rect.y + 20; y < rect.y + rect.h; y += 30) {
          for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            const spot = findSpotBeside(layout, [], { x, y, angle }, []);
            if (!spot) continue;
            found += 1;
            const dx = spot.x - x;
            const dy = spot.y - y;
            expect(isNavPointWalkable(grid, spot.x, spot.y)).toBe(true);
            expect((dx * Math.sin(angle) + dy * Math.cos(angle)) / Math.hypot(dx, dy)).toBeLessThan(0.01);
            expect(Math.hypot(dx, dy)).toBeGreaterThan(30);
            for (const door of doors) {
              const isInDoor = spot.x > door.x && spot.x < door.x + door.w && spot.y > door.y - 30 && spot.y < door.y + door.h + 30;
              expect(isInDoor).toBe(false);
            }
          }
        }
      }
    }
    expect(found).toBeGreaterThan(100);
  });
});

describe("an office where a robot calls", () => {
  const cleanups: Array<() => Promise<void> | void> = [];
  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  it("tells everybody who is called, but only the owner what about, and takes the answer from nobody else", async () => {
    const office = await startOfficeServer({ port: 0, demoMode: true });
    cleanups.push(() => office.close());
    const join = async (name: string) => {
      const socket = await TestSocket.connect(office.port);
      cleanups.push(() => socket.close());
      socket.send({ type: "join", name });
      return { socket, welcome: await socket.waitFor("welcome") };
    };
    const owner = await join("Sandbox");
    const guest = await join("Guest");
    const [host] = owner.welcome.hosts;
    const threadId = "thread-api-perf";
    owner.socket.send({ type: "send_message", hostId: host!.id, threadId, text: "ask me something", mode: "auto" });

    const { asks } = await owner.socket.waitFor("asks_for_you", ({ asks }) => asks.length > 0);
    const { calls } = await guest.socket.waitFor("robot_calls", ({ calls }) => calls.length > 0);
    const zone = owner.welcome.layout.zones.find(({ targetThreadId }) => targetThreadId === threadId)!;
    expect(calls).toEqual([{ zoneId: zone.id, personId: owner.welcome.selfId, visit: null }]);
    await expect(guest.socket.waitFor("asks_for_you", ({ asks }) => asks.length > 0, 300)).rejects.toThrow();

    const late = await join("Late");
    expect((await late.socket.waitFor("robot_calls")).calls).toEqual(calls);

    const askId = asks[0]!.ask.id;
    guest.socket.send({ type: "answer_ask", askId, answers: { cache: "On disk" } });
    await guest.socket.waitFor("error");
    owner.socket.send({ type: "answer_ask", askId, answers: { cache: "On disk" } });
    await guest.socket.waitFor("robot_calls", ({ calls }) => calls.length === 0);
    owner.socket.send({ type: "request_thread_messages", hostId: host!.id, threadId });
    const { messages } = await owner.socket.waitFor("thread_messages", ({ messages }) => messages.some(({ text }) => text === "On disk"));
    expect(messages.length).toBeGreaterThan(0);

    owner.socket.send({ type: "set_do_not_disturb", active: true });
    const { avatar } = await guest.socket.waitFor("avatar_updated", ({ avatar }) => avatar.id === owner.welcome.selfId && avatar.doNotDisturb);
    expect(avatar.doNotDisturb).toBe(true);
  });
});
