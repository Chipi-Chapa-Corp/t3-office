import * as THREE from "three";
import { composeAffine, copyAffine, multiplyAffine, staysWithParent } from "./affine.ts";
import {
  describeBatch,
  describeShadow,
  TEXTURE_SLOTS,
  type BatchRecipe,
  type SurfaceMaterial,
} from "./batchMaterial.ts";
import { describeDirect, isCurrentDirect, isDrawable, type DirectLeaf } from "./directLeaf.ts";
import { DrawBatch, SHADOW_ONLY_LAYER, type BatchItem } from "./drawBatch.ts";
import {
  forgetFields,
  forgetMotion,
  forgetNode,
  observeFields,
  observeMotion,
  observeNode,
  type MotionListener,
  type NodeListener,
} from "./nodeObserver.ts";
import { SceneTables, SURFACE_FLOATS } from "./sceneTables.ts";
import { TextureShelves, type TextureShelf, type TextureUploader } from "./textureShelf.ts";

interface InstancePlacement {
  readonly mesh: THREE.InstancedMesh;
  readonly count: number;
  version: number;
}

interface Placement {
  readonly batch: DrawBatch;
  readonly items: readonly BatchItem[];
}

class BatchedLeaf implements MotionListener {
  readonly visible: Placement | null;
  readonly placements: readonly Placement[];
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
  readonly instances: InstancePlacement | null;
  readonly #tables: SceneTables;
  readonly #slots: readonly number[];
  node = 0;
  shown = 0;
  moved = false;

  constructor(
    private owner: Unit,
    readonly mesh: THREE.Mesh,
    readonly surface: Surface | null,
    tables: SceneTables,
    batch: DrawBatch | null,
    shadowBatch: DrawBatch | null,
  ) {
    this.#tables = tables;
    this.geometry = mesh.geometry;
    this.material = mesh.material as THREE.Material;
    this.castShadow = mesh.castShadow;
    this.receiveShadow = mesh.receiveShadow;
    this.instances =
      mesh instanceof THREE.InstancedMesh ? { mesh, count: mesh.count, version: mesh.instanceMatrix.version } : null;
    this.#slots = Array.from({ length: this.instances?.count ?? 1 }, () => tables.addPlace());
    const paint = surface ? surface.slot * 2 + (mesh.receiveShadow ? 1 : 0) : 0;
    const placeIn = (target: DrawBatch): Placement => ({
      batch: target,
      items: this.#slots.map((slot) => target.insert(mesh.geometry, slot, paint)),
    });
    this.visible = batch && placeIn(batch);
    const shadow = shadowBatch && placeIn(shadowBatch);
    this.placements = [this.visible, shadow].filter((placement) => placement !== null);
  }

  get isCurrent(): boolean {
    const { mesh } = this;
    return (
      mesh.geometry === this.geometry &&
      mesh.material === this.material &&
      mesh.castShadow === this.castShadow &&
      mesh.receiveShadow === this.receiveShadow &&
      (this.instances === null || this.instances.mesh.count === this.instances.count)
    );
  }

  onMove(): void {
    if (this.moved || this.shown === 0) return;
    this.moved = true;
    this.owner.moved.push(this);
  }

  get unit(): Unit {
    return this.owner;
  }

  joinUnit(unit: Unit): void {
    if (unit === this.owner) return;
    this.owner = unit;
    if (this.moved) unit.moved.push(this);
  }

