import { describe, expect, it } from "vitest";
import { buildOfficeLayout } from "./layout.js";
import { JanitorController } from "./janitorController.js";
function makeStroke(id, gx, gy) {
    return {
        id,
        authorId: "u1",
        authorName: "Krico",
        color: "#ef4444",
        radius: 0.08,
        surface: "floor",
        nx: 0,
        ny: 1,
        nz: 0,
        points: [
            { x: gx * 0.04, y: 0.01, z: gy * 0.04 },
            { x: (gx + 4) * 0.04, y: 0.01, z: gy * 0.04 },
        ],
        timestamp: Date.now(),
    };
}
function makeEraser(strokes) {
    return (x, y, radius) => {
        const wx = x * 0.04;
        const wz = y * 0.04;
        const rSq = (radius * 0.04) ** 2;
        let erased = 0;
        for (let i = strokes.length - 1; i >= 0; i -= 1) {
            const s = strokes[i];
            const kept = s.points.filter((p) => (p.x - wx) ** 2 + (p.z - wz) ** 2 > rSq);
            if (kept.length !== s.points.length) {
                erased += s.points.length - kept.length;
                if (kept.length < 2)
                    strokes.splice(i, 1);
                else
                    strokes[i] = { ...s, points: kept };
            }
        }
        return erased;
    };
}
describe("JanitorController", () => {
    it("sleeps 10s on bed, grabs entryway mop, patrols rooms, erases graffiti, returns mop, and sleeps again", () => {
        const thread = {
            id: "t-1",
            hostId: "h-1",
            projectId: "p-1",
            title: "Alpha Room",
            projectName: "demo",
            model: null,
            provider: null,
            branch: null,
            updatedAt: new Date().toISOString(),
            lastActivity: null,
            status: "idle",
            subagents: [],
        };
        const layout = buildOfficeLayout([thread]);
        expect(layout.janitorRoom).toBeDefined();
        const room = layout.rooms[0];
        const gx = Math.round(room.rect.x + room.rect.w * 0.5);
        const gy = Math.round(room.rect.y + room.rect.h * 0.72);
        const strokes = [makeStroke("g-1", gx, gy)];
        const phasesSeen = new Set();
        const ctrl = new JanitorController({
            sleepDurationMs: 10_000,
            getLayout: () => layout,
            getGraffitiStrokes: () => strokes,
            eraseGraffitiAt: makeEraser(strokes),
            onStateChange: (s) => {
                phasesSeen.add(s.phase);
            },
        });
        expect(ctrl.getState().phase).toBe("sleeping");
        expect(ctrl.getState().holdingMop).toBe(false);
        for (let i = 0; i < 90; i += 1)
            ctrl.tick(100);
        expect(ctrl.getState().phase).toBe("sleeping");
        let returnedToSleep = false;
        for (let i = 0; i < 600; i += 1) {
            ctrl.tick(100);
            if (phasesSeen.has("returning_bed") && ctrl.getState().phase === "sleeping") {
                returnedToSleep = true;
                break;
            }
        }
        expect(phasesSeen.has("waking")).toBe(true);
        expect(phasesSeen.has("grabbing_mop")).toBe(true);
        expect(phasesSeen.has("scrubbing")).toBe(true);
        expect(phasesSeen.has("returning_mop")).toBe(true);
        expect(phasesSeen.has("returning_bed")).toBe(true);
        expect(strokes).toHaveLength(0);
        expect(returnedToSleep).toBe(true);
        expect(ctrl.getState().holdingMop).toBe(false);
        expect(ctrl.getState().sleepRemainingMs).toBe(10_000);
    });
    it("wakes immediately when graffiti appears in his own room while sleeping or heading to bed and cleans all of it first", () => {
        const layout = buildOfficeLayout([]);
        const jr = layout.janitorRoom;
        const strokes = [];
        const ctrl = new JanitorController({
            sleepDurationMs: 10_000,
            getLayout: () => layout,
            getGraffitiStrokes: () => strokes,
            eraseGraffitiAt: makeEraser(strokes),
            onStateChange: () => { },
        });
        expect(ctrl.getState().phase).toBe("sleeping");
        ctrl.tick(100);
        expect(ctrl.getState().phase).toBe("sleeping");
        strokes.push(makeStroke("g-own-1", Math.round(jr.rect.x + jr.rect.w * 0.45), Math.round(jr.rect.y + jr.rect.h * 0.65)), makeStroke("g-own-2", Math.round(jr.rect.x + jr.rect.w * 0.65), Math.round(jr.rect.y + jr.rect.h * 0.65)));
        ctrl.tick(100);
        expect(ctrl.getState().phase).toBe("waking");
        for (let i = 0; i < 160; i += 1) {
            ctrl.tick(100);
            if (strokes.length === 0)
                break;
        }
        expect(strokes).toHaveLength(0);
        // Spray again right as he walks back to bed — must abort going to sleep and clean it immediately!
        let reachedReturningBed = false;
        for (let i = 0; i < 200; i += 1) {
            ctrl.tick(100);
            if (ctrl.getState().phase === "returning_bed") {
                reachedReturningBed = true;
                strokes.push(makeStroke("g-own-3", Math.round(jr.rect.x + jr.rect.w * 0.4), Math.round(jr.rect.y + jr.rect.h * 0.72)));
                break;
            }
        }
        expect(reachedReturningBed).toBe(true);
        ctrl.tick(100);
        expect(ctrl.getState().phase).toBe("grabbing_mop");
        for (let i = 0; i < 160; i += 1) {
            ctrl.tick(100);
            if (strokes.length === 0)
                break;
        }
        expect(strokes).toHaveLength(0);
    });
    it("opportunistically cleans graffiti spotted in the current room/hallway along the way before continuing to a distant target room", () => {
        const thread = {
            id: "t-1",
            hostId: "h-1",
            projectId: "p-1",
            title: "Far Room",
            projectName: "demo",
            model: null,
            provider: null,
            branch: null,
            updatedAt: new Date().toISOString(),
            lastActivity: null,
            status: "idle",
            subagents: [],
        };
        const layout = buildOfficeLayout([thread]);
        const room = layout.rooms[0];
        const hall = layout.hallwayRect;
        const roomGx = Math.round(room.rect.x + room.rect.w * 0.5);
        const roomGy = Math.round(room.rect.y + room.rect.h * 0.72);
        const strokes = [makeStroke("g-room", roomGx, roomGy)];
        const erasedOrder = [];
        const baseErase = makeEraser(strokes);
        const ctrl = new JanitorController({
            sleepDurationMs: 100,
            getLayout: () => layout,
            getGraffitiStrokes: () => strokes,
            eraseGraffitiAt: (x, y, r) => {
                const before = strokes.map((s) => s.id);
                const count = baseErase(x, y, r);
                const after = new Set(strokes.map((s) => s.id));
                for (const id of before) {
                    if (!after.has(id))
                        erasedOrder.push(id);
                }
                return count;
            },
            onStateChange: () => { },
        });
        // Wait until he steps into the hallway heading to Far Room, then spray right in the hallway
        let sprayedHallway = false;
        for (let i = 0; i < 350; i += 1) {
            ctrl.tick(100);
            const s = ctrl.getState();
            if (!sprayedHallway && s.holdingMop && s.y >= hall.y + 8 && s.y <= hall.y + hall.h - 8) {
                sprayedHallway = true;
                strokes.push(makeStroke("g-hall", Math.round(s.x - 36), Math.round(hall.y + hall.h * 0.55)));
            }
            if (strokes.length === 0)
                break;
        }
        expect(sprayedHallway).toBe(true);
        expect(erasedOrder).toEqual(["g-hall", "g-room"]);
    });
    it("paths around placed furniture obstacles instead of walking straight through them", () => {
        const layout = buildOfficeLayout([]);
        const jr = layout.janitorRoom;
        const hall = layout.hallwayRect;
        const blockingSofa = {
            id: "sofa-1",
            kind: "sofa",
            x: Math.round(jr.doorRect.x + jr.doorRect.w / 2),
            y: Math.round(hall.y + hall.h * 0.5),
            rotation: 0,
            lit: true,
        };
        const targetX = Math.round(hall.x + 80);
        const targetY = Math.round(hall.y + hall.h * 0.55);
        const strokes = [makeStroke("g-far-hall", targetX, targetY)];
        let hitSofa = false;
        const ctrl = new JanitorController({
            sleepDurationMs: 100,
            getLayout: () => layout,
            getFurniture: () => [blockingSofa],
            getGraffitiStrokes: () => strokes,
            eraseGraffitiAt: makeEraser(strokes),
            onStateChange: (s) => {
                if (Math.abs(s.x - blockingSofa.x) < 28 && Math.abs(s.y - blockingSofa.y) < 12) {
                    hitSofa = true;
                }
            },
        });
        for (let i = 0; i < 350; i += 1) {
            ctrl.tick(100);
            if (strokes.length === 0)
                break;
        }
        expect(strokes).toHaveLength(0);
        expect(hitSofa).toBe(false);
    });
});
