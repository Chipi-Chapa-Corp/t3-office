import type { Placement } from "../../world/plan.ts";
import type { Piece, RoomLight, Venue } from "../venue.ts";
import { type Ball, BALLS, runBalls } from "./ballDrop.ts";
import { RUN } from "./ballRun.ts";
import { placeEscalator, stepsAt } from "./escalator.ts";
import { placeFronts } from "./mallFronts.ts";
import { placeFurniture } from "./mallFurniture.ts";
import { layGlass } from "./mallGlass.ts";
import { AT_REST, CAR_AT, type LiftPart, placeLift, runLift } from "./mallLift.ts";
import { DECK, ESCALATORS, LEVELS, MALL } from "./mallPlan.ts";
import { MALL_SEATS } from "./mallSeats.ts";
import { answerKnocks, SHUT, type ShutterPart } from "./mallKnocks.ts";
import { placeBlinds } from "./mallShutters.ts";

type Moving = Ball | LiftPart | ShutterPart | `step_${number}`;

const LAMPLIGHT = { reach: 9, color: 0xffd6a0, strength: 5 } as const;
const COURTLIGHT = { reach: 18, color: 0xffe2b8, strength: 14 } as const;
const LAMPS = [...[-3, -8, -13, -18, -23].flatMap((z) => [[-8.2, z], [8.2, z]] as const), ...[-3.6, 0, 3.6].map((x) => [x, -1.8] as const), ...[-3.6, 3.6].map((x) => [x, -24.3] as const)];
const LIGHTS: readonly RoomLight[] = [
  ...LEVELS.flatMap((level) => LAMPS.map(([x, z]) => ({ ...LAMPLIGHT, at: [x, level * MALL.storey + 3, z] as const }))),
  ...[-6.5, -17].map((z) => ({ ...COURTLIGHT, at: [0, DECK - 1, z] as const })),
];

const put = ({ asset, x, y, z, rotY, scale, tint }: Placement): Piece => ({ asset, at: [x, y, z], turn: rotY, scale: typeof scale === "number" ? [scale, scale, scale] : scale, tint });
const whole = (asset: string): Piece => ({ asset, at: [0, 0, 0] });

const PIECES: readonly Piece[] = [
  ...LEVELS.flatMap((level) => [whole(`mall_storey_${level}`), whole(`mall_trim_${level}`)]),
  ...["mall_deck", "mall_vault", "ball_track", "ball_basin", "ball_hopper"].map(whole),
  ...[...placeFronts(), ...placeBlinds(), ...placeFurniture(false), ...placeFurniture(true), ...ESCALATORS.map(placeEscalator)].map(put),
  { asset: "lift_shaft", at: [CAR_AT.x, 0, CAR_AT.z] },
];
const MOVING = Object.fromEntries<Piece>([
  ...BALLS.map((ball) => [ball, { asset: "run_ball", at: [RUN.x, RUN.top, RUN.z] }] as const),
  ...Object.entries(placeLift(AT_REST, 0)),
  ...Object.entries(SHUT),
  ...stepsAt(0).map((step, i) => [`step_${i}`, put(step)] as const),
]) as Readonly<Record<Moving, Piece>>;

const venue: Venue<Moving> = {
  furnish: () => ({
    pieces: PIECES,
    moving: MOVING,
    panes: [],
    sheets: layGlass(),
    seats: MALL_SEATS,
    keys: {},
    keeper: null,
    lights: LIGHTS,
  }),
  run: (room) => {
    const running = [runBalls(room), runLift(room), answerKnocks(room)];
    return {
      step({ clock }) {
        for (const run of running) run(clock);
        stepsAt(clock).forEach((step, i) => room.move(`step_${i}`, put(step)));
      },
    };
  },
};

export default venue;
