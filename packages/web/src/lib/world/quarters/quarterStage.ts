import type { QuarterName } from "@t3-office/protocol";
import * as THREE from "three";
import { GROUND_ORDER } from "../../render/drawOrder.ts";
import { placeHome } from "../../things/homes.ts";
import type { ThingStage } from "../../things/thingStage.ts";
import { FountainJets } from "../fountainJets.ts";
import { type Fixture, KitBatch } from "../kitBatch.ts";
import { KIT_UNIT } from "../kitFormat.ts";
import { Kit } from "../kitMesh.ts";
import { GROUND_Y } from "../levels.ts";
import type { Placement } from "../plan.ts";
import { Bystanders } from "../stepAside.ts";
import { SurfaceBuilder } from "../surfaceBuilder.ts";
import { laySurface } from "../surfaces.ts";
import { THEME } from "../theme.ts";
import { wrapTown } from "../townMesh.ts";
import type { Ward } from "../ward.ts";
import type { Quarter, StandingQuarter } from "./quarter.ts";
import type { QuarterBlueprint } from "./quarterBlueprint.ts";

const SEEN_FROM_AFAR = 3;
const offset = new THREE.Vector3();

export interface StageView {
  readonly eye: THREE.Vector3;
  readonly focus: THREE.Vector3;
  readonly seconds: number;
  readonly dt: number;
}

class Furniture implements Fixture {
  readonly batch: KitBatch;
  readonly #bystanders: Bystanders;

  constructor(kit: Kit, props: readonly Placement[], things: readonly Placement[] = []) {
    this.batch = new KitBatch(kit, [...props, ...things], "street");
    this.#bystanders = new Bystanders(kit, this.batch, props, things);
  }

  get root(): THREE.Object3D {
    return this.batch.root;
  }

  view(eye: THREE.Vector3, focus: THREE.Vector3, dt: number, isNear: boolean): void {
    this.batch.refine(eye);
    if (!isNear) return;
    this.batch.clearSight(eye, focus);
    this.#bystanders.react(eye, focus, dt);
  }

  dispose(): void {
    this.batch.dispose();
  }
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

  view({ eye, focus, seconds, dt }: StageView, isNear: boolean): void {
    for (const fixture of this.#fixtures) {
      if (fixture instanceof KitBatch) {
        fixture.refine(eye);
        if (isNear) fixture.clearSight(eye, focus);
      } else if (fixture instanceof Furniture) fixture.view(eye, focus, dt, isNear);
      else if (fixture instanceof FountainJets) fixture.update(eye, seconds);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const fixture of this.#fixtures) fixture.dispose();
  }
}

class Layer<T> {
  readonly #parent: THREE.Group;
  readonly #raise: (origin: T, kit: Kit, things: ThingStage) => Iterator<Fixture, void>;
  #shown: Site<T> | null = null;
  #rising: Site<T> | null = null;

  constructor(parent: THREE.Group, raise: (origin: T, kit: Kit, things: ThingStage) => Iterator<Fixture, void>) {
    this.#parent = parent;
    this.#raise = raise;
  }

  get isStanding(): boolean {
    return (this.#shown ?? this.#rising) !== null;
  }

  build(origin: T, kit: Kit, things: ThingStage): boolean {
    if ((this.#rising ?? this.#shown)?.origin !== origin) {
      this.#rising?.dispose();
      this.#rising = new Site(origin, this.#raise(origin, kit, things));
      this.#rising.root.visible = this.#shown === null;
      this.#parent.add(this.#rising.root);
    }
    if (!this.#rising) return false;
    if (this.#rising.build()) return true;
    this.#shown?.dispose();
    this.#shown = this.#rising;
    this.#shown.root.visible = true;
    this.#rising = null;
    return true;
  }

  view(view: StageView, isNear: boolean): void {
    this.#shown?.view(view, isNear);
    this.#rising?.view(view, isNear);
  }

  shift(x: number, z: number): void {
    if (!this.#shown) return;
    this.#shown.root.position.add(offset.set(x, 0, z));
    this.#shown.root.updateMatrixWorld(true);
  }

  clear(): boolean {
    const isCleared = this.#shown !== null || this.#rising !== null;
    this.#shown?.dispose();
    this.#rising?.dispose();
    this.#shown = this.#rising = null;
    return isCleared;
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

function* raiseWalls({ blueprint: { ground, walls, own }, ward }: StandingQuarter, kit: Kit): Generator<Fixture, void> {
  const surface = laySurface(ground);
  yield { root: surface, dispose: () => surface.geometry.dispose() };
  for (const block of walls) yield wrapTown([block]);
  yield new Furniture(kit, [...walls.flatMap(({ outdoors }) => outdoors), ...ward.placements.filter((placement) => isTall(kit, placement))]);
  yield standOwn(own);
}

function* furnish({ placements, outdoorThings, sways, nets, shops }: Ward, kit: Kit, things: ThingStage): Generator<Fixture, void> {
  yield { root: new THREE.Group(), dispose: () => shops.detach() };
  const small = placements.filter((placement) => !isTall(kit, placement) && !sways.placements.includes(placement));
  const street = new Furniture(kit, small, outdoorThings.map(placeHome));
  things.attachHomes(outdoorThings, street.batch, small.length);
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
  readonly #walls = new Layer(this.root, raiseWalls);
  readonly #insides = new Layer(this.root, furnish);
  readonly #meadow: THREE.Mesh;
  #quarter: Quarter;

  constructor(quarter: Quarter) {
    this.#quarter = quarter;
    this.#meadow = laySurface(new SurfaceBuilder(GROUND_ORDER).rect(quarter.ground, GROUND_Y, "lawn", THEME.lawn).pack());
    this.root.add(this.#meadow);
    this.root.userData.staticWorld = true;
  }

  get name(): QuarterName {
    return this.#quarter.name;
  }

  follow(quarter: Quarter): void {
    const [from, to] = [this.#quarter.ground, quarter.ground];
    this.#quarter = quarter;
    for (const layer of [this.#walls, this.#insides]) layer.shift(to.x0 - from.x0, to.z0 - from.z0);
    this.#meadow.position.add(offset.set(to.x0 - from.x0, 0, to.z0 - from.z0));
    this.#meadow.updateMatrixWorld(true);
  }

  sync(kit: Kit, things: ThingStage, view: StageView): boolean {
    const { standing, open, isAwaited } = this.#quarter;
    const isNear = open !== null;
    let isChanged = false;
    if (!isAwaited) {
      if (!open) isChanged = this.#insides.clear();
      if (!standing) isChanged = this.#walls.clear() || isChanged;
      const isBuilding = (standing && this.#walls.build(standing, kit, things)) || (open && this.#insides.build(open, kit, things));
      isChanged ||= isNear && isBuilding === true;
    }
    this.#meadow.visible = !this.#walls.isStanding;
    this.#walls.view(view, isNear);
    this.#insides.view(view, true);
    return isChanged;
  }

  dispose(): void {
    this.#walls.clear();
    this.#insides.clear();
    this.#meadow.geometry.dispose();
    this.root.removeFromParent();
  }
}
