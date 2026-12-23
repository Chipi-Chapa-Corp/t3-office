import * as THREE from "three";
import { describeBatch, SURFACE_VALUES } from "./batchMaterial.ts";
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

interface InstancePlacement {
  readonly mesh: THREE.InstancedMesh;
  readonly count: number;
  version: number;
}

class BatchedLeaf implements MotionListener {
  readonly slots: readonly number[];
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
    readonly batch: DrawBatch,
  ) {
    this.geometry = mesh.geometry;
    this.material = mesh.material as THREE.Material;
    this.castShadow = mesh.castShadow;
    this.receiveShadow = mesh.receiveShadow;
    this.instances =
      mesh instanceof THREE.InstancedMesh ? { mesh, count: mesh.count, version: mesh.instanceMatrix.version } : null;
    this.slots = Array.from({ length: this.instances?.count ?? 1 }, () =>
      batch.insert(mesh.geometry, mesh.castShadow, mesh.receiveShadow),
    );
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
    for (const slot of this.slots) this.batch.show(slot, shown);
    if (shown === 1) this.place();
  }

  place(): void {
    this.moved = false;
    const { mesh, batch, slots, instances } = this;
    if (instances === null) {
      batch.place(slots[0]!, mesh.matrixWorld.elements);
      return;
    }
    instances.version = instances.mesh.instanceMatrix.version;
    for (let i = 0; i < slots.length; i += 1) {
      instances.mesh.getMatrixAt(i, instanceMatrix);
      batch.place(slots[i]!, instanceMatrix.premultiply(mesh.matrixWorld).elements);
    }
  }

  release(): void {
    this.moved = false;
    forgetMotion(this.mesh);
    for (const slot of this.slots) this.batch.drop(slot);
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

class Surface {
  readonly values = new Float32Array(SURFACE_VALUES).fill(Number.NaN);
  readonly users = new Set<BatchedLeaf>();
  readonly #version: number;

  constructor(readonly material: THREE.MeshStandardMaterial) {
    this.#version = material.version;
  }

  update(): void {
    const { material, values } = this;
    if (material.version !== this.#version) {
      for (const leaf of this.users) leaf.unit.dirty = true;
    }
    const { color, emissive, emissiveIntensity, roughness, metalness } = material;
    const red = Math.fround(emissive.r * emissiveIntensity);
    const green = Math.fround(emissive.g * emissiveIntensity);
    const blue = Math.fround(emissive.b * emissiveIntensity);
    if (
      values[0] === Math.fround(color.r) &&
      values[1] === Math.fround(color.g) &&
      values[2] === Math.fround(color.b) &&
      values[3] === Math.fround(roughness) &&
      values[4] === red &&
      values[5] === green &&
      values[6] === blue &&
      values[7] === Math.fround(metalness)
    ) {
      return;
    }
    values.set([color.r, color.g, color.b, roughness, red, green, blue, metalness]);
    for (const leaf of this.users) this.paint(leaf);
  }

  paint(leaf: BatchedLeaf): void {
    for (const slot of leaf.slots) leaf.batch.paint(slot, this.values);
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
    for (const surface of this.#surfaces.values()) surface.update();
    for (const unit of this.#units.values()) this.#updateUnit(unit, visible);
    for (const batch of this.#batches.values()) {
      if (batch.prepare(camera)) visible.push(batch);
    }
  }

  dispose(): void {
    this.#source.removeEventListener("childadded", this.#markSourceChanged);
    this.#source.removeEventListener("childremoved", this.#markSourceChanged);
    for (const unit of this.#units.values()) this.#releaseUnit(unit);
    for (const batch of this.#batches.values()) batch.dispose();
    this.#units.clear();
    this.#batches.clear();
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
        const keeps = known !== undefined && known.isCurrent && !this.#surfaces.get(known.material)?.isStale();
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
    const recipe = describeBatch(mesh);
    if (!recipe) return null;
    let batch = this.#batches.get(recipe.key);
    if (!batch) {
      batch = new DrawBatch(recipe);
      this.#batches.set(recipe.key, batch);
    }
    const leaf = new BatchedLeaf(unit, mesh, batch);
    if (leaf.material instanceof THREE.MeshStandardMaterial) {
      let surface = this.#surfaces.get(leaf.material);
      if (!surface || surface.isStale()) {
        surface = new Surface(leaf.material);
        this.#surfaces.set(leaf.material, surface);
      }
      surface.users.add(leaf);
      surface.update();
      surface.paint(leaf);
    }
    return leaf;
  }

  #releaseLeaf(leaf: BatchedLeaf): void {
    leaf.release();
    const surface = this.#surfaces.get(leaf.material);
    if (!surface) return;
    surface.users.delete(leaf);
    if (surface.users.size === 0) this.#surfaces.delete(leaf.material);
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
