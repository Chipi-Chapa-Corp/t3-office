import { type FurnitureKind, getVakhterBoothRect, type OfficeLayout, type PlacedFurniture, type Rect, WORLD_SCALE } from "@t3-office/protocol";
import { FLOOR_ORDER } from "../render/drawOrder.ts";
import { type Disc, type Glow, inQuad, overlaps, type Placement, type Quad, type SurfaceKind } from "./plan.ts";
import { seeded } from "./random.ts";
import { type PackedSurface, SurfaceBuilder } from "./surfaceBuilder.ts";
import { THEME } from "./theme.ts";
import { FINE } from "./vakhterPlan.ts";

export interface OutsideWall {
  readonly x: number;
  readonly z: number;
  readonly length: number;
  readonly nx: number;
  readonly nz: number;
}

interface WallSegment {
  readonly x: number;
  readonly z: number;
  readonly length: number;
  readonly isHorizontal: boolean;
}

type Theme = "arcade" | "cafe" | "lounge" | "music" | "games";

export interface ThemedZone {
  readonly theme: Theme;
  readonly quad: Quad;
}

const THEME_OF: Partial<Record<FurnitureKind, Theme>> = {
  arcade: "arcade",
  slot_machine: "arcade",
  neon_sign: "arcade",
  vending_machine: "arcade",
  spray_rack: "arcade",
  espresso_bar: "cafe",
  sofa: "lounge",
  armchair: "lounge",
  bookshelf: "lounge",
  jukebox: "lounge",
  fireplace: "lounge",
  coffee_table: "lounge",
  synth_station: "music",
  ping_pong: "games",
  chess_table: "games",
};

const ZONE_FLOOR: Record<Theme, { readonly kind: SurfaceKind; readonly color: number }> = {
  arcade: { kind: "rug", color: 0x5a6579 },
  cafe: { kind: "rug", color: 0xb7a48f },
  lounge: { kind: "rug", color: 0x8b9a90 },
  music: { kind: "rug", color: 0xa58a78 },
  games: { kind: "rug", color: 0x6d7c92 },
};

interface Prop {
  readonly asset: string;
  readonly r: number;
  readonly inset: number;
}

const prop = (asset: string, r: number, inset: number): Prop => ({ asset, r, inset });
const LONG_FURNITURE: ReadonlySet<FurnitureKind> = new Set(["sofa", "ping_pong"]);
const VIGNETTES: readonly (readonly Prop[])[] = [
  [prop("bookcase", 0.68, 0.36), prop("bookcase", 0.68, 0.36), prop("small_plant", 0.3, 0.36)],
  [prop("printer", 0.52, 0.42), prop("water_cooler", 0.32, 0.36)],
  [prop("coat_rack", 0.34, 0.4), prop("bench_seat", 0.8, 0.4)],
  [prop("server_rack", 0.5, 0.56), prop("server_rack", 0.5, 0.56)],
  [prop("small_plant", 0.3, 0.36), prop("floor_lamp", 0.3, 0.46)],
];
const LOW_VIGNETTES: readonly (readonly Prop[])[] = [[prop("bench_seat", 0.8, 0.42)], [prop("small_plant", 0.3, 0.36)]];

export function toQuad(r: Rect): Quad {
  return { x0: r.x * WORLD_SCALE, x1: (r.x + r.w) * WORLD_SCALE, z0: r.y * WORLD_SCALE, z1: (r.y + r.h) * WORLD_SCALE };
}

const RUN_STEP = 0.5;
const SOUTH_DOOR_HALF = 1.55;
const MIRROR = { inset: 0.4, room: 0.6 };

export interface RoomPlan {
  readonly quad: Quad;
  readonly door: Quad;
  readonly isNorth: boolean;
  readonly isJanitor: boolean;
  readonly isAwake: boolean;
}

export class OfficePlan {
  readonly hall: Quad;
  readonly booth: Quad;
  readonly rooms: readonly RoomPlan[];
  readonly desks: readonly { readonly quad: Quad; readonly isMain: boolean }[];
  readonly patio: Quad;
  readonly passages: readonly Quad[];
  readonly indoor: readonly Quad[];

