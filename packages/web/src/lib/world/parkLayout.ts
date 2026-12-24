import type { OfficePlan } from "./officePlan.ts";
import type { Place } from "./place.ts";
import type { Disc, Quad } from "./plan.ts";

export type Spot = readonly [number, number];

export interface Walk {
  readonly points: readonly Spot[];
  readonly width: number;
}

export interface ParkLayout {
  readonly gate: number;
  readonly forecourt: Quad;
  readonly bicycles: Quad;
  readonly terrace: Quad;
  readonly pond: Disc | null;
  readonly shore: Disc | null;
  readonly lawn: Quad;
  readonly glade: Disc;
  readonly lookout: Disc;
  readonly southBays: readonly Quad[];
  readonly northBays: readonly Quad[];
  readonly southWalk: number;
  readonly northWalk: number;
  readonly westWalk: number;
  readonly walks: readonly Walk[];
  readonly site: Quad;
}

export const POND = { halfLength: 3.05, halfWidth: 2.2 } as const;
const EDGE_WALK = 2.8;
const BROAD = 1.7;
const NARROW = 1.35;
const PROBE = 0.5;
const WIDEST_COURT = 36;
const NARROWEST_BAY = 5;
const SHALLOWEST_BAY = 5.5;
const TERRACE_HALF = 4.5;
const POND_ROOM = { width: 8.6, depth: 5.6 } as const;
const COURT_WIDTH = 18.8;
const LEAST_LAWN = { width: 6, depth: 4 } as const;
const LAWN_MARGIN = { house: 2, walk: 2.4 } as const;

function soften(corners: readonly Spot[], radius: number): Spot[] {
  return corners.flatMap(([x, z], i): Spot[] => {
    const before = corners[i - 1];
    const after = corners[i + 1];
    if (!before || !after) return [[x, z]];
    const toward = ([tx, tz]: Spot): Spot => {
      const length = Math.hypot(tx - x, tz - z);
      const reach = Math.min(radius, length / 2) / length;
      return [x + (tx - x) * reach, z + (tz - z) * reach];
    };
    const [a, b] = [toward(before), toward(after)];
    return Array.from({ length: 9 }, (_, k): Spot => {
      const t = k / 8;
      const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
      return [a[0] * p + x * q + b[0] * r, a[1] * p + z * q + b[1] * r];
    });
  });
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

function largestCourt(bays: readonly Quad[], door: number | null = null): Quad {
  const spans = bays.flatMap((_, from) =>
    bays.slice(from).map((_last, count): Quad => {
      const run = bays.slice(from, from + count + 1);
      return { x0: run[0]!.x0, x1: run.at(-1)!.x1, z0: Math.max(...run.map((bay) => bay.z0)), z1: Math.min(...run.map((bay) => bay.z1)) };
    }),
  );
  const isAtDoor = ({ x0, x1 }: Quad) => door === null || (x0 < door && x1 > door);
  const reachable = spans.filter(isAtDoor);
  const roomy = reachable.filter(({ x0, x1 }) => x1 - x0 > COURT_WIDTH);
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
  const court = largestCourt(southBays, door);
  const depth = court.z1 - BROAD / 2 - court.z0;
  const terraceX = Math.max(court.x0 + TERRACE_HALF + 0.5, door ?? 0);
  const terrace: Quad = { x0: terraceX - TERRACE_HALF, x1: terraceX + TERRACE_HALF, z0: court.z0 + 0.3, z1: court.z0 + Math.min(5.2, depth * 0.45) };

  const hasPond = depth > POND_ROOM.depth && court.x1 - terrace.x1 > POND_ROOM.width;
  const pond: Disc | null = hasPond ? { x: terrace.x1 + 5.2, z: court.z0 + Math.max(2.95, Math.min(depth * 0.5, 7.4)), r: 3.3 } : null;
  const shoreDrop = pond ? Math.min(2.9, southWalk - 1.6 - pond.z) : 0;
  const shore: Disc | null = pond && { x: pond.x - 3.6 - (2.9 - shoreDrop) * 0.7, z: pond.z + shoreDrop, r: 1.9 };

  const clearing = largestCourt(northBays);
  const glade: Disc = { x: (clearing.x0 + clearing.x1) / 2, z: Math.max(northWalk + 4.6, (clearing.z0 + clearing.z1) / 2), r: 2.6 };
  const lookout: Disc = { x: patio.x1 + 1.5, z: site.z1 + 2.8, r: 1.8 };

  const isBay = ({ x0, x1, z0, z1 }: Quad) => x1 - x0 > NARROWEST_BAY && z1 - z0 > SHALLOWEST_BAY;
  const besideCourt = southBays.filter((bay) => isBay(bay) && (bay.x1 <= court.x0 || bay.x0 >= court.x1));
  const lawn = [
    { ...court, ...(court.x1 === hall.x1 ? { x1: lookout.x - 1.6, z0: Math.max(court.z0, site.z1 - 1) } : {}), x0: pond ? pond.x + 4.6 : terrace.x1 + 1 },
    { ...court, x1: terrace.x0 - 1 },
    ...besideCourt,
    { x0: lookout.x + 2.4, x1: garden.x1 + 6, z0: site.z1, z1: southWalk },
    { x0: patio.x1 + 4, x1: place.plan.walkable.x1 - 4, z0: northWalk, z1: site.z0 },
  ]
    .map((free): Quad => ({ ...free, z0: free.z0 + LAWN_MARGIN.house, z1: free.z1 - LAWN_MARGIN.walk }))
    .find(({ x0, x1, z0, z1 }) => x1 - x0 > LEAST_LAWN.width && z1 - z0 > LEAST_LAWN.depth)!;

  const garth: Spot[] = shore ? [[terraceX, terrace.z1 - 0.2], [terraceX, terrace.z1 + 1.6], [shore.x, shore.z], [shore.x + 0.8, southWalk]] : [[terraceX, terrace.z1 - 0.2], [terraceX, southWalk]];
  const walks: Walk[] = [
    { points: soften([[westWalk, forecourt.z1 - 0.2], [westWalk, southWalk], [lookout.x, southWalk], [lookout.x, lookout.z]], 3), width: BROAD },
    { points: soften([[westWalk, forecourt.z0 + 0.2], [westWalk, northWalk], [glade.x - 5, northWalk], [glade.x, glade.z]], 3), width: NARROW },
    { points: soften(garth, 2.4), width: NARROW },
  ];
  return {
    gate,
    forecourt,
    bicycles,
    terrace,
    pond,
    shore,
    lawn,
    glade,
    lookout,
    southBays: besideCourt.filter((bay) => lawn.x1 <= bay.x0 || lawn.x0 >= bay.x1),
    northBays: northBays.filter(isBay),
    southWalk,
    northWalk,
    westWalk,
    walks,
    site,
  };
}
