import { describe, expect, it } from "vitest";
import { getSkateparkBounds, type OfficeLayout } from "@t3-office/protocol";
import { getSkateparkWorldRect, sampleSkateparkSurface } from "./skatepark3d.ts";

function makeLayout(): OfficeLayout {
  return {
    width: 1200,
    height: 900,
    hallwayRect: { x: 100, y: 400, w: 860, h: 130 },
    rooms: [],
    zones: [],
    newRoomDoor: {
      id: "new-room-door",
      kind: "new_room_door",
      roomId: null,
      hostId: null,
      threadId: null,
      targetThreadId: null,
      subagentId: null,
      label: "+ Connect T3",
      subtitle: null,
      status: null,
      provider: null,
      writable: false,
      accentColor: "#38bdf8",
      agentSeat: null,
      rect: { x: 1000, y: 405, w: 120, h: 120 },
    },
  };
}

describe("skatepark3d", () => {
  it("places a clean hardcore skatepark west of the park and computes ramp/rail elevation", () => {
    const layout = makeLayout();
    const bounds = getSkateparkBounds(layout);
    const worldRect = getSkateparkWorldRect(layout);
    expect(bounds.x + bounds.w).toBeLessThan(layout.hallwayRect.x - 200);
    expect(worldRect.width).toBeGreaterThan(20);
    expect(worldRect.depth).toBeGreaterThan(20);

    const insideOffice = sampleSkateparkSurface(300, 460, layout);
    expect(insideOffice.insidePlaza).toBe(false);
    expect(insideOffice.surfaceY).toBe(0);

    const megaKickerLipX = (worldRect.cx + 2.8 - 2.6) / 0.054;
    const megaKickerCenterY = worldRect.cz / 0.054;
    const kicker = sampleSkateparkSurface(megaKickerLipX, megaKickerCenterY, layout);
    expect(kicker.insidePlaza).toBe(true);
    expect(kicker.surfaceY).toBeGreaterThan(1.5);
    expect(kicker.isLip).toBe(true);

    const railX = (worldRect.cx + 0.4) / 0.054;
    const railY = (worldRect.cz + 6.4) / 0.054;
    const rail = sampleSkateparkSurface(railX, railY, layout);
    expect(rail.insidePlaza).toBe(true);
    expect(rail.isRail).toBe(true);
    expect(rail.surfaceY).toBeGreaterThan(1.3);
  });
});
