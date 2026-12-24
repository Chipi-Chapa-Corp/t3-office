import type { Signal } from "./guitar/phrase.ts";

export class SignalStudio<Order> {
  readonly #open: () => Worker;
  readonly #known = new Map<string, Promise<Signal>>();
  #worker: Worker | null = null;
  #last: Promise<unknown> = Promise.resolve();

  constructor(open: () => Worker) {
    this.#open = open;
  }

  record(name: string, order: Order): Promise<Signal> {
    const known = this.#known.get(name) ?? this.#ask(order);
    this.#known.set(name, known);
    return known;
  }

  #ask(order: Order): Promise<Signal> {
    this.#worker ??= this.#open();
    const worker = this.#worker;
    const signal = this.#last.then(
      () =>
        new Promise<Signal>((resolve) => {
          worker.onmessage = ({ data }: MessageEvent<Signal>) => resolve(data);
          worker.postMessage(order);
        }),
    );
    this.#last = signal;
    return signal;
  }
}
