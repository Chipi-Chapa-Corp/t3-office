import * as THREE from "three";

export interface GaitBody {
  readonly root: THREE.Object3D;
  readonly bodyPivot: THREE.Object3D;
  readonly legs: readonly [LegJoints, LegJoints];
}

interface LegJoints {
  readonly hip: THREE.Object3D;
  readonly knee: THREE.Object3D;
  readonly ankle: THREE.Object3D;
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
  step(dt: number, isGrounded: boolean): GaitFrame;
  release(): void;
}

interface Leg extends LegJoints {
  readonly thigh: number;
  readonly shin: number;
  readonly shinLean: number;
  readonly soleHeight: number;
  readonly sole: readonly SolePoint[];
}

interface SolePoint {
  readonly z: number;
  readonly y: number;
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
  landingYaw: number;
  aimed: number;
  lift: number;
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
const AIMED_AT = 0.7;
const LOWERED_AT = 0.85;
const MISSED_BY = 0.3;
const REAIM_SECONDS = 0.03;
const FIRST_PUSH = 0.3;
const HIGHEST_HEEL = 1.1;
const DEEPEST_SAG = 0.08;
const SAG_SECONDS = 0.08;
const BOUNCE = 1.5;
const VAULT = 0.8;
const DEEPEST_KNEE = 2.4;
const TELEPORT_SPEED = 60;
export const RUNNING_LEAN = 0.13;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

const point = new THREE.Vector3();
const hipSpot = new THREE.Vector3();
const turn = new THREE.Quaternion();
const footTurn = new THREE.Quaternion();
const shinTurn = new THREE.Quaternion();

export function findGaitBody(root: THREE.Object3D): GaitBody | null {
  const bodyPivot = root.getObjectByName("BodyPivot");
  const [left, right] = ["Left", "Right"].map((side): LegJoints | null => {
    const [hip, knee, ankle] = ["Leg", "Knee", "Ankle"].map((joint) => root.getObjectByName(`${side}${joint}Pivot`));
    return hip && knee && ankle ? { hip, knee, ankle } : null;
  });
  return bodyPivot && left && right ? { root, bodyPivot, legs: [left, right] } : null;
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

export function planArmSwing(legLead: number, running: number): { readonly arm: number; readonly elbow: number } {
  const back = legLead * mix(0.45, 0.8, running);
  return { arm: back - 0.1 * running, elbow: -mix(0.2, 1.35, running) - Math.max(0, -back) * 0.4 };
}

export function swingArms({ leftArm, rightArm, leftElbow, rightElbow }: Arms, leftLead: number, running: number): void {
  const left = planArmSwing(leftLead, running);
  const right = planArmSwing(-leftLead, running);
  if (leftArm) leftArm.rotation.x = left.arm;
  if (rightArm) rightArm.rotation.x = right.arm;
  if (leftElbow) leftElbow.rotation.x = left.elbow;
  if (rightElbow) rightElbow.rotation.x = right.elbow;
}

function measureSole(ankle: THREE.Object3D): SolePoint[] {
  const toAnkle = ankle.matrixWorld.clone().invert();
  const vertices: { readonly z: number; readonly y: number }[] = [];
  ankle.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.isInkOutline === true) return;
    const position: THREE.BufferAttribute = object.geometry.getAttribute("position");
    for (let index = 0; index < position.count; index += 1) {
      const { z, y } = point.fromBufferAttribute(position, index).applyMatrix4(object.matrixWorld).applyMatrix4(toAnkle);
      vertices.push({ z, y });
    }
  });
  const outline: typeof vertices = [];
  for (const vertex of vertices.sort((a, b) => a.z - b.z || b.y - a.y)) {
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

function measureLeg({ hip, knee, ankle }: LegJoints): Leg {
  const sole = measureSole(ankle);
  return {
    hip,
    knee,
    ankle,
    thigh: Math.hypot(knee.position.y, knee.position.z),
    shin: Math.hypot(ankle.position.y, ankle.position.z),
    shinLean: Math.atan2(ankle.position.z, -ankle.position.y),
    soleHeight: -Math.min(...sole.map(({ y }) => y)),
    sole,
  };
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

function swingAlong(share: number, duty: number): number {
  const rest = 1 - share;
  return mix(share + share ** 4 * rest - share * rest ** 6, smooth(share), duty);
}

function swingHeight(share: number): number {
  return 2.8 * share ** 0.8 * (1 - share) ** 0.9 * mix(1, 0.7, share);
}

export function createGait({ root, bodyPivot, legs }: GaitBody): Gait {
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
    landingYaw: 0,
    aimed: 0,
    lift: 0,
  });
  const left = createFoot(legs[0], 0);
  const right = createFoot(legs[1], 0.5);
  const feet = [left, right] as const;
  const { thigh, shin, soleHeight } = left.leg;
  const scale = bodyPivot.getWorldScale(new THREE.Vector3()).y;
  const legLength = (thigh + shin + soleHeight) * scale;
  const topSpeed = Math.sqrt(GRAVITY * legLength);
  const lastRoot = new THREE.Vector3();
  const heading = new THREE.Vector3(0, 0, 1);
  let isActive = false;
  let yaw = 0;
  let speed = 0;
  let effort = 0;
  let phase = 0;
  let sag = 0;
  let wasMoving = false;

  const phaseOf = (foot: Foot) => wrap(phase + foot.phaseShift);

  const standUnder = ({ leg }: Foot, target: THREE.Vector3) => {
    leg.hip.getWorldPosition(target);
    target.y = root.position.y;
    return target;
  };

  const plant = (foot: Foot) => {
    foot.state = "planted";
    foot.contact.y = root.position.y;
  };

  const leaveGround = (foot: Foot, state: "swinging" | "settling") => {
    foot.state = state;
    foot.progress = 0;
    foot.aimed = 0;
    foot.lift = 0;
    foot.liftPhase = phaseOf(foot);
    foot.liftedFrom.copy(foot.contact);
    foot.liftedTilt = foot.tilt;
    foot.liftedYaw = foot.yaw;
  };

  const stepOff = (foot: Foot, { duty }: Style) => {
    phase = wrap(0.5 + FIRST_PUSH * duty - foot.phaseShift);
    leaveGround(foot, "swinging");
  };

  const swing = (foot: Foot, { stride, duty, ahead, lift, foldedTilt, landingTilt }: Style, phaseLeft: number, dt: number) => {
    const { liftedFrom, liftedTilt, liftedYaw, landing, progress, contact } = foot;
    const aim = standUnder(foot, hipSpot).addScaledVector(heading, (ahead + phaseLeft * stride) * legLength);
    if (foot.aimed < AIMED_AT) {
      landing.copy(aim);
      foot.landingYaw = yaw;
      foot.aimed = progress;
    } else if (progress < LOWERED_AT && landing.distanceTo(aim) > MISSED_BY * legLength)
      landing.lerp(aim, 1 - Math.exp(-dt / REAIM_SECONDS));
    foot.lift = Math.max(foot.lift, lift);
    contact.lerpVectors(liftedFrom, landing, swingAlong(progress, duty));
    contact.y =
      root.position.y +
      (foot.lift * legLength + CLEARANCE) * swingHeight(progress) +
      (liftedFrom.y - root.position.y) * (1 - smooth(progress * 2));
    foot.tilt =
      progress < 0.35
        ? mix(liftedTilt, foldedTilt, smooth(progress / 0.35))
        : mix(foldedTilt, landingTilt, smooth((progress - 0.35) / 0.6));
    foot.yaw = liftedYaw + turnBetween(liftedYaw, foot.landingYaw) * smooth(progress);
  };

  const settle = (foot: Foot, dt: number) => {
    foot.progress = Math.min(1, foot.progress + dt / SETTLE_SECONDS);
    const share = smooth(foot.progress);
    foot.contact.lerpVectors(foot.liftedFrom, standUnder(foot, foot.landing), share);
    foot.contact.y += Math.sin(Math.PI * foot.progress) * SETTLE_LIFT * legLength;
    foot.tilt = foot.liftedTilt * (1 - share);
    foot.yaw = foot.liftedYaw + turnBetween(foot.liftedYaw, yaw) * share;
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
    hip.getWorldPosition(hipSpot);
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
    const { hip, knee, ankle, thigh, shin, shinLean } = foot.leg;
    const target = bodyPivot.worldToLocal(ankleSpot(foot)).sub(hip.position);
    const down = Math.hypot(target.x, target.y);
    const folded = Math.sqrt(thigh * thigh + shin * shin + 2 * thigh * shin * Math.cos(DEEPEST_KNEE));
    const distance = Math.min((thigh + shin) * LONGEST_REACH, Math.max(folded, target.length()));
    const kneeAngle = Math.acos((thigh * thigh + shin * shin - distance * distance) / (2 * thigh * shin));
    const roll = Math.atan2(target.x, -target.y);
    const pitch = -Math.atan2(target.z, down) - Math.asin(Math.min(1, (shin * Math.sin(kneeAngle)) / distance));
    hip.rotation.set(pitch, 0, roll, "ZXY");
    knee.rotation.set(Math.PI - kneeAngle + shinLean, 0, 0);
    footTurn.setFromAxisAngle(UP, foot.yaw).multiply(turn.setFromAxisAngle(RIGHT, foot.tilt));
    bodyPivot.getWorldQuaternion(shinTurn).multiply(hip.quaternion).multiply(knee.quaternion);
    ankle.quaternion.copy(shinTurn.invert().multiply(footTurn));
  };

  const pose = (height: number) => {
    bodyPivot.position.y = height * (legLength / scale);
    bodyPivot.updateMatrixWorld();
    for (const foot of feet) reachAnkle(foot);
  };

  return {
    release() {
      if (!isActive) return;
      isActive = false;
      for (const { leg } of feet) {
        leg.hip.rotation.set(0, 0, 0, "XYZ");
        leg.knee.rotation.set(0, 0, 0);
        leg.ankle.rotation.set(0, 0, 0);
      }
    },
    step(dt, isGrounded) {
      bodyPivot.position.y = 0;
      root.updateMatrixWorld(true);
      point.set(0, 0, 1).transformDirection(bodyPivot.matrixWorld);
      yaw = Math.atan2(point.x, point.z);
      const moved = isActive ? Math.hypot(root.position.x - lastRoot.x, root.position.z - lastRoot.z) : 0;
      if (!isActive || moved > TELEPORT_SPEED * dt) {
        isActive = true;
        speed = 0;
        effort = 0;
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
      if (isMoving) {
        speed = wasStill ? distance / dt : mix(speed, distance / dt, catchUp);
        point.copy(root.position).sub(lastRoot).setY(0).divideScalar(distance);
        heading.lerp(point, wasStill ? 1 : catchUp).normalize();
      }
      effort = mix(effort, isMoving ? 1 : 0, catchUp);
      lastRoot.copy(root.position);
      const style = planStyle(Math.max(SLOWEST, speed / topSpeed));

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

      if (isMoving && !wasMoving) {
        const behind = (foot: Foot) => standUnder(foot, hipSpot).sub(foot.contact).dot(heading);
        stepOff(feet.find(({ state }) => state === "settling") ?? (behind(left) > behind(right) ? left : right), style);
      }
      wasMoving = isMoving;
      if (isMoving) phase = wrap(phase + distance / (style.stride * legLength));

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
          const reach = standUnder(foot, hipSpot).distanceTo(foot.contact);
          if (own >= style.duty) leaveGround(foot, "swinging");
          else if (reach > FURTHEST_CONTACT * legLength || sagToReach(foot, height) > DEEPEST_SAG) {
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
      const leftLead = Math.cos(2 * Math.PI * (phase + 0.02)) * effort;
      return { isMoving, leftLead, running: style.running * effort, landed };
    },
  };
}