  constructor(layout: OfficeLayout) {
    this.hall = toQuad(layout.hallwayRect);
    this.booth = toQuad(getVakhterBoothRect(layout.hallwayRect));
    this.patio = toQuad(layout.newRoomDoor.rect);
    const room = (rect: Rect, doorRect: Rect, isJanitor: boolean, isAwake: boolean): RoomPlan => {
      const quad = toQuad(rect);
      return { quad, door: toQuad(doorRect), isNorth: quad.z1 < this.hall.z0 + 0.1, isJanitor, isAwake };
    };
    const janitor = layout.janitorRoom;
    this.rooms = [
      ...layout.rooms.map((r) => room(r.rect, r.doorRect, false, r.hostEnabled)),
      ...(janitor ? [room(janitor.rect, janitor.doorRect, true, true)] : []),
    ];
    this.desks = layout.zones
      .filter((zone) => zone.kind === "main_desk" || zone.kind === "cubicle")
      .map((zone) => ({ quad: toQuad(zone.rect), isMain: zone.kind === "main_desk" }));
    this.passages = [true, false].flatMap((isNorth) => {
      const side = this.rooms.filter((room) => room.isNorth === isNorth).map((room) => room.quad);
      if (side.length === 0) return [];
      const span = { x0: Math.min(...side.map((q) => q.x0)), x1: Math.max(...side.map((q) => q.x1)) };
      return [isNorth ? { ...span, z0: side[0]!.z1, z1: this.hall.z0 } : { ...span, z0: this.hall.z1, z1: side[0]!.z0 }];
    });
    this.indoor = [this.hall, ...this.passages, ...this.rooms.map((room) => room.quad)];
  }

  isIndoor(x: number, z: number, pad = 0): boolean {
    return this.indoor.some((q) => inQuad(q, x, z, pad));
  }

  get southDoor(): number | null {
    const x = (this.hall.x0 + this.hall.x1) / 2;
    const isBlocked = [-SOUTH_DOOR_HALF, SOUTH_DOOR_HALF].some((side) => this.isIndoor(x + side, this.hall.z1 + 0.5));
    return isBlocked ? null : x;
  }

  outsideWalls(): OutsideWall[] {
    return [this.hall, ...this.rooms.map((room) => room.quad)].flatMap((q) =>
      [
        { x: (q.x0 + q.x1) / 2, z: q.z0, length: q.x1 - q.x0, isHorizontal: true },
        { x: (q.x0 + q.x1) / 2, z: q.z1, length: q.x1 - q.x0, isHorizontal: true },
        { x: q.x0, z: (q.z0 + q.z1) / 2, length: q.z1 - q.z0, isHorizontal: false },
        { x: q.x1, z: (q.z0 + q.z1) / 2, length: q.z1 - q.z0, isHorizontal: false },
      ].flatMap((edge) => this.#outsideRuns(edge)),
    );
  }

  #outsideRuns(edge: WallSegment): OutsideWall[] {
    const steps = Math.round(edge.length / RUN_STEP);
    const runs: OutsideWall[] = [];
    let open: { readonly from: number; readonly wall: OutsideWall } | null = null;
    for (let i = 0; i <= steps; i += 1) {
      const t = (i + 0.5) * RUN_STEP - edge.length / 2;
      const spot = { ...edge, x: edge.x + (edge.isHorizontal ? t : 0), z: edge.z + (edge.isHorizontal ? 0 : t) };
      const wall = i < steps ? this.#outsideWall(spot) : null;
      if (wall && !open) open = { from: i, wall };
      if (wall || !open) continue;
      const middle = ((open.from + i) / 2) * RUN_STEP - edge.length / 2;
      runs.push({
        ...open.wall,
        x: edge.x + (edge.isHorizontal ? middle : 0),
        z: edge.z + (edge.isHorizontal ? 0 : middle),
        length: (i - open.from) * RUN_STEP,
      });
      open = null;
    }
    return runs;
  }

