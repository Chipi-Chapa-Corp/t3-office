import * as THREE from "three";
import type { Air, Block, Elsewhere, LiveElsewhere, Names, Now, Shaft, Space } from "../../elsewhere/elsewhere.ts";
import type { Guest, Piece } from "../../venues/venue.ts";
import { flat } from "../../world/floors.ts";
import type { Vec } from "../../world/sculptor.ts";
import { Guide } from "../guide.ts";
import { Moves } from "../moves.ts";
import { chime, GATE_FALLS, LIFT_BELL, PLANK_FALLS, strike } from "../other_office/sounds.ts";
import { berthAt, type Berth, berthsOf, CARRIAGES, type Carriage, carryOver, LENGTH, type Train } from "./carriages.ts";
import { BEANSTALK, CLOCK, coachStands, DOOR_AT, dressNoon, dressRoof, dressStation, dressTerminus, dressTrain, inTown, LAMPS_ALONG, lampOf, middleOf, NOON_PIECES, PASSER, PLATFORM, ROOF, TABLE_OUT, TERMINUS, THERMOS, TOY_UP, toySpot, TRAIN_STANDS } from "./dress.ts";
import { BELONGINGS, type Belonging, DEEDS, find, FIRST_RIDE, isWithinReach, type Journey, lift, readJourney, readRide, setDown, writeRide } from "./journey.ts";
import { COACH, CONDUCTOR, GREAT_CLOCK, INSIDE, STATION, TABLE, TOY } from "./sizes.ts";
import { MATCHES, MOON, onStreet, TOWN, TOWN_ON_TABLE, townAt } from "./townPlan.ts";
import { VOICES } from "./voices.ts";

const QUARTER = Math.PI / 2;
const HALF = INSIDE.wide / 2;
const DOORWAY = 0.45;
const CAB = { long: 4.4 } as const;
const HIDDEN: Vec = [0, -60, 0];
const ARM = 1.15;
const TELL_AGAIN = 1.2;
const PASSES_AFTER = 1.1;
const [MOST_RAIN, MOST_STREAKS, MOST_TUNNEL, MOST_GIANTS] = [14, 10, 8, 4] as const;
const FALLS_AT = 7;
const SHY = 3.2;
const RUSHES_AT = 24;
const PULSE = { beats: 16, lit: 8 } as const;
const GIANT = 1 / TOY.scale;
const ARRIVES = { shakes: 5.5, over: 7 } as const;
const WALKER = { ahead: 5.5, front: -2.2 } as const;
const KNOCKS_ON_ROOF = strike([[92, 0.3, 0.14, 61], [230, 0.07, 0.06]], "triangle");
const HANDLE_BREAKS = strike([[1760, 0.12, 0.3], [2490, 0.07, 0.22], [310, 0.2, 0.1]], "square");
const HOOKS = { cap: [1.4, 1.86, HALF - 0.16], coffee: [3.75, 1.02, -0.95], key: [3.62, 1.05, 0.5] } as const satisfies Record<Belonging, Vec>;
const ASSET_OF: Readonly<Record<Belonging, string>> = { cap: "uniform_cap", coffee: "thermos", key: "cab_key" };
const BRAKE: Vec = [3.62, 1, 0.2];

type Numbered<Name extends string> = `${Name}${number}`;

interface TrainNames extends Names {
  readonly moving: Numbered<"hand" | "rain" | "streak" | "tunnel" | "toy" | "giant_town" | "giant_shell"> | (typeof NOON_PIECES)[number] | "toy_engine" | "giant_table" | "passer" | "conductor" | "conductor_arm" | "conductor_cap" | "old_ticket" | "brake" | Belonging;
  readonly gate: "conductor" | "engine";
  readonly footing: Numbered<"berth">;
  readonly voice: keyof typeof VOICES;
  readonly arrival: "platform" | "aboard" | "roof" | "field" | "terminus";
}

const numbered = <Name extends string, Value>(name: Name, count: number, value: (i: number) => Value) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`${name}${i}`, value(i)])) as Record<Numbered<Name>, Value>;

const BLINDS = 0.9;

const gloom = (color: number, from: number, to: number, strength: number, ambient: number, edge = 0, moon = 0): Air => ({ edge: { color: 0x9fc0d8, strength: edge }, dark: 1, moon, colour: 0.78, fog: { color, from, to }, ambient: { color: ambient, strength } });
const AIRS = {
  platform: gloom(0x0b1210, 14, 120, 0.28, 0x8aa3a6, 0.4),
  carriage: gloom(0x050608, 9, 62, 0.5, 0xa8937f),
  dim: gloom(0x030406, 3, 22, 0.12, 0x5a6a86),
  asleep: gloom(0x030407, 5, 34, 0.12, 0x6f84a8),
  night: gloom(0x0a1020, 26, 95, 0.55, 0x8ea4d8, 1, 1),
  glare: { ...gloom(0xffffff, 0.4, 16, 7, 0xffffff), colour: 1 },
  noon: { ...gloom(0xfff0cf, 26, 170, 2.4, 0xfff0d0), colour: 1.08 },
  giants: gloom(0x120c07, 40, 300, 0.4, 0xc09a72),
  roof: gloom(0x1a2a3e, 14, 120, 1.3, 0x8fa6cc, 1.4, 1),
  terminus: gloom(0x070a12, 30, 210, 0.3, 0x9db0dc, 0.6, 0.5),
} as const;

