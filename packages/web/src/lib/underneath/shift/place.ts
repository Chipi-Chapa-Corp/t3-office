import type { Air, Elsewhere } from "../../elsewhere/elsewhere.ts";
import type { Piece, RoomLight } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import { CHAPTERS } from "../index.ts";
import { burn, CANDLELIGHT, Crew, crewOf, glint, habitOf, sizeOf, type Watcher } from "../crew.ts";
import { Ledger } from "../ledger.ts";
import { STROKES_PER_BEAT } from "../pipes.ts";
import { HABITS, walkingHood } from "../seat.ts";
import { hertz, strike } from "../strike.ts";
import { TONES } from "./melody.ts";
import { BEHIND_YOU, BESIDE_YOURS, CEILING_LAMPS, CONSOLE, DESKS, FLOORS, isInTheLift, LIFT, LIFT_DOOR, POSTS_AT, ROOM, SLIP_AT, TUBE_AT, URN, WALLS } from "./office.ts";
import { aroundAt, done, FALSE_TUBE, FIRST_CLAIM, FIRST_ORDER, obey, type Order, readShift, SLIPS, SOMEBODY_SITS_FROM, takeCoffee, TOWARDS_THE_TUBES, TRUE_TUBE, tubeFor, TUBES } from "./post.ts";
import { VOICES } from "./score.ts";

const NEXT = "other_office";
const IS_THERE_A_NEXT = `./${NEXT}/place.ts` in CHAPTERS;
const HIDDEN: Vec = [0, -40, 0];
const FALLS_IN = 0.45;
const FALLS_FROM = 1.1;
const SWALLOWS_FOR = 0.4;
const LIFT_OPENS_IN = 2;
const NIGHTFALL = 0.5;
const CROWD = 14;
const CROWD_COMES = { from: 9, to: 1.5 } as const;
const SEEN_FOR = 1.15;
const BLINK = { who: 8, from: 0.74, to: 0.88 } as const;
const DARK_FOR = 0.8;
const EIGHT_NOTES = 16;
const CEILING_LIGHT = 0xe9e6c0;
const LAMP_STRENGTH = { aisle: 10, rows: 6.5 } as const;

const OFFICE_AIR: Air = { dark: 1, moon: 0.4, colour: 0.72, fog: { color: 0x0b0e0c, from: 7, to: 32 }, ambient: { color: 0x6c7568, strength: 0.2 }, edge: { color: 0x9fc4a8, strength: 0.25 } };
const OUT: Air = { ...OFFICE_AIR, fog: { color: 0, from: 0, to: 0.5 }, ambient: { color: 0, strength: 0 }, edge: { color: 0, strength: 0 } };

const LAMPS_GIVE = CEILING_LAMPS.map(([across], i) => (across === 0 || i < 3 ? LAMP_STRENGTH.aisle : LAMP_STRENGTH.rows));
const LIGHTS: readonly RoomLight[] = [
  { at: [0, 2.2, CONSOLE.out + 1.5], reach: 6, color: 0xffdfa0, strength: 6 },
  { at: [-ROOM.halfWidth - 1, 1.9, LIFT.out], reach: 7, color: 0xfff0c4, strength: 0 },
  ...CEILING_LAMPS.map(([across, up, out], i) => ({ at: [across, up - 0.9, out] as const, reach: 9, color: CEILING_LIGHT, strength: LAMPS_GIVE[i]! })),
  ...CANDLELIGHT,
];
const LIFT_LIGHT = 1;
const CANDLE_LIGHT = LIGHTS.length - CANDLELIGHT.length;
const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
const SEATS = [...DESKS, BEHIND_YOU].map((at) => ({ at, hasDesk: true }));
const SITS_BEHIND = DESKS.length;
const DESK_TOP: Vec = [BESIDE_YOURS[0] - 0.3, 0.735, BESIDE_YOURS[2] - 0.42];

