import type { Elsewhere, Figure, LiveElsewhere, Names, Now, Shaft } from "../../elsewhere/elsewhere.ts";
import type { Guest } from "../../venues/venue.ts";
import { flat } from "../../world/floors.ts";
import type { Quad } from "../../world/plan.ts";
import type { Vec } from "../../world/sculptor.ts";
import { BRIDGE, dressShift } from "./dress.ts";
import { ECHO, echoesOf, isWithin, pressedAt, type Span, stepOff, stepOn } from "./echo.ts";
import { CEILING, GATE, PENDANT } from "./sizes.ts";
import { Guide } from "../guide.ts";
import { askToWait, carry, HAND, holdOut, inHand, rest, shuffle, sit, standAt, turnCrank, type } from "./figures.ts";
import { DEEDS, DOWN, giveTo, HELD_OUT, readShift, type Shift } from "./riddles.ts";
import { blockOf, DECK, planShift, quadOf, type ShiftPlan, type Stand, travelOf, TYPISTS, WALL } from "./shiftPlan.ts";
import { digBelow, readSketch, type Sketch, sketchOffice, writeSketch } from "./sketch.ts";
import { chime, CRANK_CLICKS, FLAP_TURNS, GATE_FALLS, GATE_LIFTS, LIFT_BELL, PLANK_FALLS, POURS, STEP_OVERHEAD } from "./sounds.ts";
import { VOICES } from "./voices.ts";
import { Moves } from "../moves.ts";

const QUARTER = Math.PI / 2;
const [MOST_GUESTS, MOST_SELVES, MOST_CUPS, MOST_DUST] = [4, 3, 8, 6] as const;
const ON_THE_PRINTS = 0.42;
const ARM = 1.25;
const GATE_SPEED = 3.2;
const THE_FIFTH = { after: 1.2, for: 7 } as const;
const STAYS_AWAY = 2.6;
const SAME_SPOT = 0.6;
const TELL_AGAIN = 1.2;
const [DARK, SEEN, GOLD] = [0x4a3b26, 0xffb84d, 0xfff0c4] as const;
const NOTES: Readonly<Record<Stand, number>> = { p: 57, q: 52, r: 53, c: 50, w: 57, x: 52, y: 53, z: 50 };

const gateNames = ["gate0", "gate1", "gate2"] as const;
type GateName = (typeof gateNames)[number];
type Numbered<Name extends string> = `${Name}${number}`;

interface ShiftNames extends Names {
  readonly moving: GateName | "deck" | "bridge" | "arm" | "hand" | "flap" | "ticket" | Numbered<"glow" | "cup" | "saucer" | "dust">;
  readonly gate: GateName | "clerks" | "ropes";
  readonly footing: "deck" | "bridge";
  readonly voice: keyof typeof VOICES;
  readonly arrival: "lift";
}

const numbered = <Name extends string, Value>(name: Name, count: number, value: (i: number) => Value) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`${name}${i}`, value(i)])) as Record<Numbered<Name>, Value>;

let planned: { readonly brief: string; readonly plan: ShiftPlan } | null = null;
function read(brief: string): ShiftPlan {
  if (planned?.brief !== brief) planned = { brief, plan: planShift(digBelow(readSketch(brief))) };
  return planned.plan;
}
const HIDDEN: Vec = [0, -40, 0];
const AIR = {
  dark: 1,
  moon: 0,
  colour: 0.55,
  fog: { color: 0x07080b, from: 6, to: 70 },
  ambient: { color: 0x5f7280, strength: 0.16 },
  edge: { color: 0x9fc0d8, strength: 0.35 },
} as const;

const deckQuad = ({ gap }: ShiftPlan, at: number): Quad => ({ x0: gap[0] + at, x1: gap[0] + at + DECK.long, z0: -DECK.wide / 2, z1: DECK.wide / 2 });
const bridgeQuad = ({ gap }: ShiftPlan): Quad => ({ x0: gap[0] - 0.2, x1: gap[1] + 0.2, z0: BRIDGE.out - BRIDGE.wide / 2, z1: BRIDGE.out + BRIDGE.wide / 2 });
const near = (at: Vec, [across, out]: readonly [number, number], reach: number) => Math.hypot(at[0] - across, at[2] - out) < reach;

