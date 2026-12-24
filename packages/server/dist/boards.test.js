import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { startOfficeServer } from "./index.js";
import { TestSocket } from "./testSocket.js";
const box = (id, version = 1, more = {}) => ({ id, type: "rectangle", version, versionNonce: 7, index: "a0", isDeleted: false, x: 10, y: 20, width: 100, height: 50, ...more });
const picture = (image) => ({ x: 0, y: 0, width: 1480, image: `data:image/webp;base64,${image}` });
const photo = { id: "photo", mimeType: "image/png", dataURL: "data:image/png;base64,AAAA", created: 1 };
describe("a whiteboard", () => {
    const cleanups = [];
    afterEach(async () => {
        for (const cleanup of cleanups.splice(0).reverse())
            await cleanup();
    });
    async function openOffice(stateFile) {
        const office = await startOfficeServer({ port: 0, allowPrivateHosts: true, stateFile });
        cleanups.push(() => office.close());
        const join = async (name) => {
            const socket = await TestSocket.connect(office.port);
            cleanups.push(() => socket.close());
            socket.send({ type: "join", name });
            return { socket, welcome: await socket.waitFor("welcome") };
        };
        return { office, join };
    }
    async function hangBoard({ socket, welcome }) {
        const { x, y } = welcome.avatars.find(({ id }) => id === welcome.selfId);
        socket.send({ type: "place_furniture", kind: "whiteboard", x: x + 40, y, rotation: 0 });
        const { furniture } = await socket.waitFor("furniture_sync", (sync) => sync.furniture.some(({ kind }) => kind === "whiteboard"));
        return furniture.find(({ kind }) => kind === "whiteboard").id;
    }
    function stateFile() {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "boards-"));
        cleanups.push(() => fs.rmSync(folder, { recursive: true }));
        return path.join(folder, "state.json");
    }
    async function stepUp({ socket }, board) {
        socket.send({ type: "step_to_board", board });
        return socket.waitFor("board_opened");
    }
    it("shares every change with the people at it, and only its picture with those who stand by", async () => {
        const { join } = await openOffice();
        const [ann, bob, cas] = [await join("Ann"), await join("Bob"), await join("Cas")];
        const board = await hangBoard(ann);
        for (const each of [ann, bob])
            expect((await stepUp(each, board)).elements).toEqual([]);
        cas.socket.send({ type: "watch_boards", boards: [board] });
        expect((await cas.socket.waitFor("board_pictured")).picture).toBeNull();
        ann.socket.send({ type: "change_board", board, elements: [box("a")] });
        ann.socket.send({ type: "add_board_file", board, file: photo });
        ann.socket.send({ type: "point_on_board", board, x: 5, y: 6, isDown: true, tool: "pointer", selected: ["a"] });
        ann.socket.send({ type: "picture_board", board, picture: picture("AAAA") });
        expect((await bob.socket.waitFor("board_changed")).elements).toEqual([box("a")]);
        expect((await bob.socket.waitFor("board_file_added")).file).toEqual(photo);
        expect(await cas.socket.waitFor("board_pointed")).toMatchObject({ by: ann.welcome.selfId, x: 5, y: 6 });
        expect((await cas.socket.waitFor("board_pictured")).picture).toEqual(picture("AAAA"));
        await expect(cas.socket.waitFor("board_changed", undefined, 200)).rejects.toThrow();
    });
    it("keeps the newer of two changes to the same thing, whichever comes first", async () => {
        const { join } = await openOffice();
        const [ann, bob] = [await join("Ann"), await join("Bob")];
        const board = await hangBoard(ann);
        await stepUp(ann, board);
        ann.socket.send({ type: "change_board", board, elements: [box("a", 5, { x: 500 }), box("tie", 2, { versionNonce: 3, x: 1 })] });
        ann.socket.send({ type: "change_board", board, elements: [box("a", 4, { x: 400 }), box("tie", 2, { versionNonce: 9, x: 2 }), box("last")] });
        ann.socket.send({ type: "picture_board", board, picture: null });
        bob.socket.send({ type: "step_to_board", board });
        const { elements } = await bob.socket.waitFor("board_opened", ({ elements }) => elements.length === 3);
        expect(elements.map(({ id, x }) => [id, x])).toEqual([["a", 500], ["tie", 1], ["last", 10]]);
    });
    it("keeps its drawing over a restart and while somebody carries it to another place, without what was taken away", async () => {
        const file = stateFile();
        const before = await openOffice(file);
        const ann = await before.join("Ann");
        const board = await hangBoard(ann);
        await stepUp(ann, board);
        ann.socket.send({ type: "change_board", board, elements: [box("a"), box("gone", 2, { isDeleted: true, fileId: "photo" })] });
        ann.socket.send({ type: "add_board_file", board, file: photo });
        ann.socket.send({ type: "picture_board", board, picture: picture("AAAA") });
        ann.socket.send({ type: "step_to_board", board: null });
        ann.socket.send({ type: "pickup_furniture", furnitureId: board });
        await ann.socket.waitFor("furniture_sync", ({ furniture }) => furniture.length === 0);
        ann.socket.send({ type: "throw_furniture", targetX: 0, targetY: 0 });
        const { furniture } = await ann.socket.waitFor("furniture_sync", ({ furniture }) => furniture.length === 1);
        await before.office.close();
        const after = await openOffice(file);
        const bob = await after.join("Bob");
        const { id, x, y } = furniture[0];
        bob.socket.send({ type: "move", x, y, facing: "up" });
        bob.socket.send({ type: "watch_boards", boards: [id] });
        expect((await bob.socket.waitFor("board_pictured")).picture).toEqual(picture("AAAA"));
        expect(await stepUp(bob, id)).toMatchObject({ elements: [box("a")], files: [] });
        expect(fs.readdirSync(path.join(path.dirname(file), "boards"))).toHaveLength(1);
    });
    it("keeps the lines that were drawn with the old markers", async () => {
        const file = stateFile();
        const before = await openOffice(file);
        const board = await hangBoard(await before.join("Ann"));
        await before.office.close();
        const folder = path.join(path.dirname(file), "boards");
        fs.rmSync(folder, { recursive: true, force: true });
        fs.mkdirSync(folder);
        fs.writeFileSync(path.join(folder, `${board}.json`), JSON.stringify([{ kind: "line", id: "l", by: "ann", ink: "red", width: 12, points: [10, 20, 30, 60, 5, 40] }, { kind: "line", id: "e", by: "ann", ink: "eraser", width: 70, points: [1, 1] }, { kind: "text", id: "t", by: "ann", ink: "red", x: 1, y: 1, size: "small", text: "hi" }]));
        const after = await openOffice(file);
        const { elements } = await stepUp(await after.join("Ann"), board);
        expect(elements).toMatchObject([{ id: "l", type: "freedraw", x: 10, y: 20, width: 25, height: 40, points: [[0, 0], [20, 40], [-5, 20]], strokeColor: "#bd1414", strokeWidth: 3 }]);
        expect(fs.readdirSync(folder)).toEqual([board]);
    });
    it("goes with the board when somebody removes it", async () => {
        const file = stateFile();
        const { office, join } = await openOffice(file);
        const ann = await join("Ann");
        const board = await hangBoard(ann);
        ann.socket.send({ type: "change_board", board, elements: [box("a")] });
        ann.socket.send({ type: "remove_furniture", id: board });
        await ann.socket.waitFor("furniture_sync", ({ furniture }) => furniture.length === 0);
        await office.close();
        const folder = path.join(path.dirname(file), "boards");
        expect(fs.existsSync(folder) ? fs.readdirSync(folder) : []).toEqual([]);
    });
    it("puts back what is there when a change does not fit", async () => {
        const { join } = await openOffice();
        const ann = await join("Ann");
        const board = await hangBoard(ann);
        await stepUp(ann, board);
        ann.socket.send({ type: "change_board", board, elements: [box("a")] });
        ann.socket.send({ type: "change_board", board, elements: [box("huge", 1, { text: "x".repeat(7_000_000) })] });
        expect((await ann.socket.waitFor("error")).message).toMatch(/full/);
        expect(await ann.socket.waitFor("board_opened")).toMatchObject({ isRefusal: true, elements: [box("a")] });
    });
});
