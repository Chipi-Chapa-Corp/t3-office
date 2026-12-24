import { z } from "zod";
import type { T3Rpc } from "./rpc.ts";

const SignedUrlSchema = z.union([
  z.object({ relativeUrl: z.string().min(1) }).transform(({ relativeUrl }) => relativeUrl),
  z.object({ url: z.string().min(1) }).transform(({ url }) => url),
]);

export type T3AssetLookup =
  | { readonly kind: "media-file"; readonly threadId: string; readonly path: string }
  | {
      readonly kind: "attachment";
      readonly attachmentId: string;
      readonly fileName?: string;
      readonly mimeType?: string;
    };

export class T3AssetClient {
  readonly #rpc: T3Rpc;
  readonly #cache = new Map<string, { url: string; expiresAt: number }>();

  constructor(rpc: T3Rpc) {
    this.#rpc = rpc;
  }

  async createSignedUrl(lookup: T3AssetLookup): Promise<string> {
    const cacheKey = JSON.stringify(lookup);
    const cached = this.#cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.url;
    }

    const resource =
      lookup.kind === "media-file"
        ? {
            _tag: "media-file",
            threadId: lookup.threadId,
            path: lookup.path,
          }
        : {
            _tag: "attachment",
            attachmentId: lookup.attachmentId,
            ...(lookup.fileName ? { fileName: lookup.fileName } : {}),
            ...(lookup.mimeType ? { mimeType: lookup.mimeType } : {}),
            disposition: "inline",
          };

    const signedUrl = SignedUrlSchema.parse(await this.#rpc.call("assets.createUrl", { resource }));
    this.#cache.set(cacheKey, {
      url: signedUrl,
      expiresAt: Date.now() + 4 * 60_000,
    });
    return signedUrl;
  }
}
