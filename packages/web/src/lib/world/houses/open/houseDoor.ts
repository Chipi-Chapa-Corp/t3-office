import * as THREE from "three";
import { type DoorActorProximity, pushedBy, type SwingDoor, swingDoor } from "../../../doorSwing.ts";
import { type Stance, toWorldSpot } from "../../plan.ts";
import { Site } from "../../site.ts";
import { wrapTown } from "../../townMesh.ts";
import { doorLeaf, LEAF_HEIGHT } from "../entrances.ts";
import { houseNumber } from "../ornaments.ts";

const OPEN_ANGLE = 1.45;
const THICK = 0.045;
const NUMBER_AT = 1.42;

export interface HungDoor {
  readonly doorway: Stance;
  readonly w: number;
  readonly color: number;
  readonly number: number | null;
  readonly opens: "in" | "out";
}

export class HouseDoor {
  readonly root = new THREE.Group();
  readonly #door: HungDoor;
  readonly #swing: SwingDoor = { maxOpenRad: OPEN_ANGLE, currentAngle: 0, holdOpenSec: 0, lastSwingDir: 1 };

  constructor(door: HungDoor) {
    this.#door = door;
    const { doorway, w, color, number } = door;
    const site = new Site();
    site.clear(0, 0);
    site.stance.stand(0, 0, 0, 0);
    const leaf = { x: w / 2, y: 0, w, h: LEAF_HEIGHT };
    site.stone.box(w / 2, 0, -THICK / 2, w, LEAF_HEIGHT, THICK - 0.004, color);
    doorLeaf(site, leaf, 0, color);
    site.within(w, 0, -THICK, Math.PI, () => doorLeaf(site, leaf, 0, color));
    if (number !== null) houseNumber(site, number, w / 2, NUMBER_AT, 0);
    this.root.add(wrapTown([{ x: 0, z: 0, stone: site.stone.pack(), glass: site.glass.outline(), shade: site.shade.outline(), outdoors: [] }]));
    const hinge = toWorldSpot(doorway, -w / 2, 0);
    this.root.position.set(hinge.x, doorway.y, hinge.z);
    this.#turn();
  }

  get isShut(): boolean {
    return this.#swing.currentAngle === 0;
  }

  step(actors: readonly DoorActorProximity[], dt: number): boolean {
    const wasShut = this.isShut;
    if (!swingDoor(this.#swing, pushedBy(this.#door.doorway, actors), dt)) return false;
    this.#turn();
    return wasShut;
  }

  #turn(): void {
    const open = Math.abs(this.#swing.currentAngle) * (this.#door.opens === "in" ? 1 : -1);
    this.root.rotation.y = this.#door.doorway.rotY + open;
    this.root.updateMatrixWorld(true);
  }

  dispose(): void {
    this.root.traverse((part) => part instanceof THREE.Mesh && part.geometry.dispose());
  }
}
