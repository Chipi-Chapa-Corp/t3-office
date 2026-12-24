export declare function warmUpLocalRecognition(): Promise<void>;
export declare function transcribeSpeechLocally(pcm16: Uint8Array): Promise<string>;
export declare function transcribeTermsLocally(pcm16: Uint8Array, signal: AbortSignal): Promise<string>;
