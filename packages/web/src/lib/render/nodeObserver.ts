import * as THREE from "three";

export interface NodeListener {
  onVisibilityChange(): void;
  onAppearanceChange(): void;
}

export interface MotionListener {
  onMove(): void;
}

const LISTENER: unique symbol = Symbol.for("t3-office:listener");

type ObservedNode = THREE.Object3D & { [LISTENER]: NodeListener | undefined };

function reportChanges(prototype: THREE.Object3D, property: string, report: (listener: NodeListener) => void): void {
  const value: unique symbol = Symbol.for(`t3-office:${property}`);
  type Holder = ObservedNode & Record<typeof value, unknown>;
  Object.defineProperty(prototype, property, {
    configurable: true,
    get(this: Holder) {
      return this[value];
    },
    set(this: Holder, next: unknown) {
      if (this[value] === next) return;
      this[value] = next;
      const listener = this[LISTENER];
      if (listener) report(listener);
    },
  });
}

reportChanges(THREE.Object3D.prototype, "visible", (listener) => listener.onVisibilityChange());
for (const property of ["castShadow", "receiveShadow"]) {
  reportChanges(THREE.Object3D.prototype, property, (listener) => listener.onAppearanceChange());
}
for (const property of ["material", "geometry"]) {
  reportChanges(THREE.Mesh.prototype, property, (listener) => listener.onAppearanceChange());
}

export function observeNode(node: THREE.Object3D, listener: NodeListener): void {
  (node as ObservedNode)[LISTENER] = listener;
}

export function forgetNode(node: THREE.Object3D, listener: NodeListener): void {
  const observed = node as ObservedNode;
  if (observed[LISTENER] === listener) observed[LISTENER] = undefined;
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
