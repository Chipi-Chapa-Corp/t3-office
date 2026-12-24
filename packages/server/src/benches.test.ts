import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LONGEST_WORK, SKETCH_LINES } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Benches, MOST_BENCHES, MOST_WRITES_BETWEEN_SAVES, SAVED_AFTER_MS } from "./benches.ts";
import { startOfficeServer } from "./index.ts";
import { TestSocket } from "./testSocket.ts";

const WHEEL = "pottery-12-wheel-1";

describe("what lies on the benches", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("survives a restart, together with who worked there and when", () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "benches-"));
    const file = path.join(folder, "benches.json");
    const benches = new Benches(file);
    benches.work({ id: WHEEL, work: "9abc" }, "ann");
    vi.advanceTimersByTime(500);
    const last = benches.work({ id: WHEEL, work: "9abd" }, "bob");
    benches.save();
    expect(new Benches(file).list()).toEqual([last]);
    fs.rmSync(folder, { recursive: true });
  });

  it("is forgotten when the bench is cleared, and longest ago first when there are too many", () => {
    const benches = new Benches(null);
    benches.work({ id: WHEEL, work: "9abc" }, "ann");
    expect(benches.work({ id: WHEEL, work: "" }, "ann")).toMatchObject({ work: "" });
    expect(benches.list()).toEqual([]);
    for (let i = 0; i <= MOST_BENCHES; i += 1) benches.work({ id: `lift-${i}`, work: "1" }, `person-${i}`);
    expect(benches.list()).toHaveLength(MOST_BENCHES);
    expect(benches.list()[0]!.id).toBe("lift-1");
  });

  it("gains one line of a sketch at a time and is wiped after the last", () => {
    const benches = new Benches(null);
    const works = Array.from({ length: SKETCH_LINES + 2 }, () => benches.sketch("furn-1", "ann")!.work);
    expect(works).toEqual([...Array.from({ length: SKETCH_LINES }, (_, i) => `${i + 1}`), "", "1"]);
  });

  it("cannot be flooded by one person, who is heard again a moment later", () => {
    const benches = new Benches(null);
    const write = (by: string) => benches.work({ id: WHEEL, work: "x" }, by);
    for (let i = 0; i < MOST_WRITES_BETWEEN_SAVES; i += 1) expect(write("ann")).not.toBeNull();
    expect(write("ann")).toBeNull();
    expect(write("bob")).not.toBeNull();
    vi.advanceTimersByTime(SAVED_AFTER_MS);
    expect(write("ann")).not.toBeNull();
  });
});

describe("a bench in the office", () => {
  it("shows the same work to everybody, also to those who come later", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    const join = async (name: string) => {
      const socket = await TestSocket.connect(office.port);
      socket.send({ type: "join", name });
      return { socket, welcome: await socket.waitFor("welcome") };
    };
    const [ann, bob] = [await join("Ann"), await join("Bob")];
    ann.socket.send({ type: "work_bench", id: WHEEL, work: "x".repeat(LONGEST_WORK + 1) });
    ann.socket.send({ type: "work_bench", id: WHEEL, work: "9abc" });
    const { bench } = await bob.socket.waitFor("bench_updated");
    expect(bench).toMatchObject({ id: WHEEL, work: "9abc", by: ann.welcome.selfId });
    const carol = await join("Carol");
    expect(carol.welcome.benches).toEqual([bench]);
    for (const { socket } of [ann, bob, carol]) await socket.close();
    await office.close();
  });
});
