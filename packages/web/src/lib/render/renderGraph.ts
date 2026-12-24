import * as THREE from "three";
import {
  describeBatch,
  describeShadow,
  SURFACE_TEXELS,
  TEXTURE_SLOTS,
  type BatchRecipe,
  type SurfaceMaterial,
} from "./batchMaterial.ts";
import { describeDirect, isCurrentDirect, isDrawable, type DirectLeaf } from "./directLeaf.ts";
import { DrawBatch, SHADOW_ONLY_LAYER } from "./drawBatch.ts";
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
import { TextureShelves, type TextureShelf, type TextureUploader } from "./textureShelf.ts";

interface InstancePlacement {
  readonly mesh: THREE.InstancedMesh;
  readonly count: number;
  version: number;
}

interface Placement {
  readonly batch: DrawBatch;
  readonly slots: readonly number[];
}

class BatchedLeaf implements MotionListener {
  readonly visible: Placement | null;
  readonly placements: readonly Placement[];
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
  readonly instances: InstancePlacement | null;
  node = 0;
  shown = 0;
  moved = false;

  constructor(
    private owner: Unit,
    readonly mesh: THREE.Mesh,
    readonly surface: Surface | null,
    batch: DrawBatch | null,
    shadowBatch: DrawBatch | null,
  ) {
    this.geometry = mesh.geometry;
    this.material = mesh.material as THREE.Material;
    this.castShadow = mesh.castShadow;
    this.receiveShadow = mesh.receiveShadow;
    this.instances =
      mesh instanceof THREE.InstancedMesh ? { mesh, count: mesh.count, version: mesh.instanceMatrix.version } : null;
    const placeIn = (target: DrawBatch): Placement => ({
      batch: target,
      slots: Array.from({ length: mesh instanceof THREE.InstancedMesh ? mesh.count : 1 }, () =>
        target.insert(mesh.geometry, mesh.receiveShadow),
      ),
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
    for (const { batch, slots } of this.placements) {
      for (const slot of slots) batch.show(slot, shown);
    }
    if (shown === 1) this.place();
  }

  place(): void {
    this.moved = false;
    const { mesh, placements, instances } = this;
    if (instances === null) {
      for (const { batch, slots } of placements) batch.place(slots[0]!, mesh.matrixWorld.elements);
      return;
    }
    instances.version = instances.mesh.instanceMatrix.version;
    for (let i = 0; i < instances.count; i += 1) {
      instances.mesh.getMatrixAt(i, instanceMatrix);
      instanceMatrix.premultiply(mesh.matrixWorld);
      for (const { batch, slots } of placements) batch.place(slots[i]!, instanceMatrix.elements);
    }
  }

  release(): void {
    this.moved = false;
    forgetMotion(this.mesh, this);
    for (const { batch, slots } of this.placements) {
      for (const slot of slots) batch.drop(slot);
    }
  }
}

class Unit implements NodeListener {
  dirty = true;
  visibilityChanged = true;
  nodes: THREE.Object3D[] = [];
  parents: number[] = [];
  shown = new Uint8Array(0);
  batched: BatchedLeaf[] = [];
  instanced: BatchedLeaf[] = [];
  direct: DirectLeaf[] = [];
  readonly moved: BatchedLeaf[] = [];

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
}

const CLEARCOAT = 10;
const CLEARCOAT_ROUGHNESS = 11;
const COLOR_FIELDS = ["r", "g", "b"] as const;
const LIT_FIELDS = ["version", "emissiveIntensity", "roughness", "metalness"] as const;
const UNLIT_FIELDS = ["version", "opacity"] as const;

class Surface {
  readonly values = new Float32Array(SURFACE_TEXELS * 4).fill(Number.NaN);
  readonly users = new Set<BatchedLeaf>();
  readonly #version: number;
  readonly #textures: readonly { readonly shelf: TextureShelf; readonly texture: THREE.Texture }[];
  readonly #observed: readonly object[];
  #isQueued = false;
  #isObserving = true;

  constructor(
    readonly material: SurfaceMaterial,
    shelves: TextureShelves,
    changed: Surface[],
  ) {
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
  }

  update(): void {
    this.#isQueued = false;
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
    for (const leaf of this.users) this.paint(leaf);
  }

  paint(leaf: BatchedLeaf): void {
    const { batch, slots } = leaf.visible!;
    for (const slot of slots) batch.paint(slot, this.values);
  }

  isStale(): boolean {
    return this.material.version !== this.#version;
  }
}

const instanceMatrix = new THREE.Matrix4();

const ownShadows = new WeakMap<THREE.Object3D, THREE.Object3D>();

function compiledForms(drawable: THREE.Object3D): readonly THREE.Object3D[] {
  if (drawable instanceof DrawBatch) return [drawable.compiledAs];
  if (!(drawable instanceof THREE.Mesh) || !drawable.customDepthMaterial) return [drawable];
  const shadow = ownShadows.get(drawable) ?? Object.create(drawable, { material: { value: drawable.customDepthMaterial } });
  ownShadows.set(drawable, shadow);
  return [drawable, shadow];
}

function toCompile(drawables: readonly THREE.Object3D[]): readonly THREE.Object3D[] {
  return drawables.filter((drawable) => !(drawable instanceof THREE.Light)).flatMap(compiledForms);
}

export class RenderGraph {
  readonly scene = new THREE.Scene();
  readonly #source: THREE.Scene;
  readonly #units = new Map<THREE.Object3D, Unit>();
  readonly #leavingUnits: Unit[] = [];
  readonly #leaves = new Map<THREE.Object3D, BatchedLeaf>();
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
    for (const batch of this.#batches.values()) {
      if (batch.prepare(camera)) visible.push(batch);
    }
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
      if (drawable instanceof THREE.Light || compiledForms(drawable).every(isCompiled)) visible[kept++] = drawable;
    }
    visible.length = kept;
  }

