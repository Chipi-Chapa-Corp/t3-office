import { BOWL, bowlHeight, rollBall, RUN } from "../../../venues/mall/ballRun.ts";
import { DECK, HALL, LEVELS, MALL, WELL } from "../../../venues/mall/mallPlan.ts";
import type { Finish, Masonry } from "../../masonry.ts";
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
const SHOPS_ALONG = 4;

const lit = (color: number): Finish => ({ kind: "inside", color, plan: [0, 0, 0, 0] });

function layBallRun(stone: Masonry): void {
  const { path, pieces } = rollBall();
  for (let i = 0; i + RAIL.stride < path.length; i += RAIL.stride) {
    const next = i + RAIL.stride;
    if (pieces[i] === "fall" || pieces[next] === "fall") continue;
    const [[ax, ay, az], [bx, by, bz]] = [path[i]!, path[next]!];
    stone.quad([ax, ay - RAIL.half, az], [bx, by - RAIL.half, bz], [bx, by + RAIL.half, bz], [ax, ay + RAIL.half, az], "inside", TRADE.coral, [0, 0, 0, 0]);
  }
  for (let i = 0; i < 4; i += 1) {
    const turn = ((i + 0.5) * Math.PI) / 2;
    stone.box(RUN.x + Math.sin(turn) * RUN.reach, 0, RUN.z + Math.cos(turn) * RUN.reach, 0.14, RUN.top, 0.14, NAVY);
  }
  stone.tube(RUN.x, BOWL.y, RUN.z, bowlHeight(BOWL.rim), BOWL.throat, BOWL.rim, 12, COPPER, false);
}

function plantTree(stone: Masonry): void {
  const crown: readonly (readonly [radius: number, y: number])[] = [[1.1, 2.3], [2, 3.3], [1.9, 5.2], [0.2, 6.7]];
  stone.tube(TREE.x, 0, TREE.z, 0.6, 1.5, 1.5, 12, OAK);
  stone.tube(TREE.x, 0.6, TREE.z, 2.2, 0.17, 0.11, 6, BARK);
  for (let i = 1; i < crown.length; i += 1) {
    const [[low, from], [high, to]] = [crown[i - 1]!, crown[i]!];
    stone.tube(TREE.x, from, TREE.z, to - from, low, high, 9, LEAVES, false);
  }
}

function lineGalleries(stone: Masonry): void {
  const deep = -WELL.z0;
  const aisle = HALL.x1 - WELL.x1;
  for (const level of LEVELS) {
    const floor = level * MALL.storey;
    if (level > 0) stone.box(0, floor - MALL.slab, (WELL.z1 - MALL.wall) / 2, WELL.x1 * 2, MALL.slab, -MALL.wall - WELL.z1, LINING, "inside");
    for (const side of [-1, 1]) {
      stone.box(side * (WELL.x1 + aisle / 2), floor + MALL.storey - MALL.slab, WELL.z0 / 2, aisle, MALL.slab, deep, LINING, "inside");
      for (let shop = 0; shop < SHOPS_ALONG; shop += 1) {
        const [near, far] = [(WELL.z0 * shop) / SHOPS_ALONG, (WELL.z0 * (shop + 1)) / SHOPS_ALONG];
        const color = COLOURS[(shop + level * 3 + side + 1) % COLOURS.length]!;
        stone.quad([side * HALL.x1, floor, near], [side * HALL.x1, floor, far], [side * HALL.x1, floor + MALL.storey, far], [side * HALL.x1, floor + MALL.storey, near], "inside", color, [0, 4, 0, 0]);
      }
    }
  }
}

export function showHall({ stone }: Site): void {
  stone.upright(HALL.x0, HALL.x1, 0, DECK, WELL.z0, lit(LINING));
  stone.quad([HALL.x0, 0.06, 0], [HALL.x1, 0.06, 0], [HALL.x1, 0.06, WELL.z0], [HALL.x0, 0.06, WELL.z0], "tiles", STONE, [4, 4, 0, 0]);
  lineGalleries(stone);
  plantTree(stone);
  layBallRun(stone);
}
