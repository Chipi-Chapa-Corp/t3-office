import { GROUND_Y } from "./levels.ts";
import type { OfficePlan } from "./officePlan.ts";
import type { Place } from "./place.ts";
import type { Disc, Quad } from "./plan.ts";

export type Spot = readonly [number, number];

export interface Walk {
  readonly points: readonly Spot[];
  readonly width: number;
  readonly isMown: boolean;
}

export interface ParkLayout {
  readonly gate: number;
  readonly forecourt: Quad;
  readonly bicycles: Quad;
  readonly terrace: Quad;
  readonly pond: Disc | null;
  readonly shore: Disc | null;
  readonly lawn: Quad;
  readonly boules: Quad | null;
  readonly glade: Disc;
  readonly lookout: Disc;
  readonly mooring: Disc;
  readonly crossing: Disc;
  readonly meadow: Quad;
  readonly orchard: Spot;
  readonly southBays: readonly Quad[];
  readonly northBays: readonly Quad[];
  readonly southWalk: number;
  readonly northWalk: number;
  readonly westWalk: number;
  readonly walks: readonly Walk[];
  readonly site: Quad;
}

export const POND = { halfLength: 3.05, halfWidth: 2.2, deepest: 0.34 } as const;
export const WATER_Y = GROUND_Y + 0.03;
const EDGE_WALK = 2.8;
const BROAD = 1.7;
const NARROW = 1.35;
const MOWN = 1.5;
const PROBE = 0.5;
const WIDEST_COURT = 36;
const NARROWEST_BAY = 5;
const SHALLOWEST_BAY = 5.5;
const TERRACE_HALF = 4.5;
const SHALLOWEST_POND = 5.6;
const POND_FROM_WALL = 4.9;
const POND_TO_TERRACE = 8.8;
const COURT_WIDTH = POND_FROM_WALL + POND_TO_TERRACE + TERRACE_HALF;
const LEAST_LAWN = { width: 6, depth: 4 } as const;
const EAST_LAWN = 9;
const LAWN_MARGIN = { house: 2, walk: 2.4 } as const;
const GLADE = { r: 2.8, depth: 9.5, fromWall: 2.2 } as const;
const BOULES = { width: 2.6, shortest: 6, longest: 9 } as const;
const CORNER = 8;
const STEP = 1.2;

export function wadingDepth(pond: Disc | null, x: number, z: number): number {
  return pond ? Math.max(0, POND.deepest * (1 - ((x - pond.x) / POND.halfLength) ** 2 - ((z - pond.z) / POND.halfWidth) ** 2)) : 0;
}

function soften(corners: readonly Spot[], radius: number): Spot[] {
  const curve = corners.flatMap(([x, z], i): Spot[] => {
    const before = corners[i - 1];
    const after = corners[i + 1];
    if (!before || !after) return [[x, z]];
    const toward = ([tx, tz]: Spot): Spot => {
      const length = Math.hypot(tx - x, tz - z);
      const reach = Math.min(radius, length * 0.48) / length;
      return [x + (tx - x) * reach, z + (tz - z) * reach];
    };
    const [a, b] = [toward(before), toward(after)];
    return Array.from({ length: 11 }, (_, k): Spot => {
      const t = k / 10;
      const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
      return [a[0] * p + x * q + b[0] * r, a[1] * p + z * q + b[1] * r];
    });
  });
  return curve.flatMap(([x, z], i): Spot[] => {
    const next = curve[i + 1];
    if (!next) return [[x, z]];
    const parts = Math.ceil(Math.hypot(next[0] - x, next[1] - z) / STEP);
    return Array.from({ length: parts }, (_, k): Spot => [x + ((next[0] - x) * k) / parts, z + ((next[1] - z) * k) / parts]);
  });
}

function swing(at: number, from: number, to: number, wave: number): number {
  if (at <= from || at >= to) return 0;
  const waves = Math.max(1, Math.round((to - from) / wave));
  return Math.sin((Math.PI * waves * (at - from)) / (to - from)) ** 2;
}

function findBays(plan: OfficePlan, isNorth: boolean, walk: number): Quad[] {
  const { hall } = plan;
  const edgeAt = (x: number) => {
    const over = plan.indoor.filter(({ x0, x1 }) => x > x0 && x < x1);
    return isNorth ? Math.min(...over.map(({ z0 }) => z0)) : Math.max(...over.map(({ z1 }) => z1));
  };
  const bays: Quad[] = [];
  for (let x = hall.x0; x < hall.x1; x += PROBE) {
    const end = Math.min(hall.x1, x + PROBE);
    const edge = edgeAt((x + end) / 2);
    const last = bays.at(-1);
    const lastEdge = isNorth ? last?.z1 : last?.z0;
    if (last && lastEdge === edge) bays[bays.length - 1] = { ...last, x1: end };
    else bays.push({ x0: x, x1: end, z0: isNorth ? walk : edge, z1: isNorth ? edge : walk });
  }
  return bays;
}

