import type { Skin } from "./mesh.ts";
import type { Vec } from "./sculptor.ts";
import type { Field, Tape } from "./tape.ts";

export interface Group {
  readonly parent: Group | null;
  readonly at: Vec;
  readonly turn: Vec;
}

export interface Coat {
  readonly color: number;
  readonly foot: number | null;
  readonly code: number;
  readonly smooth: number;
}

interface Pose {
  readonly at: Vec;
  readonly turn: Vec | null;
}

interface Stretched extends Pose {
  readonly stretch: Vec | null;
}

export interface Shapes {
  readonly box: Pose & { readonly size: Vec; readonly bevel: number; readonly taper: number; readonly coat: Coat };
  readonly quad: Pose & { readonly width: number; readonly height: number; readonly coat: Coat };
  readonly lathe: Stretched & { readonly profile: readonly (readonly [number, number])[]; readonly sides: number; readonly coat: Coat };
  readonly plate: Pose & { readonly outline: readonly (readonly [number, number])[]; readonly height: number; readonly bevel: number; readonly coat: Coat };
  readonly ball: Stretched & { readonly radius: number; readonly detail: number; readonly rough: number; readonly wave: number; readonly coat: Coat };
  readonly tube: { readonly path: readonly Vec[]; readonly radius: number; readonly sides: number; readonly isClosed: boolean; readonly coat: Coat };
  readonly skin: { readonly left: readonly Vec[]; readonly right: readonly Vec[]; readonly center: Vec; readonly coat: Coat };
  readonly leaf: Pose & { readonly length: number; readonly width: number; readonly coat: Coat };
  readonly sheet: { readonly rows: readonly (readonly Vec[])[]; readonly inside: Vec; readonly skins: readonly (readonly (Required<Skin> | null)[])[]; readonly coat: Coat };
}

export type ShapeKind = keyof Shapes;
export type Stroke<Kind extends ShapeKind = ShapeKind> = { readonly [K in Kind]: { readonly kind: K; readonly shape: Shapes[K]; readonly group: Group | null } }[Kind];

function shapesOn(tape: Tape): { readonly [K in ShapeKind]: Field<Shapes[K]> } {
  const coat = () => tape.record<Coat>({ color: tape.whole(), foot: tape.maybe(tape.whole()), code: tape.whole(), smooth: tape.measure() });
  const pose = () => ({ at: tape.spot(), turn: tape.maybe(tape.spot()) });
  const stretched = () => ({ ...pose(), stretch: tape.maybe(tape.spot()) });
  return {
    box: tape.record({ ...pose(), size: tape.spot(), bevel: tape.measure(), taper: tape.measure(), coat: coat() }),
    quad: tape.record({ ...pose(), width: tape.measure(), height: tape.measure(), coat: coat() }),
    lathe: tape.record({ ...stretched(), profile: tape.list(tape.pair()), sides: tape.whole(), coat: coat() }),
    plate: tape.record({ ...pose(), outline: tape.list(tape.pair()), height: tape.measure(), bevel: tape.measure(), coat: coat() }),
    ball: tape.record({ ...stretched(), radius: tape.measure(), detail: tape.whole(), rough: tape.measure(), wave: tape.measure(), coat: coat() }),
    tube: tape.record({ path: tape.list(tape.spot()), radius: tape.measure(), sides: tape.whole(), isClosed: tape.flag(), coat: coat() }),
    skin: tape.record({ left: tape.list(tape.spot()), right: tape.list(tape.spot()), center: tape.spot(), coat: coat() }),
    leaf: tape.record({ ...pose(), length: tape.measure(), width: tape.measure(), coat: coat() }),
    sheet: tape.record({ rows: tape.list(tape.list(tape.spot())), inside: tape.spot(), skins: tape.list(tape.list(tape.maybe(tape.record<Required<Skin>>({ color: tape.whole(), code: tape.whole() })))), coat: coat() }),
  };
}

function groupsOn(tape: Tape): Field<Group | null> {
  const number = tape.whole();
  const body = tape.record({ parent: tape.whole(), at: tape.spot(), turn: tape.spot() });
  const known: (Group | null)[] = [null];
  const numberOf = (group: Group | null): number => {
    if (!known.includes(group)) {
      const parent = numberOf(group!.parent);
      body.write({ at: group!.at, turn: group!.turn, parent });
      known.push(group);
    }
    return known.indexOf(group);
  };
  return {
    write: (group) => number.write(numberOf(group)),
    read: () => {
      const wanted = number.read();
      while (known.length <= wanted) {
        const { parent, at, turn } = body.read();
        known.push({ parent: known[parent]!, at, turn });
      }
      return known[wanted]!;
    },
  };
}

export function strokesOn(tape: Tape): Field<Stroke> {
  const shapes = shapesOn(tape);
  const kinds = Object.keys(shapes) as ShapeKind[];
  const kind = tape.whole();
  const group = groupsOn(tape);
  const write = <K extends ShapeKind>(stroke: Stroke<K>) => {
    kind.write(kinds.indexOf(stroke.kind));
    group.write(stroke.group);
    shapes[stroke.kind].write(stroke.shape);
  };
  const read = <K extends ShapeKind>(drawn: K): Stroke<K> => ({ kind: drawn, group: group.read(), shape: shapes[drawn].read() });
  return { write, read: () => read(kinds[kind.read()]!) };
}
