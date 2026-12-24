export interface Reel {
  readonly low: number;
  readonly width: number;
  readonly isStepped: boolean;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

function maskOf(width: number): number {
  return 2 ** (8 * width) - 1;
}

function stepsOf(values: readonly number[], mask: number): number[] {
  return values.map((value, i) => {
    const step = (value - (i === 0 ? 0 : values[i - 1]!)) & mask;
    return step > mask >> 1 ? (mask - step) * 2 + 1 : step * 2;
  });
}

function weigh(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + Math.log2(1 + value), 0);
}

export function wind(numbers: readonly number[]): Reel {
  const [low, high] = numbers.reduce(([least, most], number) => [Math.min(least, number), Math.max(most, number)], [0, 0]);
  const width = Math.max(1, Math.ceil(Math.log2(high - low + 1) / 8));
  const values = numbers.map((number) => number - low);
  const steps = stepsOf(values, maskOf(width));
  const isStepped = weigh(steps) < weigh(values);
  const wound = isStepped ? steps : values;
  const bytes = new Uint8Array(numbers.length * width);
  for (let plane = 0; plane < width; plane += 1) bytes.set(wound.map((value) => value >> (8 * plane)), plane * numbers.length);
  return { low, width, isStepped, bytes };
}

export function unwind({ low, width, isStepped, bytes }: Reel): Int32Array {
  const count = bytes.length / width;
  const mask = maskOf(width);
  const numbers = new Int32Array(count);
  let last = 0;
  for (let i = 0; i < count; i += 1) {
    let number = bytes[i]!;
    if (width > 1) number |= bytes[count + i]! << 8;
    if (width > 2) number |= bytes[count * 2 + i]! << 16;
    if (isStepped) {
      last = (last + ((number >>> 1) ^ -(number & 1))) & mask;
      number = last;
    }
    numbers[i] = number + low;
  }
  return numbers;
}
