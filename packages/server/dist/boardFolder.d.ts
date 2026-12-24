import { type BoardFile } from "@t3-office/protocol";
import { z } from "zod";
declare const DrawingSchema: z.ZodObject<{
    elements: z.ZodArray<z.ZodObject<{
        by: z.ZodString;
        element: z.ZodObject<{
            id: z.ZodString;
            type: z.ZodString;
            version: z.ZodNumber;
            versionNonce: z.ZodNumber;
            index: z.ZodNullable<z.ZodString>;
            isDeleted: z.ZodBoolean;
            x: z.ZodNumber;
            y: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, "passthrough", z.ZodTypeAny, z.objectOutputType<{
            id: z.ZodString;
            type: z.ZodString;
            version: z.ZodNumber;
            versionNonce: z.ZodNumber;
            index: z.ZodNullable<z.ZodString>;
            isDeleted: z.ZodBoolean;
            x: z.ZodNumber;
            y: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, z.ZodTypeAny, "passthrough">, z.objectInputType<{
            id: z.ZodString;
            type: z.ZodString;
            version: z.ZodNumber;
            versionNonce: z.ZodNumber;
            index: z.ZodNullable<z.ZodString>;
            isDeleted: z.ZodBoolean;
            x: z.ZodNumber;
            y: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, z.ZodTypeAny, "passthrough">>;
    }, "strip", z.ZodTypeAny, {
        by: string;
        element: {
            type: string;
            id: string;
            x: number;
            width: number;
            height: number;
            y: number;
            version: number;
            versionNonce: number;
            index: string | null;
            isDeleted: boolean;
        } & {
            [k: string]: unknown;
        };
    }, {
        by: string;
        element: {
            type: string;
            id: string;
            x: number;
            width: number;
            height: number;
            y: number;
            version: number;
            versionNonce: number;
            index: string | null;
            isDeleted: boolean;
        } & {
            [k: string]: unknown;
        };
    }>, "many">;
    picture: z.ZodNullable<z.ZodObject<{
        x: z.ZodNumber;
        y: z.ZodNumber;
        width: z.ZodNumber;
        image: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        image: string;
        x: number;
        width: number;
        y: number;
    }, {
        image: string;
        x: number;
        width: number;
        y: number;
    }>>;
    isPictured: z.ZodBoolean;
}, "strip", z.ZodTypeAny, {
    elements: {
        by: string;
        element: {
            type: string;
            id: string;
            x: number;
            width: number;
            height: number;
            y: number;
            version: number;
            versionNonce: number;
            index: string | null;
            isDeleted: boolean;
        } & {
            [k: string]: unknown;
        };
    }[];
    picture: {
        image: string;
        x: number;
        width: number;
        y: number;
    } | null;
    isPictured: boolean;
}, {
    elements: {
        by: string;
        element: {
            type: string;
            id: string;
            x: number;
            width: number;
            height: number;
            y: number;
            version: number;
            versionNonce: number;
            index: string | null;
            isDeleted: boolean;
        } & {
            [k: string]: unknown;
        };
    }[];
    picture: {
        image: string;
        x: number;
        width: number;
        y: number;
    } | null;
    isPictured: boolean;
}>;
export type Drawing = z.infer<typeof DrawingSchema>;
declare const WishSchema: z.ZodObject<{
    id: z.ZodString;
    by: z.ZodString;
    drawing: z.ZodUnion<[z.ZodObject<{
        elements: z.ZodArray<z.ZodObject<{
            type: z.ZodString;
        }, "passthrough", z.ZodTypeAny, z.objectOutputType<{
            type: z.ZodString;
        }, z.ZodTypeAny, "passthrough">, z.objectInputType<{
            type: z.ZodString;
        }, z.ZodTypeAny, "passthrough">>, "many">;
    }, "strip", z.ZodTypeAny, {
        elements: z.objectOutputType<{
            type: z.ZodString;
        }, z.ZodTypeAny, "passthrough">[];
    }, {
        elements: z.objectInputType<{
            type: z.ZodString;
        }, z.ZodTypeAny, "passthrough">[];
    }>, z.ZodObject<{
        mermaid: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        mermaid: string;
    }, {
        mermaid: string;
    }>]>;
    replacesOwn: z.ZodBoolean;
    tries: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    id: string;
    by: string;
    drawing: {
        elements: z.objectOutputType<{
            type: z.ZodString;
        }, z.ZodTypeAny, "passthrough">[];
    } | {
        mermaid: string;
    };
    replacesOwn: boolean;
    tries: number;
}, {
    id: string;
    by: string;
    drawing: {
        elements: z.objectInputType<{
            type: z.ZodString;
        }, z.ZodTypeAny, "passthrough">[];
    } | {
        mermaid: string;
    };
    replacesOwn: boolean;
    tries: number;
}>;
export type Wish = z.infer<typeof WishSchema>;
export declare class BoardFolder {
    #private;
    constructor(root: string, isThere: (board: string) => boolean);
    read(board: string): Drawing | null;
    readFiles(board: string): BoardFile[];
    keep(board: string, drawing: Drawing): void;
    keepFile(board: string, file: BoardFile): void;
    wishedFor(): string[];
    readWishes(board: string): Wish[];
    keepWishes(board: string, wishes: readonly Wish[]): void;
    dropFile(board: string, file: string): void;
    move(from: string, to: string): void;
    drop(board: string): void;
}
export {};
