export declare const releasesDir: string;
export declare function readRelease(name: "current" | "next"): string | null;
export declare function writeAtomically(name: string, content: string): void;
export declare function distOf(release: string | null): string;
