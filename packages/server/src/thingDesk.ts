import {
  type AvatarState,
  type ClientMessage,
  type FurnitureKind,
  RIDES,
  type ServerMessage,
  shareOf,
  spareOf,
  SPRAY_PAINT_COLORS,
  THING_REACH,
  type ThingRequest,
  type ThingSignal,
  type ThingState,
  WORLD_SCALE,
} from "@t3-office/protocol";
import type { OfficeState } from "./officeState.ts";
import { ThingRegistry } from "./thingRegistry.ts";

const TIDY_EVERY_MS = 10_000;
const IN_SIGHT = 15 / WORLD_SCALE;
const DOZES_OFF_AFTER_MS = 3 * 60_000;
const ABOUT_THINGS: ReadonlySet<ClientMessage["type"]> = new Set<(ThingRequest | ThingSignal)["type"]>([
  "take_thing",
  "use_thing",
  "wear_thing",
  "write_thing",
  "snap_thing",
  "finish_thing",
  "water_things",
  "return_thing",
  "put_thing",
  "kick_thing",
  "count_thing",
  "make_thing",
  "share_thing",
  "signal_thing",
]);
const FILLS_HANDS: ReadonlySet<ClientMessage["type"]> = new Set(["pickup_furniture", "pickup_agent", "equip_mop"]);
const RIDDEN: ReadonlySet<string> = new Set([...RIDES, "bicycle"]);
const HANDS_OUT: ReadonlySet<FurnitureKind> = new Set(["espresso_bar", "vending_machine", "mop_bucket"]);

interface Loan {
  readonly kind: string;
  readonly isUsed: boolean;
  readonly label: string;
}

const anyOf = <T>(all: readonly T[]): T => all[Math.floor(Math.random() * all.length)]!;

const LENDERS: Partial<Record<FurnitureKind, () => Loan>> = {
  bookshelf: () => ({ kind: "book", isUsed: false, label: "Took a book" }),
  coffee_table: () => ({ kind: "coffee", isUsed: false, label: "Took the coffee" }),
  plant: () => ({ kind: "watering_can", isUsed: true, label: "Watering the plant" }),
  ride_rack: () => {
    const kind = anyOf(RIDES);
    return { kind, isUsed: true, label: `Took the ${kind} · Press Space for tricks` };
  },
  spray_rack: () => {
    const { id, name } = anyOf(SPRAY_PAINT_COLORS);
    return { kind: `spray_${id}`, isUsed: false, label: `${name} spray can` };
  },
};

export class ThingDesk {
  readonly things: ThingRegistry;
  readonly #office: OfficeState;
  readonly #broadcast: (message: ServerMessage) => void;
  readonly #keepJpeg: (bytes: Uint8Array) => string;
  readonly #timer: ReturnType<typeof setInterval>;
  readonly #leftAround = new Map<string, Pick<AvatarState, "x" | "y">>();
  #stood: ReadonlyMap<string, Pick<AvatarState, "x" | "y"> & { readonly since: number }> = new Map();

  constructor(filePath: string | null, office: OfficeState, broadcast: (message: ServerMessage) => void, keepJpeg: (bytes: Uint8Array) => string) {
    this.things = new ThingRegistry(filePath);
    this.#office = office;
    this.#broadcast = broadcast;
    this.#keepJpeg = keepJpeg;
    this.#timer = setInterval(() => this.tidy(), TIDY_EVERY_MS);
    this.#timer.unref();
  }

  needsFreeHands({ type }: ClientMessage): boolean {
    return FILLS_HANDS.has(type);
  }

  isRiding(avatarId: string): boolean {
    const held = this.things.heldBy(avatarId);
    return held?.place.type === "held" && held.place.isUsed && RIDDEN.has(held.id.slice(0, held.id.indexOf(":")));
  }

  handsOut(kind: FurnitureKind): boolean {
    return HANDS_OUT.has(kind) || kind in LENDERS;
  }

  isAbout(message: ClientMessage): message is ThingRequest | ThingSignal {
    return ABOUT_THINGS.has(message.type);
  }

