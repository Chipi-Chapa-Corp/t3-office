import type { Air, Block, Elsewhere } from "../../elsewhere/elsewhere.ts";
import type { Piece } from "../../venues/venue.ts";
import { flat, slope } from "../../world/floors.ts";
import type { Vec } from "../../world/sculptor.ts";
import { GIANT } from "../giants.ts";
import { Ledger } from "../ledger.ts";
import { KNOCK_BEATS, TEMPO } from "../motif.ts";
import { answerTo, LONGEST_PAUSE, READ_BACK } from "../stone/knocks.ts";
import { knock } from "../stone/sounds.ts";
import { choose, descend, pushShelf, RIGHT_ANSWERS, type Way } from "./descent.ts";
import { FIRST_ROOM, type Furniture, furnish, type Thing, USUAL } from "./oddities.ts";
import { OneDoorAhead, shiftOf } from "./oneDoorAhead.ts";
import { VOICES } from "./score.ts";
import { GREAT_DOOR, ROOM, RUN, STAIR, STOREY } from "./sizes.ts";

const { halfWidth, halfDepth, height } = ROOM;
const HALF_STAIR = STAIR.width / 2;
const WALL = 0.3;
const OVER_THE_SILL = 0.35;
const OPEN_THE_DOOR = "door";
const READ_IT_BACK = "back";
const HALL_OF_THE_CONGREGATION = "congregation";
const KNOCKS_EVERY = 9;
const KNOCKS_AFTER = 1.6;
const BEHIND_THE_DOOR: Vec = [0, 1.2, -halfDepth - 0.4];
const SLIDES_FOR = 1.8;
const BLACKOUT_FOR = 0.9;
const LEANS_BY = -0.55;
const ASIDE = -2.02;
const RISE = STAIR.drop / STAIR.steps;

const LEVELS = { main: [0, 0, 0], below: [0, -STOREY.down, -STOREY.out], above: [0, STOREY.down, STOREY.out] } as const satisfies Record<string, Vec>;
type Level = keyof typeof LEVELS;
const LEVEL_NAMES = Object.keys(LEVELS) as Level[];
const THINGS = Object.keys(USUAL) as Thing[];
const HIDDEN: Piece = { asset: "tally", at: [0, -40, 0] };

const HALL = { rows: 14, columns: 16, floor: -14, near: -30, far: -86, width: 42 } as const;
const TYPISTS = Array.from({ length: HALL.rows * HALL.columns }, (_, i): Vec => {
  const [row, column] = [Math.floor(i / HALL.columns), i % HALL.columns];
  const aisle = column < HALL.columns / 2 ? -1.6 : 1.6;
  return [((column + 0.5) / HALL.columns - 0.5) * HALL.width + aisle, HALL.floor, HALL.near + ((HALL.far - HALL.near) * row) / (HALL.rows - 1)];
});
const TOWARDS_THE_ORGAN = Math.PI;
const PILLARS = [-34, -52, -70].flatMap((out) => [-27, 27].map((across): Vec => [across, HALL.floor, out]));

const DARK = { color: 0, strength: 0 } as const;
const CELLAR_AIR: Air = { dark: 1, moon: 0.45, colour: 0.86, fog: { color: 0x050403, from: 3, to: 15 }, ambient: { color: 0x7a6450, strength: 0.2 }, edge: DARK };
const SNUFFED: Air = { ...CELLAR_AIR, fog: { color: 0, from: 0, to: 0.6 }, ambient: { color: 0, strength: 0 } };
const HALL_AIR: Air = { dark: 1, moon: 0.45, colour: 0.9, fog: { color: 0x26343a, from: 24, to: 170 }, ambient: { color: 0x5f6c72, strength: 0.2 }, edge: { color: 0xa8c8d6, strength: 0.7 } };

