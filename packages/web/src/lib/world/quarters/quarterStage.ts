import type { QuarterName } from "@t3-office/protocol";
import * as THREE from "three";
import { Shelves } from "../../things/goods.ts";
import { placeHome } from "../../things/homes.ts";
import type { ThingStage } from "../../things/thingStage.ts";
import type { Usables } from "../../things/usables.ts";
import type { RaisedBlock } from "../architecture.ts";
import { FountainJets } from "../fountainJets.ts";
import { HouseStage } from "../houses/open/houseStage.ts";
import { type Fixture, KitBatch } from "../kitBatch.ts";
import { KIT_UNIT } from "../kitFormat.ts";
import { Kit } from "../kitMesh.ts";
import type { Building, Placement } from "../plan.ts";
import { Bystanders } from "../stepAside.ts";
import { laySurface } from "../surfaces.ts";
import { wrapTown } from "../townMesh.ts";
import type { Ward } from "../ward.ts";
import type { Quarter, StandingQuarter } from "./quarter.ts";
import type { QuarterBlueprint } from "./quarterBlueprint.ts";

type Steps = Generator<Fixture | null, void>;
type Progress = "preparing" | "raised" | "done";

const SEEN_FROM_AFAR = 3;
const offset = new THREE.Vector3();

export interface StageView {
  readonly eye: THREE.Vector3;
  readonly focus: THREE.Vector3;
  readonly opened: Building | null;
  readonly seconds: number;
  readonly dt: number;
}

class Furniture implements Fixture {
  readonly #bystanders: Bystanders;
  readonly #uses: Usables;

  constructor(
    readonly batch: KitBatch,
    kit: Kit,
    { uses, group, shops }: { readonly uses: Usables; readonly group: string; readonly shops: Ward["shops"] },
    props: readonly Placement[],
    things: readonly Placement[] = [],
  ) {
    this.#bystanders = new Bystanders(kit, batch, props, things);
    this.#uses = uses;
    uses.attach(group, props, batch, (_, x, z) => shops.roomAt(x, z) === null);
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
    this.#uses.detach(this.batch);
    this.batch.dispose();
  }
}

class Glimpse implements Fixture {
  readonly #far: Fixture;

  constructor(
    glimpse: RaisedBlock,
    readonly isOpen: () => boolean,
  ) {
    this.#far = wrapTown([glimpse]);
  }

  get root(): THREE.Object3D {
    return this.#far.root;
  }

  view(): void {
    this.root.visible = !this.isOpen();
  }

  dispose(): void {
    this.#far.dispose();
  }
}

class Site<T> implements Fixture {
  readonly root = new THREE.Group();
  readonly #works: Steps;
  readonly #fixtures: Fixture[] = [];

  constructor(
    readonly origin: T,
    works: Steps,
  ) {
    this.#works = works;
  }

  build(): Progress {
    const step = this.#works.next();
    if (step.done) return "done";
    if (!step.value) return "preparing";
    this.#fixtures.push(step.value);
    this.root.add(step.value.root);
    step.value.root.updateMatrixWorld(true);
    return "raised";
  }

