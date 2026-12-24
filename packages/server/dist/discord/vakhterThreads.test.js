import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VakhterSession } from "./vakhterSession.js";
const TITLE = "Вахтёр — Chelokot";
class FakeT3 {
    threads = [];
    outage = null;
    addThread(title, state = {}) {
        const thread = {
            threadId: `thread-${this.threads.length + 1}`,
            title,
            commands: [],
            archived: false,
            settled: false,
            ...state,
        };
        this.threads.unshift(thread);
        return thread;
    }
    delete(threadId) {
        this.threads.splice(this.threads.indexOf(this.#find(threadId)), 1);
    }
    visibleVakhters() {
        return this.threads.filter((t) => !t.archived && t.title === TITLE).map((t) => t.threadId);
    }
    adapter = {
        id: "host-1",
        name: "laptop",
        ownerName: "Chelokot",
        mode: "direct",
        callMcpTool: async (name, args) => {
            this.#requireOnline();
            const accepted = ["allProjects", "titleContains", "settled", "includeSubagents", "limit"];
            const unknown = Object.keys(args).find((key) => !accepted.includes(key));
            if (name !== "t3_thread_list" || unknown) {
                throw new Error(`Invalid parameters for tool '${name}': Unknown argument "${unknown}".`);
            }
            return {
                threads: this.threads
                    .filter((t) => !t.archived && t.title.includes(String(args.titleContains)))
                    .slice(0, Number(args.limit)),
            };
        },
        readThread: async (threadId) => {
            this.#requireOnline();
            const messages = this.#find(threadId).commands.map((_, index) => ({
                id: `${threadId}-reply-${index}`,
                role: "assistant",
                author: "assistant",
                text: "Готово.",
                createdAt: new Date().toISOString(),
                attachments: [],
                toolName: null,
                status: "completed",
            }));
            return { messages, threadStatus: "idle" };
        },
        sendMessage: async (threadId, text) => {
            this.#requireOnline();
            const thread = this.#find(threadId);
            if (thread.archived)
                this.#fail("thread_not_sendable", "is archived and cannot receive messages.");
            thread.settled = false;
            thread.commands.push(text);
        },
        launchThread: async ({ title, message }) => {
            this.#requireOnline();
            const thread = this.addThread(title);
            thread.commands.push(message);
            return thread.threadId;
        },
        archiveThread: async (threadId) => {
            this.#requireOnline();
            const thread = this.#find(threadId);
            if (thread.archived)
                this.#fail("orchestration_error", "is already archived.");
            thread.archived = true;
        },
        unarchiveThread: async (threadId) => {
            this.#requireOnline();
            const thread = this.#find(threadId);
            if (!thread.archived)
                this.#fail("orchestration_error", "is not archived.");
            thread.archived = false;
        },
    };
    #requireOnline() {
        if (this.outage)
            throw new Error(this.outage);
    }
    #find(threadId) {
        return this.threads.find((t) => t.threadId === threadId) ?? this.#fail("thread_not_found", "was not found.");
    }
    #fail(code, message) {
        throw new Error(JSON.stringify({ _tag: "OrchestratorMcpFailure", code, message }));
    }
}
describe("one Вахтёр chat per host", () => {
    let directory;
    let t3;
    const sessions = [];
    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "vakhter-threads-"));
        t3 = new FakeT3();
    });
    afterEach(() => {
        for (const session of sessions.splice(0))
            session.dispose();
        fs.rmSync(directory, { recursive: true });
    });
    const startOffice = () => {
        const summary = {
            id: "host-1",
            name: "laptop",
            ownerName: "Chelokot",
            mode: "direct",
            connected: true,
            enabled: true,
            speechAvailable: false,
            localSpeechReady: false,
            ttsAvailable: false,
            projects: [],
            providers: [],
            threadsCount: 0,
            lastError: null,
        };
        const session = new VakhterSession({
            enabled: true,
            hosts: { getHostSummaries: () => [summary], getAdapter: () => t3.adapter, getAllRawThreads: () => [] },
            threadsFile: path.join(directory, "vakhter-threads.json"),
            pollIntervalMs: 5,
        });
        sessions.push(session);
        return session;
    };
    const forgetBindings = () => fs.rmSync(path.join(directory, "vakhter-threads.json"), { force: true });
    const command = async (session, text = "Доложи обстановку") => (await session.sendTextCommand("Chelokot", text)).threadId;
    it("keeps the chat across restarts of the office, even when it was settled or renamed meanwhile", async () => {
        const first = await command(startOffice());
        t3.threads[0].settled = true;
        expect(await command(startOffice())).toBe(first);
        t3.threads.splice(0, 1, { ...t3.threads[0], title: "Штаб" });
        expect(await command(startOffice())).toBe(first);
        expect(t3.threads).toHaveLength(1);
    });
    it("finds a settled chat by title when the office has no memory of it", async () => {
        const existing = t3.addThread(TITLE, { settled: true });
        for (let i = 0; i < 12; i += 1)
            t3.addThread(`T3 Office: Вахтёр, задача ${i}`);
        expect(await command(startOffice())).toBe(existing.threadId);
        expect(t3.visibleVakhters()).toEqual([existing.threadId]);
    });
    it.each([true, false])("creates nothing while the host fails, then returns to the same chat (remembered: %s)", async (isRemembered) => {
        const session = startOffice();
        const first = await command(session);
        if (!isRemembered)
            forgetBindings();
        const current = isRemembered ? session : startOffice();
        t3.outage = "fetch failed";
        await expect(command(current)).rejects.toThrow("fetch failed");
        await expect(command(current)).rejects.toThrow("fetch failed");
        t3.outage = null;
        expect(await command(current)).toBe(first);
        expect(t3.visibleVakhters()).toEqual([first]);
    });
    it("does not replace a chat that is open but failed to take one message", async () => {
        const session = startOffice();
        const first = await command(session);
        const { sendMessage } = t3.adapter;
        t3.adapter.sendMessage = async () => {
            throw new Error("T3 MCP request timed out");
        };
        await expect(command(session)).rejects.toThrow("timed out");
        t3.adapter.sendMessage = sendMessage;
        expect(await command(session)).toBe(first);
        expect(t3.visibleVakhters()).toEqual([first]);
    });
    it("reopens an archived chat and replaces a deleted one", async () => {
        const session = startOffice();
        const first = await command(session);
        t3.threads[0].archived = true;
        expect(await command(session)).toBe(first);
        t3.delete(first);
        const second = await command(session);
        expect(t3.visibleVakhters()).toEqual([second]);
    });
    it("leaves one visible chat after a reset, and keeps the old one if it could not be archived", async () => {
        const session = startOffice();
        const first = await command(session);
        t3.outage = "fetch failed";
        await expect(session.resetThread()).rejects.toThrow("fetch failed");
        t3.outage = null;
        expect(await command(session)).toBe(first);
        await session.resetThread();
        expect(t3.visibleVakhters()).toEqual([]);
        const second = await command(session);
        expect(second).not.toBe(first);
        expect(t3.visibleVakhters()).toEqual([second]);
        expect(await command(startOffice())).toBe(second);
    });
});
