import type { Air, Arrival, Elsewhere, Shaft } from "../../elsewhere/elsewhere.ts";
import type { Piece, RoomLight } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import { copyOf } from "../copyOf.ts";
import { burn, CANDLELIGHT as CANDLES, Crew, crewOf, glint, habitOf, numbersOn, sizeOf, type Watcher } from "../crew.ts";
import { GIANT } from "../giants.ts";
import { Ledger } from "../ledger.ts";
import { QUESTION, TEMPO } from "../motif.ts";
import { BEATS, STROKES_PER_BEAT } from "../pipes.ts";
import { HABITS, HELD_FLAME, stood, walkingHood } from "../seat.ts";
import { suspect } from "./chant.ts";
import { AISLE, BAY, CASE_BAYS, CLOSED_DOOR, CONSOLE, DAIS, DESKS, DOOR, FLOORS, GALLERY, HALL, HOOKS, isInTheHall, type Lamp, LAMPS, MUSIC_STAND, PEDAL, pedalUnder, PEW, PILLARS, STAIR, STAIR_FLIGHTS, THROUGH_THE_DOOR, TUBE, VOICES_OUT, WALLS, WINDOW, WITHOUT_A_DESK } from "./hall.ts";
import { answered, isAnswered, PEDALS, TREAD, tread } from "./organ.ts";
import { turnTowards, walkerAt, WALKERS_A_SIDE } from "./procession.ts";
import { VOICES } from "./score.ts";
import { pipe } from "./sounds.ts";

const putOn = (id: string): string => `robe:${copyOf(id)}`;
const TAKE_THE_SLIP = "slip";
const NEXT = "shift";
const TOWARDS_THE_ORGAN = Math.PI;
const SIDES = [-1, 1] as const;
const SEEN_FINE_WITHIN = 9;
const MOST_GUESTS = 8;
const WARNED_WITHIN = 14;
const STARES_SPREAD = 42;
const CAUGHT = { hushes: 1.5, stares: 4.4, falls: 5 } as const;
const BOW = { deep: 0.5, in: 1.6 } as const;
const DOOR_OPENS_IN = 2.4;
const PEDAL_SINKS = 0.06;
const CAPSULE_FLIES_FOR = 4;
const SLIP_ARRIVES_IN = 2.2;
const ANSWERS_FOR = 12;
const PIPE_HEIGHTS = [1.75, 1.4, 1.2, 1.05] as const;
const DAIS_TOP = HALL.floor + DAIS.rise;
const ORGAN_CASE_TOP = 5.7;
const AISLE_LIES = 0.036;
const COLUMN_TALL = 31;
const SCONCE_UP = 3.4;
const HIDDEN: Vec = [0, -60, 0];

const HALL_AIR: Air = { dark: 1, moon: 0.45, colour: 0.9, fog: { color: 0x26343a, from: 26, to: 230 }, ambient: { color: 0x5f6c72, strength: 0.32 }, edge: { color: 0xa8c8d6, strength: 1.1 } };
const NIGHT: Air = { ...HALL_AIR, fog: { color: 0, from: 0, to: 0.6 }, ambient: { color: 0, strength: 0 }, edge: { color: 0, strength: 0 } };

const CANDLELIGHT = 0xffb878;
const MOONLIGHT = 0x9fc2cf;
const HALL_LAMPS: readonly RoomLight[] = [-42, -62, -81].flatMap((out, i) => SIDES.map((side) => ({ at: [side * 11, HALL.floor + 5, out] as const, reach: 27, color: 0xffc890, strength: [22, 19, 10][i]! })));
const LIGHTS: readonly RoomLight[] = [
  { at: [-4.2, 2, -1.4], reach: 9, color: CANDLELIGHT, strength: 5 },
  { at: [0, -4, -18], reach: 15, color: 0xffc890, strength: 9 },
  ...LAMPS.map(({ out }) => ({ at: [STAIR.halfWidth + 1.1, HALL.floor + 1.95, out] as const, reach: 9, color: CANDLELIGHT, strength: 0 })),
  ...PEDAL.across.map((across) => ({ at: [across, DAIS_TOP + 2.2, VOICES_OUT + 0.95] as const, reach: 8, color: 0xff8a3a, strength: 0 })),
  { at: [MUSIC_STAND[0], DAIS_TOP + 1.7, MUSIC_STAND[2] + 0.5], reach: 6, color: CANDLELIGHT, strength: 3 },
  { at: [0, DAIS_TOP + 1.9, HALL.far - 2.6], reach: 8, color: 0xffd9a0, strength: 0 },
  { at: [CONSOLE[0] + 1.7, DAIS_TOP + 2.1, CONSOLE[2] + 1.5], reach: 5.5, color: MOONLIGHT, strength: 9 },
  ...HALL_LAMPS,
  ...PILLARS.map(([across, up, out]) => ({ at: [across - Math.sign(across) * 2.1, up + SCONCE_UP + 0.5, out + 0.8] as const, reach: 9, color: CANDLELIGHT, strength: 5 })),
  ...CANDLES,
];
const SHAFTS: readonly Shaft[] = [
  { from: [-7, WINDOW.up + 8, WINDOW.out], to: [-0.6, HALL.floor, -44], wide: 9, color: MOONLIGHT, strength: 0.26 },
  { from: [6, WINDOW.up + 10, WINDOW.out], to: [0.8, HALL.floor, -66], wide: 8, color: MOONLIGHT, strength: 0.28 },
  { from: [9, WINDOW.up - 2, WINDOW.out], to: [13, HALL.floor, -34], wide: 7, color: MOONLIGHT, strength: 0.22 },
];
const CANDLE_LIGHT = LIGHTS.length - CANDLES.length;
const [LAMP_LIGHT, PIPE_LIGHT, DOOR_LIGHT] = [2, 2 + LAMPS.length, 3 + LAMPS.length + PEDAL.across.length] as const;

