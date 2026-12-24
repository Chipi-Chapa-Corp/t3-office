import * as THREE from "three";
import { type Posture, type SwayBody, createSway } from "./bodySway3d.ts";

export interface GaitBody extends SwayBody {
  readonly root: THREE.Object3D;
  readonly head: THREE.Object3D;
  readonly legs: readonly [LegJoints, LegJoints];
}

interface GroundPoint {
  readonly z: number;
  readonly y: number;
}

interface LegJoints {
  readonly hip: THREE.Object3D;
  readonly knee: THREE.Object3D;
  readonly ankle: THREE.Object3D;
  readonly footprint: readonly GroundPoint[];
}

interface ArmHang {
  readonly arm: number;
  readonly spread: number;
  readonly elbow: number;
}

interface Arms {
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly leftElbow: THREE.Object3D | null;
  readonly rightElbow: THREE.Object3D | null;
}

export interface GaitFrame {
  readonly isMoving: boolean;
  readonly leftLead: number;
  readonly running: number;
  readonly landed: boolean;
}

export interface Gait {
  step(dt: number, isGrounded: boolean, posture?: Posture): GaitFrame;
  release(): void;
}

export interface Leg extends LegJoints {
  readonly thigh: number;
  readonly shin: number;
  readonly shinLean: number;
  readonly soleHeight: number;
  readonly sole: readonly SolePoint[];
}

interface SolePoint extends GroundPoint {
  readonly rolled: number;
}

interface Foot {
  readonly leg: Leg;
  readonly phaseShift: number;
  readonly contact: THREE.Vector3;
  readonly liftedFrom: THREE.Vector3;
  readonly landing: THREE.Vector3;
  state: "planted" | "swinging" | "settling";
  progress: number;
  liftPhase: number;
  liftedTilt: number;
  tilt: number;
  yaw: number;
  liftedYaw: number;
  liftedTwist: number;
  liftedAhead: number;
  liftedAside: number;
  landingYaw: number;
  isAimed: boolean;
  lift: number;
  airborneSeconds: number;
}

interface Style {
  readonly running: number;
  readonly stride: number;
  readonly duty: number;
  readonly ahead: number;
  readonly lift: number;
  readonly pushOff: number;
  readonly foldedTilt: number;
  readonly landingTilt: number;
  readonly crouch: number;
}

const UPRIGHT: Posture = { aside: 0, arch: 0 };
const GRAVITY = 9.8;
const STRIDE_FACTOR = 2.3;
const STRIDE_EXPONENT = 0.6;
const SLOWEST = 0.12;
const STILL_SPEED = 0.08;
const SPEED_SECONDS = 0.1;
const SETTLE_SECONDS = 0.2;
const SETTLE_LIFT = 0.09;
const SETTLE_DRIFT = 0.14;
const SETTLE_TURN = 0.5;
const LONGEST_REACH = 0.995;
const FURTHEST_CONTACT = 0.8;
const CLEARANCE = 0.03;
const SCRAPING = 0.013;
const CLEAR = 0.045;
const TURN_RATE = 12;
const FASTEST_TURN = 14;
const LOWERED_AT = 0.7;
const LONGEST_SIDESTEP = 0.2;
const WIDEST_CONTACT = 0.2;
const DEEPEST_TWIST = 0.6;
const REALIGN_SECONDS = 0.1;
const SNATCH_SECONDS = 0.04;
const SNATCH_LIFT = 0.18;
const NARROW_TRACK = 0.3;
const SKIP_SECONDS = 0.12;
const FIRST_PUSH = 0.3;
const HIGHEST_HEEL = 1.1;
const DEEPEST_SAG = 0.08;
const SAG_SECONDS = 0.08;
const BOUNCE = 1.5;
const VAULT = 0.8;
const DEEPEST_KNEE = 2.4;
const LOWEST_ROLL = 0.5;
const TELEPORT_SPEED = 60;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

