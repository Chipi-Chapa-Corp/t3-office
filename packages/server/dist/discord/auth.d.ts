import type http from "node:http";
export declare const SESSION_COOKIE_NAME = "t3_office_session";
export interface VerifiedDiscordSession {
    readonly userId: string;
    readonly displayName: string;
    readonly voiceSource: "discord" | "browser";
    readonly exp: number;
}
export declare function timingSafeEqualString(a: string, b: string): boolean;
export declare function deriveAppSecret(purpose: string, ...seeds: ReadonlyArray<string | undefined>): string;
export declare function signDiscordSession(input: Omit<VerifiedDiscordSession, "exp">, secret: string, ttlMs?: number): string;
export declare function verifyDiscordSessionToken(token: string | null | undefined, secret: string): VerifiedDiscordSession | null;
export declare function createOAuthState(secret: string): string;
export declare function verifyOAuthState(state: string | null | undefined, secret: string): boolean;
export declare function parseCookieValue(req: http.IncomingMessage, name: string): string | null;
export declare function extractSessionTokenFromRequest(req: http.IncomingMessage, url: URL): string | null;
export declare function isSecureRequest(req: http.IncomingMessage, publicOrigin: string | null): boolean;
export declare function buildSessionCookieHeader(token: string, secure: boolean): string;
export declare function buildClearSessionCookieHeader(secure: boolean): string;
export interface DiscordUserVerificationResult {
    readonly ok: true;
    readonly userId: string;
    readonly displayName: string;
}
export interface DiscordUserVerificationError {
    readonly ok: false;
    readonly status: number;
    readonly code: "not_in_guild" | "discord_error" | "no_bot_guilds";
    readonly message: string;
}
export declare class DiscordGuildAccessGuard {
    #private;
    constructor(options: {
        readonly botToken: string;
        readonly fallbackGuildId?: string | null;
        readonly getLiveBotGuildIds?: () => readonly string[];
        readonly isLiveBotMember?: (userId: string) => boolean;
    });
    getAllowedGuildIds(): Promise<Set<string>>;
    verifyUserFromAccessToken(accessToken: string): Promise<DiscordUserVerificationResult | DiscordUserVerificationError>;
    isUserAllowed(userId: string): Promise<boolean>;
}
