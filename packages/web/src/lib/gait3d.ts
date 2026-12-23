import * as THREE from "three";

export interface GaitBody {
  readonly root: THREE.Object3D;
  readonly bodyPivot: THREE.Object3D;
  readonly leftLeg: THREE.Object3D;
  readonly rightLeg: THREE.Object3D;
  readonly leftKnee: THREE.Object3D | null;
  readonly rightKnee: THREE.Object3D | null;
}

export interface GaitFrame {
  readonly isMoving: boolean;
  readonly leftLead: number;
  readonly landed: boolean;
}

export interface Gait {
  step(dt: number, isGrounded: boolean): GaitFrame;
  release(): void;
}

interface Knee {
  readonly joint: THREE.Object3D;
  readonly ankle: THREE.Object3D;
  readonly thigh: number;
  readonly shin: number;
  readonly shinLean: number;
}

interface Leg {
  readonly hip: THREE.Object3D;
  readonly hipRest: THREE.Vector3;
  readonly knee: Knee | null;
  readonly soleHeight: number;
  readonly heel: number;
  readonly toe: number;
  readonly length: number;
}

interface Foot {
  readonly leg: Leg;
  readonly contact: THREE.Vector3;
  readonly liftedFrom: THREE.Vector3;
  readonly landing: THREE.Vector3;
  isPlanted: boolean;
  yaw: number;
  liftedYaw: number;
  landingYaw: number;
  swing: number;
  behind: number;
}

const WALK_DUTY = 0.62;
const RUN_DUTY = 0.24;
const RUN_FROUDE = 2.4;
const GRAVITY = 9.8;
const STILL_SPEED = 0.08;
const LANDING_COMMIT = 0.8;
const SETTLE_SECONDS = 0.18;
const SETTLE_DRIFT = 0.16;
const SETTLE_TURN = 0.5;
const MAX_TWIST = 1.2;
const DEEPEST_CROUCH = 0.3;
const LEG_STRETCH = 0.995;
const PUSH_OFF_ANGLE = 0.75;
const TELEPORT_SPEED = 60;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

const scratchPoint = new THREE.Vector3();
const scratchRest = new THREE.Vector3();
const scratchBounds = new THREE.Box3();
const scratchQuat = new THREE.Quaternion();
const scratchFoot = new THREE.Quaternion();
const scratchParent = new THREE.Quaternion();

export function findGaitBody(root: THREE.Object3D): GaitBody | null {
  const find = (name: string) => root.getObjectByName(name) ?? null;
  const bodyPivot = find("BodyPivot");
  const leftLeg = find("LeftLegPivot");
  const rightLeg = find("RightLegPivot");
  return (
    bodyPivot &&
    leftLeg &&
    rightLeg && {
      root,
      bodyPivot,
      leftLeg,
      rightLeg,
      leftKnee: find("LeftKneePivot"),
      rightKnee: find("RightKneePivot"),
    }
  );
}

function smooth(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, share: number): number {
  return a + (b - a) * share;
}

export function turnBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function measureLeg(hip: THREE.Object3D, kneeJoint: THREE.Object3D | null): Leg {
  const ankle = kneeJoint?.getObjectByName(kneeJoint.name.replace("Knee", "Ankle")) ?? null;
  const foot = ankle ?? hip;
  const toFoot = foot.matrixWorld.clone().invert();
  const bounds = new THREE.Box3();
  foot.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.isInkOutline === true) return;
    object.geometry.computeBoundingBox();
    scratchBounds.copy(object.geometry.boundingBox!).applyMatrix4(object.matrixWorld).applyMatrix4(toFoot);
    bounds.union(scratchBounds);
  });
  const knee =
    kneeJoint && ankle
      ? {
          joint: kneeJoint,
          ankle,
          thigh: Math.hypot(kneeJoint.position.y, kneeJoint.position.z),
          shin: Math.hypot(ankle.position.y, ankle.position.z),
          shinLean: Math.atan2(ankle.position.z, -ankle.position.y),
        }
      : null;
  return {
    hip,
    hipRest: hip.position.clone(),
    knee,
    soleHeight: -bounds.min.y,
    heel: bounds.min.z * 0.85,
    toe: bounds.max.z * 0.85,
    length: -bounds.min.y + (knee ? knee.thigh + knee.shin : 0),
  };
}

