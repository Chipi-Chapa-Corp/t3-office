import { crc32, deflateSync } from "node:zlib";
import { BOARD, type BoardMark, type DrawnMark, INKS, PAPERS, STICKY_NOTE, drawMark } from "@t3-office/protocol";

const WHITE = [250, 250, 247] as const;
const { width, height } = BOARD;

type Colour = readonly [number, number, number];

const colourOf = (hex: string): Colour => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
const clampShare = (share: number): number => Math.max(0, Math.min(1, share));

class Canvas {
  readonly #pixels = new Uint8Array(width * height * 3);
  readonly #covered = new Float32Array(width * height);

  constructor() {
    for (let i = 0; i < this.#pixels.length; i += 3) this.#pixels.set(WHITE, i);
  }

  draw({ sheet, strokes }: DrawnMark): void {
    if (sheet) {
      const [cos, sin, half] = [Math.cos(sheet.turn), Math.sin(sheet.turn), STICKY_NOTE / 2];
      this.#paint(sheet.x - half * 1.2, sheet.y - half * 1.2, sheet.x + half * 1.2, sheet.y + half * 1.2, colourOf(PAPERS[sheet.paper]), (x, y) => {
        const [dx, dy] = [x - sheet.x, y - sheet.y];
        return half + 0.5 - Math.max(Math.abs(dx * cos + dy * sin), Math.abs(dy * cos - dx * sin));
      });
    }
    for (const { ink, width: thickness, path } of strokes) this.#stroke(path, thickness / 2, ink === "eraser" ? WHITE : colourOf(INKS[ink]));
  }

  png(): Buffer {
    const rows = Buffer.alloc(height * (width * 3 + 1));
    for (let y = 0; y < height; y += 1) rows.set(this.#pixels.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
  }

  #stroke(path: readonly number[], radius: number, colour: Colour): void {
    let [left, top, right, bottom]: [number, number, number, number] = [width, height, 0, 0];
    for (let i = 0; i + 3 < path.length; i += 2) {
      const [ax, ay, bx, by] = [path[i]!, path[i + 1]!, path[i + 2]!, path[i + 3]!];
      const [dx, dy] = [bx - ax, by - ay];
      const squared = dx * dx + dy * dy || 1;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - radius - 1));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - radius - 1));
      const x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx) + radius + 1));
      const y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by) + radius + 1));
      [left, top, right, bottom] = [Math.min(left, x0), Math.min(top, y0), Math.max(right, x1), Math.max(bottom, y1)];
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const along = clampShare(((x - ax) * dx + (y - ay) * dy) / squared);
          const share = clampShare(radius + 0.5 - Math.hypot(x - ax - along * dx, y - ay - along * dy));
          const at = y * width + x;
          if (share > this.#covered[at]!) this.#covered[at] = share;
        }
      }
    }
    this.#paint(left, top, right, bottom, colour, (x, y) => {
      const share = this.#covered[y * width + x]!;
      this.#covered[y * width + x] = 0;
      return share;
    });
  }

  #paint(left: number, top: number, right: number, bottom: number, colour: Colour, coverAt: (x: number, y: number) => number): void {
    for (let y = Math.max(0, Math.floor(top)); y <= Math.min(height - 1, bottom); y += 1) {
      for (let x = Math.max(0, Math.floor(left)); x <= Math.min(width - 1, right); x += 1) {
        const share = clampShare(coverAt(x, y));
        if (share === 0) continue;
        const at = (y * width + x) * 3;
        for (let i = 0; i < 3; i += 1) this.#pixels[at + i]! += (colour[i]! - this.#pixels[at + i]!) * share;
      }
    }
  }
}

function chunk(name: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(name, "latin1"), data]);
  const framed = Buffer.alloc(body.length + 8);
  framed.writeUInt32BE(data.length, 0);
  framed.set(body, 4);
  framed.writeUInt32BE(crc32(body), body.length + 4);
  return framed;
}

export function pictureOf(marks: readonly BoardMark[]): Buffer {
  const canvas = new Canvas();
  for (const mark of marks) canvas.draw(drawMark(mark));
  return canvas.png();
}