  #outsideWall(segment: WallSegment): OutsideWall | null {
    const nx = segment.isHorizontal ? 0 : 1;
    const nz = segment.isHorizontal ? 1 : 0;
    const isAhead = this.isIndoor(segment.x + nx * 0.4, segment.z + nz * 0.4);
    const isBehind = this.isIndoor(segment.x - nx * 0.4, segment.z - nz * 0.4);
    if (isAhead && isBehind) return null;
    const sign = isAhead ? 1 : -1;
    return { x: segment.x, z: segment.z, length: segment.length, nx: nx * sign, nz: nz * sign };
  }
}

export function findZones(plan: OfficePlan, furniture: readonly PlacedFurniture[]): ThemedZone[] {
  const zones: ThemedZone[] = [];
  const areas = [plan.hall, ...plan.rooms.filter((room) => !room.isJanitor).map((room) => room.quad)];
  for (const area of areas) {
    const items = furniture.flatMap((item) => {
      const theme = THEME_OF[item.kind];
      const x = item.x * WORLD_SCALE;
      const z = item.y * WORLD_SCALE;
      return theme && inQuad(area, x, z) ? [{ theme, x, z }] : [];
    });
    const margin = area === plan.hall ? 0.72 : 0.42;
    const pending = [...items];
    const found: ThemedZone[] = [];
    while (pending.length > 0) {
      const group = [pending.shift()!];
      for (let i = 0; i < group.length; i += 1) {
        const near = pending.filter((p) => p.theme === group[i]!.theme && Math.hypot(p.x - group[i]!.x, p.z - group[i]!.z) < 5);
        for (const item of near) {
          group.push(item);
          pending.splice(pending.indexOf(item), 1);
        }
      }
      const grow = (values: readonly number[], low: number, high: number): readonly [number, number] => {
        const min = Math.min(...values) - 1.15;
        const max = Math.max(...values) + 1.15;
        const spare = Math.max(0, 3.4 - (max - min)) / 2;
        const clampedLow = Math.max(low, min - spare);
        const clampedHigh = Math.min(high, max + spare);
        return [Math.min(clampedLow, high - 2.4), Math.max(clampedHigh, low + 2.4)];
      };
      const [x0, x1] = grow(group.map((g) => g.x), area.x0 + margin, area.x1 - margin);
      const [z0, z1] = grow(group.map((g) => g.z), area.z0 + margin, area.z1 - margin);
      found.push({ theme: group[0]!.theme, quad: { x0, x1, z0, z1 } });
    }
    found.sort((a, b) => (b.quad.x1 - b.quad.x0) * (b.quad.z1 - b.quad.z0) - (a.quad.x1 - a.quad.x0) * (a.quad.z1 - a.quad.z0));
    for (const zone of found) if (!zones.some((other) => overlaps(other.quad, zone.quad))) zones.push(zone);
  }
  return zones;
}

export function layOfficeFloor(plan: OfficePlan, zones: readonly ThemedZone[]): PackedSurface {
  const surfaces = new SurfaceBuilder(FLOOR_ORDER);
  const { hall } = plan;
  surfaces.rect(hall, 0.004, "tile", 0xe0dcd3);
  for (const passage of plan.passages) surfaces.rect(passage, 0.004, "flat", THEME.stone);
  for (const room of plan.rooms) {
    const { quad, isNorth } = room;
    surfaces.rect(quad, 0.005, "oak", room.isJanitor ? 0xc9ab84 : THEME.oak);
    surfaces.rect({ x0: room.door.x0, x1: room.door.x1, z0: isNorth ? quad.z1 - 0.1 : hall.z1 - 0.1, z1: isNorth ? hall.z0 + 0.1 : quad.z0 + 0.1 }, 0.009, "deck", THEME.walnut);
  }
  for (const { theme, quad } of zones) surfaces.rect(quad, 0.012, ZONE_FLOOR[theme].kind, ZONE_FLOOR[theme].color);
  for (const { quad, isMain } of plan.desks) if (isMain) surfaces.rect(quad, 0.013, "rug", 0x5c6b82);
  const middle = (hall.z0 + hall.z1) / 2;
  const taken = zones.filter((zone) => overlaps(zone.quad, { ...hall, z0: middle - 1.1, z1: middle + 1.1 })).map((zone) => zone.quad);
  taken.sort((a, b) => a.x0 - b.x0);
  let from = hall.x0 + 0.9;
  for (const next of [...taken, { x0: hall.x1 - 0.5, x1: hall.x1 }]) {
    const to = next.x0 - 0.4;
    if (to - from > 3) surfaces.rect({ x0: from, x1: to, z0: middle - 0.95, z1: middle + 0.95 }, 0.012, "rug", 0x55637a);
    from = Math.max(from, next.x1 + 0.4);
  }
  return surfaces.pack();
}

