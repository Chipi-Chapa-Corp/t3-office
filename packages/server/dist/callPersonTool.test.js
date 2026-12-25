import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startOfficeServer } from "./index.js";
import { answerWithTasks, callOfficeTool, listOfficeTools, startFakeT3Host } from "./testMcp.js";
import { TestSocket } from "./testSocket.js";
const TOKEN = "tok-alice";
describe("an agent that calls a person over MCP", () => {
    let t3;
    let office;
    const call = (args, token = TOKEN) => callOfficeTool(office.port, "office_call_person", { threadId: "room-1", about: "Ship it?", ...args }, token);
    const join = async (name) => (await TestSocket.join(office.port, name)).socket;
    beforeEach(async () => {
        t3 = await startFakeT3Host(TOKEN, answerWithTasks(["room-1"]));
        office = await startOfficeServer({
            port: 0,
            allowPrivateHosts: true,
            initialT3Url: `http://127.0.0.1:${t3.port}`,
            initialT3Token: TOKEN,
            initialT3Name: "Alice PC",
            initialT3OwnerName: "Alice",
        });
    });
    afterEach(async () => {
        await office.close();
        await t3.close();
    });
    it("gets the answer of that person, whom nobody else sees being asked", async () => {
        const alice = await join("Alice");
        const [bob, eve] = [await join("Bob"), await join("Eve")];
        const hostId = await vi.waitFor(() => {
            const host = office.hosts.getHostSummaries().find(({ connected }) => connected);
            if (!host)
                throw new Error("not yet");
            return host.id;
        }, 8_000);
        alice.send({ type: "pin_thread", hostId, threadId: "room-1" });
        await vi.waitFor(() => expect(office.office.getLayout().rooms).toHaveLength(1), 8_000);
        const answer = call({ person: "bob", context: "All checks pass.", choices: ["Yes", "No"] });
        const { asks } = await bob.waitFor("asks_for_you", (message) => message.asks.length > 0);
        expect(asks[0].ask).toMatchObject({ kind: "call", context: "All checks pass.", questions: [{ question: "Ship it?" }] });
        await expect(eve.waitFor("asks_for_you", (message) => message.asks.length > 0, 300)).rejects.toThrow();
        bob.send({ type: "answer_ask", askId: asks[0].ask.id, answers: { answer: "Yes" } });
        expect((await answer).structuredContent).toMatchObject({ status: "answered", answer: "Yes" });
        expect((await call({ person: "Bob" })).structuredContent).toMatchObject({ status: "too_often" });
        expect((await call({ person: "Carol" })).structuredContent).toMatchObject({ status: "not_here", peopleHere: ["Alice", "Bob", "Eve"] });
    });
    it("must belong to a connected T3, name one person and be brief", async () => {
        await join("Ann Lee");
        await join("Ann Poe");
        expect(await listOfficeTools(office.port, TOKEN)).toContain("office_call_person");
        expect(await listOfficeTools(office.port, "stranger")).not.toContain("office_call_person");
        expect((await call({ person: "Ann Lee" }, "stranger")).isError).toBe(true);
        expect((await call({ person: "Ann" })).content[0].text).toContain("Ann Lee, Ann Poe");
        expect((await call({ person: "Ann Lee", about: "x".repeat(201) })).content[0].text).toContain("about");
    });
});
