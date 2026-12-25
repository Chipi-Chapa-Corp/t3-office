import type { GraffitiStroke, T3ThreadSummary } from "@t3-office/protocol";
export declare function makeStroke(id: string, gx: number, gy: number): GraffitiStroke;
export declare const roomThread: (id: string, desks: number) => T3ThreadSummary;
