import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { T3MessageSchema } from "@t3-office/protocol";
import { startOfficeServer } from "./index.js";
import { MediaHistory } from "./mediaHistory.js";
import { TestSocket } from "./testSocket.js";
it("retains older media across rolling snapshots and restarts, isolated per host and thread", (ctx) => {
    const dir = mkdtempSync(join(tmpdir(), "office-media-"));
    ctx.onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    const state = join(dir, "state.json");
    const history = new MediaHistory(state);
    const resolve = (src) => "/proxy" + src;
    const messages = Array.from({ length: 80 }, (_, position) => T3MessageSchema.parse({
        id: String(position), role: "assistant", author: null, position,
        text: position < 15 ? `![frame](/${position}.png)` : "plain text",
        createdAt: "", attachments: [], toolName: null, status: null,
    }));
    const activity = {
        kind: "media", id: "audio", status: "completed", title: "audio",
        detail: "/audio.mp3", position: 81, updatedAt: "",
    };
    history.collect("a", "t", messages, [], resolve);
    history.collect("a", "t", messages.slice(10), [activity, { ...activity, detail: "/0.png" }], resolve);
    const restored = new MediaHistory(state);
    const items = restored.collect("a", "t", [], [], resolve);
    expect([...items.keys()].reverse()).toEqual([
        "/proxy/audio.mp3",
        ...Array.from({ length: 15 }, (_, i) => `/proxy/${14 - i}.png`),
    ]);
    expect(restored.collect("b", "t", [], [], resolve).size).toBe(0);
    expect(restored.collect("a", "u", [], [], resolve).size).toBe(0);
});
it("shows a thread whose links have a bare percent sign", async (ctx) => {
    const office = await startOfficeServer({ port: 0, demoMode: true });
    ctx.onTestFinished(() => office.close());
    await office.hosts.refreshHost("demo-t3");
    const adapter = office.hosts.getAdapter("demo-t3");
    const readThread = adapter.readThread.bind(adapter);
    adapter.readThread = async (threadId) => {
        const thread = await readThread(threadId);
        const text = "![done](file:///tmp/100%.png) ![lost](t3-attachment://100%.png)";
        return { ...thread, messages: [{ ...thread.messages[0], text, attachments: [] }], activity: [] };
    };
    const socket = await TestSocket.connect(office.port);
    ctx.onTestFinished(() => socket.close());
    socket.send({ type: "join", name: "ann" });
    const { threads } = await socket.waitFor("welcome");
    const { id: threadId } = threads[0];
    socket.send({ type: "request_thread_messages", hostId: "demo-t3", threadId });
    const { media } = await socket.waitFor("thread_messages");
    expect(media.map(({ url }) => url)).toEqual([`/api/hosts/demo-t3/asset?${new URLSearchParams({ threadId, mediaPath: "/tmp/100%.png" })}`]);
});
