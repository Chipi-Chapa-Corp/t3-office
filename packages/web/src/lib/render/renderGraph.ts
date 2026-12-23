import * as THREE from "three";
import { describeBatch, SURFACE_VALUES } from "./batchMaterial.ts";
import { DrawBatch, SHADOW_ONLY_LAYER } from "./drawBatch.ts";

interface BatchedLeaf {
  readonly mesh: THREE.Mesh;
  readonly batch: DrawBatch;
  readonly slots: readonly number[];
  readonly instances: InstancePlacement | null;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
  readonly materialVersion: number;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
}

interface InstancePlacement {
  readonly mesh: THREE.InstancedMesh;
  readonly count: number;
  readonly origin: THREE.Matrix4;
  version: number;
}

interface DirectLeaf {
  readonly mesh: THREE.Object3D;
  readonly material: THREE.Material | THREE.Material[] | null;
  readonly drawables: readonly THREE.Object3D[];
}

interface Unit {
  readonly root: THREE.Object3D;
  readonly markDirty: () => void;
  dirty: boolean;
  nodes: THREE.Object3D[];
  parents: Int32Array;
  shown: Uint8Array;
  batched: BatchedLeaf[];
  batchedNodes: Int32Array;
  direct: DirectLeaf[];
  directNodes: Int32Array;
}

interface Surface {
  readonly material: THREE.MeshStandardMaterial;
  readonly values: Float32Array;
  readonly users: Set<BatchedLeaf>;
}

const instanceMatrix = new THREE.Matrix4();
const NO_CHILDREN: readonly THREE.Object3D[] = [];

function isDrawable(object: THREE.Object3D): boolean {
  return (
    object instanceof THREE.Mesh ||
    object instanceof THREE.Line ||
    object instanceof THREE.Points ||
    object instanceof THREE.Sprite ||
    object instanceof THREE.Light
  );
}

function materialOf(object: THREE.Object3D): THREE.Material | THREE.Material[] | null {
  return object instanceof THREE.Mesh ? (object.material as THREE.Material | THREE.Material[]) : null;
}

function isCurrentDirect({ mesh, material, drawables }: DirectLeaf): boolean {
  return materialOf(mesh) === material && drawables.length === (needsTwoPasses(material) ? 2 : 1);
}

function needsTwoPasses(material: THREE.Material | THREE.Material[] | null): material is THREE.Material {
  return (
    material !== null &&
    !Array.isArray(material) &&
    material.transparent &&
    material.side === THREE.DoubleSide &&
    !material.forceSinglePass
  );
}

function describeDirect(mesh: THREE.Object3D): DirectLeaf {
  const children = { value: NO_CHILDREN };
  const material = materialOf(mesh);
  if (needsTwoPasses(material)) {
    const drawables = [THREE.BackSide, THREE.FrontSide].map((side) => {
      const oneSided = Object.create(material, { side: { value: side } }) as THREE.Material;
      return Object.create(mesh, { children, material: { value: oneSided } }) as THREE.Object3D;
    });
    return { mesh, material, drawables };
  }
  const drawable = mesh.children.length === 0 ? mesh : (Object.create(mesh, { children }) as THREE.Object3D);
  return { mesh, material, drawables: [drawable] };
}

