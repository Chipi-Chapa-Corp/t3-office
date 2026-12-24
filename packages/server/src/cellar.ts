import { type CellarRequest, type CellarState, HANDLES, isPlain, PARTY_OUTLASTS_GUESTS_MS, PLAIN_CELLAR, pullLever, type ServerMessage } from "@t3-office/protocol";

export class CellarSwitchboard {
  readonly #broadcast: (message: ServerMessage) => void;
  #state = PLAIN_CELLAR;
  #tidyUp: NodeJS.Timeout | null = null;

  constructor(broadcast: (message: ServerMessage) => void) {
    this.#broadcast = broadcast;
  }

  get state(): CellarState {
    return this.#state;
  }

  handle(request: CellarRequest, by: string): void {
    if (request.type === "pull_lever") this.#show(pullLever(this.#state, request.lever, by, Date.now()));
    this.stop();
    if (!isPlain(this.#state)) this.#tidyUp = setTimeout(() => this.#rest(), PARTY_OUTLASTS_GUESTS_MS);
  }

  stop(): void {
    if (this.#tidyUp) clearTimeout(this.#tidyUp);
  }

  #rest(): void {
    const at = Date.now();
    this.#show(HANDLES.reduce((state, handle) => (state[handle].isOn ? { ...state, [handle]: { ...state[handle], isOn: false, at, by: null } } : state), this.#state));
  }

  #show(state: CellarState): void {
    if (state === this.#state) return;
    this.#state = state;
    this.#broadcast({ type: "cellar_changed", cellar: state });
  }
}