const CANDLE = { reach: 7.5, color: 0xffc592, strength: 5 } as const;
const LIGHTS = [
  { ...CANDLE, at: [-0.5, 1.12, 0.1] },
  { at: [-halfWidth + 1.15, 0.55, -1.35], reach: 2.6, color: 0xff6a24, strength: 1.6 },
  { ...CANDLE, at: [-0.5, 1.12 - STOREY.down, 0.1 - STOREY.out] },
  { ...CANDLE, at: [-0.5, 1.12 + STOREY.down, 0.1 + STOREY.out] },
  { at: [0, 0.4 - STOREY.down / 2 + 1.2, -halfDepth - RUN / 2], reach: 3.4, color: 0xffbe88, strength: 1.4 },
  { at: [0, 0.4 + STOREY.down / 2 + 1.2, halfDepth + RUN / 2], reach: 3.4, color: 0xffbe88, strength: 1.4 },
  { at: [0, 1.5, -halfDepth - 0.7], reach: 5, color: 0xffb070, strength: 0 },
  { at: [-12, HALL.floor + 5, -38], reach: 42, color: 0xffa050, strength: 0 },
  { at: [12, HALL.floor + 5, -60], reach: 46, color: 0xffa050, strength: 0 },
  { at: [0, HALL.floor + 16, -84], reach: 60, color: 0xff7a30, strength: 0 },
] as const;
const [MAIN, EMBER, BELOW, ABOVE, FLIGHT_DOWN, FLIGHT_UP, SPILL, ...IN_THE_HALL] = LIGHTS.map((_, i) => i) as [number, number, number, number, number, number, number, ...number[]];

const block = (x: readonly [number, number], y: readonly [number, number], z: readonly [number, number]): Block => ({ from: [x[0], y[0], z[0]], to: [x[1], y[1], z[1]] });
const raised = ({ from, to }: Block, [across, up, out]: Vec): Block => ({ from: [from[0] + across, from[1] + up, from[2] + out], to: [to[0] + across, to[1] + up, to[2] + out] });
const lifted = (piece: Piece, [across, up, out]: Vec): Piece => ({ ...piece, at: [piece.at[0] + across, piece.at[1] + up, piece.at[2] + out] });

const ROOM_WALLS: readonly Block[] = [
  block([-halfWidth - WALL, -halfWidth], [0, height], [-halfDepth - WALL, halfDepth + WALL]),
  block([halfWidth, halfWidth + WALL], [0, height], [-halfDepth - WALL, halfDepth + WALL]),
  ...[-halfDepth - WALL, halfDepth].flatMap((out) => [block([-halfWidth, -HALF_STAIR], [0, height], [out, out + WALL]), block([HALF_STAIR, halfWidth], [0, height], [out, out + WALL])]),
];
const flightWalls = (bottom: number, foot: number): Block[] => [-HALF_STAIR - WALL, HALF_STAIR].map((across) => block([across, across + WALL], [bottom, bottom + STAIR.drop + height], [foot, foot + RUN]));
const FURNITURE_GATES = {
  table: block([-0.98, -0.02], [0, 0.74], [-0.25, 0.45]),
  boiler: block([-halfWidth, -halfWidth + 0.9], [0, 1.6], [-1.75, -0.95]),
  shelf: block([halfWidth - 0.36, halfWidth], [0, 1.8], [0.03, 1.47]),
  cupboard: block([-0.95, 0.95], [0, 2.3], [-halfDepth, -halfDepth + 0.45]),
  chair_a: block([-1.56, -1.14], [0, 0.9], [0, 0.4]),
  chair_b: block([0.12, 0.52], [0, 0.9], [0.15, 0.55]),
  chair_c: block([-0.6, -0.2], [0, 0.9], [0.88, 1.28]),
} satisfies Partial<Record<Thing, Block>>;
const FURNITURE_NAMES = Object.keys(FURNITURE_GATES) as (keyof typeof FURNITURE_GATES)[];
const DOOR = block([-HALF_STAIR, HALF_STAIR], [0, STAIR.headroom], [-halfDepth - WALL, -halfDepth - 0.06]);

const flat3 = ([across, up, out]: Vec) => flat({ x0: across - halfWidth, x1: across + halfWidth, z0: out - halfDepth, z1: out + halfDepth }, up);
const flightFloor = (foot: number, bottom: number) => ({ ...slope({ x0: -HALF_STAIR, x1: HALF_STAIR, z0: foot, z1: foot + RUN }, bottom + RISE, bottom + STAIR.drop - RISE), treads: STAIR.steps - 1 });