export class RenderGraph {
  readonly scene = new THREE.Scene();
  readonly #source: THREE.Scene;
  readonly #units = new Map<THREE.Object3D, Unit>();
  readonly #batches = new Map<string, DrawBatch>();
  readonly #surfaces = new Map<THREE.MeshStandardMaterial, Surface>();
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
    for (const unit of this.#units.values()) this.#updateUnit(unit, visible);
    for (const surface of this.#surfaces.values()) this.#updateSurface(surface);
    for (const batch of this.#batches.values()) {
      if (batch.prepare(camera)) visible.push(batch);
    }
  }

  dispose(): void {
    this.#source.removeEventListener("childadded", this.#markSourceChanged);
    this.#source.removeEventListener("childremoved", this.#markSourceChanged);
    for (const unit of this.#units.values()) this.#unwatch(unit.root, unit);
    for (const batch of this.#batches.values()) batch.dispose();
    this.#units.clear();
    this.#batches.clear();
    this.#surfaces.clear();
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
      for (const leaf of unit.batched) this.#releaseLeaf(leaf);
      this.#unwatch(root, unit);
      this.#units.delete(root);
    }
    for (const root of present) {
      if (this.#units.has(root)) continue;
      const unit: Unit = {
        root,
        markDirty: () => {
          unit.dirty = true;
        },
        dirty: true,
        nodes: [],
        parents: new Int32Array(0),
        shown: new Uint8Array(0),
        batched: [],
        batchedNodes: new Int32Array(0),
        direct: [],
        directNodes: new Int32Array(0),
      };
      this.#units.set(root, unit);
    }
    for (const [key, batch] of this.#batches) {
      if (batch.instanceCount > 0) continue;
      batch.dispose();
      this.#batches.delete(key);
    }
  }

  #unwatch(root: THREE.Object3D, unit: Unit): void {
    root.traverse((node) => {
      node.removeEventListener("childadded", unit.markDirty);
      node.removeEventListener("childremoved", unit.markDirty);
    });
  }

  #rebuildUnit(unit: Unit): void {
    unit.dirty = false;
    const previous = new Map(unit.batched.map((leaf) => [leaf.mesh, leaf]));
    const previousDirect = new Map(unit.direct.map((leaf) => [leaf.mesh, leaf]));
    const nodes: THREE.Object3D[] = [];
    const parents: number[] = [];
    const batched: BatchedLeaf[] = [];
    const batchedNodes: number[] = [];
    const direct: DirectLeaf[] = [];
    const directNodes: number[] = [];
    const drawsItself = unit.root.userData.staticWorld === true;
    const visit = (node: THREE.Object3D, parent: number): void => {
      const index = nodes.push(node) - 1;
      parents.push(parent);
      node.addEventListener("childadded", unit.markDirty);
      node.addEventListener("childremoved", unit.markDirty);
      if (node instanceof THREE.DirectionalLight) node.shadow.camera.layers.enable(SHADOW_ONLY_LAYER);
      if (isDrawable(node)) {
        const leaf = node instanceof THREE.Mesh && !drawsItself ? this.#batchLeaf(node, previous) : null;
        if (leaf) {
          batched.push(leaf);
          batchedNodes.push(index);
        } else {
          const known = previousDirect.get(node);
          direct.push(known && isCurrentDirect(known) ? known : describeDirect(node));
          directNodes.push(index);
        }
      }
      for (const child of node.children) visit(child, index);
    };
    visit(unit.root, -1);
    for (const leaf of previous.values()) this.#releaseLeaf(leaf);
    unit.nodes = nodes;
    unit.parents = Int32Array.from(parents);
    unit.shown = new Uint8Array(nodes.length);
    unit.batched = batched;
    unit.batchedNodes = Int32Array.from(batchedNodes);
    unit.direct = direct;
    unit.directNodes = Int32Array.from(directNodes);
  }

  #batchLeaf(mesh: THREE.Mesh, previous: Map<THREE.Mesh, BatchedLeaf>): BatchedLeaf | null {
    const known = previous.get(mesh);
    if (known && isCurrent(known)) {
      previous.delete(mesh);
      return known;
    }
    const recipe = describeBatch(mesh);
    if (!recipe) return null;
    let batch = this.#batches.get(recipe.key);
    if (!batch) {
      batch = new DrawBatch(recipe);
      this.#batches.set(recipe.key, batch);
    }
    const owner = batch;
    const material = mesh.material as THREE.Material;
    const instances =
      mesh instanceof THREE.InstancedMesh
        ? { mesh, count: mesh.count, origin: new THREE.Matrix4(), version: -1 }
        : null;
    const leaf: BatchedLeaf = {
      mesh,
      batch,
      slots: Array.from({ length: instances?.count ?? 1 }, () => owner.insert(mesh.geometry, mesh.castShadow, mesh.receiveShadow)),
      instances,
      geometry: mesh.geometry,
      material,
      materialVersion: material.version,
      castShadow: mesh.castShadow,
      receiveShadow: mesh.receiveShadow,
    };
    if (material instanceof THREE.MeshStandardMaterial) {
      let surface = this.#surfaces.get(material);
      if (!surface) {
        surface = { material, values: new Float32Array(SURFACE_VALUES).fill(Number.NaN), users: new Set() };
        this.#surfaces.set(material, surface);
      }
      surface.users.add(leaf);
      for (const slot of leaf.slots) batch.paint(slot, surface.values);
    }
    return leaf;
  }

