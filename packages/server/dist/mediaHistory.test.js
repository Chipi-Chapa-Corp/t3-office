import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { T3MessageSchema } from "@t3-office/protocol";
import { MediaHistory } from "./mediaHistory.js";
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
