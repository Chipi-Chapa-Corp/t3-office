import { type Digest, type T3ThreadSummary } from "@t3-office/protocol";
export type QuestionOf = (thread: T3ThreadSummary) => string | undefined;
export declare function sumUp(threads: readonly T3ThreadSummary[], questionOf: QuestionOf, since: number): Pick<Digest, "counts" | "lines"> | null;