  show(shown: number): void {
    if (shown === this.shown) return;
    this.shown = shown;
    for (const slot of this.#slots) this.#tables.shown[slot] = shown;
    for (const { batch } of this.placements) batch.onShow();
    if (shown === 1) this.place();
  }

  place(): void {
    this.moved = false;
    const { mesh, instances } = this;
    if (instances === null) {
      this.#placeAt(0, mesh.matrixWorld.elements);
      return;
    }
    instances.version = instances.mesh.instanceMatrix.version;
    for (let i = 0; i < instances.count; i += 1) {
      instances.mesh.getMatrixAt(i, instanceMatrix);
      this.#placeAt(i, instanceMatrix.premultiply(mesh.matrixWorld).elements);
    }
  }

  release(): void {
    this.moved = false;
    forgetMotion(this.mesh, this);
    for (const { batch, items } of this.placements) {
      for (const item of items) batch.drop(item);
    }
    for (const slot of this.#slots) this.#tables.dropPlace(slot);
  }

  #placeAt(index: number, elements: readonly number[]): void {
    const { placements } = this;
    const { range } = placements[0]!.items[index]!;
    if (!this.#tables.place(this.#slots[index]!, elements, range.center, range.radius)) return;
    for (let i = 0; i < placements.length; i += 1) {
      const { batch, items } = placements[i]!;
      batch.onMove(items[index]!);
    }
  }
}

interface Span {
  readonly start: number;
  readonly end: number;
}

class Unit implements NodeListener {
  dirty = true;
  visibilityChanged = true;
  nodes: THREE.Object3D[] = [];
  parents: number[] = [];
  shown = new Uint8Array(0);
  batched: BatchedLeaf[] = [];
  leafAt: (BatchedLeaf | null)[] = [];
  instanced: BatchedLeaf[] = [];
  direct: DirectLeaf[] = [];
  readonly moved: BatchedLeaf[] = [];
  readonly #spans = new Map<THREE.Object3D, Span>();

  constructor(readonly root: THREE.Object3D) {}

  onVisibilityChange(): void {
    this.visibilityChanged = true;
  }

  onAppearanceChange(): void {
    this.dirty = true;
  }

  readonly onStructureChange = (): void => {
    this.dirty = true;
  };

  refreshShown(): void {
    if (!this.visibilityChanged) return;
    this.visibilityChanged = false;
    const { nodes, parents, shown } = this;
    for (let i = 0; i < nodes.length; i += 1) {
      const parent = parents[i]!;
      shown[i] = nodes[i]!.visible && (parent < 0 || shown[parent] === 1) ? 1 : 0;
    }
    for (const leaf of this.batched) leaf.show(shown[leaf.node]!);
  }

  pose(root: THREE.Object3D): void {
    this.refreshShown();
    const { nodes, leafAt, shown } = this;
    const { start, end } = this.#spanOf(root);
    for (let i = start; i < end; i += 1) {
      if (shown[i] === 0) continue;
      const node = nodes[i]!;
      const place = node.matrixWorld.elements;
      const above = node.parent!.matrixWorld.elements;
      if (!node.matrixAutoUpdate) multiplyAffine(place, above, node.matrix.elements);
      else if (staysWithParent(node)) copyAffine(place, above);
      else composeAffine(place, above, node.position, node.quaternion, node.scale);
      node.matrixWorldNeedsUpdate = false;
      leafAt[i]?.place();
    }
  }

  forgetSpans(): void {
    this.#spans.clear();
  }

  #spanOf(root: THREE.Object3D): Span {
    let span = this.#spans.get(root);
    if (!span) {
      const start = this.nodes.indexOf(root);
      const above = this.parents[start]!;
      const next = this.parents.findIndex((parent, index) => index > start && parent <= above);
      span = { start, end: next < 0 ? this.nodes.length : next };
      this.#spans.set(root, span);
    }
    return span;
  }
}

const CLEARCOAT = 10;
const CLEARCOAT_ROUGHNESS = 11;
const COLOR_FIELDS = ["r", "g", "b"] as const;
const LIT_FIELDS = ["version", "emissiveIntensity", "roughness", "metalness"] as const;
const UNLIT_FIELDS = ["version", "opacity"] as const;

class Surface {
  readonly values = new Float32Array(SURFACE_FLOATS);
  readonly slot: number;
  readonly users = new Set<BatchedLeaf>();
  readonly #tables: SceneTables;
  readonly #version: number;
  readonly #textures: readonly { readonly shelf: TextureShelf; readonly texture: THREE.Texture }[];
  readonly #observed: readonly object[];
  #isQueued = false;
  #isObserving = true;

