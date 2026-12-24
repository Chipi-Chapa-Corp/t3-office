export declare class VakhterThreads {
    #private;
    constructor(file: string | null);
    get(hostId: string): string | undefined;
    has(hostId: string): boolean;
    entries(): IterableIterator<[string, string]>;
    set(hostId: string, threadId: string): void;
    delete(hostId: string): void;
}
