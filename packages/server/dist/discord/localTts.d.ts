import { Readable } from "node:stream";
declare class OfficeVoice {
    #private;
    constructor(onExit: () => void);
    say(text: string): Readable;
    stop(): void;
}
export declare function warmUpLocalSpeech(): OfficeVoice;
export declare function stopLocalSpeech(): void;
type OpenVoice<Sound> = (signal: AbortSignal) => Promise<Sound>;
export declare function openFirstVoice<Sound>(openMain: OpenVoice<Sound>, openBackup: OpenVoice<Sound>, signal: AbortSignal, turnToSpeak?: Promise<void>): Promise<Sound>;
export declare function streamSpeechLocally(text: string, signal: AbortSignal): Promise<Readable>;
export declare function openOfficeVoicePcm48kStereoStream(text: string, signal: AbortSignal): Promise<Readable>;
export declare function synthesizeBackupSpeech(text: string): Promise<{
    mimeType: string;
    bytes: Uint8Array;
}>;
export {};
