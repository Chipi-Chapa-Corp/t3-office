import * as THREE from "three";
import type { KeeperPose } from "../../world/keeper.ts";
import { AT_TABLE, pose as sitOn } from "../../world/seatPoses.ts";
import type { Vec } from "../../world/sculptor.ts";
import { ease, openness } from "../openness.ts";
import type { Furnishing, LiveRoom, Piece, Room, Running, Venue } from "../venue.ts";
import { orderAgainst, orderWeights, readOrder, sinceNote, tiltAt, TIMES, wireAt, writeOrder } from "./cutting.ts";
import { BALANCE, BARREL, BAY, BLOCK, CLOCHE, COUNTER, CRATE, RACK, STOOL, VAULT, WHEEL } from "./sizes.ts";
import { cutThrough, exactlyRight, landOnThePan, liftTheLid, ringTheBell, turnOnTheBoard } from "./sounds.ts";

const QUARTER = Math.PI / 2;
const BAYS = [-1, 0, 1] as const;
const COUNTER_OUT = -2.35;
const KEEPER_BEHIND = 0.78;
const FIRST_CUT = -(Math.PI * 2) / 3;
const WEIGHTS = [
  { worth: 8, size: 1.5, on: [-0.07, -0.05] },
  { worth: 4, size: 1.2, on: [0.06, -0.07] },
  { worth: 2, size: 1, on: [0.01, 0.07] },
  { worth: 1, size: 0.8, on: [0.1, 0.03] },
] as const;
const TANS = [0xc99a4e, 0xb9853f, 0xd8ad62, 0xa87336] as const;
const WAXES = [0xb3352c, 0xe0a52e, 0x2c2a2c, 0x5a7a4a] as const;
const LAMPLIGHT = { color: 0xffd2a0, strength: 2.6, reach: 5.5 } as const;
const LANTERN_GLOWS = 0.47;
const RESTING_BOARD = 2;
const RESTING_SPOT = 1;
const HALF_A_WHEEL = 0.0525;
const TURNS_FOR = 0.8;
const LID = { rise: 0.24, aside: -0.36 } as const;
const CHEER: KeeperPose = { yaw: 0, headYaw: 0, headPitch: -0.12, isWaving: true, right: [-2.6, 0.25, -0.3], left: [-2.5, -0.4] };
const HELLO: KeeperPose = { ...CHEER, left: [-0.6, -0.74] };
const CHEERS_FOR = 1.8;

const [spot, turnBy, wedgeAt, there, onto] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3()];

type Slice = `slice${number}` | `held${number}`;
type Resting = `resting${number}`;
type Moving = "wire" | "beam" | "cut_pan" | "order_pan" | "lid" | "weight8" | "weight4" | "weight2" | "weight1" | Slice | Resting;

const slices = Array.from({ length: WHEEL.slices }, (_, i) => i);
const sideOf = ({ doorX }: Room) => (doorX < 0 ? 1 : -1);

function planOf(room: Room) {
  const { halfWidth, back } = room;
  const side = sideOf(room);
  const middle = side * (halfWidth - 0.14 - COUNTER.width / 2);
  const bay = (halfWidth * 2) / 3;
  const onCounter = (along: number, out = 0): Vec => [middle + side * along, COUNTER.top, COUNTER_OUT + out];
  return {
    side,
    middle,
    bay,
    rackOut: back + RACK.depth / 2 + 0.02,
    vaultOut: back + VAULT.depth / 2,
    archOut: back + VAULT.depth + BAY.depth / 2,
    block: onCounter(-0.42),
    balance: onCounter(0.62),
    cloche: onCounter(-1.02, 0.16),
    bell: onCounter(0.02, 0.27),
    barrel: [-side * (halfWidth - 0.5), 0, -3.05] as Vec,
  };
}

