import type { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { CHROME_CODE, LACQUER_CODE, mix, PAINT_CODE, type Vec } from "../sculptor.ts";
import { type Arch, type BodyPlan, type Corner, DARK, type End, follow, type Hoop, mirror, PAINTED, RUBBER, spot } from "./bodyPlan.ts";

export const WELL_DEPTH = 0.3;
export const PASSAGE = 0.2;
const PATCH_STEP = 0.035;
const QUARTER = Math.PI / 2;

export function round({ square }: Corner, t: number): readonly [number, number] {
  const power = 2 / square;
  return [Math.cos(t * QUARTER) ** power, Math.sin(t * QUARTER) ** power];
}

export function between(a: Vec, b: Vec, t: number): Vec {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

function divide(from: number, to: number, step: number): number[] {
  const count = Math.max(1, Math.round(Math.abs(to - from) / step));
  return Array.from({ length: count }, (_, i) => mix(from, to, i / count));
}

interface Station {
  readonly end: End | null;
  readonly at: number;
  readonly ahead: number;
  readonly half: number;
  readonly low: number;
  readonly high: number;
  readonly far: number;
  readonly wide: number;
}

interface BodyEnd {
  readonly at: number;
  readonly half: number;
  readonly edge: Station;
}

export class Coachwork {
  readonly plan: BodyPlan;
  readonly isFar: boolean;
  readonly #a: Carver;
  readonly inside: Vec;
  readonly #ends: Readonly<Record<End, BodyEnd>>;
  readonly #body: readonly Station[];

  constructor(a: Carver, plan: BodyPlan, isFar: boolean) {
    this.#a = a;
    this.plan = plan;
    this.isFar = isFar;
    this.inside = spot(0, 0, follow(plan.deck, 0) * 0.7);
    this.#ends = { nose: this.#endAt(plan.length / 2, plan.nose), tail: this.#endAt(-plan.length / 2, plan.tail) };
    this.#body = this.#stations();
  }

  build(): void {
    this.#a.mirrored(() => {
      this.#panels();
      this.#decks();
    });
  }

  flank(ahead: number, up: number, out = 0): Vec {
    return this.#skin(this.#alongside(ahead), up, out);
  }

  face(end: End, side: number, up: number, out = 0): Vec {
    const { half, edge } = this.#ends[end];
    const share = Math.min(1, Math.abs(side) / (half - this.#inset("side", edge, up) + out));
    const { square } = this.plan[end];
    const [x, y, z] = this.#skin(this.#around(end, Math.asin(share ** (square / 2)) / QUARTER), up, out);
    return [side < 0 ? -x : x, y, z];
  }

  band(end: End, low: number, high: number, out: number, wrap: number, skin: Skin, span = 1): void {
    const from = this.#ends[end].at;
    const sign = end === "nose" ? -1 : 1;
    const quarter = this.isFar ? [0, 0.5, 0.8, 1] : [0, 0.25, 0.42, 0.56, 0.7, 0.82, 0.92, 1];
    const half: Station[] = quarter.map((at) => this.#around(end, at * span));
    if (wrap > 0) half.push(this.#alongside(from + sign * wrap));
    const row = (up: number, reach: number) => {
      const left = half.map((station) => this.#skin(station, up, reach));
      return [...left.slice(1).toReversed().map(mirror), ...left];
    };
    const edge = Math.min(out * 0.4, (high - low) * 0.25);
    const rows = [row(low, 0), row(low, out - edge), row(low + edge, out), row(high - edge, out), row(high, out - edge), row(high, 0)];
    const cap = rows.map((points) => points.at(-1)!);
    this.#a.mirrored(() => {
      this.#a.sheet(rows, this.inside, () => skin, 60);
      this.#a.sheet([cap.slice(0, 3), cap.slice(3).toReversed()], [0, 0, cap[0]![2]], () => skin);
    });
  }

  patch(end: End, sides: readonly [number, number], ups: readonly [number, number], out: number, skin: Skin, steps = 4): void {
    const levels = this.isFar ? 1 : Math.ceil((ups[1] - ups[0]) / PATCH_STEP);
    const rows = Array.from({ length: levels + 1 }, (_, level) =>
      Array.from({ length: steps + 1 }, (__, i) => this.face(end, mix(sides[0], sides[1], i / steps), mix(ups[0], ups[1], level / levels), out)),
    );
    this.#a.mirrored(() => this.#a.sheet(rows, this.inside, () => skin));
  }

  seam(points: readonly Vec[], radius = 0.0075, skin: Skin = DARK): void {
    if (!this.isFar) this.#a.tube(points, radius, skin.color, 3, { code: skin.code });
  }

  door(ahead: number, low: number): void {
    const station = this.#alongside(ahead);
    const high = station.high - 0.005;
    const bends = this.plan.rails.map(({ at }) => mix(station.low, station.high, at)).filter((up) => up > low + 0.01 && up < high - 0.01);
    this.#a.mirrored(() => this.seam([low, ...bends, high].map((up) => this.#skin(station, up, 0.003))));
  }

  strip(from: number, to: number, upAt: (ahead: number) => number, radius: number, skin: Skin, bends = 8): void {
    if (this.isFar) return;
    const path = Array.from({ length: bends + 1 }, (_, i) => mix(from, to, i / bends)).map((ahead) => this.flank(ahead, upAt(ahead), radius * 0.5));
    this.#a.mirrored(() => this.#a.tube(path, radius, skin.color, 4, { code: skin.code }));
  }

  bonnetSeam(points: readonly (readonly [ahead: number, share: number])[]): void {
    const path = points.map(([ahead, share]) => {
      const [side] = this.flank(ahead, follow(this.plan.deck, ahead));
      return spot(ahead, side * share, this.deckAt(ahead, share) + 0.003);
    });
    this.#a.mirrored(() => this.seam(path));
  }

  cabinPoint(isTop: boolean, u: number): Vec {
    const { foot, top, cant } = this.plan.cabin;
    const hoop = isTop ? top : foot;
    const ahead = mix(hoop.front - hoop.bow.depth, hoop.rear + hoop.stern.depth, u);
    return spot(ahead, mix(hoop.half, hoop.halfRear, u), follow(isTop ? cant : this.plan.deck, ahead));
  }

  rimAt(ahead: number): Vec {
    const { half, halfRear } = this.plan.cabin.foot;
    return spot(ahead, mix(half, halfRear, this.share(ahead)) - 0.03, follow(this.plan.deck, ahead) + 0.006);
  }

  screenPoint(t: number, v: number): Vec {
    const { foot, top, cant } = this.plan.cabin;
    const [far, wide] = round(foot.bow, Math.abs(t));
    const at = ({ front, half, bow }: Hoop, upAt: (ahead: number) => number): Vec => {
      const ahead = front - bow.depth * (1 - far);
      return spot(ahead + 0.022, half * wide * Math.sign(t), upAt(ahead));
    };
    return between(at(foot, (ahead) => this.deckAt(ahead, wide)), at(top, (ahead) => follow(cant, ahead)), v);
  }

  share(ahead: number): number {
    const { front, rear, bow, stern } = this.plan.cabin.foot;
    return (front - bow.depth - ahead) / (front - bow.depth - rear - stern.depth);
  }

  opens(ahead: number): boolean {
    const { doorways } = this.plan;
    return !this.isFar && doorways !== undefined && doorways.at.some((at) => Math.abs(ahead - at) < doorways.half);
  }

  leadsThrough(...stations: readonly Pick<Station, "end" | "at">[]): boolean {
    return !this.isFar && this.plan.isCoupled === true && stations.every(({ end, at }) => end === "tail" && at <= PASSAGE);
  }

  doorEdges(): number[] {
    const { doorways } = this.plan;
    return doorways && !this.isFar ? doorways.at.flatMap((at) => [at + doorways.half, at - doorways.half]) : [];
  }

  #endAt(edge: number, { depth }: Corner): BodyEnd {
    const at = edge - Math.sign(edge) * depth;
    return { at, half: this.#half(at), edge: this.#alongside(edge) };
  }

  #half(ahead: number): number {
    return this.plan.half * follow(this.plan.waist, ahead);
  }

  #alongside(ahead: number): Station {
    return { end: null, at: ahead, ahead, half: this.#half(ahead), low: follow(this.plan.sill, ahead), high: follow(this.plan.deck, ahead), far: 0, wide: 1 };
  }

  #around(end: End, at: number): Station {
    const { at: corner, half, edge } = this.#ends[end];
    const [far, wide] = round(this.plan[end], at);
    const ahead = corner + (edge.ahead - corner) * far;
    return { end, at, ahead, half, low: follow(this.plan.sill, ahead), high: follow(this.plan.deck, ahead), far, wide };
  }

  #inset(face: "side" | "front" | "rear", { low, high }: Station, up: number): number {
    const { rails } = this.plan;
    const share = Math.max(0, Math.min(1, (up - low) / (high - low)));
    let next = 1;
    while (rails[next]!.at < share) next += 1;
    const from = rails[next - 1]!;
    const to = rails[next]!;
    return mix(from[face], to[face], (share - from.at) / (to.at - from.at));
  }

  #skin(station: Station, up: number, out: number): Vec {
    const { end, half, far, wide } = station;
    const side = half - this.#inset("side", station, up) + out;
    if (end === null) return spot(station.ahead, side, up);
    const isNose = end === "nose";
    const reach = this.plan[end].depth - this.#inset(isNose ? "front" : "rear", station, up) + out;
    return spot(this.#ends[end].at + (isNose ? reach : -reach) * far, side * wide, up);
  }

  #archAt(ahead: number): number {
    const lift = this.plan.arches.map(({ at, radius, up, skirt }) => (Math.abs(ahead - at) <= radius ? Math.min(skirt, up + Math.sqrt(Math.max(0, radius ** 2 - (ahead - at) ** 2))) : 0));
    return Math.max(follow(this.plan.sill, ahead), ...lift);
  }

  #stations(): Station[] {
    const { arches, cabin, nose, tail } = this.plan;
    const [front, rear] = [this.#ends.nose.at, this.#ends.tail.at];
    const bends = this.isFar ? 4 : 8;
    const cuts = arches.flatMap(({ at, radius }) => [at + radius + 0.004, ...Array.from({ length: bends + 1 }, (_, i) => at + radius * Math.cos((i / bends) * Math.PI)), at - radius - 0.004]);
    cuts.push(...this.doorEdges(), cabin.foot.front - cabin.foot.bow.depth, cabin.foot.rear + cabin.foot.stern.depth, front, rear);
    const isClear = (ahead: number) => arches.every(({ at, radius }) => Math.abs(ahead - at) > radius + 0.03);
    const fill = divide(front, rear, this.isFar ? 0.9 : 0.18).filter((ahead) => isClear(ahead) && cuts.every((cut) => Math.abs(cut - ahead) > 0.045));
    const along = [...cuts, ...fill].filter((ahead) => ahead <= front && ahead >= rear).sort((a, b) => b - a);
    const quarter = ({ square }: Corner) => (this.isFar ? [0, 0.6] : square > 3 ? [0, 0.2, 0.36, 0.5, 0.64, 0.78, 0.9] : [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.85]);
    return [
      ...quarter(nose).map((at) => this.#around("nose", at)),
      ...along.map((ahead) => this.#alongside(ahead)),
      ...quarter(tail).toReversed().map((at) => this.#around("tail", at)),
    ];
  }

  #panels(): void {
    const { rails, arches, skinAt } = this.plan;
    const stations = this.#body;
    const floors = stations.map(({ end, ahead }) => (end === null ? this.#archAt(ahead) : -Infinity));
    const used = this.isFar ? rails.filter((_, i) => i % 2 === 0 || i === rails.length - 1) : rails;
    const rows = used.map((rail) => {
      const half = stations.map((station, i) => this.#skin(station, Math.max(mix(station.low, station.high, rail.at), floors[i]!), 0));
      return [...half, ...half.slice(0, -1).toReversed().map(mirror)];
    });
    const middles = stations.slice(1).map((station, i) => (station.ahead + stations[i]!.ahead) / 2);
    const isOpen = stations.slice(1).map((station, i) => this.opens(middles[i]!) || this.leadsThrough(station, stations[i]!));
    this.#a.sheet(rows, this.inside, (row, column) => {
      const panel = column < middles.length ? column : middles.length * 2 - 1 - column;
      return isOpen[panel] ? null : skinAt(used[row]!.at, middles[panel]!);
    }, 50);
    for (const arch of arches) this.#well(arch);
    const reach = this.plan.length / 2 - 0.2;
    const floor = follow(this.plan.sill, 0) + 0.05;
    this.#a.box([(this.plan.half - WELL_DEPTH) * 2, reach * 2, 0.05], [0, 0, floor], DARK.color);
    if (arches.length === 0) return;
    const [first, last] = [Math.max(...arches.map(({ at, radius }) => at - radius).filter((at) => at > -0.1)), Math.min(...arches.map(({ at, radius }) => at + radius).filter((at) => at < 0.1))];
    this.#a.box([(this.plan.half - 0.04) * 2, first - last, 0.05], spot((first + last) / 2, 0, floor), DARK.color);
  }

  #well({ at, radius, up }: Arch): void {
    const bends = this.isFar ? 4 : 8;
    const edge = Array.from({ length: bends + 1 }, (_, i) => at + radius * Math.cos((i / bends) * Math.PI)).map((ahead) => this.flank(ahead, this.#archAt(ahead)));
    const deep = edge.map(([side, y, z]): Vec => [side - WELL_DEPTH, y, z]);
    const base = deep.map(([side, y]): Vec => [side, y, up - 0.05]);
    this.#a.sheet([edge, deep, base], spot(at, this.plan.half, up), () => DARK, 60);
    if (!this.isFar) this.#a.tube(edge, 0.014, PAINTED.color, 4, { code: PAINT_CODE });
  }

  deckAt(ahead: number, share: number): number {
    return follow(this.plan.deck, ahead) + this.plan.crown * (1 - share * share);
  }

  #decks(): void {
    const { cabin, crown, hasFlatDeck, skinAt } = this.plan;
    const cowl = cabin.foot.front - cabin.foot.bow.depth;
    const boot = cabin.foot.rear + cabin.foot.stern.depth;
    const stations = this.#body;
    const shares = this.isFar || hasFlatDeck ? [1, 0, -1] : [1, 0.86, 0.6, 0.3, 0, -0.3, -0.6, -0.86, -1];
    const sheetOver = (isOver: (ahead: number) => boolean) => {
      const row = stations.filter(({ ahead }) => isOver(ahead));
      if (row.length < 2) return;
      const rows = row.map((station) => {
        const [side, y] = this.#skin(station, station.high, 0);
        return shares.map((share): Vec => [side * share, y, station.high + crown * (1 - share * share)]);
      });
      this.#a.sheet(rows, this.inside, (index) => skinAt(1, row[index]!.ahead), 50);
    };
    sheetOver((ahead) => ahead >= cowl - 1e-4);
    if (!this.leadsThrough({ end: "tail", at: 0 })) sheetOver((ahead) => ahead <= boot + 1e-4);
    const open = stations.filter(({ ahead }) => ahead <= cowl + 1e-4 && ahead >= boot - 1e-4);
    const outer = open.map((station) => this.#skin(station, station.high, 0));
    const inner = open.map(({ ahead }) => this.rimAt(ahead));
    this.#a.sheet([outer, inner], this.inside, (_, column) => (this.opens((open[column]!.ahead + open[column + 1]!.ahead) / 2) ? null : skinAt(1, open[column]!.ahead)), 50);
  }
}
