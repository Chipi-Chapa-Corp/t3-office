export declare function loudnessOf(pcm16: Uint8Array): number;
export declare class VoiceLevels {
    #private;
    constructor(tell: (levels: Readonly<Record<string, number>>) => void);
    hear(speakerId: string, pcm16: Uint8Array): void;
}
