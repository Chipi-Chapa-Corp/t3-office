import * as THREE from "three";
import type { GoodShape } from "../world/kitFormat.ts";
import type { Vec } from "../world/sculptor.ts";
import type { GoodWords, Material } from "./goodKinds.ts";
import { type Handling, handlingOf, isSlicedAcross } from "./handling.ts";
import { clasp, gripped } from "./poses.ts";
import { boxBody, onItsSide } from "./spots.ts";
import { AT_REST, CALM, type Grip, type Hold, type ThingRest, type ThingSpec, type Throw } from "./thing.ts";
import { touch } from "./thingSounds.ts";
import { shrunkAround, useOf } from "./verbs.ts";

const QUARTER = Math.PI / 2;
const CLEAR_OF_THE_CHEST = 0.25;
const ABOVE_THE_THIGHS = 0.92;
const ELBOW_HEIGHT = 1.06;
const HANDS_APART = 0.28;
const FLAT_HAND = 0.1;
const HAND = 0.05;
const EDGE = 0.035;
const LOOSELY = 0.007;
const STUMBLED_OVER = 0.3;
const CANOPY_GIVES = 0.3;
const ARM_DOWN: Vec = [-0.36, 0.9, 0.12];
const FOREARM_BELOW = 0.2;
const ON_A_TRAY = 1.26;

const HOLLOW = 0.5;
const DENSITY: Readonly<Record<Material, number>> = { paper: 700, crust: 250, glass: 900, china: 900, wood: 450, metal: 900, cloth: 150, plastic: 150, flesh: 900, leaf: 150, stone: 1900 };
const BOUNCE: Readonly<Record<Material, number>> = { paper: 0.12, crust: 0.18, glass: 0.2, china: 0.2, wood: 0.28, metal: 0.3, cloth: 0.05, plastic: 0.45, flesh: 0.12, leaf: 0.08, stone: 0.12 };
const THROWN = { light: 9.5, tires: 0.12, least: 3.2 } as const;

function weightOf([w, h, d]: Vec, material: Material): number {
  return w * h * d * HOLLOW * DENSITY[material];
}

function throwOf(size: Vec, material: Material): Throw {
  const speed = Math.max(THROWN.least, THROWN.light / (1 + weightOf(size, material) * THROWN.tires));
  return { start: "Throw", speed, loft: 0.7, aims: "people" };
}

type Carry = (shape: Pick<GoodShape, "size" | "girth">) => Omit<Hold, "gaze">;


const CARRIED: Readonly<Record<Handling, Carry>> = {
  "round the body": ({ size: [, h], girth: { at, half } }) => ({
    at: [-0.2, ELBOW_HEIGHT - at[1], 0.34],
    turn: [0, 0, 0],
    hands: [clasp([...at], half[0] + LOOSELY,[-1, 0, 0], [0, 0, 1]), null],
    view: { at: [-0.18, -0.17 - h * 0.6, 0.46], turn: [0, 0, 0] },
  }),
  "at the side": ({ size: [, h, d], girth: { at, outside } }) => ({
    at: [-0.2, ELBOW_HEIGHT - at[1], 0.3 + d * 0.2],
    turn: [0, 0, 0],
    hands: [{ at: [outside[0] - LOOSELY, outside[1], outside[2]], palm: [1, 0, 0], fingers: [0, 0, 1], fold: FLAT_HAND }, null],
    view: { at: [-0.18, -0.17 - h * 0.6, 0.44 + d * 0.3], turn: [0, 0.2, 0] },
  }),
  "like a staff": ({ girth: { at, half } }) => ({
    ...gripped([-0.34, 0.98, 0.2], [0, 0, 0], [...at]),
    hands: [clasp([...at], half[0], [-1, 0, 0], [0, 0, 1]), null],
    view: gripped([-0.3, -0.36, 0.5], [0, 0, 0], [...at]),
  }),
  "by the shaft": ({ girth: { at, half } }) => ({
    ...gripped(ARM_DOWN, [0.1, 0, 0], [...at]),
    hands: [clasp([...at], half[0], [-1, 0, 0], [0, -1, 0]), null],
    view: gripped([-0.2, -0.28, 0.5], [-0.25, 0.35, 0], [...at]),
  }),
  "on the palm": ({ size: [, , d], girth: { under } }) => ({
    at: [-0.17, d > FOREARM_BELOW ? ON_A_TRAY : ELBOW_HEIGHT, CLEAR_OF_THE_CHEST + Math.max(0.1, d / 2)],
    turn: [0, 0, 0],
    hands: [{ at: under, palm: [0, 1, 0], fingers: null, fold: 0 }, null],
    view: { at: [-0.12, -0.24, 0.42 + d * 0.4], turn: [0.1, 0, 0] },
  }),
  "by the edge": ({ size: [w, h, d] }) => ({
    ...gripped(ARM_DOWN, [0, 0, 0], [-w / 2, h - EDGE, 0]),
    hands: [{ at: [-w / 2 - LOOSELY, h - EDGE, 0], palm: [1, 0, 0], fingers: [0, -1, 0], fold: FLAT_HAND }, null],
    view: { at: [-0.14, -0.2 - h * 0.5, 0.5], turn: [-0.1, 1.2, 0], hands: [{ at: [-w / 2 - LOOSELY, h * 0.45, EDGE - d / 2], palm: [1, 0, 0], fingers: [0, 0, 1], fold: FLAT_HAND }, null] },
  }),
  "with both hands": ({ size: [w, h, d], girth: { at, ends } }) => {
    const isWide = isSlicedAcross([w, h, d]);
    const ahead = CLEAR_OF_THE_CHEST + Math.min(CANOPY_GIVES, w / 2);
    const end = (side: -1 | 1): Grip =>
      isWide ? { at: [w / 2 - HAND, 0, side * HANDS_APART], palm: [0, 1, 0], fingers: [-1, 0, 0], fold: 0 } : { at: ends[side < 0 ? 0 : 1], palm: [0, 0, -side], fingers: [-1, 0, 0], fold: FLAT_HAND };
    return {
      at: [0, Math.max(ABOVE_THE_THIGHS, ELBOW_HEIGHT - at[1]), ahead],
      turn: [0, QUARTER, 0],
      hands: [end(-1), end(1)],
      view: { at: [0, -0.18 - Math.max(h, 0.2), 0.42 + w / 2], turn: [0, QUARTER, 0] },
    };
  },
};

