import type { KeeperPose } from "../../world/keeper.ts";
import type { Vec } from "../../world/sculptor.ts";
import { CHEER } from "../kitchen/cheer.ts";
import { Easing, reachFor } from "../kitchen/reach.ts";
import { crunch, scrape } from "../kitchen/sounds.ts";
import { on } from "../kitchen/stand.ts";
import { type Source, steam, type Wisp } from "../kitchen/steam.ts";
import type { Guest, LiveRoom, Piece, SeatKey } from "../venue.ts";
import { readDawn } from "./dawn.ts";
import { onPaper } from "./machine.ts";
import { chart, CHUTE, DRUM, GLASS, HOPPER, KEEPER, LEVER, onRoaster, QUARTER, TRAY } from "./places.ts";
import { type Batch, batchIn, colorOf, degreeAt, dropOf, heatAt, isOnLine, levelOf, lineOf, load, PAPER, turnGas, writeBatch } from "./roast.ts";

const INKS = PAPER.seconds;
const FLAMES = 6;
const TIMES = { loads: 1.5, falls: 2.4, stirs: 16, smokes: 40, cheers: 2.6, watched: 20, grips: 1.1 } as const;
const STEP_OF_LEVER = 0.42;
const CRACKS = { from: 0.5, to: 0.82, perSecond: 7 } as const;
const BURNT = 1.7;
const DIAL = { x: 0.17, up: 1.4, from: -2.1, sweep: 4.2 } as const;
const SMALL: Vec = [0.25, 0.25, 0.25];
const GREEN = 0;
const WATCHES: KeeperPose = { yaw: -QUARTER, headYaw: -0.1, headPitch: -0.05, isWaving: false, right: [-0.1, 0.06, -0.3], left: [-0.1, -0.3] };

export type RoastMover = `ink${number}` | `flame${number}` | "gas_lever" | "needle" | "tumbling" | "pouring" | "tray_beans" | "stirrer" | "pen" | Wisp;
export const OPERATOR_KEYS: readonly SeatKey[] = [
  { code: "KeyA", label: "A", verb: "Less gas" },
  { code: "KeyD", label: "D", verb: "More gas" },
  { code: "Space", label: "Space", verb: "Load, drop" },
];

const ease = (share: number): number => {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
};

const leverAt = (level: number): Piece => onRoaster("gas_lever", LEVER.x + 0.006, LEVER.ahead, LEVER.up, { pitch: (2 - level) * STEP_OF_LEVER, scale: SMALL });
function gripOf(level: number): Vec {
  const lean = (2 - level) * STEP_OF_LEVER;
  return onRoaster("gas_lever", LEVER.x + 0.03, LEVER.ahead + Math.sin(lean) * LEVER.long, LEVER.up + Math.cos(lean) * LEVER.long).at;
}
const needleAt = (heat: number): Piece => {
  const share = (heat - PAPER.low) / (PAPER.high - PAPER.low);
  return onRoaster("needle", DIAL.x, -DRUM.front + 0.026, DIAL.up, { roll: -(DIAL.from + share * DIAL.sweep), scale: SMALL });
};
const flameAt = (i: number, level: number, clock: number): Piece => {
  const tall = 0.25 * (0.35 + level * 0.28) * (1 + 0.14 * Math.sin(clock * 17 + i * 2.1));
  return onRoaster("burner", -0.25 + i * 0.1, -DRUM.front + 0.034, 0.56, { scale: [0.25, tall, 0.25] });
};

function inkAt(changes: Batch["changes"], second: number, until: number): Piece {
  const [[x0, up0], [x1, up1]] = [second, Math.min(second + 1, until)].map((at) => onPaper(at, heatAt(changes, at))) as [readonly [number, number], readonly [number, number]];
  const [wide, high] = [x1 - x0, up1 - up0];
  return on(chart, "ink", (x0 + x1) / 2, -0.0245, (up0 + up1) / 2, { turn: QUARTER, roll: Math.atan2(high, wide), scale: [Math.hypot(wide, high) + 0.004, 1, 1] });
}
const penAt = (changes: Batch["changes"], seconds: number): Piece => {
  const [x, up] = onPaper(seconds, heatAt(changes, seconds));
  return on(chart, "pen", x, -0.024, up, { turn: QUARTER, scale: SMALL });
};

