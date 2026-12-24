import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Run } from "@t3-office/protocol";
import { afterEach, describe, expect, it } from "vitest";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
const CABINET = "seat:moon_cat_cabinet-1-1";
const SEED = 4242;
function watchIdleCat() {
    const run = new Run({ by: "x", machine: CABINET, seed: SEED, tick: 3000, presses: [] });
    for (const _ of run.play(Infinity))
        ;
    return run;
}
describe("a cabinet in the arcade", () => {
    const cleanups = [];
    afterEach(async () => {
        for (const cleanup of cleanups.splice(0).reverse())
            await cleanup();
    });
    async function join(port, name) {
        const socket = await TestSocket.connect(port);
        cleanups.push(() => socket.close());
        socket.send({ type: "join", name });
        return { socket, welcome: await socket.waitFor("welcome") };
    }
    it("shows a game to everybody, keeps its score over a restart and believes nobody's word", async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "arcade-"));
        cleanups.push(() => fs.rmSync(folder, { recursive: true }));
        const options = { port: 0, allowPrivateHosts: true, stateFile: path.join(folder, "state.json") };
        const office = await startOfficeServer(options);
        const [ann, bob] = [await join(office.port, "Ann"), await join(office.port, "Bob")];
        const by = ann.welcome.selfId;
        ann.socket.send({ type: "start_run", machine: CABINET, seed: SEED });
        ann.socket.send({ type: "sit", furnitureId: CABINET, x: 0, y: 0, rotation: 0 });
        ann.socket.send({ type: "start_run", machine: CABINET, seed: SEED });
        const { run } = await bob.socket.waitFor("run_started");
        expect(run).toEqual({ by, machine: CABINET, seed: SEED, tick: 0, presses: [] });
        ann.socket.send({ type: "play_run", tick: 9000, presses: [] });
        ann.socket.send({ type: "start_run", machine: CABINET, seed: SEED });
        await bob.socket.waitFor("run_started");
        const { tick: last, score } = watchIdleCat().game;
        for (let tick = 15; tick < last + 15; tick += 15) {
            await new Promise((resolve) => setTimeout(resolve, 230));
            ann.socket.send({ type: "play_run", tick, presses: [] });
            if (tick === 30) {
                await bob.socket.waitFor("run_played", (news) => news.tick === 30);
                const late = await join(office.port, "Cat");
                expect(late.welcome.runs).toEqual([{ by, machine: CABINET, seed: SEED, tick: 30, presses: [] }]);
            }
        }
        const { champions } = await bob.socket.waitFor("champions_changed");
        expect(champions).toEqual({ moon_cat: [{ name: "Ann", score }] });
        await office.close();
        const reopened = await startOfficeServer(options);
        cleanups.push(() => reopened.close());
        expect((await join(reopened.port, "Dan")).welcome.champions).toEqual(champions);
    }, 20_000);
});
