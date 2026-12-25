import type { Gong } from "./gong.ts";
export declare const RELEASE_TOOL: {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            title: {
                type: string;
                description: string;
            };
            line: {
                type: string;
                description: string;
            };
        };
        required: string[];
        additionalProperties: boolean;
    };
};
export declare function announceRelease(gong: Pick<Gong, "announce">, by: string, args: unknown): {
    ok: false;
    errorMessage: string;
    data?: undefined;
} | {
    errorMessage?: undefined;
    ok: true;
    data: {
        release: {
            id: string;
            title: string;
            line: string;
            by: string;
            at: number;
        };
        note: string;
    };
};
