import {
  type CatDoing,
  type CatMood,
  type CatNews,
  type CatPlan,
  type CatSpot,
  type Collider,
  DAY_SECONDS,
  type FurnitureKind,
  type OfficeLayout,
  type OfficeNavGrid,
  type OfficeZone,
  NOON_AZIMUTH,
  type PlacedFurniture,
  type Point2D,
  WORLD_SCALE,
  buildOfficeNavGrid,
  catArrivesAt,
  catGroundPoint,
  catStage,
  createCollider,
  daylightAt,
  hasClearLineOfSight,
  isCatInReach,
  findNearestWalkablePoint,
  findOfficePath,
  weatherAt,
} from "@t3-office/protocol";
import { isPointInOffice } from "./layout.ts";

const TICK_MS = 100;
const CAT_RADIUS = 7;
const REACHES = 30;
const DOOR_LEANS = 0.15;
const STEP_BACK = 0.35;
const ELBOW_ROOM = 15;
const TROTS = 0.25;
const FEET = { looks: 17, stepMs: 50, passWithin: 12, treadWithin: 14, slowest: 0.02 } as const;
const PATIENCE = { least: 14_000, most: 40_000, lingers: 6_000, slack: 8 } as const;
const ASIDE = { steps: [32, 22], waitsMs: 1500, calmMs: 900 } as const;
const IN_ARMS = { calmMs: 17_000, upToMs: 6_000, dozes: 0.6, wrigglesMs: 2_600 } as const;
const LEAPS_OFF = { far: 20, held: 4.75, height: 1.07, turns: [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI] } as const;
const MINUTE = 60_000;
const SUN = { id: "sun", calls: 0.35, tempts: 0.8, shines: 0.6, enoughMs: 0.5 * MINUTE, along: 0.618, spots: 4, sides: [0.3, 0.68], roomy: 45, body: 10 } as const;

const COMPANY = { afterMs: 3 * MINUTE, aside: 22, behind: 26 } as const;

type Rest = Exclude<CatDoing, "stand" | "held">;