const near = (at: Vec, [across, , out]: Vec, reach = ARM) => Math.hypot(at[0] - across, at[2] - out) < reach;
const isAt = ([, , out]: Vec, place: number) => Math.abs(out - place) < 12;
const conductorPost = (bench: Berth): Vec => [bench.to - 0.75, 0, 0];
const conductorSeat = (bench: Berth): Vec => [bench.to - 1.9, 0, 0.98];

let lastSeen: { readonly copy: string; readonly train: Train } | null = null;

class LiveTrain {
  readonly #live: LiveElsewhere<TrainNames>;
  readonly #ride;
  readonly #berths: readonly Berth[];
  readonly #moves = new Map<string, Moves>();
  readonly #told = new Map<string, number>();
  readonly #guide = new Guide();
  #size = 1;
  #pull = 0;
  #before = -Infinity;
  #carried: number | null = null;
  #walker = WALKER.front - 20;
  #isRestarting = false;
  #noonSince: number | null = null;

  constructor(live: LiveElsewhere<TrainNames>) {
    this.#live = live;
    this.#ride = readRide(live.brief);
    this.#berths = berthsOf(this.#ride.train);
    for (const piece of NOON_PIECES) live.show(piece, false);
    if (lastSeen?.copy === live.copy) this.#carried = 0;
    this.#berths.forEach((berth, i) => {
      if (berth.weather.isEndless) live.lay(`berth${i}`, { ...floorOf(berth), drift: () => ({ across: this.#pull, out: 0 }) });
    });
  }

  step(now: Now): void {
    const { clock, guests } = now;
    const journey = readJourney(this.#ride, this.#live.log.read(), clock);
    const you = guests.find(({ isYou }) => isYou);
    if (you && this.#carried !== null) {
      const by = isAt(you.at, 0) ? carryOver(berthsOf(lastSeen!.train), this.#berths, you.at[0]) : 0;
      if (by !== 0) this.#live.shift([by, 0, 0]);
      this.#carried = null;
    }
    lastSeen = { copy: this.#live.copy, train: this.#ride.train };
    if (journey.wanted && !this.#isRestarting) this.#live.log.restart(writeRide({ ...journey, train: journey.wanted }));
    this.#isRestarting = journey.wanted !== null;
    if (this.#isRestarting) return;
    if (!you) return;
    const berth = isAt(you.at, 0) ? berthAt(this.#berths, you.at[0]) : null;
    const isLit = Math.floor(now.beat % PULSE.beats) < PULSE.lit;
    this.#pull = berth?.weather.isEndless && isLit && Math.sin(you.turn) > 0.2 ? -you.speed * Math.sin(you.turn) : 0;
    this.#turnHands(you.at, clock);
    this.#followOutside(you, clock);
    this.#rush(you.at, berth, journey, clock);
    this.#pour(you.at, berth, clock);
    this.#employConductor(journey, now);
    this.#layToys(journey, guests, clock);
    this.#showGiants(berth, journey, now);
    this.#walkOnRoof(you, journey, now);
    this.#layBelongings(journey);
    this.#act(you, berth, journey, clock);
    this.#sing(you.at, berth, journey);
    this.#breathe(you.at, berth, journey, isLit, clock);
    this.#live.lead(this.#guide.lead(this.#nextDoor(you.at), -QUARTER, clock));
    this.#arrive(you, journey, clock);
    this.#before = clock;
  }

  #tell(what: string, clock: number): void {
    if (clock - (this.#told.get(what) ?? -Infinity) < TELL_AGAIN) return;
    this.#told.set(what, clock);
    this.#live.log.tell(what);
  }

  #nextDoor(you: Vec): Vec {
    if (isAt(you, PLATFORM.out)) return [DOOR_AT + 0.5, 0, PLATFORM.out + STATION.edge + 0.55];
    if (isAt(you, ROOF.out)) return [WALKER.front + 0.9, 0.03, ROOF.out];
    if (isAt(you, TERMINUS.out)) return [0.6, 0, TERMINUS.out - 2.6];
    const doors = this.#berths.map(({ to }) => to + LENGTH.gangway / 2);
    const ahead = doors.findLast((door) => door > you[0] + SHY);
    const isLast = you[0] > this.#berths[0]!.from - SHY || ahead === undefined;
    return isLast ? [middleOf(this.#berth("model")) - 1.45, TABLE.high, TABLE_OUT + 0.2] : [ahead, 0, 0];
  }

  #berth(carriage: Carriage): Berth {
    return this.#berths.find((berth) => berth.carriage === carriage)!;
  }

  #turnHands(you: Vec, clock: number): void {
    const toYou = Math.atan2(you[2] - CLOCK[2], CLOCK[1] - 1.5 - you[1]);
    for (let i = 0; i < GREAT_CLOCK.hands; i += 1) {
      const isRed = i === GREAT_CLOCK.hands - 1;
      const own = Math.floor(clock * (0.5 + i * 0.13)) * (0.11 + i * 0.037) * (i % 2 ? 1 : -1);
      const isNoticing = Math.sin(clock * 0.35) > 0.2 || Math.hypot(you[0] - CLOCK[0], you[2] - CLOCK[2]) < 7;
      const angle = isNoticing ? Math.PI + toYou + (i - 6) * 0.045 : own;
      for (const side of [0, 1] as const) {
        this.#live.move(`hand${i * 2 + side}`, { asset: isRed ? "red_hand" : i % 3 ? "long_hand" : "short_hand", at: [CLOCK[0] + (side ? -0.2 : 0.2) + (side ? -1 : 1) * i * 0.004, CLOCK[1], CLOCK[2]], turn: side ? -QUARTER : QUARTER, roll: side ? angle : -angle });
      }
    }
  }

  #followOutside(you: Now["guests"][number], clock: number): void {
    const across = this.#moves.get(you.id)?.at(clock - PASSES_AFTER)?.at[0];
    const slot = across === undefined ? -1 : this.#ride.train.findIndex((_, i) => Math.abs(across - coachStands(i)) < PASSER.shows);
    this.#live.move("passer", { asset: "passer", at: isAt(you.at, PLATFORM.out) && slot >= 0 ? [across!, PASSER.up, PASSER.out] : HIDDEN });
  }

  #isOpenOutside(berth: Berth | null, { lifted }: Journey): boolean {
    return berth?.carriage === "model" || (lifted !== null && berth !== null);
  }

  #rush(you: Vec, berth: Berth | null, journey: Journey, clock: number): void {
    const isOnRoof = isAt(you, ROOF.out);
    const isShown = (berth !== null && berth.carriage !== "field" && !this.#isOpenOutside(berth, journey)) || isOnRoof;
    const [base, up] = isOnRoof ? [ROOF.out, -2.9] : [0, 0];
    const run = clock * RUSHES_AT;
    const middle = Math.round(you[0] / 8) * 8;
    for (let i = 0; i < MOST_TUNNEL; i += 1) this.#live.move(`tunnel${i}`, { asset: "tunnel", at: isShown ? [middle + (i - MOST_TUNNEL / 2) * 8 + 8 - (run % 8), up, base] : HIDDEN });
    for (let i = 0; i < MOST_STREAKS; i += 1) {
      const x = ((((i * 37) % 60) - run * 1.6) % 60) + 30;
      this.#live.move(`streak${i}`, { asset: "streak", at: isShown ? [you[0] + (x < -30 ? x + 60 : x), up + 1.9 + (i % 3) * 0.2, base + (i % 2 ? 2.35 : -2.35)] : HIDDEN });
    }
  }

  #pour(you: Vec, berth: Berth | null, clock: number): void {
    const { isWet, isUpsideDown } = berth?.weather ?? { isWet: false, isUpsideDown: false };
    const middle = berth ? Math.min(berth.to - INSIDE.section * 3.5, Math.max(berth.from + INSIDE.section * 1.5, Math.round(you[0] / INSIDE.section) * INSIDE.section)) : 0;
    for (let i = 0; i < MOST_RAIN; i += 1) {
      const fallen = ((clock * FALLS_AT) / INSIDE.high + i * 0.37) % 1;
      const across = middle + (Math.floor(i / 2) - 2) * INSIDE.section;
      const up = (isUpsideDown ? fallen : 1 - fallen) * INSIDE.high - (i % 2) * INSIDE.high;
      const isInside = berth !== null && across - INSIDE.section / 2 > berth.from - 0.1 && across + INSIDE.section / 2 < berth.to + 0.1;
      this.#live.move(`rain${i}`, { asset: "rainfall", at: isWet && isInside ? [across, up, 0] : HIDDEN });
    }
  }

  #employConductor({ hasShown, shownSince, fourthShownSince }: Journey, { clock, beat }: Now): void {
    const bench = this.#berth("bench");
    const [post, seat] = [conductorPost(bench), conductorSeat(bench)];
    const isAsleep = bench.weather.isAsleep;
    const aside = hasShown ? Math.min(1, shownSince === null ? 1 : Math.max(0, (clock - shownSince - 3) / 2)) : 0;
    const isAwed = hasShown && aside < 1;
    const isPuzzled = fourthShownSince !== null && clock - fourthShownSince < 7;
    const at: Vec = [post[0] + (seat[0] - post[0]) * aside, 0, seat[2] * aside];
    const turn = -QUARTER;
    const stroke = isAsleep || isAwed || isPuzzled ? 0.75 : -0.35 + Math.abs(((beat / 2) % 2) - 1) * 0.9;
    const body = new THREE.Matrix4().makeRotationY(turn).setPosition(...at).multiply(new THREE.Matrix4().makeRotationX(isAsleep ? 0.2 : isAwed ? 0.42 : 0));
    this.#live.pose("conductor", body);
    this.#live.pose("conductor_arm", body.clone().multiply(new THREE.Matrix4().makeRotationX(stroke).setPosition(CONDUCTOR.shoulder[0], CONDUCTOR.shoulder[1], 0)));
    const cap = isAwed ? new THREE.Matrix4().makeRotationX(1.1).setPosition(0.12, 1.15, 0.24) : new THREE.Matrix4().makeRotationX(isAsleep ? 0.45 : 0).setPosition(0, CONDUCTOR.head + 0.02, isAsleep ? 0.05 : 0);
    this.#live.pose("conductor_cap", body.clone().multiply(cap));
    this.#live.bar("conductor", !hasShown);
  }

  #layToys({ lifted, arrivedSince }: Journey, guests: Now["guests"], clock: number): void {
    const bearer = guests.find(({ id }) => id === lifted?.by);
    const sway = Math.sin(clock * 6) * 0.0012;
    this.#ride.train.forEach((carriage, slot) => {
      const [x, up, out] = toySpot(this.#berths, slot);
      const isLifted = lifted?.carriage === carriage && bearer;
      const at: Vec = isLifted ? [bearer.at[0] + Math.sin(bearer.turn) * 0.45, 1.22, bearer.at[2] + Math.cos(bearer.turn) * 0.45] : [x, up + (slot % 2 ? sway : -sway), out];
      this.#live.move(`toy${CARRIAGES.indexOf(carriage)}`, { asset: "toy_coach", at, scale: [TOY.scale, TOY.scale, TOY.scale] });
    });
    const [x, up, out] = toySpot(this.#berths, 0);
    const raised = arrivedSince === null ? 0 : Math.min(0.5, (clock - arrivedSince) * 0.25);
    this.#live.move("toy_engine", { asset: "engine", at: [x + (6.5 + LENGTH.gangway + COACH.long / 2) * TOY.scale, up + raised, out], scale: [TOY.scale, TOY.scale, TOY.scale] });
  }

  #showGiants(berth: Berth | null, journey: Journey, { clock, guests }: Now): void {
    const isOpen = this.#isOpenOutside(berth, journey);
    const model = this.#berth("model");
    const slot = berth ? this.#ride.train.indexOf(berth.carriage) : 0;
    const toy = toySpot(this.#berths, slot);
    const enlarge = berth ? new THREE.Matrix4().makeTranslation(middleOf(berth), 0, 0).scale(new THREE.Vector3(GIANT, GIANT, GIANT)).multiply(new THREE.Matrix4().makeTranslation(-toy[0], -toy[1], -toy[2])) : null;
    const place = new THREE.Vector3();
    const big = [GIANT, GIANT, GIANT] as const;
    const enlarged = (asset: string, spot: Vec, tint?: number): Piece => {
      if (!enlarge || !isOpen) return { asset, at: HIDDEN };
      place.set(...spot).applyMatrix4(enlarge);
      return { asset, at: [place.x, place.y, place.z], scale: big, ...(tint === undefined ? {} : { tint }) };
    };
    this.#live.move("giant_table", enlarged("model_table", [middleOf(model), -0.012, toy[2] - 0.22]));
    townAt([middleOf(model) + TOWN_ON_TABLE[0], TOWN_ON_TABLE[1] - 0.012, toy[2] - 0.22 + TOWN_ON_TABLE[2]], TOY.scale).forEach((piece, i) => {
      const { at, scale } = enlarged(piece.asset, piece.at);
      this.#live.move(`giant_town${i}`, { ...piece, at, ...(scale ? { scale: TOWN[i]!.scale ?? [1, 1, 1] } : {}) });
    });
    for (let i = 0; i < 5; i += 1) this.#live.move(`giant_shell${i}`, enlarged("shell", [model.from + (i + 0.5) * INSIDE.section, 0, 0], 0x2f3d33));
    const players = guests.filter(({ at }) => isAt(at, 0) && berthAt(this.#berths, at[0])?.carriage === "model");
    for (let i = 0; i < MOST_GIANTS; i += 1) {
      const guest = players[i];
      const moves = guest && this.#moves.get(guest.id);
      const now = moves?.at(clock - 0.08);
      this.#live.cast(`giant${i}`, isOpen && enlarge && guest && moves && now ? { like: guest.id, place: enlarge.clone().multiply(new THREE.Matrix4().makeScale(now.size, now.size, now.size).setPosition(...now.at)), bend: (skeleton) => moves.replay(clock - 0.08, skeleton) } : null);
    }
    for (const guest of guests) {
      const isHandling = journey.lifted?.by === guest.id;
      this.#live.bend(guest, (skeleton) => {
        if (isHandling) {
          skeleton.rightArm.rotation.set(-1.2, 0, 0);
          skeleton.rightElbow.rotation.x = -0.3;
        }
        if (guest.isYou) this.#size = skeleton.root.scale.y;
        const moves = this.#moves.get(guest.id) ?? new Moves(12);
        this.#moves.set(guest.id, moves);
        moves.record(clock, guest.at, guest.turn, skeleton);
      });
    }
  }

  #walkOnRoof(you: Now["guests"][number], journey: Journey, { clock, dt }: Now): void {
    const isOnRoof = isAt(you.at, ROOF.out);
    const isInTrain = isAt(you.at, 0) && you.at[0] < 0;
    if (isInTrain) {
      const steps = this.#moves.get(you.id)?.at(clock - 1.2);
      const [now, before] = [steps?.at[0] ?? 0, this.#moves.get(you.id)?.at(clock - 1.5)?.at[0] ?? 0];
      const isStepping = Math.abs(now - before) > 0.25 && Math.floor(clock * 2.6) !== Math.floor(this.#before * 2.6);
      if (isStepping && !journey.found.includes("cap")) this.#live.play(KNOCKS_ON_ROOF, [now, 2.7, 0]);
    }
    if (!isOnRoof || journey.found.includes("cap")) {
      this.#live.cast("walker", null);
      return;
    }
    const goal = Math.min(WALKER.front, Math.max(this.#walker, you.at[0] + WALKER.ahead));
    const step = Math.min(goal - this.#walker, 7 * dt);
    this.#walker += step;
    const isCornered = this.#walker >= WALKER.front - 0.01;
    const stride = Math.sin(this.#walker * 2.6) * (step > 0 ? 0.45 : 0);
    const place = new THREE.Matrix4().makeRotationY(isCornered ? -QUARTER : QUARTER).scale(new THREE.Vector3(this.#size, this.#size, this.#size)).setPosition(this.#walker, 0.03, ROOF.out);
    this.#live.cast("walker", {
      like: you.id,
      place,
      bend: ({ leftLeg, rightLeg, leftKnee, rightKnee, rightArm, rightElbow }) => {
        leftLeg.rotation.x = -stride;
        rightLeg.rotation.x = stride;
        leftKnee.rotation.x = Math.max(0, -stride) * 1.2;
        rightKnee.rotation.x = Math.max(0, stride) * 1.2;
        rightArm.rotation.x = isCornered ? -1.15 : 0;
        rightElbow.rotation.x = isCornered ? -0.3 : 0;
      },
    });
  }

  #layBelongings({ found, hasBraked, fourthTaken }: Journey): void {
    const { train } = this.#ride;
    const kitchen = this.#berth("kitchen");
    const bench = this.#berth("bench");
    const spots: Readonly<Record<Belonging, Piece>> = {
      cap: this.#walker >= WALKER.front - 0.01 ? { asset: "uniform_cap", at: [WALKER.front - 0.62, 1.2, ROOF.out + 0.19] } : { asset: "uniform_cap", at: [this.#walker, 1.72 * this.#size, ROOF.out], turn: QUARTER },
      key: isWithinReach("key", train) ? { asset: "cab_key", at: [conductorSeat(bench)[0] - 0.24, 0.95, conductorSeat(bench)[2] + 0.12] } : { asset: "cab_key", at: HIDDEN },
      coffee: isWithinReach("coffee", train) ? { asset: "thermos", at: [middleOf(kitchen) + THERMOS[0], 0.06, -THERMOS[2]], roll: QUARTER } : { asset: "thermos", at: [middleOf(kitchen) + THERMOS[0], THERMOS[1], THERMOS[2]] },
    };
    for (const thing of BELONGINGS) this.#live.move(thing, found.includes(thing) ? { asset: ASSET_OF[thing], at: HOOKS[thing] } : spots[thing]);
    this.#live.move("brake", { asset: "brake", at: hasBraked ? [BRAKE[0] - 0.3, 0.02, BRAKE[2] - 0.6] : BRAKE, roll: hasBraked ? QUARTER : 0 });
    this.#live.move("old_ticket", { asset: "old_ticket", at: fourthTaken ? HIDDEN : [bench.from + 1.95, 0.49, -1.16], turn: 0.5 });
    this.#live.bar("engine", !found.includes("key"));
  }

  #act(you: Now["guests"][number], berth: Berth | null, journey: Journey, clock: number): void {
    const { at, id } = you;
    const { found, hasShown, hasBraked, lifted, fourthTaken, arrivedSince } = journey;
    const { train } = this.#ride;
    const offer = (spot: Vec, verb: string, press: () => void, reach = ARM) => {
      if (near(at, spot, reach)) this.#live.offer({ at: spot, verb, press });
    };
    const say = (what: string) => () => this.#live.log.tell(what);
    if (isAt(at, PLATFORM.out)) offer([DOOR_AT, 1.1, PLATFORM.out + STATION.edge + 0.2], "Board the train", () => this.#live.wake("aboard"), 1.25);
    if (isAt(at, ROOF.out)) {
      if (this.#walker >= WALKER.front - 0.01 && !found.includes("cap")) offer([WALKER.front - 0.6, 1.2, ROOF.out], "Take the cap", say(find("cap")), 1.6);
      if (found.includes("cap")) this.#live.offer({ at: [at[0], 0.8, at[2]], verb: "Climb down", press: () => this.#live.wake("field") });
    }
    if (!isAt(at, 0)) return;
    const bench = this.#berth("bench");
    const post = conductorPost(bench);
    const facing: Vec = [post[0] - 0.5, 1.2, 0];
    if (!hasShown) offer(facing, "Show the Ticket", say(DEEDS.show), 1.7);
    if (fourthTaken === id && !hasShown) offer([facing[0], 1.1, 0.35], "Show the other ticket", say(DEEDS.showFourth), 1.7);
    if (!fourthTaken) offer([bench.from + 1.95, 0.6, -0.95], "Pick up the old ticket", say(DEEDS.fourth), 1.2);
    if (isWithinReach("key", train) && !found.includes("key")) offer([conductorSeat(bench)[0] - 0.2, 1, 0.75], "Borrow the key", say(find("key")));
    if (isWithinReach("coffee", train) && !found.includes("coffee")) offer([middleOf(this.#berth("kitchen")) + THERMOS[0], 0.2, 0.9], "Take the coffee", say(find("coffee")));
    if (isWithinReach("cap", train) && !found.includes("cap")) offer([middleOf(this.#berth("field")), 1.2, BEANSTALK - 0.25], "Climb", () => {
      this.#walker = WALKER.front - 40;
      this.#live.wake("roof");
    });
    if (found.length === BELONGINGS.length && !hasBraked) offer([BRAKE[0] - 0.4, 1.2, BRAKE[2]], "Pull the brake", () => {
      this.#live.log.tell(DEEDS.brake);
      this.#live.play(HANDLE_BREAKS, BRAKE);
    });
    if (berth?.carriage !== "model" || arrivedSince !== null) return;
    if (hasBraked) {
      const [x, up, out] = toySpot(this.#berths, 0);
      offer([x + TOY.pitch, up + 0.1, out + 0.5], "Lift the engine off the rails", say(DEEDS.liftEngine), 1);
    }
    train.forEach((carriage, slot) => {
      const [x, up, out] = toySpot(this.#berths, slot);
      const spot: Vec = [x, up + 0.1, out + 0.5];
      if (!lifted) offer(spot, `Lift ${NAMES[carriage]}`, () => this.#tell(lift(carriage), clock), 0.75);
      else if (lifted.by === id) offer(spot, "Set it down here", () => this.#tell(setDown(slot), clock), 0.75);
    });
  }

  #sing(you: Vec, berth: Berth | null, { arrivedSince }: Journey): void {
    const isAboard = isAt(you, 0) || isAt(you, ROOF.out);
    const isOver = arrivedSince !== null || isAt(you, TERMINUS.out);
    this.#live.sing("wheels", isOver ? 0 : isAboard ? 0.9 : 0.12);
    this.#live.sing("brass", isAt(you, ROOF.out) ? 0.9 : 0);
    const slot = berth ? this.#ride.train.indexOf(berth.carriage) : -1;
    this.#ride.train.forEach((carriage, i) => {
      const away = Math.abs(i - slot);
      this.#live.sing(carriage, slot < 0 || isOver ? 0 : away === 0 ? 1 : away === 1 ? 0.4 : 0.14);
    });
  }

  #breathe(you: Vec, berth: Berth | null, journey: Journey, isLit: boolean, clock: number): void {
    const isNoon = berth?.carriage === "field" && !berth.weather.isAsleep;
    if (isNoon !== (this.#noonSince !== null)) {
      this.#noonSince = isNoon ? clock : null;
      for (const piece of NOON_PIECES) this.#live.show(piece, isNoon);
    }
    const air = isAt(you, PLATFORM.out) ? AIRS.platform
      : isAt(you, ROOF.out) ? AIRS.roof
      : isAt(you, TERMINUS.out) ? AIRS.terminus
      : berth?.weather.isEndless && !isLit ? AIRS.dim
      : this.#isOpenOutside(berth, journey) ? AIRS.giants
      : this.#noonSince !== null ? (clock - this.#noonSince < BLINDS ? AIRS.glare : AIRS.noon)
      : berth?.carriage === "field" ? AIRS.night
      : berth?.weather.isAsleep ? AIRS.asleep
      : AIRS.carriage;
    this.#live.breathe(air, air === AIRS.dim || air === AIRS.glare ? 0.25 : air === AIRS.noon ? 3.2 : 0.7);
    this.#berths.forEach((one, i) => this.#live.shine(i, one.weather.isEndless && !isLit ? 0 : lampOf(one).strength));
  }

  #arrive(you: Now["guests"][number], { arrivedSince }: Journey, clock: number): void {
    if (arrivedSince === null || !isAt(you.at, 0)) return;
    const since = clock - arrivedSince;
    const hasPassed = (moment: number) => since >= moment && this.#before - arrivedSince < moment;
    if (hasPassed(0.1)) this.#live.play(GATE_FALLS, you.at);
    if (hasPassed(2.4)) this.#live.play(chime(65, true), you.at);
    if (hasPassed(ARRIVES.shakes)) this.#live.play(PLANK_FALLS, you.at);
    if (hasPassed(ARRIVES.over)) {
      this.#live.play(LIFT_BELL, you.at);
      this.#live.wake("terminus");
      this.#live.rest("terminus");
    }
  }
}

const NAMES: Readonly<Record<Carriage, string>> = { bench: "the benches", rain: "the rain", field: "the field", long: "the long one", kitchen: "the kitchen", ceiling: "the ceiling", model: "this one" };

const wall = ([x0, z0]: readonly [number, number], [x1, z1]: readonly [number, number]): Block => ({ from: [x0, 0, z0], to: [x1, INSIDE.high, z1] });
const alongside = (from: number, to: number, apart: number): Block[] => [wall([from, -apart - 0.1], [to, -apart]), wall([from, apart], [to, apart + 0.1])];
const besideDoor = (across: number): Block[] => [wall([across, -HALF], [across + 0.1, -DOORWAY]), wall([across, DOORWAY], [across + 0.1, HALF])];

const floorOf = ({ from, to }: Berth) => flat({ x0: from, x1: to, z0: -HALF, z1: HALF }, 0);

export default {
  lender: null,
  next: [],
  brief: () => writeRide(FIRST_RIDE),
  furnish(brief) {
    const { train } = readRide(brief);
    const berths = berthsOf(train);
    const rear = berths.at(-1)!;
    const field = berths.find(({ carriage }) => carriage === "field")!;
    const bench = berths.find(({ carriage }) => carriage === "bench")!;
    const roofLong = ROOF.long * (COACH.long + LENGTH.gangway);
    const station = { x0: DOOR_AT - 12, x1: 62, z0: PLATFORM.out + STATION.edge, z1: PLATFORM.out + STATION.deep / 2 };
    const carriageSpace = ({ carriage, from, to }: Berth): Space => (carriage === "field" ? { from: [from, -3, -9], to: [to, 6, 9], echo: 0.2 } : { from: [from, 0, -HALF], to: [to, INSIDE.high, HALF], echo: 0.5 });
    return {
      arrivals: {
        start: { at: [DOOR_AT - 9, 0, PLATFORM.out + 1.6], turn: QUARTER },
        platform: { at: [DOOR_AT - 9, 0, PLATFORM.out + 1.6], turn: QUARTER },
        aboard: { at: [rear.from + 0.8, 0, 0], turn: QUARTER },
        roof: { at: [-roofLong / 2 - 6, 0, ROOF.out], turn: QUARTER },
        field: { at: [middleOf(field), 0, 0], turn: QUARTER },
        terminus: { at: [-4, 0, TERMINUS.out - 3.4], turn: Math.PI - 0.5 },
      },
      air: AIRS.platform,
      spaces: [
        ...berths.map(carriageSpace),
        ...berths.map(({ to }): Space => ({ from: [to, 0, -0.55], to: [to + LENGTH.gangway, 2.2, 0.55], echo: 0.4 })),
        { from: [0, 0, -HALF], to: [4.3, INSIDE.high, HALF], echo: 0.3 },
        { from: [station.x0, 0, station.z0 - 3.8], to: [station.x1, STATION.high + 1, station.z1], echo: 3.6 },
        { from: [-roofLong - 6, -2, ROOF.out - 6], to: [6, 7, ROOF.out + 6], echo: 0 },
        { from: [-40, -8, TERMINUS.out - 60], to: [60, 40, TERMINUS.out + 10], echo: 2.4 },
      ],
      floors: [
        ...berths.map(({ to }) => flat({ x0: to, x1: to + LENGTH.gangway, z0: -0.5, z1: 0.5 }, 0)),
        flat({ x0: 0, x1: 4.3, z0: -HALF, z1: HALF }, 0),
        flat(station, 0),
        flat({ x0: -roofLong, x1: 0, z0: ROOF.out - 0.75, z1: ROOF.out + 0.75 }, 0.03),
        flat({ x0: -9, x1: 1.5, z0: TERMINUS.out - 5.2, z1: TERMINUS.out - 1.6 }, 0),
      ],
      walls: [
        ...berths.flatMap(({ from, to }) => [...alongside(from, to, HALF), ...alongside(to, to + LENGTH.gangway, DOORWAY), ...[from, to - 0.1].flatMap((across) => besideDoor(across))]),
        ...besideDoor(-0.1),
        ...alongside(0, CAB.long, HALF),
        wall([CAB.long - 0.75, -1.15], [CAB.long, 1.15]),
        wall([rear.from - 0.2, -DOORWAY], [rear.from, DOORWAY]),
        wall([station.x0 - 0.2, station.z0], [station.x0, station.z1]),
        wall([station.x1, station.z0], [station.x1 + 0.2, station.z1]),
        wall([station.x0, station.z0 - 0.3], [station.x1, station.z0 - 0.1]),
      ],
      gates: {
        conductor: { from: [bench.to - 1.1, 0, -HALF], to: [bench.to - 0.4, 2, HALF] },
        engine: { from: [-0.12, 0, -0.5], to: [0, 2.1, 0.5] },
      },
      footings: Object.fromEntries(berths.map((berth, i) => [`berth${i}`, floorOf(berth)])) as Record<Numbered<"berth">, ReturnType<typeof floorOf>>,
      pieces: [...dressTrain(berths), ...dressStation(train), ...dressRoof(), ...dressTerminus()],
      borrowed: [],
      moving: {
        ...numbered("hand", GREAT_CLOCK.hands * 2, () => ({ asset: "long_hand", at: HIDDEN })),
        ...numbered("rain", MOST_RAIN, () => ({ asset: "rainfall", at: HIDDEN })),
        ...numbered("streak", MOST_STREAKS, () => ({ asset: "streak", at: HIDDEN })),
        ...numbered("tunnel", MOST_TUNNEL, () => ({ asset: "tunnel", at: HIDDEN })),
        ...numbered("toy", CARRIAGES.length, () => ({ asset: "toy_coach", at: [0, TOY_UP, 0] as Vec })),
        giant_table: { asset: "model_table", at: HIDDEN },
        ...numbered("giant_town", TOWN.length, (i) => ({ ...TOWN[i]!, at: HIDDEN })),
        ...dressNoon(field),
        passer: { asset: "passer", at: HIDDEN },
        ...numbered("giant_shell", 5, () => ({ asset: "shell", at: HIDDEN })),
        toy_engine: { asset: "engine", at: HIDDEN },
        conductor: { asset: "conductor", at: HIDDEN },
        conductor_arm: { asset: "conductor_arm", at: HIDDEN },
        conductor_cap: { asset: "uniform_cap", at: HIDDEN },
        old_ticket: { asset: "old_ticket", at: HIDDEN },
        brake: { asset: "brake", at: BRAKE },
        cap: { asset: "uniform_cap", at: HIDDEN },
        key: { asset: "cab_key", at: HIDDEN },
        coffee: { asset: "thermos", at: HIDDEN },
      },
      panes: [],
      seats: {},
      keys: {},
      lights: [
        ...berths.map(lampOf),
        { at: [bench.to - 1.9, 2.1, 0.2], reach: 3.6, color: 0xffc07a, strength: 2.6 },
        { at: [2.6, 2, 0], reach: 6, color: 0xffb870, strength: 2.4 },
        ...LAMPS_ALONG.map((across) => ({ at: [across, 3.4, PLATFORM.out + 0.9] as Vec, reach: 14, color: 0xc4dcdc, strength: 6 })),
        ...[-9, -3, 3, 9].map((along) => ({ at: [DOOR_AT + along, 1.5, PLATFORM.out + STATION.edge + 0.7] as Vec, reach: 6, color: 0xffa84e, strength: 2.6 })),
        { at: [TRAIN_STANDS + 12, 1.2, PLATFORM.out + STATION.track] as Vec, reach: 16, color: 0xfff0c8, strength: 7 },
        ...[-88, -70, -52, -34, -16].map((across) => ({ at: [across, 3.6, ROOF.out + 2.4] as Vec, reach: 30, color: 0x9fb6e0, strength: 80 })),
        { at: [11.4, 1.1, ROOF.out], reach: 30, color: 0xff8a3a, strength: 46 },
        { at: [26, -1, ROOF.out], reach: 70, color: 0xffdca6, strength: 90 },
        { at: inTown([MOON[0], MOON[1] + 1, MOON[2]]), reach: 120, color: 0xe4ecf4, strength: 240 },
        { at: [-14, 3, TERMINUS.out - 3] as Vec, reach: 16, color: 0xffb870, strength: 9 },
        ...MATCHES.map((spot) => ({ at: inTown(onStreet(spot, 2.9)), reach: 11, color: 0xff9c3f, strength: 8 })),
        ...berths.filter(({ carriage }) => carriage === "rain").flatMap(({ from, to }) => Array.from({ length: Math.round((to - from) / 4.3) }, (_, i) => ({ at: [from + (i + 0.5) * 4.3, 1.35, i % 2 ? 0.5 : -0.5] as Vec, reach: 5.5, color: 0xff9440, strength: 2.6 }))),
      ],
      shafts: [
        ...LAMPS_ALONG.map((across): Shaft => ({ from: [across, 3.6, PLATFORM.out + 0.9], to: [across, 0, PLATFORM.out + 0.9], wide: 2.6, color: 0xc4dcdc, strength: 0.3 })),
        { from: [TRAIN_STANDS + 8.3, 0.95, PLATFORM.out + STATION.track], to: [TRAIN_STANDS + 34, 0.2, PLATFORM.out + STATION.track], wide: 5, color: 0xfff2cf, strength: 0.5 },
        { from: [14.9, -2.08, ROOF.out], to: [52, -3, ROOF.out], wide: 11, color: 0xfff2cf, strength: 0.6 },
        { from: [12.2, 0.1, ROOF.out], to: [-6, 4.6, ROOF.out], wide: 5, color: 0xc98a5a, strength: 0.4 },
        { from: inTown(MOON), to: inTown([MOON[0], -0.4, MOON[2] + 4]), wide: 30, color: 0xe4ecf4, strength: 0.22 },
      ],
      voices: VOICES,
    };
  },
  run: (live) => new LiveTrain(live),
} satisfies Elsewhere<TrainNames>;
