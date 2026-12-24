import {
  type CatDoing,
  type CatPlan,
  type CatSpot,
  type FurnitureKind,
  type OfficeLayout,
  type PlacedFurniture,
  type Point2D,
  WORLD_SCALE,
  buildOfficeNavGrid,
  catArrivesAt,
  catGroundPoint,
  catStage,
  findNearestWalkablePoint,
  findOfficePath,
} from "@t3-office/protocol";

const TICK_MS = 1000;
const CAT_RADIUS = 7;
const REACHES = 30;
const STEP_BACK = 0.35;
const ELBOW_ROOM = 15;
const TROTS = 0.25;
const MINUTE = 60_000;

type Rest = Exclude<CatDoing, "stand">;

const RESTS: Readonly<Record<Rest, readonly [shortest: number, longest: number]>> = {
  sit: [0.7 * MINUTE, 2 * MINUTE],
  loaf: [2 * MINUTE, 5 * MINUTE],
  curl: [4 * MINUTE, 9 * MINUTE],
};

interface Perch {
  readonly aside: readonly number[];
  readonly ahead: number;
  readonly height: number;
  readonly front: number;
  readonly turn: number;
  readonly doings: readonly Rest[];
}

const PERCHES: Partial<Readonly<Record<FurnitureKind, Perch>>> = {
  sofa: { aside: [-0.68, 0, 0.68], ahead: 0.12, height: 0.5, front: 0.5, turn: 0, doings: ["curl", "loaf"] },
  armchair: { aside: [0], ahead: 0.1, height: 0.473, front: 0.5, turn: 0, doings: ["curl", "loaf"] },
  lounge_bench: { aside: [-0.6, 0, 0.6], ahead: 0, height: 0.451, front: 0.425, turn: 0, doings: ["loaf", "sit"] },
  aquarium: { aside: [0], ahead: 0.75, height: 0, front: 0.75, turn: Math.PI, doings: ["sit"] },
  fireplace: { aside: [0], ahead: 0.95, height: 0, front: 0.95, turn: Math.PI, doings: ["curl", "loaf"] },
};

interface Place {
  readonly furnitureId: string;
  readonly spot: Omit<CatSpot, "doing">;
  readonly doorstep: Point2D;
  readonly doings: readonly Rest[];
}

export interface CatControllerOptions {
  readonly getLayout: () => OfficeLayout;
  readonly getFurniture: () => readonly PlacedFurniture[];
  readonly getSitters: () => readonly Point2D[];
  readonly onPlan: (plan: CatPlan) => void;
  readonly random?: () => number;
  readonly now?: () => number;
}

function placesOn(item: PlacedFurniture): readonly Place[] {
  const perch = PERCHES[item.kind];
  if (!perch) return [];
  const [sin, cos] = [Math.sin(item.rotation), Math.cos(item.rotation)];
  const at = (aside: number, ahead: number) => ({ x: item.x + (aside * cos + ahead * sin) / WORLD_SCALE, y: item.y + (ahead * cos - aside * sin) / WORLD_SCALE });
  return perch.aside.map((aside) => ({
    furnitureId: item.id,
    spot: { ...at(aside, perch.ahead), height: perch.height, angle: item.rotation + perch.turn },
    doorstep: at(aside, perch.height === 0 ? perch.ahead : perch.front + STEP_BACK),
    doings: perch.doings,
  }));
}

export class CatController {
  readonly #options: Required<CatControllerOptions>;
  #plan: CatPlan;
  #place: Place | null = null;
  #restsUntil: number;
  #timer: ReturnType<typeof setInterval> | null = null;

  constructor(options: CatControllerOptions) {
    this.#options = { random: Math.random, now: Date.now, ...options };
    const { hallwayRect: hall } = this.#options.getLayout();
    const middle = { x: hall.x + hall.w / 2, y: hall.y + hall.h / 2 };
    const spot: CatSpot = { ...middle, height: 0, angle: 0, doing: "sit" };
    this.#restsUntil = this.#options.now();
    this.#plan = { startsAt: this.#restsUntil, from: spot, path: [middle], pace: "walk", spot };
  }

  getPlan(): CatPlan {
    return this.#plan;
  }

  start(): void {
    this.#timer = setInterval(() => this.tick(), TICK_MS);
    this.#timer.unref();
  }

  stop(): void {
    if (this.#timer) clearInterval(this.#timer);
  }

  tick(): void {
    const { getFurniture, getSitters, now } = this.#options;
    const sitters = getSitters();
    const places = getFurniture().flatMap(placesOn).filter(({ spot }) => sitters.every(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) > ELBOW_ROOM));
    const mine = this.#place?.spot;
    const isSpotLeft = !mine || places.some(({ spot }) => spot.x === mine.x && spot.y === mine.y && spot.angle === mine.angle);
    if (!isSpotLeft || now() >= this.#restsUntil) this.#moveOn(places);
  }

  #moveOn(places: readonly Place[]): void {
    const { getLayout, getFurniture, random, now, onPlan } = this.#options;
    const [startsAt, was] = [now(), this.#plan];
    const isResting = catStage(was, startsAt).kind === "resting";
    const grid = buildOfficeNavGrid(getLayout(), getFurniture(), { agentRadius: CAT_RADIUS });
    const ground = catGroundPoint(was, startsAt);
    const start = findNearestWalkablePoint(grid, ground.x, ground.y);
    const from = isResting ? was.spot : { ...ground, height: 0, angle: was.spot.angle, doing: "stand" as const };
    const untried = places.filter(({ furnitureId }) => furnitureId !== this.#place?.furnitureId);
    while (untried.length > 0) {
      const place = untried.splice(Math.floor(random() * untried.length), 1)[0]!;
      const { spot, doorstep, doings } = place;
      const path = [start, ...findOfficePath(grid, start, doorstep)].filter(({ x, y }, i, all) => i === 0 || x !== all[i - 1]!.x || y !== all[i - 1]!.y);
      const end = path.at(-1)!;
      if (Math.hypot(end.x - doorstep.x, end.y - doorstep.y) > REACHES) continue;
      const doing = doings[Math.floor(random() * doings.length)]!;
      const [shortest, longest] = RESTS[doing];
      this.#place = place;
      this.#plan = { startsAt, from, path, pace: random() < TROTS ? "trot" : "walk", spot: { ...spot, ...(spot.height === 0 ? end : {}), doing } };
      this.#restsUntil = catArrivesAt(this.#plan) + shortest + random() * (longest - shortest);
      onPlan(this.#plan);
      return;
    }
    this.#restsUntil = startsAt + MINUTE;
    if (this.#place === null) return;
    this.#place = null;
    this.#plan = { startsAt, from, path: [start], pace: "walk", spot: { ...start, height: 0, angle: from.angle, doing: "sit" } };
    onPlan(this.#plan);
  }
}