const trayBeans = (share: number, tint: number): Piece => onRoaster("cooling_beans", 0, TRAY.ahead, TRAY.top - 0.069, { tint, scale: [0.3 + 0.7 * Math.sqrt(share), Math.max(0.05, share), 0.3 + 0.7 * Math.sqrt(share)] });
const stirrerAt = (turned: number): Piece => onRoaster("stirrer", 0, TRAY.ahead, TRAY.top - 0.02, { turn: turned });
const tumblingAt = (clock: number, tint: number): Piece => onRoaster("tumbling_beans", GLASS.x, -DRUM.front + 0.017, GLASS.up, { roll: 0.35 + 0.22 * Math.sin(clock * 5.3) + 0.1 * Math.sin(clock * 12.7), tint, scale: SMALL });
const pouringAt = (share: number, tint: number, isLoading: boolean): Piece =>
  isLoading
    ? onRoaster("pouring_beans", 0, HOPPER.ahead, HOPPER.up + 0.24 - share * 0.32, { tint, scale: SMALL })
    : onRoaster("pouring_beans", CHUTE.x, CHUTE.ahead + 0.1 + ((share * 5) % 1) * 0.03, TRAY.top - 0.05 + (1 - ((share * 9) % 1)) * 0.05, { tint, pitch: 0.35, scale: SMALL });

const [OVER_TRAY, OVER_HOPPER] = [onRoaster("wisp", 0, TRAY.ahead, TRAY.top + 0.02).at, onRoaster("wisp", 0, HOPPER.ahead, HOPPER.up).at];
export const HOT: readonly Source[] = [
  ...[0, 1, 2, 3, 4].map(() => ({ at: OVER_TRAY, size: 1.3, reach: 0.3 }) as const),
  ...[0, 1, 2].map(() => ({ at: OVER_HOPPER, size: 1.6, reach: 0.1 }) as const),
];
const FROM_TRAY = 5;

export function roastery(): Readonly<Record<Exclude<RoastMover, Wisp>, Piece>> {
  const batch = batchIn(null);
  const dropped = batch.dropped!;
  return {
    ...(Object.fromEntries(Array.from({ length: INKS }, (_, i) => [`ink${i}`, inkAt(batch.changes, i, i + 1)])) as Record<`ink${number}`, Piece>),
    ...(Object.fromEntries(Array.from({ length: FLAMES }, (_, i) => [`flame${i}`, flameAt(i, 0, 0)])) as Record<`flame${number}`, Piece>),
    gas_lever: leverAt(0),
    needle: needleAt(PAPER.low),
    tumbling: tumblingAt(0, colorOf(GREEN)),
    pouring: pouringAt(0, colorOf(GREEN), true),
    tray_beans: trayBeans(1, colorOf(degreeAt(batch, dropped))),
    stirrer: stirrerAt(0),
    pen: penAt(batch.changes, dropped),
  };
}

