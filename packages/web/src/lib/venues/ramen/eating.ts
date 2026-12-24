import * as THREE from "three";
import { turnAbout } from "../../bodySway3d.ts";
import { HIP_HEIGHT } from "../../people/anatomy.ts";
import { type ArmPose, poseArm } from "../../people/armPose.ts";
import type { Skeleton } from "../../people/skeleton.ts";
import type { BearerBody } from "../../things/bearerBody.ts";
import type { KeeperPose } from "../../world/keeper.ts";
import type { Vec } from "../../world/sculptor.ts";
import { pointed } from "../kitchen/inHand.ts";
import { bubble, slurp } from "../kitchen/sounds.ts";
import { type Source, steam, type Wisp } from "../kitchen/steam.ts";
import type { Guest, LiveRoom, Moment, Piece, Running, SeatKey } from "../venue.ts";
import { lay, type Lump, sized } from "./heaps.ts";
import { canSlurp, contentOf, filled, isBroth, isEaten, type Item, ITEMS, leftOf, type Meal, MOUTHFULS, POTTERY, servedBowl, takes, writeMeal } from "./meal.ts";
import { isMoonBowl } from "./moon.ts";
import { oneMoreMoon } from "./night.ts";
import { before, bowlAt, type Ground, onTheBench, PLACES, trayAt } from "./places.ts";
import { houseMealAt, servedAt } from "./served.ts";
import { COUNTER, HEARTH } from "./sizes.ts";

const PARTS = 26;
const HOVERING = 6;
const TIMES = { flies: 0.55, pours: 0.9, slurps: 0.55, between: 0.62, cheers: 2.4 } as const;
const BREATH = 4;
const ARC = 0.3;
const STRAND = 0.33;
const LEANS = { by: 0.4, hurry: 9 } as const;
const EATS: ArmPose = { on: "head", at: [0.075, -0.03, 0.23], elbowOut: 0.35, palm: null, fold: 0.85, thumb: 0 };
const PINCHED = 0.07;
const SWING = { far: 0.3, fast: 4.2, calms: 0.9, for: 6 } as const;
const CHEER: KeeperPose = { yaw: 0, headYaw: 0, headPitch: -0.1, isWaving: false, right: [-2.7, 0.1, -0.35], left: [-2.7, -0.35] };
const POTS: Readonly<Record<"broth" | "noodles", Vec>> = { broth: [0.5, HEARTH.top + 0.5, -4.51], noodles: [-0.5, HEARTH.top + 0.4, -4.51] };
const TRAY_OF: Partial<Readonly<Record<Item, number>>> = { scallions: 0, egg: 1, pork: 2, naruto: 3, corn: 4, bamboo: 5, seaweed: 6 };

export type Mover = `part${number}` | `ladle${number}` | `strand${number}` | `chopsticks${number}` | `choice${number}` | `lantern${number}` | Wisp;
export const SEAT_KEYS: readonly SeatKey[] = [
  { code: "KeyA", label: "A", verb: "Back" },
  { code: "KeyD", label: "D", verb: "Next" },
  { code: "KeyF", label: "F", verb: "Take" },
  { code: "Space", label: "Space", verb: "Slurp" },
];

const STEAMING: readonly Source[] = [
  ...PLACES.flatMap((place, seat) => {
    const { across, up, deep } = bowlAt(place, seat);
    return [0, 1].map(() => ({ at: [across, up + 0.09, -deep], size: 0.5, reach: 0.05 }) as const);
  }),
  ...[POTS.broth, POTS.noodles].flatMap((at) => [0, 1, 2, 3].map(() => ({ at, size: 1.5, reach: 0.17 }))),
];
const isHot = (meal: Meal | null): boolean => meal !== null && !isEaten(meal) && meal.items.some(isBroth);

const ease = (share: number): number => {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
};

function sourceOf(item: Item, back: number): Ground {
  if (item === "noodles") return { across: POTS.noodles[0], up: POTS.noodles[1], deep: -POTS.noodles[2], turn: 0 };
  const tray = TRAY_OF[item];
  return tray === undefined ? onTheBench(-0.63, back) : trayAt(tray);
}

