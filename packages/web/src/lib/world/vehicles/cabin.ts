import type { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { CHROME_CODE, LACQUER_CODE, mix, type Vec } from "../sculptor.ts";
import { type Cabin, type End, follow, mirror, RUBBER, spot } from "./bodyPlan.ts";
import { between, type Coachwork, round } from "./coachwork.ts";

export const WINDOW_TINT: Skin = { color: 0x46617f, code: CHROME_CODE };

interface HoopStation {
  readonly end: End | null;
  readonly at: number;
}

export class Greenhouse {
  readonly cabin: Cabin;
  readonly #a: Carver;
  readonly #glass: Carver;
  readonly #body: Coachwork;

  constructor(a: Carver, glass: Carver, body: Coachwork, cabin: Cabin) {
    this.#a = a;
    this.#glass = glass;
    this.#body = body;
    this.cabin = cabin;
  }

  build(): void {
    this.#glass.mirrored(() =>
      this.#a.mirrored(() => {
        this.#walls();
        this.#roof();
      }),
    );
  }

  leaf(half: number, low: number, gap: number): void {
    const { cabin } = this;
    const { skinAt, deck } = this.#body.plan;
    const belt = follow(deck, 0);
    const u = this.#body.share(0);
    const [foot, top] = [this.#body.cabinPoint(false, u), this.#body.cabinPoint(true, u)];
    const lower = [low, mix(low, belt, 0.5), belt].map((up) => [this.#body.flank(0, up, gap)[0], up] as const);
    const upper = [cabin.sash[0], cabin.sash[1] - 0.05, cabin.sash[1]].map((v) => [mix(foot[0], top[0], v) + gap, mix(foot[2], top[2], v)] as const);
    const columns = [-half, -half * 0.68, half * 0.68, half];
    const rows = [...lower, ...upper].map(([side, up]) => columns.map((ahead) => spot(ahead, -side, up)));
    const isPane = (row: number, column: number) => row === 3 && column === 1;
    this.#a.sheet(rows, this.#body.inside, (row, column) => (isPane(row, column) ? WINDOW_TINT : row > 2 ? cabin.pillars : skinAt(row / 3, 0)), 50);
    for (const edge of [0, 3]) this.#a.tube(rows.map((row) => row[edge]!), 0.016, RUBBER.color, 4);
    this.#a.tube(rows[0]!, 0.016, RUBBER.color, 4);
    this.#a.tube(rows.at(-1)!, 0.016, RUBBER.color, 4);
  }

  #hoop(isTop: boolean, stations: readonly HoopStation[]): Vec[] {
    const { foot, top, cant } = this.cabin;
    const hoop = isTop ? top : foot;
    const half = stations.map(({ end, at }) => {
      if (end === null) return this.#body.cabinPoint(isTop, at);
      const [far, wide] = round(end === "nose" ? hoop.bow : hoop.stern, at);
      const ahead = end === "nose" ? hoop.front - hoop.bow.depth * (1 - far) : hoop.rear + hoop.stern.depth * (1 - far);
      return spot(ahead, (end === "nose" ? hoop.half : hoop.halfRear) * wide, isTop ? follow(cant, ahead) : this.#body.deckAt(ahead, Math.min(1, wide)) - 0.004);
    });
    return [...half, ...half.slice(0, -1).toReversed().map(mirror)];
  }

  #walls(): void {
    const { bulge, sash, windscreen, backlight, windows, pillars, isLit } = this.cabin;
    const quarter = (edge: number) => (this.#body.isFar ? [0, edge] : [0, edge * 0.45, edge * 0.8, edge, mix(edge, 1, 0.5)]);
    const cuts = [...new Set([0, ...windows.flat(), ...this.#body.doorEdges().map((ahead) => this.#body.share(ahead)), 1])].sort((a, b) => a - b);
    const stations: HoopStation[] = [
      ...quarter(windscreen).map((at): HoopStation => ({ end: "nose", at })),
      ...cuts.map((at): HoopStation => ({ end: null, at })),
      ...quarter(backlight).toReversed().map((at): HoopStation => ({ end: "tail", at })),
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
    const isScreen = (station: HoopStation, next: HoopStation) => {
      if (station.end === "nose" && next.end === "nose") return next.at <= windscreen;
      if (station.end === "tail" && next.end === "tail") return station.at <= backlight;
      return windows.some(([from, to]) => station.end === null && next.end === null && station.at >= from && next.at <= to);
    };
    const panelOf = (column: number) => {
      const half = stations.length - 1;
      const i = column < half ? column : half * 2 - 1 - column;
      return { from: stations[i]!, to: stations[i + 1]! };
    };
    const isDoorway = (column: number) => {
      const { from, to } = panelOf(column);
      if (this.#body.leadsThrough(from, to)) return true;
      return from.end === null && to.end === null && this.#body.opens(-this.#body.cabinPoint(false, (from.at + to.at) / 2)[1]);
    };
    const isGlazed = (column: number) => {
      const { from, to } = panelOf(column);
      return isScreen(from, to) && !isDoorway(column);
    };
    const levels = this.#body.isFar ? [0, sash[0], sash[1], 1] : [0, sash[0], (sash[0] + sash[1]) / 2, sash[1], 1];
    const rows = levels.map((v) => low.map((_, column) => at(column, v)));
    const isPane = (row: number, column: number) => row > 0 && row < levels.length - 2 && isGlazed(column);
    this.#a.sheet(rows, this.#body.inside, (row, column) => (isPane(row, column) ? (this.#body.isFar ? WINDOW_TINT : null) : row < levels.length - 2 && isDoorway(column) ? null : pillars), 50);
    if (this.#body.isFar) return;
    this.#glass.sheet(rows.map((row) => row.map(([x, y, z]): Vec => [x * 0.992, y * 0.996, z])), this.#body.inside, (row, column) => (isPane(row, column) ? { color: 0xffffff, code: isLit ? LACQUER_CODE : CHROME_CODE } : null), 60);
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
    const { pillars } = this.cabin;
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
    corners.forEach(([a, b, c], i) => this.#a.sheet([[a!, b!, c!], [tips[i]!, tips[i]!, tips[i]!]], this.#body.inside, () => pillars));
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
    const { top, cant, crown, roof, windscreen, backlight, windows } = this.cabin;
    const stations: HoopStation[] = [
      ...(this.#body.isFar ? [0, windscreen] : [0, windscreen * 0.45, windscreen * 0.8, windscreen, mix(windscreen, 1, 0.5)]).map((at): HoopStation => ({ end: "nose", at })),
      ...[...new Set([0, ...windows.flat(), 1])].map((at): HoopStation => ({ end: null, at })),
      ...(this.#body.isFar ? [0, backlight] : [0, backlight * 0.45, backlight * 0.8, backlight, mix(backlight, 1, 0.5)]).toReversed().map((at): HoopStation => ({ end: "tail", at })),
    ];
    const rim = this.#hoop(true, stations);
    const middle = -(top.front + top.rear) / 2;
    const rises = this.#body.isFar ? [[1, 0], [0.8, 0.75], [0, 1]] : [[1, 0], [0.985, 0.2], [0.94, 0.45], [0.82, 0.74], [0.55, 0.94], [0, 1]];
    const rows = rises.map(([share, rise]) =>
      rim.map(([x, y]): Vec => {
        const back = middle + (y - middle) * share!;
        return [x * share!, back, follow(cant, -back) + crown * rise!];
      }),
    );
    this.#a.sheet(rows, this.#body.inside, () => roof, 60);
    if (!this.#body.isFar) this.#a.tube(rim.slice(0, -1).map(([x, y, z]): Vec => [x * 1.008, y * 1.004, z + 0.004]), 0.012, roof.color, 4, { isClosed: true, code: roof.code });
  }
}