function restingAt(room: Room, nth: number): Vec {
  const { bay, rackOut } = planOf(room);
  return [BAYS[nth]! * bay + spotOnBoard(RESTING_SPOT), RACK.boards[RESTING_BOARD]!, rackOut];
}

const spotOnBoard = (nth: number) => (nth - 1.5) * 0.47;

function fillRack(room: Room, nth: number): Piece[] {
  const { bay, rackOut } = planOf(room);
  const middle = BAYS[nth]! * bay;
  return RACK.boards.flatMap((height, board) =>
    [0, 1, 2, 3].flatMap((spot): Piece[] => {
      if (board === RESTING_BOARD && spot === RESTING_SPOT) return [];
      const at: Vec = [middle + spotOnBoard(spot), height, rackOut];
      const pick = nth * 5 + board * 3 + spot;
      if (board === 0) return [{ asset: "cloth_drum", at, turn: pick }];
      if (board === 3) return [pick % 2 ? { asset: "blue_drum", at, turn: pick } : { asset: "ash_log", at }];
      if ((nth + board) % 2) return [{ asset: "waxed_ball", at, turn: pick * 0.3, tint: WAXES[(nth + board * 2) % WAXES.length] }];
      return [0, 1].map((layer): Piece => ({ asset: "alpine_wheel", at: [at[0], height + layer * HALF_A_WHEEL * 2, rackOut], turn: pick + layer, tint: TANS[(pick + layer) % TANS.length] }));
    }),
  );
}