class LiveShift {
  readonly #live: LiveElsewhere<ShiftNames>;
  readonly #plan: ShiftPlan;
  readonly #travel: number;
  readonly #hall: Sketch["hall"];
  readonly #moves = new Map<string, Moves>();
  readonly #lift = [0, 0, 0];
  readonly #wasOpen = [false, false, false];
  readonly #told = new Map<string, number>();
  #before = -Infinity;
  #count = 0;
  #size = 1;
  #turned = 0;
  #bridge = 0;
  readonly #guide = new Guide();
  #dust: { readonly at: Vec; readonly since: number }[] = [];

  constructor(live: LiveElsewhere<ShiftNames>) {
    this.#live = live;
    this.#plan = read(live.brief);
    this.#travel = travelOf(this.#plan);
    this.#hall = readSketch(live.brief).hall;
  }

  step(now: Now): void {
    const { clock, guests, dt } = now;
    const deeds = this.#live.log.read();
    const shift = readShift(deeds, new Set(guests.map(({ id }) => id)), this.#travel, clock);
    this.#moveGates(shift, dt);
    this.#moveDeck(shift, now);
    this.#light(shift, clock);
    this.#countStaff(shift, now);
    this.#walkEchoes(shift, now);
    this.#pourCoffee(shift, now);
    this.#seatTheOther(shift, now);
    this.#shakeDust(now);
    this.#live.lead(this.#guide.lead(this.#nextDoor(shift), -QUARTER, clock));
    this.#ring(shift, clock);
    this.#sing(shift);
    const you = guests.find(({ isYou }) => isYou);
    if (you) this.#act(you, shift, clock);
    this.#before = clock;
  }

  #movesOf(id: string): Moves {
    const known = this.#moves.get(id) ?? new Moves(MOST_SELVES * ECHO + 1);
    this.#moves.set(id, known);
    return known;
  }

