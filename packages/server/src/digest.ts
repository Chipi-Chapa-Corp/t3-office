import { DIGEST_LINES, type Digest, type DigestLine, LONGEST_LETTER_LINE, type NewsKind, type T3ThreadSummary } from "@t3-office/protocol";

const KIND_OF: Partial<Record<T3ThreadSummary["status"], NewsKind>> = { failed: "broken", completed: "done" };
const ORDER: readonly NewsKind[] = ["waiting", "broken", "done"];

export type QuestionOf = (thread: T3ThreadSummary) => string | undefined;

const shorten = (text: string): string => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= LONGEST_LETTER_LINE ? line : `${line.slice(0, LONGEST_LETTER_LINE - 1).trimEnd()}…`;
};

export function sumUp(threads: readonly T3ThreadSummary[], questionOf: QuestionOf, since: number): Pick<Digest, "counts" | "lines"> | null {
  const news = threads
    .toSorted((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .flatMap((thread): DigestLine[] => {
      const question = questionOf(thread);
      const about = question !== undefined ? "waiting" : Date.parse(thread.updatedAt) > since ? KIND_OF[thread.status] : undefined;
      return about ? [{ about, hostId: thread.hostId, threadId: thread.id, title: shorten(thread.title), question: question ? shorten(question) : null }] : [];
    });
  if (news.length === 0) return null;
  const sorted = ORDER.map((kind) => news.filter(({ about }) => about === kind));
  const [waiting, broken, done] = sorted.map(({ length }) => length) as [number, number, number];
  return { counts: { waiting, broken, done }, lines: sorted.flat().slice(0, DIGEST_LINES) };
}
