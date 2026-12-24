import { type CellarRequest, type CellarState, type Handle, PLAIN_CELLAR, pullLever } from "@t3-office/protocol";

export class Switchboard {
  readonly #send: (request: CellarRequest) => void;
  #state = PLAIN_CELLAR;

  constructor(send: (request: CellarRequest) => void) {
    this.#send = send;
  }

  get state(): CellarState {
    return this.#state;
  }

  hear(state: CellarState): void {
    this.#state = state;
  }

  pull(lever: Handle, by: string, now: number): void {
    const next = pullLever(this.#state, lever, by, now);
    if (next === this.#state) return;
    this.#state = next;
    this.#send({ type: "pull_lever", lever });
  }

  stay(): void {
    this.#send({ type: "stay_in_cellar" });
  }
}
