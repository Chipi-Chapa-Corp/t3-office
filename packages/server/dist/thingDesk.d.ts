import { type ClientMessage, type DriveThing, type FurnitureKind, type ServerMessage, type ThingRequest, type ThingSignal, type ThingState } from "@t3-office/protocol";
import type { OfficeState } from "./officeState.ts";
import { ThingRegistry } from "./thingRegistry.ts";
export declare class ThingDesk {
    #private;
    readonly things: ThingRegistry;
    constructor(directory: string | null, office: OfficeState, broadcast: (message: ServerMessage) => void, keepJpeg: (bytes: Uint8Array) => string);
    get all(): ThingState[];
    needsFreeHands({ type }: ClientMessage): boolean;
    isRiding(avatarId: string): boolean;
    handsOut(kind: FurnitureKind): boolean;
    isAbout(message: ClientMessage): message is ThingRequest | ThingSignal | DriveThing;
    handle(request: ThingRequest | ThingSignal | DriveThing, avatarId: string, reply: (message: ServerMessage) => void): void;
    leave(avatarId: string): void;
    lendFrom(furniture: FurnitureKind, avatarId: string): string | null;
    tidy(): void;
    stop(): void;
}
