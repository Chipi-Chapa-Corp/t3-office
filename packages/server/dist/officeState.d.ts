import { type AvatarState, type EnterElsewhere, type Facing, type FurnitureKind, type HeldDrink, type OfficeLayout, type OfficeZone, type Perch, type Stance, type VoiceSourceKind } from "@t3-office/protocol";
import type { HostRegistry } from "./hostRegistry.ts";
import { LookBook } from "./lookBook.ts";
export declare class OfficeState {
    #private;
    constructor(hosts: HostRegistry, onAgentDropped?: (carrier: AvatarState, zoneId: string) => void, looks?: LookBook);
    rebuildLayout(reanchorFurniture?: (prevLayout: OfficeLayout, nextLayout: OfficeLayout) => ReadonlyMap<string, {
        readonly dx: number;
        readonly dy: number;
    }>, minHallwayWidth?: number): OfficeLayout;
    getLayout(): OfficeLayout;
    getAvatars(): AvatarState[];
    getAvatar(id: string): AvatarState | null;
    getZoneById(zoneId: string): OfficeZone | null;
    addAvatar(options: {
        id: string;
        name: string;
        color?: string;
        voiceSource?: VoiceSourceKind;
        externalUserId?: string;
    }): AvatarState;
    getSignedInAvatars(): {
        externalUserId: string;
        avatar: AvatarState;
    }[];
    restoreAvatar(externalUserId: string, saved: AvatarState): void;
    moveAvatar(id: string, x: number, y: number, facing: Facing, elev?: number, floor?: number, perch?: Perch | null): AvatarState | null;
    enterElsewhere(id: string, { place, copy, at }: EnterElsewhere): AvatarState | null;
    leaveElsewhere(id: string): AvatarState | null;
    sitAvatar(id: string, furnitureId: string | null, x: number, y: number, rotation: number | null, seatSlot?: number | null): AvatarState | null;
    takeStance(id: string, stance: Stance): AvatarState | null;
    stepToBoard(id: string, board: string | null): AvatarState | null;
    setReading(id: string, isReading: boolean): AvatarState | null;
    setHoldingPtt(id: string, active: boolean): AvatarState | null;
    changeLook(id: string, look: string): AvatarState | null;
    setDoNotDisturb(id: string, active: boolean): AvatarState | null;
    isNewToWardrobe(id: string): boolean;
    noticeWardrobe(id: string): void;
    setSmoking(id: string, active: boolean): AvatarState | null;
    setTyping(id: string, active: boolean): AvatarState | null;
    setCarriedFurniture(id: string, kind: FurnitureKind | null): AvatarState | null;
    setCarriedAgent(id: string, zoneId: string | null): AvatarState | null;
    setHoldingMop(id: string, active: boolean): AvatarState | null;
    emptyHands(id: string): AvatarState | null;
    canMove(id: string, now?: number): boolean;
    flingAvatar(id: string, fallsForward: boolean, now?: number): {
        readonly avatar: AvatarState;
        readonly droppedKind: FurnitureKind | null;
        readonly droppedAgentZoneId: string | null;
    } | null;
    isStunned(id: string, now?: number): boolean;
    stunAvatar(id: string, untilMs: number, fallsForward?: boolean): {
        readonly avatar: AvatarState;
        readonly droppedKind: FurnitureKind | null;
        readonly droppedAgentZoneId: string | null;
    } | null;
    giveDrink(id: string, drink: HeldDrink | null): AvatarState | null;
    setDrinkState(id: string, active: boolean, sipsLeft?: number): AvatarState | null;
    startDrinkSip(id: string): {
        avatar: AvatarState;
        finished: boolean;
    } | null;
    finishDrinkSip(id: string): AvatarState | null;
    setPersonalT3(id: string, hostId: string | null): AvatarState | null;
    removeAvatar(id: string): boolean;
}
