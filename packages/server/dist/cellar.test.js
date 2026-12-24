import { LEVER_SETTLES_MS, PARTY_OUTLASTS_GUESTS_MS, PLAIN_CELLAR, STAY_EVERY_MS } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CellarSwitchboard } from "./cellar.js";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
describe("the levers in the cellar", () => {
    beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
    afterEach(() => void vi.useRealTimers());
    function openCellar() {
        const heard = [];
        const board = new CellarSwitchboard((message) => message.type === "cellar_changed" && heard.push(message.cellar));
        return { heard, board };
    }
    it("go down and up again, and do not flutter when two people pull at once", () => {
        const { heard, board } = openCellar();
        board.handle({ type: "pull_lever", lever: "fog" }, "ann");
        board.handle({ type: "pull_lever", lever: "fog" }, "bob");
        expect(heard).toEqual([{ ...PLAIN_CELLAR, fog: { isOn: true, at: 1_000_000, pulls: 1, by: "ann" } }]);
        vi.advanceTimersByTime(LEVER_SETTLES_MS);
        board.handle({ type: "pull_lever", lever: "fog" }, "bob");
        expect(board.state.fog.isOn).toBe(false);
    });
    it("stay as they are while somebody is there, and return to a plain cellar after the last one left", () => {
        const { board } = openCellar();
        board.handle({ type: "pull_lever", lever: "light" }, "ann");
        board.handle({ type: "pull_lever", lever: "music" }, "ann");
        for (let waited = 0; waited < PARTY_OUTLASTS_GUESTS_MS * 3; waited += STAY_EVERY_MS) {
            vi.advanceTimersByTime(STAY_EVERY_MS);
            board.handle({ type: "stay_in_cellar" }, "ann");
        }
        expect(board.state.light.isOn && board.state.music.isOn).toBe(true);
        vi.advanceTimersByTime(PARTY_OUTLASTS_GUESTS_MS);
        expect(Object.values(board.state).some(({ isOn }) => isOn)).toBe(false);
        expect(board.state.music.pulls).toBe(1);
    });
});
it("shows the same cellar to everybody, also to those who come later", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    const join = async (name) => {
        const socket = await TestSocket.connect(office.port);
        socket.send({ type: "join", name });
        return { socket, welcome: await socket.waitFor("welcome") };
    };
    const [ann, bob] = [await join("Ann"), await join("Bob")];
    expect(ann.welcome.cellar).toEqual(PLAIN_CELLAR);
    ann.socket.send({ type: "pull_lever", lever: "ball" });
    const { cellar } = await bob.socket.waitFor("cellar_changed");
    expect(cellar.ball).toMatchObject({ isOn: true, by: ann.welcome.selfId });
    const cid = await join("Cid");
    expect(cid.welcome.cellar).toEqual(cellar);
    for (const { socket } of [ann, bob, cid])
        socket.close();
    await office.close();
});
