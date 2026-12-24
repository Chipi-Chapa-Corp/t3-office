const EDGE = { share: 0.16, widest: 170, letsGo: 12 } as const;
const FASTEST = 2.3;
const EASES = { in: 7, out: 22 } as const;

export interface Drag {
  readonly right: number;
  readonly down: number;
  readonly room: number;
}

const STILL: Drag = { right: 0, down: 0, room: Infinity };

export class LooseMouse {
  #at: readonly [x: number, y: number] | null = null;
  #farthest = 0;
  #push = 0;
  #spin = 0;

  moveTo(x: number, y: number, width: number, height: number): Drag {
    const before = this.#at;
    this.#at = [x, y];
    if (!before) {
      this.#farthest = x;
      return STILL;
    }
    const [right, down] = [x - before[0], y - before[1]];
    this.#lean(right, x, width);
    return { right, down, room: down > 0 ? height - before[1] : before[1] };
  }

  leave(): void {
    [this.#at, this.#push, this.#spin] = [null, 0, 0];
  }

  spin(dt: number): number {
    this.#spin += (this.#push * FASTEST - this.#spin) * Math.min(1, dt * (this.#push === 0 ? EASES.out : EASES.in));
    return this.#spin * dt;
  }

  #lean(right: number, x: number, width: number): void {
    const side = x < width / 2 ? -1 : 1;
    const band = Math.min(width * EDGE.share, EDGE.widest);
    const depth = Math.min(1, Math.max(0, 1 - (side < 0 ? x : width - 1 - x) / band));
    const retreat = (this.#farthest - x) * side;
    if (retreat < 0 || retreat > EDGE.letsGo) this.#farthest = x;
    if (depth === 0 || retreat > EDGE.letsGo) this.#push = 0;
    else if (right * side > 0 || this.#push !== 0) this.#push = side * depth * depth;
  }
}
