import type { Ask, AskAnswers, AvatarState, OfficeLayout, PlacedFurniture, RobotCall, ZoneAsk } from "@t3-office/protocol";
import type { Person } from "./launchPermissions.ts";
export declare const UNNOTICED_MS = 45000;
export declare const VISIT_MS = 180000;
export declare const SETTLED_MS = 3000;
export declare const ASK_REFRESH_MS = 4000;
export declare const QUICK_ANSWER_MS = 45000;
export declare const CALL_LASTS_MS = 600000;
export declare const AWAY_MS = 60000;
export declare const CALL_PAUSE_MS = 300000;
export declare const LATER_PAUSE_MS = 1800000;
export declare const MAX_CALLS_PER_PERSON = 3;
export type CallOutcome = {
    readonly status: "answered";
    readonly answer: string;
} | {
    readonly status: "later" | "no_answer" | "not_here" | "do_not_disturb" | "no_room" | "interrupted";
};
export type CallResult = CallOutcome | {
    readonly status: "waiting" | "busy";
} | {
    readonly status: "too_often";
    readonly retryInSeconds: number;
};
export interface PersonCall {
    readonly hostId: string;
    readonly threadId: string;
    readonly person: Person;
    readonly about: string;
    readonly context: string;
    readonly choices: readonly string[];
}
export interface RobotCallsOffice {
    layout(): OfficeLayout;
    furniture(): readonly PlacedFurniture[];
    avatars(): readonly AvatarState[];
    ownerOf(hostId: string): AvatarState | null;
    angleOf(avatar: AvatarState): number;
    isRiding(avatar: AvatarState): boolean;
    listAsks(hostId: string, threadId: string): Promise<readonly Ask[]>;
    answerAsk(hostId: string, threadId: string, askId: string, answers: AskAnswers): Promise<void>;
    tell(hostId: string, threadId: string, text: string): Promise<void>;
    onChange(): void;
}
export declare class RobotCalls {
    #private;
    constructor(office: RobotCallsOffice);
    notice(hostId: string, threadId: string, pendingRequestCount: number, now?: number): Promise<void>;
    callPerson({ hostId, threadId, person, about, context, choices }: PersonCall, now?: number): Promise<CallResult>;
    close(): Promise<void>;
    list(): RobotCall[];
    asksFor(personId: string): ZoneAsk[];
    answer(personId: string, askId: string, answers: AskAnswers): Promise<void>;
    sendBack(personId: string, askId: string): void;
    tick(now?: number): void;
}