const point = new THREE.Vector3();
const hipSpot = new THREE.Vector3();
const turn = new THREE.Quaternion();
const footTurn = new THREE.Quaternion();
const shinTurn = new THREE.Quaternion();
const bodyTurn = new THREE.Quaternion();
const intoBody = new THREE.Matrix4();

function verticesUnder(ankle: THREE.Object3D): GroundPoint[] {
  ankle.updateWorldMatrix(true, true);
  const toAnkle = ankle.matrixWorld.clone().invert();
  const vertices: GroundPoint[] = [];
  ankle.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const position: THREE.BufferAttribute = object.geometry.getAttribute("position");
    for (let index = 0; index < position.count; index += 1) {
      const { z, y } = point.fromBufferAttribute(position, index).applyMatrix4(object.matrixWorld).applyMatrix4(toAnkle);
      vertices.push({ z, y });
    }
  });
  return vertices;
}

export function findGaitBody(root: THREE.Object3D): GaitBody | null {
  const [bodyPivot, spine, neck, head] = ["Body", "Spine", "Neck", "Head"].map((joint) => root.getObjectByName(`${joint}Pivot`));
  const [left, right] = ["Left", "Right"].map((side): LegJoints | null => {
    const [hip, knee, ankle] = ["Leg", "Knee", "Ankle"].map((joint) => root.getObjectByName(`${side}${joint}Pivot`));
    return hip && knee && ankle ? { hip, knee, ankle, footprint: verticesUnder(ankle) } : null;
  });
  return bodyPivot && spine && neck && head && left && right
    ? { root, bodyPivot, spine, neck, head, legs: [left, right] }
    : null;
}

function smooth(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, share: number): number {
  return a + (b - a) * share;
}

function wrap(phase: number): number {
  return phase - Math.floor(phase);
}

export function turnBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export function turnToward(from: number, to: number, dt: number): number {
  const step = turnBetween(from, to) * Math.min(1, dt * TURN_RATE);
  return from + Math.max(-FASTEST_TURN * dt, Math.min(FASTEST_TURN * dt, step));
}

export function planArmSwing(legLead: number, running: number): { readonly arm: number; readonly elbow: number } {
  const back = legLead * mix(0.45, 0.8, running);
  return { arm: back - 0.1 * running, elbow: -mix(0.2, 1.35, running) - Math.max(0, -back) * 0.4 };
}

export function hangArms(seconds: number) {
  return [-1, 1].map((side) => {
    const drift = Math.sin(seconds * 0.7 + side) * 0.03;
    return { arm: 0.1 + drift, spread: side * 0.075, elbow: -0.36 - side * 0.07 + drift };
  }) as [ArmHang, ArmHang];
}

export function swingArms({ leftArm, rightArm, leftElbow, rightElbow }: Arms, leftLead: number, running: number): void {
  const left = planArmSwing(leftLead, running);
  const right = planArmSwing(-leftLead, running);
  if (leftArm) leftArm.rotation.x = left.arm;
  if (rightArm) rightArm.rotation.x = right.arm;
  if (leftElbow) leftElbow.rotation.x = left.elbow;
  if (rightElbow) rightElbow.rotation.x = right.elbow;
}

function measureSole(footprint: readonly GroundPoint[]): SolePoint[] {
  const outline: GroundPoint[] = [];
  for (const vertex of [...footprint].sort((a, b) => a.z - b.z || b.y - a.y)) {
    while (outline.length > 1) {
      const [before, last] = [outline.at(-2)!, outline.at(-1)!];
      if ((last.z - before.z) * (vertex.y - before.y) > (last.y - before.y) * (vertex.z - before.z)) break;
      outline.pop();
    }
    outline.push(vertex);
  }
  let along = 0;
  const rolled = outline.map(({ z, y }, index) => {
    const before = outline[Math.max(0, index - 1)]!;
    along += Math.hypot(z - before.z, y - before.y);
    return along;
  });
  const lowest = outline.reduce((best, { y }, index) => (y < outline[best]!.y ? index : best), 0);
  return outline.map(({ z, y }, index) => ({ z, y, rolled: rolled[index]! - rolled[lowest]! + outline[lowest]!.z }));
}

