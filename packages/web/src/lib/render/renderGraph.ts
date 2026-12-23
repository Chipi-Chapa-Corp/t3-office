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
  forgetMotion,
  forgetNode,
  observeMotion,
  observeNode,
  type MotionListener,
  type NodeListener,
} from "./nodeObserver.ts";
import { TextureShelves, type TextureShelf } from "./textureShelf.ts";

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
  readonly visible: Placement;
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
    readonly unit: Unit,
    readonly mesh: THREE.Mesh,
    readonly surface: Surface | null,
    batch: DrawBatch,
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
    this.visible = placeIn(batch);
    this.placements = shadowBatch ? [this.visible, placeIn(shadowBatch)] : [this.visible];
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
    this.unit.moved.push(this);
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
    forgetMotion(this.mesh);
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
const DARK = new THREE.Color(0);

class Surface {
  readonly values = new Float32Array(SURFACE_TEXELS * 4).fill(Number.NaN);
  readonly users = new Set<BatchedLeaf>();
  readonly #version: number;

  readonly #textures: readonly { readonly shelf: TextureShelf; readonly texture: THREE.Texture }[] = [];

  constructor(
    readonly material: SurfaceMaterial,
    shelves: TextureShelves,
  ) {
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

  dispose(): void {
    for (const { shelf, texture } of this.#textures) shelf.release(texture);
  }

  update(): void {
    const { material, values } = this;
    if (material.version !== this.#version) {
      for (const leaf of this.users) leaf.unit.dirty = true;
    }
    const { color } = material;
    const lit = material instanceof THREE.MeshStandardMaterial ? material : null;
    const emissive = lit ? lit.emissive : DARK;
    const emissiveIntensity = lit ? lit.emissiveIntensity : 0;
    const roughnessOrOpacity = lit ? lit.roughness : material.opacity;
    const metalness = lit ? lit.metalness : 0;
    const red = Math.fround(emissive.r * emissiveIntensity);
    const green = Math.fround(emissive.g * emissiveIntensity);
    const blue = Math.fround(emissive.b * emissiveIntensity);
    if (
      values[0] === Math.fround(color.r) &&
      values[1] === Math.fround(color.g) &&
      values[2] === Math.fround(color.b) &&
      values[3] === Math.fround(roughnessOrOpacity) &&
      values[4] === red &&
      values[5] === green &&
      values[6] === blue &&
      values[7] === Math.fround(metalness)
    ) {
      return;
    }
    values[0] = color.r;
    values[1] = color.g;
    values[2] = color.b;
    values[3] = roughnessOrOpacity;
    values[4] = red;
    values[5] = green;
    values[6] = blue;
    values[7] = metalness;
    for (const leaf of this.users) this.paint(leaf);
  }

  paint(leaf: BatchedLeaf): void {
    for (const slot of leaf.visible.slots) leaf.visible.batch.paint(slot, this.values);
  }

  isStale(): boolean {
    return this.material.version !== this.#version;
  }
}

const instanceMatrix = new THREE.Matrix4();

export class RenderGraph {
  readonly scene = new THREE.Scene();
  readonly #source: THREE.Scene;
  readonly #units = new Map<THREE.Object3D, Unit>();
  readonly #batches = new Map<string, DrawBatch>();
  readonly #surfaces = new Map<THREE.Material, Surface>();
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
    this.#shelves.update();
    for (const surface of this.#surfaces.values()) surface.update();
    for (const unit of this.#units.values()) this.#updateUnit(unit, visible);
    for (const batch of this.#batches.values()) {
      if (batch.prepare(camera)) visible.push(batch);
    }
  }

  collectDrawables(): THREE.Object3D {
    const drawables = new THREE.Object3D();
    drawables.children = [...this.#batches.values()].filter((batch) => !batch.castShadow);
    for (const unit of this.#units.values()) {
      for (const leaf of unit.direct) {
        if (!(leaf.object instanceof THREE.Light)) drawables.children.push(...leaf.drawables);
      }
    }
    return drawables;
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
      this.#releaseUnit(unit);
      this.#units.delete(root);
    }
    for (const root of present) {
      if (!this.#units.has(root)) this.#units.set(root, new Unit(root));
    }
    for (const [key, batch] of this.#batches) {
      if (batch.instanceCount > 0) continue;
      batch.dispose();
      this.#batches.delete(key);
    }
  }

  #releaseUnit(unit: Unit): void {
    for (const leaf of unit.batched) this.#releaseLeaf(leaf);
    for (const node of unit.nodes) this.#unwatch(node, unit);
  }

  #watch(node: THREE.Object3D, unit: Unit): void {
    observeNode(node, unit);
    node.addEventListener("childadded", unit.onStructureChange);
    node.addEventListener("childremoved", unit.onStructureChange);
  }

  #unwatch(node: THREE.Object3D, unit: Unit): void {
    forgetNode(node);
    node.removeEventListener("childadded", unit.onStructureChange);
    node.removeEventListener("childremoved", unit.onStructureChange);
  }

  #rebuildUnit(unit: Unit): void {
    const previousNodes = new Set(unit.nodes);
    const previousBatched = new Map(unit.batched.map((leaf) => [leaf.mesh as THREE.Object3D, leaf]));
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
        const known = previousBatched.get(node);
        const keeps = known !== undefined && known.isCurrent && !known.surface?.isStale();
        if (keeps) previousBatched.delete(node);
        const batched = keeps ? known : node instanceof THREE.Mesh && !drawsItself ? this.#batchLeaf(node, unit) : null;
        if (batched) {
          batched.node = index;
          unit.batched.push(batched);
        } else {
          const direct = previousDirect.get(node);
          const leaf = direct && isCurrentDirect(direct) ? direct : describeDirect(node);
          leaf.node = index;
          unit.direct.push(leaf);
        }
      }
      for (const child of node.children) visit(child, index);
    };
    visit(unit.root, -1);
    for (const leaf of previousBatched.values()) this.#releaseLeaf(leaf);
    for (const leaf of unit.batched) observeMotion(leaf.mesh, leaf);
    for (const node of previousNodes) this.#unwatch(node, unit);
    unit.instanced = unit.batched.filter((leaf) => leaf.instances !== null);
    unit.shown = new Uint8Array(unit.nodes.length);
  }

  #batchLeaf(mesh: THREE.Mesh, unit: Unit): BatchedLeaf | null {
    const recipe = describeBatch(mesh, this.#shelves);
    if (!recipe) return null;
    const surface = recipe.surface && this.#surfaceOf(recipe.surface);
    const shadowBatch = mesh.castShadow ? this.#batchFor(describeShadow(mesh.material as THREE.Material)) : null;
    const leaf = new BatchedLeaf(unit, mesh, surface, this.#batchFor(recipe), shadowBatch);
    surface?.users.add(leaf);
    surface?.paint(leaf);
    return leaf;
  }

  #surfaceOf(material: SurfaceMaterial): Surface {
    let surface = this.#surfaces.get(material);
    if (!surface || surface.isStale()) {
      surface = new Surface(material, this.#shelves);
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
