import * as THREE from "three";

export interface NodeListener {
  onVisibilityChange(): void;
  onAppearanceChange(): void;
}

export interface MotionListener {
  onMove(): void;
}

const APPEARANCE = ["material", "geometry", "castShadow", "receiveShadow"] as const;
const OBSERVATION = Symbol("observation");

interface Observation {
  readonly listener: NodeListener;
  readonly values: Record<string, unknown>;
}

type ObservedNode = THREE.Object3D & { [OBSERVATION]: Observation };

function reportingAccessor(property: string, report: (listener: NodeListener) => void): PropertyDescriptor {
  return {
    configurable: true,
    enumerable: true,
    get(this: ObservedNode) {
      return this[OBSERVATION].values[property];
    },
    set(this: ObservedNode, next: unknown) {
      const { values, listener } = this[OBSERVATION];
      if (values[property] === next) return;
      values[property] = next;
      report(listener);
    },
  };
}

const VISIBILITY = reportingAccessor("visible", (listener) => listener.onVisibilityChange());
const APPEARANCE_ACCESSORS = APPEARANCE.map(
  (property) => [property, reportingAccessor(property, (listener) => listener.onAppearanceChange())] as const,
);

export function observeNode(node: THREE.Object3D, listener: NodeListener): void {
  if (OBSERVATION in node) return;
  const isMesh = node instanceof THREE.Mesh;
  const values: Record<string, unknown> = isMesh
    ? {
        visible: node.visible,
        material: node.material,
        geometry: node.geometry,
        castShadow: node.castShadow,
        receiveShadow: node.receiveShadow,
      }
    : { visible: node.visible };
  Object.defineProperty(node, OBSERVATION, { value: { listener, values }, configurable: true });
  Object.defineProperty(node, "visible", VISIBILITY);
  if (!isMesh) return;
  for (const [property, accessor] of APPEARANCE_ACCESSORS) Object.defineProperty(node, property, accessor);
}

export function forgetNode(node: THREE.Object3D): void {
  if (!(OBSERVATION in node)) return;
  const { values } = (node as ObservedNode)[OBSERVATION];
  for (const [property, value] of Object.entries(values)) {
    Object.defineProperty(node, property, { value, configurable: true, enumerable: true, writable: true });
  }
  delete (node as Partial<ObservedNode>)[OBSERVATION];
}

const MOTION = Symbol("motion");

type MovingMesh = THREE.Mesh & { [MOTION]: MotionListener };

function reportingUpdate(this: MovingMesh, force?: boolean): void {
  const moves = force === true || this.matrixAutoUpdate || this.matrixWorldNeedsUpdate;
  THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
  if (moves) this[MOTION].onMove();
}

export function observeMotion(mesh: THREE.Mesh, listener: MotionListener): void {
  Object.assign(mesh, { [MOTION]: listener, updateMatrixWorld: reportingUpdate });
}

export function forgetMotion(mesh: THREE.Mesh): void {
  const moving = mesh as Partial<MovingMesh>;
  delete moving[MOTION];
  delete moving.updateMatrixWorld;
}

export function updateShownMatrices(node: THREE.Object3D): void {
  if (!node.visible) return;
  if (node.matrixAutoUpdate) node.updateMatrix();
  node.matrixWorld.multiplyMatrices(node.parent!.matrixWorld, node.matrix);
  node.matrixWorldNeedsUpdate = false;
  (node as Partial<MovingMesh>)[MOTION]?.onMove();
  for (const child of node.children) updateShownMatrices(child);
}
