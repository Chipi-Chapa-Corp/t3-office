import type { AvatarState, Meeting, OfficeLayout, OfficeZone, PlacedFurniture } from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";
import type { Person } from "./launchPermissions.ts";
export declare const MAX_ROBOTS = 6;
export interface MeetingsOffice {
    layout(): OfficeLayout;
    furniture(): readonly PlacedFurniture[];
    avatars(): readonly AvatarState[];
    adapterOf(hostId: string): T3HostAdapter;
    mayWrite(person: Person, zone: OfficeZone): boolean;
    attachNote(hostId: string, threadId: string, note: string): void;
    onChange(): void;
}
export interface MeetingCall {
    readonly convener: Person;
    readonly topic: string;
    readonly names: readonly string[];
    readonly tableId: string | null;
}
export declare class Meetings {
    #private;
    constructor(office: MeetingsOffice);
    convene({ convener, topic, names, tableId }: MeetingCall): Meeting;
    listFor(person: Person): Meeting[];
    say(person: Person, meetingId: string, text: string): void;
    dismiss(person: Person, meetingId: string, wantsMinutes: boolean): Promise<string | null>;
    tick(now?: number): void;
}
