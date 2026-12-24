export type IntercomChimeKind = "wake" | "ack" | "cancel" | "error";
export declare function downsample48kStereoTo16kMono(pcm48kStereo: Uint8Array): Uint8Array;
export declare function computePcm16Rms(pcm16: Uint8Array): number;
export declare function generateIntercomChimePcm48kStereo(kind: IntercomChimeKind): Uint8Array;
export declare function cleanTextForSpeech(raw: string): string;
