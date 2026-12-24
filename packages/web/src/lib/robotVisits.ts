import type { RobotCall, RobotVisit } from "@t3-office/protocol";
import * as THREE from "three";
import { type Sitter, findSpotBesideDesk, leaveChair, mirrorDeskWorker, readBodyPose, stepDeskHop, takeChair } from "./agentRide3d.ts";
import { NO_DETOUR, type WalkPoint, type WalkSurroundings, type Walker, getWalkerLimbs, poseWalk, stepWalk } from "./agentWalk3d.ts";
import { turnToward } from "./gait3d.ts";
import { type AnimatedAgentRig, createDepartingAgentMesh, toWorldX, toWorldZ } from "./office3dBuilder.ts";

export interface VisitScene {
  readonly surroundings: WalkSurroundings;
  readonly now: number;
  rigOf(zoneId: string): AnimatedAgentRig | null;
  isElsewhere(zoneId: string): boolean;
  findRoute(from: WalkPoint, to: WalkPoint): readonly WalkPoint[];
  floorAt(mesh: THREE.Object3D): number;
  personAt(personId: string): WalkPoint | null;
}

interface Visitor extends Sitter {
  goal: WalkPoint;
  hasArrived: boolean;
}

const WALKING_SPEED = 2.6;
const LONG_AGO_MS = 25_000;
const SAME_SPOT = 0.3;

function findGoal({ x, y }: RobotVisit): WalkPoint {
  return { x: toWorldX(x), z: toWorldZ(y) };
}

export class RobotVisits {
  readonly #parent: THREE.Object3D;
  readonly #visitors = new Map<string, Visitor>();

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

  step(calls: readonly RobotCall[], scene: VisitScene, dt: number): void {
    for (const { zoneId, visit } of calls) {
      if (visit && !this.#visitors.has(zoneId)) this.#send(zoneId, visit, scene);
    }
    for (const [zoneId, visitor] of this.#visitors) {
      const rig = scene.rigOf(zoneId);
      if (!rig || scene.isElsewhere(zoneId)) {
        this.#remove(zoneId, visitor);
        continue;
      }
      const call = calls.find((candidate) => candidate.zoneId === zoneId);
      this.#move(zoneId, visitor, rig, call, scene, dt);
      visitor.mesh.updateMatrixWorld();
    }
  }

  clear(): void {
    for (const [zoneId, visitor] of this.#visitors) this.#remove(zoneId, visitor);
  }

  #send(zoneId: string, visit: RobotVisit, scene: VisitScene): void {
    const rig = scene.rigOf(zoneId);
    if (!rig?.worker?.isRolledBack || rig.offline || scene.isElsewhere(zoneId)) return;
    const mesh = createDepartingAgentMesh(rig.brand, rig.isMain);
    const standing = readBodyPose(mesh);
    const goal = findGoal(visit);
    const visitor: Visitor = {
      ...getWalkerLimbs(mesh),
      mesh,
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
    if (scene.now - visit.since > LONG_AGO_MS) {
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

  #move(zoneId: string, visitor: Visitor, rig: AnimatedAgentRig, call: RobotCall | undefined, scene: VisitScene, dt: number): void {
    const { boarding, mesh } = visitor;
    if (boarding.phase === "standingUp") {
      if (stepDeskHop(visitor, dt)) visitor.boarding = { phase: "walking" };
      return;
    }
    if (boarding.phase === "sittingDown") {
      if (stepDeskHop(visitor, dt)) {
        this.#remove(zoneId, visitor);
        rig.root.visible = true;
      }
      return;
    }
    const goal = call?.visit ? findGoal(call.visit) : findSpotBesideDesk(rig, visitor.goal);
    if (Math.hypot(goal.x - visitor.goal.x, goal.z - visitor.goal.z) > SAME_SPOT) {
      visitor.goal = goal;
      visitor.hasArrived = false;
      visitor.waypoints = scene.findRoute(mesh.position, goal);
      visitor.waypointIdx = 0;
    }
    if (!visitor.hasArrived) visitor.hasArrived = stepWalk(visitor, visitor.waypoints.at(-1) ?? goal, scene.surroundings, dt);
    else if (call?.visit) this.#face(visitor, scene.personAt(call.personId), dt);
    poseWalk(visitor, scene.floorAt(mesh), dt);
    if (visitor.hasArrived && !call?.visit) {
      visitor.gait?.release();
      takeChair(visitor, rig);
    }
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
