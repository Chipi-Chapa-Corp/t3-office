import { expect, it } from "vitest";
import { buildOfficeNavGrid, findNearestWalkablePoint, JANITOR_LIE_DOWN_MS, planJanitorBed, type FurnitureKind, type JanitorState, type OfficeLayout, type PlacedFurniture, type T3ThreadSummary, WALKS_LIKE_A_PLAYER } from "@t3-office/protocol";
import { JanitorController } from "./janitorController.ts";
import { buildOfficeLayout } from "./layout.ts";

const TICK_MS = 100;
const HALF_TURN = Math.PI;
const CROWDED_HALLWAY: readonly (readonly [kind: FurnitureKind, along: number, across: number, rotation: number])[] = [
  ["jukebox", 114, 22, 0], ["armchair", 162, 24, -0.245], ["sofa", 382, 24, 0], ["bookshelf", 460, 24, 0], ["arcade", 706, 24, 0], ["neon_sign", 752, 24, 0],
  ["slot_machine", 794, 24, 0], ["spray_rack", 836, 24, 0], ["plant", 874, 24, 0], ["plant", 314, 24, 0], ["plant", 314, 128, HALF_TURN], ["plant", 19, 135, -0.96],
  ["floor_lamp", 66, 128, 0], ["espresso_bar", 359, 128, HALF_TURN], ["synth_station", 424, 116, HALF_TURN], ["beanbag", 474, 112, 0], ["ping_pong", 584, 76, 0],
  ["chess_table", 712, 126, 0], ["vending_machine", 772, 128, HALF_TURN], ["mop_bucket", 832, 128, HALF_TURN], ["plant", 874, 128, HALF_TURN], ["aquarium", 874, 76, HALF_TURN / 2],
];

const room = (id: string, desks: number): T3ThreadSummary => ({
  id, hostId: "h-1", projectId: "p-1", title: id, projectName: "demo", model: null, provider: null, branch: null, updatedAt: "2026-12-24T00:00:00Z", lastActivity: null, status: "idle",
  subagents: Array.from({ length: desks }, (_, i) => ({ id: `${id}-${i}`, parentThreadId: id, childThreadId: null, title: `desk ${i}`, role: "Worker", status: "running", writable: true, provider: null, lastActivity: null })),
});

const furnish = ({ hallwayRect: { x, y } }: OfficeLayout): PlacedFurniture[] =>
  CROWDED_HALLWAY.map(([kind, along, across, rotation], i) => ({ id: `f-${i}`, kind, x: x + along, y: y + across, rotation, lit: true }));

const wallUp = ({ rect, doorRect }: OfficeLayout["rooms"][number]): PlacedFurniture[] =>
  [-40, 0, 40].map((aside) => ({ id: `wall${aside}`, kind: "bookshelf", x: doorRect.x + doorRect.w / 2 + aside, y: doorRect.y > rect.y ? doorRect.y : doorRect.y + doorRect.h, rotation: 0, lit: true }));

function onDuty(layout: OfficeLayout, furniture: readonly PlacedFurniture[]) {
  const outOfReach: string[] = [];
  const janitor = new JanitorController({ sleepDurationMs: 1000, getLayout: () => layout, getFurniture: () => furniture, getGraffitiStrokes: () => [], eraseGraffitiAt: () => 0, onStateChange: () => {}, onCannotReach: (title) => outOfReach.push(title) });
  const states: JanitorState[] = [];
  const runUntil = (isDone: () => boolean, seconds: number) => {
    for (let left = seconds * 1000; left > 0 && !isDone(); left -= TICK_MS) {
      janitor.tick(TICK_MS);
      states.push(janitor.getState());
    }
  };
  const tour = () => {
    runUntil(() => janitor.getState().phase === "patrolling", 30);
    runUntil(() => janitor.getState().phase === "sleeping", 400);
    return states;
  };
  return { janitor, outOfReach, tour };
}

const isIn = ({ x, y, w, h }: OfficeLayout["hallwayRect"], at: { x: number; y: number }) => at.x > x && at.x < x + w && at.y > y && at.y < y + h;

it("a tour of a furnished office leads into every room and along the hallway, not only past his own door", () => {
  const layout = buildOfficeLayout([room("big", 12), room("small", 2), room("empty", 0)]);
  const { tour, outOfReach } = onDuty(layout, furnish(layout));
  const states = tour();
  expect(outOfReach).toEqual([]);
  for (const { title, rect } of layout.rooms) expect(states.some((at) => isIn(rect, at)), title).toBe(true);
  const walked = states.reduce((sum, at, i) => sum + (i ? Math.hypot(at.x - states[i - 1]!.x, at.y - states[i - 1]!.y) : 0), 0);
  expect(walked).toBeGreaterThan(layout.hallwayRect.w);
});

it("a room behind a barricade is reported and skipped, the others are still visited", () => {
  const layout = buildOfficeLayout([room("open", 1), room("shut", 1)]);
  const [open, shut] = layout.rooms as [OfficeLayout["rooms"][number], OfficeLayout["rooms"][number]];
  const { tour, outOfReach, janitor } = onDuty(layout, wallUp(shut));
  const states = tour();
  expect(outOfReach).toEqual(["shut"]);
  expect(states.some((at) => isIn(open.rect, at))).toBe(true);
  expect(states.some((at) => at.targetRoomTitle === "shut")).toBe(false);
  expect(janitor.getState().phase).toBe("sleeping");
});

it("walks at a walking pace", () => {
  const layout = buildOfficeLayout([room("open", 1)]);
  const states = onDuty(layout, []).tour().filter(({ phase }) => phase === "patrolling");
  const fastest = Math.max(...states.slice(1).map((at, i) => Math.hypot(at.x - states[i]!.x, at.y - states[i]!.y) * 0.04 / (TICK_MS / 1000)));
  expect(fastest).toBeGreaterThan(1.5);
  expect(fastest).toBeLessThan(3);
});

it("lies down from the side of his bed and leaves it on the same side", () => {
  const layout = buildOfficeLayout([]);
  const { beside, rest } = planJanitorBed(layout.janitorRoom!);
  const stand = findNearestWalkablePoint(buildOfficeNavGrid(layout, [], WALKS_LIKE_A_PLAYER), beside.x, beside.y);
  const states = onDuty(layout, []).tour();
  const lyingDown = states.filter(({ phase }) => phase === "lying_down");
  expect(lyingDown.length * TICK_MS).toBeCloseTo(JANITOR_LIE_DOWN_MS, -3);
  for (const { x, y } of [...lyingDown, ...states.filter(({ phase }) => phase === "waking")]) expect(Math.hypot(x - stand.x, y - stand.y)).toBeLessThan(2);
  expect(states.at(-1)).toMatchObject(rest);
});