export function measureLeg(joints: LegJoints): Leg {
  const { knee, ankle } = joints;
  const sole = measureSole(joints.footprint);
  return {
    ...joints,
    thigh: Math.hypot(knee.position.y, knee.position.z),
    shin: Math.hypot(ankle.position.y, ankle.position.z),
    shinLean: Math.atan2(ankle.position.z, -ankle.position.y),
    soleHeight: -Math.min(...sole.map(({ y }) => y)),
    sole,
  };
}

export function bendLeg({ hip, knee, thigh, shin, shinLean }: Leg, target: THREE.Vector3, deepest = DEEPEST_KNEE): void {
  const folded = Math.sqrt(thigh * thigh + shin * shin + 2 * thigh * shin * Math.cos(deepest));
  const roll = Math.atan2(target.x, Math.max(-target.y, LOWEST_ROLL * (thigh + shin)));
  const down = target.x * Math.sin(roll) - target.y * Math.cos(roll);
  const distance = Math.min((thigh + shin) * LONGEST_REACH, Math.max(folded, Math.hypot(down, target.z)));
  const kneeAngle = Math.acos((thigh * thigh + shin * shin - distance * distance) / (2 * thigh * shin));
  const pitch = -Math.atan2(target.z, down) - Math.asin(Math.min(1, (shin * Math.sin(kneeAngle)) / distance));
  hip.rotation.set(pitch, 0, roll, "ZXY");
  knee.rotation.set(Math.PI - kneeAngle + shinLean, 0, 0);
}

function planStyle(pace: number): Style {
  const running = smooth((pace - 0.6) / 0.5);
  const sprint = smooth((pace - 1) / 3.2);
  const stride = STRIDE_FACTOR * pace ** STRIDE_EXPONENT;
  const duty = mix(0.62, 0.36 / Math.max(1, pace) ** 0.42, running);
  return {
    running,
    stride,
    duty,
    ahead: stride * duty * mix(0.44, 0.42, running),
    lift: mix(0.045, mix(0.12, 0.32, sprint), running),
    pushOff: mix(0.5 * Math.min(1, pace / 0.4), mix(0.75, 0.95, sprint), running),
    foldedTilt: mix(0.45 * Math.min(1, pace / 0.4), mix(1.1, 1.75, sprint), running),
    landingTilt: mix(-0.28 * Math.min(1, pace / 0.4), -0.06, running),
    crouch: mix(0.012, 0.055, running),
  };
}

function swingAlong(share: number, from: number, to: number, travel: number): number {
  const rest = 1 - share;
  return mix(from, to, smooth(share)) + travel * (share ** 4 * rest - share * rest ** 6);
}

function swingHeight(share: number): number {
  return 2.8 * share ** 0.8 * (1 - share) ** 0.9 * mix(1, 0.7, share);
}

