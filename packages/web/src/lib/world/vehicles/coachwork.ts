import type { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { CHROME_CODE, LACQUER_CODE, mix, PAINT_CODE, type Vec } from "../sculptor.ts";
import { type Arch, type BodyPlan, type Corner, DARK, type End, follow, type Hoop, mirror, PAINTED, RUBBER, spot } from "./bodyPlan.ts";

const WINDOW_TINT: Skin = { color: 0x46617f, code: CHROME_CODE };
const WELL_DEPTH = 0.3;
const PATCH_STEP = 0.035;
const QUARTER = Math.PI / 2;

function round({ square }: Corner, t: number): readonly [number, number] {
  const power = 2 / square;
  return [Math.cos(t * QUARTER) ** power, Math.sin(t * QUARTER) ** power];
}

function between(a: Vec, b: Vec, t: number): Vec {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

function divide(from: number, to: number, step: number): number[] {
  const count = Math.max(1, Math.round(Math.abs(to - from) / step));
  return Array.from({ length: count }, (_, i) => mix(from, to, i / count));
}

type Station = { readonly end: End | null; readonly at: number };

export class Coachwork {
  readonly plan: BodyPlan;
  readonly isFar: boolean;
  readonly #a: Carver;
  readonly #glass: Carver;
  readonly #inside: Vec;

  constructor(a: Carver, glass: Carver, plan: BodyPlan, isFar: boolean) {
    this.#a = a;
    this.#glass = glass;
    this.plan = plan;
    this.isFar = isFar;
    this.#inside = spot(0, 0, follow(plan.deck, 0) * 0.7);
  }

  build(): void {
    this.#panels();
    this.#decks();
    this.#cabin();
    this.#roof();
  }

  flank(ahead: number, up: number, out = 0): Vec {
    return this.#skin({ end: null, at: ahead }, up, out);
  }

  face(end: End, side: number, up: number, out = 0): Vec {
    const { half } = this.#corner(end);
    const [, sideInset] = this.#insets(end, this.#edge(end), up);
    const share = Math.min(1, Math.abs(side) / (half - sideInset + out));
    const { square } = this.plan[end];
    const [x, y, z] = this.#skin({ end, at: Math.asin(share ** (square / 2)) / QUARTER }, up, out);
    return [side < 0 ? -x : x, y, z];
  }

  band(end: End, low: number, high: number, out: number, wrap: number, skin: Skin, span = 1): void {
    const from = this.#corner(end).at;
    const sign = end === "nose" ? -1 : 1;
    const quarter = this.isFar ? [0, 0.5, 0.8, 1] : [0, 0.25, 0.42, 0.56, 0.7, 0.82, 0.92, 1];
    const half: Station[] = quarter.map((at) => ({ end, at: at * span }));
    if (wrap > 0) half.push({ end: null, at: from + sign * wrap });
    const row = (up: number, reach: number) => {
      const left = half.map((station) => this.#skin(station, up, reach));
      return [...left.slice(1).toReversed().map(mirror), ...left];
    };
    const edge = Math.min(out * 0.4, (high - low) * 0.25);
    const rows = [row(low, 0), row(low, out - edge), row(low + edge, out), row(high - edge, out), row(high, out - edge), row(high, 0)];
    this.#a.sheet(rows, this.#inside, () => skin, 60);
    for (const side of [0, rows[0]!.length - 1]) {
      const cap = rows.map((points) => points[side]!);
      this.#a.sheet([cap.slice(0, 3), cap.slice(3).toReversed()], [0, 0, cap[0]![2]], () => skin);
    }
  }

  patch(end: End, sides: readonly [number, number], ups: readonly [number, number], out: number, skin: Skin, steps = 4): void {
    const levels = this.isFar ? 1 : Math.ceil((ups[1] - ups[0]) / PATCH_STEP);
    const rows = Array.from({ length: levels + 1 }, (_, level) =>
      Array.from({ length: steps + 1 }, (__, i) => this.face(end, mix(sides[0], sides[1], i / steps), mix(ups[0], ups[1], level / levels), out)),
    );
    this.#a.sheet(rows, this.#inside, () => skin);
  }

  seam(points: readonly Vec[], radius = 0.0075, skin: Skin = DARK): void {
    if (!this.isFar) this.#a.tube(points, radius, skin.color, 3, { code: skin.code });
  }

  door(ahead: number, low: number): void {
    const high = follow(this.plan.deck, ahead);
    for (const side of [1, -1]) {
      const path = Array.from({ length: 7 }, (_, i) => this.flank(ahead, mix(low, high - 0.005, i / 6), 0.002));
      this.seam(side > 0 ? path : path.map(mirror));
    }
  }

  strip(from: number, to: number, upAt: (ahead: number) => number, radius: number, skin: Skin): void {
    if (this.isFar) return;
    const path = Array.from({ length: 13 }, (_, i) => mix(from, to, i / 12)).map((ahead) => this.flank(ahead, upAt(ahead), radius * 0.5));
    for (const side of [path, path.map(mirror)]) this.#a.tube(side, radius, skin.color, 4, { code: skin.code });
  }

  leaf(half: number, low: number, gap: number): void {
    const { cabin, skinAt } = this.plan;
    const belt = follow(this.plan.deck, 0);
    const u = this.#share(0);
    const [foot, top] = [this.cabinPoint(false, u), this.cabinPoint(true, u)];
    const lower = [low, mix(low, belt, 0.5), belt].map((up) => [this.flank(0, up, gap)[0], up] as const);
    const upper = [cabin.sash[0], cabin.sash[1] - 0.05, cabin.sash[1]].map((v) => [mix(foot[0], top[0], v) + gap, mix(foot[2], top[2], v)] as const);
    const columns = [-half, -half * 0.68, half * 0.68, half];
    const rows = [...lower, ...upper].map(([side, up]) => columns.map((ahead) => spot(ahead, -side, up)));
    const isPane = (row: number, column: number) => row === 3 && column === 1;
    this.#a.sheet(rows, this.#inside, (row, column) => (isPane(row, column) ? WINDOW_TINT : row > 2 ? cabin.pillars : skinAt(row / 3, 0)), 50);
    for (const edge of [0, 3]) this.#a.tube(rows.map((row) => row[edge]!), 0.016, RUBBER.color, 4);
    this.#a.tube(rows[0]!, 0.016, RUBBER.color, 4);
    this.#a.tube(rows.at(-1)!, 0.016, RUBBER.color, 4);
  }

  bonnetSeam(points: readonly (readonly [ahead: number, share: number])[], isMirrored: boolean): void {
    const path = points.map(([ahead, share]) => {
      const [side] = this.flank(ahead, follow(this.plan.deck, ahead));
      return spot(ahead, side * share, this.#deckAt(ahead, share) + 0.003);
    });
    this.seam(path);
    if (isMirrored) this.seam(path.map(mirror));
  }

  cabinPoint(isTop: boolean, u: number): Vec {
    const { foot, top, cant } = this.plan.cabin;
    const hoop = isTop ? top : foot;
    const ahead = mix(hoop.front - hoop.bow.depth, hoop.rear + hoop.stern.depth, u);
    return spot(ahead, mix(hoop.half, hoop.halfRear, u), follow(isTop ? cant : this.plan.deck, ahead));
  }

  screenPoint(t: number, v: number): Vec {
    const { foot, top, cant } = this.plan.cabin;
    const [far, wide] = round(foot.bow, Math.abs(t));
    const at = ({ front, half, bow }: Hoop, upAt: (ahead: number) => number): Vec => {
      const ahead = front - bow.depth * (1 - far);
      return spot(ahead + 0.022, half * wide * Math.sign(t), upAt(ahead));
    };
    return between(at(foot, (ahead) => this.#deckAt(ahead, wide)), at(top, (ahead) => follow(cant, ahead)), v);
  }

  #share(ahead: number): number {
    const { front, rear, bow, stern } = this.plan.cabin.foot;
    return (front - bow.depth - ahead) / (front - bow.depth - rear - stern.depth);
  }

  #opens(ahead: number, side: number): boolean {
    const { doorways } = this.plan;
    return !this.isFar && doorways !== undefined && side === doorways.side && doorways.at.some((at) => Math.abs(ahead - at) < doorways.half);
  }

  #doorEdges(): number[] {
    const { doorways } = this.plan;
    return doorways && !this.isFar ? doorways.at.flatMap((at) => [at + doorways.half, at - doorways.half]) : [];
  }

  #corner(end: End): { readonly at: number; readonly half: number } {
    const { length, nose, tail } = this.plan;
    const at = end === "nose" ? length / 2 - nose.depth : -length / 2 + tail.depth;
    return { at, half: this.#half(at) };
  }

  #edge(end: End): number {
    return ((end === "nose" ? 1 : -1) * this.plan.length) / 2;
  }

  #half(ahead: number): number {
    return this.plan.half * follow(this.plan.waist, ahead);
  }

  #insets(end: End | null, ahead: number, up: number): readonly [number, number] {
    const { rails, sill, deck } = this.plan;
    const low = follow(sill, ahead);
    const share = Math.max(0, Math.min(1, (up - low) / (follow(deck, ahead) - low)));
    const next = Math.max(1, rails.findIndex(({ at }) => at >= share));
    const [a, b] = [rails[next - 1]!, rails[next]!];
    const t = (share - a.at) / (b.at - a.at);
    return [end === null ? 0 : mix(a[end === "nose" ? "front" : "rear"], b[end === "nose" ? "front" : "rear"], t), mix(a.side, b.side, t)];
  }

  #ahead({ end, at }: Station): number {
    if (end === null) return at;
    const corner = this.#corner(end);
    return corner.at + (this.#edge(end) - corner.at) * round(this.plan[end], at)[0];
  }

  #skin(station: Station, up: number, out: number): Vec {
    const { end, at } = station;
    const ahead = this.#ahead(station);
    const [endInset, sideInset] = this.#insets(end, ahead, up);
    if (end === null) return spot(at, this.#half(at) - sideInset + out, up);
    const corner = this.#corner(end);
    const [far, wide] = round(this.plan[end], at);
    const reach = this.plan[end].depth - endInset + out;
    return spot(corner.at + Math.sign(this.#edge(end)) * reach * far, (corner.half - sideInset + out) * wide, up);
  }

  #archAt(ahead: number): number {
    const lift = this.plan.arches.map(({ at, radius, up, skirt }) => (Math.abs(ahead - at) <= radius ? Math.min(skirt, up + Math.sqrt(Math.max(0, radius ** 2 - (ahead - at) ** 2))) : 0));
    return Math.max(follow(this.plan.sill, ahead), ...lift);
  }

  #stations(): Station[] {
    const { arches, cabin, nose, tail } = this.plan;
    const [front, rear] = [this.#corner("nose").at, this.#corner("tail").at];
    const bends = this.isFar ? 4 : 10;
    const cuts = arches.flatMap(({ at, radius }) => [at + radius + 0.004, ...Array.from({ length: bends + 1 }, (_, i) => at + radius * Math.cos((i / bends) * Math.PI)), at - radius - 0.004]);
    cuts.push(...this.#doorEdges(), cabin.foot.front - cabin.foot.bow.depth, cabin.foot.rear + cabin.foot.stern.depth, front, rear);
    const isClear = (ahead: number) => arches.every(({ at, radius }) => Math.abs(ahead - at) > radius + 0.03);
    const fill = divide(front, rear, this.isFar ? 0.9 : 0.16).filter((ahead) => isClear(ahead) && cuts.every((cut) => Math.abs(cut - ahead) > 0.045));
    const along = [...cuts, ...fill].filter((ahead) => ahead <= front && ahead >= rear).sort((a, b) => b - a);
    const quarter = ({ square }: Corner) => (this.isFar ? [0, 0.6] : square > 3 ? [0, 0.2, 0.36, 0.5, 0.64, 0.78, 0.9] : [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.85]);
    return [
      ...quarter(nose).map((at): Station => ({ end: "nose", at })),
      ...along.map((at): Station => ({ end: null, at })),
      ...quarter(tail).toReversed().map((at): Station => ({ end: "tail", at })),
    ];
  }

  #panels(): void {
    const { rails, deck, arches, skinAt } = this.plan;
    const stations = this.#stations();
    const used = this.isFar ? rails.filter((_, i) => i % 2 === 0 || i === rails.length - 1) : rails;
    const rows = used.map((rail) => {
      const half = stations.map((station) => {
        const ahead = this.#ahead(station);
        const up = mix(follow(this.plan.sill, ahead), follow(deck, ahead), rail.at);
        return this.#skin(station, station.end === null ? Math.max(up, this.#archAt(ahead)) : up, 0);
      });
      return [...half, ...half.slice(0, -1).toReversed().map(mirror)];
    });
    const middles = stations.slice(1).map((station, i) => (this.#ahead(station) + this.#ahead(stations[i]!)) / 2);
    this.#a.sheet(rows, this.#inside, (row, column) => {
      const isLeft = column < middles.length;
      const ahead = middles[isLeft ? column : middles.length * 2 - 1 - column]!;
      return this.#opens(ahead, isLeft ? 1 : -1) ? null : skinAt(used[row]!.at, ahead);
    }, 50);
    for (const arch of arches) this.#well(arch);
    const reach = this.plan.length / 2 - 0.2;
    const floor = follow(this.plan.sill, 0) + 0.05;
    this.#a.box([(this.plan.half - WELL_DEPTH) * 2, reach * 2, 0.05], [0, 0, floor], DARK.color);
    const [first, last] = [Math.max(...arches.map(({ at, radius }) => at - radius).filter((at) => at > -0.1)), Math.min(...arches.map(({ at, radius }) => at + radius).filter((at) => at < 0.1))];
    this.#a.box([(this.plan.half - 0.04) * 2, first - last, 0.05], spot((first + last) / 2, 0, floor), DARK.color);
  }

  #well({ at, radius, up }: Arch): void {
    const bends = this.isFar ? 4 : 10;
    const edge = Array.from({ length: bends + 1 }, (_, i) => at + radius * Math.cos((i / bends) * Math.PI)).map((ahead) => this.flank(ahead, this.#archAt(ahead)));
    const deep = edge.map(([side, y, z]): Vec => [side - WELL_DEPTH, y, z]);
    const base = deep.map(([side, y]): Vec => [side, y, up - 0.05]);
    for (const flip of [(p: Vec) => p, mirror]) {
      this.#a.sheet([edge.map(flip), deep.map(flip), base.map(flip)], flip(spot(at, this.plan.half, up)), () => DARK, 60);
      if (!this.isFar) this.#a.tube(edge.map(flip), 0.014, PAINTED.color, 4, { code: PAINT_CODE });
    }
  }

  #deckAt(ahead: number, share: number): number {
    return follow(this.plan.deck, ahead) + this.plan.crown * (1 - share * share);
  }

  #decks(): void {
    const { cabin, deck, skinAt } = this.plan;
    const cowl = cabin.foot.front - cabin.foot.bow.depth;
    const boot = cabin.foot.rear + cabin.foot.stern.depth;
    const stations = this.#stations();
    const shares = this.isFar ? [1, 0, -1] : [1, 0.86, 0.6, 0.3, 0, -0.3, -0.6, -0.86, -1];
    const sheetOver = (isOver: (ahead: number) => boolean) => {
      const row = stations.filter((station) => isOver(this.#ahead(station)));
      if (row.length < 2) return;
      const rows = row.map((station) => {
        const ahead = this.#ahead(station);
        const [side, y] = this.#skin(station, follow(deck, ahead), 0);
        return shares.map((share): Vec => [side * share, y, this.#deckAt(ahead, share)]);
      });
      this.#a.sheet(rows, this.#inside, (index) => skinAt(1, this.#ahead(row[index]!)), 50);
    };
    sheetOver((ahead) => ahead >= cowl - 1e-4);
    sheetOver((ahead) => ahead <= boot + 1e-4);
    const open = stations.filter((station) => this.#ahead(station) <= cowl + 1e-4 && this.#ahead(station) >= boot - 1e-4);
    for (const [side, flip] of [[1, (p: Vec) => p], [-1, mirror]] as const) {
      const outer = open.map(({ at }) => flip(this.flank(at, follow(deck, at))));
      const inner = open.map(({ at }) => flip(spot(at, mix(cabin.foot.half, cabin.foot.halfRear, (cowl - at) / (cowl - boot)) - 0.03, follow(deck, at) + 0.006)));
      this.#a.sheet([outer, inner], this.#inside, (_, column) => (this.#opens((open[column]!.at + open[column + 1]!.at) / 2, side) ? null : skinAt(1, open[column]!.at)), 50);
    }
  }

  #hoop(isTop: boolean, stations: readonly Station[]): Vec[] {
    const { foot, top, cant } = this.plan.cabin;
    const hoop = isTop ? top : foot;
    const half = stations.map(({ end, at }) => {
      if (end === null) return this.cabinPoint(isTop, at);
      const [far, wide] = round(end === "nose" ? hoop.bow : hoop.stern, at);
      const ahead = end === "nose" ? hoop.front - hoop.bow.depth * (1 - far) : hoop.rear + hoop.stern.depth * (1 - far);
      return spot(ahead, (end === "nose" ? hoop.half : hoop.halfRear) * wide, isTop ? follow(cant, ahead) : this.#deckAt(ahead, Math.min(1, wide)) - 0.004);
    });
    return [...half, ...half.slice(0, -1).toReversed().map(mirror)];
  }

  #cabin(): void {
    const { bulge, sash, windscreen, backlight, windows, pillars, isLit } = this.plan.cabin;
    const quarter = (edge: number) => (this.isFar ? [0, edge] : [0, edge * 0.45, edge * 0.8, edge, mix(edge, 1, 0.5)]);
    const cuts = [...new Set([0, ...windows.flat(), ...this.#doorEdges().map((ahead) => this.#share(ahead)), 1])].sort((a, b) => a - b);
    const stations: Station[] = [
      ...quarter(windscreen).map((at): Station => ({ end: "nose", at })),
      ...cuts.map((at): Station => ({ end: null, at })),
      ...quarter(backlight).toReversed().map((at): Station => ({ end: "tail", at })),
    ];
    const [low, high] = [this.#hoop(false, stations), this.#hoop(true, stations)];
    const count = low.length;
    const at = (column: number, v: number): Vec => {
      const index = Math.floor(column);
      const [i, j] = [((index % count) + count) % count, (((index + 1) % count) + count) % count];
      const [x, y, z] = between(between(low[i]!, low[j]!, column - index), between(high[i]!, high[j]!, column - index), v);
      const reach = Math.hypot(x, y) || 1;
      const swell = 1 + (bulge * 4 * v * (1 - v)) / reach;
      return [x * swell, y * swell, z];
    };
    const isScreen = (station: Station, next: Station) => {
      if (station.end === "nose" && next.end === "nose") return next.at <= windscreen;
      if (station.end === "tail" && next.end === "tail") return station.at <= backlight;
      return windows.some(([from, to]) => station.end === null && next.end === null && station.at >= from && next.at <= to);
    };
    const sideOf = (column: number) => {
      const half = stations.length - 1;
      const i = column < half ? column : half * 2 - 1 - column;
      return { side: column < half ? 1 : -1, from: stations[i]!, to: stations[i + 1]! };
    };
    const isDoorway = (column: number) => {
      const { side, from, to } = sideOf(column);
      return from.end === null && to.end === null && this.#opens(-this.cabinPoint(false, (from.at + to.at) / 2)[1], side);
    };
    const isGlazed = (column: number) => {
      const { from, to } = sideOf(column);
      return isScreen(from, to) && !isDoorway(column);
    };
    const levels = this.isFar ? [0, sash[0], sash[1], 1] : [0, sash[0], (sash[0] + sash[1]) / 2, sash[1], 1];
    const rows = levels.map((v) => low.map((_, column) => at(column, v)));
    const isPane = (row: number, column: number) => row > 0 && row < levels.length - 2 && isGlazed(column);
    this.#a.sheet(rows, this.#inside, (row, column) => (isPane(row, column) ? (this.isFar ? WINDOW_TINT : null) : row < levels.length - 2 && isDoorway(column) ? null : pillars), 50);
    if (this.isFar) return;
    this.#glass.sheet(rows.map((row) => row.map(([x, y, z]): Vec => [x * 0.992, y * 0.996, z])), this.#inside, (row, column) => (isPane(row, column) ? { color: 0xffffff, code: isLit ? LACQUER_CODE : CHROME_CODE } : null), 60);
    let start: number | null = null;
    const first = Array.from({ length: count - 1 }, (_, i) => i).find((i) => !isGlazed(i))!;
    for (let k = 0; k < count; k += 1) {
      const column = (first + k) % (count - 1);
      if (isGlazed(column)) start ??= first + k;
      else if (start !== null) {
        this.#frame((c, v) => at(((c % (count - 1)) + count - 1) % (count - 1), v), start, first + k, sash);
        start = null;
      }
    }
  }

  #frame(at: (column: number, v: number) => Vec, from: number, to: number, [low, high]: readonly [number, number]): void {
    const { pillars } = this.plan.cabin;
    const width = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const cut = 0.055;
    const inset = (column: number, toward: number, v: number) => Math.min(0.45, cut / width(at(column, v), at(column + toward, v))) * toward;
    const rise = (column: number, v: number) => Math.min(0.3, (cut * (high - low)) / width(at(column, low), at(column, high))) * (v === low ? 1 : -1);
    const corner = (column: number, toward: number, v: number): Vec[] => {
      const [du, dv] = [inset(column, toward, v), rise(column, v)];
      return [at(column + du, v), at(column + du * 0.3, v + dv * 0.3), at(column, v + dv)];
    };
    const corners = [corner(from, 1, low), corner(to, -1, low), corner(to, -1, high), corner(from, 1, high)];
    const tips = [at(from, low), at(to, low), at(to, high), at(from, high)];
    corners.forEach(([a, b, c], i) => this.#a.sheet([[a!, b!, c!], [tips[i]!, tips[i]!, tips[i]!]], this.#inside, () => pillars));
    const middle = (low + high) / 2;
    const along = Array.from({ length: Math.max(0, Math.ceil(to) - Math.floor(from) - 1) }, (_, i) => Math.floor(from) + 1 + i);
    const path = [
      at(from, middle),
      ...corners[0]!.toReversed(),
      ...along.map((column) => at(column, low)),
      ...corners[1]!,
      at(to, middle),
      ...corners[2]!.toReversed(),
      ...along.toReversed().map((column) => at(column, high)),
      ...corners[3]!,
    ];
    this.#a.tube(path, 0.0135, RUBBER.color, 4, { isClosed: true });
  }

  #roof(): void {
    const { top, cant, crown, roof, windscreen, backlight, windows } = this.plan.cabin;
    const stations: Station[] = [
      ...(this.isFar ? [0, windscreen] : [0, windscreen * 0.45, windscreen * 0.8, windscreen, mix(windscreen, 1, 0.5)]).map((at): Station => ({ end: "nose", at })),
      ...[...new Set([0, ...windows.flat(), 1])].map((at): Station => ({ end: null, at })),
      ...(this.isFar ? [0, backlight] : [0, backlight * 0.45, backlight * 0.8, backlight, mix(backlight, 1, 0.5)]).toReversed().map((at): Station => ({ end: "tail", at })),
    ];
    const rim = this.#hoop(true, stations);
    const middle = -(top.front + top.rear) / 2;
    const rises = this.isFar ? [[1, 0], [0.8, 0.75], [0.02, 1]] : [[1, 0], [0.985, 0.2], [0.94, 0.45], [0.82, 0.74], [0.55, 0.94], [0.02, 1]];
    const rows = rises.map(([share, rise]) =>
      rim.map(([x, y]): Vec => {
        const back = middle + (y - middle) * share!;
        return [x * share!, back, follow(cant, -back) + crown * rise!];
      }),
    );
    this.#a.sheet(rows, this.#inside, () => roof, 60);
    if (!this.isFar) this.#a.tube(rim.slice(0, -1).map(([x, y, z]): Vec => [x * 1.008, y * 1.004, z + 0.004]), 0.012, roof.color, 4, { isClosed: true, code: roof.code });
  }
}
