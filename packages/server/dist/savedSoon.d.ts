import type { z } from "zod";
export declare const SAVED_AFTER_MS = 2000;
interface Saving<T> {
    readonly file: string | null;
    readonly schema: z.ZodType<T, z.ZodTypeDef, unknown>;
    readonly savedAfterMs?: number;
    read(): T;
    onSave?(): void;
}
export declare class SavedSoon<T> {
    #private;
    readonly saved: T | null;
    constructor(saving: Saving<T>);
    saveSoon(): void;
    save(): void;
}
export {};
