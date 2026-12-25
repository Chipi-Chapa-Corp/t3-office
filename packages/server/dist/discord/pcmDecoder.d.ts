export declare function spawnPcm48kStereoDecoder(inputFormat?: readonly string[]): import("child_process").ChildProcessByStdio<import("stream").Writable, import("stream").Readable, null>;
export declare function decodeToPcm48kStereo(encoded: Uint8Array): Promise<Uint8Array>;