export function roast(live: LiveRoom<RoastMover>): (clock: number, dt: number, guests: readonly Guest[], pressed: (code: string) => boolean) => void {
  const { notes, move, show, play, bend, direct, inWorld } = live;
  const easing = new Easing();
  let [heard, drawn, cheeredAt]: [string | null, string, number] = [null, "", -Infinity];
  const place = (name: RoastMover, piece: Piece | null) => {
    show(name, piece !== null);
    if (piece) move(name, piece);
  };
  const isOperating = ({ seat }: Guest): boolean => seat !== null && seat.startsWith("operator_mat-");

  function operate(batch: Batch, clock: number, pressed: (code: string) => boolean): void {
    const seconds = clock - batch.since;
    const dropped = dropOf(batch, clock);
    const write = (next: Batch) => notes.write("batch", writeBatch(next));
    if (dropped !== null) {
      if (pressed("Space") && seconds > dropped + TIMES.falls) write(load(clock));
      return;
    }
    if (pressed("Space") && seconds > TIMES.loads) {
      write({ ...batch, dropped: seconds });
      if (lineOf(batch, seconds) === "ridge") notes.write("dawn", String((readDawn(live)?.count ?? 0) + 1));
      return;
    }
    const by = Number(pressed("KeyD")) - Number(pressed("KeyA"));
    const turned = by === 0 ? null : turnGas(batch, seconds, by > 0 ? 1 : -1);
    if (turned) write(turned);
  }

  function hear(batch: Batch, clock: number, dt: number): void {
    const dropped = dropOf(batch, clock);
    const now = `${batch.since}/${batch.changes.length}/${levelOf(batch)}/${dropped !== null}`;
    if (heard !== null && heard !== now) {
      play(dropped !== null || batch.changes.length === 1 ? crunch : scrape, OVER_TRAY);
      if (dropped !== null && lineOf(batch, dropped) === "house") cheeredAt = clock;
    }
    heard = now;
    if (dropped !== null) return;
    const degree = degreeAt(batch, clock - batch.since);
    if (degree > CRACKS.from && degree < CRACKS.to && Math.random() < CRACKS.perSecond * dt) play(crunch, OVER_HOPPER);
  }

  function draw(batch: Batch, clock: number): void {
    const seconds = Math.max(0, clock - batch.since);
    const dropped = dropOf(batch, clock);
    const roasted = Math.min(seconds, dropped ?? Infinity);
    const isRoasting = dropped === null;
    const cooled = isRoasting ? 0 : seconds - dropped;
    const tint = colorOf(degreeAt(batch, roasted));
    const level = isRoasting ? levelOf(batch) : 0;
    const drawnTo = Math.min(roasted, PAPER.seconds);
    const paper = `${batch.since}/${Math.floor(drawnTo)}/${batch.changes.length}/${level}`;
    for (let i = 0; i < INKS; i += 1) {
      const isWet = i <= drawnTo && i + 1 > drawnTo - 1;
      if (paper !== drawn || isWet) place(`ink${i}`, i < drawnTo ? inkAt(batch.changes, i, drawnTo) : null);
    }
    drawn = paper;
    move("pen", penAt(batch.changes, drawnTo));
    move("gas_lever", leverAt(level));
    move("needle", needleAt(isRoasting ? heatAt(batch.changes, seconds) : Math.max(PAPER.low, heatAt(batch.changes, dropped) - cooled * 6)));
    for (let i = 0; i < FLAMES; i += 1) place(`flame${i}`, isRoasting && level > 0 ? flameAt(i, level, clock) : null);
    place("tumbling", isRoasting && seconds > TIMES.loads * 0.7 ? tumblingAt(clock, tint) : null);
    const isLoading = isRoasting && seconds < TIMES.loads;
    const isFalling = !isRoasting && cooled < TIMES.falls;
    place("pouring", isLoading ? pouringAt(seconds / TIMES.loads, tint, true) : isFalling ? pouringAt(cooled / TIMES.falls, tint, false) : null);
    place("tray_beans", isRoasting ? null : trayBeans(ease(cooled / TIMES.falls), tint));
    move("stirrer", stirrerAt(Math.min(cooled, TIMES.stirs) * 1.7));
    const isBurning = degreeAt(batch, roasted) > BURNT && cooled < TIMES.smokes;
    for (const [i, [name, piece]] of steam(HOT, clock).entries()) place(name, (i < FROM_TRAY ? !isRoasting && cooled > 0.6 && cooled < TIMES.stirs : isBurning) ? piece : null);
  }

  return (clock, dt, guests, pressed) => {
    const batch = batchIn(notes.read("batch"));
    const seconds = clock - batch.since;
    const you = guests.find((guest) => guest.isYou && isOperating(guest));
    if (you) operate(batch, clock, pressed);
    hear(batch, clock, dt);
    draw(batch, clock);
    const isRoasting = dropOf(batch, clock) === null;
    for (const guest of guests) {
      if (!isOperating(guest)) continue;
      const share = easing.towards(guest.id, isRoasting && seconds - batch.changes.at(-1)!.at < TIMES.grips ? 1 : 0, dt);
      if (share > 0.01) bend(guest, (_, bearer) => reachFor(inWorld, bearer, -1, gripOf(levelOf(batch)), share, 0.8));
    }
    if (clock - cheeredAt < TIMES.cheers) direct(KEEPER, { ...CHEER, yaw: -QUARTER });
    else if (isRoasting && seconds > TIMES.watched && isOnLine(batch, seconds, "ridge")) direct(KEEPER, WATCHES);
  };
}