  #tell(what: string, clock: number): void {
    if (clock - (this.#told.get(what) ?? -Infinity) < TELL_AGAIN) return;
    this.#told.set(what, clock);
    this.#live.log.tell(what);
  }

  #act(you: Guest, shift: Shift, clock: number): void {
    const { gates, gap, stands, urn, clerks, sitter } = this.#plan;
    const [across] = you.at;
    const holding = shift.holds.findLast(({ who, to }) => who === you.id && to === Infinity)?.at ?? null;
    const stand = (Object.keys(stands) as Stand[]).find((name) => near(you.at, stands[name], ON_THE_PRINTS)) ?? null;
    const isOffering = holding === HELD_OUT;
    if (!isOffering && stand !== holding) this.#tell(stand ? stepOn(stand) : stepOff(holding!), clock);
    if (across > gates[0] + 0.6 && !shift.isFirstPassed) this.#tell(DEEDS.firstGate, clock);
    if (across > gates[1] + 0.6 && !shift.isSecondPassed) this.#tell(DEEDS.secondGate, clock);
    if (across > gap[1] + 0.3 && !shift.isAcross) this.#tell(DEEDS.brink, clock);
    const hasCup = shift.cups.has(you.id);
    const clerk = clerks.findIndex((spot, i) => near(you.at, spot, ARM) && shift.drinksUntil[i]! <= clock);
    if (hasCup && isOffering) this.#live.offer({ at: [across, 1.1, you.at[2]], verb: "Take it back", press: () => this.#live.log.tell(stepOff(HELD_OUT)) });
    else if (hasCup && clerk >= 0 && shift.thirdGateSince === null) this.#live.offer({ at: [clerks[clerk]![0], 1.1, clerks[clerk]![1]], verb: "Give", press: () => this.#live.log.tell(giveTo(clerk)) });
    if (hasCup && !isOffering) this.#live.offer({ at: [across, 1, you.at[2]], verb: "Hold it out", press: () => this.#live.log.tell(stepOn(HELD_OUT)) });
    if (!hasCup && shift.urnReadyAt <= clock) this.#live.offer({ at: [urn[0], 0.95, urn[1] + 0.25], verb: "Pour a cup", press: () => this.#live.log.tell(DEEDS.pour) });
    if (!hasCup) for (const { at } of this.#offered(shift, clock)) if (near(you.at, [at[0], at[2]], ARM + 0.3)) this.#live.offer({ at, verb: "Take it from yourself", press: () => this.#live.log.tell(DEEDS.take) });
    if (shift.doneSince !== null && shift.ticketSince === null && clock > shift.doneSince + 3) this.#live.offer({ at: [sitter[0] - 0.5, 1.1, sitter[1]], verb: "Take the Ticket", press: () => this.#live.log.tell(DEEDS.ticket) });
    if (shift.ticketSince !== null && this.#descent(shift, clock) === 0 && this.#isOnDeck(you.at)) this.#tell(DEEDS.down, clock);
    if (shift.downSince !== null && clock - shift.downSince > DOWN.seconds && clock - shift.downSince < DOWN.seconds + 1 && you.at[1] < -DOWN.depth / 2) this.#live.go("last_train", "platform");
  }

  #offered({ holds, selves }: Shift, clock: number): { readonly at: Vec; readonly turn: number }[] {
    return holds.filter(({ at }) => at === HELD_OUT).flatMap((hold) =>
      Array.from({ length: selves }, (_, i) => (i + 1) * ECHO).flatMap((late) => {
        const print = hold.from + late <= clock && clock < hold.to + late ? this.#movesOf(hold.who).at(clock - late) : null;
        return print ? [{ at: inHand(print.at, print.turn, HAND.offering), turn: print.turn }] : [];
      }),
    );
  }

  #moveGates(shift: Shift, dt: number): void {
    const { gates } = this.#plan;
    const isOpen = [shift.firstGate, shift.secondGate, shift.thirdGateSince !== null];
    for (const [i, name] of gateNames.entries()) {
      this.#lift[i] = Math.min(1, Math.max(0, this.#lift[i]! + (isOpen[i] ? 1 : -2.2) * GATE_SPEED * 0.4 * dt));
      this.#live.bar(name, !isOpen[i]);
      this.#live.move(name, { asset: "gate", at: [gates[i]!, this.#lift[i]! * (GATE.high - 0.1), 0], turn: QUARTER });
      if (isOpen[i] !== this.#wasOpen[i] && this.#before > 0) this.#live.play(isOpen[i] ? GATE_LIFTS : GATE_FALLS, [gates[i]!, 1.5, 0]);
      this.#wasOpen[i] = isOpen[i]!;
    }
    this.#live.bar("clerks", !isOpen[2]);
  }

  #descent({ downSince }: Shift, clock: number): number {
    if (downSince === null) return 0;
    const since = clock - downSince - DOWN.waits;
    const share = Math.min(1, Math.max(0, since / (DOWN.seconds - DOWN.waits)));
    const back = Math.min(1, Math.max(0, (since - DOWN.seconds - DOWN.stays) / DOWN.returns));
    return DOWN.depth * share * share * (3 - 2 * share) * (1 - back);
  }

