import type { Air, Elsewhere } from "../../elsewhere/elsewhere.ts";
import type { Piece, RoomLight } from "../../venues/venue.ts";
import type { FloorPiece } from "../../world/floors.ts";
import type { Vec } from "../../world/sculptor.ts";
import { CHAPTERS } from "../index.ts";
import { Ledger } from "../ledger.ts";
import { hertz, strike } from "../strike.ts";
import { VOICES } from "./score.ts";
import type { Spot, Tower } from "./shadows.ts";
import { GATE_AT, GATE_DOOR, LIT_LAMPS, PIECES, WALLS } from "./townSquares.ts";
import { holds, isleAt, type Isle, isSpent, MOON, moonAt, readMoon, shadowsUnder, TOWERS, turned, WINCHES, WINDS, type WinchName } from "./townPlan.ts";

const NEXT = "archive";
const IS_THERE_A_NEXT = `./${NEXT}/place.ts` in CHAPTERS;
const NOWHERE = { x0: -90, x1: 90, z0: -100, z1: 70 } as const;
const FORGIVES = 0.22;
const FALLS_FOR = 1.3;
const GRAVITY = 9.8;
const [TURNS_IN, TIDY_AFTER] = [0.32, 360];
const SWINGS = { most: 75, eases: 4 } as const;
const GATE_OPENS_IN = 2.6;
const NEAR_THE_GATE = 4.2;
const HANGS = 30;
const MIST_AT = -6;
const AXLE = 1.2;
const CRANK_AT = 0.86;

const TOWN_AIR: Air = { dark: 1, moon: 0.5, colour: 0.8, fog: { color: 0x26334d, from: 16, to: 105 }, ambient: { color: 0x7f92ba, strength: 0.62 }, edge: { color: 0xa9c0ea, strength: 0.6 } };
const IN_THE_MIST: Air = { ...TOWN_AIR, fog: { color: 0x5d7196, from: 0, to: 0.6 } };

const LIGHTS: readonly RoomLight[] = [
  { at: [0, HANGS, 0], reach: 90, color: 0xbfd0f2, strength: 0 },
  ...LIT_LAMPS.map((at) => ({ at, reach: 8, color: 0xffc98a, strength: 9 })),
];
const [MOONLIGHT, MOON_GIVES] = [0, 170];

const solid: FloorPiece = { quad: NOWHERE, rise: [0, 0, 0, 0] };
const towers = Object.entries(TOWERS) as [keyof typeof TOWERS, Tower][];
const winches = Object.keys(WINCHES) as WinchName[];
const HIDDEN: Vec = [0, -60, 0];

const moving = {
  moon: { asset: "moon", at: HIDDEN },
  chain: { asset: "chain", at: HIDDEN },
  mist: { asset: "mist", at: [0, MIST_AT, -14], scale: [4, 2, 4] },
  drawers: { asset: "drawers", at: [GATE_AT[0], 0, GATE_AT[1]] },
  ...Object.fromEntries(towers.map(([name]) => [`shadow_${name}`, { asset: `shadow_${name}`, at: HIDDEN }])),
  ...Object.fromEntries(winches.map((name) => [`crank_${name}`, { asset: "crank", at: HIDDEN }])),
} as Readonly<Record<string, Piece>>;

const CLACK = strike([[310, 0.22, 0.05, 190], [1240, 0.09, 0.03]], "triangle");
const REFUSED = strike([[140, 0.3, 0.12, 96], [420, 0.1, 0.05]], "square");
const SLIPS = strike([[62, 0.5, 2.2, 34], [187, 0.2, 1.5, 88], [940, 0.09, 0.9, 420]], "triangle");
const OPENS = strike([[hertz(50), 0.3, 2.4], [hertz(57), 0.2, 2.2], [hertz(65), 0.12, 2]]);

const arrivalAt = (across: number, out: number, turn: number) => ({ at: [across, 0, out] as Vec, turn });

