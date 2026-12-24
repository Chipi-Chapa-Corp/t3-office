import fs from "node:fs";
import { type Bench, BENCH_WRITES_PER_SECOND, BenchSchema, SKETCH_LINES, type WorkBench } from "@t3-office/protocol";
import { z } from "zod";

export const MOST_BENCHES = 1_000;
export const SAVED_AFTER_MS = 2_000;
export const MOST_WRITES_BETWEEN_SAVES = BENCH_WRITES_PER_SECOND * 3;

export class Benches {
  readonly #file: string | null;
  readonly #benches: Map<string, Bench>;
  readonly #writes = new Map<string, number>();
  #saving: ReturnType<typeof setTimeout> | null = null;

  constructor(file: string | null) {
    this.#file = file;
    const saved = file && fs.existsSync(file) ? z.array(BenchSchema).parse(JSON.parse(fs.readFileSync(file, "utf8"))) : [];
    this.#benches = new Map(saved.map((bench) => [bench.id, bench]));
  }

  list(): Bench[] {
    return [...this.#benches.values()];
  }

  sketch(id: string, by: string): Bench | null {
    const lines = (Number(this.#benches.get(id)?.work ?? 0) + 1) % (SKETCH_LINES + 1);
    return this.work({ id, work: lines === 0 ? "" : `${lines}` }, by);
  }

  work({ id, work }: Pick<WorkBench, "id" | "work">, by: string): Bench | null {
    const writes = (this.#writes.get(by) ?? 0) + 1;
    if (writes > MOST_WRITES_BETWEEN_SAVES) return null;
    this.#writes.set(by, writes);
    const bench = { id, work, by, at: Date.now() };
    this.#benches.delete(id);
    if (work !== "") this.#benches.set(id, bench);
    if (this.#benches.size > MOST_BENCHES) this.#benches.delete(this.#benches.keys().next().value!);
    this.#saving ??= setTimeout(() => this.save(), SAVED_AFTER_MS).unref();
    return bench;
  }

  save(): void {
    if (!this.#saving) return;
    clearTimeout(this.#saving);
    this.#saving = null;
    this.#writes.clear();
    if (!this.#file) return;
    fs.writeFileSync(`${this.#file}.next`, JSON.stringify(this.list()), { mode: 0o600 });
    fs.renameSync(`${this.#file}.next`, this.#file);
  }
}