export function createGait({ root, bodyPivot, leftLeg, rightLeg, leftKnee, rightKnee }: GaitBody): Gait {
  root.updateMatrixWorld(true);
  const createFoot = (leg: Leg): Foot => ({
    leg,
    contact: new THREE.Vector3(),
    liftedFrom: new THREE.Vector3(),
    landing: new THREE.Vector3(),
    isPlanted: true,
    yaw: 0,
    liftedYaw: 0,
    landingYaw: 0,
    swing: 0,
    behind: 0,
  });
  const left = createFoot(measureLeg(leftLeg, leftKnee));
  const right = createFoot(measureLeg(rightLeg, rightKnee));
  const feet = [left, right] as const;
  const { knee, length } = left.leg;
  const scale = bodyPivot.getWorldScale(new THREE.Vector3());
  const legLength = length * scale.y;
  const lastRoot = new THREE.Vector3();
  const heading = new THREE.Vector3();
  let isActive = false;
  let yaw = 0;
  let speed = 0;

  const placeAtRest = (foot: Foot, target: THREE.Vector3) => {
    const aside = foot.leg.hipRest.x * scale.x;
    target.set(root.position.x + aside * Math.cos(yaw), root.position.y, root.position.z - aside * Math.sin(yaw));
  };

  const plant = (foot: Foot, facing: number) => {
    foot.isPlanted = true;
    foot.yaw = facing;
  };

  const lift = (foot: Foot, swing: number) => {
    foot.isPlanted = false;
    foot.swing = swing;
    foot.liftedFrom.copy(foot.contact);
    foot.liftedYaw = foot.yaw;
  };

  const measureBehind = (foot: Foot): number => {
    placeAtRest(foot, scratchRest);
    return (scratchRest.x - foot.contact.x) * heading.x + (scratchRest.z - foot.contact.z) * heading.z;
  };

  const pushOffAngle = (foot: Foot, reachBehind: number): number => {
    const strength = PUSH_OFF_ANGLE * smooth(speed / (0.6 * Math.sqrt(GRAVITY * legLength)));
    return foot.isPlanted
      ? strength * smooth((foot.behind / reachBehind - 0.1) / 0.9)
      : strength * (1 - smooth(foot.swing / 0.7));
  };

  const ankleTarget = (foot: Foot, tilt: number): THREE.Vector3 => {
    const { soleHeight, toe } = foot.leg;
    const forward = (toe * (1 - Math.cos(tilt)) + soleHeight * Math.sin(tilt)) * scale.z;
    scratchPoint.set(
      foot.contact.x + Math.sin(foot.yaw) * forward,
      foot.contact.y + (soleHeight * Math.cos(tilt) + toe * Math.sin(tilt)) * scale.y,
      foot.contact.z + Math.cos(foot.yaw) * forward,
    );
    return bodyPivot.worldToLocal(scratchPoint).sub(foot.leg.hipRest);
  };

  const rigidTarget = (foot: Foot) => {
    const turn = turnBetween(yaw, foot.yaw);
    const target = bodyPivot.worldToLocal(scratchPoint.copy(foot.contact)).sub(foot.leg.hipRest).applyAxisAngle(UP, -turn);
    const pivot = target.z > 0 ? foot.leg.heel : foot.leg.toe;
    const reach = Math.hypot(foot.leg.soleHeight, pivot);
    const forward = Math.max(-reach, Math.min(reach, target.z + pivot));
    return { target, turn, pivot, reach, forward, drop: Math.sqrt(reach * reach - forward * forward) };
  };

  const highestHips = (foot: Foot, reachBehind: number): number => {
    if (!foot.leg.knee) {
      const { target, drop } = rigidTarget(foot);
      return target.y + drop;
    }
    const target = ankleTarget(foot, pushOffAngle(foot, reachBehind));
    const reach = (foot.leg.knee.thigh + foot.leg.knee.shin) * LEG_STRETCH;
    return target.y + Math.sqrt(Math.max(0, reach * reach - target.x * target.x - target.z * target.z));
  };

  const poseRigidLeg = (foot: Foot) => {
    const { hip, hipRest, soleHeight } = foot.leg;
    const { target, turn, pivot, reach, forward, drop } = rigidTarget(foot);
    const roll = Math.atan2(target.x, -target.y);
    hip.rotation.set(Math.atan2(pivot, soleHeight) - Math.asin(forward / reach), turn, roll, "YZX");
    hip.position.y = hipRest.y + Math.max(0, drop + target.y);
  };

  const poseJointedLeg = (foot: Foot, { joint, ankle, thigh, shin, shinLean }: Knee, tilt: number) => {
    const target = ankleTarget(foot, tilt);
    const down = Math.hypot(target.x, target.y);
    const distance = Math.min((thigh + shin) * LEG_STRETCH, Math.hypot(down, target.z));
    const bend = Math.acos((thigh * thigh + shin * shin - distance * distance) / (2 * thigh * shin));
    const roll = Math.atan2(target.x, -target.y);
    const pitch = -Math.atan2(target.z, down) - Math.asin(Math.min(1, (shin * Math.sin(bend)) / distance));
    foot.leg.hip.rotation.set(pitch, 0, roll, "ZXY");
    joint.rotation.set(Math.PI - bend + shinLean, 0, 0);
    scratchFoot.setFromAxisAngle(UP, foot.yaw).multiply(scratchQuat.setFromAxisAngle(RIGHT, tilt));
    bodyPivot
      .getWorldQuaternion(scratchParent)
      .multiply(scratchQuat.setFromAxisAngle(FORWARD, roll))
      .multiply(scratchQuat.setFromAxisAngle(RIGHT, pitch + joint.rotation.x));
    ankle.quaternion.copy(scratchParent.invert().multiply(scratchFoot));
  };

  const pose = (crouch: number, reachBehind: number) => {
    let height = -crouch * length;
    for (const foot of feet) {
      if (foot.isPlanted) height = Math.min(height, highestHips(foot, reachBehind));
    }
    bodyPivot.position.y = Math.max(-DEEPEST_CROUCH * length, height);
    bodyPivot.updateMatrixWorld();
    for (const foot of feet) {
      if (foot.leg.knee) poseJointedLeg(foot, foot.leg.knee, pushOffAngle(foot, reachBehind));
      else poseRigidLeg(foot);
    }
  };

  return {
    release() {
      if (!isActive) return;
      isActive = false;
      for (const { leg } of feet) {
        leg.hip.position.copy(leg.hipRest);
        leg.hip.rotation.set(0, 0, 0, "XYZ");
        leg.knee?.joint.rotation.set(0, 0, 0);
        leg.knee?.ankle.rotation.set(0, 0, 0);
      }
    },
    step(dt, isGrounded) {
      bodyPivot.position.y = 0;
      root.updateMatrixWorld(true);
      yaw = Math.atan2(
        scratchPoint.set(0, 0, 1).transformDirection(bodyPivot.matrixWorld).x,
        scratchPoint.z,
      );
      const distance = isActive ? Math.hypot(root.position.x - lastRoot.x, root.position.z - lastRoot.z) : 0;
      if (!isActive || distance > TELEPORT_SPEED * dt) {
        isActive = true;
        lastRoot.copy(root.position);
        for (const foot of feet) {
          placeAtRest(foot, foot.contact);
          plant(foot, yaw);
        }
      }
      const wasMoving = speed > 0;
      speed = distance > STILL_SPEED * dt && distance <= TELEPORT_SPEED * dt ? distance / dt : 0;
      const isMoving = speed > 0;
      if (isMoving) heading.copy(root.position).sub(lastRoot).setY(0).divideScalar(distance);
      lastRoot.copy(root.position);

      const running = smooth((speed * speed) / (GRAVITY * legLength) / RUN_FROUDE - 0.2);
      const pace = mix(0.45, 1, smooth(speed / (2.4 * Math.sqrt(GRAVITY * legLength)))) * legLength;
      const ahead = (knee ? 0.3 : 0.55) * pace;
      const behind = (knee ? 0.5 : 0.75) * pace;
      const duty = mix(WALK_DUTY, RUN_DUTY, running);
      const swingDistance = (ahead + behind) * (1 / duty - 1);
      const swingHeight = mix(0.1, knee ? 0.32 : 0.16, running) * legLength;
      const standstill = mix(0.15, 0.02, running);
      const crouch = knee ? mix(0.01, 0.06, running) : 0;
      let landed = false;

      if (!isGrounded) {
        for (const foot of feet) {
          placeAtRest(foot, foot.contact);
          foot.yaw = yaw;
          lift(foot, 1);
        }
        pose(crouch, behind);
        return { isMoving, leftLead: 0, landed };
      }

      const cyclePhase = (foot: Foot) =>
        foot.isPlanted ? (duty * (foot.behind + ahead)) / (ahead + behind) : duty + (1 - duty) * foot.swing;
      for (const foot of feet) {
        if (!foot.isPlanted) continue;
        foot.contact.y = root.position.y;
        foot.behind = measureBehind(foot);
      }
      if (isMoving && !wasMoving && left.isPlanted && right.isPlanted) lift(left.behind >= right.behind ? left : right, 0);

      for (const foot of feet) {
        const other = foot === left ? right : left;
        let isCommitted = false;
        placeAtRest(foot, scratchRest);
        if (foot.isPlanted) {
          const drift = Math.hypot(scratchRest.x - foot.contact.x, scratchRest.z - foot.contact.z);
          const twist = Math.abs(turnBetween(foot.yaw, yaw));
          if (isMoving && (foot.behind > behind || drift > behind * 1.15 || twist > MAX_TWIST)) {
            lift(foot, Math.min(0.5, Math.max(0, foot.behind - behind) / swingDistance));
          } else if (
            !isMoving &&
            other.isPlanted &&
            (drift > SETTLE_DRIFT * legLength || twist > SETTLE_TURN)
          ) {
            lift(foot, 0);
          }
        } else {
          const lag = cyclePhase(other) + 0.5 - cyclePhase(foot);
          const correction = isMoving ? 1 + 0.6 * (lag - Math.round(lag)) : 1;
          isCommitted = foot.swing >= LANDING_COMMIT;
          foot.swing += isMoving ? (distance / swingDistance) * correction : dt / SETTLE_SECONDS;
        }
        if (foot.isPlanted) continue;
        if (!isCommitted) {
          const lead = isMoving ? ahead + (1 - foot.swing) * swingDistance : 0;
          foot.landing.copy(scratchRest).addScaledVector(heading, lead);
          foot.landingYaw = yaw;
        }
        foot.landing.y = root.position.y;
        if (foot.swing >= 1) {
          foot.contact.copy(foot.landing);
          foot.behind = measureBehind(foot);
          plant(foot, foot.landingYaw);
          landed = true;
          continue;
        }
        const share = smooth((foot.swing - standstill) / (1 - 2 * standstill));
        foot.contact.lerpVectors(foot.liftedFrom, foot.landing, share);
        foot.contact.y += Math.sqrt(Math.sin(Math.PI * foot.swing)) * (isMoving ? swingHeight : 0.08 * legLength);
        foot.yaw = foot.liftedYaw + turnBetween(foot.liftedYaw, foot.landingYaw) * share;
        foot.behind = measureBehind(foot);
      }
      pose(crouch, behind);
      return { isMoving, leftLead: Math.max(-1, Math.min(1, -left.behind / behind)), landed };
    },
  };
}