function fly(lumps: readonly Lump[], from: Ground, to: Ground, share: number): Piece[] {
  const [start, end] = [lay(lumps, from), lay(lumps, to)];
  const along = ease(share);
  return end.map((piece, i) => {
    const [x, y, z] = piece.at.map((part, axis) => start[i]!.at[axis]! + (part - start[i]!.at[axis]!) * along) as [number, number, number];
    return { ...piece, at: [x, y + ARC * Math.sin(Math.PI * along), z] };
  });
}

const NIGHT_SEA = 0x1b2550;
const moonlit = (lumps: readonly Lump[]): readonly Lump[] =>
  lumps.flatMap((one, i): Lump[] => (one.asset === "broth" ? [{ ...one, tint: NIGHT_SEA }] : one.asset !== "egg_half" ? [one] : i > 0 ? [] : [{ ...one, asset: "moon", turn: [0, 0, 0] }]));

function dish(meal: Meal, ground: Ground, back: number, seconds: number): Piece[] {
  const [newest, isFresh] = [meal.items.at(-1), meal.mouthfuls === 0];
  const bowl = servedBowl(meal.bowl);
  const share = seconds / TIMES.flies;
  const dressed = isMoonBowl(meal) ? moonlit : (lumps: readonly Lump[]) => lumps;
  const shelf: Ground = { across: 0.3, deep: -back - 0.15, up: 1.52, turn: 0 };
  return [
    ...(!newest && isFresh && share < 1 ? fly(bowl, shelf, ground, share) : lay(bowl, ground)),
    ...leftOf(meal).flatMap((item) => {
      const lumps = dressed(filled(meal, item, item === newest && isFresh ? ease(seconds / TIMES.pours) : 1));
      return item === newest && isFresh && share < 1 && !isBroth(item) ? fly(lumps, sourceOf(item, back), ground, share) : lay(lumps, ground);
    }),
  ];
}

const bowls = PLACES.map((place, seat) => bowlAt(place, ((seat % 5) - 2) * 0.1));

function ladleOver({ across, deep, up, turn }: Ground, seconds: number): Piece {
  return { asset: "ladle", at: [across - Math.sin(turn) * 0.06, up + 0.5 + 0.05 * Math.sin((Math.PI * seconds) / TIMES.pours), -deep - Math.cos(turn) * 0.06], turn, pitch: -0.55 * ease((seconds / TIMES.pours) * 2) };
}

const restingChopsticks = (seat: number): Piece => {
  const [across, deep] = before(PLACES[seat]!, COUNTER.depth / 2 - 0.03, 0.162);
  return { asset: "chopsticks", at: [across, COUNTER.top + 0.014, -deep], turn: PLACES[seat]!.turn };
};
const strandAt = (seat: number): Piece => ({ asset: "slurped_noodles", at: [bowls[seat]!.across, bowls[seat]!.up + 0.4, -bowls[seat]!.deep] });

export const lanternAt = ([across, deep]: readonly [number, number], height: number, roll = 0): Piece => ({ asset: "lantern", at: [across, height, -deep], roll });

export function tableware(lanterns: readonly (readonly [number, number])[], height: number): Readonly<Record<Mover, Piece>> {
  const entries: (readonly [Mover, Piece])[] = PLACES.flatMap((_, seat) => {
    const ground = bowls[seat]!;
    const meal = houseMealAt(seat);
    const [empty] = lay(servedBowl(seat % POTTERY.length), ground);
    const laid = meal ? dish(meal, ground, 0, Infinity) : [];
    return [
      ...Array.from({ length: PARTS }, (__, i) => [`part${seat * PARTS + i}`, laid[i] ?? empty!] as const),
      [`ladle${seat}`, ladleOver(ground, 0)] as const,
      [`strand${seat}`, strandAt(seat)] as const,
      [`chopsticks${seat}`, restingChopsticks(seat)] as const,
    ];
  });
  return Object.fromEntries([
    ...entries,
    ...Array.from({ length: HOVERING }, (_, i) => [`choice${i}`, lay(servedBowl(0), bowls[0]!)[0]!] as const),
    ...lanterns.map((spot, i) => [`lantern${i}`, lanternAt(spot, height)] as const),
    ...steam(STEAMING, 0),
  ]);
}

