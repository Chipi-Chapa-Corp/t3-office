import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket, { WebSocketServer } from "ws";
import { ServerMessageSchema } from "@t3-office/protocol";
import { T3OfficeConnector } from "@t3-office/connector";
import { startOfficeServer } from "./index.js";
import { OFFICE_BRIEFING } from "./officeBriefing.js";
async function startFakeT3Server(label, token, options) {
    const mcpToken = options?.requireDedicatedMcpToken ? `mcp-${label}` : token;
    const receivedMessages = [];
    const settledThreads = [];
    let voiceBytes = 0;
    const launches = [];
    const uploads = new Map();
    const deliveredFiles = [];
    const recordDeliveredFiles = (threadId, attachments) => {
        for (const { id, name } of (attachments ?? [])) {
            deliveredFiles.push({ threadId, name, content: uploads.get(id) });
        }
    };
    const threads = [
        {
            id: `${label}-main`,
            projectId: `${label}-proj`,
            projectName: `${label}-repo`,
            title: `${label} Main Thread`,
            status: "running",
            updatedAt: "2026-12-13T18:00:00Z",
            model: "claude-sonnet-4",
        },
        {
            id: `${label}-sub`,
            parentThreadId: `${label}-main`,
            projectId: `${label}-proj`,
            title: `${label} Worker`,
            role: "Subagent",
            status: "running",
        },
    ];
    const server = http.createServer((req, res) => {
        const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
        if (url.pathname === "/oauth/token" && req.method === "POST") {
            const chunks = [];
            req.on("data", (c) => chunks.push(c));
            req.on("end", () => {
                const params = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
                if (params.get("subject_token") === `pair-${label}`) {
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        access_token: token,
                        issued_token_type: "urn:ietf:params:oauth:token-type:access_token",
                        token_type: "Bearer",
                        expires_in: 3600,
                        scope: "orchestration:read orchestration:operate",
                    }));
                    return;
                }
                res.writeHead(401, { "Content-Type": "text/plain" });
                res.end("Invalid bootstrap token");
            });
            return;
        }
        if (url.pathname === "/oauth/mcp/register" && req.method === "POST") {
            res.writeHead(201, { "Content-Type": "application/json" });
            res.end(JSON.stringify({
                client_id: `client-${label}`,
                client_name: "T3 Office",
                redirect_uris: ["http://127.0.0.1/callback"],
                grant_types: ["authorization_code"],
                response_types: ["code"],
                token_endpoint_auth_method: "none",
            }));
            return;
        }
        if (url.pathname === "/oauth/mcp/approval" && req.method === "POST") {
            if (req.headers.authorization !== `Bearer ${token}`) {
                res.writeHead(401);
                res.end();
                return;
            }
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({
                clientName: "T3 Office",
                redirectHost: "127.0.0.1",
                environmentHost: "127.0.0.1",
                csrfToken: `csrf-${label}`,
                oneClickAccess: ["read-only", "full-access"],
            }));
            return;
        }
        if (url.pathname === "/oauth/mcp/decision" && req.method === "POST") {
            if (req.headers.authorization !== `Bearer ${token}`) {
                res.writeHead(401);
                res.end();
                return;
            }
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({
                redirectTo: `http://127.0.0.1/callback?code=authcode-${label}&state=ok`,
            }));
            return;
        }
        if (url.pathname === "/oauth/mcp/token" && req.method === "POST") {
            const chunks = [];
            req.on("data", (c) => chunks.push(c));
            req.on("end", () => {
                const params = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
                if (params.get("code") === `authcode-${label}`) {
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({ access_token: mcpToken, token_type: "Bearer" }));
                    return;
                }
                res.writeHead(400);
                res.end();
            });
            return;
        }
        const expectedToken = url.pathname === "/mcp" ? mcpToken : token;
        const auth = req.headers.authorization;
        if (auth !== `Bearer ${expectedToken}`) {
            res.writeHead(401, { "Content-Type": "application/json" });
            res.end(JSON.stringify({
                error: url.pathname === "/mcp" ? "invalid_mcp_credential" : "unauthorized",
                message: "A valid T3 Code MCP credential is required.",
            }));
            return;
        }
        if (url.pathname === "/.well-known/t3/environment") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ label: `${label} Auto-Detected T3` }));
            return;
        }
        if (url.pathname === "/api/voice/status") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({
                supported: true,
                state: "ready",
                supportsStreaming: true,
                supportsStreamPcm16: true,
            }));
            return;
        }
        if (url.pathname === "/api/voice/cloud/keys") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ openai: false }));
            return;
        }
        if (url.pathname === "/api/voice/synthesis/local/models") {
            res.writeHead(404);
            res.end();
            return;
        }
        if (url.pathname === "/api/auth/websocket-ticket/media" && req.method === "POST") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ticket: `ticket-${label}` }));
            return;
        }
        if (url.pathname === "/api/auth/websocket-ticket/rpc" && req.method === "POST") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ticket: `rpc-${label}` }));
            return;
        }
        if (url.pathname.startsWith("/api/uploads/") && req.method === "POST") {
            const chunks = [];
            req.on("data", (c) => chunks.push(c));
            req.on("end", () => {
                uploads.set(url.pathname.slice("/api/uploads/".length), Buffer.concat(chunks).toString());
                res.writeHead(200);
                res.end();
            });
            return;
        }
        if (url.pathname === "/api/attachments/img-1") {
            res.writeHead(200, { "Content-Type": "image/png" });
            res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
            return;
        }
        if (url.pathname === "/api/assets/signed-clip.mp4") {
            const payload = Buffer.from("00000018ftypmp42");
            const range = req.headers.range;
            if (range === "bytes=0-3") {
                res.writeHead(206, {
                    "Content-Type": "video/mp4",
                    "Accept-Ranges": "bytes",
                    "Content-Range": `bytes 0-3/${payload.byteLength}`,
                    "Content-Length": "4",
                });
                res.end(payload.subarray(0, 4));
                return;
            }
            res.writeHead(200, {
                "Content-Type": "video/mp4",
                "Accept-Ranges": "bytes",
                "Content-Length": String(payload.byteLength),
            });
            res.end(payload);
            return;
        }
        if (url.pathname === "/mcp" && req.method === "POST") {
            const chunks = [];
            req.on("data", (c) => chunks.push(c));
            req.on("end", () => {
                const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
                let result = {};
                if (body.method === "initialize") {
                    result = { protocolVersion: "2025-03-26", capabilities: {} };
                }
                else if (body.method === "tools/call") {
                    const tool = body.params?.name;
                    const args = body.params?.arguments ?? {};
                    if (tool === "t3_project_list") {
                        result = {
                            structuredContent: {
                                projects: [{ id: `${label}-proj`, name: `${label}-repo`, path: `/tmp/${label}` }],
                            },
                        };
                    }
                    else if (tool === "t3_thread_list") {
                        result = { structuredContent: { threads } };
                    }
                    else if (tool === "t3_thread_read") {
                        if (args.view === "activity") {
                            result = {
                                structuredContent: {
                                    thread: {
                                        status: "running",
                                        activeRunId: "run-1",
                                    },
                                    items: [
                                        {
                                            itemId: "act-1",
                                            runId: "run-1",
                                            type: "reasoning",
                                            status: "completed",
                                            title: null,
                                            text: "Inspecting auth middleware before patching",
                                            updatedAt: "2026-12-13T18:00:05Z",
                                        },
                                        {
                                            itemId: "act-2",
                                            runId: "run-1",
                                            type: "file_change",
                                            status: "completed",
                                            title: "Changed files",
                                            text: "/tmp/repo/src/auth.ts\n--- a/src/auth.ts",
                                            updatedAt: "2026-12-13T18:00:06Z",
                                        },
                                    ],
                                },
                            };
                        }
                        else {
                            result = {
                                structuredContent: {
                                    thread: { status: "running", activeRunId: "run-1" },
                                    items: [
                                        {
                                            itemId: "msg-empty",
                                            type: "user_message",
                                            text: "   ",
                                            updatedAt: "2026-12-13T17:59:58Z",
                                        },
                                        {
                                            itemId: "msg-0",
                                            type: "user_message",
                                            text: launches.find((l) => l.threadId === args.threadId)?.message ?? "Check auth",
                                            updatedAt: new Date().toISOString(),
                                        },
                                        {
                                            itemId: "msg-1",
                                            type: "assistant_message",
                                            author: "Agent",
                                            text: `Hello from ${String(args.threadId)}`,
                                            createdAt: "2026-12-13T18:00:00Z",
                                            attachments: [
                                                {
                                                    id: "img-1",
                                                    name: "preview.png",
                                                    mimeType: "image/png",
                                                    url: "/api/attachments/img-1",
                                                },
                                            ],
                                        },
                                    ],
                                },
                            };
                        }
                    }
                    else if (tool === "t3_thread_send") {
                        const isWorking = threads.find((t) => t.id === args.threadId)?.status === "running";
                        const turnJustEnded = args.message === "[Alice]: Steer idle fallback";
                        if (args.mode === "steer" && (!isWorking || turnJustEnded)) {
                            result = {
                                isError: true,
                                content: [{ type: "text", text: "Cannot steer idle thread" }],
                            };
                        }
                        else {
                            receivedMessages.push({
                                threadId: String(args.threadId),
                                message: String(args.message),
                                mode: String(args.mode),
                            });
                            const delivery = !isWorking ? "started" : args.mode === "queue" ? "queued" : "steered";
                            result = { structuredContent: { ok: true, delivery } };
                        }
                    }
                    else if (tool === "t3_attachment_prepare_upload") {
                        const attachmentId = `upload-${uploads.size + 1}`;
                        result = { structuredContent: { attachmentId, uploadUrl: `/api/uploads/${attachmentId}` } };
                    }
                    else if (tool === "t3_thread_send_attachments") {
                        recordDeliveredFiles(String(args.threadId), args.attachments);
                        result = { structuredContent: { ok: true } };
                    }
                    else if (tool === "t3_thread_launch") {
                        const newId = `${label}-launched-${launches.length + 1}`;
                        launches.push({ ...args, threadId: newId });
                        recordDeliveredFiles(newId, args.attachments);
                        threads.push({
                            id: newId,
                            projectId: `${label}-proj`,
                            projectName: `${label}-repo`,
                            title: String(args.title),
                            status: "idle",
                            updatedAt: new Date().toISOString(),
                        });
                        result = { structuredContent: { threadId: newId } };
                    }
                    else if (tool === "t3_thread_organize") {
                        const targetId = typeof args.threadId === "string" ? args.threadId : "";
                        if (args.action === "settle" && options?.rejectSettleIds?.has(targetId)) {
                            result = {
                                isError: true,
                                content: [
                                    {
                                        type: "text",
                                        text: `Thread ${targetId} is still running. Stop it before settling.`,
                                    },
                                ],
                            };
                        }
                        else {
                            if (args.action === "settle" && targetId) {
                                settledThreads.push(targetId);
                                const idx = threads.findIndex((t) => t.id === targetId);
                                if (idx >= 0) {
                                    threads.splice(idx, 1);
                                }
                            }
                            result = { structuredContent: { ok: true } };
                        }
                    }
                }
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }));
            });
            return;
        }
        res.writeHead(404);
        res.end();
    });
    const wss = new WebSocketServer({ noServer: true });
    const rpcWss = new WebSocketServer({ noServer: true });
    server.on("upgrade", (req, socket, head) => {
        const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
        if (url.pathname === "/ws/voice" && url.searchParams.get("wsTicket") === `ticket-${label}`) {
            wss.handleUpgrade(req, socket, head, (ws) => {
                wss.emit("connection", ws);
            });
            return;
        }
        if (url.pathname === "/ws" &&
            url.searchParams.get("wsTicket") === `rpc-${label}` &&
            url.searchParams.get("orchestrationProtocol") === "2") {
            rpcWss.handleUpgrade(req, socket, head, (ws) => {
                rpcWss.emit("connection", ws);
            });
            return;
        }
        socket.destroy();
    });
    rpcWss.on("connection", (ws) => {
        ws.on("message", (data) => {
            const reqFrame = JSON.parse(data.toString());
            if (reqFrame.tag === "assets.createUrl") {
                ws.send(JSON.stringify({
                    _tag: "Exit",
                    requestId: reqFrame.id,
                    exit: {
                        _tag: "Success",
                        value: { relativeUrl: "/api/assets/signed-clip.mp4" },
                    },
                }));
            }
        });
    });
    wss.on("connection", (ws) => {
        ws.on("message", (data, isBinary) => {
            if (isBinary) {
                const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
                voiceBytes += buf.byteLength;
                ws.send(JSON.stringify({
                    type: "update",
                    revision: 1,
                    text: { committed: "", tentative: `${label} heard ${voiceBytes} bytes` },
                }));
                return;
            }
            const cmd = JSON.parse(data.toString());
            if (cmd.type === "start") {
                ws.send(JSON.stringify({ type: "ready" }));
            }
            else if (cmd.type === "finish") {
                ws.send(JSON.stringify({ type: "finished", text: `${label} transcript (${voiceBytes}B)` }));
                ws.close(1000);
            }
        });
    });
    const port = await new Promise((resolve) => {
        server.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            resolve(typeof addr === "object" && addr ? addr.port : 0);
        });
    });
    return {
        port,
        receivedMessages,
        launches,
        deliveredFiles,
        settledThreads,
        receivedVoiceBytes: () => voiceBytes,
        close: () => new Promise((resolve) => {
            for (const client of [...wss.clients, ...rpcWss.clients])
                client.terminate();
            server.close(() => resolve());
            server.closeAllConnections();
        }),
    };
}
class TestRoomSocket {
    #ws;
    #queue = [];
    #waiters = [];
    constructor(ws) {
        this.#ws = ws;
        ws.on("message", (raw) => {
            const parsed = ServerMessageSchema.parse(JSON.parse(raw.toString()));
            const waiter = this.#waiters.shift();
            if (waiter) {
                waiter(parsed);
            }
            else {
                this.#queue.push(parsed);
            }
        });
    }
    static connect(port) {
        return new Promise((resolve, reject) => {
            const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/room`);
            ws.once("open", () => resolve(new TestRoomSocket(ws)));
            ws.once("error", reject);
        });
    }
    send(msg) {
        this.#ws.send(JSON.stringify(msg));
    }
    sendBinary(bytes) {
        this.#ws.send(bytes);
    }
    async waitFor(type, predicate) {
        const deadline = Date.now() + 8000;
        while (Date.now() < deadline) {
            const idx = this.#queue.findIndex((m) => m.type === type && (!predicate || predicate(m)));
            if (idx !== -1) {
                return this.#queue.splice(idx, 1)[0];
            }
            const next = await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${type}`)), 4000);
                this.#waiters.push((m) => {
                    clearTimeout(timer);
                    resolve(m);
                });
            });
            if (next.type === type && (!predicate || predicate(next))) {
                return next;
            }
            this.#queue.push(next);
        }
        throw new Error(`Timed out waiting for ${type}`);
    }
    close() {
        this.#ws.close();
    }
}
describe("t3-office end-to-end integration", () => {
    const cleanups = [];
    afterEach(async () => {
        while (cleanups.length > 0) {
            const fn = cleanups.pop();
            await fn();
        }
    });
    it("connects direct & tunneled BYO-T3 hosts, routes cubicle chat, proxies images, and streams local T3 /ws/voice", async () => {
        const rejectSettleIds = new Set(["alpha-main"]);
        const hostA = await startFakeT3Server("alpha", "secret-a", { rejectSettleIds });
        cleanups.push(() => hostA.close());
        const hostB = await startFakeT3Server("beta", "secret-b");
        cleanups.push(() => hostB.close());
        const office = await startOfficeServer({
            port: 0,
            allowPrivateHosts: true,
            initialT3Url: `http://127.0.0.1:${hostA.port}`,
            initialT3Token: "secret-a",
            initialT3Name: "Alpha Direct T3",
            initialT3OwnerName: "Alice",
            tunnelSecret: "room-pass",
        });
        cleanups.push(() => office.close());
        const alice = await TestRoomSocket.connect(office.port);
        cleanups.push(() => alice.close());
        alice.send({ type: "join", name: "Alice" });
        const welcomeA = await alice.waitFor("welcome");
        expect(welcomeA.hosts).toHaveLength(1);
        expect(welcomeA.threads).toHaveLength(0);
        expect(welcomeA.availableThreads).toHaveLength(1);
        const alphaHostId = welcomeA.hosts[0].id;
        alice.send({ type: "pin_thread", hostId: alphaHostId, threadId: "alpha-main" });
        const pinnedSync = await alice.waitFor("state_sync", (m) => m.threads.some((t) => t.id === "alpha-main"));
        expect(pinnedSync.layout.zones.some((z) => z.kind === "cubicle")).toBe(true);
        const connector = new T3OfficeConnector({
            serverUrl: `ws://127.0.0.1:${office.port}`,
            localT3Url: `http://127.0.0.1:${hostB.port}`,
            localT3Token: "secret-b",
            hostName: "Bob Local T3",
            ownerName: "Bob",
            secret: "room-pass",
        });
        connector.start();
        cleanups.push(() => connector.stop());
        const synced = await alice.waitFor("state_sync", (m) => m.hosts.some((h) => h.name === "Bob Local T3" && h.connected));
        const bobHost = synced.hosts.find((h) => h.name === "Bob Local T3");
        expect(bobHost.mode).toBe("tunnel");
        expect(bobHost.speechAvailable).toBe(true);
        const alphaCubicle = synced.layout.zones.find((z) => z.kind === "cubicle" && z.targetThreadId === "alpha-sub");
        expect(alphaCubicle).toBeDefined();
        alice.send({
            type: "move",
            x: alphaCubicle.rect.x + 15,
            y: alphaCubicle.rect.y + 15,
            facing: "up",
        });
        const moved = await alice.waitFor("avatar_updated", (m) => m.avatar.id === welcomeA.selfId && m.avatar.activeZoneId === alphaCubicle.id);
        expect(moved.avatar.activeZoneId).toBe(alphaCubicle.id);
        alice.send({
            type: "request_thread_messages",
            hostId: alphaCubicle.hostId,
            threadId: alphaCubicle.targetThreadId,
        });
        const threadMsgs = await alice.waitFor("thread_messages");
        expect(threadMsgs.messages[0]?.role).toBe("user");
        expect(threadMsgs.messages[1]?.role).toBe("assistant");
        expect(threadMsgs.messages[1]?.text).toContain("alpha-sub");
        expect(threadMsgs.threadStatus).toBe("running");
        expect(threadMsgs.activity.some((a) => a.kind === "reasoning")).toBe(true);
        expect(threadMsgs.activity.some((a) => a.kind === "file" && a.title === "src/auth.ts")).toBe(true);
        const proxiedImgUrl = threadMsgs.messages[1]?.attachments[0]?.url;
        expect(proxiedImgUrl).toMatch(/^\/api\/hosts\/.*\/asset\?path=/);
        const imgRes = await fetch(`http://127.0.0.1:${office.port}${proxiedImgUrl}`);
        expect(imgRes.status).toBe(200);
        expect(imgRes.headers.get("content-type")).toBe("image/png");
        const videoRes = await fetch(`http://127.0.0.1:${office.port}/api/hosts/${encodeURIComponent(alphaHostId)}/asset?threadId=alpha-sub&mediaPath=/tmp/clip.mp4`, { headers: { Range: "bytes=0-3" } });
        expect(videoRes.status).toBe(206);
        expect(videoRes.headers.get("content-type")).toBe("video/mp4");
        expect(videoRes.headers.get("content-range")).toBe("bytes 0-3/16");
        expect(await videoRes.text()).toBe("0000");
        alice.send({
            type: "send_message",
            hostId: alphaCubicle.hostId,
            threadId: alphaCubicle.targetThreadId,
            text: "Check the auth middleware",
            mode: "steer",
        });
        await alice.waitFor("thread_messages");
        expect(hostA.receivedMessages).toEqual([
            {
                threadId: "alpha-sub",
                message: "[Alice]: Check the auth middleware",
                mode: "steer",
            },
        ]);
        alice.send({
            type: "send_message",
            hostId: alphaCubicle.hostId,
            threadId: alphaCubicle.targetThreadId,
            text: "Steer idle fallback",
            mode: "steer",
        });
        await alice.waitFor("thread_messages");
        expect(hostA.receivedMessages[1]).toEqual({
            threadId: "alpha-sub",
            message: "[Alice]: Steer idle fallback",
            mode: "auto",
        });
        const bob = await TestRoomSocket.connect(office.port);
        cleanups.push(() => bob.close());
        bob.send({ type: "join", name: "Bob" });
        await bob.waitFor("welcome");
        bob.send({ type: "set_personal_t3", hostId: bobHost.id });
        await bob.waitFor("avatar_updated", (m) => m.avatar.personalT3HostId === bobHost.id);
        bob.send({ type: "voice_start", zoneId: alphaCubicle.id, hostId: alphaCubicle.hostId });
        const bobVoiceLocked = await bob.waitFor("error", (m) => m.message.includes("locked"));
        expect(bobVoiceLocked.message).toContain("locked");
        alice.send({
            type: "set_room_lock",
            hostId: alphaHostId,
            threadId: "alpha-main",
            unlocked: true,
        });
        await bob.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "alpha-main" && r.unlocked === true));
        bob.send({ type: "voice_start", zoneId: alphaCubicle.id, hostId: alphaCubicle.hostId });
        await bob.waitFor("voice_status", (m) => m.active && m.targetHostId === bobHost.id);
        bob.sendBinary(new Uint8Array(3200));
        const liveUpdate = await bob.waitFor("voice_transcript", (m) => !m.final);
        expect(liveUpdate.hostId).toBe(bobHost.id);
        expect(liveUpdate.tentative).toContain("beta heard 3200 bytes");
        bob.send({ type: "voice_stop" });
        const finalTranscript = await bob.waitFor("voice_transcript", (m) => m.final);
        expect(finalTranscript.committed).toBe("beta transcript (3200B)");
        expect(hostB.receivedVoiceBytes()).toBe(3200);
        expect(hostA.receivedVoiceBytes()).toBe(0);
        alice.send({
            type: "set_room_lock",
            hostId: alphaHostId,
            threadId: "alpha-main",
            unlocked: false,
        });
        await bob.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "alpha-main" && r.unlocked === false));
        const hostC = await startFakeT3Server("gamma", "secret-c", {
            requireDedicatedMcpToken: true,
        });
        cleanups.push(() => hostC.close());
        alice.send({
            type: "register_pairing_link",
            pairingInput: `http://127.0.0.1:${hostC.port}/pair#token=pair-gamma`,
            ownerName: "Alice",
        });
        const pairedSync = await alice.waitFor("state_sync", (m) => m.hosts.some((h) => h.name === "gamma Auto-Detected T3" && h.connected));
        expect(pairedSync.hosts.some((h) => h.name === "gamma Auto-Detected T3")).toBe(true);
        const hallway = pinnedSync.layout.hallwayRect;
        const sofaX = Math.round(hallway.x + 220);
        const sofaY = Math.round(hallway.y + hallway.h / 2);
        alice.send({ type: "place_furniture", kind: "sofa", x: sofaX, y: sofaY, rotation: 0 });
        const placedA = await alice.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "sofa"));
        const placedB = await bob.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "sofa"));
        expect(placedA.furniture.some((f) => f.kind === "ride_rack")).toBe(true);
        const sofaA = placedA.furniture.find((f) => f.kind === "sofa");
        const sofaB = placedB.furniture.find((f) => f.kind === "sofa");
        expect(sofaA.kind).toBe("sofa");
        expect(sofaB.x).toBe(sofaX);
        alice.send({
            type: "sit",
            furnitureId: sofaA.id,
            x: sofaX,
            y: sofaY,
            rotation: 0,
        });
        const seated = await alice.waitFor("avatar_updated", (m) => m.avatar.id === welcomeA.selfId && m.avatar.sittingOnId === sofaA.id);
        expect(seated.avatar.sittingOnId).toBe(sofaA.id);
        bob.send({ type: "remove_furniture", id: sofaA.id });
        const removedA = await alice.waitFor("furniture_sync", (m) => m.furniture.every((f) => f.id !== sofaA.id));
        expect(removedA.furniture.some((f) => f.id === sofaA.id)).toBe(false);
        const alphaRoom = pinnedSync.layout.rooms.find((r) => r.threadId === "alpha-main");
        expect(alphaRoom.unlocked).toBe(false);
        alice.send({
            type: "place_furniture",
            kind: "armchair",
            x: alphaRoom.rect.x + 80,
            y: alphaRoom.rect.y + 80,
            rotation: Math.PI / 2,
        });
        const placedInRoom = await alice.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "armchair"));
        const aliceChairId = placedInRoom.furniture.find((f) => f.kind === "armchair").id;
        const chairX = alphaRoom.rect.x + 80;
        alice.send({
            type: "sit",
            furnitureId: aliceChairId,
            x: chairX,
            y: alphaRoom.rect.y + 80,
            rotation: Math.PI / 2,
        });
        await alice.waitFor("avatar_updated", (m) => m.avatar.sittingOnId === aliceChairId);
        bob.send({ type: "sit", furnitureId: "seat:bench-1-1", x: sofaX, y: sofaY, rotation: 0 });
        await alice.waitFor("avatar_updated", (m) => m.avatar.sittingOnId === "seat:bench-1-1");
        office.hosts.unpinThread(alphaHostId, "alpha-main");
        const hidden = await alice.waitFor("state_sync", (m) => !m.layout.rooms.some((room) => room.id === alphaRoom.id) &&
            m.avatars.some((avatar) => avatar.id === welcomeA.selfId && avatar.x === chairX));
        expect(hidden.furniture.some((item) => item.id === aliceChairId)).toBe(false);
        expect(hidden.avatars.find((avatar) => avatar.id === welcomeA.selfId).sittingOnId).toBeNull();
        expect(hidden.avatars.map((avatar) => avatar.sittingOnId)).toContain("seat:bench-1-1");
        office.hosts.pinThread(alphaHostId, "alpha-main");
        const reopened = await alice.waitFor("state_sync", (m) => m.furniture.some((item) => item.id === aliceChairId));
        expect(reopened.layout.rooms.some((room) => room.id === alphaRoom.id)).toBe(true);
        bob.send({
            type: "send_message",
            hostId: alphaHostId,
            threadId: "alpha-main",
            text: "Bob blocked in locked room",
            mode: "steer",
        });
        const bobLockedChatErr = await bob.waitFor("error", (m) => m.message.includes("locked"));
        expect(bobLockedChatErr.message).toContain("locked");
        bob.send({
            type: "place_furniture",
            kind: "plant",
            x: alphaRoom.rect.x + 120,
            y: alphaRoom.rect.y + 80,
            rotation: 0,
        });
        const bobLockedBuildErr = await bob.waitFor("error", (m) => m.message.includes("locked"));
        expect(bobLockedBuildErr.message).toContain("locked");
        bob.send({ type: "remove_furniture", id: aliceChairId });
        const bobLockedDelErr = await bob.waitFor("error", (m) => m.message.includes("locked"));
        expect(bobLockedDelErr.message).toContain("locked");
        bob.send({
            type: "set_room_lock",
            hostId: alphaHostId,
            threadId: "alpha-main",
            unlocked: true,
        });
        const bobLockErr = await bob.waitFor("error", (m) => m.message.includes("Only the room owner"));
        expect(bobLockErr.message).toContain("Only the room owner");
        alice.send({
            type: "set_room_lock",
            hostId: alphaHostId,
            threadId: "alpha-main",
            unlocked: true,
        });
        const unlockedSync = await bob.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "alpha-main" && r.unlocked === true));
        expect(unlockedSync.layout.rooms.find((r) => r.threadId === "alpha-main")?.unlocked).toBe(true);
        bob.send({
            type: "send_message",
            hostId: alphaHostId,
            threadId: "alpha-main",
            text: "Bob allowed in unlocked room",
            mode: "steer",
        });
        await bob.waitFor("thread_messages");
        expect(hostA.receivedMessages.some((m) => m.message === "[Bob]: Bob allowed in unlocked room")).toBe(true);
        bob.send({
            type: "place_furniture",
            kind: "plant",
            x: alphaRoom.rect.x + 130,
            y: alphaRoom.rect.y + 80,
            rotation: 0,
        });
        const bobPlacedPlant = await bob.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "plant"));
        const bobPlantId = bobPlacedPlant.furniture.find((f) => f.kind === "plant").id;
        bob.send({ type: "remove_furniture", id: bobPlantId });
        await bob.waitFor("furniture_sync", (m) => m.furniture.every((f) => f.id !== bobPlantId));
        bob.send({ type: "settle_thread", hostId: alphaHostId, threadId: "alpha-sub" });
        const bobSettleErr = await bob.waitFor("error", (m) => m.message.includes("Only the room owner"));
        expect(bobSettleErr.message).toContain("Only the room owner");
        alice.send({
            type: "set_room_lock",
            hostId: alphaHostId,
            threadId: "alpha-main",
            unlocked: false,
        });
        await alice.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "alpha-main" && r.unlocked === false));
        alice.send({
            type: "move",
            x: Math.round(alphaRoom.rect.x + alphaRoom.rect.w / 2),
            y: Math.round(alphaRoom.rect.y + alphaRoom.rect.h / 2),
            facing: "up",
        });
        await alice.waitFor("avatar_updated", (m) => m.avatar.id === welcomeA.selfId && m.avatar.x === Math.round(alphaRoom.rect.x + alphaRoom.rect.w / 2));
        alice.send({ type: "settle_thread", hostId: alphaHostId, threadId: "alpha-main" });
        const settleErr = await alice.waitFor("error", (m) => m.message.includes("still running"));
        expect(settleErr.message).toContain("still running");
        expect(office.office.getLayout().rooms.some((r) => r.threadId === "alpha-main")).toBe(true);
        expect(office.hosts.getFurniture().some((f) => f.id === aliceChairId)).toBe(true);
        alice.send({ type: "settle_thread", hostId: alphaHostId, threadId: "alpha-sub" });
        const subSettledSync = await alice.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "alpha-main") &&
            !m.layout.zones.some((z) => z.targetThreadId === "alpha-sub"));
        expect(hostA.settledThreads).toContain("alpha-sub");
        expect(subSettledSync.layout.rooms.some((r) => r.threadId === "alpha-main")).toBe(true);
        expect(office.hosts.getFurniture().some((f) => f.id === aliceChairId)).toBe(true);
        rejectSettleIds.delete("alpha-main");
        const liveAlphaRoom = office.office.getLayout().rooms.find((r) => r.threadId === "alpha-main");
        const expectedDoorX = Math.round(liveAlphaRoom.doorRect.x + liveAlphaRoom.doorRect.w / 2);
        alice.send({ type: "settle_thread", hostId: alphaHostId, threadId: "alpha-main" });
        await alice.waitFor("furniture_sync", (m) => m.furniture.every((f) => f.id !== aliceChairId));
        const evacuatedAlice = await alice.waitFor("avatar_updated", (m) => m.avatar.id === welcomeA.selfId && m.avatar.x === expectedDoorX);
        expect(hostA.settledThreads).toContain("alpha-main");
        expect(evacuatedAlice.avatar.x).toBe(expectedDoorX);
        expect(evacuatedAlice.avatar.y).toBeGreaterThanOrEqual(office.office.getLayout().hallwayRect.y);
        expect(evacuatedAlice.avatar.y).toBeLessThanOrEqual(office.office.getLayout().hallwayRect.y + office.office.getLayout().hallwayRect.h);
        alice.send({
            type: "launch_thread",
            hostId: alphaHostId,
            projectId: "alpha-proj",
            title: "Fresh Recycled Room",
            message: "Hello",
            scratch: false,
            worktree: false,
        });
        const recycledFurn = await alice.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "armchair"));
        expect(recycledFurn.furniture.some((f) => f.kind === "armchair")).toBe(true);
        const carolHall = office.office.getLayout().hallwayRect;
        const carolX = Math.round(carolHall.x + 240);
        const carolY = Math.round(carolHall.y + carolHall.h / 2);
        const carol1 = await TestRoomSocket.connect(office.port);
        cleanups.push(() => carol1.close());
        carol1.send({ type: "join", name: "Carol", externalUserId: "discord-user-42" });
        const carolWelcome1 = await carol1.waitFor("welcome");
        carol1.send({ type: "move", x: carolX, y: carolY, facing: "right" });
        await carol1.waitFor("avatar_updated", (m) => m.avatar.id === carolWelcome1.selfId && m.avatar.x === carolX);
        carol1.close();
        const carol2 = await TestRoomSocket.connect(office.port);
        cleanups.push(() => carol2.close());
        carol2.send({ type: "join", name: "Carol", externalUserId: "discord-user-42" });
        const carolWelcome2 = await carol2.waitFor("welcome");
        const restoredCarol = carolWelcome2.avatars.find((a) => a.id === carolWelcome2.selfId);
        expect(restoredCarol?.x).toBe(carolX);
        expect(restoredCarol?.y).toBe(carolY);
        expect(restoredCarol?.facing).toBe("right");
        const carol3 = await TestRoomSocket.connect(office.port);
        cleanups.push(() => carol3.close());
        carol3.send({ type: "join", name: "Carol", externalUserId: "discord-user-42" });
        const carolWelcome3 = await carol3.waitFor("welcome");
        expect(carolWelcome3.selfId).toBe(carolWelcome2.selfId);
        expect(carolWelcome3.avatars.filter((a) => a.name === "Carol")).toHaveLength(1);
        carol2.close();
        carol3.send({ type: "move", x: carolX + 40, y: carolY, facing: "up" });
        const movedCarol3 = await carol3.waitFor("avatar_updated", (m) => m.avatar.id === carolWelcome3.selfId && m.avatar.x === carolX + 40);
        expect(movedCarol3.avatar.x).toBe(carolX + 40);
        alice.send({ type: "typing_state", typing: true });
        const typingOn = await bob.waitFor("avatar_updated", (m) => m.avatar.id === welcomeA.selfId && m.avatar.typing === true);
        expect(typingOn.avatar.typing).toBe(true);
        alice.send({ type: "typing_state", typing: false });
        const typingOff = await bob.waitFor("avatar_updated", (m) => m.avatar.id === welcomeA.selfId && m.avatar.typing === false);
        expect(typingOff.avatar.typing).toBe(false);
        alice.send({ type: "toggle_host", hostId: alphaHostId, enabled: false });
        const offlineSync = await alice.waitFor("state_sync", (m) => m.hosts.some((h) => h.id === alphaHostId && !h.enabled) &&
            m.layout.rooms.some((r) => r.hostId === alphaHostId && r.hostEnabled === false));
        const offlineRoom = offlineSync.layout.rooms.find((r) => r.title === "Fresh Recycled Room");
        expect(offlineRoom.hostEnabled).toBe(false);
        alice.send({
            type: "place_furniture",
            kind: "slot_machine",
            x: offlineRoom.rect.x + 120,
            y: offlineRoom.rect.y + 120,
            rotation: 0,
        });
        const offlineBuildErr = await alice.waitFor("error", (m) => m.message.includes("offline"));
        expect(offlineBuildErr.message).toContain("offline");
        alice.send({
            type: "send_message",
            hostId: alphaHostId,
            threadId: offlineRoom.threadId,
            text: "Blocked while T3 Off",
            mode: "steer",
        });
        const offlineChatErr = await alice.waitFor("error", (m) => m.message.includes("offline"));
        expect(offlineChatErr.message).toContain("offline");
        alice.send({ type: "toggle_host", hostId: alphaHostId, enabled: true });
        const restoredSync = await alice.waitFor("state_sync", (m) => m.hosts.some((h) => h.id === alphaHostId && h.enabled) &&
            m.layout.rooms.some((r) => r.title === "Fresh Recycled Room" && r.hostEnabled === true));
        const onlineRoom = restoredSync.layout.rooms.find((r) => r.title === "Fresh Recycled Room");
        expect(onlineRoom.hostEnabled).toBe(true);
        alice.send({
            type: "place_furniture",
            kind: "slot_machine",
            x: onlineRoom.rect.x + 140,
            y: onlineRoom.rect.y + 120,
            rotation: 0.4,
        });
        const withCasino = await alice.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "slot_machine"));
        const casinoId = withCasino.furniture.find((f) => f.kind === "slot_machine").id;
        alice.send({ type: "interact_furniture", furnitureId: casinoId });
        const casinoEvent = await bob.waitFor("furniture_interaction", (m) => m.furnitureId === casinoId);
        expect(casinoEvent.reels).toHaveLength(3);
        expect(["jackpot", "win", "lose"]).toContain(casinoEvent.outcome);
        alice.send({
            type: "place_furniture",
            kind: "floor_lamp",
            x: onlineRoom.rect.x + 180,
            y: onlineRoom.rect.y + 120,
            rotation: 0,
        });
        const withLamp = await alice.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "floor_lamp"));
        const lampId = withLamp.furniture.find((f) => f.kind === "floor_lamp").id;
        expect(withLamp.furniture.find((f) => f.id === lampId)?.lit).toBe(true);
        alice.send({ type: "interact_furniture", furnitureId: lampId });
        const lampOffEvent = await alice.waitFor("furniture_interaction", (m) => m.furnitureId === lampId && m.outcome === "toggle_off");
        expect(lampOffEvent.lit).toBe(false);
        const syncedLampOff = await alice.waitFor("furniture_sync", (m) => m.furniture.find((f) => f.id === lampId)?.lit === false);
        expect(syncedLampOff.furniture.find((f) => f.id === lampId)?.lit).toBe(false);
        alice.send({
            type: "place_furniture",
            kind: "jukebox",
            x: onlineRoom.rect.x + 220,
            y: onlineRoom.rect.y + 120,
            rotation: 0,
        });
        const withJukebox = await alice.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "jukebox"));
        const jukeboxId = withJukebox.furniture.find((f) => f.kind === "jukebox").id;
        alice.send({ type: "interact_furniture", furnitureId: jukeboxId, track: "new_year" });
        const jukeboxTrackEvent = await alice.waitFor("furniture_interaction", (m) => m.furnitureId === jukeboxId && m.track === "new_year");
        expect(jukeboxTrackEvent.lit).toBe(true);
        expect(jukeboxTrackEvent.outcome).toBe("toggle_on");
        const syncedJukeboxTrack = await alice.waitFor("furniture_sync", (m) => m.furniture.find((f) => f.id === jukeboxId)?.track === "new_year");
        expect(syncedJukeboxTrack.furniture.find((f) => f.id === jukeboxId)?.lit).toBe(true);
        alice.send({ type: "interact_furniture", furnitureId: jukeboxId, track: null });
        const jukeboxPauseEvent = await alice.waitFor("furniture_interaction", (m) => m.furnitureId === jukeboxId && m.outcome === "toggle_off");
        expect(jukeboxPauseEvent.lit).toBe(false);
        expect(jukeboxPauseEvent.track).toBeNull();
        const connectorRes = await fetch(`http://127.0.0.1:${office.port}/api/connector.mjs`);
        expect(connectorRes.status).toBe(200);
        const connectorBody = await connectorRes.text();
        expect(connectorBody).toContain("tunnel_hello");
    });
    it("closes a departing user's rooms after reconnect grace while preserving other users' rooms", async () => {
        const hostA = await startFakeT3Server("graceA", "tok-graceA");
        cleanups.push(() => hostA.close());
        const hostB = await startFakeT3Server("graceB", "tok-graceB");
        cleanups.push(() => hostB.close());
        const office = await startOfficeServer({
            port: 0,
            allowPrivateHosts: true,
            disconnectCleanupGraceMs: 140,
        });
        cleanups.push(() => office.close());
        const alice = await TestRoomSocket.connect(office.port);
        cleanups.push(() => alice.close());
        alice.send({ type: "join", name: "Alice", externalUserId: "u-alice-grace" });
        await alice.waitFor("welcome");
        const bob = await TestRoomSocket.connect(office.port);
        cleanups.push(() => bob.close());
        bob.send({ type: "join", name: "Bob", externalUserId: "u-bob-grace" });
        await bob.waitFor("welcome");
        alice.send({
            type: "register_direct_host",
            name: "Alice Host",
            baseUrl: `http://127.0.0.1:${hostA.port}`,
            token: "tok-graceA",
            ownerName: "Alice",
        });
        const syncA = await alice.waitFor("state_sync", (m) => m.hosts.some((h) => h.name === "Alice Host" && h.connected));
        const hostAId = syncA.hosts.find((h) => h.name === "Alice Host").id;
        alice.send({ type: "pin_thread", hostId: hostAId, threadId: "graceA-main" });
        await bob.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "graceA-main"));
        bob.send({
            type: "register_direct_host",
            name: "Bob Host",
            baseUrl: `http://127.0.0.1:${hostB.port}`,
            token: "tok-graceB",
            ownerName: "Bob",
        });
        const syncB = await bob.waitFor("state_sync", (m) => m.hosts.some((h) => h.name === "Bob Host" && h.connected));
        const hostBId = syncB.hosts.find((h) => h.name === "Bob Host").id;
        bob.send({ type: "pin_thread", hostId: hostBId, threadId: "graceB-main" });
        await bob.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "graceA-main") &&
            m.layout.rooms.some((r) => r.threadId === "graceB-main"));
        alice.close();
        const afterAliceLeft = await bob.waitFor("state_sync", (m) => !m.layout.rooms.some((r) => r.threadId === "graceA-main") &&
            m.layout.rooms.some((r) => r.threadId === "graceB-main"));
        expect(afterAliceLeft.layout.rooms.map((r) => r.threadId)).toEqual(["graceB-main"]);
    });
    it("shows both the first booth reply and follow-ups without Discord", async () => {
        const office = await startOfficeServer({ port: 0, demoMode: true });
        cleanups.push(() => office.close());
        const alice = await TestRoomSocket.connect(office.port);
        cleanups.push(() => alice.close());
        alice.send({ type: "join", name: "Alice" });
        await alice.waitFor("welcome");
        alice.send({ type: "send_vakhter_message", text: "Привет" });
        const { state } = await alice.waitFor("vakhter_state");
        const first = await alice.waitFor("thread_messages");
        expect(first.threadId).toBe(state.threadId);
        expect(first.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
        expect(first.messages[0].text).toBe("[Alice]: Привет");
        alice.send({ type: "send_vakhter_message", text: "Как дела?" });
        const next = await alice.waitFor("thread_messages");
        expect(next.threadId).toBe(first.threadId);
        expect(next.messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
        expect(next.messages[2].text).toBe("[Alice]: Как дела?");
    });
    it("rejects private/localhost host registration by default and allows doorway furniture placement", async () => {
        const office = await startOfficeServer({
            port: 0,
            demoMode: true,
        });
        cleanups.push(() => office.close());
        const alice = await TestRoomSocket.connect(office.port);
        cleanups.push(() => alice.close());
        alice.send({ type: "join", name: "Alice" });
        const welcome = await alice.waitFor("welcome");
        alice.send({
            type: "register_pairing_link",
            pairingInput: "http://192.168.1.5:3773/pair#token=abc",
            ownerName: "Alice",
        });
        const pairingErr = await alice.waitFor("error", (m) => m.message.includes("Localhost and private LAN"));
        expect(pairingErr.message).toContain("Tailscale (*.ts.net)");
        alice.send({
            type: "register_direct_host",
            name: "Local",
            baseUrl: "http://127.0.0.1:3773",
            token: "tok",
            ownerName: "Alice",
        });
        const directErr = await alice.waitFor("error", (m) => m.message.includes("Localhost and private LAN"));
        expect(directErr.message).toContain("Tailscale (*.ts.net)");
        const firstRoom = welcome.layout.rooms[0];
        const doorX = Math.round(firstRoom.doorRect.x + firstRoom.doorRect.w / 2);
        const doorY = Math.round(firstRoom.doorRect.y + firstRoom.doorRect.h / 2);
        const roomOwner = await TestRoomSocket.connect(office.port);
        cleanups.push(() => roomOwner.close());
        roomOwner.send({ type: "join", name: firstRoom.ownerName });
        await roomOwner.waitFor("welcome");
        roomOwner.send({
            type: "place_furniture",
            kind: "plant",
            x: doorX,
            y: doorY,
            rotation: 0,
        });
        const synced = await roomOwner.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "plant" && f.x === doorX && f.y === doorY));
        expect(synced.furniture.some((f) => f.kind === "plant" && f.x === doorX && f.y === doorY)).toBe(true);
    });
    it("delivers files from every office composer to the agent, in new and existing threads", async () => {
        const office = await startOfficeServer({ port: 0, demoMode: false });
        cleanups.push(() => office.close());
        const alice = await TestRoomSocket.connect(office.port);
        cleanups.push(() => alice.close());
        alice.send({ type: "join", name: "Alice" });
        await alice.waitFor("welcome");
        const host = await startFakeT3Server("files", "tok-files");
        cleanups.push(() => host.close());
        const hostId = office.hosts.registerDirectHost({
            name: "Files Host",
            baseUrl: `http://127.0.0.1:${host.port}`,
            token: "tok-files",
            ownerName: "Alice",
            ownerUserId: undefined,
        });
        await office.hosts.refreshHost(hostId);
        const file = (content) => [
            { name: `${content}.txt`, mimeType: "text/plain", base64: Buffer.from(content).toString("base64") },
        ];
        alice.send({ type: "send_vakhter_message", text: "Look at this", attachments: file("first") });
        const vakhterChat = await alice.waitFor("thread_messages");
        expect(vakhterChat.messages.find((m) => m.role === "user")?.attachments[0]?.name).toBe("first.txt");
        alice.send({ type: "send_vakhter_message", text: "", attachments: file("second") });
        await alice.waitFor("thread_messages");
        alice.send({ type: "launch_thread", hostId, title: "Room", message: "Fix it", attachments: file("third") });
        const room = await alice.waitFor("thread_created");
        alice.send({
            type: "send_message",
            hostId,
            threadId: room.threadId,
            text: "And this",
            mode: "auto",
            attachments: file("fourth"),
        });
        await expect.poll(() => host.deliveredFiles).toEqual([
            { threadId: vakhterChat.threadId, name: "first.txt", content: "first" },
            { threadId: vakhterChat.threadId, name: "second.txt", content: "second" },
            { threadId: room.threadId, name: "third.txt", content: "third" },
            { threadId: room.threadId, name: "fourth.txt", content: "fourth" },
        ]);
    });
    it("persists and re-attaches user-uploaded attachments and configures thread models", async () => {
        const office = await startOfficeServer({
            port: 0,
            demoMode: true,
        });
        cleanups.push(() => office.close());
        const alice = await TestRoomSocket.connect(office.port);
        cleanups.push(() => alice.close());
        alice.send({ type: "join", name: "Alice" });
        await alice.waitFor("welcome");
        const host = await startFakeT3Server("attach", "tok-attach");
        cleanups.push(() => host.close());
        const hostId = office.hosts.registerDirectHost({
            name: "Attach Host",
            baseUrl: `http://127.0.0.1:${host.port}`,
            token: "tok-attach",
            ownerName: "Alice",
            ownerUserId: undefined,
        });
        await office.hosts.refreshHost(hostId);
        const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        const adapter = office.hosts.getAdapter(hostId);
        const origSend = adapter.sendMessage.bind(adapter);
        const sentTexts = [];
        adapter.sendMessage = async (threadId, text, mode, attachments) => {
            sentTexts.push({ text, createdAt: new Date().toISOString() });
            if (!attachments || attachments.length === 0) {
                await origSend(threadId, text, mode);
            }
        };
        const origRead = adapter.readThread.bind(adapter);
        let configuredModel = "claude-sonnet-4";
        adapter.configureThread = async (_threadId, modelSelection) => {
            configuredModel = modelSelection.model;
        };
        adapter.readThread = async (threadId) => {
            if (threadId === "attach-forwarded") {
                return {
                    messages: sentTexts.map((entry, idx) => ({
                        id: `u-fwd-${idx}`,
                        role: "user",
                        author: null,
                        text: entry.text,
                        createdAt: entry.createdAt,
                        attachments: [],
                        toolName: null,
                        status: null,
                        senderThreadId: "attach-main",
                    })),
                    subagents: [],
                    activity: [],
                    devices: [],
                    standSummary: { mediaCount: 0, browserTabCount: 0, deviceCount: 0, stands: [] },
                    threadStatus: "idle",
                    threadConfig: null, pendingRequestCount: 0,
                };
            }
            const base = await origRead(threadId);
            return {
                ...base,
                messages: [
                    ...base.messages,
                    ...sentTexts.map((entry, idx) => ({
                        id: `u-echo-${idx}`,
                        role: "user",
                        author: null,
                        text: entry.text,
                        createdAt: entry.createdAt,
                        attachments: [],
                        toolName: null,
                        status: null,
                    })),
                ],
                threadConfig: {
                    modelSelection: {
                        instanceId: "claudeAgent",
                        model: configuredModel,
                        options: { effort: "high" },
                    },
                    runtimeMode: "full-access",
                    interactionMode: "default",
                },
            };
        };
        alice.send({
            type: "send_message",
            hostId,
            threadId: "attach-main",
            text: "Check this screenshot",
            mode: "auto",
            attachments: [
                {
                    name: "bug.png",
                    mimeType: "image/png",
                    base64: pngBytes.toString("base64"),
                },
            ],
        });
        const afterSend = await alice.waitFor("thread_messages", (m) => m.threadId === "attach-main");
        const echoed = afterSend.messages.find((m) => m.text === "[Alice]: Check this screenshot");
        expect(echoed?.attachments).toHaveLength(1);
        const attUrl = echoed.attachments[0].url;
        expect(attUrl).toMatch(/^\/api\/office-attachments\/[a-f0-9]+$/);
        expect(afterSend.media).toContainEqual(expect.objectContaining({ url: attUrl, kind: "image" }));
        alice.send({
            type: "request_thread_messages",
            hostId,
            threadId: "attach-main",
            knownMediaCount: afterSend.media.length,
        });
        const unchanged = await alice.waitFor("thread_messages", (m) => m.threadId === "attach-main");
        expect(unchanged.media).toBeUndefined();
        expect(unchanged.standSummary?.mediaCount).toBe(afterSend.media.length);
        const attRes = await fetch(`http://127.0.0.1:${office.port}${attUrl}`);
        expect(attRes.status).toBe(200);
        expect(attRes.headers.get("content-type")).toBe("image/png");
        expect(attRes.headers.get("cache-control")).toBe("private, max-age=86400");
        expect(Buffer.from(await attRes.arrayBuffer()).equals(pngBytes)).toBe(true);
        alice.send({
            type: "request_thread_messages",
            hostId,
            threadId: "attach-forwarded",
        });
        const forwarded = await alice.waitFor("thread_messages", (m) => m.threadId === "attach-forwarded");
        expect(forwarded.messages[0]?.attachments).toHaveLength(1);
        expect(forwarded.messages[0]?.attachments[0]?.url).toBe(attUrl);
        alice.send({
            type: "configure_thread",
            hostId,
            threadId: "attach-main",
            modelSelection: {
                instanceId: "claudeAgent",
                model: "claude-opus-5-5",
                options: { effort: "high" },
            },
        });
        const afterConfig = await alice.waitFor("thread_messages", (m) => m.threadConfig?.modelSelection.model === "claude-opus-5-5");
        expect(afterConfig.threadConfig?.modelSelection.model).toBe("claude-opus-5-5");
    });
    it("preserves pinned rooms across disconnect/reload and rejects same-name imposters with different user IDs", async () => {
        const fakeT3 = await startFakeT3Server("persist", "tok-persist");
        cleanups.push(() => fakeT3.close());
        const office = await startOfficeServer({
            port: 0,
            allowPrivateHosts: true,
        });
        cleanups.push(() => office.close());
        const ownerFirst = await TestRoomSocket.connect(office.port);
        cleanups.push(() => ownerFirst.close());
        ownerFirst.send({ type: "join", name: "Artem", externalUserId: "discord:9999" });
        await ownerFirst.waitFor("welcome");
        ownerFirst.send({
            type: "register_direct_host",
            name: "Artem Host",
            baseUrl: `http://127.0.0.1:${fakeT3.port}`,
            token: "tok-persist",
            ownerName: "Artem",
        });
        const synced = await ownerFirst.waitFor("state_sync", (m) => m.hosts.some((h) => h.name === "Artem Host" && h.connected));
        const hostId = synced.hosts.find((h) => h.name === "Artem Host").id;
        ownerFirst.send({ type: "pin_thread", hostId, threadId: "persist-main" });
        await ownerFirst.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "persist-main"));
        ownerFirst.close();
        await new Promise((r) => setTimeout(r, 120));
        const imposter = await TestRoomSocket.connect(office.port);
        cleanups.push(() => imposter.close());
        imposter.send({ type: "join", name: "Artem", externalUserId: "discord:1111" });
        await imposter.waitFor("welcome");
        imposter.send({
            type: "send_message",
            hostId,
            threadId: "persist-main",
            text: "imposter attack",
            mode: "auto",
        });
        const imposterErr = await imposter.waitFor("error");
        expect(imposterErr.message).toMatch(/locked|owner/i);
        const otherT3 = await startFakeT3Server("meanwhile", "tok-meanwhile");
        cleanups.push(() => otherT3.close());
        imposter.send({ type: "register_direct_host", name: "Other Host", baseUrl: `http://127.0.0.1:${otherT3.port}`, token: "tok-meanwhile", ownerName: "Artem" });
        const whileAway = await imposter.waitFor("state_sync", (m) => m.hosts.some((h) => h.name === "Other Host" && h.connected));
        expect(whileAway.layout.rooms).toEqual([]);
        const ownerReloaded = await TestRoomSocket.connect(office.port);
        cleanups.push(() => ownerReloaded.close());
        ownerReloaded.send({ type: "join", name: "Artem", externalUserId: "discord:9999" });
        const ownerWelcome = await ownerReloaded.waitFor("welcome");
        expect(ownerWelcome.layout.rooms.map((r) => r.threadId)).toEqual(["persist-main"]);
        ownerReloaded.send({
            type: "send_message",
            hostId,
            threadId: "persist-main",
            text: "hello from reloaded owner",
            mode: "auto",
        });
        const afterSend = await ownerReloaded.waitFor("thread_messages", (m) => m.threadId === "persist-main");
        expect(afterSend.messages.length).toBeGreaterThan(0);
        expect(fakeT3.receivedMessages.some((m) => m.message === "[Artem]: hello from reloaded owner")).toBe(true);
    });
    it("keeps composer drafts private and clears holdingPtt immediately on voice_stop or send_message", async () => {
        const fakeT3 = await startFakeT3Server("draftsync", "tok-draftsync");
        cleanups.push(() => fakeT3.close());
        const office = await startOfficeServer({
            port: 0,
            allowPrivateHosts: true,
            initialT3Url: `http://127.0.0.1:${fakeT3.port}`,
            initialT3Token: "tok-draftsync",
            initialT3Name: "Alice T3",
            initialT3OwnerName: "Alice",
        });
        cleanups.push(() => office.close());
        const alice = await TestRoomSocket.connect(office.port);
        const bob = await TestRoomSocket.connect(office.port);
        cleanups.push(() => alice.close());
        cleanups.push(() => bob.close());
        alice.send({ type: "join", name: "Alice", externalUserId: "u-alice-draft" });
        const aliceWelcome = await alice.waitFor("welcome");
        bob.send({ type: "join", name: "Bob", externalUserId: "u-bob-draft" });
        await bob.waitFor("welcome");
        const hostId = aliceWelcome.hosts[0].id;
        alice.send({ type: "pin_thread", hostId, threadId: "draftsync-main" });
        const synced = await bob.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "draftsync-main"));
        const room = synced.layout.rooms.find((r) => r.threadId === "draftsync-main");
        alice.send({
            type: "composer_draft",
            channelKey: `${hostId}:draftsync-main`,
            text: "private prompt",
            tentativeVoice: "",
            recording: false,
        });
        const charlie = await TestRoomSocket.connect(office.port);
        cleanups.push(() => charlie.close());
        charlie.send({ type: "join", name: "Charlie" });
        const charlieWelcome = await charlie.waitFor("welcome");
        expect(charlieWelcome.composerDrafts).toEqual([]);
        alice.send({
            type: "voice_start",
            zoneId: room.mainDeskZoneId,
            hostId,
            source: "browser",
        });
        await bob.waitFor("avatar_updated", (m) => m.avatar.name === "Alice" && m.avatar.holdingPtt);
        alice.sendBinary(new Uint8Array(640));
        alice.send({ type: "voice_stop" });
        const clearedOnStop = await bob.waitFor("avatar_updated", (m) => m.avatar.name === "Alice" && !m.avatar.holdingPtt);
        expect(clearedOnStop.avatar.holdingPtt).toBe(false);
        alice.send({
            type: "voice_start",
            zoneId: room.mainDeskZoneId,
            hostId,
            source: "browser",
        });
        await bob.waitFor("avatar_updated", (m) => m.avatar.name === "Alice" && m.avatar.holdingPtt);
        alice.send({
            type: "send_message",
            hostId,
            threadId: "draftsync-main",
            text: "sent while dictating",
            mode: "auto",
        });
        const clearedOnSend = await bob.waitFor("avatar_updated", (m) => m.avatar.name === "Alice" && !m.avatar.holdingPtt);
        expect(clearedOnSend.avatar.holdingPtt).toBe(false);
    });
    it("allows outdoor furniture placement and erasing graffiti with mop_bucket & mop_scrub", async () => {
        const office = await startOfficeServer({
            port: 0,
            roomName: "Mop & Outdoor Test",
            demoMode: true,
        });
        cleanups.push(() => office.close());
        const alice = await TestRoomSocket.connect(office.port);
        cleanups.push(() => alice.close());
        alice.send({ type: "join", name: "Alice" });
        const welcome = await alice.waitFor("welcome");
        const hall = welcome.layout.hallwayRect;
        const outdoorX = hall.x - 160;
        const outdoorY = hall.y + Math.round(hall.h / 2);
        alice.send({
            type: "place_furniture",
            kind: "mop_bucket",
            x: outdoorX,
            y: outdoorY,
            rotation: 0,
        });
        const placedSync = await alice.waitFor("furniture_sync", (m) => m.furniture.some((f) => f.kind === "mop_bucket"));
        const bucket = placedSync.furniture.find((f) => f.kind === "mop_bucket");
        expect(bucket.x).toBe(outdoorX);
        expect(bucket.y).toBe(outdoorY);
        const self = welcome.avatars.find(({ id }) => id === welcome.selfId);
        alice.send({ type: "take_thing", id: "spray_red:rack", x: self.x, y: self.y, isUsed: false });
        await alice.waitFor("thing_updated", ({ thing }) => thing.place.type === "held");
        alice.send({
            type: "paint_graffiti",
            strokeId: "stroke-mop-1",
            surface: "floor",
            nx: 0,
            ny: 1,
            nz: 0,
            points: [
                { x: Number((outdoorX * 0.04).toFixed(3)), y: 0.01, z: Number((outdoorY * 0.04).toFixed(3)) },
                { x: Number(((outdoorX + 10) * 0.04).toFixed(3)), y: 0.01, z: Number((outdoorY * 0.04).toFixed(3)) },
            ],
        });
        await alice.waitFor("graffiti_stroke", (m) => m.stroke.id === "stroke-mop-1" && m.stroke.color === "#ef4444");
        alice.send({ type: "return_thing", id: "spray_red:rack" });
        alice.send({ type: "interact_furniture", furnitureId: bucket.id });
        const equipped = await alice.waitFor("avatar_updated", (m) => m.avatar.id === welcome.selfId && m.avatar.holdingMop === true);
        expect(equipped.avatar.holdingMop).toBe(true);
        alice.send({ type: "mop_scrub", x: outdoorX, y: outdoorY, radius: 14 });
        const farScrubFx = await alice.waitFor("mop_scrub_fx", (m) => m.avatarId === welcome.selfId);
        expect(farScrubFx.erasedCount).toBe(0);
        alice.send({ type: "move", x: outdoorX - 18, y: outdoorY, facing: "right" });
        await alice.waitFor("avatar_updated", (m) => m.avatar.id === welcome.selfId &&
            Math.hypot(m.avatar.x - (outdoorX - 18), m.avatar.y - outdoorY) < 4);
        alice.send({ type: "mop_scrub", x: outdoorX, y: outdoorY, radius: 14 });
        const scrubFx = await alice.waitFor("mop_scrub_fx", (m) => m.avatarId === welcome.selfId && m.id !== farScrubFx.id);
        expect(scrubFx.erasedCount).toBeGreaterThanOrEqual(1);
        const cleared = await alice.waitFor("graffiti_sync", (m) => !m.strokes.some((s) => s.id === "stroke-mop-1"));
        expect(cleared.strokes.some((s) => s.id === "stroke-mop-1")).toBe(false);
    });
    const startOfficeWithHost = async () => {
        const fakeT3 = await startFakeT3Server("brief", "tok-brief");
        cleanups.push(() => fakeT3.close());
        const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
        cleanups.push(() => office.close());
        const owner = await TestRoomSocket.connect(office.port);
        cleanups.push(() => owner.close());
        owner.send({ type: "join", name: "Artem", externalUserId: "discord:9999" });
        await owner.waitFor("welcome");
        owner.send({
            type: "register_direct_host",
            name: "Artem Host",
            baseUrl: `http://127.0.0.1:${fakeT3.port}`,
            token: "tok-brief",
            ownerName: "Artem",
        });
        const synced = await owner.waitFor("state_sync", (m) => m.hosts.some((h) => h.connected));
        const hostId = synced.hosts.find((h) => h.connected).id;
        const callOffice = async (name, args) => {
            const response = await fetch(`http://127.0.0.1:${office.port}/mcp`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-T3-Office-Owner-Token": "tok-brief" },
                body: JSON.stringify({
                    jsonrpc: "2.0",
                    id: 1,
                    method: "tools/call",
                    params: { name, arguments: { hostId, ...args } },
                }),
            });
            const { result } = (await response.json());
            expect(result.isError ?? false).toBe(false);
            return result.structuredContent.result;
        };
        return { fakeT3, owner, hostId, callOffice };
    };
    it("briefs every agent launched from the office exactly once and hides the briefing in its room", async () => {
        const { fakeT3, owner, hostId, callOffice } = await startOfficeWithHost();
        const briefed = (task) => `${task}\n\n${OFFICE_BRIEFING}`;
        owner.send({ type: "launch_thread", hostId, title: "Map", message: "Task from the map", scratch: true });
        const { threadId } = await owner.waitFor("thread_created");
        await callOffice("office_t3_thread_launch", { title: "MCP", message: "Task from MCP" });
        await callOffice("office_t3_tool_call", {
            name: "t3_thread_launch",
            arguments: { title: "Raw", message: "Task from a raw call" },
        });
        expect(fakeT3.launches.map(({ title, message }) => ({ title, message }))).toEqual([
            { title: "Map", message: briefed("Task from the map") },
            { title: "MCP", message: briefed("Task from MCP") },
            { title: "Raw", message: briefed("Task from a raw call") },
        ]);
        owner.send({ type: "request_thread_messages", hostId, threadId });
        const room = await owner.waitFor("thread_messages", (m) => m.threadId === threadId);
        expect(room.messages.find((m) => m.role === "user")?.text).toBe("Task from the map");
        await callOffice("office_t3_thread_launch", { title: "Idle MCP" });
        await callOffice("office_t3_tool_call", { name: "t3_thread_launch", arguments: { title: "Idle raw" } });
        expect(fakeT3.launches.slice(3).map((launch) => launch.message)).toEqual([undefined, undefined]);
        for (const message of ["First", "Second"]) {
            await callOffice("office_t3_thread_send", { threadId: "brief-launched-4", message });
            await callOffice("office_t3_tool_call", {
                name: "t3_thread_send",
                arguments: { threadId: "brief-launched-5", message },
            });
        }
        await callOffice("office_t3_thread_send", { threadId, message: "Follow-up" });
        expect(fakeT3.receivedMessages.map(({ message }) => message)).toEqual([
            briefed("First"),
            briefed("First"),
            "Second",
            "Second",
            "Follow-up",
        ]);
    });
    it("steers agent messages into a running turn, starts idle threads and never queues", async () => {
        const { callOffice } = await startOfficeWithHost();
        const deliveries = async (threadId) => {
            const seen = [];
            for (const mode of [undefined, "steer", "auto", "queue"]) {
                const message = { threadId, message: "Heads-up", ...(mode ? { mode } : {}) };
                seen.push((await callOffice("office_t3_thread_send", message)).delivery);
                seen.push((await callOffice("office_t3_tool_call", { name: "t3_thread_send", arguments: message })).delivery);
            }
            return new Set(seen);
        };
        await callOffice("office_t3_thread_launch", { title: "Idle" });
        expect(await deliveries("brief-main")).toEqual(new Set(["steered"]));
        expect(await deliveries("brief-launched-1")).toEqual(new Set(["started"]));
    });
});
