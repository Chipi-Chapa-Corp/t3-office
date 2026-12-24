import { z } from "zod";
import { readRequestBody } from "../requestBody.js";
export function createDiscordConfig(clientId = process.env.DISCORD_CLIENT_ID, clientSecret = process.env.DISCORD_CLIENT_SECRET) {
    if (!clientId?.trim() || !clientSecret?.trim())
        return null;
    return { clientId: clientId.trim(), clientSecret: clientSecret.trim() };
}
const codeRequest = z.object({ code: z.string().trim().min(1) });
const tokenResponse = z.object({ access_token: z.string().min(1) });
export async function readDiscordCode(req) {
    try {
        const body = await readRequestBody(req, 8192);
        return body === null ? null : codeRequest.parse(JSON.parse(body)).code;
    }
    catch {
        return null;
    }
}
export async function exchangeDiscordCode({ clientId, clientSecret, code, redirectUri, }) {
    const params = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
    });
    if (redirectUri) {
        params.set("redirect_uri", redirectUri);
    }
    const response = await fetch("https://discord.com/api/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params,
        signal: AbortSignal.timeout(10_000),
        redirect: "error",
    });
    if (!response.ok)
        throw new Error("Discord rejected the token exchange");
    return tokenResponse.parse(await response.json());
}
