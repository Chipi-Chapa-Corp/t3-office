import { type Bench, BENCH_WRITES_PER_SECOND, BenchSchema, type WorkBench } from "@t3-office/protocol";
import { z } from "zod";
import { SavedSoon } from "./savedSoon.ts";

export const MOST_BENCHES = 1_000;
export const MOST_WRITES_BETWEEN_SAVES = BENCH_WRITES_PER_SECOND * 3;

export class Benches {
  readonly #file: SavedSoon<Bench[]>;
  readonly #benches: Map<string, Bench>;
  readonly #writes = new Map<string, number>();

  constructor(file: string | null) {
    this.#file = new SavedSoon({ file, schema: z.array(BenchSchema), read: () => this.list(), onSave: () => this.#writes.clear() });
    this.#benches = new Map((this.#file.saved ?? []).map((bench) => [bench.id, bench]));
  }

  list(): Bench[] {
    return [...this.#benches.values()];
  }

  work({ id, work }: Pick<WorkBench, "id" | "work">, by: string): Bench | null {
    const writes = (this.#writes.get(by) ?? 0) + 1;
    if (writes > MOST_WRITES_BETWEEN_SAVES) return null;
    this.#writes.set(by, writes);
    const bench = { id, work, by, at: Date.now() };
    this.#benches.delete(id);
    if (work !== "") this.#benches.set(id, bench);
    if (this.#benches.size > MOST_BENCHES) this.#benches.delete(this.#benches.keys().next().value!);
    this.#file.saveSoon();
    return bench;
  }

  save(): void {
    this.#file.save();
  }
}
