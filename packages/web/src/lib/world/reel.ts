export interface Reel {
  readonly count: number;
  readonly low: number;
  readonly isStepped: boolean;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

export function maskOf(width: number): number {
  return 2 ** (8 * width) - 1;
}

export function unwind<T extends Int32Array | Int16Array | Int8Array | Uint8Array = Int32Array>(reel: Reel, target: T, part: number, stride: number): T;
export function unwind(reel: Reel): Int32Array;
export function unwind({ count, low, isStepped, bytes }: Reel, target: Int32Array | Int16Array | Int8Array | Uint8Array = new Int32Array(count), part = 0, stride = 1): Int32Array | Int16Array | Int8Array | Uint8Array {
  const isWide = bytes.length > count;
  const mask = maskOf(isWide ? 2 : 1);
  let last = 0;
  for (let i = 0, at = part; i < count; i += 1, at += stride) {
    let number = isWide ? bytes[i]! | (bytes[count + i]! << 8) : bytes[i]!;
    if (isStepped) {
      last = (last + ((number >>> 1) ^ -(number & 1))) & mask;
      number = last;
    }
    target[at] = number + low;
  }
  return target;
}