export default {
  furnish(room): Furnishing<Moving> {
    const { halfWidth, front, height } = room;
    const { side, middle, bay, rackOut, vaultOut, archOut, block, balance, cloche, bell, barrel } = planOf(room);
    const wide: Vec = [bay / BAY.width, 1, 1];
    const [windowAt, windowOut] = [side * 1.55, front - 0.36];
    const lanterns: Vec[] = [...BAYS.map((nth): Vec => [nth * bay, height - 0.05, vaultOut]), [middle - side * 0.3, height, COUNTER_OUT + 0.75], [barrel[0] + side * 0.3, height, barrel[2] + 0.3]];
    const stools = [
      { at: [barrel[0], 0, barrel[2] + 0.84] as Vec, turn: Math.PI },
      { at: [barrel[0] + side * 0.84, 0, barrel[2]] as Vec, turn: -side * QUARTER },
    ];
    const weight = (nth: 0 | 1 | 2 | 3): Piece => ({ asset: "brass_weight", at: balance, scale: [WEIGHTS[nth].size, WEIGHTS[nth].size, WEIGHTS[nth].size] });
    return {
      pieces: [
        ...BAYS.flatMap((nth, i): Piece[] => [
          { asset: "brick_bay", at: [nth * bay, 0, archOut], scale: wide },
          { asset: "vault_bay", at: [nth * bay, 0, vaultOut], scale: wide },
          { asset: "ripening_rack", at: [nth * bay, 0, rackOut] },
          ...fillRack(room, i),
        ]),
        ...[-1, 1].flatMap((end): Piece[] => [
          { asset: "brick_pier", at: [(end * bay) / 2, 0, archOut] },
          { asset: "brick_pier", at: [end * (halfWidth - BAY.pier / 4), 0, archOut], scale: [0.5, 1, 1] },
        ]),
        ...lanterns.map((at): Piece => ({ asset: "cellar_lantern", at })),
        { asset: "marble_counter", at: [middle, 0, COUNTER_OUT], tint: 0x3f5d58 },
        { asset: "cutting_block", at: block },
        { asset: "great_wheel", at: [block[0], block[1] + BLOCK, block[2]], turn: FIRST_CUT },
        { asset: "balance_stand", at: balance },
        { asset: "cloche_plate", at: cloche },
        { asset: "cheese_cubes", at: [cloche[0], cloche[1] + CLOCHE.plate, cloche[2]] },
        { asset: "desk_bell", at: bell },
        { asset: "hanging_cheeses", at: [middle, height, COUNTER_OUT - 0.1] },
        { asset: "order_slate", at: [side * (halfWidth - 0.03), 1.62, -1.2], turn: -side * QUARTER },
        ...[-1, 1].map((end): Piece => ({ asset: "straw_crate", at: [windowAt + (end * (CRATE.width + 0.06)) / 2, 0, windowOut] })),
        { asset: "straw_crate", at: [windowAt, CRATE.height, windowOut] },
        { asset: "blue_drum", at: [windowAt - 0.5, CRATE.height - 0.01, windowOut] },
        { asset: "cloth_drum", at: [windowAt + 0.5, CRATE.height - 0.01, windowOut] },
        { asset: "waxed_ball", at: [windowAt - 0.15, CRATE.height * 2 - 0.02, windowOut], tint: WAXES[0] },
        { asset: "waxed_ball", at: [windowAt + 0.16, CRATE.height * 2 - 0.02, windowOut], tint: WAXES[1], turn: 0.5 },
        ...[-0.95, -1.32].map((out): Piece => ({ asset: "milk_can", at: [-side * (halfWidth - 0.23), 0, out], turn: out })),
        { asset: "tasting_barrel", at: barrel },
        { asset: "grape_plate", at: [barrel[0], BARREL.top, barrel[2]], turn: side * 0.7 },
        ...stools.map((stool): Piece => ({ asset: "milk_stool", ...stool })),
      ],
      moving: {
        wire: { asset: "wire_bow", at: [block[0], block[1] + BLOCK, block[2]] },
        beam: { asset: "balance_beam", at: [balance[0], balance[1] + BALANCE.pivot, balance[2]] },
        cut_pan: { asset: "balance_pan", at: [balance[0] - side * BALANCE.arm, balance[1] + BALANCE.pivot, balance[2]] },
        order_pan: { asset: "balance_pan", at: [balance[0] + side * BALANCE.arm, balance[1] + BALANCE.pivot, balance[2]] },
        lid: { asset: "cloche", at: [cloche[0], cloche[1] + CLOCHE.plate, cloche[2]] },
        weight8: weight(0),
        weight4: weight(1),
        weight2: weight(2),
        weight1: weight(3),
        ...Object.fromEntries(["slice", "held"].flatMap((kind) => slices.map((i) => [`${kind}${i}`, { asset: "great_slice", at: [block[0], block[1] + BLOCK, block[2]], turn: FIRST_CUT + i * WHEEL.sliceTurn }]))) as Record<Slice, Piece>,
        ...Object.fromEntries(BAYS.map((_, nth) => [`resting${nth}`, { asset: "alpine_wheel", at: restingAt(room, nth), tint: TANS[nth] }])) as Record<Resting, Piece>,
      },
      panes: [],
      seats: { milk_stool: [sitOn([0, STOOL, 0], 0, AT_TABLE)] },
      keys: {},
      keeper: { at: [middle + side * 0.1, 0, COUNTER_OUT - KEEPER_BEHIND], turn: 0 },
      lights: lanterns.map(([across, up, out]) => ({ ...LAMPLIGHT, at: [across, up - LANTERN_GLOWS, out] })),
    };
  },
  run(live) {
    const steps = [weighAndCut(live), turnTheWheels(live), serve(live)];
    return {
      step(moment) {
        for (const { step } of steps) step(moment);
      },
    };
  },
} satisfies Venue<Moving>;

