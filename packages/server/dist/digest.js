import { DIGEST_LINES, LONGEST_LETTER_LINE } from "@t3-office/protocol";
const KIND_OF = { failed: "broken", completed: "done" };
const ORDER = ["waiting", "broken", "done"];
const shorten = (text) => {
    const line = text.replace(/\s+/g, " ").trim();
    return line.length <= LONGEST_LETTER_LINE ? line : `${line.slice(0, LONGEST_LETTER_LINE - 1).trimEnd()}…`;
};
export function sumUp(threads, questionOf, since) {
    const news = threads
        .toSorted((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .flatMap((thread) => {
        const question = questionOf(thread);
        const about = question !== undefined ? "waiting" : Date.parse(thread.updatedAt) > since ? KIND_OF[thread.status] : undefined;
        return about ? [{ about, hostId: thread.hostId, threadId: thread.id, title: shorten(thread.title), question: question ? shorten(question) : null }] : [];
    });
    if (news.length === 0)
        return null;
    const sorted = ORDER.map((kind) => news.filter(({ about }) => about === kind));
    const [waiting, broken, done] = sorted.map(({ length }) => length);
    return { counts: { waiting, broken, done }, lines: sorted.flat().slice(0, DIGEST_LINES) };
}
