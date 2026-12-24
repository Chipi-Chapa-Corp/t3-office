import { FOR_HIRE, isFlashing, keyOf } from "../../motoring/hire.ts";
import type { KeeperPose } from "../../world/keeper.ts";
import type { Vec } from "../../world/sculptor.ts";
import { pose } from "../../world/seatPoses.ts";
import { LIGHTS } from "../../world/vehicles/fleet.ts";
import type { Furnishing, Piece, Room, Venue } from "../venue.ts";
import { bayTurn, BOARD, BULB, CLOCK, COUNTER, HOOK, hookAcross, KEY, KEY_SIGN, PUMP, SEAT, STAND } from "./sizes.ts";
import { flickTheSwitch, ringTheBell } from "./sounds.ts";

type Bulb = `bulb${number}`;
type Moving = "button" | "globe" | "hours" | "minutes" | Bulb;

const TAU = Math.PI * 2;
const WHITE = 0xffffff;
const LAMPLIGHT = { color: 0xffdcaa, strength: 3, reach: 8 } as const;
const GLOBELIGHT = { color: 0xfff1cf, strength: 1.6, reach: 5 } as const;
const LAMP_DROP = 0.6;
const PRESSED = { seconds: 0.14, deep: 0.006 } as const;
const WAVES_FOR = 1.8;
const HELLO: KeeperPose = { yaw: 0, headYaw: 0, headPitch: -0.08, isWaving: true, right: [-2.6, 0.25, -0.3], left: [-0.6, -0.74] };

function planOf({ halfWidth, back, front, height, doorX }: Room) {
  const side = doorX < 0 ? 1 : -1;
  const counter: Vec = [side * (halfWidth - COUNTER.width / 2 - 0.2), 0, back + 1.9];
  const board: Vec = [-side * (halfWidth - BOARD.width / 2 - 0.35), 0, back + 0.035];
  return {
    side,
    counter,
    board,
    keeper: [counter[0], 0, back + 0.95] as Vec,
    bell: [counter[0] - side * 0.72, COUNTER.top, counter[2] + 0.1] as Vec,
    pump: [-side * (halfWidth - 0.3), 0, front - 1.2] as Vec,
    settee: [side * (halfWidth - 0.36), 0, front - 1.9] as Vec,
    stand: [side * 0.7, 0, front - 2.6] as Vec,
    clock: [side * 0.62, 2.05, back + CLOCK.out] as Vec,
    lamps: [[0, height, front - 1.9], [board[0], height, back + 1.5], [counter[0], height, back + 3]] as readonly Vec[],
  };
}

