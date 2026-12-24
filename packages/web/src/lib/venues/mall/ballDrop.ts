import type { Bench } from "@t3-office/protocol";
import type { Vec } from "../../world/sculptor.ts";
import type { LiveRoom } from "../venue.ts";
import { type BallRun, ballAt, rollBall, RUN } from "./ballRun.ts";
import { chime, landInCopper } from "./chimes.ts";

export const SLOTS = 6;
export const COLORS = [0xe85a3c, 0xf2c14a, 0x4fa3b5, 0xf3ead8, 0x7d5aa8, 0x5f9a6a, 0xd97a94] as const;
const BETWEEN = 2;
const RESTS_FOR = 4;
export const LEVER: Vec = [0.46, 9.1, -11.2];

type Slot = 0 | 1 | 2 | 3 | 4 | 5;
export type Ball = `ball_${Slot}`;
export const BALLS: readonly Ball[] = Array.from({ length: SLOTS }, (_, i) => `ball_${i as Slot}` as const);

export type Hall = Pick<LiveRoom<Ball>, "notes" | "move" | "show" | "play" | "offer">;

const secondsSince = (note: Bench, clock: number) => clock - note.at / 1000;

export function runBalls({ notes, move, show, play, offer }: Hall, run: BallRun = rollBall()): (clock: number) => void {
  const knocks = [...run.strikes.map(({ time, note, at }) => ({ time, at, ring: chime(note) })), { time: run.seconds, at: [RUN.x, RUN.basin, RUN.z] as Vec, ring: landInCopper }];
  let heardUntil: number | null = null;
  return (clock) => {
    const dropped = BALLS.map((ball) => notes.read(ball));
    for (const [i, ball] of BALLS.entries()) {
      const note = dropped[i]!;
      const since = note ? secondsSince(note, clock) : Infinity;
      const isOut = since >= 0 && since < run.seconds + RESTS_FOR;
      show(ball, isOut);
      if (!note || !isOut) continue;
      move(ball, { asset: "run_ball", at: ballAt(run, Math.min(since, run.seconds))!, tint: COLORS[Number(note.work)]! });
      if (heardUntil === null) continue;
      const before = secondsSince(note, heardUntil);
      for (const { time, at, ring } of knocks) if (time > before && time <= since) play(ring, at);
    }
    heardUntil = clock;
    const latest = dropped.reduce<Bench | null>((last, note) => (note && note.at > (last?.at ?? -Infinity) ? note : last), null);
    if (latest && secondsSince(latest, clock) < BETWEEN) return;
    const free = BALLS.find((_, i) => !dropped[i] || secondsSince(dropped[i], clock) >= run.seconds + RESTS_FOR);
    if (!free) return;
    const next = latest ? (Number(latest.work) + 1) % COLORS.length : 0;
    offer({ at: LEVER, verb: "Drop a ball", press: () => notes.write(free, String(next)) });
  };
}
