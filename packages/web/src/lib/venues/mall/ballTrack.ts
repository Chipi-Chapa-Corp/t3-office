import { Carver } from "../../world/carver.ts";
import { BRASS, IRON, OAK, UP } from "../../world/shopJoinery.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { BALL, BOWL, type BallRun, bowlHeight, type Piece, rollBall, RUN } from "./ballRun.ts";

const RAIL = 0xd9553a;
const COPPER = 0xc9804f;
const CREAM = 0xf1e6d0;
const NAVY = 0x2b3a57;
const GAUGE = 0.095;
const SINK = 0.108;
const RAIL_STEP = 6;
const TIE_STEP = 14;
export const POST = { reach: 2.86, count: 4, top: 9 } as const;
const HOOPS = [1.75, 4.45, 8.25] as const;
export const BASIN = { rim: 2.5, seat: 0.45, wide: 0.46, drum: 1.3 } as const;

const toCarver = ([x, y, z]: Vec): Vec => [x, -z, y];

function sideOf(path: readonly Vec[], i: number): readonly [number, number] {
  const [a, b] = [path[Math.max(0, i - 1)]!, path[Math.min(path.length - 1, i + 1)]!];
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  return [(b[2] - a[2]) / long, -(b[0] - a[0]) / long];
}

function stretchesOf({ path, pieces }: BallRun, piece: Piece): (readonly [number, number])[] {
  const found: (readonly [number, number])[] = [];
  for (let from = 0; from < path.length; from += 1) {
    if (pieces[from] !== piece) continue;
    let to = from;
    while (pieces[to + 1] === piece) to += 1;
    found.push([from, to]);
    from = to;
  }
  return found;
}

function layRails(a: Carver, { path }: BallRun, from: number, to: number): void {
  for (const side of [-1, 1]) {
    const rail: Vec[] = [];
    for (let i = from; ; i = Math.min(to, i + RAIL_STEP)) {
      const [sx, sz] = sideOf(path, i);
      const [x, y, z] = path[i]!;
      rail.push(toCarver([x + sx * GAUGE * side, y - SINK, z + sz * GAUGE * side]));
      if (i === to) break;
    }
    a.tube(rail, 0.028, RAIL, 3);
  }
  for (let i = from; i <= to; i += TIE_STEP) {
    const [sx, sz] = sideOf(path, i);
    const [x, y, z] = path[i]!;
    const across = (side: number, drop: number): Vec => toCarver([x + sx * GAUGE * side, y - SINK - drop, z + sz * GAUGE * side]);
    a.tube([across(-1, 0.01), across(1, 0.01)], 0.01, blend(RAIL, 0, 0.25), 3);
  }
}

function hangChimes(a: Carver, { strikes }: BallRun): void {
  strikes.forEach(({ at: [x, y, z], note }, i) => {
    const next = strikes[i + 1];
    const [ahead, behind] = next && Math.hypot(next.at[0] - x, next.at[2] - z) < 2 ? [next.at, [x, y, z]] : [[x, y, z], strikes[i - 1]!.at];
    const turn = Math.atan2(-(ahead[2]! - behind[2]!), ahead[0]! - behind[0]!);
    const long = 0.98 - note * 0.028;
    a.at(toCarver([x, y - BALL, z]), [0, 0, turn], () => {
      a.box([0.26, long, 0.03], [0, 0, -0.015], BRASS);
      for (const side of [-1, 1]) {
        a.quad(0.03, 0.03, [0, side * long * 0.28, 0.003], IRON, { turn: [-UP, 0, 0] });
        a.box([0.3, 0.03, 0.04], [0, side * long * 0.28, -0.05], NAVY);
      }
    });
  });
}

function spinBowl(a: Carver): void {
  const radii = [BOWL.throat, 0.22, 0.32, 0.5, 0.75, 1.05, BOWL.rim];
  const inner = radii.map((r): [number, number] => [r, bowlHeight(r) - BALL]);
  const outer = radii.toReversed().map((r): [number, number] => [r + 0.02, bowlHeight(r) - BALL - 0.035]);
  a.lathe([...inner, [BOWL.rim + 0.05, bowlHeight(BOWL.rim) - BALL + 0.02], ...outer], [RUN.x, -RUN.z, BOWL.y], COPPER, 32, { smooth: 60, isOpen: true });
  a.ring(BOWL.rim + 0.03, 0.03, [RUN.x, -RUN.z, BOWL.y + bowlHeight(BOWL.rim) - BALL + 0.01], RAIL, 32, 4);
}

export const postAt = (i: number, radius: number = POST.reach): readonly [number, number] => {
  const turn = ((i + 0.5) / POST.count) * Math.PI * 2;
  return [RUN.x + Math.sin(turn) * radius, RUN.z + Math.cos(turn) * radius];
};

