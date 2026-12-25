import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
const BROKEN_FRAME = Buffer.from([0xff, 0xff, 0, 0, 0, 0]);
it.each(["/ws/room", "/ws/tunnel"])("lets go of a connection to %s that breaks the protocol and keeps serving", async (address) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-broken-"));
    const office = await startOfficeServer({ port: 0, stateFile: path.join(folder, "hosts.json") });
    onTestFinished(async () => {
        await office.close();
        fs.rmSync(folder, { recursive: true, force: true });
    });
    const connection = net.connect(office.port, "127.0.0.1");
    connection.write(`GET ${address} HTTP/1.1\r\nHost: office\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${Buffer.alloc(16).toString("base64")}\r\n\r\n`);
    const [answer] = await once(connection, "data");
    expect(String(answer)).toContain("101 Switching Protocols");
    connection.write(BROKEN_FRAME);
    await once(connection, "close");
    const visitor = await TestSocket.connect(office.port);
    onTestFinished(() => visitor.close());
    visitor.send({ type: "join", name: "ann", externalUserId: "ann" });
    expect((await visitor.waitFor("welcome")).avatars).toHaveLength(1);
});