function isClear(discs: readonly Disc[], x: number, z: number, r: number): boolean {
  return discs.every((d) => Math.hypot(d.x - x, d.z - z) > d.r + r);
}

function findBlockers(plan: OfficePlan, furniture: readonly PlacedFurniture[]): Disc[] {
  const janitorCorners = plan.rooms
    .filter((room) => room.isJanitor)
    .flatMap(({ quad }) => [
      { x: quad.x0 + 2.6, z: quad.z0 + 1.9, r: 2.6 },
      { x: quad.x1 - 0.5, z: quad.z0 + 3, r: 1.4 },
      { x: quad.x1 - 1.6, z: quad.z1 - 1, r: 1.2 },
    ]);
  return [
    ...furniture.map((item) => ({ x: item.x * WORLD_SCALE, z: item.y * WORLD_SCALE, r: LONG_FURNITURE.has(item.kind) ? 1.4 : 0.78 })),
    { x: plan.hall.x0 + 2, z: plan.hall.z0 + 1.6, r: 2.5 },
    ...janitorCorners,
  ];
}

function findMirrorSpot({ hall, rooms }: OfficePlan, taken: readonly Disc[]): { readonly x: number; readonly z: number; readonly rotY: number } | undefined {
  const spots = [1, -1].flatMap((facing) => {
    const x = facing > 0 ? hall.x0 + MIRROR.inset : hall.x1 - MIRROR.inset;
    const count = Math.floor((hall.z1 - hall.z0 - 2 * MIRROR.room) / RUN_STEP);
    return Array.from({ length: count }, (_, i) => ({ x, z: hall.z0 + MIRROR.room + i * RUN_STEP, rotY: (facing * Math.PI) / 2 }));
  });
  return spots.find(({ x, z }) => isClear(taken, x, z, MIRROR.room) && rooms.every((room) => !inQuad(room.door, x, z, MIRROR.room)));
}

