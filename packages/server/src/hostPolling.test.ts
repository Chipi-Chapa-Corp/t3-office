import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { T3HttpResponse, T3Transport } from "@t3-office/t3-bridge";
import { expect, it, onTestFinished, vi } from "vitest";
import { HostRegistry } from "./hostRegistry.ts";
import { HostStore } from "./hostStore.ts";

function openRegistry() {
  const directory = mkdtempSync(join(tmpdir(), "office-polling-"));
  const hosts = new HostRegistry(new HostStore(join(directory, "hosts.json")), { pinAllByDefault: true });
  onTestFinished(() => {
    hosts.stopPolling();
    rmSync(directory, { recursive: true });
  });
  const register = (id: string, request: T3Transport["request"]) =>
    hosts.registerTunnelHost({ id, name: id, ownerName: id, transport: { request, openWebSocket: () => Promise.reject(new Error("no sockets")) } });
  return { hosts, register };
}

const offline = () => Promise.reject(new Error("offline"));

it("keeps asking the other hosts while one of them does not answer", async () => {
  const { hosts, register } = openRegistry();
  const answering = vi.fn(offline);
  register("silent", () => new Promise<T3HttpResponse>(() => {}));
  register("answering", answering);
  hosts.startPolling(10);
  await vi.waitFor(() => expect(answering).toHaveBeenCalled());
  answering.mockClear();
  await vi.waitFor(() => expect(answering).toHaveBeenCalled());
});

it("does not bring back a host that was removed while it was asked", async () => {
  const { hosts, register } = openRegistry();
  register("leaving", offline);
  const refreshed = hosts.refreshHost("leaving");
  hosts.removeHost("leaving");
  await refreshed;
  expect(hosts.getHostSummaries()).toEqual([]);
});
