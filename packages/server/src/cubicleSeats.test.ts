import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { T3ThreadStatus } from "@t3-office/protocol";
import type { T3Transport } from "@t3-office/t3-bridge";
import { expect, it, onTestFinished } from "vitest";
import { HostRegistry } from "./hostRegistry.ts";
import { HostStore } from "./hostStore.ts";
import { OfficeState } from "./officeState.ts";

interface Worker {
  readonly id: string;
  status: T3ThreadStatus;
  createdAt: number;
  updatedAt: number;
}

const START = Date.now() - 60_000;
const ROOMS = ["top", "bottom"];

function openOffice() {
  const directory = mkdtempSync(join(tmpdir(), "office-seats-"));
  onTestFinished(() => rmSync(directory, { recursive: true }));
  const store = new HostStore(join(directory, "hosts.json"));
  const workers = new Map<string, Worker>();
  let clock = START;
  let isOnline = true;

  const listThreads = () =>
    [
      ...ROOMS.map((id) => ({ id, status: "running", createdAt: START, updatedAt: clock })),
      ...ROOMS.flatMap((room) =>
        [...workers.values()].map((worker) => ({ ...worker, id: `${room}-${worker.id}`, parentThreadId: room })),
      ),
    ]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((thread) => ({
        ...thread,
        title: thread.id,
        createdAt: new Date(thread.createdAt).toISOString(),
        updatedAt: new Date(thread.updatedAt).toISOString(),
      }));

  const reply = (body: unknown) => ({
    status: 200,
    headers: { "content-type": "application/json" },
    body: new TextEncoder().encode(JSON.stringify(body)),
  });
  const transport: T3Transport = {
    async request(_method, path, _headers, body) {
      if (!isOnline) throw new Error("offline");
      if (path !== "/mcp") return reply({});
      const { id, params } = JSON.parse(new TextDecoder().decode(body)) as { id: number; params: { name?: string } };
      const answer = params.name === "t3_thread_list" ? { threads: listThreads() } : {};
      return reply({ jsonrpc: "2.0", id, result: { structuredContent: answer } });
    },
    openWebSocket: () => Promise.reject(new Error("no sockets")),
  };

  const start = () => {
    const hosts = new HostRegistry(store, { pinAllByDefault: true });
    hosts.registerTunnelHost({ id: "host", name: "Host", ownerName: "Ann", transport });
    return { hosts, state: new OfficeState(hosts) };
  };
  let office = start();

  return {
    begin(id: string) {
      clock += 1000;
      workers.set(id, { id, status: "running", createdAt: clock, updatedAt: clock });
    },
    report(id: string, status: T3ThreadStatus) {
      clock += 1000;
      Object.assign(workers.get(id)!, { status, updatedAt: clock });
    },
    leave: (id: string) => workers.delete(id),
    setOnline: (online: boolean) => (isOnline = online),
    deploy() {
      const saved = office.hosts.getHostsWithThreads();
      office = start();
      office.hosts.restoreHosts(saved);
    },
    restart: () => (office = start()),
    async look() {
      await office.hosts.refreshAll();
      const { zones, rooms } = office.state.rebuildLayout();
      const seats = (room: string) =>
        Object.fromEntries(
          zones
            .filter(({ kind, threadId }) => kind === "cubicle" && threadId === room)
            .map(({ label, rect }) => [label.slice(room.length + 1), `${rect.x},${rect.y}`]),
        );
      return { rooms: rooms.length, top: seats("top"), bottom: seats("bottom") };
    },
  };
}

it("keeps every subagent in place while others start, work, finish, come and go", async () => {
  const office = openOffice();
  for (const id of ["a", "b", "c", "d"]) office.begin(id);
  const first = await office.look();
  expect(Object.keys(first.top)).toEqual(["a", "b", "c", "d"]);

  office.report("c", "completed");
  expect(await office.look()).toEqual(first);
  office.report("a", "running");
  expect(await office.look()).toEqual(first);
  office.report("c", "running");
  expect(await office.look()).toEqual(first);

  for (const id of ["e", "f", "g", "h", "i"]) {
    office.begin(id);
    const grown = await office.look();
    expect(grown.top).toMatchObject(first.top);
    expect(grown.bottom).toMatchObject(first.bottom);
  }

  const full = await office.look();
  office.leave("b");
  const { b: vacatedTop, ...othersTop } = full.top;
  const { b: vacatedBottom, ...othersBottom } = full.bottom;
  expect(await office.look()).toEqual({ rooms: 2, top: othersTop, bottom: othersBottom });

  office.begin("j");
  expect(await office.look()).toEqual({
    rooms: 2,
    top: { ...othersTop, j: vacatedTop },
    bottom: { ...othersBottom, j: vacatedBottom },
  });
});

it("remembers the places through a deploy, a restart and a lost connection", async () => {
  const office = openOffice();
  for (const id of ["a", "b", "c", "d"]) office.begin(id);
  await office.look();
  office.leave("a");
  await office.look();
  office.begin("e");
  const before = await office.look();

  office.deploy();
  expect(await office.look()).toEqual(before);
  office.restart();
  expect(await office.look()).toEqual(before);

  office.setOnline(false);
  expect((await office.look()).rooms).toBe(0);
  office.setOnline(true);
  expect(await office.look()).toEqual(before);
});

it("shows everybody who works, however many there are and whoever was heard of last", async () => {
  const office = openOffice();
  const ids = Array.from({ length: 40 }, (_, index) => `w${index}`);
  for (const id of ids) office.begin(id);
  const everybody = await office.look();
  expect(Object.keys(everybody.top)).toEqual(ids);
  expect(new Set(Object.values(everybody.top)).size).toBe(40);

  for (const id of ids.filter((_, index) => index % 7 === 0)) {
    office.report(id, "running");
    expect(await office.look()).toEqual(everybody);
  }
});