  constructor(
    readonly material: SurfaceMaterial,
    tables: SceneTables,
    shelves: TextureShelves,
    changed: Surface[],
  ) {
    this.#tables = tables;
    this.slot = tables.addSurface();
    const report = () => {
      if (this.#isQueued) return;
      this.#isQueued = true;
      changed.push(this);
    };
    const { color } = material;
    observeFields(color, COLOR_FIELDS, report);
    if (material instanceof THREE.MeshStandardMaterial) {
      const { emissive } = material;
      observeFields(emissive, COLOR_FIELDS, report);
      observeFields(material, LIT_FIELDS, report);
      this.#observed = [color, emissive, material];
    } else {
      observeFields(material, UNLIT_FIELDS, report);
      this.#observed = [color, material];
    }
    this.#version = material.version;
    this.#textures = TEXTURE_SLOTS.flatMap(({ name, value }) => {
      const texture = material instanceof THREE.MeshStandardMaterial ? material[name] : name === "map" && material.map;
      if (!texture) return [];
      const shelf = shelves.shelfFor(texture)!;
      this.values[value] = shelf.acquire(texture);
      return [{ shelf, texture }];
    });
    if (!(material instanceof THREE.MeshPhysicalMaterial)) return;
    this.values[CLEARCOAT] = material.clearcoat;
    this.values[CLEARCOAT_ROUGHNESS] = material.clearcoatRoughness;
  }

