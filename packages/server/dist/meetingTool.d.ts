import type { Person } from "./launchPermissions.ts";
import { type Meetings } from "./meetings.ts";
export declare const MEETING_TOOL: {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            action: {
                type: string;
                enum: string[];
            };
            robots: {
                type: string;
                items: {
                    type: string;
                };
                minItems: number;
                maxItems: number;
                description: string;
            };
            topic: {
                type: string;
                description: string;
            };
            text: {
                type: string;
                description: string;
            };
            minutes: {
                type: string;
                description: string;
            };
        };
        required: string[];
        additionalProperties: boolean;
    };
};
export declare function holdMeeting(meetings: Meetings, person: Person, args: unknown): Promise<{
    ok: boolean;
    errorMessage: string;
    data?: undefined;
} | {
    ok: boolean;
    data: {
        topic: string;
        robots: {
            name: string;
            state: "failed" | "listening" | "answering" | "busy";
        }[];
        chat: string[];
        isRoundOver: boolean;
    };
    errorMessage?: undefined;
} | {
    ok: boolean;
    data: {
        note: string;
        minutes?: undefined;
    };
    errorMessage?: undefined;
} | {
    ok: boolean;
    data: {
        minutes: string | null;
        note?: undefined;
    };
    errorMessage?: undefined;
}>;