  view({ eye, focus, opened, seconds, dt }: StageView, isNear: boolean): void {
    for (const fixture of this.#fixtures) {
      if (fixture instanceof KitBatch) {
        fixture.refine(eye);
        if (isNear) fixture.clearSight(eye, focus);
      } else if (fixture instanceof Furniture) fixture.view(eye, focus, dt, isNear);
      else if (fixture instanceof HouseStage) fixture.approach(focus, opened);
      else if (fixture instanceof Glimpse) fixture.view();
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
  readonly #raise: (origin: T, kit: Kit, things: ThingStage) => Steps;
  #shown: Site<T> | null = null;
  #rising: Site<T> | null = null;

  constructor(parent: THREE.Group, raise: (origin: T, kit: Kit, things: ThingStage) => Steps) {
    this.#parent = parent;
    this.#raise = raise;
  }

  build(origin: T, kit: Kit, things: ThingStage): Progress {
    if ((this.#rising ?? this.#shown)?.origin !== origin) {
      this.#rising?.dispose();
      this.#rising = new Site(origin, this.#raise(origin, kit, things));
      this.#rising.root.visible = this.#shown === null;
      this.#parent.add(this.#rising.root);
    }
    if (!this.#rising) return "done";
    const progress = this.#rising.build();
    if (progress !== "done") return progress;
    this.#shown?.dispose();
    this.#shown = this.#rising;
    this.#shown.root.visible = true;
    this.#rising = null;
    return "raised";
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
  const id = kit.idOf(asset);
  return id !== undefined && kit.ranges[id]!.boundingBox.max.y * KIT_UNIT * (typeof scale === "number" ? scale : scale[1]) > SEEN_FROM_AFAR;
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

function* raiseWalls(name: QuarterName, { blueprint: { ground, walls, own }, ward }: StandingQuarter, kit: Kit, { uses }: ThingStage, raised: Set<Placement>): Steps {
  const surface = laySurface(ground);
  yield { root: surface, dispose: () => surface.geometry.dispose() };
  for (const block of walls) {
    yield wrapTown([block]);
    if (!block.glimpse) continue;
    const hall = ward.shops.halls.find(({ x, z }) => x === block.x && z === block.z)!;
    yield new Glimpse(block.glimpse, () => ward.shops.venues.livingIn(hall) !== null);
  }
  raised.clear();
  for (const placement of ward.placements) if (isTall(kit, placement)) raised.add(placement);
  const tall = [...walls.flatMap(({ outdoors }) => outdoors), ...raised];
  const batch = yield* KitBatch.raise(kit, tall, "street");
  yield new Furniture(batch, kit, { uses, group: `${name}-tall`, shops: ward.shops }, tall);
  yield standOwn(own);
  yield new HouseStage(ward.houses, ward.buildings, () => kit);
}

function* furnish(name: QuarterName, { placements, outdoorThings, sways, nets, shops }: Ward, kit: Kit, things: ThingStage, raised: ReadonlySet<Placement>): Steps {
  const shelves = new Shelves(kit, (x, z) => shops.roomAt(x, z));
  yield {
    root: new THREE.Group(),
    dispose() {
      things.clearOut(name, shelves);
      shops.detach(things);
    },
  };
  const small = placements.filter((placement) => !raised.has(placement) && !sways.placements.includes(placement));
  const homes = outdoorThings.map(placeHome);
  const batch = yield* KitBatch.raise(kit, [...small, ...homes], "street");
  const street = new Furniture(batch, kit, { uses: things.uses, group: `${name}-small`, shops }, small, homes);
  things.attachHomes(outdoorThings, street.batch, small.length);
  shelves.add(small, street.batch);
  yield street;
  const moving = new KitBatch(kit, [...sways.placements, ...nets.placements], "street");
  sways.attach(moving, 0);
  nets.attach(moving, sways.placements.length);
  yield moving;
  yield new FountainJets(placements);
  yield* shops.attach(kit, things);
  shops.stock(shelves);
  things.stock(name, shelves);
}

export class QuarterStage {
  readonly root = new THREE.Group();
  readonly #raised = new Set<Placement>();
  readonly #walls = new Layer(this.root, (standing: StandingQuarter, kit, things) => raiseWalls(this.name, standing, kit, things, this.#raised));
  readonly #insides = new Layer(this.root, (ward: Ward, kit, things) => furnish(this.name, ward, kit, things, this.#raised));
  #quarter: Quarter;

  constructor(quarter: Quarter) {
    this.#quarter = quarter;
    this.root.userData.staticWorld = true;
  }

  get name(): QuarterName {
    return this.#quarter.name;
  }

  follow(quarter: Quarter): void {
    const [from, to] = [this.#quarter.ground, quarter.ground];
    this.#quarter = quarter;
    for (const layer of [this.#walls, this.#insides]) layer.shift(to.x0 - from.x0, to.z0 - from.z0);
  }

  sync(kit: Kit, things: ThingStage, view: StageView): boolean {
    const { standing, open, isAwaited } = this.#quarter;
    const isNear = open !== null;
    let isChanged = false;
    if (!isAwaited) {
      if (!open) isChanged = this.#insides.clear();
      if (!standing) isChanged = this.#walls.clear() || isChanged;
      let progress = standing ? this.#walls.build(standing, kit, things) : "done";
      if (progress === "done" && open) progress = this.#insides.build(open, kit, things);
      isChanged ||= isNear && progress === "raised";
    }
    this.#walls.view(view, isNear);
    this.#insides.view(view, true);
    return isChanged;
  }

  dispose(): void {
    this.#walls.clear();
    this.#insides.clear();
    this.root.removeFromParent();
  }
}