const moving: Readonly<Record<string, Piece>> = {
  ...Object.fromEntries(LEVEL_NAMES.map((level) => [`${level}_shell`, { asset: "room", at: LEVELS[level] }])),
  ...Object.fromEntries(LEVEL_NAMES.flatMap((level) => THINGS.map((thing) => [`${level}_${thing}`, HIDDEN]))),
  flight_down: { asset: "flight", at: [0, 0, -halfDepth] },
  flight_up: { asset: "flight", at: [0, STOREY.down, STOREY.out - halfDepth] },
  ...Object.fromEntries(Array.from({ length: RIGHT_ANSWERS }, (_, i) => [`tally_${i}`, HIDDEN])),
  leaf_left: HIDDEN,
  leaf_right: HIDDEN,
  plate: HIDDEN,
  organ: { asset: "organ", at: [0, HALL.floor, -96], scale: GIANT },
  ...Object.fromEntries(PILLARS.map((at, i) => [`pillar_${i}`, { asset: "pillar", at, scale: GIANT }])),
  ...Object.fromEntries(TYPISTS.flatMap((at, i) => [[`typist_${i}`, { asset: "typist", at }], [`desk_${i}`, { asset: "desk", at, turn: TOWARDS_THE_ORGAN }]])),
};
const IN_VIEW = ["organ", ...PILLARS.map((_, i) => `pillar_${i}`), ...TYPISTS.flatMap((_, i) => [`typist_${i}`, `desk_${i}`])];

const OPEN_FOR = GREAT_DOOR.opens + GREAT_DOOR.stays + GREAT_DOOR.shuts;

const ease = (share: number): number => {
  const s = Math.min(1, Math.max(0, share));
  return s * s * (3 - 2 * s);
};

export function doorOpenness(seconds: number): number {
  const { opens, stays, shuts } = GREAT_DOOR;
  return seconds < 0 ? 0 : seconds < opens + stays ? ease(seconds / opens) : 1 - ease((seconds - opens - stays) / shuts);
}

function waysOut([, up, out]: Vec): Way | null {
  const sill = halfDepth + RUN + OVER_THE_SILL;
  if (up < -STOREY.down / 2 && out < -sill) return "down";
  return up > STOREY.down / 2 && out > sill ? "up" : null;
}

const isInRoom = ([, , out]: Vec): boolean => Math.abs(out) < halfDepth;

