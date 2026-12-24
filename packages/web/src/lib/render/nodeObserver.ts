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
  listener: NodeListener;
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
  if (OBSERVATION in node) {
    (node as ObservedNode)[OBSERVATION].listener = listener;
    return;
  }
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

export function forgetNode(node: THREE.Object3D, listener: NodeListener): void {
  const { values, listener: current } = (node as ObservedNode)[OBSERVATION];
  if (current !== listener) return;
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

export function forgetMotion(mesh: THREE.Mesh, listener: MotionListener): void {
  const moving = mesh as Partial<MovingMesh>;
  if (moving[MOTION] !== listener) return;
  delete moving[MOTION];
  delete moving.updateMatrixWorld;
}

const FIELDS = Symbol("fields");

type FieldValues = Record<PropertyKey, unknown>;
type Fielded = { [FIELDS]: { readonly values: FieldValues; readonly report: () => void } };

const fieldAccessors = new Map<string, PropertyDescriptor>();

function fieldAccessor(field: string): PropertyDescriptor {
  let accessor = fieldAccessors.get(field);
  if (!accessor) {
    accessor = {
      configurable: true,
      enumerable: true,
      get(this: Fielded) {
        return this[FIELDS].values[field];
      },
      set(this: Fielded, next: unknown) {
        const { values, report } = this[FIELDS];
        if (values[field] === next) return;
        values[field] = next;
        report();
      },
    };
    fieldAccessors.set(field, accessor);
  }
  return accessor;
}

export function observeFields<T extends object>(target: T, fields: readonly (keyof T & string)[], report: () => void): void {
  const values: FieldValues = {};
  for (const field of fields) values[field] = target[field];
  Object.defineProperty(target, FIELDS, { value: { values, report }, configurable: true });
  for (const field of fields) Object.defineProperty(target, field, fieldAccessor(field));
}

export function forgetFields(target: object): void {
  const { values } = (target as Fielded)[FIELDS];
  for (const [field, value] of Object.entries(values)) {
    Object.defineProperty(target, field, { value, configurable: true, enumerable: true, writable: true });
  }
  delete (target as Partial<Fielded>)[FIELDS];
}

export function updateShownMatrices(node: THREE.Object3D): void {
  if (!node.visible) return;
  if (node.matrixAutoUpdate) node.updateMatrix();
  node.matrixWorld.multiplyMatrices(node.parent!.matrixWorld, node.matrix);
  node.matrixWorldNeedsUpdate = false;
  (node as Partial<MovingMesh>)[MOTION]?.onMove();
  for (const child of node.children) updateShownMatrices(child);
}
