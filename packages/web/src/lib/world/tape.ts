import type { Vec } from "./sculptor.ts";

const STEPS_PER_METRE = 50_000;

export interface Reel {
  readonly low: number;
  readonly width: number;
  readonly isStepped: boolean;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

export interface Field<T> {
  write(value: T): void;
  read(): T;
}

function maskOf(width: number): number {
  return 2 ** (8 * width) - 1;
}

function stepsOf(numbers: readonly number[], low: number, mask: number): number[] {
  let last = 0;
  return numbers.map((number) => {
    const value = number - low;
    const step = (value - last) & mask;
    last = value;
    return step > mask >> 1 ? (mask - step) * 2 + 1 : step * 2;
  });
}

function weigh(numbers: readonly number[]): number {
  return numbers.reduce((sum, number) => sum + Math.log2(1 + number), 0);
}

class Column implements Field<number> {
  readonly #unit: number;
  readonly #numbers: number[] = [];
  readonly #recorded: Float64Array;
  #at = 0;

  constructor(unit: number, reel: Reel | undefined) {
    this.#unit = unit;
    this.#recorded = reel ? Column.#unwind(reel, unit) : new Float64Array();
  }

  static #unwind({ low, width, isStepped, bytes }: Reel, unit: number): Float64Array {
    const count = bytes.length / width;
    const mask = maskOf(width);
    const numbers = new Float64Array(count);
    let last = 0;
    for (let i = 0; i < count; i += 1) {
      let value = bytes[i]!;
      for (let plane = 1; plane < width; plane += 1) value |= bytes[plane * count + i]! << (8 * plane);
      if (isStepped) last = value = (last + ((value >>> 1) ^ -(value & 1))) & mask;
      numbers[i] = (value + low) / unit;
    }
    return numbers;
  }

  write(value: number): void {
    this.#numbers.push(Math.round(value * this.#unit));
  }

  read(): number {
    this.#at += 1;
    return this.#recorded[this.#at - 1]!;
  }

  wind(): Reel {
    const numbers = this.#numbers;
    const [low, high] = numbers.reduce(([least, most], number) => [Math.min(least, number), Math.max(most, number)], [0, 0]);
    const width = Math.max(1, Math.ceil(Math.log2(high - low + 1) / 8));
    const plain = numbers.map((number) => number - low);
    const steps = stepsOf(numbers, low, maskOf(width));
    const isStepped = weigh(steps) < weigh(plain);
    const chosen = isStepped ? steps : plain;
    const bytes = new Uint8Array(numbers.length * width);
    for (let plane = 0; plane < width; plane += 1) bytes.set(chosen.map((number) => number >> (8 * plane)), plane * numbers.length);
    return { low, width, isStepped, bytes };
  }
}

export class Tape {
  readonly #columns: Column[] = [];
  readonly #reels: readonly Reel[];

  constructor(reels: readonly Reel[] = []) {
    this.#reels = reels;
  }

  #column(unit: number): Column {
    const column = new Column(unit, this.#reels[this.#columns.length]);
    this.#columns.push(column);
    return column;
  }

  whole(): Field<number> {
    return this.#column(1);
  }

  measure(): Field<number> {
    return this.#column(STEPS_PER_METRE);
  }

  flag(): Field<boolean> {
    const isSet = this.whole();
    return { write: (value) => isSet.write(value ? 1 : 0), read: () => isSet.read() === 1 };
  }

  pair(): Field<readonly [number, number]> {
    const [x, y] = [this.measure(), this.measure()];
    return {
      write: (pair) => {
        x.write(pair[0]);
        y.write(pair[1]);
      },
      read: () => [x.read(), y.read()],
    };
  }

  spot(): Field<Vec> {
    const [x, y, z] = [this.measure(), this.measure(), this.measure()];
    return {
      write: (spot) => {
        x.write(spot[0]);
        y.write(spot[1]);
        z.write(spot[2]);
      },
      read: () => [x.read(), y.read(), z.read()],
    };
  }

  maybe<T>(field: Field<T>): Field<T | null> {
    const isThere = this.flag();
    return {
      write: (value) => {
        isThere.write(value !== null);
        if (value !== null) field.write(value);
      },
      read: () => (isThere.read() ? field.read() : null),
    };
  }

  list<T>(field: Field<T>): Field<readonly T[]> {
    const length = this.whole();
    return {
      write: (values) => {
        length.write(values.length);
        values.forEach(field.write, field);
      },
      read: () => {
        const values = new Array<T>(length.read());
        for (let i = 0; i < values.length; i += 1) values[i] = field.read();
        return values;
      },
    };
  }

  record<T extends object>(fields: { readonly [K in keyof T]: Field<T[K]> }): Field<T> {
    const names = Object.keys(fields) as (keyof T)[];
    return {
      write: (value) => {
        for (const name of names) fields[name].write(value[name]);
      },
      read: () => {
        const value = {} as { [K in keyof T]: T[K] };
        for (const name of names) value[name] = fields[name].read();
        return value;
      },
    };
  }

  wind(): readonly Reel[] {
    return this.#columns.map((column) => column.wind());
  }
}
