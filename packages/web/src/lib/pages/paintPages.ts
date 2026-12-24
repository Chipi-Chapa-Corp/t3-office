import type { OpenPage } from "@t3-office/protocol";
import { type PaneRect, SHEET, layPages } from "./layPages.ts";
import type { PagePictures, PagesShown } from "./pageStore.ts";

const FONT = "Inter, system-ui, sans-serif";
const PAINT = { board: "#11141c", bar: "#c6ccd8", page: "#e9ecf1", empty: "#8e96a6", ink: "#10131b", faint: "#3d4557", blank: "#737c8e", light: { loading: "#f4b740", open: "#35c26b", failed: "#e5534b" }, pointed: "#7cc4ff" } as const;
const BAR = { newest: 64, beside: 34 } as const;
const DIMMED = 0.3;
const OPENED_SCALE = 1.35;
const WHOLE: PaneRect = { x: 0, y: 0, ...SHEET };

interface Pane {
  readonly page: OpenPage | null;
  readonly picture: ImageBitmap | null;
  readonly isNewest: boolean;
}

export interface PagesPainting {
  readonly shown: PagesShown | null;
  readonly count: number;
  readonly pointed: number | null;
  readonly opened: OpenPage | null;
  readonly picturesOf: (pageId: string) => PagePictures;
}

export function paintPages(canvas: HTMLCanvasElement, { shown, count, pointed, opened, picturesOf }: PagesPainting): void {
  const scale = opened ? OPENED_SCALE : 1;
  const width = Math.round(SHEET.width * scale);
  if (canvas.width !== width) {
    canvas.width = width;
    canvas.height = Math.round(SHEET.height * scale);
  }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAINT.board;
  ctx.fillRect(0, 0, SHEET.width, SHEET.height);
  if (opened) {
    const { small, large } = picturesOf(opened.id);
    paintPane(ctx, WHOLE, { page: opened, picture: large ?? small, isNewest: true });
    return;
  }
  layPages(count).forEach((rect, i) => {
    const page = shown?.pages?.[i] ?? null;
    paintPane(ctx, rect, { page, picture: page && picturesOf(page.id).small, isNewest: i === 0 });
    if (i !== pointed || !page) return;
    ctx.strokeStyle = PAINT.pointed;
    ctx.lineWidth = 6;
    ctx.stroke(rounded(rect));
  });
  const [newest] = layPages(count);
  if (shown?.pages !== null || !newest) return;
  const [middle, height] = [newest.x + newest.width / 2, newest.y + newest.height / 2];
  ctx.textAlign = "center";
  write(ctx, `${count} ${count === 1 ? "page" : "pages"} open`, middle, height, 38, PAINT.ink, newest.width);
  write(ctx, "Only the owner of the room sees them", middle, height + 48, 26, PAINT.ink, newest.width);
  ctx.textAlign = "left";
}

function rounded({ x, y, width, height }: PaneRect): Path2D {
  const path = new Path2D();
  path.roundRect(x, y, width, height, 12);
  return path;
}

function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string, widest: number): void {
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.fillStyle = colour;
  let words = text;
  while (words.length > 1 && ctx.measureText(words).width > widest) words = `${words.slice(0, -2).trimEnd()}…`;
  ctx.fillText(words, x, y);
}

function paintPane(ctx: CanvasRenderingContext2D, rect: PaneRect, { page, picture, isNewest }: Pane): void {
  const { x, y, width, height } = rect;
  const bar = isNewest ? BAR.newest : BAR.beside;
  const body = { x, y: y + bar, width, height: height - bar };
  ctx.save();
  ctx.clip(rounded(rect));
  ctx.fillStyle = page ? PAINT.page : PAINT.empty;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = page ? PAINT.bar : PAINT.blank;
  ctx.fillRect(x, y, width, bar);
  ctx.fillStyle = page ? PAINT.light[page.state] : PAINT.empty;
  ctx.beginPath();
  ctx.arc(x + bar / 2, y + bar / 2, bar * 0.14, 0, Math.PI * 2);
  ctx.fill();
  if (page) {
    const [left, widest] = [x + bar, width - bar - 16];
    if (isNewest) {
      write(ctx, page.title, left, y + 21, 25, PAINT.ink, widest);
      write(ctx, page.address, left, y + 47, 19, PAINT.faint, widest);
    } else {
      write(ctx, page.title, left, y + bar / 2 + 1, 18, PAINT.ink, widest);
    }
    if (picture) paintPicture(ctx, body, picture, isNewest);
    else paintWords(ctx, body, page, isNewest);
  }
  if (!isNewest) {
    ctx.fillStyle = `rgb(12 15 22 / ${DIMMED})`;
    ctx.fillRect(x, y, width, height);
  }
  ctx.restore();
}

function paintPicture(ctx: CanvasRenderingContext2D, { x, y, width, height }: PaneRect, picture: ImageBitmap, isWhole: boolean): void {
  const scale = isWhole ? Math.min(width / picture.width, height / picture.height) : width / picture.width;
  if (isWhole) {
    ctx.fillStyle = PAINT.ink;
    ctx.fillRect(x, y, width, height);
  }
  ctx.drawImage(picture, x + (width - picture.width * scale) / 2, isWhole ? y + (height - picture.height * scale) / 2 : y, picture.width * scale, picture.height * scale);
}

function paintWords(ctx: CanvasRenderingContext2D, { x, y, width, height }: PaneRect, { address, state, hasStream }: OpenPage, isNewest: boolean): void {
  const words = state === "failed" ? "This page did not open" : state === "loading" || hasStream ? "Loading…" : address.replace(/^https?:\/\//, "");
  ctx.textAlign = "center";
  write(ctx, words, x + width / 2, y + height / 2, isNewest ? 40 : 22, PAINT.faint, width - 40);
  ctx.textAlign = "left";
}
