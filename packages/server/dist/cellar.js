import { HANDLES, isPlain, PARTY_OUTLASTS_GUESTS_MS, PLAIN_CELLAR, pullLever } from "@t3-office/protocol";
export class CellarSwitchboard {
    #broadcast;
    #state = PLAIN_CELLAR;
    #tidyUp = null;
    constructor(broadcast) {
        this.#broadcast = broadcast;
    }
    get state() {
        return this.#state;
    }
    handle(request, by) {
        if (request.type === "pull_lever")
            this.#show(pullLever(this.#state, request.lever, by, Date.now()));
        this.stop();
        if (!isPlain(this.#state))
            this.#tidyUp = setTimeout(() => this.#rest(), PARTY_OUTLASTS_GUESTS_MS);
    }
    stop() {
        if (this.#tidyUp)
            clearTimeout(this.#tidyUp);
    }
    #rest() {
        const at = Date.now();
        this.#show(HANDLES.reduce((state, handle) => (state[handle].isOn ? { ...state, [handle]: { ...state[handle], isOn: false, at, by: null } } : state), this.#state));
    }
    #show(state) {
        if (state === this.#state)
            return;
        this.#state = state;
        this.#broadcast({ type: "cellar_changed", cellar: state });
    }
}