export default {
  furnish(room): Furnishing<Moving> {
    const { side, counter, board, keeper, bell, pump, settee, stand, clock, lamps } = planOf(room);
    const sign: Vec = [counter[0] - side * 0.78, KEY_SIGN.up, counter[2]];
    const [toTheRight, toTheLeft] = [(-side * Math.PI) / 2, (side * Math.PI) / 2];
    return {
      pieces: [
        { asset: "key_board", at: board },
        ...FOR_HIRE.map((car, nth): Piece => ({ asset: keyOf(car), at: [board[0] + hookAcross(nth), HOOK.up + 0.003, board[2] + HOOK.out], scale: [KEY.hung, KEY.hung, KEY.hung], tint: car.paint })),
        { asset: "counter", at: counter, tint: room.paint },
        { asset: "winding_key", at: sign },
        { asset: "key_chains", at: sign },
        { asset: "ledger", at: [counter[0] + side * 0.15, COUNTER.top, counter[2] + 0.02], turn: -side * 0.08 },
        { asset: "desk_bell", at: bell },
        { asset: "settee", at: settee, turn: toTheRight },
        { asset: "tyre_table", at: [settee[0] - side * 0.95, 0, settee[2]], turn: 0.4 },
        { asset: "toy_stand", at: stand },
        ...FOR_HIRE.map(({ model, paint }, nth): Piece => {
          const turn = bayTurn(nth);
          return { asset: `toy_${model}`, at: [stand[0] + Math.sin(turn) * STAND.out, STAND.top + 0.003, stand[2] + Math.cos(turn) * STAND.out], turn, scale: [STAND.toy, STAND.toy, STAND.toy], tint: paint };
        }),
        { asset: "town_map", at: [side * (room.halfWidth - 0.03), 1.58, settee[2]], turn: toTheRight },
        { asset: "petrol_pump", at: pump, turn: toTheLeft },
        { asset: "number_plates", at: [-side * (room.halfWidth - 0.015), 1.62, pump[2] - 1.7], turn: toTheLeft },
        { asset: "wall_clock", at: clock },
        ...lamps.map((at): Piece => ({ asset: "dome_lamp", at })),
      ],
      moving: {
        button: { asset: "bell_button", at: bell },
        globe: { asset: "pump_globe", at: [pump[0], PUMP.globe, pump[2]], turn: toTheLeft },
        hours: { asset: "hour_hand", at: [clock[0], clock[1], clock[2] - 0.012] },
        minutes: { asset: "minute_hand", at: [clock[0], clock[1], clock[2] - 0.007] },
        ...Object.fromEntries(FOR_HIRE.map((_, nth) => [`bulb${nth}`, { asset: "hook_bulb", at: [board[0] + hookAcross(nth), BULB.up, board[2] + BULB.out - 0.03] }])),
      },
      panes: [],
      seats: { settee: [-0.34, 0.34].map((across) => pose([across, SEAT.up, 0.03])) },
      keys: {},
      keeper: { at: keeper, turn: 0 },
      lights: [...lamps.map(([across, up, out]) => ({ ...LAMPLIGHT, at: [across, up - LAMP_DROP, out] as Vec })), { ...GLOBELIGHT, at: [pump[0], PUMP.globe, pump[2]] }],
    };
  },
  run({ room, notes, isTaken, move, signal, shine, play, offer, direct }) {
    const { keeper, bell, pump, clock: dial, lamps } = planOf(room);
    let known: readonly [bell: number, globe: number] | null = null;
    return {
      step({ clock, hour }) {
        const [rung, lit] = [notes.read("bell"), notes.read("globe")];
        const sinceRung = rung ? clock - rung.at / 1000 : Infinity;
        const isDark = lit?.work === "dark";
        const now = [rung?.at ?? 0, lit?.at ?? 0] as const;
        if (known && known[0] !== now[0]) play(ringTheBell, bell);
        if (known && known[1] !== now[1]) play(flickTheSwitch, pump);
        known = now;
        move("button", { asset: "bell_button", at: [bell[0], bell[1] - (sinceRung < PRESSED.seconds ? PRESSED.deep : 0), bell[2]] });
        if (sinceRung < WAVES_FOR) direct(keeper, HELLO);
        signal("globe", WHITE, isDark ? 0 : LIGHTS.left);
        shine(lamps.length, isDark ? 0 : GLOBELIGHT.strength);
        move("hours", { asset: "hour_hand", at: [dial[0], dial[1], dial[2] - 0.012], roll: -((hour % 12) / 12) * TAU });
        move("minutes", { asset: "minute_hand", at: [dial[0], dial[1], dial[2] - 0.007], roll: -(hour % 1) * TAU });
        FOR_HIRE.forEach((car, nth) => signal(`bulb${nth}`, WHITE, isTaken(keyOf(car)) && isFlashing(clock * 1000) ? LIGHTS.left : 0));
        offer({ at: bell, verb: "Ring the bell", press: () => notes.write("bell", "rung") });
        offer({ at: [pump[0], 1.2, pump[2]], verb: isDark ? "Light the globe" : "Switch it off", press: () => notes.write("globe", isDark ? "lit" : "dark") });
      },
    };
  },
} satisfies Venue<Moving>;