const across = (count: number, apart: number): number[] => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * apart);
const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
const lampPost = (out: number): Vec => [STAIR.halfWidth + 1.1, HALL.floor, out];

const flues = (count: number, apart: number, back: number, [wide, tall]: readonly [number, number], everyFiled: number): Piece[] =>
  across(count, apart).map((at, i): Piece => {
    const fromTheMiddle = Math.abs(i - (count - 1) / 2) / (count / 2);
    const rise = tall * (1.12 - 0.6 * fromTheMiddle ** 1.5 + (i % 2 ? 0.07 : 0));
    return { asset: i % everyFiled === 2 ? "filing_pipe" : "flue", at: [at, HALL.floor + ORGAN_CASE_TOP, HALL.far - back], scale: [wide, rise, wide] };
  });

const PIECES: readonly Piece[] = [
  { asset: "gallery", at: [0, 0, 0] },
  { asset: "stair_walls", at: [0, 0, -GALLERY.depth] },
  ...upTo(STAIR_FLIGHTS).map((flight): Piece => ({ asset: "stairs", at: [0, (HALL.floor / (STAIR.steps - 1)) * (STAIR.steps / STAIR_FLIGHTS) * flight, -GALLERY.depth + ((STAIR.foot + GALLERY.depth) / STAIR_FLIGHTS) * flight] })),
  { asset: "mop", at: [6.4, 0, -0.6] },
  { asset: "dais", at: [0, HALL.floor, DAIS.foot] },
  { asset: "organ_case", at: [0, HALL.floor, HALL.far] },
  ...upTo(CASE_BAYS.count).flatMap((bay) => SIDES.flatMap((side) => CASE_BAYS.up.map((up): Piece => ({ asset: "case_panel", at: [side * (DOOR.halfWidth + 0.5 + (bay + 0.5) * CASE_BAYS.wide), HALL.floor + up, HALL.far] })))),
  ...flues(27, 1.04, 0.75, [1, 0.95], 5),
  ...flues(17, 1.72, 2.1, [1.7, 1.7], 40),
  { asset: "console", at: CONSOLE },
  { asset: "music_stand", at: MUSIC_STAND },
  { asset: "window", at: [0, WINDOW.up, WINDOW.out], scale: GIANT },
  ...upTo(AISLE.bays).map((bay): Piece => ({ asset: "aisle", at: [0, HALL.floor + AISLE_LIES, STAIR.foot - bay * AISLE.long] })),
  ...upTo(13).flatMap((bay) => SIDES.map((side): Piece => ({ asset: "floor_bay", at: [(side * HALL.halfWidth) / 2, HALL.floor, (-bay * BAY) / 2] }))),
  ...upTo(7).flatMap((bay) => SIDES.map((side): Piece => ({ asset: "wall_bay", at: [side * HALL.halfWidth, HALL.floor, -(bay + 0.5) * BAY], turn: -side * (Math.PI / 2), scale: GIANT }))),
  ...across(4, BAY).flatMap((at): Piece[] => [{ asset: "wall_bay", at: [at, HALL.floor, 0.4], turn: Math.PI, scale: GIANT }, { asset: "wall_bay", at: [at, HALL.floor, HALL.far - DOOR.depth - 0.5], scale: GIANT }]),
  ...PILLARS.flatMap(([at, up, out]): Piece[] => [
    { asset: "column", at: [at, up, out] },
    { asset: "shaft", at: [at, up + COLUMN_TALL, out] },
    { asset: "sconce", at: [at, up + SCONCE_UP, out] },
  ]),
  ...LAMPS.map(({ out }): Piece => ({ asset: "lantern", at: lampPost(out) })),
  ...PEDAL.across.map((at, i): Piece => ({ asset: "voice_pipe", at: [at, DAIS_TOP, VOICES_OUT], scale: [1, PIPE_HEIGHTS[i]!, 1] })),
  ...numbersOn(DESKS, ([at]) => Math.abs(at) < PEW.aisle + PEW.apart),
  ...TUBE.across.flatMap((at) => across(3, TUBE.length).map((along): Piece => ({ asset: "tube", at: [at, HALL.floor + TUBE.up + Math.abs(at) / 5, HALL.far / 2 + along] }))),
];
const SHEET: Piece = { asset: "read_it_back", at: [MUSIC_STAND[0], MUSIC_STAND[1] + 1.25, MUSIC_STAND[2] + 0.03], pitch: -0.4 };
const STRANGER_WAITS: readonly [Vec, Vec] = [[0, HALL.floor, -66], [0, HALL.floor, -82]];
const SEATS = [...DESKS.map((at) => ({ at, hasDesk: true })), { at: WITHOUT_A_DESK, hasDesk: false }];
const WALKERS = SIDES.flatMap((side) => upTo(WALKERS_A_SIDE).map((index) => ({ side, index, name: `walker_${side}_${index}` })));

