import { z } from "zod";

export const MOST_PAGES = 6;
export const MOST_PAGE_BOARDS = 4;
export const PAGE_WIDTHS = { small: 480, large: 1280 } as const;

const thread = { hostId: z.string(), threadId: z.string() };
export const PageThreadSchema = z.object(thread);
export type PageThread = z.infer<typeof PageThreadSchema>;

export const OpenPageSchema = z.object({
  id: z.string(),
  title: z.string(),
  address: z.string(),
  state: z.enum(["loading", "open", "failed"]),
  hasStream: z.boolean(),
  updatedAt: z.string(),
});
export type OpenPage = z.infer<typeof OpenPageSchema>;

export const WatchPagesSchema = z.object({
  type: z.literal("watch_pages"),
  boards: z.array(PageThreadSchema).max(MOST_PAGE_BOARDS),
  large: PageThreadSchema.extend({ pageId: z.string() }).nullable(),
});
export const SharePagesSchema = z.object({ type: z.literal("share_pages"), ...thread, isShared: z.boolean() });
export type PagesRequest = z.infer<typeof WatchPagesSchema> | z.infer<typeof SharePagesSchema>;

export const PagesShownSchema = z.object({
  type: z.literal("pages_shown"),
  ...thread,
  count: z.number().int().nonnegative(),
  pages: z.array(OpenPageSchema).max(MOST_PAGES).nullable(),
  isShared: z.boolean(),
  isOwn: z.boolean(),
});
export const PagePicturedSchema = z.object({ type: z.literal("page_pictured"), ...thread, pageId: z.string(), size: z.enum(["small", "large"]), jpeg: z.string() });
export type PagesNews = z.infer<typeof PagesShownSchema> | z.infer<typeof PagePicturedSchema>;