const RESTS: Readonly<Record<Rest, readonly [shortest: number, longest: number]>> = {
  sit: [0.7 * MINUTE, 2 * MINUTE],
  loaf: [2 * MINUTE, 5 * MINUTE],
  curl: [4 * MINUTE, 9 * MINUTE],
  sprawl: [0.8 * MINUTE, 1.6 * MINUTE],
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

export interface Walker extends Point2D {
  readonly id: string;
  readonly angle: number;
}

export interface CatControllerOptions {
  readonly getLayout: () => OfficeLayout;
  readonly getFurniture: () => readonly PlacedFurniture[];
  readonly getSitters: () => readonly Point2D[];
  readonly getWalkers: () => readonly Walker[];
  readonly onChange: (news: CatNews) => void;
  readonly weatherSeed: number;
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

function placesInTheSun({ hallwayRect: hall }: OfficeLayout, furniture: readonly PlacedFurniture[], seconds: number): readonly Place[] {
  const day = Math.floor(seconds / DAY_SECONDS + 0.5);
  return Array.from({ length: SUN.spots }, (_, i): Place => {
    const at = { x: hall.x + hall.w * (0.1 + 0.8 * ((day * SUN.along + i / SUN.spots) % 1)), y: hall.y + hall.h * SUN.sides[(day + i) % 2]! };
    return { furnitureId: SUN.id, spot: { ...at, height: 0, angle: -NOON_AZIMUTH }, doorstep: at, doings: ["sprawl"] };
  }).filter(({ spot }) => furniture.every(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) > SUN.roomy));
}

const canStretchOut = (grid: OfficeNavGrid, { x, y }: Point2D): boolean => [1, -1].every((side) => hasClearLineOfSight(grid, x - SUN.body, y - SUN.body * side, x + SUN.body, y + SUN.body * side));

function hardestWorker({ zones, rooms }: OfficeLayout, busySince: ReadonlyMap<string, number>): OfficeZone | null {
  const open = new Set(rooms.filter(({ isPrivate, hostEnabled }) => !isPrivate && hostEnabled).map(({ id }) => id));
  const busy = zones.filter(({ id, roomId }) => busySince.has(id) && roomId !== null && open.has(roomId));
  return busy.toSorted((a, b) => busySince.get(a.id)! - busySince.get(b.id)!)[0] ?? null;
}

function placesBeside({ id, rect, agentSeat }: OfficeZone): readonly Place[] {
  if (!agentSeat) return [];
  const back = agentSeat.y < rect.y + rect.h / 2 ? COMPANY.behind : -COMPANY.behind;
  return [COMPANY.aside, -COMPANY.aside].map((aside) => {
    const at = { x: agentSeat.x + aside, y: agentSeat.y + back };
    return { furnitureId: id, spot: { ...at, height: 0, angle: Math.atan2(-aside, -back) }, doorstep: at, doings: ["sit", "loaf"] };
  });
}

function openDoorsOf({ janitorRoom }: OfficeLayout): readonly Collider[] {
  if (!janitorRoom) return [];
  const { rect, doorRect } = janitorRoom;
  return [doorRect.x, doorRect.x + doorRect.w].map((hinge) => createCollider(hinge, rect.y + rect.h, (doorRect.w / 2) * DOOR_LEANS, doorRect.w / 2, 1));
}

export class CatController {
  readonly #options: Required<CatControllerOptions>;
  #plan: CatPlan;
  #place: Place | null = null;
  #restsUntil: number;
  #goesBackTo: Place | null = null;
  #calmUntil = 0;
  #petters: readonly string[] = [];
  #enoughAt = 0;
  #hadSun = false;
  #busySince: ReadonlyMap<string, number> = new Map();
  #carrier: Walker | null = null;
  #mood: CatMood = "content";
  #seen: { readonly at: number; readonly walkers: ReadonlyMap<string, Point2D> } = { at: 0, walkers: new Map() };
  #timer: ReturnType<typeof setInterval> | null = null;

  constructor(options: CatControllerOptions) {
    this.#options = { random: Math.random, now: Date.now, ...options };
    const { hallwayRect: hall } = this.#options.getLayout();
    const middle = { x: hall.x + hall.w / 2, y: hall.y + hall.h / 2 };
    const spot: CatSpot = { ...middle, height: 0, angle: 0, doing: "sit" };
    this.#restsUntil = this.#options.now();
    this.#plan = { startsAt: this.#restsUntil, from: spot, path: [middle], pace: "walk", spot };
  }

  getNews(): CatNews {
    return { plan: this.#plan, petters: this.#petters, carrier: this.#carrier && { id: this.#carrier.id, mood: this.#mood } };
  }

  pet(id: string, isPetting: boolean): void {
    if (this.#petters.includes(id) === isPetting || (isPetting && !this.#findInReach(id))) return;
    if (isPetting && this.#petters.length === 0) this.#enoughAt = this.#patience();
    this.#changePetters(isPetting ? [...this.#petters, id] : this.#petters.filter((petter) => petter !== id));
  }

  carry(id: string, isCarrying: boolean): void {
    if (!isCarrying) {
      if (this.#carrier?.id === id) this.#leaveArms(this.#carrier);
      return;
    }
    const person = this.#findInReach(id);
    if (!person) return;
    this.#carrier = person;
    this.#place = null;
    this.#petters = [];
    this.#feel("content", IN_ARMS.calmMs + this.#options.random() * IN_ARMS.upToMs);
  }

  #feel(mood: CatMood, lasts: number): void {
    this.#mood = mood;
    this.#restsUntil = this.#options.now() + lasts;
    this.#options.onChange(this.getNews());
  }

  #patience(): number {
    const { now, random } = this.#options;
    return now() + PATIENCE.least + random() * (PATIENCE.most - PATIENCE.least);
  }

  #findInReach(id: string): Walker | null {
    const { getWalkers, now } = this.#options;
    if (this.#carrier || catStage(this.#plan, now()).kind !== "resting") return null;
    return getWalkers().find((walker) => walker.id === id && isCatInReach(this.#plan, walker, this.#options.getLayout())) ?? null;
  }

  #changePetters(petters: readonly string[]): void {
    this.#petters = petters;
    this.#restsUntil = petters.length > 0 ? this.#enoughAt : Math.max(this.#restsUntil, this.#options.now() + PATIENCE.lingers);
    this.#options.onChange(this.getNews());
  }

  #setOut(plan: CatPlan, restsFor: number): void {
    this.#plan = plan;
    this.#petters = [];
    this.#carrier = null;
    this.#restsUntil = catArrivesAt(plan) + restsFor;
    this.#options.onChange(this.getNews());
  }

  #rideAlong(carrier: Walker): void {
    const { getWalkers, getLayout, now, random } = this.#options;
    const person = getWalkers().find(({ id }) => id === carrier.id);
    const isMoved = now() >= this.#restsUntil;
    if (!person || !isPointInOffice(getLayout(), person.x, person.y) || (isMoved && this.#mood === "restless")) return this.#leaveArms(carrier);
    this.#carrier = person;
    if (!isMoved) return;
    if (this.#mood === "content" && random() < IN_ARMS.dozes) this.#feel("asleep", RESTS.curl[0] + random() * (RESTS.curl[1] - RESTS.curl[0]));
    else this.#feel("restless", IN_ARMS.wrigglesMs);
  }

  #leaveArms({ x, y, angle }: Walker): void {
    const { now } = this.#options;
    const grid = this.#ground();
    const start = findNearestWalkablePoint(grid, x, y);
    const landings = LEAPS_OFF.turns.map((turn) => ({ x: start.x + Math.sin(angle + turn) * LEAPS_OFF.far, y: start.y + Math.cos(angle + turn) * LEAPS_OFF.far }));
    const target = landings.find((to) => hasClearLineOfSight(grid, start.x, start.y, to.x, to.y)) ?? start;
    const from: CatSpot = { x: x + Math.sin(angle) * LEAPS_OFF.held, y: y + Math.cos(angle) * LEAPS_OFF.held, height: LEAPS_OFF.height, angle: angle + Math.PI / 2, doing: "held" };
    this.#setOut({ startsAt: now(), from, path: [target], pace: "walk", spot: { ...target, height: 0, angle, doing: "sit" } }, PATIENCE.lingers);
    this.#calmUntil = catArrivesAt(this.#plan) + ASIDE.calmMs;
  }

  getLyingPoint(): Point2D | null {
    return !this.#carrier && this.#plan.spot.height === 0 && catStage(this.#plan, this.#options.now()).kind === "resting" ? this.#plan.spot : null;
  }

  start(): void {
    this.#timer = setInterval(() => this.tick(), TICK_MS);
    this.#timer.unref();
  }

  stop(): void {
    if (this.#timer) clearInterval(this.#timer);
  }

  #feetComing(): Point2D | null {
    const { getWalkers, now } = this.#options;
    const [at, was] = [now(), this.#seen];
    const walkers = getWalkers();
    const stay = walkers.filter((walker) => this.#petters.includes(walker.id) && isCatInReach(this.#plan, walker, this.#options.getLayout(), PATIENCE.slack)).map(({ id }) => id);
    if (stay.length < this.#petters.length) this.#changePetters(stay);
    this.#seen = { at, walkers: new Map(walkers.map(({ id, x, y }) => [id, { x, y }])) };
    const stage = catStage(this.#plan, at);
    if (at < this.#calmUntil || at === was.at || (stage.kind === "resting" ? this.#plan.spot.height > 0 : stage.kind !== "walking")) return null;
    const [looks, within] = stage.kind === "resting" ? [1, FEET.treadWithin] : [FEET.looks, FEET.passWithin];
    const ahead = Array.from({ length: looks }, (_, i) => catGroundPoint(this.#plan, at + i * FEET.stepMs));
    for (const { id, x, y } of walkers) {
      const last = was.walkers.get(id);
      if (!last || stay.includes(id)) continue;
      const [vx, vy] = [(x - last.x) / (at - was.at), (y - last.y) / (at - was.at)];
      const speed = Math.hypot(vx, vy);
      if (speed < FEET.slowest) continue;
      if (ahead.every((then, i) => Math.hypot(then.x - x - vx * i * FEET.stepMs, then.y - y - vy * i * FEET.stepMs) > within)) continue;
      const side = (ahead[0]!.x - x) * vy - (ahead[0]!.y - y) * vx > 0 ? 1 : -1;
      return { x: (vy / speed) * side, y: (-vx / speed) * side };
    }
    return null;
  }

  #isSunny(at: number): boolean {
    const seconds = at / 1000;
    return daylightAt(seconds / DAY_SECONDS) > SUN.shines && weatherAt(seconds, this.#options.weatherSeed).rain === 0;
  }

  #ground(): OfficeNavGrid {
    const layout = this.#options.getLayout();
    return buildOfficeNavGrid(layout, this.#options.getFurniture(), { agentRadius: CAT_RADIUS, outdoorColliders: openDoorsOf(layout) });
  }

  #stepAside({ x, y }: Point2D): void {
    const [startsAt, was, grid] = [this.#options.now(), this.#plan, this.#ground()];
    const here = catGroundPoint(was, startsAt);
    const target = [1, -1].flatMap((side) => ASIDE.steps.map((step) => ({ x: here.x + x * step * side, y: here.y + y * step * side }))).find((to) => hasClearLineOfSight(grid, here.x, here.y, to.x, to.y));
    if (!target) return;
    const from: CatSpot = catStage(was, startsAt).kind === "resting" ? was.spot : { ...here, height: 0, angle: was.spot.angle, doing: "stand" };
    this.#goesBackTo = this.#place ?? this.#goesBackTo;
    this.#place = null;
    this.#setOut({ startsAt, from, path: [here, target], pace: "trot", spot: { ...target, height: 0, angle: Math.atan2(target.x - here.x, target.y - here.y), doing: "stand" } }, ASIDE.waitsMs);
    this.#calmUntil = catArrivesAt(this.#plan) + ASIDE.calmMs;
  }

  tick(): void {
    if (this.#carrier) return this.#rideAlong(this.#carrier);
    const comes = this.#feetComing();
    if (comes) return this.#stepAside(comes);
    const { getLayout, getFurniture, getSitters, now, random } = this.#options;
    const [sitters, furniture, isSunny] = [getSitters(), getFurniture(), this.#isSunny(now())];
    const layout = getLayout();
    this.#busySince = new Map(layout.zones.filter(({ status }) => status === "running").map(({ id }) => [id, this.#busySince.get(id) ?? now()]));
    const worker = hardestWorker(layout, this.#busySince);
    const isCalled = isSunny && !this.#hadSun && this.#petters.length === 0 && random() < SUN.calls;
    this.#hadSun = isSunny;
    const inTheSun = isSunny ? placesInTheSun(layout, furniture, now() / 1000) : [];
    const places = [...furniture.flatMap(placesOn), ...(worker && now() - this.#busySince.get(worker.id)! > COMPANY.afterMs ? placesBeside(worker) : []), ...inTheSun].filter(({ spot }) => sitters.every(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) > ELBOW_ROOM));
    const mine = this.#place?.spot;
    const isSpotLeft = !mine || places.some(({ spot }) => spot.x === mine.x && spot.y === mine.y && spot.angle === mine.angle);
    if (!isSpotLeft || isCalled || now() >= this.#restsUntil) this.#moveOn(places);
  }

  #moveOn(places: readonly Place[]): void {
    const { random, now } = this.#options;
    const [startsAt, was, grid] = [now(), this.#plan, this.#ground()];
    const isResting = catStage(was, startsAt).kind === "resting";
    const ground = catGroundPoint(was, startsAt);
    const start = findNearestWalkablePoint(grid, ground.x, ground.y);
    const from = isResting ? was.spot : { ...ground, height: 0, angle: was.spot.angle, doing: "stand" as const };
    const untried = places.filter(({ furnitureId }) => furnitureId !== this.#place?.furnitureId);
    const back = untried.findIndex(({ spot }) => spot.x === this.#goesBackTo?.spot.x && spot.y === this.#goesBackTo.spot.y);
    this.#goesBackTo = null;
    for (let next = back < 0 && random() < SUN.tempts ? untried.findIndex(({ furnitureId }) => furnitureId === SUN.id) : back; untried.length > 0; next = -1) {
      const place = untried.splice(next < 0 ? Math.floor(random() * untried.length) : next, 1)[0]!;
      const { furnitureId, spot, doorstep, doings } = place;
      const path = [start, ...findOfficePath(grid, start, doorstep)].filter(({ x, y }, i, all) => i === 0 || x !== all[i - 1]!.x || y !== all[i - 1]!.y);
      const end = path.at(-1)!;
      if (Math.hypot(end.x - doorstep.x, end.y - doorstep.y) > REACHES) continue;
      if (furnitureId === SUN.id && !(this.#isSunny(startsAt + SUN.enoughMs) && canStretchOut(grid, end))) continue;
      const doing = doings[Math.floor(random() * doings.length)]!;
      const [shortest, longest] = RESTS[doing];
      this.#place = place;
      return this.#setOut({ startsAt, from, path, pace: random() < TROTS ? "trot" : "walk", spot: { ...spot, ...(spot.height === 0 ? end : {}), doing } }, shortest + random() * (longest - shortest));
    }
    this.#restsUntil = startsAt + MINUTE;
    if (this.#place === null) return;
    this.#place = null;
    this.#setOut({ startsAt, from, path: [start], pace: "walk", spot: { ...start, height: 0, angle: from.angle, doing: "sit" } }, MINUTE);
  }
}
