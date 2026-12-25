import fs from "node:fs";
import path from "node:path";
import { type BoardElement, BoardElementSchema, type BoardFile, BoardFileSchema, BoardPictureSchema, SketchSchema } from "@t3-office/protocol";
import { z } from "zod";

const WISHES = "wishes.json";
const LOST_FOR_MS = 30 * 24 * 60 * 60 * 1000;

const DrawingSchema = z.object({
  elements: z.array(z.object({ by: z.string(), element: BoardElementSchema })),
  picture: BoardPictureSchema.nullable(),
  isPictured: z.boolean(),
});
export type Drawing = z.infer<typeof DrawingSchema>;

const WishSchema = z.object({ id: z.string(), by: z.string(), drawing: SketchSchema, replacesOwn: z.boolean(), tries: z.number() });
export type Wish = z.infer<typeof WishSchema>;

const MARKER_INKS = { black: "#101115", blue: "#0a3a9c", red: "#bd1414", green: "#057a33" } as const;
const MarkerLinesSchema = z.array(z.object({ id: z.string(), by: z.string(), kind: z.string(), ink: z.string().optional(), width: z.number().default(0), points: z.array(z.number()).default([]) }));

function readMarkerLines(file: string): Drawing["elements"] {
  const lines = MarkerLinesSchema.parse(JSON.parse(fs.readFileSync(file, "utf8"))).filter(({ kind, ink }) => kind === "line" && ink! in MARKER_INKS);
  return lines.map(({ id, by, ink, width, points }) => {
    const [x, y] = points as [number, number];
    const path = Array.from({ length: points.length / 2 }, (_, i) => [points[i * 2]! - x, points[i * 2 + 1]! - y] as const);
    const sizeOf = (axis: 0 | 1) => Math.max(...path.map((point) => point[axis])) - Math.min(...path.map((point) => point[axis]));
    const element: BoardElement = { id, type: "freedraw", version: 1, versionNonce: 1, index: null, isDeleted: false, x, y, width: sizeOf(0), height: sizeOf(1), points: path, pressures: [], simulatePressure: true, strokeColor: MARKER_INKS[ink as keyof typeof MARKER_INKS], strokeWidth: width / 4 };
    return { by, element };
  });
}

export class BoardFolder {
  readonly #root: string;

  constructor(root: string, isThere: (board: string) => boolean) {
    this.#root = root;
    if (!fs.existsSync(root)) return;
    for (const file of fs.readdirSync(root).filter((name) => name.endsWith(".json"))) {
      this.keep(decodeURIComponent(file.slice(0, -".json".length)), { elements: readMarkerLines(path.join(root, file)), picture: null, isPictured: false });
      fs.rmSync(path.join(root, file));
    }
    for (const name of fs.readdirSync(root)) {
      const folder = path.join(root, name);
      if (!isThere(decodeURIComponent(name)) && Date.now() - fs.statSync(folder).mtimeMs > LOST_FOR_MS) fs.rmSync(folder, { recursive: true });
    }
  }

  read(board: string): Drawing | null {
    const file = this.#in(board, "drawing.json");
    return fs.existsSync(file) ? DrawingSchema.parse(JSON.parse(fs.readFileSync(file, "utf8"))) : null;
  }

  readFiles(board: string): BoardFile[] {
    const folder = this.#in(board, "files");
    return fs.existsSync(folder) ? fs.readdirSync(folder).map((name) => BoardFileSchema.parse(JSON.parse(fs.readFileSync(path.join(folder, name), "utf8")))) : [];
  }

  keep(board: string, drawing: Drawing): void {
    this.#write(this.#in(board, "drawing.json"), drawing);
  }

  keepFile(board: string, file: BoardFile): void {
    this.#write(this.#in(board, "files", `${file.id}.json`), file);
  }

  wishedFor(): string[] {
    if (!fs.existsSync(this.#root)) return [];
    return fs.readdirSync(this.#root).filter((name) => fs.existsSync(path.join(this.#root, name, WISHES))).map(decodeURIComponent);
  }

  readWishes(board: string): Wish[] {
    const file = this.#in(board, WISHES);
    return fs.existsSync(file) ? z.array(WishSchema).parse(JSON.parse(fs.readFileSync(file, "utf8"))) : [];
  }

  keepWishes(board: string, wishes: readonly Wish[]): void {
    if (wishes.length > 0) this.#write(this.#in(board, WISHES), wishes);
    else fs.rmSync(this.#in(board, WISHES), { force: true });
  }

  dropFile(board: string, file: string): void {
    fs.rmSync(this.#in(board, "files", `${file}.json`), { force: true });
  }

  move(from: string, to: string): void {
    if (fs.existsSync(this.#in(from))) fs.renameSync(this.#in(from), this.#in(to));
  }

  drop(board: string): void {
    fs.rmSync(this.#in(board), { recursive: true, force: true });
  }

  #in(board: string, ...names: string[]): string {
    return path.join(this.#root, encodeURIComponent(board), ...names);
  }

  #write(file: string, content: unknown): void {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(`${file}.next`, JSON.stringify(content), { mode: 0o600 });
    fs.renameSync(`${file}.next`, file);
  }
}
