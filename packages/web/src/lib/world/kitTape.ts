import type { Carver } from "./carver.ts";
import { joinKits, type Level, type PackedGeometry, type PackedKit, packIndex, packModel } from "./kitFormat.ts";
import { raise } from "./mason.ts";
import { strokesOn } from "./strokes.ts";
import { type Field, type Reel, Tape } from "./tape.ts";

const PARTS = 4;
const AXES = 3;

export type Model = Carver | PackedGeometry;

interface CarvedLabel {
  readonly name: string;
  readonly strokes: number;
  readonly reach: number;
}

interface GrownLabel {
  readonly name: string;
  readonly vertices: number;
  readonly corners: number;
  readonly levels: readonly Level[];
}

export interface KitTape {
  readonly labels: readonly (CarvedLabel | GrownLabel)[];
  readonly reels: readonly Reel[];
}

export function buildModel(model: Model): PackedGeometry {
  return "strokes" in model ? model.build() : model;
}

function cornersOn(tape: Tape) {
  const columns = (count: number) => Array.from({ length: count }, () => tape.whole());
  const [position, normal, tone, jump] = [columns(AXES), columns(PARTS), columns(PARTS), tape.whole()];
  const write = (fields: readonly Field<number>[], numbers: ArrayLike<number>) => {
    for (let at = 0; at < numbers.length; at += PARTS) fields.forEach((field, part) => field.write(numbers[at + part]!));
  };
  const read = <T extends Int16Array | Int8Array | Uint8Array>(fields: readonly Field<number>[], numbers: T): T => {
    for (const [part, field] of fields.entries()) for (let at = part; at < numbers.length; at += PARTS) numbers[at] = field.read();
    return numbers;
  };
  return {
    write(geometry: PackedGeometry): void {
      write(position, geometry.position);
      write(normal, geometry.normal);
      write(tone, geometry.tone);
      let next = 0;
      for (const vertex of geometry.index) {
        jump.write(next - vertex);
        next = Math.max(next, vertex + 1);
      }
    },
    read({ vertices, corners, levels }: GrownLabel): PackedGeometry {
      const index = new Uint32Array(corners);
      let next = 0;
      for (let i = 0; i < corners; i += 1) {
        const vertex = next - jump.read();
        index[i] = vertex;
        next = Math.max(next, vertex + 1);
      }
      return {
        position: read(position, new Int16Array(vertices * PARTS)),
        normal: read(normal, new Int8Array(vertices * PARTS)),
        tone: read(tone, new Uint8Array(vertices * PARTS)),
        index: packIndex(index, vertices),
        levels,
      };
    },
  };
}

export function recordKit(models: readonly (readonly [string, Model])[]): KitTape {
  const tape = new Tape();
  const [strokes, corners] = [strokesOn(tape), cornersOn(tape)];
  const labels = models.map(([name, model]) => {
    if ("strokes" in model) {
      model.strokes.forEach(strokes.write);
      return { name, strokes: model.strokes.length, reach: model.reach };
    }
    corners.write(model);
    return { name, vertices: model.position.length / PARTS, corners: model.index.length, levels: model.levels ?? [] };
  });
  return { labels, reels: tape.wind() };
}

export function playKit({ labels, reels }: KitTape): PackedKit {
  const tape = new Tape(reels);
  const [strokes, corners] = [strokesOn(tape), cornersOn(tape)];
  return joinKits(
    labels.map((label) => {
      const geometry = "reach" in label ? raise(Array.from({ length: label.strokes }, strokes.read), label.reach) : corners.read(label);
      return packModel(label.name, geometry);
    }),
  );
}
