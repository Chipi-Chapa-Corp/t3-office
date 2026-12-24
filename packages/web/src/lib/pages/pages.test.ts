import { type OpenPage, MOST_PAGES, type OfficeZone, type PagesRequest } from "@t3-office/protocol";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeStandPositions } from "../agentStand3d.ts";
import { SHEET, layPages, paneAt } from "./layPages.ts";
import { PageStore } from "./pageStore.ts";

const thread = { hostId: "h", threadId: "t" };
const page = (id: string): OpenPage => ({ id, title: id, address: `https://${id}.test/`, state: "open", hasStream: true, updatedAt: "2026-12-24T10:00:00Z" });

describe("the windows on the board", () => {
  it.each(Array.from({ length: MOST_PAGES + 2 }, (_, i) => i + 1))("lie side by side with %i pages, the newest one largest", (count) => {
    const panes = layPages(count);
    expect(panes).toHaveLength(Math.min(count, MOST_PAGES));
    for (const { x, y, width, height } of panes) expect([x >= 0, y >= 0, x + width <= SHEET.width, y + height <= SHEET.height]).toEqual([true, true, true, true]);
    const areas = panes.map(({ width, height }) => width * height);
    expect(Math.max(...areas)).toBe(areas[0]);
    panes.forEach(({ x, y, width, height }, i) => expect(paneAt(count, (x + width / 2) / SHEET.width, 1 - (y + height / 2) / SHEET.height)).toBe(i));
  });
});

describe("what the browser asks and keeps", () => {
  const closed = vi.fn();
  beforeEach(() => {
    closed.mockClear();
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close: closed }));
  });

  const settle = () => new Promise((done) => setTimeout(done, 0));
  function desk() {
    const sent: PagesRequest[] = [];
    const store = new PageStore((request) => sent.push(request));
    store.watch([thread]);
    store.hear({ type: "pages_shown", ...thread, count: 2, pages: [page("a"), page("b")], isShared: false, isOwn: true });
    return { store, sent, picture: (pageId: string, size: "small" | "large" = "small") => store.hear({ type: "page_pictured", ...thread, pageId, size, jpeg: "" }) };
  }

  it("asks once for the same boards, again after a reconnect, and for the page that is opened large", () => {
    const { store, sent } = desk();
    store.watch([{ ...thread }]);
    expect(sent).toHaveLength(1);
    store.join();
    store.open({ ...thread, pageId: "b" });
    expect(sent.slice(1)).toEqual([{ type: "watch_pages", boards: [thread], large: null }, { type: "watch_pages", boards: [thread], large: { ...thread, pageId: "b" } }]);
  });

  it("throws pictures away when a page closes, when a newer one comes and when nobody looks any more", async () => {
    const { store, picture } = desk();
    picture("a");
    picture("b");
    await settle();
    expect(store.picturesOf(thread, "b").small).not.toBeNull();
    picture("a");
    await settle();
    expect(closed).toHaveBeenCalledTimes(1);
    store.hear({ type: "pages_shown", ...thread, count: 1, pages: [page("a")], isShared: false, isOwn: true });
    picture("b");
    await settle();
    expect(closed).toHaveBeenCalledTimes(3);
    store.watch([]);
    expect(closed).toHaveBeenCalledTimes(4);
    expect(store.shown(thread)).toBeNull();
  });

  it("forgets every picture when the owner stops sharing", async () => {
    const { store, picture } = desk();
    picture("a");
    await settle();
    store.hear({ type: "pages_shown", ...thread, count: 2, pages: null, isShared: false, isOwn: false });
    expect(store.picturesOf(thread, "a")).toEqual({ small: null, large: null });
  });
});

describe("the boards of a room", () => {
  const zone = (kind: "main_desk" | "cubicle", w: number, h: number): OfficeZone => ({
    id: "z", kind, rect: { x: 1000, y: 1000, w, h }, roomId: "r", hostId: "h", threadId: "t", targetThreadId: "t", subagentId: null, label: "", subtitle: null, status: "running", writable: true, accentColor: "#fff", provider: null, agentSeat: { x: 1000 + w / 2, y: 1034 },
  });
  const WIDTHS = { media: 3.8, browser: 2.7, device: 1.24 } as const;

  it.each([["main_desk", 340, 114], ["cubicle", 138, 116]] as const)("do not cut into each other at a %s", (kind, w, h) => {
    const stands = computeStandPositions(zone(kind, w, h), false, ["media", "browser", "device"]);
    const edges = stands.map(({ x, z, rotationY, scale, kind: stand }) =>
      Array.from({ length: 21 }, (_, i) => ((i / 20 - 0.5) * WIDTHS[stand] * scale)).map((along) => [x + Math.cos(rotationY) * along, z - Math.sin(rotationY) * along] as const),
    );
    edges.forEach((one, i) => edges.slice(i + 1).forEach((other) => {
      const gap = Math.min(...one.flatMap(([ax, az]) => other.map(([bx, bz]) => Math.hypot(ax - bx, az - bz))));
      expect(gap).toBeGreaterThan(0.3);
    }));
  });
});