  #releaseLeaf(leaf: BatchedLeaf): void {
    for (const slot of leaf.slots) leaf.batch.drop(slot);
    if (!(leaf.material instanceof THREE.MeshStandardMaterial)) return;
    const surface = this.#surfaces.get(leaf.material)!;
    surface.users.delete(leaf);
    if (surface.users.size === 0) this.#surfaces.delete(leaf.material);
  }

  #updateUnit(unit: Unit, visible: THREE.Object3D[]): void {
    if (unit.dirty) this.#rebuildUnit(unit);
    const { nodes, parents, shown, batched, batchedNodes, direct, directNodes } = unit;
    for (let i = 0; i < nodes.length; i += 1) {
      const parent = parents[i]!;
      shown[i] = nodes[i]!.visible && (parent < 0 || shown[parent] === 1) ? 1 : 0;
    }
    for (let i = 0; i < batched.length; i += 1) {
      const leaf = batched[i]!;
      if (!isCurrent(leaf)) {
        unit.dirty = true;
        this.#updateUnit(unit, visible);
        return;
      }
      const isShown = shown[batchedNodes[i]!]!;
      for (let k = 0; k < leaf.slots.length; k += 1) leaf.batch.show(leaf.slots[k]!, isShown);
      if (isShown === 0) continue;
      if (leaf.instances) placeInstances(leaf, leaf.instances);
      else leaf.batch.place(leaf.slots[0]!, leaf.mesh.matrixWorld.elements);
    }
    for (let i = 0; i < direct.length; i += 1) {
      if (shown[directNodes[i]!] === 0) continue;
      const leaf = direct[i]!;
      if (!isCurrentDirect(leaf)) unit.dirty = true;
      for (const drawable of leaf.drawables) visible.push(drawable);
    }
  }

  #updateSurface({ material, values, users }: Surface): void {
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
    values[0] = color.r;
    values[1] = color.g;
    values[2] = color.b;
    values[3] = roughness;
    values[4] = red;
    values[5] = green;
    values[6] = blue;
    values[7] = metalness;
    for (const { batch, slots } of users) {
      for (const slot of slots) batch.paint(slot, values);
    }
  }
}

function placeInstances({ batch, slots }: BatchedLeaf, instances: InstancePlacement): void {
  const { mesh, origin } = instances;
  if (instances.version === mesh.instanceMatrix.version && origin.equals(mesh.matrixWorld)) return;
  instances.version = mesh.instanceMatrix.version;
  origin.copy(mesh.matrixWorld);
  for (let i = 0; i < slots.length; i += 1) {
    mesh.getMatrixAt(i, instanceMatrix);
    batch.place(slots[i]!, instanceMatrix.premultiply(origin).elements);
  }
}

function isCurrent(leaf: BatchedLeaf): boolean {
  const { mesh } = leaf;
  return (
    mesh.geometry === leaf.geometry &&
    mesh.material === leaf.material &&
    leaf.material.version === leaf.materialVersion &&
    mesh.castShadow === leaf.castShadow &&
    mesh.receiveShadow === leaf.receiveShadow &&
    (leaf.instances === null || leaf.instances.mesh.count === leaf.instances.count)
  );
}
