import { RUN } from "./ballRun.ts";

export const POST = { reach: 2.86, count: 4, top: 9 } as const;
export const BASIN = { rim: 2.5, seat: 0.45, wide: 0.46, drum: 1.3 } as const;

export const postAt = (i: number, radius: number = POST.reach): readonly [number, number] => {
  const turn = ((i + 0.5) / POST.count) * Math.PI * 2;
  return [RUN.x + Math.sin(turn) * radius, RUN.z + Math.cos(turn) * radius];
};