function openness({ x0, x1, z0, z1 }: Quad): number {
  return Math.max(0, Math.min(WIDEST_COURT, x1 - x0)) * Math.max(0, z1 - z0);
}

function largestCourt(bays: readonly Quad[], isRoomy: (court: Quad) => boolean, door: number | null = null): Quad {
  const spans = bays.flatMap((_, from) =>
    bays.slice(from).map((_last, count): Quad => {
      const run = bays.slice(from, from + count + 1);
      return { x0: run[0]!.x0, x1: run.at(-1)!.x1, z0: Math.max(...run.map((bay) => bay.z0)), z1: Math.min(...run.map((bay) => bay.z1)) };
    }),
  );
  const isAtDoor = ({ x0, x1 }: Quad) => door === null || (x0 < door && x1 > door);
  const reachable = spans.filter(isAtDoor);
  const roomy = reachable.filter(isRoomy);
  return (roomy.length > 0 ? roomy : reachable).reduce((best, span) => (openness(span) > openness(best) ? span : best));
}

export function layPark(plan: OfficePlan, place: Place): ParkLayout {
  const { garden, roads } = place.plan;
  const { hall, patio } = plan;
  const hallZ = (hall.z0 + hall.z1) / 2;
  const gate = place.pickupRoad.kerbX + garden.x0 - roads[0]!.x1;
  const westWalk = (gate + hall.x0) / 2;
  const [northWalk, southWalk] = [garden.z0 + EDGE_WALK, garden.z1 - EDGE_WALK];
  const site: Quad = { x0: patio.x0 - 0.2, x1: patio.x1 + 7.6, z0: patio.z0 - 2.4, z1: patio.z1 + 2.4 };
  const forecourt: Quad = { x0: gate + 1.1, x1: hall.x0 - 0.5, z0: hallZ - 4.3, z1: hallZ + 4.3 };
  const bicycles: Quad = { x0: westWalk + BROAD / 2, x1: hall.x0 - 0.5, z0: forecourt.z1, z1: forecourt.z1 + 4.6 };

  const southBays = findBays(plan, false, southWalk);
  const northBays = findBays(plan, true, northWalk);
  const door = plan.southDoor;
  const court = largestCourt(southBays, ({ x0, x1 }) => x1 - x0 > COURT_WIDTH, door);
  const depth = court.z1 - BROAD / 2 - court.z0;
  const terraceX = door === null ? court.x0 + POND_FROM_WALL + POND_TO_TERRACE : Math.max(court.x0 + TERRACE_HALF + 0.5, door);
  const terrace: Quad = { x0: terraceX - TERRACE_HALF, x1: terraceX + TERRACE_HALF, z0: court.z0 + 0.3, z1: court.z0 + Math.min(5.2, depth * 0.45) };

  const side = terraceX - POND_TO_TERRACE - POND_FROM_WALL >= court.x0 - 0.01 ? -1 : 1;
  const pondX = terraceX + side * POND_TO_TERRACE;
  const hasPond = depth > SHALLOWEST_POND && pondX + 3.5 < court.x1;
  const pond: Disc | null = hasPond ? { x: pondX, z: court.z0 + Math.max(2.95, Math.min(depth * 0.5, 4.4)), r: 3.3 } : null;
  const shoreDrop = pond ? Math.min(2.9, southWalk - 1.6 - pond.z) : 0;
  const shore: Disc | null = pond && { x: pond.x - side * (3.6 + (2.9 - shoreDrop) * 0.7), z: pond.z + shoreDrop, r: 1.9 };

  const clearing = largestCourt(northBays, ({ x0, x1, z0, z1 }) => z1 - z0 > GLADE.depth && x1 - x0 > GLADE.r * 2);
  const glade: Disc = { x: (clearing.x0 + clearing.x1) / 2, z: Math.min(Math.max(northWalk + 4.6, (clearing.z0 + clearing.z1) / 2), clearing.z1 - GLADE.r - GLADE.fromWall), r: GLADE.r };
  const lookout: Disc = { x: patio.x1 + 1.5, z: site.z1 + 2.8, r: 1.8 };
  const crossing: Disc = { x: shore ? shore.x - side * 1.6 : terraceX, z: southWalk - 0.5, r: 1.9 };
  const meadow: Quad = { x0: site.x1 + 3, x1: place.plan.walkable.x1 - 3.6, z0: northWalk + 0.4, z1: southWalk - 1 };
  const mooring: Disc = { x: meadow.x0 + 1, z: (northWalk + site.z0) / 2 + 2, r: 3 };
  const orchard: Spot = [meadow.x1 - 6.4, (meadow.z0 + meadow.z1) / 2 + 3];

  const isBay = ({ x0, x1, z0, z1 }: Quad) => x1 - x0 > NARROWEST_BAY && z1 - z0 > SHALLOWEST_BAY;
  const besideCourt = southBays.filter((bay) => isBay(bay) && (bay.x1 <= court.x0 || bay.x0 >= court.x1));
  const lastX = Math.max(terrace.x1 + 1.6, pond ? pond.x + 4.8 : 0);
  const firstX = Math.min(terrace.x0 - 1, pond ? pond.x - 4.8 : Infinity);
  const open: Quad = court.x1 === hall.x1 ? { ...court, x1: lookout.x - 1.6, z0: Math.max(court.z0, site.z1 - 1) } : court;
  const below = { ...open, z0: Math.max(open.z0, terrace.z1) };
  const lawnsAmong = (free: readonly Quad[]) =>
    free
      .map((quad): Quad => ({ ...quad, z0: quad.z0 + LAWN_MARGIN.house, z1: quad.z1 - LAWN_MARGIN.walk }))
      .filter(({ x0, x1, z0, z1 }) => x1 - x0 > LEAST_LAWN.width && z1 - z0 > LEAST_LAWN.depth)
      .sort((a, b) => openness(b) - openness(a));
  const lawn = [
    ...lawnsAmong([{ ...open, x0: lastX }, { ...court, x1: firstX }, side < 0 ? { ...below, x0: crossing.x + 1.8 } : { ...below, x1: crossing.x - 1.8 }]),
    ...lawnsAmong(besideCourt),
    { ...meadow, x1: meadow.x0 + EAST_LAWN },
  ][0]!;

  const alley = { from: (pond ? pond.z + 2.6 : terrace.z1) + 2.2, to: southWalk - 4.6 };
  const bouleX = court.x0 + 2.6;
  const boules: Quad | null = alley.to - alley.from > BOULES.shortest ? { x0: bouleX, x1: bouleX + BOULES.width, z0: Math.max(alley.from, alley.to - BOULES.longest), z1: alley.to } : null;

  const westward = (z: number) => 1.1 * (swing(z, forecourt.z1 + 1, southWalk - CORNER, 15) + swing(z, northWalk + CORNER, forecourt.z0 - 1, 15));
  const wander = ([x, z]: Spot): Spot => [x < westWalk + 1 ? x - westward(z) : x, z > southWalk - 1 ? z - 0.75 * swing(x, westWalk + CORNER, lookout.x - CORNER, 17) : z];
  const pathway = (corners: readonly Spot[], width: number, isMown = false): Walk => ({ points: soften(corners, CORNER).map(wander), width, isMown });
  const garth: Spot[] = shore
    ? [[terraceX, terrace.z1 - 0.2], [terraceX, Math.max(terrace.z1 + 0.6, shore.z - 0.4)], [shore.x, shore.z], [crossing.x, crossing.z]]
    : [[terraceX, terrace.z1 - 0.2], [crossing.x, crossing.z]];
  const meadowX = (meadow.x0 + meadow.x1) / 2;
  const walks: Walk[] = [
    pathway([[westWalk, forecourt.z1 - 0.2], [westWalk, southWalk], [lookout.x, southWalk], [lookout.x, lookout.z]], BROAD),
    pathway([[westWalk, forecourt.z0 + 0.2], [westWalk, northWalk], [glade.x - 6, northWalk], [glade.x, glade.z]], NARROW),
    pathway(garth, NARROW),
    pathway([[glade.x + 1, glade.z - 1], [glade.x + 7, northWalk + 0.6], [meadowX - 2, northWalk + 0.6], [meadowX + 3.5, (northWalk + site.z0) / 2], [meadowX - 3.5, site.z1], [meadowX - 1, southWalk - 4.4], [lookout.x + 4.5, southWalk - 4.4], [lookout.x, lookout.z]], MOWN, true),
    pathway([[meadowX + 2.4, mooring.z], [mooring.x + mooring.r, mooring.z]], MOWN, true),
  ];
  return {
    gate,
    forecourt,
    bicycles,
    terrace,
    pond,
    shore,
    lawn,
    boules,
    glade,
    lookout,
    mooring,
    crossing,
    meadow,
    orchard,
    southBays: besideCourt.filter((bay) => lawn.x1 <= bay.x0 || lawn.x0 >= bay.x1),
    northBays: northBays.filter(isBay),
    southWalk,
    northWalk,
    westWalk,
    walks,
    site,
  };
}