function weighAndCut({ room, notes, move, pose, show, play, offer, direct }: LiveRoom<Moving>): Running {
  const { side, block, balance } = planOf(room);
  const [wheelAt, pivot] = [new THREE.Vector3(block[0], block[1] + BLOCK, block[2]), new THREE.Vector3(balance[0], balance[1] + BALANCE.pivot, balance[2])];
  const keeperAt: Vec = [planOf(room).middle + side * 0.1, 0, COUNTER_OUT - KEEPER_BEHIND];
  let heard: { readonly at: number; readonly seconds: number } | null = null;

  const placeWedge = (kind: "slice" | "held", count: number, from: THREE.Vector3, to: THREE.Vector3, share: number, turned: number) => {
    const middle = FIRST_CUT + (count * WHEEL.sliceTurn) / 2;
    there.lerpVectors(from, to, ease(share));
    there.y += 0.24 * Math.sin(Math.PI * Math.min(1, share));
    spot.makeRotationY(turned).setPosition(there);
    wedgeAt.makeTranslation(-Math.cos(middle) * WHEEL.radius * 0.6, 0, Math.sin(middle) * WHEEL.radius * 0.6);
    spot.multiply(wedgeAt);
    for (let i = 0; i < count; i += 1) pose(`${kind}${i}`, wedgeAt.multiplyMatrices(spot, turnBy.makeRotationY(FIRST_CUT + i * WHEEL.sliceTurn)));
  };
  const centreOf = (count: number) => {
    const middle = FIRST_CUT + (count * WHEEL.sliceTurn) / 2;
    return onto.set(wheelAt.x + Math.cos(middle) * WHEEL.radius * 0.6, wheelAt.y, wheelAt.z - Math.sin(middle) * WHEEL.radius * 0.6);
  };

  return {
    step({ clock }) {
      const note = notes.read("order");
      const order = readOrder(note);
      const seconds = sinceNote(note, clock);
      const { against, wanted, cut } = order;
      const tilt = tiltAt(order, seconds);
      const hang = (toward: number): Vec => [pivot.x + toward * BALANCE.arm * Math.cos(tilt), pivot.y - toward * side * BALANCE.arm * Math.sin(tilt), pivot.z];
      const [cutPan, orderPan] = [hang(-side), hang(side)];
      const onPan = ([x, y, z]: Vec) => new THREE.Vector3(x, y - BALANCE.hang - 0.005, z);
      move("beam", { asset: "balance_beam", at: [pivot.x, pivot.y, pivot.z], roll: -side * tilt });
      move("cut_pan", { asset: "balance_pan", at: cutPan });
      move("order_pan", { asset: "balance_pan", at: orderPan });

      for (const { worth, size, on } of WEIGHTS) {
        const mover = `weight${worth}` as const;
        const [x, y, z] = onPan(orderPan).toArray();
        show(mover, against === "weights" && (wanted & worth) !== 0);
        move(mover, { asset: "brass_weight", at: [x + on[0], y, z + on[1]], scale: [size, size, size] });
      }

      for (const i of slices) {
        show(`slice${i}`, cut !== null || seconds > (i / WHEEL.slices) * TIMES.refills);
        show(`held${i}`, against === "wedge" && i < wanted);
        pose(`slice${i}`, spot.makeRotationY(FIRST_CUT + i * WHEEL.sliceTurn).setPosition(wheelAt));
      }
      if (against === "wedge") placeWedge("held", wanted, onPan(cutPan), onPan(orderPan), cut === null ? seconds / TIMES.refills : 1, side);
      if (cut !== null && seconds > TIMES.wireDown) {
        const share = Math.min(1, (seconds - TIMES.wireDown) / (TIMES.lands - TIMES.wireDown));
        placeWedge("slice", cut, centreOf(cut), onPan(cutPan), share, -side * ease(share));
      }

      const wire = cut ?? wireAt(clock);
      const sunk = cut === null ? 0 : ease(seconds / TIMES.wireDown) * (1 - ease((seconds - TIMES.wireDown) / 0.3));
      move("wire", { asset: "wire_bow", at: [wheelAt.x, wheelAt.y + (1 - sunk) * (WHEEL.height + 0.03), wheelAt.z], turn: FIRST_CUT + wire * WHEEL.sliceTurn });

      const passed = (moment: number) => heard !== null && heard.at === note?.at && heard.seconds < moment && seconds >= moment;
      const at: Vec = [balance[0], balance[1] + 0.2, balance[2]];
      if (cut !== null && passed(TIMES.wireDown / 2)) play(cutThrough, block);
      if (cut !== null && passed(TIMES.lands)) play(landOnThePan, at);
      if (cut === wanted && passed(TIMES.settles)) play(exactlyRight, at);
      heard = { at: note?.at ?? 0, seconds };
      if (cut === wanted && seconds > TIMES.settles && seconds < TIMES.settles + CHEERS_FOR) direct(keeperAt, CHEER);

      const [atWheel, atBalance]: Vec[] = [[block[0], block[1] + 0.3, block[2]], [balance[0], balance[1] + 0.3, balance[2]]];
      if (cut === null) {
        if (seconds > TIMES.refills) offer({ at: atWheel!, verb: "Cut here", press: () => notes.write("order", writeOrder({ ...order, cut: wireAt(clock) })) });
      } else if (seconds > TIMES.settles) {
        offer({ at: atWheel!, verb: "Next order", press: () => notes.write("order", writeOrder(orderWeights(order))) });
        offer({ at: atBalance!, verb: "Match this piece", press: () => notes.write("order", writeOrder(orderAgainst(order, cut))) });
      }
    },
  };
}