const PIECES: readonly Piece[] = [
  { asset: "room", at: [0, 0, 0] },
  { asset: "lift", at: [-ROOM.halfWidth, 0, LIFT.out] },
  { asset: "console", at: [0, 0, CONSOLE.out] },
  { asset: "yours", at: [0, CONSOLE.high + 0.115, CONSOLE.out + 0.31], pitch: -0.12 },
  { asset: "urn", at: URN, turn: -Math.PI / 2 },
  { asset: "mop", at: [17.2, 0, -12.9] },
  ...TUBE_AT.map((at): Piece => ({ asset: "tube", at: [at, 0, CONSOLE.out + 0.1] })),
  ...CEILING_LAMPS.flatMap((at): Piece[] => [{ asset: "lamp", at }, { asset: "bulb", at }]),
  ...SEATS.map(({ at }): Piece => ({ asset: "chair", at, turn: TOWARDS_THE_TUBES })),
  { asset: "beside_yours", at: [BESIDE_YOURS[0], 0.6, BESIDE_YOURS[2] - 0.795], turn: TOWARDS_THE_TUBES },
];

const plateOf = (tube: number, slip: number): string => (slip < FIRST_CLAIM ? `tube_${tube + 1}` : tube === TRUE_TUBE ? "tube_true" : tube === FALSE_TUBE ? "tube_false" : "tube_shut");
const plateAt = (tube: number, slip: number): Vec => (plateOf(tube, slip) === "tube_shut" ? [TUBE_AT[tube]!, 0, CONSOLE.out + 0.1] : [TUBE_AT[tube]!, 1.78, CONSOLE.out + 0.285]);

const moving: Readonly<Record<string, Piece>> = {
  ...crewOf(SEATS),
  ...Object.fromEntries(upTo(CROWD).map((i) => [`crowd_${i}`, { asset: `waiting_${habitOf(i)}`, at: HIDDEN }])),
  ...Object.fromEntries(TUBES.flatMap((tube): [string, Piece][] => [[`plate_${tube}`, { asset: plateOf(tube, 0), at: plateAt(tube, 0) }], [`swallow_${tube}`, { asset: "swallow", at: [TUBE_AT[tube], 0, CONSOLE.out + 0.1] }]])),
  slip: { asset: "slip_0", at: SLIP_AT },
  cup: { asset: "cup", at: HIDDEN },
  leaf_near: { asset: "lift_leaf", at: HIDDEN },
  leaf_far: { asset: "lift_leaf", at: HIDDEN },
};

const smooth = (share: number): number => {
  const s = Math.min(1, Math.max(0, share));
  return s * s * (3 - 2 * s);
};
const bell = (midi: number, loudness: number) => strike([[hertz(midi + 12), 0.2 * loudness, 1.7], [hertz(midi + 12) * 2.76, 0.06 * loudness, 0.5], [hertz(midi + 12) * 5.4, 0.025 * loudness, 0.18]]);
const REFUSED = strike([[118, 0.3, 0.35, 92], [167, 0.16, 0.3, 131]], "square");
const SWALLOWED = strike([[240, 0.2, 0.5, 1300], [90, 0.3, 0.12]], "triangle");
const LANDS = strike([[420, 0.14, 0.07], [1300, 0.06, 0.03]], "triangle");
const LIFT_COMES = strike([[1174.7, 0.16, 1.8], [2349, 0.05, 0.9]]);

