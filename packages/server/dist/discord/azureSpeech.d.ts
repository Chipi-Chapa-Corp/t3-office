import { Readable } from "node:stream";
export interface AzureSpeechConfig {
    readonly key: string;
    readonly region: string;
    readonly voice: string;
    readonly rate?: string;
}
export declare function buildAzureSsml(text: string, voice: string, rate?: string): string;
export declare function monoPcm16ToStereoPcm16(mono: Uint8Array): Buffer;
export declare function encodePcm16MonoToWav(pcm16: Uint8Array, sampleRate?: number): Buffer;
export declare function openAzureNeuralTtsPcm48kStereoStream(text: string, config: AzureSpeechConfig, signal?: AbortSignal): Promise<{
    readonly stream: Readable;
    readonly ttfbMs: number;
}>;