  #deckAt(shift: Shift): number {
    return shift.ticketSince === null ? shift.deck : this.#travel;
  }

  #isOnDeck([across, , out]: Vec): boolean {
    const { x0, x1, z0, z1 } = deckQuad(this.#plan, this.#travel);
    return across > x0 + 0.2 && across < x1 - 0.2 && out > z0 && out < z1;
  }

  #moveDeck(shift: Shift, { clock, dt }: Now): void {
    const { gap, crank } = this.#plan;
    const at = this.#deckAt(shift);
    const depth = this.#descent(shift, clock);
    const isCranked = isWithin(pressedAt(shift.holds, "c", shift.selves), clock);
    const quad = deckQuad(this.#plan, at);
    const speed = depth > 0 ? 0 : isCranked && at < this.#travel ? 1.5 : at > 0 && shift.ticketSince === null && !isCranked ? -3 : 0;
    this.#live.lay("deck", { ...flat(quad, -depth), drift: () => ({ across: speed, out: 0 }) });
    this.#live.move("deck", { asset: "deck", at: [(quad.x0 + quad.x1) / 2, -depth, 0] });
    this.#live.bar("ropes", depth > 0.2);
    this.#turned += speed * dt * 0.55;
    this.#live.move("arm", { asset: "crank_arm", at: [crank[0], 0.88, crank[1]], turn: -QUARTER, pitch: this.#turned * Math.PI * 2 });
    if (speed !== 0 && Math.floor(clock * 7) !== Math.floor(this.#before * 7)) this.#live.play(CRANK_CLICKS, [crank[0], 0.9, crank[1]]);
    const isFallen = this.#bridge === 1;
    this.#bridge = shift.isAcross ? Math.min(1, this.#bridge + dt * 1.6) : 0;
    if (this.#bridge === 1 && !isFallen) this.#live.play(PLANK_FALLS, [(gap[0] + gap[1]) / 2, 0, BRIDGE.out]);
    const long = gap[1] - gap[0] + 0.4;
    const tilt = (1 - this.#bridge ** 2) * 1.35;
    this.#live.move("bridge", { asset: "plank", at: [gap[1] + 0.2 - (Math.cos(tilt) * long) / 2, 0.03 + (Math.sin(tilt) * long) / 2, BRIDGE.out], roll: -tilt, scale: [long, 1, 1] });
    this.#live.lay("bridge", this.#bridge === 1 ? flat(bridgeQuad(this.#plan), 0.03) : null);
  }

  #light(shift: Shift, clock: number): void {
    const names = Object.keys(this.#plan.stands) as Stand[];
    names.forEach((name, i) => {
      const isPressed = isWithin(pressedAt(shift.holds, name, shift.selves), clock);
      this.#live.signal(`glow${i}`, isPressed ? (shift.doneSince !== null ? GOLD : SEEN) : DARK, isPressed ? 1 : 0);
    });
    const { sitter } = this.#plan;
    const flicker = 1 - 0.7 * Math.max(0, Math.sin(clock * 31) * Math.sin(clock * 7.3) - 0.72);
    const isFifthHere = this.#isFifthHere(shift, clock);
    this.#live.shine(0, isFifthHere ? 0.3 : 3);
    this.#live.shine(6, 7.5 * flicker);
    this.#live.shine(3, shift.urnReadyAt <= clock ? 6 : 3.5);
    this.#live.shine(5, 0.5 + shift.typing.length * 1.1);
    this.#live.move("hand", { asset: "clock_hand", at: [this.#plan.office.length - WALL.thick / 2, 2.35, sitter[1]], turn: -QUARTER, roll: -((clock % ECHO) / ECHO) * Math.PI * 2 });
  }

  #isFifthHere({ thirdGateSince }: Shift, clock: number): boolean {
    const since = thirdGateSince === null ? -1 : clock - thirdGateSince - THE_FIFTH.after;
    return since > 0 && since < THE_FIFTH.for;
  }

  #countStaff(shift: Shift, { clock, guests }: Now): void {
    const isFifthHere = this.#isFifthHere(shift, clock);
    const firstEcho = guests.some(({ id }) => this.#movesOf(id).at(clock - ECHO) !== null);
    const count = isFifthHere ? 5 : firstEcho || shift.isFirstPassed ? 1 + shift.selves : 1;
    if (count !== this.#count) {
      const at: Vec = [this.#plan.gates[0] - 0.58, 2.62, 0.78];
      this.#live.move("flap", { asset: `flap_${count}`, at, turn: -QUARTER });
      this.#live.play(FLAP_TURNS, at);
      if (count > this.#count && this.#count > 0) this.#live.play(LIFT_BELL, [0, 2, 0]);
      this.#count = count;
    }
    const you = guests.find(({ isYou }) => isYou);
    this.#live.cast("fifth", isFifthHere && you ? { like: you.id, place: standAt([1.1, 0, 0], QUARTER, this.#size) } : null);
  }

  #poseOf(who: string, shift: Shift, clock: number): Figure["bend"] {
    const at = shift.holds.findLast((hold) => hold.who === who && hold.from <= clock && clock < hold.to)?.at;
    if (at === HELD_OUT) return holdOut;
    if (at === "c") return turnCrank(this.#turned);
    if (at !== undefined && (TYPISTS as readonly string[]).includes(at)) return type(clock, 1);
    return shift.cups.has(who) ? carry : undefined;
  }

  #walkEchoes(shift: Shift, { clock, guests }: Now): void {
    for (const guest of guests) {
      const pose = this.#poseOf(guest.id, shift, clock);
      this.#live.bend(guest, (skeleton) => {
        pose?.(skeleton);
        this.#size = guest.isYou ? skeleton.root.scale.y : this.#size;
        this.#movesOf(guest.id).record(clock, guest.at, guest.turn, skeleton);
      });
    }
    const you = guests.find(({ isYou }) => isYou);
    for (let i = 0; i < MOST_GUESTS; i += 1) {
      for (let nth = 1; nth <= MOST_SELVES; nth += 1) {
        const guest = guests[i];
        const then = clock - nth * ECHO;
        const moves = guest && nth <= shift.selves ? this.#movesOf(guest.id) : null;
        const presence = moves?.at(then);
        this.#live.cast(`echo${i}${nth}`, guest && moves && presence && !(you && near(you.at, [presence.at[0], presence.at[2]], SAME_SPOT)) ? { like: guest.id, place: standAt(presence.at, 0, presence.size), bend: (skeleton) => moves.replay(then, skeleton) } : null);
      }
    }
  }

  #pourCoffee(shift: Shift, { clock, guests }: Now): void {
    const { clerks } = this.#plan;
    const you = guests.find(({ isYou }) => isYou);
    const aside = Math.min(1, Math.max(0, shift.thirdGateSince === null ? 0 : (clock - shift.thirdGateSince) / 1.6));
    clerks.forEach(([across, out], i) => {
      const side = i === 0 ? -1 : 1;
      const at: Vec = [across - aside * (i === 1 ? 1.1 : 0.2), 0, out + aside * (side * 2.55 - out)];
      const turn = -QUARTER * (1 - aside) + aside * (side > 0 ? Math.PI : 0);
      const hand = inHand(at, turn, HAND.offering);
      this.#live.cast(`clerk${i}`, you ? { like: you.id, place: standAt(at, turn, this.#size), bend: aside > 0 && aside < 1 ? shuffle(clock) : holdOut } : null);
      this.#live.move(`saucer${i}`, { asset: "saucer", at: hand });
      this.#live.move(`cup${i}`, { asset: "cup", at: shift.drinksUntil[i]! > clock || shift.thirdGateSince !== null ? [hand[0], hand[1] + 0.016, hand[2]] : HIDDEN });
    });
    const carried = guests.filter(({ id }) => shift.cups.has(id)).map(({ id, at, turn }) => inHand(at, turn, shift.holds.some((hold) => hold.who === id && hold.at === HELD_OUT && hold.to === Infinity) ? HAND.offering : HAND.carrying));
    const cups = [...carried, ...this.#offered(shift, clock).map(({ at }) => at)];
    for (let i = clerks.length; i < MOST_CUPS; i += 1) this.#live.move(`cup${i}`, { asset: "cup", at: cups[i - clerks.length] ?? HIDDEN });
  }

  #seatTheOther(shift: Shift, { clock, guests }: Now): void {
    const { sitter: [across, out] } = this.#plan;
    const you = guests.find(({ isYou }) => isYou);
    if (!you) return;
    const since = shift.doneSince === null ? -1 : clock - shift.doneSince;
    const isGone = shift.ticketSince !== null && clock > shift.ticketSince + 4;
    const isClose = near(you.at, [across, out], STAYS_AWAY);
    const turned = Math.min(1, Math.max(0, (since - 0.8) / 2));
    const hasRisen = since > 0.8;
    const at: Vec = hasRisen ? [across - 0.55 * turned, 0, out] : [across, 0, out];
    const turn = QUARTER - Math.PI * turned * turned * (3 - 2 * turned);
    const bend = hasRisen ? (turned < 1 ? shuffle(clock) : shift.ticketSince === null ? holdOut : rest) : sit(isClose ? askToWait(clock) : type(clock, 1));
    this.#live.cast("sitter", isGone ? null : { like: you.id, place: standAt(at, turn, this.#size), bend });
    this.#live.move("ticket", { asset: "ticket", at: turned === 1 && shift.ticketSince === null ? inHand(at, turn, HAND.offering) : HIDDEN, turn: turn + Math.PI });
  }

  #nextDoor({ isFirstPassed, isSecondPassed, isAcross }: Shift): Vec {
    const { gates, gap, sitter } = this.#plan;
    if (isAcross) return [sitter[0] + 1.05, 0.76, sitter[1] + 0.62];
    if (isSecondPassed) return [gap[1] + 1.2, 0, 0.7];
    return isFirstPassed ? [gates[1] + 1.2, 0, -0.65] : [gates[0] + 1.2, 0, 0.6];
  }

  #shakeDust({ clock, overhead }: Now): void {
    const { office } = this.#plan;
    const [hallX, hallY, hallW, hallH] = this.#hall;
    if (Math.floor(clock * 1.8) !== Math.floor(this.#before * 1.8)) {
      const walkers = overhead.map(([x, z]): Vec => [(hallX + hallW) * 0.04 - x, CEILING, z - (hallY + hallH / 2) * 0.04]).filter(([across]) => across > 0.5 && across < office.length - 0.5);
      const walker = walkers[Math.floor(clock * 1.8) % Math.max(1, walkers.length)];
      if (walker) {
        this.#dust = [{ at: walker, since: clock }, ...this.#dust].slice(0, MOST_DUST);
        this.#live.play(STEP_OVERHEAD, walker);
      }
    }
    for (let i = 0; i < MOST_DUST; i += 1) {
      const fall = this.#dust[i];
      const age = fall ? clock - fall.since : Infinity;
      this.#live.move(`dust${i}`, { asset: "dust", at: fall && age < 1.4 ? [fall.at[0], CEILING - 0.3 - 1.9 * age * age, fall.at[2]] : HIDDEN, scale: [1 + age, 1, 1 + age] });
    }
  }

  #ring(shift: Shift, clock: number): void {
    const hasBegun = ({ from }: Span) => from > this.#before && from <= clock;
    if (this.#before < 0) return;
    for (const name of Object.keys(this.#plan.stands) as Stand[]) {
      const [across, out] = this.#plan.stands[name];
      const own = shift.holds.some((hold) => hold.at === name && hasBegun(hold));
      const isEcho = echoesOf(shift.holds, name, shift.selves).some(hasBegun);
      if (own || isEcho) this.#live.play(chime(NOTES[name], !own), [across, 0.2, out]);
    }
    if (shift.urnReadyAt > clock && shift.urnReadyAt - 50 > this.#before && shift.urnReadyAt - 50 <= clock) this.#live.play(POURS, [this.#plan.urn[0], 1, this.#plan.urn[1]]);
  }

  #sing(shift: Shift): void {
    this.#live.sing("drone", 0.8);
    this.#live.sing("clockwork", shift.doneSince === null ? 0.35 + shift.typing.length * 0.15 : 0);
    this.#live.sing("answer", shift.isFirstPassed ? 0.75 : 0.4);
    this.#live.sing("canon", shift.isSecondPassed ? 0.75 : 0);
    this.#live.sing("home", shift.doneSince === null ? 0 : 0.9);
  }
}