export default {
  next: IS_THERE_A_NEXT ? [NEXT] : [],
  brief: () => "",
  furnish: () => ({
    arrivals: { start: { at: [0, 0, 12.6], turn: TOWARDS_THE_TUBES }, desk: { at: [0, 0, -11.6], turn: TOWARDS_THE_TUBES } },
    air: OFFICE_AIR,
    spaces: [
      { from: [-ROOM.halfWidth, 0, ROOM.front], to: [ROOM.halfWidth, ROOM.height, ROOM.back], echo: 0.8 },
      { from: [-ROOM.halfWidth - LIFT.depth, 0, LIFT.out - LIFT.halfWidth], to: [-ROOM.halfWidth, LIFT.high, LIFT.out + LIFT.halfWidth], echo: 0.3 },
    ],
    floors: FLOORS,
    walls: WALLS,
    gates: { lift: LIFT_DOOR },
    footings: {},
    pieces: PIECES,
    borrowed: [],
    moving,
    panes: [],
    seats: {},
    keys: {},
    lights: LIGHTS,
    shafts: [],
    voices: VOICES,
  }),
  run(live) {
    const ledger = new Ledger(live.log);
    let share = 0;
    const crew = new Crew(live, SEATS);
    let [obeying, lastBeat, heardSlip] = [-1, -1, -1];
    let refusedAt = -Infinity;
    let sentBy: { readonly tube: number; readonly at: number } | null = null;
    let seenAt: number | null = null;
    let [isRested, hasGone, wasWatched] = [false, false, false];

    return {
      step({ clock, dt, beat, day, guests }) {
        const { slip, since, hasCoffee, isOver } = readShift(ledger.read(clock));
        const you = guests.find(({ isYou }) => isYou);
        const around = aroundAt(slip, day < NIGHTFALL);
        const current = SLIPS[slip];
        const order: Order | null = current && "order" in current ? current.order : null;
        const finish = () => ledger.tell(done(slip), clock);
        const isAtTheDesk = you !== undefined && Math.abs(you.at[0]) < 3.4 && you.at[2] < -10.4;

        if (obeying !== slip) [obeying, share] = [slip, 0];
        if (you && isAtTheDesk && order && seenAt === null) {
          const before = share;
          share = obey(order, share, { speed: you.speed, turn: you.turn, dt });
          if (order === "ignore" && before > 0.15 && share === 0) seenAt = clock;
          if (share === 1) finish();
        }
        const seenFor = seenAt === null ? 0 : clock - seenAt;
        if (seenFor > SEEN_FOR + DARK_FOR) seenAt = null;
        live.breathe(seenFor > SEEN_FOR ? OUT : OFFICE_AIR, seenFor > SEEN_FOR ? 0.1 : 0.4);

        if (slip !== heardSlip) {
          if (heardSlip !== -1 && !isOver) live.play(LANDS, SLIP_AT);
          if (current && "order" in current && current.order === "leave") live.play(LIFT_COMES, [-ROOM.halfWidth, 2, LIFT.out]);
          heardSlip = slip;
        }
        const fallenFor = clock - since / 1000;
        const drop = FALLS_FROM * (1 - smooth(fallenFor / FALLS_IN));
        const shudder = clock - refusedAt < 0.35 ? 0.05 * Math.sin((clock - refusedAt) * 70) : 0;
        live.show("slip", !isOver);
        if (!isOver) live.move("slip", { asset: `slip_${slip}`, at: [SLIP_AT[0] + shudder, SLIP_AT[1] + drop, SLIP_AT[2]] });

        for (const tube of TUBES) {
          live.move(`plate_${tube}`, { asset: plateOf(tube, slip), at: plateAt(tube, slip) });
          live.show(`swallow_${tube}`, sentBy?.tube === tube && clock - sentBy.at < SWALLOWS_FOR);
          if (!current || order || plateOf(tube, slip) === "tube_shut") continue;
          const at: Vec = [TUBE_AT[tube], POSTS_AT.up, POSTS_AT.out];
          live.offer({ at, verb: "Send", press: () => {
            if (tubeFor(current, around) !== tube) {
              refusedAt = clock;
              live.play(REFUSED, at);
              return;
            }
            sentBy = { tube, at: clock };
            live.play(SWALLOWED, at);
            live.play(bell(TONES[tube], 1), at);
            finish();
          } });
        }

        const played = Math.floor(beat);
        if (played !== lastBeat) {
          const note = (played % EIGHT_NOTES) / 2;
          const sorted = SLIPS[note];
          if (sorted && note < Math.min(slip, FIRST_CLAIM)) live.play(bell(TONES[tubeFor(sorted, around)!], 0.5), SLIP_AT);
          lastBeat = played;
        }

        const isSitting = slip >= SOMEBODY_SITS_FROM;
        const isWatched = order === "look" || order === "leave" || seenAt !== null;
        const stroke = Math.floor(beat * STROKES_PER_BEAT);
        const sitters = crew.step(you, stroke, isWatched || wasWatched, (at, seat) => {
          const stares = isWatched && you ? 1 : 0;
          return { turn: isWatched && you ? Math.atan2(you.at[0] - at[0], you.at[2] - at[2]) : TOWARDS_THE_TUBES, bow: 0, isTyping: !isWatched && seat !== SITS_BEHIND && stroke % 8 !== 7, stares };
        });
        live.show(`sitter_${SITS_BEHIND}`, isSitting);
        wasWatched = isWatched;
        burn(live, CANDLE_LIGHT, you, clock, crew.candles);
        const isComing = order === "ignore" && you !== undefined && isAtTheDesk;
        const isHere = isComing && seenFor <= SEEN_FOR;
        const crowd = upTo(CROWD).flatMap((i): Watcher[] => {
          live.show(`crowd_${i}`, isHere);
          if (!isComing) return [];
          const away = seenAt === null ? CROWD_COMES.from + (CROWD_COMES.to - CROWD_COMES.from) * share : CROWD_COMES.to + 0.3;
          const angle = ((i + 0.5) / CROWD - 0.5) * 2.4;
          const rank = away + (i % 2) * 0.7;
          const [habit, size, turn] = [habitOf(i), sizeOf(i), angle + Math.PI];
          const at: Vec = [you.at[0] + Math.sin(angle) * rank, 0, you.at[2] + Math.cos(angle) * rank];
          live.move(`crowd_${i}`, { asset: `waiting_${habit}`, at, turn, scale: [size, size, size] });
          return [{ at, turn, size, hood: walkingHood(HABITS[habit]!), stares: isHere && !(i === BLINK.who && seenFor > BLINK.from && seenFor < BLINK.to) ? 1 : 0 }];
        });
        glint(live, you, [...crowd, ...sitters.filter((_, seat) => seat !== SITS_BEHIND || isSitting)]);

        const cup: Vec | null = !hasCoffee || !you ? null : order === "coffee" ? [you.at[0] + Math.sin(you.turn) * 0.42, you.at[1] + 1.18, you.at[2] + Math.cos(you.turn) * 0.42] : DESK_TOP;
        live.show("cup", cup !== null);
        if (cup) live.move("cup", { asset: "cup", at: cup });
        if (order === "coffee" && !hasCoffee) live.offer({ at: [URN[0] - 0.4, 1.2, URN[2]], verb: "Take a cup", press: () => ledger.tell(takeCoffee, clock) });
        if (order === "coffee" && hasCoffee) live.offer({ at: [BESIDE_YOURS[0], 1, BESIDE_YOURS[2] - 0.6], verb: "Set it down", press: finish });

        const isLiftHere = order === "leave" || isOver;
        const openness = isLiftHere ? (isOver ? 1 : smooth((fallenFor - 1) / LIFT_OPENS_IN)) : 0;
        for (const [name, side] of [["leaf_near", 1], ["leaf_far", -1]] as const) live.move(name, { asset: "lift_leaf", at: [-ROOM.halfWidth - 0.12, 0, LIFT.out + side * LIFT.halfWidth * (0.5 + 0.96 * openness)] });
        live.bar("lift", openness < 0.8);
        live.shine(LIFT_LIGHT, 9 * openness);
        for (const [i, given] of LAMPS_GIVE.entries()) live.shine(LIFT_LIGHT + 1 + i, given * (isLiftHere ? 0.25 : order === "ignore" ? 1 - 0.7 * share : 1));
        if (you && isInTheLift(you.at) && !hasGone) {
          hasGone = true;
          if (!isOver) finish();
          if (IS_THERE_A_NEXT) live.go(NEXT, "start");
          else live.leave();
        }

        live.sing("hum", 0.5);
        live.sing("typing", isWatched || order === "ignore" ? 0 : 0.35);
        live.sing("clock", order === "ignore" ? 0 : 0.7);
        live.sing("works", slip >= 4 && slip < FIRST_ORDER ? 0.7 : 0);
        live.sing("steps", isComing && seenAt === null ? 0.25 + 0.75 * share : 0);
        if (isAtTheDesk && !isRested) {
          isRested = true;
          live.rest("desk");
        }
      },
    };
  },
} satisfies Elsewhere;
