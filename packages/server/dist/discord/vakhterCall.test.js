import fs from "node:fs";
import http from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LaunchPermissions } from "../launchPermissions.js";
import { handleOfficeMcpHttp } from "../mcpServer.js";
import { OfficeBriefings } from "../officeBriefing.js";
import { simulateCall } from "./callSimulator.js";
import { hasWakeHotword } from "./hotwords.js";
const sleep = (ms) => vi.advanceTimersByTimeAsync(ms);
describe("Вахтёр always listens", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });
    const command = { speaker: "Ann", text: "Офис, посмотри статус", speechMs: 1_500, sttMs: 400 };
    it("steers a new request into the running thread while thinking", async () => {
        const call = simulateCall("Ann", [[{ afterMs: 20_000, says: "Всё готово.", finishes: true }]]);
        void call.say(command);
        await sleep(6_000);
        expect(call.session.getStatus().phase).toBe("thinking");
        void call.say({ speaker: "Ann", text: "Офис, и проверь тесты", speechMs: 1_000, sttMs: 400 });
        await sleep(2_000);
        expect(call.chimes.at(-1)).toEqual({ kind: "wake", at: 7_800 });
        await sleep(1_000);
        expect(call.sent.map(({ how }) => how)).toEqual(["launch", "steer"]);
        expect(call.sent[1].text).toContain("[Ann]: и проверь тесты");
        expect(call.chimes.at(-1).kind).toBe("ack");
    });
    it("sends a command said with pauses as the whole phrase was heard, not as its pieces were", async () => {
        const call = simulateCall("Ann", [[{ afterMs: 1_000, says: "Готово.", finishes: true }]]);
        void call.say({ speaker: "Ann", text: "Офис. Сделай.", speechMs: 1_000, sttMs: 300 });
        await sleep(2_000);
        void call.say({
            speaker: "Ann",
            text: "На мэйн и запушвецку.",
            wholeCommand: "Офис, сделай ребейз на мейн и запушь ветку.",
            speechMs: 1_500,
            sttMs: 300,
        });
        await sleep(6_000);
        expect(call.sent).toHaveLength(1);
        expect(call.sent[0].text).toContain("[Ann]: сделай ребейз на мейн и запушь ветку");
        expect(call.sent[0].text).not.toContain("запушвецку");
    });
    it("gives the agent both hearings of a command", async () => {
        const call = simulateCall("Ann", [[{ afterMs: 1_000, says: "Готово.", finishes: true }]]);
        void call.say({
            speaker: "Ann",
            text: "Офис, то, что уже готово. Приём.",
            terms: "Офис, смержи то, что уже готово. Приём.",
            termsMs: 1_000,
            speechMs: 2_000,
            sttMs: 300,
        });
        await sleep(6_000);
        expect(call.sent[0].text).toContain("[Ann]: то, что уже готово");
        expect(call.sent[0].text).toContain("Офис, смержи то, что уже готово");
    });
    it("sends the command without the second hearing when that takes too long", async () => {
        const call = simulateCall("Ann", [[{ afterMs: 1_000, says: "Готово.", finishes: true }]]);
        void call.say({
            speaker: "Ann",
            text: "Офис, проверь тесты. Приём.",
            terms: "Офис, проверь тесты CI. Приём.",
            termsMs: 60_000,
            speechMs: 2_000,
            sttMs: 300,
        });
        await sleep(7_000);
        expect(call.sent[0].text).toContain("[Ann]: проверь тесты");
        expect(call.sent[0].text).not.toContain("CI");
    });
    it("keeps every piece of a command that is too long to hear as a whole", async () => {
        const call = simulateCall("Ann", [[{ afterMs: 1_000, says: "Готово.", finishes: true }]]);
        void call.say({ speaker: "Ann", text: "Офис, начало рассказа", speechMs: 20_000, sttMs: 300 });
        await sleep(21_000);
        void call.say({ speaker: "Ann", text: "конец рассказа", speechMs: 20_000, sttMs: 300 });
        await sleep(26_000);
        expect(call.sent[0].text).toContain("[Ann]: начало рассказа конец рассказа");
    });
    it("steers during a tool call and still speaks both the announcement and the answer", async () => {
        const call = simulateCall("Ann", [
            [
                { afterMs: 2_000, says: "Смотрю, что делают агенты." },
                { afterMs: 15_000, says: "Тесты тоже прошли.", finishes: true },
            ],
        ]);
        void call.say(command);
        await sleep(9_000);
        expect(call.played.map(({ text }) => text)).toEqual(["Смотрю, что делают агенты."]);
        void call.say({ speaker: "Ann", text: "Вахтёр, и тесты приём", speechMs: 1_000, sttMs: 400 });
        await sleep(2_000);
        expect(call.sent.map(({ how }) => how)).toEqual(["launch", "steer"]);
        await sleep(15_000);
        expect(call.played.map(({ text }) => text)).toEqual([
            "Смотрю, что делают агенты.",
            "Тесты тоже прошли.",
        ]);
    });
    it("stops talking when addressed while speaking and answers the new request", async () => {
        const longAnswer = `${"Очень долгий рассказ ".repeat(10)}.`;
        const call = simulateCall("Ann", [
            [{ afterMs: 1_000, says: longAnswer, finishes: true }],
            [{ afterMs: 1_000, says: "Короткий ответ.", finishes: true }],
        ]);
        void call.say(command);
        await sleep(6_000);
        expect(call.session.getStatus().phase).toBe("speaking");
        void call.say({ speaker: "Ann", text: "Офис, покороче расскажи", speechMs: 700, sttMs: 400 });
        await sleep(1_700);
        expect(call.session.getStatus().phase).toBe("listening");
        expect(call.chimes.at(-1).kind).toBe("wake");
        await sleep(4_000);
        expect(call.sent.at(-1).text).toContain("[Ann]: покороче расскажи");
        expect(call.played.at(-1).text).toBe("Короткий ответ.");
    });
    it("does not react to its own voice coming back through a microphone", async () => {
        const call = simulateCall("Ann", [
            [{ afterMs: 1_000, says: `Офис работает, все агенты на месте. ${"Ещё новости ".repeat(9)}`, finishes: true }],
        ]);
        void call.say(command);
        await sleep(6_000);
        void call.say({ speaker: "Bob", text: "офис работает все агенты", speechMs: 1_000, sttMs: 400 });
        await sleep(2_500);
        expect(call.outcomes.at(-1).outcome).toBe("echo");
        expect(call.session.getStatus().phase).toBe("speaking");
        expect(call.sent).toHaveLength(1);
    });
    it("submits on the author's silence even while other people keep talking", async () => {
        const call = simulateCall("Ann", [[]]);
        void call.say(command);
        void call.say({ speaker: "Bob", text: "долгая история", speechMs: 12_000, sttMs: 400 });
        await sleep(4_000);
        expect(call.sent.map(({ how, at }) => ({ how, at }))).toEqual([{ how: "launch", at: 3_500 }]);
    });
    it("joins a phrase continued after a pause into the running request", async () => {
        const call = simulateCall("Ann", [[]]);
        void call.say(command);
        await sleep(3_500);
        void call.say({ speaker: "Ann", text: "и ещё логи сервера", speechMs: 1_000, sttMs: 400 });
        await sleep(3_500);
        expect(call.outcomes.at(-1).outcome).toBe("continuation");
        expect(call.sent.at(-1)).toMatchObject({ how: "steer" });
    });
    it("waits while the asker pauses mid-thought and keeps talking", async () => {
        const call = simulateCall("Ann", [[{ afterMs: 500, says: "Уже знаю.", finishes: true }]]);
        void call.say(command);
        await sleep(3_600);
        void call.say({ speaker: "Ann", text: "и ещё логи сервера", speechMs: 4_000, sttMs: 400 });
        await sleep(3_900);
        expect(call.played).toEqual([]);
        await sleep(6_000);
        expect(call.sent.at(-1).text).toContain("и ещё логи сервера");
    });
    it("answers another person after the current turn instead of losing the request", async () => {
        const call = simulateCall("Ann", [
            [{ afterMs: 8_000, says: "Для Ани.", finishes: true }],
            [{ afterMs: 1_000, says: "Для Боба.", finishes: true }],
        ]);
        void call.say(command);
        await sleep(4_000);
        void call.say({ speaker: "Bob", text: "Офис, кто тут", speechMs: 700, sttMs: 400 });
        await sleep(3_000);
        expect(call.chimes.slice(-2).map(({ kind }) => kind)).toEqual(["wake", "ack"]);
        expect(call.sent).toHaveLength(1);
        await sleep(9_000);
        expect(call.sent.map(({ how }) => how)).toEqual(["launch", "new turn"]);
        expect(call.played.map(({ text }) => text)).toEqual(["Для Ани.", "Для Боба."]);
    });
    it("starts another person's request while the previous answer is still being spoken", async () => {
        const longAnswer = `${"Очень долгий рассказ ".repeat(20)}.`;
        const call = simulateCall("Ann", [
            [{ afterMs: 4_000, says: longAnswer, finishes: true }],
            [{ afterMs: 9_000, says: "Для Боба.", finishes: true }],
        ]);
        void call.say(command);
        await sleep(4_000);
        void call.say({ speaker: "Bob", text: "Офис, кто тут", speechMs: 700, sttMs: 400 });
        await sleep(5_000);
        expect(call.session.getStatus().phase).toBe("speaking");
        expect(call.sent.map(({ how }) => how)).toEqual(["launch", "new turn"]);
        expect(call.session.getActiveSpeaker()?.displayName).toBe("Bob");
        await sleep(40_000);
        expect(call.played.map(({ text }) => text)).toEqual([longAnswer, "Для Боба."]);
    });
    it("goes quiet as soon as another person calls and finishes the interrupted answer later", async () => {
        const longAnswer = `${"Очень долгий рассказ ".repeat(10)}.`;
        const call = simulateCall("Ann", [
            [{ afterMs: 1_000, says: longAnswer, finishes: true }],
            [{ afterMs: 1_000, says: "Для Боба.", finishes: true }],
        ]);
        void call.say(command);
        await sleep(6_500);
        expect(call.session.isSpeaking()).toBe(true);
        void call.say({ speaker: "Bob", text: "Офис, кто тут", speechMs: 700, sttMs: 400 });
        await sleep(2_000);
        expect(call.session.isSpeaking()).toBe(false);
        await sleep(40_000);
        expect(call.played.map(({ text }) => text)).toEqual([longAnswer, longAnswer, "Для Боба."]);
    });
    it("still speaks the answer when the call never goes quiet", async () => {
        const call = simulateCall("Ann", [[{ afterMs: 1_000, says: "Всё готово.", finishes: true }]]);
        void call.say(command);
        void call.say({ speaker: "Bob", text: "долгая история", speechMs: 60_000, sttMs: 400 });
        await sleep(25_000);
        expect(call.played).toEqual([]);
        await sleep(15_000);
        expect(call.played.map(({ text }) => text)).toEqual(["Всё готово."]);
    });
    const casesDirectory = new URL("./replayCases/", import.meta.url);
    const cases = fs
        .readdirSync(casesDirectory)
        .map((file) => JSON.parse(fs.readFileSync(new URL(file, casesDirectory), "utf8")));
    it.each(cases)("replays a real call: $name", async ({ utterances }) => {
        const call = simulateCall("A", [[]]);
        const callEndsAt = Math.max(...utterances.map(({ endMs }) => endMs)) + 10_000;
        for (const { startMs, endMs, ...phrase } of utterances) {
            setTimeout(() => void call.say({ ...phrase, speechMs: endMs - startMs }), startMs);
        }
        await sleep(callEndsAt);
        expect(call.outcomes.map(({ outcome }) => outcome)).toEqual(utterances.map(({ outcome }) => outcome));
        for (const { endMs, endpointMs, sttMs, text } of utterances) {
            if (text === null || !hasWakeHotword(text))
                continue;
            expect(call.chimes).toContainEqual({ kind: "wake", at: endMs + endpointMs + sttMs });
        }
        expect(call.sent.map(({ how }) => how)).toEqual(["launch"]);
    });
});
describe("rights of a Вахтёр turn", () => {
    const cleanups = [];
    afterEach(() => {
        for (const cleanup of cleanups.splice(0))
            cleanup();
    });
    async function startTurn(phrases) {
        const call = simulateCall("Olga", [[], []]);
        const server = http.createServer((req, res) => {
            void handleOfficeMcpHttp(req, res, {
                getHosts: () => [call.hostSummary],
                getAdapter: () => call.adapter,
                refreshHost: async () => undefined,
                openPrivateRoom: () => undefined,
                briefings: new OfficeBriefings(() => false),
                launchPermissions: new LaunchPermissions(),
                isHostOwner: (_hostId, _userId, name) => name === "Olga",
                getVakhterHostId: () => call.hostSummary.id,
                getActiveVakhterSpeaker: (hostId) => call.session.getActiveSpeaker(hostId),
                resolveOwnerByToken: () => ({ userId: "", displayName: "Olga", hostId: call.hostSummary.id }),
            });
        });
        await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
        cleanups.push(() => server.close(), () => call.session.dispose());
        const say = (speaker, text) => call.say({ speaker, text, speechMs: 300, sttMs: 1, endpointMs: 1 });
        for (const { speaker, text } of phrases)
            await say(speaker, text);
        await vi.waitFor(() => expect(call.sent).toHaveLength(1), 5_000);
        const launchAgent = async () => {
            const response = await fetch(`http://127.0.0.1:${server.address().port}/mcp`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-T3-Office-Owner-Token": "token" },
                body: JSON.stringify({
                    jsonrpc: "2.0",
                    id: 1,
                    method: "tools/call",
                    params: { name: "office_t3_thread_launch", arguments: { title: "Задача", scratch: true } },
                }),
            });
            return JSON.stringify(await response.json());
        };
        return { call, say, launchAgent };
    }
    it("lets the author launch even if somebody else only said the wake word", async () => {
        const { launchAgent } = await startTurn([
            { speaker: "Gleb", text: "офис" },
            { speaker: "Olga", text: "офис запусти агента приём" },
        ]);
        expect(await launchAgent()).toContain("agent-thread");
    });
    it("keeps the author's rights when somebody else talks or calls during the turn", async () => {
        const { say, launchAgent } = await startTurn([
            { speaker: "Olga", text: "офис запусти агента приём" },
        ]);
        await say("Gleb", "ага, понятно");
        expect(await launchAgent()).toContain("agent-thread");
        await say("Gleb", "офис запусти и мне приём");
        expect(await launchAgent()).toContain("agent-thread");
    });
    it("does not give the owner's rights to another author when the owner talks during the turn", async () => {
        const { call, say, launchAgent } = await startTurn([
            { speaker: "Gleb", text: "офис запусти агента приём" },
        ]);
        await say("Olga", "ну ладно");
        expect(await launchAgent()).toContain("only Olga can launch");
        await say("Olga", "офис а мне покажи статус приём");
        expect(await launchAgent()).toContain("only Olga can launch");
        expect(call.sent).toHaveLength(1);
    });
    it("queues a typed request from another person instead of mixing it into the owner's turn", async () => {
        const { call, launchAgent } = await startTurn([
            { speaker: "Olga", text: "офис проверь статус приём" },
        ]);
        void call.session.sendTextCommand("Gleb", "запусти агента", "gleb").catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(call.sent).toHaveLength(1);
        expect(await launchAgent()).toContain("agent-thread");
    });
    it("runs queued requests of different people as separate turns with their own rights", async () => {
        const { call, say, launchAgent } = await startTurn([
            { speaker: "Ivan", text: "офис проверь статус приём" },
        ]);
        await say("Gleb", "офис запусти агента приём");
        await say("Olga", "офис какие новости приём");
        call.finishTurn();
        await vi.waitFor(() => expect(call.sent).toHaveLength(2), 5_000);
        expect(call.sent[1].text).toContain("[Gleb]: запусти агента");
        expect(call.sent[1].text).not.toContain("[Olga]");
        expect(await launchAgent()).toContain("only Olga can launch");
    });
    it("keeps two people's requests apart when both call at once", async () => {
        const { call, launchAgent } = await startTurn([
            { speaker: "Olga", text: "офис проверь статус" },
            { speaker: "Gleb", text: "офис запусти агента" },
        ]);
        expect(call.sent[0].text).not.toContain("запусти агента");
        expect(await launchAgent()).toContain("agent-thread");
    });
});
