import type { IncomingMessage } from "node:http";
interface DiscordCredentials {
    readonly clientId: string;
    readonly clientSecret: string;
}
export declare function createDiscordConfig(clientId?: string | undefined, clientSecret?: string | undefined): DiscordCredentials | null;
export declare function readDiscordCode(req: IncomingMessage): Promise<string | null>;
export declare function exchangeDiscordCode({ clientId, clientSecret, code, redirectUri, }: DiscordCredentials & {
    readonly code: string;
    readonly redirectUri?: string;
}): Promise<{
    access_token: string;
}>;
export {};
