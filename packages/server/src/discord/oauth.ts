import type { IncomingMessage } from "node:http";
import { z } from "zod";

interface DiscordCredentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

export function createDiscordConfig(
  clientId = process.env.DISCORD_CLIENT_ID,
  clientSecret = process.env.DISCORD_CLIENT_SECRET,
): DiscordCredentials | null {
  if (!clientId?.trim() || !clientSecret?.trim()) return null;
  return { clientId: clientId.trim(), clientSecret: clientSecret.trim() };
}

const codeRequest = z.object({ code: z.string().trim().min(1) });
const tokenResponse = z.object({ access_token: z.string().min(1) });

export async function readDiscordCode(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > 8192) {
        req.resume();
        return null;
      }
      chunks.push(chunk);
    }
    return codeRequest.parse(JSON.parse(Buffer.concat(chunks).toString("utf8"))).code;
  } catch {
    return null;
  }
}

export async function exchangeDiscordCode({
  clientId,
  clientSecret,
  code,
  redirectUri,
}: DiscordCredentials & { readonly code: string; readonly redirectUri?: string }): Promise<{
  access_token: string;
}> {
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
  if (!response.ok) throw new Error("Discord rejected the token exchange");
  return tokenResponse.parse(await response.json());
}
