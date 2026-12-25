import { type Course, type Departure, type Landing, type OfficeLayout, type ThingState } from "@t3-office/protocol";
export declare const HOLDER_GRACE_MS = 60000;
export declare const ABANDONED_AFTER_MS: number;
export declare const REFILLED_AFTER_MS: number;
export declare const MOST_LYING: Readonly<Record<string, number>>;
export interface Surroundings {
    readonly layout: OfficeLayout;
    isPresent(avatarId: string): boolean;
    isWatched(id: string): boolean;
}
export declare class ThingRegistry {
    #private;
    constructor(filePath: string | null, now?: () => number);
    list(): ThingState[];
    get(id: string): ThingState | null;
    heldBy(avatarId: string): ThingState | null;
    take(id: string, avatarId: string, isUsed: boolean): ThingState | null;
    give(id: string, avatarId: string, friend: string): ThingState | null;
    use({ id, isUsed, step }: Pick<ThingState, "id" | "step"> & {
        readonly isUsed: boolean;
    }, avatarId: string): ThingState | null;
    wear(id: string, avatarId: string, isWorn: boolean): ThingState | null;
    write({ id, note }: {
        readonly id: string;
        readonly note: string;
    }, avatarId: string): ThingState | null;
    snap({ id, photo, picture, ...landing }: Landing & Pick<ThingState, "id"> & {
        readonly photo: string;
        readonly picture: string;
    }, avatarId: string): ThingState | null;
    finish({ id, departure }: Pick<ThingState, "id"> & {
        readonly departure: Departure;
    }, avatarId: string): ThingState | null;
    water({ id, ids }: {
        readonly id: string;
        readonly ids: readonly string[];
    }, avatarId: string): string[];
    release(id: string): void;
    bringBack(id: string, avatarId: string): string[];
    put({ id, ...landing }: Landing & Pick<ThingState, "id">, avatarId: string): ThingState | null;
    drive({ id, isSouth, course }: {
        readonly id: string;
        readonly isSouth: boolean;
        readonly course: Course;
    }, avatarId: string): boolean;
    leaveBehind(avatarId: string): ThingState | null;
    kick({ id, ...landing }: Landing & Pick<ThingState, "id">): ThingState | null;
    count({ id, ...landing }: Landing & Pick<ThingState, "id">): ThingState | null;
    make({ id, what, isKept, ...landing }: Landing & Pick<ThingState, "id"> & {
        readonly what: string;
        readonly isKept: boolean;
    }, avatarId: string): ThingState | null;
    share({ id, kind, part, ...landing }: Landing & Pick<ThingState, "id"> & {
        readonly kind: string;
        readonly part: number;
    }, avatarId: string): readonly [dish: ThingState, piece: ThingState] | null;
    sendHome(surroundings: Surroundings): string[];
}