  stopObserving(): void {
    if (!this.#isObserving) return;
    this.#isObserving = false;
    for (const target of this.#observed) forgetFields(target);
  }

  dispose(): void {
    this.stopObserving();
    for (const { shelf, texture } of this.#textures) shelf.release(texture);
    this.#tables.dropSurface(this.slot);
  }

  update(): void {
    this.#isQueued = false;
    if (!this.#isObserving) return;
    const { material, values } = this;
    if (this.isStale()) {
      for (const leaf of this.users) leaf.unit.dirty = true;
    }
    material.color.toArray(values, 0);
    if (material instanceof THREE.MeshStandardMaterial) {
      const { emissive, emissiveIntensity } = material;
      values[3] = material.roughness;
      values[4] = emissive.r * emissiveIntensity;
      values[5] = emissive.g * emissiveIntensity;
      values[6] = emissive.b * emissiveIntensity;
      values[7] = material.metalness;
    } else {
      values[3] = material.opacity;
    }
    this.#tables.paint(this.slot, values);
  }

  isStale(): boolean {
    return this.material.version !== this.#version;
  }
}

const instanceMatrix = new THREE.Matrix4();

function toCompile(drawables: readonly THREE.Object3D[]): readonly THREE.Object3D[] {
  return drawables.filter((drawable) => !(drawable instanceof THREE.Light));
}

export class RenderGraph {
  readonly scene = new THREE.Scene();
  readonly #source: THREE.Scene;
  readonly #units = new Map<THREE.Object3D, Unit>();
  readonly #leavingUnits: Unit[] = [];
  readonly #leaves = new Map<THREE.Object3D, BatchedLeaf>();
  readonly #tables = new SceneTables();
  readonly #batches = new Map<string, DrawBatch>();
  readonly #surfaces = new Map<THREE.Material, Surface>();
  readonly #changedSurfaces: Surface[] = [];
  readonly #shelves = new TextureShelves();
  #sourceChanged = true;

  constructor(source: THREE.Scene) {
    this.#source = source;
    this.scene.matrixWorldAutoUpdate = false;
    source.addEventListener("childadded", this.#markSourceChanged);
    source.addEventListener("childremoved", this.#markSourceChanged);
  }

  update(camera: THREE.Camera): void {
    const { scene } = this;
    scene.background = this.#source.background;
    scene.fog = this.#source.fog;
    scene.environment = this.#source.environment;
    scene.environmentIntensity = this.#source.environmentIntensity;
    if (this.#sourceChanged) this.#reconcileUnits();
    const visible = scene.children;
    visible.length = 0;
    for (const surface of this.#changedSurfaces) surface.update();
    this.#changedSurfaces.length = 0;
    for (const unit of this.#units.values()) this.#updateUnit(unit, visible);
    if (this.#leavingUnits.length > 0) this.#releaseLeavingUnits();
    this.#layoutDraws();
    for (const batch of this.#batches.values()) {
      if (batch.prepare(camera)) visible.push(batch);
    }
  }

  pose(root: THREE.Object3D): void {
    if (this.#sourceChanged) this.#reconcileUnits();
    let top = root;
    while (top.parent !== this.#source) top = top.parent!;
    const unit = this.#units.get(top)!;
    if (unit.dirty) this.#rebuildUnit(unit);
    unit.pose(root);
  }

  uploadTextures(uploader: TextureUploader): void {
    this.#shelves.upload(uploader);
  }

  visibleToCompile(): readonly THREE.Object3D[] {
    return toCompile(this.scene.children);
  }

  keepVisible(isCompiled: (drawable: THREE.Object3D) => boolean): void {
    const visible = this.scene.children;
    let kept = 0;
    for (const drawable of visible) {
      if (drawable instanceof THREE.Light || isCompiled(drawable)) visible[kept++] = drawable;
    }
    visible.length = kept;
  }

  firstToCompile(): readonly THREE.Object3D[] {
    return toCompile([...new Set([...this.scene.children, ...this.#batches.values()])]);
  }

  allToCompile(): readonly THREE.Object3D[] {
    if (this.#sourceChanged) this.#reconcileUnits();
    for (const unit of this.#units.values()) if (unit.dirty) this.#rebuildUnit(unit);
    const direct = [...this.#units.values()].flatMap((unit) => unit.direct.map(({ drawable }) => drawable));
    return toCompile([...this.#batches.values(), ...direct]);
  }

  dispose(): void {
    this.#source.removeEventListener("childadded", this.#markSourceChanged);
    this.#source.removeEventListener("childremoved", this.#markSourceChanged);
    for (const unit of this.#units.values()) this.#releaseUnit(unit);
    for (const batch of this.#batches.values()) batch.dispose();
    this.#units.clear();
    this.#batches.clear();
    this.#shelves.dispose();
    this.#tables.dispose();
    this.scene.children.length = 0;
  }

  readonly #markSourceChanged = (): void => {
    this.#sourceChanged = true;
  };

  #layoutDraws(): void {
    let end = 0;
    for (const batch of this.#batches.values()) {
      batch.reserve();
      batch.drawFrom(end);
      end += batch.capacity;
    }
    this.#tables.draws.reserve(end * 2);
  }

  #reconcileUnits(): void {
    this.#sourceChanged = false;
    const present = new Set(this.#source.children);
    for (const [root, unit] of this.#units) {
      if (present.has(root)) continue;
      this.#leavingUnits.push(unit);
      this.#units.delete(root);
    }
    for (const root of present) {
      if (!this.#units.has(root)) this.#units.set(root, new Unit(root));
    }
  }

  #releaseLeavingUnits(): void {
    for (const unit of this.#leavingUnits) this.#releaseUnit(unit);
    this.#leavingUnits.length = 0;
    for (const [key, batch] of this.#batches) {
      if (batch.itemCount > 0) continue;
      batch.dispose();
      this.#batches.delete(key);
    }
  }

  #releaseUnit(unit: Unit): void {
    for (const leaf of unit.batched) {
      if (leaf.unit === unit) this.#releaseLeaf(leaf);
    }
    for (const node of unit.nodes) this.#unwatch(node, unit);
  }

  #watch(node: THREE.Object3D, unit: Unit): void {
    observeNode(node, unit);
    node.addEventListener("childadded", unit.onStructureChange);
    node.addEventListener("childremoved", unit.onStructureChange);
  }

  #unwatch(node: THREE.Object3D, unit: Unit): void {
    forgetNode(node, unit);
    node.removeEventListener("childadded", unit.onStructureChange);
    node.removeEventListener("childremoved", unit.onStructureChange);
  }

  #rebuildUnit(unit: Unit): void {
    const previousNodes = new Set(unit.nodes);
    const previousBatched = new Set(unit.batched);
    const previousDirect = new Map(unit.direct.map((leaf) => [leaf.object, leaf]));
    const drawsItself = unit.root.userData.staticWorld === true;
    unit.dirty = false;
    unit.visibilityChanged = true;
    unit.nodes = [];
    unit.parents = [];
    unit.batched = [];
    unit.direct = [];
    const visit = (node: THREE.Object3D, parent: number): void => {
      const index = unit.nodes.push(node) - 1;
      unit.parents.push(parent);
      if (!previousNodes.delete(node)) this.#watch(node, unit);
      if (node instanceof THREE.DirectionalLight) node.shadow.camera.layers.enable(SHADOW_ONLY_LAYER);
      if (isDrawable(node)) {
        const known = this.#leaves.get(node);
        const keeps = known !== undefined && known.isCurrent && !known.surface?.isStale();
        if (keeps) {
          previousBatched.delete(known);
          known.joinUnit(unit);
        }
        const batched = keeps ? known : node instanceof THREE.Mesh && !drawsItself ? this.#batchLeaf(node, unit) : null;
        if (batched) {
          batched.node = index;
          unit.batched.push(batched);
        }
        if (!batched?.visible) {
          const castsShadow = node.castShadow && !batched;
          const direct = previousDirect.get(node);
          const leaf =
            direct?.castsShadow === castsShadow && isCurrentDirect(direct) ? direct : describeDirect(node, castsShadow);
          leaf.node = index;
          unit.direct.push(leaf);
        }
      }
      for (const child of node.children) visit(child, index);
    };
    visit(unit.root, -1);
    for (const leaf of previousBatched) {
      if (leaf.unit === unit) this.#releaseLeaf(leaf);
    }
    for (const leaf of unit.batched) observeMotion(leaf.mesh, leaf);
    for (const node of previousNodes) this.#unwatch(node, unit);
    unit.forgetSpans();
    unit.leafAt = unit.nodes.map(() => null);
    for (const leaf of unit.batched) unit.leafAt[leaf.node] = leaf;
    unit.instanced = unit.batched.filter((leaf) => leaf.instances !== null);
    unit.shown = new Uint8Array(unit.nodes.length);
  }

  #batchLeaf(mesh: THREE.Mesh, unit: Unit): BatchedLeaf | null {
    const recipe = describeBatch(mesh, this.#shelves);
    const shadow = describeShadow(mesh);
    if (!recipe && !shadow) return null;
    const surface = recipe?.surface ? this.#surfaceOf(recipe.surface) : null;
    const leaf = new BatchedLeaf(
      unit,
      mesh,
      surface,
      this.#tables,
      recipe && this.#batchFor(recipe),
      shadow && this.#batchFor(shadow),
    );
    this.#leaves.set(mesh, leaf);
    surface?.users.add(leaf);
    return leaf;
  }

  #surfaceOf(material: SurfaceMaterial): Surface {
    let surface = this.#surfaces.get(material);
    if (!surface || surface.isStale()) {
      surface?.stopObserving();
      surface = new Surface(material, this.#tables, this.#shelves, this.#changedSurfaces);
      surface.update();
      this.#surfaces.set(material, surface);
    }
    return surface;
  }

  #batchFor(recipe: BatchRecipe): DrawBatch {
    let batch = this.#batches.get(recipe.key);
    if (!batch) {
      batch = new DrawBatch(recipe, this.#tables);
      this.#batches.set(recipe.key, batch);
    }
    return batch;
  }

  #releaseLeaf(leaf: BatchedLeaf): void {
    leaf.release();
    if (this.#leaves.get(leaf.mesh) === leaf) this.#leaves.delete(leaf.mesh);
    const { surface } = leaf;
    if (!surface) return;
    surface.users.delete(leaf);
    if (surface.users.size > 0) return;
    surface.dispose();
    if (this.#surfaces.get(surface.material) === surface) this.#surfaces.delete(surface.material);
  }

  #updateUnit(unit: Unit, visible: THREE.Object3D[]): void {
    if (unit.dirty) this.#rebuildUnit(unit);
    unit.refreshShown();
    for (const leaf of unit.moved) {
      if (leaf.moved) leaf.place();
    }
    unit.moved.length = 0;
    for (const leaf of unit.instanced) {
      if (leaf.shown === 1 && leaf.instances!.version !== leaf.instances!.mesh.instanceMatrix.version) leaf.place();
    }
    for (const leaf of unit.direct) {
      if (unit.shown[leaf.node] === 0) continue;
      if (!isCurrentDirect(leaf)) unit.dirty = true;
      visible.push(leaf.drawable);
    }
  }
}
