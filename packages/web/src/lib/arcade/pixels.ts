export type Pen = CanvasRenderingContext2D;
export type Sprite = readonly string[];

export const INKS: Readonly<Record<string, string>> = {
  n: "#10122a",
  b: "#1d2454",
  p: "#3a2f78",
  g: "#f3bf52",
  c: "#fff1cc",
  r: "#e2574c",
  k: "#f0487a",
  t: "#4ad0d8",
  w: "#ffffff",
  s: "#c8cff2",
};

export function block(pen: Pen, color: string, x: number, y: number, w: number, h: number): void {
  pen.fillStyle = color;
  pen.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function dot(pen: Pen, sprite: Sprite, x: number, y: number, inkOf: (key: string) => string): void {
  for (const [row, line] of sprite.entries()) for (let i = 0; i < line.length; i += 1) if (line[i] !== ".") block(pen, inkOf(line[i]!), Math.round(x) + i, Math.round(y) + row, 1, 1);
}

export const stamp = (pen: Pen, sprite: Sprite, x: number, y: number): void => dot(pen, sprite, x, y, (key) => INKS[key]!);
export const silhouette = (pen: Pen, sprite: Sprite, x: number, y: number, color: string): void => dot(pen, sprite, x, y, () => color);

export function write(pen: Pen, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center"): void {
  pen.font = `700 ${size}px "Courier New", monospace`;
  pen.textAlign = align;
  pen.textBaseline = "middle";
  pen.fillStyle = INKS.n!;
  pen.fillText(text, x + 1, y + 1);
  pen.fillStyle = color;
  pen.fillText(text, x, y);
}

export function moon(pen: Pen, x: number, y: number, radius: number): void {
  pen.fillStyle = INKS.c!;
  pen.beginPath();
  pen.arc(x, y, radius, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#ecd9a6";
  for (const [dx, dy, size] of [[-0.35, -0.2, 0.2], [0.3, 0.35, 0.26], [0.35, -0.4, 0.13]] as const) {
    pen.beginPath();
    pen.arc(x + dx * radius, y + dy * radius, size * radius, 0, Math.PI * 2);
    pen.fill();
  }
}

export interface Page {
  readonly champions: readonly { readonly name: string; readonly score: number }[];
  readonly seconds: number;
}

const LONGEST_NAME = 9;

export function writeChampions(pen: Pen, { champions }: Page, x: number, y: number, size: number): void {
  for (const [i, { name, score }] of champions.entries()) {
    const color = i === 0 ? INKS.g! : INKS.c!;
    write(pen, `${i + 1} ${name.slice(0, LONGEST_NAME).toUpperCase()}`, x - size * 4.6, y + i * size * 1.15, size, color, "left");
    write(pen, String(score), x + size * 4.6, y + i * size * 1.15, size, color, "right");
  }
}
