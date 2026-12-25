import type { LiveRoom, Piece } from "../../venues/venue.ts";
import { pose } from "../../world/seatPoses.ts";
import { inQuad, type Quad } from "../../world/plan.ts";
import type { Vec } from "../../world/sculptor.ts";
import { LINE_FOUR_GOES_ON, TOGETHER } from "../flats/tram_driver/line_four/name.ts";
import { type Fitting, STILL } from "../fittings/fitting.ts";
import { beside } from "../fittings/household.ts";
import { hiss, ringOf, tone } from "../../audio/rings.ts";
import { everyBeat, Glide, switchBy, whenRung } from "../fittings/switches.ts";
import { DESTINATIONS, ROUTES } from "../props/sizes.ts";
import type { Railway } from "../railway.ts";
import { isStanding, NOTCHES, type Order, readOrder, travelledAt, writeOrder } from "./lineFour.ts";

export const GONG = ringOf([tone(392, 0.2, 2.2), tone(588, 0.12, 1.6), tone(1047, 0.07, 0.9), tone(1571, 0.04, 0.5)]);
export const BELL = ringOf([tone(1320, 0.09, 0.5), tone(1980, 0.05, 0.3), tone(1320, 0.09, 0.6, { after: 0.24 }), tone(1980, 0.05, 0.3, { after: 0.24 })]);
export const RAIL_JOINT = ringOf([tone(180, 0.035, 0.05, { shape: "triangle", to: 90 })], [hiss(2600, 0.02, 0.04)]);
export const NOTCH = ringOf([tone(320, 0.09, 0.05, { shape: "square", to: 170 })]);
const PAPER = ringOf([], [hiss(2400, 0.08, 0.16), hiss(3600, 0.05, 0.1, { after: 0.1 })]);
const MOTOR = ringOf([tone(90, 0.06, 1.05, { shape: "sawtooth", to: 210 })], [hiss(1800, 0.03, 1.05)]);
const BRUSH = ringOf([], [hiss(2900, 0.06, 0.2), hiss(2500, 0.06, 0.2, { after: 0.26 })]);

const JOINT_EVERY = 0.9;
const COUPLED = 0.43;
const CARS = ["car", "trailer"] as const;
const FACES_AHEAD = 2.4;
const TURN_A_NOTCH = 0.5;
const WAKES_AT = 5.2;
const MOTOR_RUNS_FOR = 4;
const CORD_SWINGS_FOR = 1.4;
const [SOMEONE] = DESTINATIONS.slice(-1);
const NORMAL_SCALE: Vec = [1.2, 1.2, 1.2];

export interface Cab {
  readonly stool: Piece;
  readonly crank: Piece;
  readonly gong: Vec;
  readonly roll: Vec;
  readonly handle: Vec;
  readonly walls: readonly Quad[];
}

function changeOrder(live: LiveRoom, order: Order, clock: number, line: Railway, stop: number, change: Partial<Pick<Order, "notch" | "isStopping">>): void {
  const from = travelledAt(order, clock, line.length, stop) % line.length;
  live.notes.write("order", writeOrder({ ...order, isStopping: false, ...change, from }));
}

