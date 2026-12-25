import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ANNOUNCED_EVERY_MS, Gong, STRUCK_EVERY_MS } from "./gong.js";
import { announceRelease } from "./releaseTool.js";
const NEWS = { title: "The Mile", line: "Walk along it and go into every shop." };
function open(hasGong = true, file = null) {
    const told = [];
    return { told, gong: new Gong(file, { hasGong: () => hasGong, broadcast: (news) => told.push(news) }) };
}
describe("the gong", () => {
    it("tells everybody about a release and who announced it", () => {
        const { gong, told } = open();
        expect(announceRelease(gong, "Ann", NEWS)).toMatchObject({ ok: true, data: { release: { ...NEWS, by: "Ann" } } });
        expect(told).toEqual([{ type: "release_announced", release: gong.latest }]);
    });
    it("sounds for one release an hour, whoever asks", () => {
        const { gong, told } = open();
        gong.announce({ ...NEWS, by: "Ann" }, 0);
        expect(gong.announce({ ...NEWS, by: "Bob" }, ANNOUNCED_EVERY_MS - 1)).toHaveProperty("refusal");
        expect(told).toHaveLength(1);
        expect(gong.announce({ ...NEWS, by: "Bob" }, ANNOUNCED_EVERY_MS)).toHaveProperty("release");
    });
    it("needs a gong in the office", () => {
        const { gong, told } = open(false);
        expect(announceRelease(gong, "Ann", NEWS)).toMatchObject({ ok: false, errorMessage: expect.stringContaining("office_place_furniture") });
        expect(told).toEqual([]);
    });
    it.each([{ title: "The Mile" }, { ...NEWS, title: " " }, { ...NEWS, title: "x".repeat(61) }, { ...NEWS, line: "two\nlines" }])("refuses %j", (words) => {
        const { gong, told } = open();
        expect(announceRelease(gong, "Ann", words)).toHaveProperty("errorMessage");
        expect(told).toEqual([]);
    });
    it("keeps the last release and its hour over a restart", () => {
        const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "gong-")), "releases.json");
        const before = open(true, file).gong;
        before.announce({ ...NEWS, by: "Ann" }, 0);
        before.flush();
        const { gong } = open(true, file);
        expect(gong.latest).toEqual(before.latest);
        expect(gong.announce({ ...NEWS, by: "Bob" }, 1)).toHaveProperty("refusal");
    });
    it("lets one stroke ring before the next, each gong for itself", () => {
        const { gong } = open();
        expect([gong.strike("a", 0), gong.strike("a", STRUCK_EVERY_MS - 1), gong.strike("b", 1), gong.strike("a", STRUCK_EVERY_MS)]).toEqual([true, false, true, true]);
    });
});
