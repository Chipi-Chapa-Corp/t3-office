import { type Bench, BENCH_WRITES_PER_SECOND, type WorkBench } from "@t3-office/protocol";

const BETWEEN_WRITES_MS = 1000 / BENCH_WRITES_PER_SECOND;

export class BenchStore {
  readonly #send: (request: WorkBench) => void;
  readonly #now: () => number;
  readonly #benches = new Map<string, Bench>();
  readonly #lastOf = new Map<string, Bench>();
  readonly #unsent = new Map<string, string>();
  readonly #unheard = new Map<string, number>();
  #selfId = "";
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(send: (request: WorkBench) => void, serverNow: () => number) {
    this.#send = send;
    this.#now = serverNow;
  }

  setAll(benches: readonly Bench[], selfId: string): void {
    this.#selfId = selfId;
    for (const known of [this.#benches, this.#lastOf, this.#unsent, this.#unheard]) known.clear();
    for (const bench of benches) this.#benches.set(bench.id, bench);
  }

  get(id: string): Bench | null {
    return this.#benches.get(id) ?? null;
  }

  secondsSince(id: string): number {
    const bench = this.#benches.get(id);
    return bench ? (this.#now() - bench.at) / 1000 : Infinity;
  }

  lastWorkOf(personId: string): { readonly id: string; readonly seconds: number } | null {
    const last = this.#lastOf.get(personId);
    return last ? { id: last.id, seconds: (this.#now() - last.at) / 1000 } : null;
  }

  work(id: string, work: string): void {
    this.#show({ id, work, by: this.#selfId, at: this.#now() });
    this.#unsent.set(id, work);
    if (!this.#timer) this.#tellNext();
  }

  hear(bench: Bench): void {
    const unheard = bench.by === this.#selfId ? (this.#unheard.get(bench.id) ?? 0) : 0;
    if (unheard > 0) this.#unheard.set(bench.id, unheard - 1);
    if (unheard > 1 || (unheard === 1 && this.#unsent.has(bench.id))) return;
    this.#show(bench);
  }

  #show(bench: Bench): void {
    this.#lastOf.set(bench.by, bench);
    if (bench.work === "") this.#benches.delete(bench.id);
    else this.#benches.set(bench.id, bench);
  }

  #tellNext(): void {
    const [next] = this.#unsent;
    this.#timer = next ? setTimeout(() => this.#tellNext(), BETWEEN_WRITES_MS) : null;
    if (!next) return;
    const [id, work] = next;
    this.#unsent.delete(id);
    this.#unheard.set(id, (this.#unheard.get(id) ?? 0) + 1);
    this.#send({ type: "work_bench", id, work });
  }
}