export function lineFour(line: Railway, stop: number, { stool, crank, gong, roll, handle, walls }: Cab, pole: Vec, map: Piece, depot: readonly Piece[], shelf: Vec): Fitting {
  const onTheRail = (travelled: number, tint: number): Piece => {
    const { x, z, turn } = line.at(travelled);
    return { asset: "tram_model", at: [x, line.height, z], turn, scale: NORMAL_SCALE, tint };
  };
  const [route] = ROUTES.slice(-1);
  const onTheMap = (travelled: number): Piece => {
    const there = 1 - Math.abs(1 - ((travelled / line.length) % 1) * 2);
    const along = there * (route!.length - 1);
    const leg = Math.min(route!.length - 2, Math.floor(along));
    const [from, to] = [route![leg]!, route![leg + 1]!];
    const share = along - leg;
    return { asset: "tram_map_light", at: beside(map, [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, 0]), ...(map.turn === undefined ? {} : { turn: map.turn }) };
  };
  const colorOf = (nth: number) => depot[nth]!.tint!;
  const turned = (notch: number): Piece => ({ ...crank, turn: FACES_AHEAD - notch * TURN_A_NOTCH });
  return {
    ...STILL,
    pieces: [stool, map],
    moving: { ...Object.fromEntries(depot.map((parked, i) => [`parked${i}`, parked])), car: onTheRail(0, colorOf(0)), trailer: onTheRail(-COUPLED, colorOf(0)), crank: turned(0), light: onTheMap(0), cord: { asset: "tram_gong_cord", at: gong, turn: Math.PI }, ...Object.fromEntries(DESTINATIONS.map((name, i) => [name, { asset: `tram_roll_${i}`, at: roll }])) },
    seats: { tram_stool: [pose([0, 0.57, -0.03], Math.PI)] },
    keys: {
      tram_stool: [
        { code: "KeyW", label: "W", verb: "Faster" },
        { code: "KeyS", label: "S", verb: "Slower" },
        { code: "KeyF", label: "F", verb: "Ring the gong" },
      ],
    },
    run(live) {
      const crankAt = new Glide();
      const [struck, stopped, sentOut, turnedSign] = [whenRung(live, "gong"), whenRung(live, "order"), whenRung(live, "sent"), whenRung(live, "nth")];
      const joint = everyBeat(1);
      let before: ReadonlySet<string> = new Set();
      let struckAt = -CORD_SWINGS_FOR;
      const strike = (clock: number) => live.notes.write("gong", String(Math.floor(clock) % 1000));
      return ({ clock, dt, guests, held }) => {
        const order = readOrder(live.notes.read("order"));
        const travelled = travelledAt(order, clock, line.length, stop);
        const sent = Number(live.notes.read("sent")?.work ?? 0);
        CARS.forEach((car, i) => live.move(car, onTheRail(travelled - i * COUPLED, colorOf(sent))));
        live.move("light", onTheMap(travelled));
        live.move("crank", turned(crankAt.toward(order.notch / NOTCHES, dt) * NOTCHES));
        const here = onTheRail(travelled, colorOf(sent)).at;
        sentOut(() => live.play(BELL, depot[sent]!.at));
        depot.forEach((_, i) => live.show(`parked${i}`, i !== sent));
        live.offer({ at: shelf, verb: "Send the next tram out", press: () => live.notes.write("sent", String((sent + 1) % depot.length)) });
        joint(travelled / JOINT_EVERY, () => live.play(RAIL_JOINT, here));
        stopped(() => live.play(order.isStopping ? BELL : NOTCH, order.isStopping ? pole : crank.at));
        struck(() => {
          live.play(GONG, gong);
          struckAt = clock;
        });
        const swing = Math.max(0, 1 - (clock - struckAt) / CORD_SWINGS_FOR) * Math.sin((clock - struckAt) * 9) * 0.25;
        live.move("cord", { asset: "tram_gong_cord", at: gong, turn: Math.PI, roll: swing });
        const isDriving = guests.some(({ isYou, seat }) => isYou && seat?.startsWith("tram_stool"));
        const pressed = (code: string) => isDriving && held.has(code) && !before.has(code);
        if (pressed("KeyW") && order.notch < NOTCHES) changeOrder(live, order, clock, line, stop, { notch: order.notch + 1 });
        if (pressed("KeyS") && order.notch > 0) changeOrder(live, order, clock, line, stop, { notch: order.notch - 1 });
        if (pressed("KeyF")) strike(clock);
        const isAtThePole = order.isStopping && isStanding(order, clock, line.length, stop);
        const nth = Number(live.notes.read("nth")?.work ?? 0);
        const isForSomeone = DESTINATIONS[nth] === SOMEONE;
        DESTINATIONS.forEach((name, i) => live.show(name, i === nth));
        turnedSign(() => live.play(NOTCH, handle));
        const onTheMapOnly = DESTINATIONS.length - (isAtThePole ? 0 : 1);
        live.offer({ at: handle, verb: "Turn the destination", press: () => live.notes.write("nth", String((nth + 1) % onTheMapOnly)) });
        if (isForSomeone) live.prepare(LINE_FOUR_GOES_ON);
        const goOn = () => live.enter(LINE_FOUR_GOES_ON, String(live.room.seed));
        const [x, , z] = here;
        if (isForSomeone && isDriving && order.notch > 0 && walls.some((wall) => inQuad(wall, x, z))) goOn();
        before = new Set(held);
        live.offer({ at: gong, verb: "Ring the gong", press: () => strike(clock) });
        if (isForSomeone && isAtThePole) live.offer({ at: pole, verb: "Get on", press: goOn });
        if (order.isStopping && !isAtThePole) return;
        if (order.notch > 0) live.offer({ at: pole, verb: "Press for a stop", press: () => changeOrder(live, order, clock, line, stop, { isStopping: true }) });
      };
    },
  };
}

