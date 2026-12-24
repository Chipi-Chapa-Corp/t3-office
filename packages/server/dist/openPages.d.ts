import { type ClientMessage, type OpenPage, type PagesNews, type PagesRequest } from "@t3-office/protocol";
import type { PageWatch } from "@t3-office/t3-bridge";
export declare const LIST_EVERY_MS = 4000;
export declare const PICTURE_EVERY_MS: {
    readonly small: 3000;
    readonly large: 1000;
};
export interface PagesSource {
    readonly ownsHost: (socketId: string, hostId: string) => boolean;
    readonly mayRead: (socketId: string, hostId: string, threadId: string) => boolean;
    readonly list: (hostId: string, threadId: string) => Promise<readonly OpenPage[]>;
    readonly watch: (hostId: string, threadId: string, pageId: string, width: number, onPicture: (jpeg: Uint8Array) => void, onGone: () => void) => Promise<PageWatch>;
    readonly send: (socketId: string, news: PagesNews) => void;
}
export declare class OpenPages {
    #private;
    constructor(file: string | null, source: PagesSource);
    isAbout(message: ClientMessage): message is PagesRequest;
    handle(request: PagesRequest, socketId: string): void;
    leave(socketId: string): void;
    recheck(): void;
    close(): void;
}