function turnTheWheels({ room, notes, pose, play, offer }: LiveRoom<Moving>): Running {
  const known = new Map<number, number>();
  return {
    step({ clock }) {
      for (const nth of BAYS.keys()) {
        const [across, up, out] = restingAt(room, nth);
        const note = notes.read(`wheel${nth}`);
        const turns = Number(note?.work ?? 0);
        const share = ease(sinceNote(note, clock) / TURNS_FOR);
        spot.makeRotationX((turns - 1 + share) * Math.PI).setPosition(across, up + HALF_A_WHEEL + 0.19 * Math.sin(share * Math.PI), out + 0.12 * Math.sin(share * Math.PI));
        pose(`resting${nth}`, spot.multiply(turnBy.makeTranslation(0, -HALF_A_WHEEL, 0)));
        const at = note?.at ?? 0;
        if (known.has(nth) && known.get(nth) !== at) play(turnOnTheBoard, [across, up, out]);
        known.set(nth, at);
        offer({ at: [across, up + 0.1, out], verb: "Turn the wheel", press: () => notes.write(`wheel${nth}`, String((turns + 1) % 100)) });
      }
    },
  };
}

function serve({ room, notes, move, play, offer, direct }: LiveRoom<Moving>): Running {
  const { side, middle, cloche, bell } = planOf(room);
  let known: readonly [lid: number, bell: number] | null = null;
  return {
    step({ clock }) {
      const [lid, rung] = [notes.read("lid"), notes.read("bell")];
      const open = openness(lid, clock);
      const isOpen = lid?.work === "open";
      move("lid", { asset: "cloche", at: [cloche[0], cloche[1] + CLOCHE.plate * (1 - open) + LID.rise * Math.sin(open * Math.PI), cloche[2] + LID.aside * open] });
      offer({ at: [cloche[0], cloche[1] + 0.15, cloche[2]], verb: isOpen ? "Cover the cheese" : "Lift the lid", press: () => notes.write("lid", isOpen ? "shut" : "open") });
      offer({ at: bell, verb: "Ring the bell", press: () => notes.write("bell", "rung") });
      const now = [lid?.at ?? 0, rung?.at ?? 0] as const;
      if (known && known[0] !== now[0]) play(liftTheLid, cloche);
      if (known && known[1] !== now[1]) play(ringTheBell, bell);
      known = now;
      if (sinceNote(rung, clock) < CHEERS_FOR) direct([middle + side * 0.1, 0, COUNTER_OUT - KEEPER_BEHIND], HELLO);
    },
  };
}
