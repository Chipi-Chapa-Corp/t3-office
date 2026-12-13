import { z } from "zod";

const GRANT_TYPE = "urn:ietf:params:oauth:grant-type:token-exchange";
const BOOTSTRAP_TOKEN_TYPE = "urn:t3:params:oauth:token-type:environment-bootstrap";
const ACCESS_TOKEN_TYPE = "urn:ietf:params:oauth:token-type:access_token";

const AccessTokenResultSchema = z.object({
  access_token: z.string().min(1),
});

export interface ParsedPairingInput {
  readonly baseUrl: string;
  readonly rawToken: string;
}

export function parsePairingLink(input: string, defaultBaseUrl = "http://127.0.0.1:3773"): ParsedPairingInput {
  const trimmed = input.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    if (trimmed.length === 0) {
      throw new Error("Paste a T3 pairing link or token.");
    }
    return { baseUrl: defaultBaseUrl.replace(/\/+$/, ""), rawToken: trimmed };
  }

  const url = new URL(trimmed);
  const hashParams = new URLSearchParams(url.hash.startsWith("#") ? url.hash.slice(1) : url.hash);
  const rawToken =
    hashParams.get("token") ??
    hashParams.get("code") ??
    url.searchParams.get("token") ??
    url.searchParams.get("code") ??
    "";

  if (rawToken.trim().length === 0) {
    throw new Error("Pairing link does not contain a #token= or ?token= parameter.");
  }

  return {
    baseUrl: url.origin,
    rawToken: rawToken.trim(),
  };
}

export async function resolveT3Credentials(options: {
  baseUrl: string;
  rawToken: string;
  clientLabel?: string;
}): Promise<{ baseUrl: string; accessToken: string; suggestedName: string | null }> {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  let accessToken = options.rawToken;

  try {
    const form = new URLSearchParams({
      grant_type: GRANT_TYPE,
      subject_token: options.rawToken,
      subject_token_type: BOOTSTRAP_TOKEN_TYPE,
      requested_token_type: ACCESS_TOKEN_TYPE,
      client_label: options.clientLabel ?? "T3 Office",
    });
    const exchangeRes = await fetch(`${baseUrl}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    if (exchangeRes.ok) {
      const parsed = AccessTokenResultSchema.safeParse(await exchangeRes.json());
      if (parsed.success) {
        accessToken = parsed.data.access_token;
      }
    }
  } catch {
    accessToken = options.rawToken;
  }

  let suggestedName: string | null = null;
  try {
    const metaRes = await fetch(`${baseUrl}/.well-known/t3/environment`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (metaRes.ok) {
      const meta = (await metaRes.json()) as Record<string, unknown>;
      if (typeof meta.label === "string" && meta.label.trim().length > 0) {
        suggestedName = meta.label.trim();
      } else if (typeof meta.name === "string" && meta.name.trim().length > 0) {
        suggestedName = meta.name.trim();
      }
    }
  } catch {
    suggestedName = null;
  }

  return { baseUrl, accessToken, suggestedName };
}
