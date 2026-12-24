import type { Person } from "./launchPermissions.ts";
import { type RobotCalls } from "./robotCalls.ts";
export declare const CALL_PERSON_TOOL: {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            threadId: {
                type: string;
                description: string;
            };
            person: {
                type: string;
                description: string;
            };
            about: {
                type: string;
                description: string;
            };
            context: {
                type: string;
                description: string;
            };
            choices: {
                type: string;
                items: {
                    type: string;
                };
                maxItems: number;
                description: string;
            };
        };
        required: string[];
        additionalProperties: boolean;
    };
};
export declare function callPerson(robotCalls: RobotCalls, people: readonly Person[], hostId: string, args: unknown): Promise<{
    ok: boolean;
    errorMessage: string;
    data?: undefined;
} | {
    ok: boolean;
    data: {
        peopleHere?: string[] | undefined;
        note: string;
        status: "answered";
        answer: string;
    } | {
        peopleHere?: string[] | undefined;
        note: string;
        status: "later" | "no_answer" | "not_here" | "do_not_disturb" | "no_room" | "interrupted";
    } | {
        peopleHere?: string[] | undefined;
        note: string;
        status: "waiting" | "busy";
    } | {
        peopleHere?: string[] | undefined;
        note: string;
        status: "too_often";
        retryInSeconds: number;
    };
    errorMessage?: undefined;
}>;
