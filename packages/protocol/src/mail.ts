import { z } from "zod";

export const PIGEONHOLES = 8;
export const DIGEST_LINES = 6;
export const LONGEST_LETTER_LINE = 140;
export const CARD_LINES = 6;

export const NewsKindSchema = z.enum(["waiting", "broken", "done"]);
export type NewsKind = z.infer<typeof NewsKindSchema>;

const LetterLineSchema = z.string().max(LONGEST_LETTER_LINE);
const letter = { id: z.string(), at: z.number() };

export const DigestLineSchema = z.object({
  about: NewsKindSchema,
  hostId: z.string(),
  threadId: z.string(),
  title: LetterLineSchema,
  question: LetterLineSchema.nullable(),
});
export type DigestLine = z.infer<typeof DigestLineSchema>;

export const DigestSchema = z.object({
  ...letter,
  kind: z.literal("digest"),
  since: z.number(),
  counts: z.object({ waiting: z.number().int(), broken: z.number().int(), done: z.number().int() }),
  lines: z.array(DigestLineSchema).max(DIGEST_LINES),
});
export type Digest = z.infer<typeof DigestSchema>;

export const CardSchema = z.object({
  ...letter,
  kind: z.literal("card"),
  from: z.string(),
  lines: z.array(LetterLineSchema).max(CARD_LINES),
  picture: z.number().int().nonnegative(),
  stamp: z.number().int().nonnegative(),
});
export type Card = z.infer<typeof CardSchema>;

export const LetterSchema = z.discriminatedUnion("kind", [DigestSchema, CardSchema]);
export type Letter = z.infer<typeof LetterSchema>;

export function sealOf(letter: Letter): NewsKind | null {
  if (letter.kind === "card") return null;
  return letter.counts.waiting > 0 ? "waiting" : letter.counts.broken > 0 ? "broken" : "done";
}

export const PigeonholeSchema = z.object({ personId: z.string(), name: z.string(), isFull: z.boolean() });
export type Pigeonhole = z.infer<typeof PigeonholeSchema>;

export const EnvelopeSchema = z.object({ id: z.string(), seal: NewsKindSchema.nullable() });
export type Envelope = z.infer<typeof EnvelopeSchema>;

export const OpenLetterSchema = z.object({ type: z.literal("open_letter"), id: z.string() });
export const ThrowLetterAwaySchema = z.object({ type: z.literal("throw_letter_away"), id: z.string() });

export const RackShownSchema = z.object({ type: z.literal("rack_shown"), holes: z.array(PigeonholeSchema).max(PIGEONHOLES) });
export const YourEnvelopesSchema = z.object({ type: z.literal("your_envelopes"), envelopes: z.array(EnvelopeSchema) });
export const LetterOpenedSchema = z.object({ type: z.literal("letter_opened"), letter: LetterSchema });

export type MailRequest = z.infer<typeof OpenLetterSchema> | z.infer<typeof ThrowLetterAwaySchema>;
export type MailNews = z.infer<typeof RackShownSchema> | z.infer<typeof YourEnvelopesSchema> | z.infer<typeof LetterOpenedSchema>;
