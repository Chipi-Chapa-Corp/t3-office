import { pose, type SeatPose } from "../../world/seatPoses.ts";
import { BASIN } from "./ballPosts.ts";
import { RUN } from "./ballRun.ts";

const ring = (radius: number, height: number, count: number, [x, z]: readonly [number, number] = [0, 0], first = 0): SeatPose[] =>
  Array.from({ length: count }, (_, i) => {
    const turn = first + (i / count) * Math.PI * 2;
    return pose([x + Math.sin(turn) * radius, height, z + Math.cos(turn) * radius], turn);
  });

export const MALL_SEATS: Readonly<Record<string, readonly SeatPose[]>> = {
  mall_round_bench: ring(1.34, 0.475, 8),
  mall_small_bench: ring(0.94, 0.475, 6),
  mall_island: [-1, 1].flatMap((side) => [-1.1, 0, 1.1].map((x) => pose([x, 0.465, side * 0.55], side > 0 ? 0 : Math.PI))),
  mall_sofa: [-0.5, 0.5].map((x) => pose([x, 0.505, 0.06])),
  mall_table: [0, 2.1, 4.2].map((turn) => pose([Math.sin(turn) * 0.72, 0.475, -Math.cos(turn) * 0.72], -turn)),
  ball_basin: ring(BASIN.rim - BASIN.wide / 2 + 0.06, BASIN.seat + 0.015, 8, [RUN.x, RUN.z], Math.PI / 8),
};