export function furnishOffice(plan: OfficePlan, zones: readonly ThemedZone[], furniture: readonly PlacedFurniture[]): { readonly placements: Placement[]; readonly glows: Glow[] } {
  const placements: Placement[] = [];
  const glows: Glow[] = [];
  const taken = findBlockers(plan, furniture);
  const rnd = seeded(41);
  const put = (asset: string, x: number, y: number, z: number, rotY: number, scale: Placement["scale"] = 1, extra: Partial<Placement> = {}) => {
    const placement = { asset, x, y, z, rotY, scale, ...extra };
    placements.push(placement);
    return placement;
  };
  const cursor = { tall: { set: 0, item: 0 }, low: { set: 0, item: 0 } };

  const spot = findMirrorSpot(plan, taken);
  if (spot) {
    taken.push({ x: spot.x, z: spot.z, r: MIRROR.room });
    put("mirror", spot.x, 0.012, spot.z, spot.rotY);
  }

  const { booth } = plan;
  for (const [asset, scale] of [["vakhter_booth", 1 / FINE], ["vakhter_desk", 1]] as const) put(asset, (booth.x0 + booth.x1) / 2, 0, (booth.z0 + booth.z1) / 2, 0, scale);

  const areas = [{ quad: plan.hall, isHall: true, isNorth: false }, ...plan.rooms.map(({ quad, isNorth }) => ({ quad, isHall: false, isNorth }))];
  for (const { quad: area, isHall, isNorth } of areas) {
    const walls = [
      { length: area.x1 - area.x0, at: (t: number) => ({ x: area.x0 + t, z: area.z0 }), nx: 0, nz: 1 },
      { length: area.z1 - area.z0, at: (t: number) => ({ x: area.x0, z: area.z0 + t }), nx: 1, nz: 0 },
      { length: area.x1 - area.x0, at: (t: number) => ({ x: area.x0 + t, z: area.z1 }), nx: 0, nz: -1 },
      { length: area.z1 - area.z0, at: (t: number) => ({ x: area.x1, z: area.z0 + t }), nx: -1, nz: 0 },
    ];
    for (const wall of walls) {
      const isDoorWall = isHall || wall.nz === (isNorth ? -1 : 1);
      const isLow = isDoorWall || wall.nx + wall.nz < 0;
      const sets = isLow ? LOW_VIGNETTES : VIGNETTES;
      const state = isLow ? cursor.low : cursor.tall;
      if (isHall && wall.nx !== 0) continue;
      let t = 0.75;
      while (t < wall.length - 0.7) {
        const set = sets[state.set % sets.length]!;
        const item = set[state.item]!;
        const edge = wall.at(t);
        const x = edge.x + wall.nx * item.inset;
        const z = edge.z + wall.nz * item.inset;
        const isBlocked =
          plan.rooms.some((room) => inQuad(room.door, x, z, 0.8 + item.r)) ||
          plan.desks.some((desk) => inQuad(desk.quad, x, z, item.r * 0.6)) ||
          !isClear(taken, x, z, item.r);
        if (isBlocked) {
          t += 0.3;
          continue;
        }
        taken.push({ x, z, r: item.r });
        const placed = put(item.asset, x, 0.012, z, Math.atan2(wall.nx, wall.nz) + (rnd() - 0.5) * 0.14);
        if (item.asset === "floor_lamp") glows.push({ x, z, radius: 3.4, color: 0xffb060, strength: 0.7, clip: area, from: placed });
        t += item.r * 1.2;
        state.item += 1;
        if (state.item === set.length) {
          state.item = 0;
          state.set += 1;
          t += isLow ? 5 + rnd() * 3 : 2.8 + rnd() * 2;
        }
      }
    }
  }

  const { hall } = plan;
  const middle = (hall.z0 + hall.z1) / 2;
  for (const room of plan.rooms) {
    const x = (room.door.x0 + room.door.x1) / 2;
    const z = room.isNorth ? (room.quad.z1 + hall.z0) / 2 : (room.quad.z0 + hall.z1) / 2;
    glows.push({ x, z, radius: 3.4, color: 0xffb765, strength: 0.75 });
    const w = room.quad.x1 - room.quad.x0;
    const d = room.quad.z1 - room.quad.z0;
    const reach = Math.max(w, d) * 0.72;
    if (room.isAwake) glows.push({ x: room.quad.x0 + w / 2, z: room.quad.z0 + d / 2, radius: reach, color: 0xffc27a, strength: 0.62, clip: room.quad });
  }
  const lamps = Math.max(2, Math.round((hall.x1 - hall.x0) / 6));
  for (let i = 0; i < lamps; i += 1) {
    glows.push({ x: hall.x0 + ((i + 0.5) / lamps) * (hall.x1 - hall.x0), z: middle, radius: 6, color: 0xffcb8c, strength: 0.34, clip: hall });
  }
  for (const { theme, quad } of zones) {
    const x = (quad.x0 + quad.x1) / 2;
    const z = (quad.z0 + quad.z1) / 2;
    const color = theme === "arcade" ? 0x8b7bff : theme === "music" ? 0xff7da6 : 0xffb560;
    glows.push({ x, z, radius: Math.max(quad.x1 - quad.x0, quad.z1 - quad.z0) * 0.8, color, strength: 0.34 });
  }
  return { placements, glows };
}