  firstToCompile(): readonly THREE.Object3D[] {
    return toCompile([...new Set([...this.scene.children, ...this.#batches.values()])]);
  }

  allToCompile(): readonly THREE.Object3D[] {
    const direct = [...this.#units.values()].flatMap((unit) => unit.direct.flatMap((leaf) => leaf.drawables));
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
    this.scene.children.length = 0;
  }

  readonly #markSourceChanged = (): void => {
    this.#sourceChanged = true;
  };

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
      if (batch.instanceCount > 0) continue;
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
      recipe && this.#batchFor(recipe),
      shadow && this.#batchFor(shadow),
    );
    this.#leaves.set(mesh, leaf);
    surface?.users.add(leaf);
    surface?.paint(leaf);
    return leaf;
  }

  #surfaceOf(material: SurfaceMaterial): Surface {
    let surface = this.#surfaces.get(material);
    if (!surface || surface.isStale()) {
      surface?.stopObserving();
      surface = new Surface(material, this.#shelves, this.#changedSurfaces);
      surface.update();
      this.#surfaces.set(material, surface);
    }
    return surface;
  }

  #batchFor(recipe: BatchRecipe): DrawBatch {
    let batch = this.#batches.get(recipe.key);
    if (!batch) {
      batch = new DrawBatch(recipe);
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
    if (unit.visibilityChanged) {
      unit.visibilityChanged = false;
      const { nodes, parents, shown } = unit;
      for (let i = 0; i < nodes.length; i += 1) {
        const parent = parents[i]!;
        shown[i] = nodes[i]!.visible && (parent < 0 || shown[parent] === 1) ? 1 : 0;
      }
      for (const leaf of unit.batched) leaf.show(shown[leaf.node]!);
    }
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
      for (const drawable of leaf.drawables) visible.push(drawable);
    }
  }
}