  handle(request: ThingRequest | ThingSignal, avatarId: string, reply: (message: ServerMessage) => void): void {
    if (request.type === "signal_thing") {
      const { id, signal } = request;
      if (this.things.heldBy(avatarId)?.id === id) this.#broadcast({ type: "thing_signalled", id, signal });
      return;
    }
    if (request.type === "water_things" || request.type === "return_thing") {
      this.#sayGoneHome(request.type === "water_things" ? this.things.water(request, avatarId) : this.things.bringBack(request.id, avatarId));
      return;
    }
    const actor = this.#office.getAvatar(avatarId);
    const updated = [this.#carryOut(request, avatarId) ?? []].flat();
    for (const thing of updated) {
      if (actor) this.#leftAround.set(thing.id, { x: actor.x, y: actor.y });
      this.#broadcast({ type: "thing_updated", thing });
    }
    if (updated.length > 0) return;
    for (const id of request.type === "share_thing" ? [request.id, shareOf(request).piece] : [request.id]) {
      const thing = this.things.get(id);
      reply(thing ? { type: "thing_updated", thing } : { type: "things_went_home", ids: [id] });
    }
  }

  lendFrom(furniture: FurnitureKind, avatarId: string): string | null {
    const loan = LENDERS[furniture]?.();
    if (!loan) return null;
    const actor = this.#office.getAvatar(avatarId);
    if (actor && !actor.sittingOnId) {
      const { x, y } = actor;
      this.handle({ type: "take_thing", id: spareOf(loan.kind, avatarId), x, y, isUsed: loan.isUsed }, avatarId, this.#broadcast);
    }
    return loan.label;
  }

  tidy(): void {
    const awake = this.#whoIsAwake();
    const ids = this.things.sendHome({
      layout: this.#office.getLayout(),
      isPresent: (avatarId) => this.#office.getAvatar(avatarId) !== null,
      isWatched: (id) => {
        const around = this.#leftAround.get(id);
        return around !== undefined && awake.some(({ x, y }) => Math.hypot(x - around.x, y - around.y) < IN_SIGHT);
      },
    });
    for (const id of ids) this.#leftAround.delete(id);
    this.#sayGoneHome(ids);
  }

  #whoIsAwake(): AvatarState[] {
    const now = Date.now();
    const avatars = this.#office.getAvatars();
    this.#stood = new Map(
      avatars.map(({ id, x, y }) => {
        const before = this.#stood.get(id);
        return [id, before?.x === x && before.y === y ? before : { x, y, since: now }];
      }),
    );
    return avatars.filter(({ id }) => now - this.#stood.get(id)!.since < DOZES_OFF_AFTER_MS);
  }

  stop(): void {
    clearInterval(this.#timer);
  }

  #sayGoneHome(ids: readonly string[]): void {
    if (ids.length > 0) this.#broadcast({ type: "things_went_home", ids: [...ids] });
  }

  #carryOut(request: Exclude<ThingRequest, { type: "water_things" | "return_thing" }>, avatarId: string): ThingState | readonly ThingState[] | null {
    if (request.type === "put_thing") return this.things.put(request, avatarId);
    if (this.#office.isStunned(avatarId)) return null;
    if (request.type === "use_thing") return this.things.use(request, avatarId);
    if (request.type === "wear_thing") return this.things.wear(request.id, avatarId, request.isWorn);
    if (request.type === "write_thing") return this.things.write(request, avatarId);
    if (request.type === "finish_thing") return this.things.finish(request, avatarId);
    if (request.type === "snap_thing") {
      const { type: _type, jpeg, ...print } = request;
      return this.things.heldBy(avatarId)?.id === print.id ? this.things.snap({ ...print, picture: this.#keepJpeg(Buffer.from(jpeg, "base64")) }, avatarId) : null;
    }
    const actor = this.#office.getAvatar(avatarId);
    if (!actor || Math.hypot(actor.x - request.x, actor.y - request.y) * WORLD_SCALE > THING_REACH) return null;
    if (request.type === "kick_thing") return this.things.kick(request);
    if (request.type === "count_thing") return this.things.count(request);
    if (request.type === "make_thing") return this.things.make(request, avatarId);
    const isBusy = actor.carriedFurnitureKind !== null || actor.carriedAgentZoneId !== null;
    if (isBusy) return null;
    const taken = request.type === "share_thing" ? this.things.share(request, avatarId) : this.things.take(request.id, avatarId, request.isUsed);
    if (taken) this.#emptyHands(actor);
    return taken;
  }

  #emptyHands(actor: AvatarState): void {
    const avatar = this.#office.emptyHands(actor.id);
    if (avatar) this.#broadcast({ type: "avatar_updated", avatar });
  }
}