export default {
  lender: null,
  next: [HALL_OF_THE_CONGREGATION],
  brief: () => "",
  furnish: () => ({
    arrivals: { start: { at: [0, STAIR.drop * 0.62, halfDepth + RUN * 0.62], turn: Math.PI }, door: { at: [1.1, 0, 1.5], turn: Math.PI } },
    air: CELLAR_AIR,
    spaces: [
      ...LEVEL_NAMES.map((level) => ({ ...raised(block([-halfWidth, halfWidth], [0, height], [-halfDepth, halfDepth]), LEVELS[level]), echo: 0.9 })),
      { ...block([-HALF_STAIR, HALF_STAIR], [-STOREY.down, height], [-halfDepth - RUN, -halfDepth]), echo: 1.4 },
      { ...block([-HALF_STAIR, HALF_STAIR], [0, STOREY.down + height], [halfDepth, halfDepth + RUN]), echo: 1.4 },
    ],
    floors: [...LEVEL_NAMES.map((level) => flat3(LEVELS[level])), flightFloor(-halfDepth - RUN, -STOREY.down), flightFloor(halfDepth, 0)],
    walls: [...LEVEL_NAMES.flatMap((level) => ROOM_WALLS.map((wall) => raised(wall, LEVELS[level]))), ...flightWalls(-STOREY.down, -halfDepth - RUN), ...flightWalls(0, halfDepth)],
    gates: { ...FURNITURE_GATES, door: DOOR },
    footings: {},
    pieces: [],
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
    const shown = new Map<string, boolean>();
    const ledger = new Ledger(live.log);
    let [stoodOn, seenTurn] = [0, -1];
    let isRested = false;
    const ahead = new OneDoorAhead();
    let knocks: readonly number[] = [];
    let [misses, heardUntil] = [0, 0];
    const show = (name: string, isShown: boolean) => {
      if (shown.get(name) === isShown) return;
      shown.set(name, isShown);
      live.show(name, isShown);
    };
    const put = (name: string, piece: Piece | null) => {
      show(name, piece !== null);
      if (piece) live.move(name, piece);
    };
    return {
      step({ clock, dt, guests }) {
        const deeds = ledger.read(clock);
        const you = guests.find(({ isYou }) => isYou);
        let landing = descend(live.copy, deeds);
        if (you && isInRoom(you.at) && Math.abs(you.at[1]) < 0.5) stoodOn = landing.turn;
        const way = you ? waysOut(you.at) : null;
        if (way === "up" && landing.turn === 0) live.leave();
        else if (way) {
          const isAnswer = stoodOn === landing.turn;
          if (isAnswer) {
            ledger.tell(choose(way, landing.turn), clock);
            landing = descend(live.copy, ledger.read(clock));
            seenTurn = landing.turn;
          }
          live.shift(shiftOf(way));
          ahead.shift(shiftOf(way));
          stoodOn = landing.turn;
        }
        const { turn, streak } = landing;
        const isLast = streak === RIGHT_ANSWERS;
        const isBlackout = seenTurn !== -1 && seenTurn !== turn && clock * 1000 - landing.changedAt < BLACKOUT_FOR * 1000;
        if (!isBlackout) seenTurn = turn;
        const glance = { clock, you: you?.at ?? ([0, 0, 0] as const) };

        const after = (choice: Way) => descend(live.copy, [...deeds, { what: choose(choice, turn), at: clock * 1000 }]);
        const furniture: Record<Level, Furniture | null> = {
          main: { ...furnish(landing.oddity, glance), ...(turn === 0 ? FIRST_ROOM : {}) },
          below: isLast ? null : furnish(after("down").oddity, glance),
          above: turn === 0 ? null : furnish(after("up").oddity, glance),
        };
        const pushedAt = deeds.find(({ what }) => what === pushShelf)?.at;
        const aside = pushedAt === undefined ? 0 : ease((clock - pushedAt / 1000) / SLIDES_FOR);
        const flicker = 1 + 0.07 * Math.sin(clock * 11.3) + 0.05 * Math.sin(clock * 23.7 + 1);
        for (const level of LEVEL_NAMES) {
          show(`${level}_shell`, furniture[level] !== null);
          for (const thing of THINGS) {
            const piece = furniture[level]?.[thing] ?? null;
            const alive =
              piece && thing === "flame" ? { ...piece, pitch: (turn === 0 && level === "main" ? LEANS_BY * (1 - aside) : 0) + 0.06 * Math.sin(clock * 3.1), scale: [1, flicker, 1] as const }
              : piece && thing === "cupboard" ? { ...piece, at: [ASIDE * aside, 0, piece.at[2]] as const }
              : piece;
            put(`${level}_${thing}`, alive && lifted(alive, LEVELS[level]));
          }
        }
        for (const name of FURNITURE_NAMES) live.bar(name, furniture.main?.[name] ? (name === "cupboard" ? aside < 0.9 : furniture.main[name]!.at[1] < 1) : false);
        for (let i = 0; i < RIGHT_ANSWERS; i += 1) {
          const isStruck = i === 4;
          put(`tally_${i}`, i < streak ? { asset: "tally", at: [isStruck ? 1.02 : 0.9 + (i % 5) * 0.055 + (i > 4 ? 0.36 : 0), 1.72, halfDepth - 0.012], turn: Math.PI, roll: isStruck ? 1.15 : 0 } : null);
        }

        const openedAt = isLast ? deeds.findLast(({ what }) => what === OPEN_THE_DOOR)?.at : undefined;
        const openFor = openedAt === undefined ? Infinity : clock - openedAt / 1000;
        const openness = doorOpenness(openFor);
        const typing = openness * (1 - ease((openFor - GREAT_DOOR.noticed) / GREAT_DOOR.wave));
        const swing = Math.acos(1 - GREAT_DOOR.ajar / STAIR.width) * openness;
        put("leaf_left", isLast ? { asset: "door_leaf", at: [-HALF_STAIR, 0, -halfDepth - 0.14], turn: swing } : null);
        put("leaf_right", isLast ? { asset: "door_leaf", at: [HALF_STAIR, 0, -halfDepth - 0.14], turn: -swing, scale: [-1, 1, 1] } : null);
        live.bar("door", isLast);
        if (you) live.lead(ahead.step(guests.map(({ at }) => at), you.at, { up: turn > 0, down: !isLast && (turn > 0 || aside === 1) }, dt));
        show("flight_down", !isLast);
        show("flight_up", true);
        for (const name of IN_VIEW) show(name, openness > 0);
        if (openness > 0) {
          const stroke = Math.floor(clock * 12.8);
          for (const [i, at] of TYPISTS.entries()) {
            const noticedFor = openFor - GREAT_DOOR.noticed - (GREAT_DOOR.wave * (HALL.near - at[2])) / (HALL.near - HALL.far);
            live.move(`typist_${i}`, { asset: "typist", at, turn: TOWARDS_THE_ORGAN * (1 - ease(noticedFor / GREAT_DOOR.turnsIn)), pitch: noticedFor > 0 || stroke % 16 === 7 ? 0 : 0.028 * ((stroke + (i % 2)) % 2) });
          }
        }

        const lit = isBlackout ? 0 : flicker;
        live.shine(MAIN, CANDLE.strength * lit);
        live.shine(EMBER, furniture.main?.boiler && !isBlackout ? 1.6 + 0.4 * Math.sin(clock * 2.3) : 0);
        live.shine(BELOW, furniture.below ? CANDLE.strength * flicker : 0);
        live.shine(ABOVE, furniture.above ? CANDLE.strength * flicker : 0);
        live.shine(FLIGHT_DOWN, isLast || turn === 0 && aside === 0 ? 0 : 1.5 * flicker);
        live.shine(FLIGHT_UP, 1.5 * flicker);
        live.shine(SPILL, 6 * openness * flicker);
        for (const light of IN_THE_HALL) live.shine(light, 46 * openness);
        if (openness > 0) live.breathe(HALL_AIR, GREAT_DOOR.opens);
        else live.breathe(isBlackout ? SNUFFED : CELLAR_AIR, isBlackout ? 0.12 : 0.5);
        live.sing("hum", isBlackout ? 0 : 0.5 + streak * 0.05);
        for (let i = 0; i < RIGHT_ANSWERS; i += 1) live.sing(`tone_${i}`, i < streak && !isBlackout ? 0.6 : 0);
        live.sing("typing", typing);
        live.sing("choir", openFor > GREAT_DOOR.noticed ? 0 : openness);

        if (turn === 0 && pushedAt === undefined) live.offer({ at: [0, 1.2, -halfDepth + 0.6], verb: "Push the cupboard", press: () => ledger.tell(pushShelf, clock) });
        const isAnswered = isLast && deeds.some(({ what }) => what === READ_IT_BACK);
        const quietFor = openFor - OPEN_FOR - KNOCKS_AFTER;
        const isKnocking = isLast && !isAnswered && openedAt !== undefined && quietFor > 0;
        if (isKnocking) {
          const phase = quietFor % KNOCKS_EVERY;
          for (const beat of KNOCK_BEATS) {
            const at = clock - phase + (beat * 60) / TEMPO;
            if (at > heardUntil && at <= clock) live.play(knock(1, 1), BEHIND_THE_DOOR);
          }
          heardUntil = clock;
        }
        put("plate", isLast && openedAt !== undefined ? { asset: "read_it_back", at: [0, STAIR.headroom + 0.2, -halfDepth - 0.06] } : null);
        const knockBack = () => {
          live.play(knock(2, 0.7), BEHIND_THE_DOOR);
          knocks = [...knocks.filter((at) => clock - at < LONGEST_PAUSE), clock];
          const answer = knocks.length < 3 ? "listens" : answerTo(knocks, misses, READ_BACK);
          if (answer === "listens") return;
          knocks = [];
          if (answer === "opens") ledger.tell(READ_IT_BACK, clock);
          else misses += 1;
        };
        const atTheDoor = { at: [0, 1.1, -halfDepth + 0.4] } as const;
        if (isAnswered) live.offer({ ...atTheDoor, verb: "Go in", press: () => live.go(HALL_OF_THE_CONGREGATION, "start") });
        else if (isKnocking) live.offer({ ...atTheDoor, verb: "Knock", press: knockBack });
        else if (isLast && openedAt === undefined) live.offer({ ...atTheDoor, verb: "Open", press: () => ledger.tell(OPEN_THE_DOOR, clock) });
        if (isLast && !isRested) {
          isRested = true;
          live.rest("door");
        }
      },
    };
  },
} satisfies Elsewhere;
