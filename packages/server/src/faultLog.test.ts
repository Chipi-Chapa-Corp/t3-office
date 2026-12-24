import http from "node:http";
import { expect, it } from "vitest";
import type { PageFault } from "@t3-office/protocol";
import { FaultLog, handlePageFault } from "./faultLog.ts";

it("keeps the latest things that broke in somebody's page and refuses anything else", async () => {
  const log = new FaultLog(null);
  const server = http.createServer((req, res) => void handlePageFault(req, res, log));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  const report = async (body: string) => (await fetch(`http://127.0.0.1:${port}`, { method: "POST", body })).status;
  const fault: PageFault = { what: "shader MeshStandardMaterial", log: "ERROR: 0:12: too many samplers", renderer: "card" };
  for (let i = 0; i < 70; i += 1) expect(await report(JSON.stringify({ ...fault, what: `shader ${i}` }))).toBe(204);
  expect(await report("not a fault")).toBe(400);
  expect(await report(JSON.stringify({ ...fault, log: "x".repeat(3000) }))).toBe(400);
  server.close();
  expect(log.recent().map(({ what }) => what)).toEqual(Array.from({ length: 60 }, (_, i) => `shader ${i + 10}`));
});