const moving: Readonly<Record<string, Piece>> = {
  ...crewOf(SEATS),
  ...Object.fromEntries(WALKERS.map(({ name, index }) => [name, { asset: `walker_${habitOf(index)}`, at: HIDDEN }])),
  ...Object.fromEntries(upTo(MOST_GUESTS).map((i) => [`robe_${i}`, { asset: "robe", at: HIDDEN }])),
  ...Object.fromEntries(HOOKS.map((at, i) => [`hung_${i}`, { asset: "robe_hung", at }])),
  ...Object.fromEntries(PEDAL.across.flatMap((at, i): [string, Piece][] => [
    [`pedal_${i}`, { asset: "pedal", at: [at, DAIS_TOP, PEDAL.out] }],
    [`mouth_${i}`, { asset: "mouth", at: [at, DAIS_TOP, VOICES_OUT], scale: [1, PIPE_HEIGHTS[i]!, 1] }],
    [`taper_${i}`, { asset: "flame", at: [MUSIC_STAND[0] + [-0.75, -0.55, 0.55, 0.75][i]!, MUSIC_STAND[1] + 1.18, MUSIC_STAND[2]] }],
  ])),
  ...Object.fromEntries(LAMPS.map(({ name, out }) => [`lamp_${name}`, { asset: "flame", at: [lampPost(out)[0], HALL.floor + 1.895, out] }])),
  ...Object.fromEntries(TUBE.across.map((_, i) => [`capsule_${i}`, { asset: "capsule", at: HIDDEN }])),
  sheet: SHEET,
  stranger: { asset: "stranger", at: STRANGER_WAITS[0] },
  leaf_left: { asset: "door_half", at: [-DOOR.halfWidth / 2, DAIS_TOP, HALL.far + 0.08] },
  leaf_right: { asset: "door_half", at: [DOOR.halfWidth / 2, DAIS_TOP, HALL.far + 0.08] },
};

const smooth = (share: number): number => {
  const s = Math.min(1, Math.max(0, share));
  return s * s * (3 - 2 * s);
};
const distance = (from: Vec, to: Vec): number => Math.hypot(to[0] - from[0], to[2] - from[2]);
const bearing = (from: Vec, to: Vec): number => Math.atan2(to[0] - from[0], to[2] - from[2]);
const sungNow = (beat: number): number => {
  const note = QUESTION.find(({ beat: from, beats }) => beat >= from && beat < from + beats);
  return note ? PEDALS.indexOf(note.midi) : -1;
};
const lampArrival = (out: number): Arrival => ({ at: [0, HALL.floor, out], turn: TOWARDS_THE_ORGAN });