export default {
  lender: null,
  next: ["last_train"],
  brief: (upstairs) => writeSketch(sketchOffice(upstairs)),
  furnish(brief) {
    const plan = read(brief);
    const { office, gates, gap, stands, urn, clerks, tables, sitter } = plan;
    const { length, half } = office;
    const { pieces, grounds } = dressShift(plan);
    const lamp = (at: Vec, reach: number, color: number, strength: number) => ({ at, reach, color, strength });
    const names = Object.keys(stands) as Stand[];
    const cracks = [stands.p[0] + 1.6, (gates[0] + gates[1]) / 2 + 1, gates[1] + 1.2, (gap[0] + gap[1]) / 2].map((across, i): Shaft => ({ from: [across, CEILING + 0.4, i % 2 ? 0.9 : -0.7], to: [across + 0.5, 0, i % 2 ? 0.4 : -0.2], wide: 0.9, color: 0xa9cbe0, strength: 0.4 }));
    return {
      arrivals: { start: { at: [0.9, 0, 0], turn: QUARTER }, lift: { at: [0.9, 0, 0], turn: QUARTER } },
      air: AIR,
      spaces: grounds.map(({ x0, x1, z0, z1 }) => ({ from: [x0, -DOWN.depth, z0], to: [x1, CEILING, z1], echo: 1.4 })),
      floors: grounds.map((quad) => flat(quad, 0)),
      walls: [
        { from: [-0.2, 0, -1], to: [0, 2, 1] },
        ...plan.walls.map((run) => blockOf(quadOf(run), CEILING)),
        ...plan.buried.map(({ door, side, quad }) => blockOf({ x0: door[0], x1: door[1], z0: side > 0 ? half - 0.1 : quad.z1, z1: side > 0 ? quad.z0 : -half + 0.1 }, 2)),
      ],
      gates: {
        gate0: blockOf({ x0: gates[0] - 0.08, x1: gates[0] + 0.08, z0: -half, z1: half }, GATE.high),
        gate1: blockOf({ x0: gates[1] - 0.08, x1: gates[1] + 0.08, z0: -half, z1: half }, GATE.high),
        gate2: blockOf({ x0: gates[2] - 0.08, x1: gates[2] + 0.08, z0: -half, z1: half }, GATE.high),
        clerks: blockOf({ x0: clerks[0]![0] - 0.25, x1: gates[2], z0: -1.6, z1: 1.6 }, 1.8),
        ropes: blockOf({ x0: gap[0], x1: gap[1], z0: -DECK.wide / 2, z1: -DECK.wide / 2 + 0.05 }, 1),
      },
      footings: { deck: flat(deckQuad(plan, 0), 0), bridge: flat(bridgeQuad(plan), 0.03) },
      pieces,
      borrowed: [],
      moving: {
        gate0: { asset: "gate", at: [gates[0], 0, 0], turn: QUARTER },
        gate1: { asset: "gate", at: [gates[1], 0, 0], turn: QUARTER },
        gate2: { asset: "gate", at: [gates[2], 0, 0], turn: QUARTER },
        deck: { asset: "deck", at: [gap[0] + DECK.long / 2, 0, 0] },
        bridge: { asset: "plank", at: HIDDEN },
        arm: { asset: "crank_arm", at: HIDDEN },
        hand: { asset: "clock_hand", at: HIDDEN },
        flap: { asset: "flap_1", at: HIDDEN },
        ticket: { asset: "ticket", at: HIDDEN },
        ...numbered("glow", names.length, (i) => ({ asset: "prints_glow", at: [stands[names[i]!][0], 0.012, stands[names[i]!][1]] as Vec, turn: QUARTER, tint: DARK })),
        ...numbered("cup", MOST_CUPS, () => ({ asset: "cup", at: HIDDEN })),
        ...numbered("saucer", clerks.length, () => ({ asset: "saucer", at: HIDDEN })),
        ...numbered("dust", MOST_DUST, () => ({ asset: "dust", at: HIDDEN })),
      },
      panes: [],
      seats: {},
      keys: {},
      lights: [
        lamp([0.4, 2.1, 0], 8, 0xbfd6e4, 3),
        lamp([stands.p[0], 2.3, stands.p[1] - 0.3], 5, 0xb4d2e6, 3),
        lamp([(gates[0] + gates[1]) / 2, 2.4, 0], 8, 0xa9c4e8, 1.8),
        lamp([urn[0] + 0.3, 2.1, urn[1] + 0.7], 8, 0xffb060, 6),
        lamp([(gap[0] + gap[1]) / 2, -3.2, 0], 9, 0x6fd6c8, 3.4),
        ...tables.map(([across, out]) => lamp([across, PENDANT - 0.08, out], 3.2, 0xb4d2e6, 1.1)),
        lamp([sitter[0] + 0.85, 1.25, sitter[1] - 0.6], 12, 0xffb95e, 7.5),
        lamp([length - 0.8, 2.3, -half + 0.8], 4, 0x86a0c8, 0.7),
      ],
      shafts: [...cracks, ...tables.map(([across, out]): Shaft => ({ from: [across, PENDANT, out], to: [across, 0.7, out], wide: 1.5, color: 0xb4d2e6, strength: 0.32 }))],
      voices: VOICES,
    };
  },
  run: (live) => new LiveShift(live),
} satisfies Elsewhere<ShiftNames>;
