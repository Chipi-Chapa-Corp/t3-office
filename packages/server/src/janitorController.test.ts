import { describe, expect, it } from "vitest";
import type { GraffitiStroke, T3ThreadSummary } from "@t3-office/protocol";
import { buildOfficeLayout } from "./layout.ts";
import { JanitorController } from "./janitorController.ts";

describe("JanitorController", () => {
  it("sleeps 10s on bed, grabs entryway mop, patrols rooms, erases graffiti, returns mop, and sleeps again", () => {
    const thread: T3ThreadSummary = {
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
    const room = layout.rooms[0]!;

    const gx = Math.round(room.rect.x + room.rect.w * 0.5);
    const gy = Math.round(room.rect.y + room.rect.h * 0.55);
    const strokes: GraffitiStroke[] = [
      {
        id: "g-1",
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
      },
    ];

    const phasesSeen = new Set<string>();
    const ctrl = new JanitorController({
      sleepDurationMs: 10_000,
      getLayout: () => layout,
      getGraffitiStrokes: () => strokes,
      eraseGraffitiAt: (x, y, radius) => {
        const wx = x * 0.04;
        const wz = y * 0.04;
        const rSq = (radius * 0.04) ** 2;
        let erased = 0;
        for (let i = strokes.length - 1; i >= 0; i -= 1) {
          const s = strokes[i]!;
          const kept = s.points.filter((p) => (p.x - wx) ** 2 + (p.z - wz) ** 2 > rSq);
          if (kept.length !== s.points.length) {
            erased += s.points.length - kept.length;
            if (kept.length < 2) strokes.splice(i, 1);
            else strokes[i] = { ...s, points: kept };
          }
        }
        return erased;
      },
      onStateChange: (s) => {
        phasesSeen.add(s.phase);
      },
    });

    expect(ctrl.getState().phase).toBe("sleeping");
    expect(ctrl.getState().holdingMop).toBe(false);

    // Still sleeping after 9s
    for (let i = 0; i < 90; i += 1) ctrl.tick(100);
    expect(ctrl.getState().phase).toBe("sleeping");

    // Simulate full patrol cycle up to 35 seconds
    let returnedToSleep = false;
    for (let i = 0; i < 350; i += 1) {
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

  it("cleans graffiti in his own janitor room and never scrubs from across the room", () => {
    const layout = buildOfficeLayout([]);
    const jr = layout.janitorRoom!;
    const gx = Math.round(jr.rect.x + jr.rect.w * 0.45);
    const gy = Math.round(jr.rect.y + jr.rect.h * 0.62);
    const strokes: GraffitiStroke[] = [
      {
        id: "g-own",
        authorId: "u1",
        authorName: "Krico",
        color: "#22c55e",
        radius: 0.08,
        surface: "floor",
        nx: 0,
        ny: 1,
        nz: 0,
        points: [
          { x: gx * 0.04, y: 0.01, z: gy * 0.04 },
          { x: (gx + 3) * 0.04, y: 0.01, z: gy * 0.04 },
        ],
        timestamp: Date.now(),
      },
    ];

    let maxScrubDist = 0;
    const ctrl = new JanitorController({
      sleepDurationMs: 1_000,
      getLayout: () => layout,
      getGraffitiStrokes: () => strokes,
      eraseGraffitiAt: (x, y, radius) => {
        const wx = x * 0.04;
        const wz = y * 0.04;
        const rSq = (radius * 0.04) ** 2;
        let erased = 0;
        for (let i = strokes.length - 1; i >= 0; i -= 1) {
          const s = strokes[i]!;
          const kept = s.points.filter((p) => (p.x - wx) ** 2 + (p.z - wz) ** 2 > rSq);
          if (kept.length !== s.points.length) {
            erased += s.points.length - kept.length;
            if (kept.length < 2) strokes.splice(i, 1);
            else strokes[i] = { ...s, points: kept };
          }
        }
        return erased;
      },
      onStateChange: (s) => {
        if (s.scrubTargetX !== null && s.scrubTargetY !== null) {
          maxScrubDist = Math.max(maxScrubDist, Math.hypot(s.scrubTargetX - s.x, s.scrubTargetY - s.y));
        }
      },
    });

    for (let i = 0; i < 200; i += 1) ctrl.tick(100);
    expect(strokes).toHaveLength(0);
    expect(maxScrubDist).toBeLessThanOrEqual(24);
  });
});