export default {
  lender: null,
  next: [],
  brief: () => "",
  furnish: () => ({
    arrivals: {
      start: { at: [0, 0, -1.4], turn: TOWARDS_THE_ORGAN },
      ...(Object.fromEntries(LAMPS.map(({ name, out }) => [name, lampArrival(out)])) as Record<Lamp, Arrival>),
    },
    air: HALL_AIR,
    spaces: [{ from: [-HALL.halfWidth, HALL.floor, HALL.far - DOOR.depth], to: [HALL.halfWidth, HALL.floor + HALL.height, 0], echo: 4 }],
    floors: FLOORS,
    walls: WALLS,
    gates: { door: CLOSED_DOOR },
    footings: {},
    pieces: PIECES,
    borrowed: [],
    moving,
    panes: [],
    seats: {},
    keys: {},
    lights: LIGHTS,
    shafts: SHAFTS,
    voices: VOICES,
  }),
  run(live) {
    const ledger = new Ledger(live.log);
    let pressed: ReadonlySet<number> = new Set();
    const crew = new Crew(live, SEATS);
    let [suspicion, lamp] = [0, -1];
    let caught: { readonly clock: number; readonly beat: number } | null = null;
    let [wasWatching, hasGone] = [false, false];
    let waitsAt = 0;

    return {
      step({ clock, dt, beat, guests }) {
        const deeds = ledger.read(clock);
        const you = guests.find(({ isYou }) => isYou);
        const isWearing = (id: string) => deeds.some(({ what }) => what === putOn(id));
        const isSolved = isAnswered(deeds);
        const solvedFor = isSolved ? clock - deeds.findLast(({ what }) => what.startsWith(TREAD))!.at / 1000 : 0;

        if (you && isInTheHall(you.at) && !isSolved && !caught) suspicion = suspect(suspicion, { beat, speed: you.speed, turn: you.turn, isRobed: isWearing(you.id) }, dt);
        else if (!caught) suspicion = Math.max(0, suspicion - dt);
        if (suspicion === 1 && !caught) caught = { clock, beat };
        if (caught && clock - caught.clock > CAUGHT.falls) {
          live.wake(LAMPS[Math.max(lamp, 0)]!.name);
          [caught, suspicion] = [null, 0];
        }
        live.breathe(caught && clock - caught.clock > CAUGHT.stares ? NIGHT : HALL_AIR, 0.5);

        const passed = you && you.at[1] < DAIS_TOP + 0.5 ? LAMPS.findLastIndex(({ out }) => you.at[2] < out + 1) : -1;
        if (passed > lamp) {
          lamp = passed;
          live.rest(LAMPS[lamp]!.name);
        }
        for (const [i, { name }] of LAMPS.entries()) {
          live.show(`lamp_${name}`, i <= lamp);
          live.shine(LAMP_LIGHT + i, i <= lamp ? 5 : 0);
        }

        const isWatching = suspicion > 0;
        const stroke = Math.floor(beat * STROKES_PER_BEAT);
        const bow = isSolved ? BOW.deep * smooth(solvedFor / BOW.in) : 0;
        const staredFrom = caught ? WARNED_WITHIN + (clock - caught.clock) * STARES_SPREAD : WARNED_WITHIN * suspicion;
        const attention = (at: Vec) => (you ? smooth((staredFrom - distance(at, you.at)) / 5) : 0);
        const towards = (at: Vec, turn: number) => (you && isWatching ? turnTowards(turn, bearing(at, you.at), attention(at)) : turn);
        const sitters = crew.step(you, stroke, isWatching || wasWatching, (at) => {
          const stares = isWatching ? attention(at) : 0;
          return { turn: towards(at, TOWARDS_THE_ORGAN), bow, isTyping: !isSolved && stroke % 8 !== 7 && stares === 0, stares };
        });
        wasWatching = isWatching;
        const walkingBeat = caught ? caught.beat : beat - (solvedFor * TEMPO) / 60;
        const walkers = WALKERS.map(({ name, side, index }): Watcher => {
          const { at, turn: ahead, sway } = walkerAt(walkingBeat, index, side);
          const turn = towards(at, turnTowards(ahead, TOWARDS_THE_ORGAN, isSolved ? 1 : 0));
          const [habit, size] = [habitOf(index), sizeOf(index)];
          live.move(name, { asset: `walker_${habit}${you && distance(at, you.at) < SEEN_FINE_WITHIN ? "_fine" : ""}`, at, turn, roll: sway, pitch: bow, scale: [size, size, size] });
          return { at, turn, size, hood: walkingHood(HABITS[habit]!), stares: isWatching ? attention(at) : 0 };
        });
        glint(live, you, [...sitters, ...walkers]);
        burn(live, CANDLE_LIGHT, you, clock, [...crew.candles, ...walkers.map(({ at, turn, size }) => stood(at, turn, HELD_FLAME, size))]);

        const waits = Math.max(lamp, 0);
        const spot = STRANGER_WAITS[waitsAt];
        const isLookedAt = you !== undefined && spot !== undefined && Math.cos(you.turn - bearing(you.at, spot)) > 0.3;
        if (waits !== waitsAt && !isLookedAt) waitsAt = waits;
        live.show("stranger", spot !== undefined);
        live.show(`sitter_${DESKS.length}`, spot === undefined);
        if (you && spot) live.move("stranger", { asset: "stranger", at: spot, turn: bearing(spot, you.at) });

        const robed = guests.filter(({ id }) => isWearing(id));
        for (const i of upTo(MOST_GUESTS)) {
          const guest = robed[i];
          live.show(`robe_${i}`, guest?.isSeen ?? false);
          if (guest) live.move(`robe_${i}`, { asset: "robe", at: guest.at, turn: guest.turn });
        }
        for (const [i, at] of HOOKS.entries()) {
          live.show(`hung_${i}`, i >= robed.length);
          if (you && !isWearing(you.id) && i >= robed.length) live.offer({ at: [at[0], 1.2, at[2]], verb: "Put on a robe", press: () => ledger.tell(putOn(you.id), clock) });
        }

        const out = you?.at[2] ?? 0;
        const isSilent = out < LAMPS[1].out && out > LAMPS[2].out;
        const isAlone = out < LAMPS[2].out;
        const loudness = caught || isSolved ? 0 : 1 - 0.6 * suspicion;
        live.sing("hum", caught ? 0 : 0.6);
        live.sing("typing", isAlone || isSolved ? 0 : caught ? 0.4 * (1 - smooth((clock - caught.clock) / CAUGHT.hushes)) : loudness);
        live.sing("bell", isAlone ? 0 : loudness);
        live.sing("choir", isSilent ? 0 : loudness);
        live.sing("answer", isSolved ? (solvedFor < ANSWERS_FOR ? 1 : 0.3) : 0);

        const treading = new Set(guests.map(({ at }) => pedalUnder(at)).filter((pedal) => pedal >= 0));
        const sung = loudness > 0 && !isSilent ? sungNow(beat % BEATS) : -1;
        const right = answered(deeds);
        for (const [i, at] of PEDAL.across.entries()) {
          const isDown = treading.has(i);
          if (isDown && !pressed.has(i)) {
            live.play(pipe(PEDALS[i]!), [at, DAIS_TOP + 2, VOICES_OUT]);
            const deed = { what: tread(i) };
            if (you && pedalUnder(you.at) === i && !isSolved && answered([...deeds, deed]) !== right) ledger.tell(deed.what, clock);
          }
          const isSpeaking = isDown || isSolved || sung === i;
          live.move(`pedal_${i}`, { asset: "pedal", at: [at, DAIS_TOP - (isDown ? PEDAL_SINKS : 0), PEDAL.out] });
          live.show(`mouth_${i}`, isSpeaking);
          live.shine(PIPE_LIGHT + i, isSpeaking ? 9 : 0);
          live.show(`taper_${i}`, i < right);
        }
        pressed = treading;

        for (const [i, at] of TUBE.across.entries()) {
          const flown = (beat / CAPSULE_FLIES_FOR + i / TUBE.across.length) % 1;
          live.move(`capsule_${i}`, { asset: "capsule", at: [at, HALL.floor + TUBE.up + Math.abs(at) / 5, HALL.far * (1 - flown)] });
        }

        const taken = deeds.find(({ what }) => what === TAKE_THE_SLIP);
        const hasArrived = solvedFor > SLIP_ARRIVES_IN;
        live.show("sheet", !taken);
        live.move("sheet", { ...SHEET, asset: hasArrived ? "report" : "read_it_back" });
        if (hasArrived && !taken) live.offer({ at: [MUSIC_STAND[0], MUSIC_STAND[1] + 1.2, MUSIC_STAND[2]], verb: "Take the slip", press: () => ledger.tell(TAKE_THE_SLIP, clock) });
        const openness = taken ? smooth((clock - taken.at / 1000) / DOOR_OPENS_IN) : 0;
        for (const [name, side] of [["leaf_left", -1], ["leaf_right", 1]] as const) live.move(name, { asset: "door_half", at: [side * DOOR.halfWidth * (0.5 + openness * 0.96), DAIS_TOP, HALL.far + 0.08] });
        live.bar("door", openness < 0.8);
        live.shine(DOOR_LIGHT, 8 * openness);
        if (out < THROUGH_THE_DOOR && !hasGone) {
          hasGone = true;
          live.go(NEXT, "start");
        }
      },
    };
  },
} satisfies Elsewhere;
