import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Boards } from "./boards.js";
import { HostRegistry } from "./hostRegistry.js";
import { OfficeState } from "./officeState.js";
const BOARD = { id: "b", kind: "whiteboard", x: 0, y: 0, rotation: 0, lit: true };
const DRAWING = { elements: [{ type: "text", text: "hi" }] };
const box = (id = randomUUID()) => ({ id, type: "rectangle", version: 1, versionNonce: 1, index: null, isDeleted: false, x: 0, y: 0, width: 1, height: 1 });
describe("a sketch by an agent", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    function openBoards(present, sees = (_) => true, folder = null) {
        const sent = [];
        const send = (to, message) => void sent.push({ to, message });
        const boards = new Boards(folder, { office: new OfficeState(new HostRegistry()), boardAt: () => BOARD, canSee: sees, canDraw: () => true, present: () => present.map((id) => [id, id]), send, broadcast: () => undefined });
        const wanted = () => sent.flatMap(({ to, message }) => (message.type === "sketch_wanted" ? [{ to, id: message.id, elements: message.elements }] : []));
        const finish = (from, elements) => boards.handle({ type: "finish_sketch", sketch: wanted().at(-1).id, result: { elements, files: [], picture: null } }, { socketId: from, avatarId: from });
        return { boards, wanted, finish };
    }
    it("is made in the browser of somebody who may see the board, the nearest first", async () => {
        const { boards, wanted, finish } = openBoards(["stranger", "far", "near"], (avatar) => avatar !== "stranger");
        boards.handle({ type: "watch_boards", boards: ["b"] }, { socketId: "near", avatarId: "near" });
        const sketched = boards.sketch("b", "agent:h", DRAWING, false);
        expect(wanted().map(({ to }) => to)).toEqual(["near"]);
        finish("stranger", [box("forged")]);
        finish("near", [box("real")]);
        expect(await sketched).toEqual({ drawn: 1 });
        expect(boards.drawnOn("b").map(({ by, element }) => [by, element.id])).toEqual([["agent:h", "real"]]);
    });
    it("goes to the next browser when one is slow or leaves", async () => {
        const { boards, wanted, finish } = openBoards(["slow", "gone", "quick"]);
        const sketched = boards.sketch("b", "agent:h", DRAWING, false);
        await vi.advanceTimersByTimeAsync(15_000);
        boards.leave("gone");
        await vi.advanceTimersByTimeAsync(0);
        expect(wanted().map(({ to }) => to)).toEqual(["slow", "gone", "quick"]);
        finish("quick", [box()]);
        expect(await sketched).toEqual({ drawn: 1 });
    });
    it("takes away only the agent's own drawing, and only when the new one is there", async () => {
        const { boards, wanted, finish } = openBoards(["ann"]);
        for (const [by, id] of [["agent:h", "own"], ["agent:other", "foreign"]]) {
            const sketched = boards.sketch("b", by, DRAWING, false);
            finish("ann", [box(id)]);
            await sketched;
        }
        vi.advanceTimersByTime(10_000);
        const again = boards.sketch("b", "agent:h", DRAWING, true);
        expect(wanted().at(-1).elements.map(({ id }) => id)).toEqual(["foreign"]);
        expect(boards.drawnOn("b")).toHaveLength(2);
        finish("ann", [box("new"), box("foreign")]);
        expect(await again).toEqual({ drawn: 1 });
        expect(boards.drawnOn("b").map(({ element }) => element.id)).toEqual(["foreign", "new"]);
        expect(await boards.sketch("b", "agent:h", DRAWING, true)).toMatchObject({ refusal: expect.stringMatching(/fresh/) });
    });
    describe("in an empty office", () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "boards-"));
        afterAll(() => fs.rmSync(folder, { recursive: true }));
        const arrive = (boards, who) => boards.handle({ type: "watch_boards", boards: [] }, { socketId: who, avatarId: who });
        it("waits over a restart for the first person who arrives, in the order it was asked for", async () => {
            const empty = openBoards([], undefined, folder);
            for (const agent of ["agent:h", "agent:other"])
                expect(await empty.boards.sketch("b", agent, { elements: [{ type: "text", text: agent }] }, false)).toEqual({ isWaiting: true });
            expect(empty.boards.waitingFor("b")).toBe(2);
            const { boards, wanted, finish } = openBoards(["ann"], undefined, folder);
            expect(wanted()).toEqual([]);
            arrive(boards, "ann");
            arrive(boards, "ann");
            for (const id of ["first", "second"]) {
                finish("ann", [box(id)]);
                await vi.advanceTimersByTimeAsync(0);
            }
            expect(boards.drawnOn("b").map(({ by, element }) => [by, element.id])).toEqual([["agent:h", "first"], ["agent:other", "second"]]);
            expect(boards.waitingFor("b")).toBe(0);
            expect(openBoards([], undefined, folder).boards.waitingFor("b")).toBe(0);
        });
        it("keeps ten drawings at most, and only the last one of an agent who replaces its own", async () => {
            const { boards } = openBoards([]);
            for (let i = 0; i < 10; i += 1)
                expect(await boards.sketch("b", `agent:${i}`, DRAWING, false)).toEqual({ isWaiting: true });
            expect(await boards.sketch("b", "agent:late", DRAWING, true)).toMatchObject({ refusal: expect.stringMatching(/already wait/) });
            vi.advanceTimersByTime(10_000);
            expect(await boards.sketch("b", "agent:3", DRAWING, true)).toEqual({ isWaiting: true });
            expect(boards.waitingFor("b")).toBe(10);
        });
        it("gives a drawing up that no browser survives", async () => {
            const people = [];
            const { boards, wanted } = openBoards(people);
            await boards.sketch("b", "agent:h", DRAWING, false);
            people.push("ann");
            for (let i = 0; i < 5; i += 1) {
                arrive(boards, "ann");
                await vi.advanceTimersByTimeAsync(15_000);
            }
            expect(wanted()).toHaveLength(3);
            expect(boards.waitingFor("b")).toBe(0);
        });
    });
    it("is asked for the picture alone when the person who drew is gone before taking it", async () => {
        const { boards, wanted, finish } = openBoards(["ann"]);
        boards.handle({ type: "watch_boards", boards: ["b"] }, { socketId: "ann", avatarId: "ann" });
        const sketched = boards.sketch("b", "agent:h", DRAWING, false);
        finish("ann", [box("a")]);
        await sketched;
        await vi.advanceTimersByTimeAsync(4_000);
        expect(wanted()).toHaveLength(1);
        boards.handle({ type: "change_board", board: "b", elements: [box("c")] }, { socketId: "bob", avatarId: "bob" });
        await vi.advanceTimersByTimeAsync(4_000);
        expect(wanted().at(-1)).toMatchObject({ to: "ann", elements: [{ id: "a" }, { id: "c" }] });
    });
});