export function eat({ room, notes, move, pose, show, play, bend, direct, inRoom }: LiveRoom<Mover>, lanterns: readonly (readonly [number, number])[], keeper: Vec): Running {
  const drawn = new Map<number, number>();
  const heard = new Map<number, number>();
  const leaning = PLACES.map(() => 0);
  const seatOf = ({ seat }: Guest) => Number(seat!.split("-")[1]) - 1;
  let heldBefore: ReadonlySet<string> = new Set();
  let [chosen, breath, cheeredAt] = [0, 0, -Infinity];
  const look = (seat: number, clock: number) => servedAt(notes, seat, clock);
  const set = (seat: number, meal: Meal) => notes.write(`bowl${seat}`, writeMeal(meal));

  function draw(seat: number, clock: number): void {
    const { at, meal, seconds } = look(seat, clock);
    const isStill = seconds > TIMES.pours;
    if (drawn.get(seat) === at) return;
    const pieces = meal ? dish(meal, bowls[seat]!, room.back, seconds) : [];
    for (let i = 0; i < PARTS; i += 1) {
      const piece = pieces[i];
      show(`part${seat * PARTS + i}`, piece !== undefined);
      if (piece) move(`part${seat * PARTS + i}`, piece);
    }
    const newest = meal?.items.at(-1);
    const isPouring = !isStill && meal?.mouthfuls === 0 && newest !== undefined && isBroth(newest);
    show(`ladle${seat}`, isPouring);
    if (isPouring) move(`ladle${seat}`, ladleOver(bowls[seat]!, seconds));
    drawn.set(seat, isStill ? at : -1);
  }

  function hear(seat: number, clock: number): void {
    const { at, meal } = look(seat, clock);
    const { across, up, deep } = bowls[seat]!;
    if (heard.has(seat) && heard.get(seat) !== at) play(meal!.mouthfuls > 0 ? slurp : bubble, [across, up, -deep]);
    heard.set(seat, at);
  }

  function hover(you: Guest | undefined, clock: number): void {
    const seat = you && seatOf(you);
    const { meal, seconds } = seat === undefined ? { meal: null, seconds: 0 } : look(seat, clock);
    const item = meal && seconds > TIMES.pours && !isEaten(meal) && takes(meal, ITEMS[chosen]!) ? ITEMS[chosen]! : null;
    const pieces = item ? lay(sized(contentOf(item), isBroth(item) ? 0.5 : 0.8, [0, 0, 0]), { ...bowls[seat!]!, up: bowls[seat!]!.up + 0.17 + 0.008 * Math.sin(clock * 3) }) : [];
    for (let i = 0; i < HOVERING; i += 1) {
      show(`choice${i}`, i < pieces.length);
      if (pieces[i]) move(`choice${i}`, pieces[i]!);
    }
  }

  function choose(meal: Meal, by: number): void {
    for (let i = 1; i <= ITEMS.length; i += 1) {
      const next = (chosen + by * i + ITEMS.length * i) % ITEMS.length;
      if (takes(meal, ITEMS[next]!)) {
        chosen = next;
        return;
      }
    }
  }

  function serveYourself(you: Guest, { clock, held }: Moment): void {
    const pressed = (code: string) => held.has(code) && !heldBefore.has(code);
    const seat = seatOf(you);
    const { meal, seconds } = look(seat, clock);
    if (!held.has("Space")) breath = 0;
    if (!meal || isEaten(meal)) {
      if (pressed("KeyF")) set(seat, { bowl: seat % POTTERY.length, items: [], mouthfuls: 0 });
      return;
    }
    if (!takes(meal, ITEMS[chosen]!)) choose(meal, 1);
    if (pressed("KeyA")) choose(meal, -1);
    if (pressed("KeyD")) choose(meal, 1);
    if (seconds < TIMES.between) return;
    if (pressed("KeyF") && takes(meal, ITEMS[chosen]!)) set(seat, { ...meal, items: [...meal.items, ITEMS[chosen]!] });
    else if (held.has("Space") && breath < BREATH && canSlurp(meal)) {
      breath += 1;
      const mouthfuls = meal.mouthfuls + 1;
      set(seat, { ...meal, mouthfuls });
      if (mouthfuls === MOUTHFULS && isMoonBowl(meal)) oneMoreMoon({ notes }, seat);
    }
  }

  function lean(guests: readonly Guest[], clock: number, dt: number): void {
    const sitting = new Map(guests.map((guest) => [seatOf(guest), guest]));
    for (const seat of PLACES.keys()) {
      const guest = sitting.get(seat);
      const { meal, seconds } = look(seat, clock);
      const isSlurping = guest !== undefined && (meal?.mouthfuls ?? 0) > 0 && seconds < TIMES.slurps;
      show(`strand${seat}`, isSlurping);
      const wanted = guest && (meal?.mouthfuls ?? 0) > 0 && seconds < TIMES.between * 1.4 ? 1 : 0;
      const wasEating = leaning[seat]! > 0.01;
      leaning[seat]! += (wanted - leaning[seat]!) * (1 - Math.exp(-dt * LEANS.hurry));
      const share = leaning[seat]!;
      const isEating = guest !== undefined && share > 0.01;
      if (isEating) bend(guest, (skeleton, bearer) => bringToMouth(seat, skeleton, bearer, share, seconds / TIMES.slurps));
      else if (wasEating) move(`chopsticks${seat}`, restingChopsticks(seat));
    }
  }

  function bringToMouth(seat: number, skeleton: Skeleton, bearer: BearerBody, share: number, sucked: number): void {
    turnAbout(skeleton.spine, HIP_HEIGHT, LEANS.by * share, 0, 0);
    poseArm(bearer, 1, EATS, share, null);
    const { across, up, deep } = bowls[seat]!;
    const spotOf = (joint: THREE.Object3D) => inRoom(joint.getWorldPosition(new THREE.Vector3()));
    const [mouth, hand, soup]: readonly Vec[] = [spotOf(skeleton.mouth), spotOf(skeleton.rightHand), [across, up + 0.07, -deep]];
    const reach = Math.hypot(...mouth!.map((part, axis) => part - soup![axis]!));
    const pinched = mouth!.map((part, axis) => part + ((soup![axis]! - part) * PINCHED) / reach) as unknown as Vec;
    pose(`chopsticks${seat}`, pointed([0, 0, 1], hand!, pinched, PINCHED));
    if (sucked < 1) pose(`strand${seat}`, pointed([0, -1, 0], mouth!, soup!, 0, [1, (Math.max(0.1, 1 - sucked) * reach) / STRAND, 1]));
  }

  function cheer(guests: readonly Guest[], clock: number): void {
    const isTogether = guests.length > 1 && guests.every((guest) => {
      const { meal, seconds } = look(seatOf(guest), clock);
      return (meal?.mouthfuls ?? 0) > 0 && seconds < TIMES.between * 1.5;
    });
    if (isTogether && clock - cheeredAt > SWING.for) cheeredAt = clock;
    const since = clock - cheeredAt;
    if (since > SWING.for) return;
    for (const [i, spot] of lanterns.entries()) move(`lantern${i}`, lanternAt(spot, room.height, SWING.far * Math.sin(since * SWING.fast + i * 0.3) * Math.min(1, since * 3) * Math.exp(-since * SWING.calms)));
    if (since < TIMES.cheers) direct(keeper, CHEER);
  }

  return {
    step(moment) {
      const { clock, dt, held } = moment;
      const seated = moment.guests.filter(({ seat }) => seat !== null);
      const you = seated.find(({ isYou }) => isYou);
      if (you) serveYourself(you, moment);
      for (const seat of PLACES.keys()) {
        draw(seat, clock);
        hear(seat, clock);
      }
      for (const [i, [name, piece]] of steam(STEAMING, clock).entries()) {
        const seat = i >> 1;
        const isRising = seat >= PLACES.length || isHot(look(seat, clock).meal);
        show(name, isRising);
        if (isRising) move(name, piece);
      }
      hover(you, clock);
      lean(seated, clock, dt);
      cheer(seated, clock);
      heldBefore = new Set(held);
    },
  };
}