export function stationClock(face: Piece): Fitting {
  const hand = (asset: string, turn: number): Piece => ({ asset, at: face.at, turn: face.turn ?? 0, roll: -turn * Math.PI * 2 });
  return {
    ...STILL,
    pieces: [face],
    moving: { hour: hand("tram_hour_hand", 0), minute: hand("tram_minute_hand", 0) },
    run(live) {
      let last: number | null = null;
      return ({ hour }) => {
        live.move("hour", hand("tram_hour_hand", (hour % 12) / 12));
        live.move("minute", hand("tram_minute_hand", hour % 1));
        if (last !== null && last < WAKES_AT && hour >= WAKES_AT) live.play(BELL, face.at);
        last = hour;
      };
    },
  };
}

const isSomebodyThere = (live: LiveRoom): boolean => live.noteFrom(LINE_FOUR_GOES_ON, String(live.room.seed), TOGETHER) !== null;

export function secondCap(cap: Piece): Fitting {
  return { ...STILL, moving: { cap }, run: (live) => () => live.show("cap", isSomebodyThere(live)) };
}

export function photo(frame: Piece, joined: Piece = frame): Fitting {
  const [wide, facing] = [0.17, frame.turn ?? 0];
  const flipped = (picture: Piece, share: number): Piece => ({ ...picture, at: beside(frame, [0, 0, Math.sin(share * Math.PI) * wide + share * 0.03]), turn: facing + share * Math.PI });
  return {
    ...STILL,
    moving: { frame: flipped(frame, 0), joined: flipped(joined, 0) },
    run(live) {
      const side = switchBy(live, { at: beside(frame, [0, 0, 0.55]), verbs: ["Look at the back", "Turn the photo round"], rings: [PAPER, PAPER], lasts: Infinity });
      return (moment) => {
        const { share } = side(moment);
        live.move("frame", flipped(frame, share));
        live.move("joined", flipped(joined, share));
        live.show("frame", !isSomebodyThere(live));
        live.show("joined", isSomebodyThere(live));
      };
    },
  };
}

export function paintJob(shell: Piece, colors: readonly number[], handle: Vec): Fitting {
  return {
    ...STILL,
    moving: { shell: { ...shell, tint: colors[0]! } },
    run(live) {
      const painted = whenRung(live, "color");
      return () => {
        const nth = Number(live.notes.read("color")?.work ?? 0);
        live.move("shell", { ...shell, tint: colors[nth]! });
        painted(() => live.play(BRUSH, handle));
        live.offer({ at: handle, verb: "Paint the tram", press: () => live.notes.write("color", String((nth + 1) % colors.length)) });
      };
    },
  };
}

export function testBench(tram: Piece, handle: Vec): Fitting {
  return {
    ...STILL,
    moving: { tram },
    run(live) {
      const motor = switchBy(live, { at: handle, verbs: ["Try the motor", "Stop the motor"], rings: [MOTOR, NOTCH], lasts: MOTOR_RUNS_FOR });
      const beat = everyBeat(1);
      return (moment) => {
        const { isOn } = motor(moment);
        const shake = isOn ? Math.sin(moment.clock * 71) * 0.0025 : 0;
        live.move("tram", { ...tram, at: [tram.at[0], tram.at[1] + Math.abs(shake), tram.at[2]], roll: shake * 3 });
        beat(moment.clock, () => isOn && live.play(MOTOR, tram.at));
      };
    },
  };
}

export function ticketBoard(board: Piece, most: number): Fitting {
  const pinned = Array.from({ length: most }, (_, i): Piece => ({ asset: "tram_ticket", at: beside(board, [-0.2 + (i % 3) * 0.2 + (i > 2 ? 0.06 : 0), 0.12 - Math.floor(i / 3) * 0.17, 0.034]), turn: board.turn ?? 0, roll: ((i * 5) % 7) * 0.09 - 0.27 }));
  return {
    ...STILL,
    pieces: [board],
    moving: Object.fromEntries(pinned.map((ticket, i) => [`ticket${i}`, ticket])),
    run(live) {
      const pinnedOne = whenRung(live, "count");
      return () => {
        const count = Number(live.notes.read("count")?.work ?? 0);
        pinned.forEach((_, i) => live.show(`ticket${i}`, i < count));
        pinnedOne(() => live.play(PAPER, board.at));
        live.offer({ at: beside(board, [0, -0.2, 0.45]), verb: count < most ? "Punch a ticket and pin it" : "Take your tickets down", press: () => live.notes.write("count", String((count + 1) % (most + 1))) });
      };
    },
  };
}
