import type { SeatSlotPlacement } from "@t3-office/protocol";
import * as THREE from "three";
import {
  type BodyPose,
  type DeskSeatPose,
  type Sitter,
  findSpotBesideDesk,
  leaveChair,
  mirrorDeskWorker,
  readBodyPose,
  readDeskSeatPose,
  hopOff,
  hopOnto,
  stepDeskHop,
  takeChair,
} from "./agentRide3d.ts";
import { NO_DETOUR, type WalkPoint, type WalkSurroundings, type Walker, getWalkerLimbs, poseWalk, stepWalk } from "./agentWalk3d.ts";
import { turnToward } from "./gait3d.ts";
import { type AnimatedAgentRig, createDepartingAgentMesh, toWorldX, toWorldZ } from "./office3dBuilder.ts";

export interface Errand {
  readonly zoneId: string;
  readonly goal: WalkPoint;
  readonly since: number;
  readonly facing: WalkPoint | null;
  readonly seat: SeatSlotPlacement | null;
}

export interface VisitScene {
  readonly surroundings: WalkSurroundings;
  readonly now: number;
  rigOf(zoneId: string): AnimatedAgentRig | null;
  isElsewhere(zoneId: string): boolean;
  findRoute(from: WalkPoint, to: WalkPoint): readonly WalkPoint[];
  floorAt(mesh: THREE.Object3D): number;
}

interface Visitor extends Sitter {
  readonly standing: BodyPose;
  chair: DeskSeatPose | null;
  goal: WalkPoint;
  hasArrived: boolean;
}

const WALKING_SPEED = 2.6;
const LONG_AGO_MS = 25_000;
const SAME_SPOT = 0.3;
const CUSHION_TOP = 0.465;

function findChair({ x, y, rotation, seatY }: SeatSlotPlacement, rig: AnimatedAgentRig): DeskSeatPose {
  const desk = readDeskSeatPose(rig);
  const deskSeatY = (CUSHION_TOP + rig.seatLift) * rig.chairScale;
  return { position: new THREE.Vector3(toWorldX(x), desk.position.y + seatY - deskSeatY, toWorldZ(y)), yaw: rotation, body: desk.body };
}

export class RobotVisits {
  readonly #parent: THREE.Object3D;
  readonly #visitors = new Map<string, Visitor>();
  #errands: readonly Errand[] = [];

  constructor(parent: THREE.Object3D) {
    this.#parent = parent;
  }

  get walkers(): readonly Walker[] {
    return [...this.#visitors.values()];
  }

  isAway(zoneId: string): boolean {
    return this.#visitors.has(zoneId);
  }

  positionOf(zoneId: string): THREE.Vector3 | null {
    return this.#visitors.get(zoneId)?.mesh.position ?? null;
  }

  goalOf(zoneId: string): WalkPoint | null {
    return this.#errands.find((errand) => errand.zoneId === zoneId)?.goal ?? null;
  }

  step(errands: readonly Errand[], scene: VisitScene, dt: number): void {
    this.#errands = errands;
    for (const errand of errands) {
      if (!this.#visitors.has(errand.zoneId)) this.#send(errand, scene);
    }
    for (const [zoneId, visitor] of this.#visitors) {
      const rig = scene.rigOf(zoneId);
      if (!rig || scene.isElsewhere(zoneId)) {
        this.#remove(zoneId, visitor);
        continue;
      }
      const errand = errands.find((candidate) => candidate.zoneId === zoneId);
      this.#move(zoneId, visitor, rig, errand, scene, dt);
      visitor.mesh.updateMatrixWorld();
    }
  }

  clear(): void {
    for (const [zoneId, visitor] of this.#visitors) this.#remove(zoneId, visitor);
  }

  #send({ zoneId, goal, since }: Errand, scene: VisitScene): void {
    const rig = scene.rigOf(zoneId);
    if (!rig?.worker?.isRolledBack || rig.offline || scene.isElsewhere(zoneId)) return;
    const mesh = createDepartingAgentMesh(rig.brand, rig.isMain);
    const standing = readBodyPose(mesh);
    const visitor: Visitor = {
      ...getWalkerLimbs(mesh),
      mesh,
      standing,
      chair: null,
      boarding: { phase: "walking" },
      waypoints: [],
      waypointIdx: 0,
      speed: WALKING_SPEED,
      pace: 0,
      yaw: 0,
      detour: NO_DETOUR,
      goal,
      hasArrived: false,
    };
    if (scene.now - since > LONG_AGO_MS) {
      mesh.position.set(goal.x, rig.baseY, goal.z);
    } else {
      mirrorDeskWorker(mesh, standing, rig);
      const [start, ...route] = scene.findRoute(findSpotBesideDesk(rig, goal), goal);
      visitor.waypoints = route;
      leaveChair(visitor, standing, rig, new THREE.Vector3(start!.x, rig.baseY, start!.z));
    }
    this.#parent.add(mesh);
    this.#visitors.set(zoneId, visitor);
    rig.worker.sitDown();
    rig.root.visible = false;
  }

  #move(zoneId: string, visitor: Visitor, rig: AnimatedAgentRig, errand: Errand | undefined, scene: VisitScene, dt: number): void {
    const { boarding, mesh } = visitor;
    if (boarding.phase === "standingUp") {
      if (stepDeskHop(visitor, dt)) visitor.boarding = { phase: "walking" };
      return;
    }
    if (boarding.phase === "sittingDown") {
      if (!stepDeskHop(visitor, dt)) return;
      if (visitor.chair) {
        visitor.boarding = { phase: "seated" };
        return;
      }
      this.#remove(zoneId, visitor);
      rig.root.visible = true;
      return;
    }
    if (boarding.phase === "seated" && visitor.chair) {
      if (errand?.seat) return;
      hopOff(visitor, visitor.standing, visitor.chair, new THREE.Vector3(visitor.goal.x, rig.baseY, visitor.goal.z));
      visitor.chair = null;
      return;
    }
    const goal = errand?.goal ?? findSpotBesideDesk(rig, visitor.goal);
    if (Math.hypot(goal.x - visitor.goal.x, goal.z - visitor.goal.z) > SAME_SPOT) {
      visitor.goal = goal;
      visitor.hasArrived = false;
      visitor.waypoints = scene.findRoute(mesh.position, goal);
      visitor.waypointIdx = 0;
    }
    if (!visitor.hasArrived) visitor.hasArrived = stepWalk(visitor, visitor.waypoints.at(-1) ?? goal, scene.surroundings, dt);
    else if (errand) this.#face(visitor, errand.facing, dt);
    poseWalk(visitor, scene.floorAt(mesh), dt);
    if (!visitor.hasArrived || (errand && !errand.seat)) return;
    visitor.gait?.release();
    if (errand?.seat) {
      visitor.chair = findChair(errand.seat, rig);
      hopOnto(visitor, visitor.chair);
    } else takeChair(visitor, rig);
  }

  #face(visitor: Visitor, person: WalkPoint | null, dt: number): void {
    if (!person) return;
    const { position, rotation } = visitor.mesh;
    visitor.yaw = turnToward(visitor.yaw, Math.atan2(person.x - position.x, person.z - position.z), dt);
    rotation.y = visitor.yaw;
  }

  #remove(zoneId: string, { mesh }: Visitor): void {
    mesh.removeFromParent();
    this.#visitors.delete(zoneId);
  }
}
