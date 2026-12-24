import { type Game, type GameName, LANES, MoonCat, MoonStep, TICKS_PER_BEAT } from "@t3-office/protocol";
import * as THREE from "three";
import type { Skeleton } from "../people/skeleton.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import { grasp } from "../things/holding.ts";
import type { Vec } from "../world/sculptor.ts";

const PAD = 0.045;
const STEP_IN = 5;
const STAYS = 12;
const STEP_BACK = 9;
const STRIDE = 0.34;
const DIP = 0.05;
const SPIN_EVERY = 16;
const SPIN_TICKS = 30;
const BUTTON_TICKS = 7;

const HAND_DOWN = { palm: [0, -1, 0], fingers: [0, 0, 1] } as const;

const { smoothstep } = THREE.MathUtils;
const inFront = new THREE.Matrix4();
const standsAt = new THREE.Vector3();

function dance({ body, spine, head, leftArm, rightArm, leftElbow, rightElbow, leftLeg, rightLeg, leftKnee, rightKnee }: Skeleton, game: MoonStep | null, seconds: number): void {
  const tick = game ? game.tick : seconds * 30;
  const beat = (tick / TICKS_PER_BEAT) * Math.PI;
  const { lanes, tick: steppedAt } = game?.last ?? { lanes: 0, tick: -Infinity };
  const since = tick - steppedAt;
  const reach = smoothstep(since, 0, STEP_IN) * (1 - smoothstep(since, STAYS, STAYS + STEP_BACK));
  const stepsOn = (lane: number) => (lanes & lane ? reach : 0);
  const [toLeft, toRight] = [stepsOn(LANES.left), stepsOn(LANES.right)];
  const [ahead, behind] = [stepsOn(LANES.up), stepsOn(LANES.down)];
  const spirit = game ? Math.min(1, 0.35 + game.combo / 40) : 0.2;
  const bounce = Math.abs(Math.sin(beat));
  const sway = Math.sin(beat);
  const bend = 0.2 + (1 - bounce) * 0.22 * spirit + reach * 0.12;
  const spins = game && game.combo > 0 && game.combo % SPIN_EVERY === 0 && since < SPIN_TICKS ? smoothstep(since, 0, SPIN_TICKS) : 0;

  body.position.y = PAD - (1 - Math.cos(bend)) * 0.62 + bounce * 0.02;
  const yaw = body.rotation.y;
  body.position.x = Math.cos(yaw) * (toLeft - toRight) * DIP;
  body.position.z = -Math.sin(yaw) * (toLeft - toRight) * DIP;
  body.rotation.set(0.02 + (behind - ahead) * 0.05, yaw + spins * Math.PI * 2, 0);
  spine.rotation.set(0.05, sway * 0.16 * spirit, (toRight - toLeft) * 0.12 + sway * 0.05 * spirit);
  head.rotation.set(0.12 - bounce * 0.1 * spirit, -sway * 0.12 * spirit, (toLeft - toRight) * 0.1);
  rightLeg.rotation.set(-bend - ahead * STRIDE, 0, 0.05 + toLeft * STRIDE);
  leftLeg.rotation.set(-bend + behind * STRIDE, 0, -0.05 - toRight * STRIDE);
  rightKnee.rotation.set(bend * 2 * (1 - toLeft * 0.5) - ahead * 0.1, 0, 0);
  leftKnee.rotation.set(bend * 2 * (1 - toRight * 0.5) + behind * 0.2, 0, 0);
  const lift = spirit * (0.5 + reach * 0.7);
  rightArm.rotation.set(-lift * (0.5 + 0.5 * bounce) - toRight * 1.5 * spirit, 0, 0.16 + (toLeft + ahead) * 1.1 * spirit);
  leftArm.rotation.set(-lift * (1 - 0.5 * bounce) - toLeft * 1.5 * spirit, 0, -0.16 - (toRight + ahead) * 1.1 * spirit);
  rightElbow.rotation.set(-0.7 - 0.7 * spirit * (1 - toLeft), 0, 0);
  leftElbow.rotation.set(-0.7 - 0.7 * spirit * (1 - toRight), 0, 0);
}

interface Panel {
  readonly stick: Vec;
  readonly button: Vec;
}

const PANELS: Readonly<Record<Exclude<GameName, "moon_step">, Panel>> = {
  moon_cat: { stick: [0.17, 1.128, 0.363], button: [-0.17, 1.02, 0.381] },
  claw: { stick: [-0.06, 0.955, 0.318], button: [-0.26, 0.855, 0.34] },
};
const RAISED = 0.02;

function playCabinet({ body, spine, head }: Skeleton, bearer: BearerBody, { stick, button }: Panel, game: MoonCat | null, leaptAt: number): void {
  const pressing = game ? 1 - smoothstep(game.tick - leaptAt, 0, BUTTON_TICKS) : 0;
  const thrill = game && !game.isGrounded ? 1 : 0;
  body.rotation.x = 0.03;
  spine.rotation.set(0.1 + thrill * 0.02, 0, 0);
  head.rotation.set(0.24 - thrill * 0.04, 0, 0);
  const { root } = bearer.gait;
  root.updateWorldMatrix(true, true);
  inFront.makeRotationY(body.rotation.y).setPosition(root.getWorldPosition(standsAt));
  grasp(bearer, 1, inFront, { ...HAND_DOWN, at: stick, fold: 0.5 }, 1);
  grasp(bearer, -1, inFront, { ...HAND_DOWN, at: [button[0], button[1] + RAISED * (1 - pressing), button[2]], fold: 0.1 }, 1);
}

export function poseAt(name: GameName, skeleton: Skeleton, bearer: BearerBody, game: Game | null, leaptAt: number, seconds: number): void {
  if (name === "moon_step") dance(skeleton, game instanceof MoonStep ? game : null, seconds);
  else playCabinet(skeleton, bearer, PANELS[name], game instanceof MoonCat ? game : null, leaptAt);
}
