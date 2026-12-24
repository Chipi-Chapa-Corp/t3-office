import { z } from "zod";

export const RELEASE_WORDS = { title: 60, line: 140 } as const;

export const ReleaseSchema = z.object({ id: z.string(), title: z.string(), line: z.string(), by: z.string(), at: z.number() });
export type Release = z.infer<typeof ReleaseSchema>;

export const LatestReleaseSchema = z.object({ type: z.literal("latest_release"), release: ReleaseSchema });
export const ReleaseAnnouncedSchema = z.object({ type: z.literal("release_announced"), release: ReleaseSchema });

export type GongNews = z.infer<typeof LatestReleaseSchema> | z.infer<typeof ReleaseAnnouncedSchema>;
