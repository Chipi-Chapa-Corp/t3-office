import path from "node:path";
import { isMotor, RIDES, shareOf, spareOf, SPRAY_PAINT_COLORS, THING_REACH, WORLD_SCALE, } from "@t3-office/protocol";
import { ThingRegistry } from "./thingRegistry.js";
const TIDY_EVERY_MS = 10_000;
const IN_SIGHT = 15 / WORLD_SCALE;
const DOZES_OFF_AFTER_MS = 3 * 60_000;
const ABOUT_THINGS = new Set([
    "drive_thing",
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
    "give_thing",
    "signal_thing",
]);
const FILLS_HANDS = new Set(["pickup_furniture", "pickup_agent", "equip_mop"]);
const RIDDEN = new Set([...RIDES, "bicycle"]);
const HANDS_OUT = new Set(["espresso_bar", "vending_machine", "mop_bucket"]);
const hasFullArms = ({ carriedFurnitureKind, carriedAgentZoneId }) => carriedFurnitureKind !== null || carriedAgentZoneId !== null;
const anyOf = (all) => all[Math.floor(Math.random() * all.length)];
const LENDERS = {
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
    things;
    #motors;
    #office;
    #broadcast;
    #keepJpeg;
    #timer;
    #leftAround = new Map();
    #stood = new Map();
    constructor(directory, office, broadcast, keepJpeg) {
        this.things = new ThingRegistry(directory && path.join(directory, "things.json"));
        this.#motors = new ThingRegistry(directory && path.join(directory, "motors.json"));
        this.#office = office;
        this.#broadcast = broadcast;
        this.#keepJpeg = keepJpeg;
        this.#timer = setInterval(() => this.tidy(), TIDY_EVERY_MS);
        this.#timer.unref();
    }
    get all() {
        return [...this.things.list(), ...this.#motors.list()];
    }
    needsFreeHands({ type }) {
        return FILLS_HANDS.has(type);
    }
    isRiding(avatarId) {
        const held = this.things.heldBy(avatarId);
        return held?.place.type === "held" && held.place.isUsed && RIDDEN.has(held.id.slice(0, held.id.indexOf(":")));
    }
    handsOut(kind) {
        return HANDS_OUT.has(kind) || kind in LENDERS;
    }
    isAbout(message) {
        return ABOUT_THINGS.has(message.type);
    }
    handle(request, avatarId, reply) {
        if (request.type === "drive_thing") {
            if (this.#motors.drive(request, avatarId))
                this.#broadcast({ ...request, type: "thing_driven" });
            return;
        }
        if (request.type === "signal_thing") {
            const { id, signal } = request;
            if (this.#registryOf(id).heldBy(avatarId)?.id === id)
                this.#broadcast({ type: "thing_signalled", id, signal });
            return;
        }
        if (request.type === "water_things" || request.type === "return_thing") {
            this.#sayGoneHome(request.type === "water_things" ? this.things.water(request, avatarId) : this.things.bringBack(request.id, avatarId));
            return;
        }
        const actor = this.#office.getAvatar(avatarId);
        const updated = [this.#carryOut(request, avatarId) ?? []].flat();
        for (const thing of updated) {
            if (actor && !isMotor(thing.id))
                this.#leftAround.set(thing.id, { x: actor.x, y: actor.y });
            this.#broadcast({ type: "thing_updated", thing });
        }
        if (updated.length > 0)
            return;
        for (const id of request.type === "share_thing" ? [request.id, shareOf(request).piece] : [request.id]) {
            const thing = this.#registryOf(id).get(id);
            reply(thing ? { type: "thing_updated", thing } : { type: "things_went_home", ids: [id] });
        }
    }
    leave(avatarId) {
        const thing = this.#motors.leaveBehind(avatarId);
        if (thing)
            this.#broadcast({ type: "thing_updated", thing });
    }
    lendFrom(furniture, avatarId) {
        const loan = LENDERS[furniture]?.();
        if (!loan)
            return null;
        const actor = this.#office.getAvatar(avatarId);
        if (actor && !actor.sittingOnId) {
            const { x, y } = actor;
            this.handle({ type: "take_thing", id: spareOf(loan.kind, avatarId), x, y, isUsed: loan.isUsed }, avatarId, this.#broadcast);
        }
        return loan.label;
    }
    tidy() {
        const awake = this.#whoIsAwake();
        const surroundings = {
            layout: this.#office.getLayout(),
            isPresent: (avatarId) => this.#office.getAvatar(avatarId) !== null,
            isWatched: (id) => {
                const around = this.#leftAround.get(id);
                return around !== undefined && awake.some(({ x, y }) => Math.hypot(x - around.x, y - around.y) < IN_SIGHT);
            },
        };
        const ids = [this.things, this.#motors].flatMap((registry) => registry.sendHome(surroundings));
        for (const id of ids)
            this.#leftAround.delete(id);
        this.#sayGoneHome(ids);
    }
    #whoIsAwake() {
        const now = Date.now();
        const avatars = this.#office.getAvatars();
        this.#stood = new Map(avatars.map(({ id, x, y }) => {
            const before = this.#stood.get(id);
            return [id, before?.x === x && before.y === y ? before : { x, y, since: now }];
        }));
        return avatars.filter(({ id }) => now - this.#stood.get(id).since < DOZES_OFF_AFTER_MS);
    }
    stop() {
        clearInterval(this.#timer);
    }
    #registryOf(id) {
        return isMotor(id) ? this.#motors : this.things;
    }
    #sayGoneHome(ids) {
        const kept = ids.flatMap((id) => this.things.get(id) ?? []);
        for (const thing of kept)
            this.#broadcast({ type: "thing_updated", thing });
        const forgotten = ids.filter((id) => !this.things.get(id));
        if (forgotten.length > 0)
            this.#broadcast({ type: "things_went_home", ids: forgotten });
    }
    #carryOut(request, avatarId) {
        const things = this.#registryOf(request.id);
        if (request.type === "put_thing")
            return things.put(request, avatarId);
        if (this.#office.isStunned(avatarId))
            return null;
        if (request.type === "use_thing")
            return things.use(request, avatarId);
        if (request.type === "wear_thing")
            return things.wear(request.id, avatarId, request.isWorn);
        if (request.type === "write_thing")
            return things.write(request, avatarId);
        if (request.type === "finish_thing")
            return things.finish(request, avatarId);
        if (request.type === "snap_thing") {
            const { type: _type, jpeg, ...print } = request;
            return things.heldBy(avatarId)?.id === print.id ? things.snap({ ...print, picture: this.#keepJpeg(Buffer.from(jpeg, "base64")) }, avatarId) : null;
        }
        const actor = this.#office.getAvatar(avatarId);
        if (request.type === "give_thing")
            return this.#handOver(request, actor);
        if (!actor || Math.hypot(actor.x - request.x, actor.y - request.y) * WORLD_SCALE > THING_REACH)
            return null;
        if (request.type === "kick_thing")
            return things.kick(request);
        if (request.type === "count_thing")
            return things.count(request);
        if (request.type === "make_thing")
            return things.make(request, avatarId);
        const place = things.get(request.id)?.place;
        if (place?.type === "held" && !this.#office.getAvatar(place.by))
            things.release(request.id);
        if (hasFullArms(actor))
            return null;
        const taken = request.type === "share_thing" ? things.share(request, avatarId) : things.take(request.id, avatarId, request.isUsed);
        if (taken)
            this.#emptyHands(actor);
        return taken;
    }
    #handOver({ id, to }, giver) {
        const friend = this.#office.getAvatar(to);
        if (!giver || !friend || hasFullArms(friend) || Math.hypot(giver.x - friend.x, giver.y - friend.y) * WORLD_SCALE > THING_REACH)
            return null;
        const given = this.#registryOf(id).give(id, giver.id, to);
        if (given)
            this.#emptyHands(friend);
        return given;
    }
    #emptyHands(actor) {
        const avatar = this.#office.emptyHands(actor.id);
        if (avatar)
            this.#broadcast({ type: "avatar_updated", avatar });
    }
}