export default {
  next: IS_THERE_A_NEXT ? [NEXT] : [],
  brief: () => "",
  furnish: () => ({
    arrivals: { start: arrivalAt(-0.6, 10.6, Math.PI), station: arrivalAt(-2, 6.2, Math.PI), market: arrivalAt(-1.5, -14, Math.PI), church: arrivalAt(19.6, -15.8, -2.3), gate: arrivalAt(3, -37, Math.PI) },
    air: TOWN_AIR,
    spaces: [],
    floors: [],
    walls: WALLS,
    gates: { gate: GATE_DOOR },
    footings: { ground: solid },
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
    let shown: number | null = null;
    let astraySince: number | null = null;
    let fallenAt: number | null = null;
    let [turnedAt, refusedAt] = [-Infinity, -Infinity];
    let home: Isle = "station";
    let [turns, openness] = [0, 0];
    let hasGone = false;

    return {
      step({ clock, dt, guests }) {
        const deeds = ledger.read(clock);
        const wound = readMoon(deeds, clock);
        if (deeds.length > TIDY_AFTER && wound === MOON.rests) live.log.restart("");
        const before = shown ?? wound;
        const swing = Math.min(SWINGS.most * dt, Math.abs(wound - before) * Math.min(1, SWINGS.eases * dt) + MOON.creeps * dt);
        shown = Math.abs(wound - before) <= swing ? wound : before + Math.sign(wound - before) * swing;
        turns += (shown - before) * 0.35;
        const speed = Math.abs(shown - before) / dt;

        const sways = Math.sin(clock * 0.6) * 0.012;
        const [mx, , mz] = moonAt(shown);
        live.move("moon", { asset: "moon", at: [mx, HANGS, mz], turn: sways * 6, roll: sways });
        live.move("chain", { asset: "chain", at: [mx, HANGS + 4.3, mz], roll: sways });
        live.shine(MOONLIGHT, MOON_GIVES, [mx, HANGS - 5, mz]);
        live.move("mist", { asset: "mist", at: [Math.sin(clock * 0.05) * 5, MIST_AT + Math.sin(clock * 0.21) * 0.3, -14 + Math.cos(clock * 0.037) * 5], scale: [4, 2, 4] });

        const shadows = shadowsUnder(shown);
        for (const [i, [name]] of towers.entries()) {
          const { at, turn, long } = shadows[i]!;
          live.move(`shadow_${name}`, { asset: `shadow_${name}`, at: [at[0], 0.004 + i * 0.002, at[1]], turn, scale: [1, 1, long] });
        }

        const you = guests.find(({ isYou }) => isYou);
        for (const name of winches) {
          const [across, out] = WINCHES[name].at;
          const shudder = clock - refusedAt < 0.3 ? Math.sin((clock - refusedAt) * 60) * 0.05 : 0;
          live.move(`crank_${name}`, { asset: "crank", at: [across - CRANK_AT, AXLE, out], pitch: turns + shudder });
          if (clock - turnedAt < TURNS_IN) continue;
          const verb = isSpent(name, wound) && WINCHES[name].isWorn ? "Let go" : "Wind";
          live.offer({ at: [across, 1, out], verb, press: () => {
            const at: Vec = [across, AXLE, out];
            const next = turned(name, wound);
            turnedAt = clock;
            if (next === wound) {
              refusedAt = clock;
              live.play(REFUSED, at);
              return;
            }
            live.play(next < wound ? SLIPS : CLACK, at);
            ledger.tell(`${WINDS}${name}`, clock);
          } });
        }

        if (you) {
          const spot: Spot = [you.at[0], you.at[2]];
          const isle = isleAt(spot);
          if (fallenAt === null) {
            if (holds(spot, shadows)) astraySince = null;
            else astraySince ??= clock;
            if (isle !== null && isle !== home) live.rest(isle);
            home = isle ?? home;
            if (astraySince !== null && clock - astraySince > FORGIVES) {
              const from = clock;
              fallenAt = from;
              live.lay("ground", { ...solid, lift: (now) => -Math.min(-MIST_AT + 2, (GRAVITY / 2) * Math.max(0, now - from) ** 2) });
            }
          } else if (clock - fallenAt > FALLS_FOR) {
            live.lay("ground", solid);
            live.wake(home);
            [astraySince, fallenAt] = [null, null];
          }
          const isAtTheGate = Math.hypot(spot[0] - GATE_AT[0], spot[1] - GATE_AT[1]) < NEAR_THE_GATE;
          if (isAtTheGate && openness === 0) live.play(OPENS, [GATE_AT[0], 2, GATE_AT[1]]);
          if (isAtTheGate || openness > 0) openness = Math.min(1, openness + dt / GATE_OPENS_IN);
          live.bar("gate", openness < 1);
          live.move("drawers", { asset: "drawers", at: [GATE_AT[0], -4.5 * openness ** 2, GATE_AT[1]] });
          if (openness === 1 && !hasGone && Math.abs(spot[0] - GATE_AT[0]) < 1.4 && spot[1] < GATE_AT[1]) {
            hasGone = true;
            if (IS_THERE_A_NEXT) live.go(NEXT, "start");
            else live.leave();
          }
        }
        live.breathe(fallenAt === null ? TOWN_AIR : IN_THE_MIST, fallenAt === null ? 0.8 : 0.7);

        live.sing("hum", 0.4);
        live.sing("box", Math.min(1, 0.12 + speed * 0.05));
        live.sing("pawl", Math.min(1, Math.max(0, speed - MOON.creeps * 1.5) * 0.05));
      },
    };
  },
} satisfies Elsewhere;
