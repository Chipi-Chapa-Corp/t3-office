export declare class LookBook {
    #private;
    constructor(file: string | null);
    lookOf(externalUserId: string, name: string): string;
    remember(externalUserId: string, look: string): void;
    isNewToWardrobe(externalUserId: string): boolean;
    noticeWardrobe(externalUserId: string): void;
    isUndisturbed(externalUserId: string): boolean;
    setUndisturbed(externalUserId: string, active: boolean): void;
    flush(): void;
}
