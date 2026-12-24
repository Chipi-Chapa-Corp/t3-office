import { type GongNews, type Release } from "@t3-office/protocol";
export declare const ANNOUNCED_EVERY_MS: number;
export declare const STRUCK_EVERY_MS = 4000;
export type Announced = {
    readonly release: Release;
} | {
    readonly refusal: string;
};
export interface GongRoom {
    readonly hasGong: () => boolean;
    readonly broadcast: (news: GongNews) => void;
}
export declare class Gong {
    #private;
    constructor(file: string | null, room: GongRoom);
    get latest(): Release | null;
    strike(furnitureId: string, now?: number): boolean;
    announce(words: Pick<Release, "title" | "line" | "by">, now?: number): Announced;
    flush(): void;
}
