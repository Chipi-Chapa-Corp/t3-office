import * as THREE from "three";
import { placeHome } from "../../things/homes.ts";
import type { ThingStage } from "../../things/thingStage.ts";
import { FountainJets } from "../fountainJets.ts";
import { type Fixture, KitBatch } from "../kitBatch.ts";
import { KIT_UNIT } from "../kitFormat.ts";
import { Kit } from "../kitMesh.ts";
import type { Placement } from "../plan.ts";
import { laySurface } from "../surfaces.ts";
import { wrapTown } from "../townMesh.ts";
import type { Ward } from "../ward.ts";
import type { Quarter, StandingQuarter } from "./quarter.ts";
import type { QuarterBlueprint } from "./quarterBlueprint.ts";

const SEEN_FROM_AFAR = 3;

export interface StageView {
  readonly eye: THREE.Vector3;
  readonly focus: THREE.Vector3;
  readonly seconds: number;
}

class Site<T> implements Fixture {
  readonly root = new THREE.Group();
  readonly #works: Iterator<Fixture, void>;
  readonly #fixtures: Fixture[] = [];

  constructor(
    readonly origin: T,
    works: Iterator<Fixture, void>,
  ) {
    this.#works = works;
  }

  build(): boolean {
    const step = this.#works.next();
    if (step.done) return false;
    this.#fixtures.push(step.value);
    this.root.add(step.value.root);
    step.value.root.updateMatrixWorld(true);
    return true;
  }

  view({ eye, focus, seconds }: StageView, isNear: boolean): void {
    for (const fixture of this.#fixtures) {
      if (fixture instanceof KitBatch) {
        fixture.refine(eye);
        if (isNear) fixture.clearSight(eye, focus);
      } else if (fixture instanceof FountainJets) fixture.update(eye, seconds);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const fixture of this.#fixtures) fixture.dispose();
  }
}

function isTall(kit: Kit, { asset, scale }: Placement): boolean {
  const { max } = kit.ranges[kit.idOf(asset)!]!.boundingBox;
  return max.y * KIT_UNIT * (typeof scale === "number" ? scale : scale[1]) > SEEN_FROM_AFAR;
}

function standOwn({ kit: packed, placements }: QuarterBlueprint["own"]): Fixture {
  const kit = new Kit(packed);
  const batch = new KitBatch(kit, placements, "street");
  return {
    root: batch.root,
    dispose() {
      batch.dispose();
      kit.geometry.dispose();
    },
  };
}

function* raiseWalls(kit: Kit, { blueprint: { ground, walls, own }, ward }: StandingQuarter): Generator<Fixture, void> {
  const surface = laySurface(ground);
  yield { root: surface, dispose: () => surface.geometry.dispose() };
  for (const block of walls) yield wrapTown([block]);
  yield new KitBatch(kit, [...walls.flatMap(({ outdoors }) => outdoors), ...ward.placements.filter((placement) => isTall(kit, placement))], "street");
  yield standOwn(own);
}

function* furnish(kit: Kit, ward: Ward, things: ThingStage): Generator<Fixture, void> {
  const { placements, outdoorThings, sways, nets, shops } = ward;
  const small = placements.filter((placement) => !isTall(kit, placement) && !sways.placements.includes(placement));
  const street = new KitBatch(kit, [...small, ...outdoorThings.map(placeHome)], "street");
  things.attachHomes(outdoorThings, street, small.length);
  yield street;
  const moving = new KitBatch(kit, [...sways.placements, ...nets.placements], "street");
  sways.attach(moving, 0);
  nets.attach(moving, sways.placements.length);
  yield moving;
  yield new FountainJets(placements);
  yield* shops.attach(kit, things);
}

export class QuarterStage {
  readonly root = new THREE.Group();
  #walls: Site<StandingQuarter> | null = null;
  #insides: Site<Ward> | null = null;

  constructor(readonly quarter: Quarter) {
    this.root.userData.staticWorld = true;
  }

  sync(kit: Kit, things: ThingStage, view: StageView): boolean {
    const { standing, open } = this.quarter;
    const wasDropped = this.#drop(standing, open);
    if (standing && !this.#walls) this.root.add((this.#walls = new Site(standing, raiseWalls(kit, standing))).root);
    if (open && !this.#insides) this.root.add((this.#insides = new Site(open, furnish(kit, open, things))).root);
    const isBuilding = this.#walls?.build() || this.#insides?.build();
    this.#walls?.view(view, open !== null);
    this.#insides?.view(view, true);
    return wasDropped || (open !== null && isBuilding === true);
  }

  dispose(): void {
    this.#drop(null, null);
    this.root.removeFromParent();
  }

  #drop(standing: StandingQuarter | null, open: Ward | null): boolean {
    const [walls, insides] = [this.#walls, this.#insides];
    if (insides && insides.origin !== open) {
      insides.origin.shops.detach();
      insides.dispose();
      this.#insides = null;
    }
    if (walls && walls.origin !== standing) {
      walls.dispose();
      this.#walls = null;
    }
    return this.#walls !== walls || this.#insides !== insides;
  }
}
