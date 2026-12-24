import { BOWL, bowlHeight, rollBall, RUN } from "../../../venues/mall/ballRun.ts";
import { DECK, HALL, LEVELS, MALL, WELL } from "../../../venues/mall/mallPlan.ts";
import type { Masonry, Plan } from "../../masonry.ts";
import { blend } from "../../sculptor.ts";
import type { Site } from "../../site.ts";
import { LINING } from "./hallWindows.ts";
import { COLOURS, TRADE } from "./tradeDress.ts";

const NAVY = 0x2b3a57;
const COPPER = 0xc9804f;
const OAK = 0xb98a5a;
const STONE = 0xd8c6a4;
const BARK = 0x6a4a34;
const LEAVES = 0x5f8a4c;
const TREE = { x: 4.2, z: -6.2 } as const;
const RAIL = { stride: 10, half: 0.13 } as const;
const CROWN = { rings: 6, sides: 10, blobs: [[0, 4.6, 0, 1.7], [-1.1, 3.8, 0.5, 1.15], [1.1, 3.9, 0.3, 1.2], [0.2, 5.9, -0.2, 1.1]] } as const;
const SHOPS_ALONG = 4;
const SHOPS_ACROSS = 5;
const FRONT = -MALL.wall - 0.1;
const EVEN: Plan = [0, 0, 0, 0];
const LAMPS: Plan = [0, 4, 0, 0];

const colourOf = (i: number): number => COLOURS[i % COLOURS.length]!;

function layBallRun(stone: Masonry): void {
  const { path, pieces } = rollBall();
  for (let i = 0; i + RAIL.stride < path.length; i += RAIL.stride) {
    const next = i + RAIL.stride;
    if (pieces[i] === "fall" || pieces[next] === "fall") continue;
    const [[ax, ay, az], [bx, by, bz]] = [path[i]!, path[next]!];
    stone.quad([ax, ay - RAIL.half, az], [bx, by - RAIL.half, bz], [bx, by + RAIL.half, bz], [ax, ay + RAIL.half, az], "inside", TRADE.coral, EVEN);
  }
  for (let i = 0; i < 4; i += 1) {
    const turn = ((i + 0.5) * Math.PI) / 2;
    stone.box(RUN.x + Math.sin(turn) * RUN.reach, 0, RUN.z + Math.cos(turn) * RUN.reach, 0.14, RUN.top, 0.14, NAVY);
  }
  stone.tube(RUN.x, BOWL.y, RUN.z, bowlHeight(BOWL.rim), BOWL.throat, BOWL.rim, 12, COPPER, false);
}

function blob(stone: Masonry, x: number, y: number, z: number, radius: number): void {
  for (let ring = 0; ring < CROWN.rings; ring += 1) {
    const [low, high] = [(ring / CROWN.rings) * Math.PI, ((ring + 1) / CROWN.rings) * Math.PI];
    stone.tube(x, y - Math.cos(low) * radius, z, (Math.cos(low) - Math.cos(high)) * radius, Math.sin(low) * radius, Math.sin(high) * radius, CROWN.sides, blend(LEAVES, 0xe8d98a, (ring / CROWN.rings) * 0.35), false);
  }
}

function plantTree(stone: Masonry): void {
  const { x, z } = TREE;
  stone.tube(x, 0, z, 0.6, 1.5, 1.5, 12, OAK);
  stone.tube(x, 0.6, z, 2.4, 0.17, 0.11, 6, BARK);
  for (const [across, y, out, radius] of CROWN.blobs) blob(stone, x + across, y, z + out, radius);
}

function lineGalleries(stone: Masonry): void {
  for (const level of LEVELS) {
    const [floor, ceiling] = [level * MALL.storey, (level + 1) * MALL.storey - MALL.slab];
    const deep = WELL.z0 / SHOPS_ALONG;
    for (const side of [-1, 1]) {
      const [edge, wall] = [side * WELL.x1, side * HALL.x1];
      stone.quad([edge, ceiling, FRONT], [wall, ceiling, FRONT], [wall, ceiling, WELL.z0], [edge, ceiling, WELL.z0], "inside", LINING, EVEN);
      stone.quad([edge, ceiling, FRONT], [edge, ceiling, WELL.z0], [edge, ceiling + MALL.slab, WELL.z0], [edge, ceiling + MALL.slab, FRONT], "inside", LINING, EVEN);
      for (let shop = 0; shop < SHOPS_ALONG; shop += 1) {
        const [near, far] = [Math.min(FRONT, deep * shop), deep * (shop + 1)];
        stone.quad([wall, floor, near], [wall, floor, far], [wall, ceiling, far], [wall, ceiling, near], "inside", colourOf(shop + level * 3 + side + 1), LAMPS);
      }
    }
    const wide = (HALL.x1 - HALL.x0) / SHOPS_ACROSS;
    for (let shop = 0; shop < SHOPS_ACROSS; shop += 1) {
      const isBehindBalls = shop === (SHOPS_ACROSS - 1) / 2;
      stone.upright(HALL.x0 + shop * wide, HALL.x0 + (shop + 1) * wide, floor, ceiling, WELL.z0, { kind: "inside", color: isBehindBalls ? LINING : colourOf(shop + level), plan: LAMPS });
    }
    stone.upright(HALL.x0, HALL.x1, ceiling, ceiling + MALL.slab, WELL.z0, { kind: "inside", color: LINING, plan: EVEN });
    if (level === 0) continue;
    stone.upright(WELL.x0, WELL.x1, floor - MALL.slab, floor, FRONT, { kind: "inside", color: LINING, plan: EVEN });
    stone.quad([WELL.x0, floor - MALL.slab, WELL.z1], [WELL.x1, floor - MALL.slab, WELL.z1], [WELL.x1, floor - MALL.slab, FRONT], [WELL.x0, floor - MALL.slab, FRONT], "inside", LINING, EVEN);
  }
}

export function showHall({ stone }: Site): void {
  stone.quad([HALL.x0, 0.06, FRONT], [HALL.x1, 0.06, FRONT], [HALL.x1, 0.06, WELL.z0], [HALL.x0, 0.06, WELL.z0], "tiles", STONE, [4, 4, 0, 0]);
  lineGalleries(stone);
  plantTree(stone);
  layBallRun(stone);
}
