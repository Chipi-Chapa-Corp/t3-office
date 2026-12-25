import { FLIGHT_STEP_MS, LAST_STEP, type Landing, shareOf, type ThingPlace, type ThingRequest, type ThingSignal, type ThingState } from "@t3-office/protocol";

export type Situation = Omit<ThingState, "id">;
export type HeldThing = Pick<ThingState, "id" | "step" | "note"> & { readonly isUsed: boolean };

function flightOf(place: ThingPlace) {
  if (place.type === "left") return place.flight;
  return place.type === "gone" && place.departure ? place.departure.flight : null;
}

function takesOff(from: ThingPlace | undefined, to: ThingPlace): boolean {
  const [known, flight] = [from ? flightOf(from) : null, flightOf(to)];
  if (!known || !flight) return flight !== null;
  return known.length !== flight.length || known.at(-1)!.at.join() !== flight.at(-1)!.at.join();
}

const leftAt = ({ frame, spot, flight }: Landing): ThingPlace => ({ type: "left", since: 0, frame, spot, flight });

export type Heard = "step" | "catch" | "throw" | number;

export class ThingStore {
  readonly #serverNow: () => number;
  readonly #moved = new Map<string, Situation>();
  readonly #tookOff = new Map<string, number>();
  readonly #stepped = new Map<string, number>();
  readonly #signals = new Map<string, { readonly signal: number; readonly at: number }>();
  readonly #rallies = new Map<string, number>();
  readonly #awaited: Omit<ThingSignal, "type">[] = [];
  #listener: (id: string, what: Heard) => void = () => undefined;
  #version = 0;

  constructor(serverNow: () => number = Date.now) {
    this.#serverNow = serverNow;
  }

  get now(): number {
    return this.#serverNow();
  }

  get version(): number {
    return this.#version;
  }

  listen(listener: (id: string, what: Heard) => void): void {
    this.#listener = listener;
  }

  setAll(things: readonly ThingState[]): void {
    for (const known of [this.#moved, this.#tookOff, this.#stepped, this.#signals, this.#rallies]) known.clear();
    for (const { id, ...situation } of things) this.#moved.set(id, situation);
    this.#version += 1;
  }

  update({ id, ...situation }: ThingState): void {
    const { step, place } = situation;
    const known = this.#moved.get(id);
    const hasStepped = place.type === "held" && (known?.step ?? 0) !== step;
    const isTaken = place.type === "held" && known?.place.type !== "held";
    const isCaught = isTaken && this.isAirborne(id);
    if (isTaken) this.#rallies.set(id, isCaught ? this.rallyOf(id) + 1 : 0);
    const isThrown = takesOff(known?.place, place);
    if (isThrown) this.#tookOff.set(id, performance.now());
    this.#moved.set(id, situation);
    this.#version += 1;
    if (isCaught) this.#listener(id, "catch");
    if (isThrown && known?.place.type === "held") this.#listener(id, "throw");
    if (!hasStepped) return;
    this.#stepped.set(id, performance.now());
    this.#listener(id, "step");
  }

  forget(ids: readonly string[]): void {
    for (const id of ids) for (const known of [this.#moved, this.#tookOff, this.#stepped, this.#signals, this.#rallies]) known.delete(id);
    this.#version += 1;
  }

  signal({ id, signal }: Omit<ThingSignal, "type">): void {
    this.#signals.set(id, { signal, at: performance.now() });
    this.#listener(id, signal);
  }

  expectSignal(signal: Omit<ThingSignal, "type">): void {
    this.signal(signal);
    this.#awaited.push(signal);
  }

  hearSignal(signal: Omit<ThingSignal, "type">): void {
    const own = this.#awaited.findIndex((awaited) => awaited.id === signal.id && awaited.signal === signal.signal);
    if (own < 0) this.signal(signal);
    else this.#awaited.splice(0, own + 1);
  }

  expect(request: ThingRequest, selfId: string): void {
    const { id } = request;
    const known = { id, step: 0, ...this.get(id) };
    const held = (isUsed: boolean) => ({ type: "held", by: selfId, isUsed }) as const;
    if (request.type === "take_thing") this.update({ ...known, place: held(request.isUsed) });
    else if (request.type === "use_thing") this.update({ ...known, step: request.step, place: held(request.isUsed) });
    else if (request.type === "wear_thing") this.update({ ...known, place: request.isWorn ? { type: "worn", by: selfId } : held(false) });
    else if (request.type === "give_thing") this.update({ ...known, place: { type: "held", by: request.to, isUsed: false } });
    else if (request.type === "write_thing") this.update({ ...known, note: request.note, place: held(false) });
    else if (request.type === "snap_thing") this.update({ id: request.photo, step: 0, place: leftAt(request) });
    else if (request.type === "water_things") this.forget(request.ids);
    else if (request.type === "return_thing" && known.isKept) this.update({ ...known, step: 0, place: { type: "home" } });
    else if (request.type === "return_thing") this.forget([id]);
    else if (request.type === "finish_thing") this.update({ ...known, step: 0, place: { type: "gone", since: 0, departure: request.departure } });
    else {
      const left = leftAt(request);
      if (request.type === "count_thing") this.update({ ...known, step: (known.step % LAST_STEP) + 1, place: left });
      else if (request.type === "make_thing" || request.type === "share_thing") {
        const { piece, what, isKept } = request.type === "share_thing" ? { ...shareOf(request), isKept: false } : { piece: null, ...request };
        const made = known.made ?? [];
        this.update({ ...known, made: [...(isKept ? [] : made), { what, at: this.#serverNow() }], isKept: isKept || known.isKept, place: known.place?.type === "held" ? known.place : left });
        if (piece) this.update({ id: piece, step: 0, made, place: held(false) });
      }
      else this.update({ ...known, place: left });
    }
  }

  land(id: string): void {
    this.#tookOff.set(id, -Infinity);
  }

  get(id: string): Situation | null {
    return this.#moved.get(id) ?? null;
  }

  isHome(id: string): boolean {
    return (this.#moved.get(id)?.place.type ?? "home") === "home";
  }

  flightAge(id: string): number {
    return (performance.now() - this.#tookOff.get(id)!) / FLIGHT_STEP_MS;
  }

  isAirborne(id: string): boolean {
    const place = this.#moved.get(id)?.place;
    const flight = place?.type === "left" ? place.flight : null;
    return flight !== null && this.flightAge(id) < flight.length - 1;
  }

  rallyOf(id: string): number {
    return this.#rallies.get(id) ?? 0;
  }

  secondsSinceStep(id: string): number {
    return (performance.now() - (this.#stepped.get(id) ?? -Infinity)) / 1000;
  }

  lastSignal(id: string): { readonly signal: number; readonly seconds: number } | null {
    const last = this.#signals.get(id);
    return last ? { signal: last.signal, seconds: (performance.now() - last.at) / 1000 } : null;
  }

  heldBy(avatarId: string): HeldThing | null {
    for (const [id, { step, note, place }] of this.#moved) if (place.type === "held" && place.by === avatarId) return { id, step, note, isUsed: place.isUsed };
    return null;
  }

  *heldOf(kind: string): Generator<{ readonly id: string; readonly by: string; readonly step: number }> {
    for (const [id, { step, place }] of this.#moved) if (place.type === "held" && id.startsWith(`${kind}:`)) yield { id, by: place.by, step };
  }

  wornBy(avatarId: string): string | null {
    for (const [id, { place }] of this.#moved) if (place.type === "worn" && place.by === avatarId) return id;
    return null;
  }

  entries(): IterableIterator<[string, Situation]> {
    return this.#moved.entries();
  }
}
