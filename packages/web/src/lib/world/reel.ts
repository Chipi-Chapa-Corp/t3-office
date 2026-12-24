export interface Reel {
  readonly low: number;
  readonly width: number;
  readonly isStepped: boolean;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

export function maskOf(width: number): number {
  return 2 ** (8 * width) - 1;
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
