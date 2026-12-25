import type { Meeting, MeetingPlace, MeetingRobot } from "@t3-office/protocol";
export declare const MAX_FOLLOW_UPS = 2;
export interface MeetingPlan {
    readonly topic: string;
    readonly convenerId: string;
    readonly convenerName: string;
    readonly tableId: string;
    readonly robots: ReadonlyArray<Omit<MeetingRobot, "state" | "place">>;
}
export interface MeetingThreads {
    findPlace(taken: readonly MeetingPlace[]): MeetingPlace | null;
    isBusy(robot: MeetingRobot): Promise<boolean>;
    ask(robot: MeetingRobot, text: string, signal: AbortSignal): Promise<string>;
}
export declare class MeetingRoom {
    #private;
    constructor(plan: MeetingPlan, threads: MeetingThreads, onChange: () => void);
    get state(): Meeting;
    say(author: string, text: string): Promise<void>;
    inviteBusy(): Promise<void>;
    dismiss(): Promise<void>;
    writeMinutes(): Promise<string | null>;
}
