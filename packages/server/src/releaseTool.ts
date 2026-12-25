import { RELEASE_WORDS } from "@t3-office/protocol";
import { z } from "zod";
import type { Gong } from "./gong.ts";

const words = (most: number) => z.string().trim().min(1).max(most).regex(/^[^\r\n]*$/, "must be one line");
const RequestSchema = z.object({ title: words(RELEASE_WORDS.title), line: words(RELEASE_WORDS.line) }).strict();

export const RELEASE_TOOL = {
  name: "office_announce_release",
  description: [
    "Sound the gong for a big release: everybody in the office hears it at once, confetti flies, and the title and your line hang on the gong until the next one.",
    "Use it only when a person asked you to announce this release. Never on your own, never for an ordinary pull request, fix or deploy. It interrupts everybody, so the gong sounds at most once an hour.",
  ].join("\n"),
  inputSchema: {
    type: "object",
    properties: {
      title: { type: "string", description: `The name of the release, up to ${RELEASE_WORDS.title} characters.` },
      line: { type: "string", description: `One line that says what people can do now, up to ${RELEASE_WORDS.line} characters.` },
    },
    required: ["title", "line"],
    additionalProperties: false,
  },
};

export function announceRelease(gong: Pick<Gong, "announce">, by: string, args: unknown) {
  const request = RequestSchema.safeParse(args);
  if (!request.success) return { ok: false as const, errorMessage: request.error.issues.map(({ path, message }) => `${path.join(".") || "arguments"}: ${message}`).join("; ") };
  const announced = gong.announce({ ...request.data, by });
  return "refusal" in announced ? { ok: false as const, errorMessage: announced.refusal } : { ok: true as const, data: { release: announced.release, note: "The gong sounded for everybody in the office." } };
}
