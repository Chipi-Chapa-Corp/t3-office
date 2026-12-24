import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { ServerToTunnelMessageSchema, type TunnelToServerMessage } from "@t3-office/protocol";
import { T3DeviceHubClient } from "@t3-office/t3-bridge";
import { expect, it, onTestFinished, vi } from "vitest";
import WebSocket, { WebSocketServer } from "ws";
import { TunnelHub, type TunnelT3Transport } from "./tunnelHub.ts";

async function connectHost() {
  const connected: TunnelT3Transport[] = [];
  const gone = vi.fn();
  const opened = vi.fn();
  const hub = new TunnelHub({ onTunnelConnected: ({ transport }) => connected.push(transport), onTunnelDisconnected: gone });
  const server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
  onTestFinished(() => void server.close());
  server.on("connection", (socket) => hub.attachSocket(socket));
  await once(server, "listening");
  const connector = new WebSocket(`ws://127.0.0.1:${(server.address() as AddressInfo).port}`);
  const tell = (message: TunnelToServerMessage) => connector.send(JSON.stringify(message));
  connector.on("open", () => tell({ type: "tunnel_hello", hostName: "laptop", ownerName: "Ann" }));
  connector.on("message", (raw) => {
    const message = ServerToTunnelMessageSchema.parse(JSON.parse(String(raw)));
    if (message.type === "http_req") {
      const bodyBase64 = Buffer.from(JSON.stringify({ ticket: "ticket" })).toString("base64");
      tell({ type: "http_res", reqId: message.reqId, status: 200, headers: {}, bodyBase64 });
    }
    if (message.type === "ws_open") tell({ type: "ws_opened", streamId: message.streamId });
    if (message.type === "ws_frame") opened();
  });
  await vi.waitFor(() => expect(connected).toHaveLength(1));
  const [transport] = connected as [TunnelT3Transport];
  return { transport, devices: new T3DeviceHubClient(transport), connector, gone, opened };
}

it("fails a device action and lets the host go when its connector drops", async () => {
  const { devices, connector, gone, opened } = await connectHost();
  const action = devices.sendDeviceAction({ platform: "android", deviceId: "phone", action: { type: "setAppearance", value: "dark" } });
  const failure = expect(action).rejects.toThrow("T3 connector disconnected");
  await vi.waitFor(() => expect(opened).toHaveBeenCalled());
  connector.terminate();
  await vi.waitFor(() => expect(gone).toHaveBeenCalledOnce());
  await failure;
});

it("ends the live screen of a device and lets the host go when its connector drops", async () => {
  const { devices, connector, gone, opened } = await connectHost();
  const screen = await devices.openMjpegStream({ platform: "android", deviceId: "phone" });
  await vi.waitFor(() => expect(opened).toHaveBeenCalled());
  connector.terminate();
  await vi.waitFor(() => expect(gone).toHaveBeenCalledOnce());
  expect(await screen.text()).toBe("");
});

it("ignores what is still said into a stream while its connector says goodbye", async () => {
  const { transport, connector, gone } = await connectHost();
  const stream = await transport.openWebSocket("/ws", {});
  connector.close();
  await vi.waitFor(() => expect(gone).toHaveBeenCalledOnce());
  expect(() => {
    stream.sendBinary(new Uint8Array(1));
    stream.sendText("finish");
    stream.close(1000, "done");
  }).not.toThrow();
});
