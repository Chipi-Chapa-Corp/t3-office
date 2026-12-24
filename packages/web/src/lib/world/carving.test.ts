import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { carveEarly, takeCarving } from "./carving.ts";
import type { CarveJob } from "./kitOrder.ts";

const PARCEL = new ArrayBuffer(8);
let jobs: { readonly job: CarveJob; readonly ports: readonly MessagePort[] }[] = [];
let failures: ((event: { message: string }) => void)[] = [];

class Carver {
  addEventListener(_type: "error", onFailure: (event: { message: string }) => void): void {
    failures.push(onFailure);
  }
  postMessage(job: CarveJob, ports: readonly MessagePort[]): void {
    jobs.push({ job, ports });
  }
  terminate(): void {}
}

function countKits(): number {
  return jobs.filter(({ job }) => job.work.kind === "kit").length;
}

beforeEach(() => {
  jobs = [];
  failures = [];
  vi.stubGlobal("Worker", Carver);
  vi.stubGlobal("__PACK_FILES__", {});
});

afterEach(() => {
  for (const { ports } of jobs) for (const port of ports) port.close();
  vi.unstubAllGlobals();
});

it("hands the world begun by the early script to the office instead of carving it twice", async () => {
  carveEarly();
  await vi.waitFor(() => expect(countKits()).toBe(1));
  const { kit } = takeCarving();
  jobs.find(({ job }) => job.work.kind === "kit")!.ports[0]!.postMessage(PARCEL);
  expect(await kit).toEqual(PARCEL);
  expect(countKits()).toBe(1);
});

it("tells the office about an early failure and carves anew on the next try", async () => {
  carveEarly();
  await vi.waitFor(() => expect(countKits()).toBe(1));
  for (const fail of failures) fail({ message: "out of memory" });
  await expect(takeCarving().kit).rejects.toThrow("out of memory");
  takeCarving();
  await vi.waitFor(() => expect(countKits()).toBe(2));
});