function restsOf([w, h]: Vec, handling: Handling, isRound: true | undefined): ThingSpec["rests"] {
  const upright: ThingRest = { roll: 0, lift: isRound ? h / 2 : 0, motion: AT_REST };
  if (isRound) return { put: upright, fallen: [upright] };
  const sides = onItsSide(w / 2);
  return handling === "by the edge" || handling === "like a staff" ? { put: sides[1]!, fallen: sides } : { put: upright, fallen: [upright, ...sides] };
}

function lowered(hold: Omit<Hold, "gaze">, by: number): Omit<Hold, "gaze"> {
  if (by === 0) return hold;
  const lift = ({ at: [x, y, z], turn }: Pick<Hold, "at" | "turn">) => ({ at: [x, y + by, z] as const, turn });
  const [right, left] = hold.hands.map((grip) => grip && { ...grip, at: [grip.at[0], grip.at[1] - by, grip.at[2]] as const });
  return { ...lift(hold), hands: [right!, left!], view: lift(hold.view) };
}

function stretchedBy(stretch: Vec, { foot, turn, size, girth }: GoodShape): GoodShape {
  const own = new THREE.Quaternion(...turn);
  const [w, h, d] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map((axis) => axis.applyQuaternion(own).multiply(new THREE.Vector3(...stretch)).length()) as [number, number, number];
  const wider = ([x, y, z]: Vec): Vec => [x * w, y * h, z * d];
  const { at, half, outside, under, ends } = girth;
  return { foot: [foot[0] * stretch[0], foot[1] * stretch[1], foot[2] * stretch[2]], turn, size: wider(size), girth: { at: wider(at), half: wider(half), outside: wider(outside), under: wider(under), ends: [wider(ends[0]), wider(ends[1])] } };
}

export function smallThing(model: string, carved: GoodShape, { name, material, isRound, verb }: GoodWords, stretch: Vec, tint: number, color: number): ThingSpec {
  const shape = stretchedBy(stretch, carved);
  const size: Vec = [...shape.size];
  const [w, h, d] = size;
  const handling = handlingOf(size, [...shape.girth.half]);
  const origin = isRound ? h / 2 : 0;
  const homeward = new THREE.Matrix4()
    .makeRotationFromQuaternion(new THREE.Quaternion(...shape.turn))
    .setPosition(...shape.foot)
    .invert()
    .premultiply(new THREE.Matrix4().makeTranslation(0, -origin, 0))
    .scale(new THREE.Vector3(...stretch));
  const inHand = CARRIED[handling](shape);
  const carry = lowered(inHand, origin);
  const used = useOf(verb, shape, handling, inHand);
  return {
    name,
    model,
    isSolid: Math.min(...size) > STUMBLED_OVER,
    shapes: [isRound ? { x: 0, z: 0, halfW: 0, halfD: 0, round: h / 2, bottom: -h / 2, top: h / 2 } : { x: 0, z: 0, halfW: w / 2, halfD: d / 2, round: 0, bottom: 0, top: h }],
    afloat: CALM,
    pieces: (motion) => {
      const share = used?.left(motion) ?? 1;
      const matrix = share === 0 ? null : share === 1 ? homeward : shrunkAround(carry.hands[0]!.at, share).multiply(homeward);
      return [{ asset: model, matrix }, ...(used?.opened?.(motion) ?? [])];
    },
    paints: [used?.opened ? color : tint],
    halfLength: Math.max(d, 0.05) / 2,
    rests: restsOf(size, handling, isRound),
    body: isRound ? { type: "round", radius: h / 2, bounce: BOUNCE[material], drag: 2 } : boxBody([0, h / 2, 0], size, BOUNCE[material], 0.6),
    carry: { type: "held", ...carry, gaze: 0 },
    use: !used ? { type: "throw", windUp: null, ...throwOf(size, material) } : used.use.type === "consume" ? { ...used.use, hold: { ...lowered(used.use.hold, origin), gaze: used.use.hold.gaze } } : used.use,
    sound: (sounds, moment, loudness) => (moment === "step" && used?.sound ? used.sound(sounds, loudness) : sounds.play(touch(material), loudness)),
  };
}
