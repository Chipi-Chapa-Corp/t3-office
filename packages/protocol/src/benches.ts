import { z } from "zod";

export const LONGEST_WORK = 64;
export const BENCH_WRITES_PER_SECOND = 10;
export const SKETCH_LINES = 6;

const benchId = z.string().regex(/^[a-z0-9_-]{1,64}$/);
const work = z.string().regex(/^[ -~]*$/).max(LONGEST_WORK);

export const BenchSchema = z.object({ id: benchId, work, by: z.string(), at: z.number() });
export type Bench = z.infer<typeof BenchSchema>;

export const WorkBenchSchema = z.object({ type: z.literal("work_bench"), id: benchId, work });
export type WorkBench = z.infer<typeof WorkBenchSchema>;
export const BenchUpdatedSchema = z.object({ type: z.literal("bench_updated"), bench: BenchSchema });