export function createGait({ root, bodyPivot, spine, neck, head, legs }: GaitBody): Gait {
  root.updateMatrixWorld(true);
  const createFoot = (joints: LegJoints, phaseShift: number): Foot => ({
    leg: measureLeg(joints),
    phaseShift,
    contact: new THREE.Vector3(),
    liftedFrom: new THREE.Vector3(),
    landing: new THREE.Vector3(),
    state: "planted",
    progress: 0,
    liftPhase: 0,
    liftedTilt: 0,
    tilt: 0,
    yaw: 0,
    liftedYaw: 0,
    liftedTwist: 0,
    liftedAhead: 0,
    liftedAside: 0,
    landingYaw: 0,
    isAimed: false,
    lift: 0,
    airborneSeconds: 0,
  });
  const left = createFoot(legs[0], 0);
  const right = createFoot(legs[1], 0.5);
  const feet = [left, right] as const;
  const { thigh, shin, soleHeight } = left.leg;
  const scale = bodyPivot.getWorldScale(new THREE.Vector3()).y;
  const legLength = (thigh + shin + soleHeight) * scale;
  const topSpeed = Math.sqrt(GRAVITY * legLength);
  const lastRoot = new THREE.Vector3();
  const sway = createSway({ bodyPivot, spine, neck }, legs[0].hip.position.y, head.position.y);
  const velocity = new THREE.Vector3();
  const heading = new THREE.Vector3(0, 0, 1);
  const front = new THREE.Vector3(0, 0, 1);
  const side = new THREE.Vector3(1, 0, 0);
  const skipped = { lead: 0, stance: 0 };
  let isActive = false;
  let yaw = 0;
  let speed = 0;
  let effort = 0;
  let phase = 0;
  let sag = 0;
  let wasMoving = false;

  const phaseOf = (foot: Foot) => wrap(phase + foot.phaseShift);

  const standUnder = ({ leg }: Foot, target: THREE.Vector3) =>
    target.copy(root.position).addScaledVector(side, leg.hip.position.x * scale);

  const beat = ({ duty }: Style) => ({
    lead: Math.cos(2 * Math.PI * (phase + 0.02)),
    stance: Math.cos(2 * Math.PI * (phase - duty / 2)),
  });

  const plant = (foot: Foot) => {
    foot.state = "planted";
    foot.contact.y = root.position.y;
  };

  const leaveGround = (foot: Foot, state: "swinging" | "settling") => {
    foot.state = state;
    foot.progress = 0;
    foot.isAimed = false;
    foot.lift = 0;
    foot.airborneSeconds = 0;
    foot.liftPhase = phaseOf(foot);
    foot.liftedFrom.copy(foot.contact);
    foot.liftedTilt = foot.tilt;
    foot.liftedYaw = foot.yaw;
    foot.liftedTwist = turnBetween(yaw, foot.yaw);
    point.copy(foot.contact).sub(standUnder(foot, hipSpot));
    foot.liftedAhead = point.dot(front);
    foot.liftedAside = point.dot(side);
  };

  const stepOff = (foot: Foot, style: Style) => {
    const before = beat(style);
    phase = wrap(0.5 + FIRST_PUSH * style.duty - foot.phaseShift);
    const after = beat(style);
    skipped.lead += before.lead - after.lead;
    skipped.stance += before.stance - after.stance;
    leaveGround(foot, "swinging");
  };

  const isStrained = (foot: Foot, height: number): boolean => {
    const reach = point.copy(foot.contact).sub(standUnder(foot, hipSpot)).length();
    return (
      reach > FURTHEST_CONTACT * legLength ||
      Math.abs(point.dot(side)) > WIDEST_CONTACT * legLength ||
      Math.abs(turnBetween(yaw, foot.yaw)) > DEEPEST_TWIST ||
      sagToReach(foot, height) > DEEPEST_SAG
    );
  };

  const swing = (foot: Foot, { stride, ahead, lift, foldedTilt, landingTilt, running }: Style, phaseLeft: number, dt: number) => {
    const { leg, liftedFrom, liftedTilt, landing, progress, contact } = foot;
    const furthestAside = LONGEST_SIDESTEP * legLength;
    const reach = ahead * legLength;
    const aimAhead = reach * Math.max(0, heading.dot(front));
    const aimAside =
      Math.min(furthestAside, Math.max(-furthestAside, reach * heading.dot(side))) -
      NARROW_TRACK * running * leg.hip.position.x * scale;
    const under = standUnder(foot, hipSpot);
    foot.lift = Math.max(foot.lift, lift);
    foot.airborneSeconds += dt;
    const leftBehind = Math.max(
      Math.abs(turnBetween(yaw, foot.liftedYaw)) / DEEPEST_TWIST,
      Math.abs(point.copy(liftedFrom).sub(under).dot(side)) / (WIDEST_CONTACT * legLength),
    );
    const snatch = SNATCH_LIFT * Math.min(1, leftBehind) * smooth(foot.airborneSeconds / SNATCH_SECONDS) * (1 - progress) ** 2;
    const raised =
      snatch * legLength +
      (foot.lift * legLength + CLEARANCE) * swingHeight(progress) +
      (liftedFrom.y - root.position.y) * (1 - smooth(progress * 2));
    const clear = smooth((raised - SCRAPING) / (CLEAR - SCRAPING));
    if (!foot.isAimed || progress < LOWERED_AT || clear === 1) {
      landing
        .copy(under)
        .addScaledVector(heading, phaseLeft * stride * legLength)
        .addScaledVector(front, aimAhead)
        .addScaledVector(side, aimAside);
      foot.landingYaw = yaw;
      foot.isAimed = progress >= LOWERED_AT;
    }
    const realigned = Math.max(smooth(progress * 1.6), smooth(foot.airborneSeconds / REALIGN_SECONDS));
    const held = progress < 0.5 || progress >= LOWERED_AT ? 1 - clear : 0;
    const travel = stride * (1 - foot.liftPhase) * legLength;
    contact
      .copy(under)
      .addScaledVector(front, swingAlong(progress, foot.liftedAhead, aimAhead, travel))
      .addScaledVector(side, mix(foot.liftedAside, aimAside, realigned))
      .lerp(progress < 0.5 ? liftedFrom : landing, held)
      .setY(root.position.y + raised);
    foot.tilt =
      progress < 0.35
        ? mix(liftedTilt, foldedTilt, smooth(progress / 0.35))
        : mix(foldedTilt, landingTilt, smooth((progress - 0.35) / 0.6));
    foot.yaw = yaw + foot.liftedTwist * (1 - realigned);
    foot.yaw += turnBetween(foot.yaw, progress < 0.5 ? foot.liftedYaw : foot.landingYaw) * held;
  };

  const settle = (foot: Foot, dt: number) => {
    foot.progress = Math.min(1, foot.progress + dt / SETTLE_SECONDS);
    const share = smooth(foot.progress);
    foot.contact.lerpVectors(foot.liftedFrom, standUnder(foot, foot.landing), share);
    foot.contact.y += Math.sin(Math.PI * foot.progress) * SETTLE_LIFT * legLength;
    foot.tilt = foot.liftedTilt * (1 - share);
    foot.yaw = yaw + foot.liftedTwist * (1 - share);
    if (foot.progress === 1) plant(foot);
  };

  const stand = (foot: Foot, { duty, pushOff, landingTilt, running }: Style) => {
    foot.contact.y = root.position.y;
    const share = phaseOf(foot) / duty;
    foot.tilt =
      effort * (pushOff * smooth((share - mix(0.6, 0.4, running)) / 0.5) + landingTilt * (1 - smooth(share / 0.2)));
  };

  const hipHeight = ({ running, duty, ahead, crouch }: Style): number => {
    const fromMidStance = Math.abs(wrap(2 * (phase - duty / 2) + 0.5) - 0.5);
    const vault = VAULT * (1 - Math.sqrt(1 - Math.min(0.5, ahead) ** 2)) * smooth(2 * fromMidStance);
    const stance = Math.min(0.98, 2 * duty) / 2;
    const stepSeconds = speed > 0 ? (planStyle(speed / topSpeed).stride * legLength) / speed / 2 : 0;
    const flightSeconds = stepSeconds * (1 - stance * 2);
    const rise = (BOUNCE * GRAVITY * flightSeconds * flightSeconds) / 8 / legLength;
    const dip = (rise * 8 * stance) / (Math.PI * (1 - 2 * stance));
    const airborne = (fromMidStance - stance) / (1 - 2 * stance);
    const bounce =
      fromMidStance < stance
        ? -dip * Math.cos((Math.PI * fromMidStance) / (2 * stance))
        : rise * 4 * airborne * (1 - airborne);
    return effort * (mix(-vault, bounce, running) - crouch) - 0.004;
  };

  const ankleSpot = ({ leg, contact, tilt, yaw: facing }: Foot): THREE.Vector3 => {
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
    let height = -Infinity;
    let forward = 0;
    for (const { z, y, rolled } of leg.sole) {
      const above = z * sin - y * cos;
      if (above <= height) continue;
      height = above;
      forward = rolled - y * sin - z * cos;
    }
    return point.set(
      contact.x + Math.sin(facing) * forward * scale,
      contact.y + height * scale,
      contact.z + Math.cos(facing) * forward * scale,
    );
  };

  const sagToReach = (foot: Foot, height: number): number => {
    const { hip, thigh, shin } = foot.leg;
    hipSpot.copy(hip.position).applyMatrix4(bodyPivot.matrixWorld);
    const ankle = ankleSpot(foot);
    const aside = Math.hypot(ankle.x - hipSpot.x, ankle.z - hipSpot.z);
    const reach = (thigh + shin) * LONGEST_REACH * scale;
    if (aside >= reach) return Infinity;
    return Math.max(0, height + (hipSpot.y - ankle.y - Math.sqrt(reach * reach - aside * aside)) / legLength);
  };

  const stretch = (foot: Foot, height: number) => {
    const lowered = foot.tilt;
    for (let heel = lowered; heel < HIGHEST_HEEL && sagToReach(foot, height) > 0; heel += 0.05) foot.tilt = heel;
    if (sagToReach(foot, height) > DEEPEST_SAG) foot.tilt = lowered;
  };

  const reachAnkle = (foot: Foot) => {
    const { hip, knee, ankle } = foot.leg;
    bendLeg(foot.leg, ankleSpot(foot).applyMatrix4(intoBody).sub(hip.position));
    footTurn.setFromAxisAngle(UP, foot.yaw).multiply(turn.setFromAxisAngle(RIGHT, foot.tilt));
    shinTurn.copy(bodyTurn).multiply(hip.quaternion).multiply(knee.quaternion);
    ankle.quaternion.copy(shinTurn.invert().multiply(footTurn));
  };

  const pose = (height: number) => {
    bodyPivot.position.y = height * (legLength / scale);
    bodyPivot.getWorldQuaternion(bodyTurn);
    intoBody.copy(bodyPivot.matrixWorld).invert();
    for (const foot of feet) reachAnkle(foot);
  };

  return {
    release() {
      if (!isActive) return;
      isActive = false;
      sway.release();
      for (const { leg } of feet) {
        leg.hip.rotation.set(0, 0, 0, "XYZ");
        leg.knee.rotation.set(0, 0, 0);
        leg.ankle.rotation.set(0, 0, 0);
      }
    },
    step(dt, isGrounded, posture = UPRIGHT) {
      bodyPivot.updateWorldMatrix(true, false);
      point.set(0, 0, 1).transformDirection(bodyPivot.matrixWorld);
      const lastYaw = yaw;
      yaw = Math.atan2(point.x, point.z);
      front.set(Math.sin(yaw), 0, Math.cos(yaw));
      side.set(front.z, 0, -front.x);
      const moved = isActive ? Math.hypot(root.position.x - lastRoot.x, root.position.z - lastRoot.z) : 0;
      if (!isActive || moved > TELEPORT_SPEED * dt) {
        isActive = true;
        speed = 0;
        effort = 0;
        velocity.set(0, 0, 0);
        lastRoot.copy(root.position);
        for (const foot of feet) {
          standUnder(foot, foot.contact);
          foot.tilt = 0;
          foot.yaw = yaw;
          plant(foot);
        }
      }
      const distance = Math.hypot(root.position.x - lastRoot.x, root.position.z - lastRoot.z);
      const isMoving = distance > STILL_SPEED * dt;
      const catchUp = 1 - Math.exp(-dt / SPEED_SECONDS);
      const wasStill = effort < 0.02;
      point.copy(root.position).sub(lastRoot).setY(0).divideScalar(dt);
      hipSpot.copy(point).sub(velocity).divideScalar(SPEED_SECONDS);
      const push = {
        forward: hipSpot.dot(front),
        sideways: hipSpot.dot(side),
        turning: turnBetween(lastYaw, yaw) / dt,
      };
      velocity.lerp(point, catchUp);
      if (isMoving) {
        speed = wasStill ? distance / dt : mix(speed, distance / dt, catchUp);
        heading.copy(wasStill ? point : velocity).normalize();
      }
      effort = mix(effort, isMoving ? 1 : 0, catchUp);
      lastRoot.copy(root.position);
      const style = planStyle(Math.max(SLOWEST, speed / topSpeed));

      const settleBeat = Math.exp(-dt / SKIP_SECONDS);
      skipped.lead *= settleBeat;
      skipped.stance *= settleBeat;
      if (isMoving && !wasMoving && isGrounded) {
        const behind = (foot: Foot) => standUnder(foot, hipSpot).sub(foot.contact).dot(heading);
        stepOff(feet.find(({ state }) => state === "settling") ?? (behind(left) > behind(right) ? left : right), style);
      }
      wasMoving = isMoving && isGrounded;
      if (isMoving) phase = wrap(phase + distance / (style.stride * legLength));
      const { lead, stance } = beat(style);
      const leftLead = (lead + skipped.lead) * effort;
      sway.step({ leftLead: lead + skipped.lead, leftStance: stance + skipped.stance, running: style.running, effort }, push, posture, dt);
      bodyPivot.updateWorldMatrix(true, false);

      if (!isGrounded) {
        for (const foot of feet) {
          standUnder(foot, foot.contact);
          foot.contact.y += 0.06 * legLength;
          foot.tilt = mix(foot.tilt, 0.5, catchUp);
          foot.yaw = yaw;
          leaveGround(foot, "settling");
        }
        pose(0);
        return { isMoving, leftLead: 0, running: style.running, landed: false };
      }

      const height = hipHeight(style);
      let landed = false;
      for (const foot of feet) {
        const other = foot === left ? right : left;
        if (!isMoving) {
          if (foot.state === "swinging") leaveGround(foot, "settling");
          const drift = standUnder(foot, hipSpot).distanceTo(point.copy(foot.contact).setY(root.position.y));
          const isAskew = drift > SETTLE_DRIFT * legLength || Math.abs(turnBetween(foot.yaw, yaw)) > SETTLE_TURN;
          if (foot.state === "planted" && other.state === "planted" && isAskew) leaveGround(foot, "settling");
        } else if (foot.state === "planted") {
          const own = phaseOf(foot);
          if (own >= style.duty) leaveGround(foot, "swinging");
          else if (isStrained(foot, height)) {
            if (other.state === "planted") stepOff(foot, style);
            else leaveGround(foot, "swinging");
          }
        } else if (foot.state === "settling") {
          leaveGround(foot, "swinging");
        }

        if (foot.state === "swinging") {
          const own = phaseOf(foot);
          const progress = (own - foot.liftPhase) / (1 - foot.liftPhase);
          if (progress < foot.progress) {
            foot.progress = 1;
            swing(foot, style, -own, dt);
            plant(foot);
            landed = true;
          } else {
            foot.progress = progress;
            swing(foot, style, 1 - own, dt);
          }
        } else if (foot.state === "settling") settle(foot, dt);
        if (foot.state === "planted") {
          stand(foot, style);
          if (standUnder(foot, hipSpot).sub(foot.contact).dot(heading) > 0) stretch(foot, height);
        }
      }
      const needed = feet.map((foot) => (foot.state === "planted" ? Math.min(DEEPEST_SAG, sagToReach(foot, height)) : 0));
      sag = Math.max(sag * Math.exp(-dt / SAG_SECONDS), ...needed);
      pose(height - sag);
      return { isMoving, leftLead, running: style.running * effort, landed };
    },
  };
}