function raisePosts(a: Carver, { path, pieces }: BallRun): void {
  for (let i = 0; i < POST.count; i += 1) {
    const [px, pz] = postAt(i);
    a.cylinder(0.075, POST.top, [px, -pz, 0], NAVY, 0.01, 8);
    a.cylinder(0.13, 0.05, [px, -pz, 0], NAVY, 0.015, 10);
    a.ball(0.1, [px, -pz, POST.top + 0.06], BRASS, 2);
    const angle = Math.atan2(px - RUN.x, pz - RUN.z);
    for (let k = 1; k < path.length; k += 1) {
      if (pieces[k] === "bowl" || pieces[k] === "fall") continue;
      const lean = (at: Vec) => Math.atan2(Math.sin(Math.atan2(at[0] - RUN.x, at[2] - RUN.z) - angle), Math.cos(Math.atan2(at[0] - RUN.x, at[2] - RUN.z) - angle));
      const [before, now] = [lean(path[k - 1]!), lean(path[k]!)];
      if (before * now > 0 || Math.abs(before - now) > 1) continue;
      const [x, y, z] = path[k]!;
      if (Math.hypot(x - RUN.x, z - RUN.z) < 1) continue;
      const low = y - SINK - 0.05;
      a.tube([toCarver([px, low - 0.22, pz]), toCarver([(px + x) / 2, low - 0.1, (pz + z) / 2]), toCarver([x, low, z])], 0.016, NAVY, 3);
    }
  }
  for (const height of HOOPS) a.ring(POST.reach, 0.04, [RUN.x, -RUN.z, height], NAVY, 30, 4);
  for (let i = 0; i < POST.count; i += 1) {
    const [px, pz] = postAt(i);
    const [bx, bz] = postAt(i, BOWL.rim + 0.03);
    const rim = BOWL.y + bowlHeight(BOWL.rim) - BALL;
    a.tube([toCarver([px, rim - 0.55, pz]), toCarver([(px + bx) / 2, rim - 0.2, (pz + bz) / 2]), toCarver([bx, rim, bz])], 0.022, NAVY, 5);
  }
}

function buildBasin(a: Carver): void {
  const at: Vec = [RUN.x, -RUN.z, 0];
  const { rim, seat, wide, drum } = BASIN;
  a.lathe([[rim - 0.06, 0], [rim - 0.06, 0.07], [rim - 0.1, 0.09], [rim - 0.1, seat - 0.06]], at, CREAM, 32, { isOpen: true, smooth: 30 });
  a.lathe([[rim - wide, seat - 0.06], [rim, seat - 0.06], [rim + 0.02, seat - 0.03], [rim, seat], [rim - wide, seat], [rim - wide, seat - 0.06]], at, OAK, 32, { isOpen: true, smooth: 30 });
  a.lathe([[rim - wide, seat - 0.2], [rim - wide, seat]], at, blend(OAK, 0, 0.35), 32, { isOpen: true });
  a.lathe([[rim - wide, seat - 0.12], [drum, seat - 0.1]], at, 0x5a4632, 32, { isOpen: true });
  a.lathe([[drum, 0.2], [drum, 0.52], [drum - 0.05, 0.56], [drum - 0.1, 0.52], [0.4, 0.44], [0, 0.42]], at, COPPER, 32, { isOpen: true, smooth: 40 });
  a.ring(drum - 0.03, 0.03, [RUN.x, -RUN.z, 0.555], BRASS, 32, 4);
  a.ring(rim - 0.09, 0.02, [RUN.x, -RUN.z, 0.12], 0xffd9a0, 32, 3);
}

function buildHopper(a: Carver): void {
  const [y, z] = [RUN.top, 11.42];
  a.box([0.58, 0.46, 1.02], [0, z - 0.1, 8.51], NAVY, 0.02);
  a.box([0.66, 0.54, 0.05], [0, z - 0.1, 9.045], OAK, 0.015);
  for (const side of [-1, 1]) a.tube([[side * 0.28, z - 0.32, 9.07], [side * 0.28, z - 0.2, 9.22], [side * 0.16, z + 0.04, y + 0.12], [side * GAUGE, z + 0.16, y - SINK]], 0.014, RAIL, 5);
  a.lathe([[0.1, 0], [0.12, 0.05], [0.24, 0.16], [0.26, 0.18]], [0, z - 0.14, 9.06], BRASS, 16, { isOpen: true, smooth: 60 });
  a.tube([[0.29, z - 0.2, 8.8], [0.42, z - 0.24, 8.86], [0.46, z - 0.28, 9.08]], 0.013, BRASS, 6);
  a.ball(0.045, [0.46, z - 0.28, 9.12], RAIL, 2);
  a.box([0.42, 0.012, 0.16], [0, z - 0.335, 8.8], CREAM, 0.004);
  a.write("DROP", 0.085, [0, z - 0.344, 8.8], NAVY, [0, 0, 0], 0.008);
}

export const BALL_TRACK_PROPS: Readonly<Record<string, () => Carver>> = {
  ball_track: () => {
    const [a, run] = [new Carver(3101, 0), rollBall()];
    for (const [from, to] of stretchesOf(run, "track")) layRails(a, run, from, to);
    hangChimes(a, run);
    spinBowl(a);
    raisePosts(a, run);
    return a;
  },
  ball_basin: () => {
    const a = new Carver(3102, 0);
    buildBasin(a);
    return a;
  },
  ball_hopper: () => {
    const a = new Carver(3103, 0);
    buildHopper(a);
    return a;
  },
  run_ball: () => {
    const a = new Carver(3104, 0);
    a.ball(BALL, [0, 0, 0], 0xffffff, 3, { paint: true });
    return a;
  },
};
