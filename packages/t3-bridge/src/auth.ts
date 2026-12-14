import crypto from "node:crypto";
import { z } from "zod";

const GRANT_TYPE = "urn:ietf:params:oauth:grant-type:token-exchange";
const BOOTSTRAP_TOKEN_TYPE = "urn:t3:params:oauth:token-type:environment-bootstrap";
const ACCESS_TOKEN_TYPE = "urn:ietf:params:oauth:token-type:access_token";
const REDIRECT_URI = "http://127.0.0.1/callback";

const AccessTokenResultSchema = z.object({
  access_token: z.string().min(1),
});

const McpRegisterResultSchema = z.object({
  client_id: z.string().min(1),
});

const McpApprovalResultSchema = z.object({
  csrfToken: z.string().optional(),
  oneClickAccess: z.array(z.string()).optional(),
});

const McpDecisionResultSchema = z.object({
  redirectTo: z.string().min(1),
});

const ACCESS_PREFERENCE = [
  "full-access",
  "auto",
  "auto-accept-edits",
  "approval-required",
  "read-only",
] as const;

export interface ParsedPairingInput {
  readonly baseUrl: string;
  readonly rawToken: string;
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const raw = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (raw.length === 0) {
    return true;
  }
  const normalized = raw.startsWith("::ffff:") ? raw.slice(7) : raw;
  if (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized.endsWith(".local") ||
    normalized === "0.0.0.0" ||
    normalized === "::1"
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(normalized);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    const c = Number(ipv4Match[3]);
    const d = Number(ipv4Match[4]);
    if (a <= 255 && b <= 255 && c <= 255 && d <= 255) {
      if (a === 127 || a === 10 || a === 0) return true;
      if (a === 192 && b === 168) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
    }
  }
  return false;
}

export function parsePairingLink(
  input: string,
  defaultBaseUrl = "http://127.0.0.1:3773",
): ParsedPairingInput {
  let trimmed = input.trim();
  if (/^t3(?:code|nitro):\/\//i.test(trimmed)) {
    const deepLink = new URL(trimmed);
    const unwrapped =
      deepLink.searchParams.get("pairingUrl")?.trim() ??
      deepLink.searchParams.get("url")?.trim() ??
      "";
    if (unwrapped.length === 0) {
      throw new Error("Pairing deep link is missing a pairingUrl parameter.");
    }
    trimmed = unwrapped;
  }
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

  const hostParam = url.searchParams.get("host")?.trim();
  let baseUrl = url.origin;
  if (hostParam) {
    const parsedHost = new URL(hostParam);
    if (parsedHost.protocol !== "http:" && parsedHost.protocol !== "https:") {
      throw new Error("Pairing link host parameter must be an HTTP(S) URL.");
    }
    baseUrl = parsedHost.origin;
  }

  return {
    baseUrl,
    rawToken: rawToken.trim(),
  };
}

async function mintMcpAccessToken(options: {
  baseUrl: string;
  envToken: string | null;
  rawCode: string;
  clientLabel: string;
}): Promise<string | null> {
  const { baseUrl, envToken, rawCode, clientLabel } = options;

  const regRes = await fetch(`${baseUrl}/oauth/mcp/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: clientLabel,
      redirect_uris: [REDIRECT_URI],
      token_endpoint_auth_method: "none",
    }),
  });
  if (!regRes.ok) {
    return null;
  }
  const regParsed = McpRegisterResultSchema.safeParse(await regRes.json());
  if (!regParsed.success) {
    return null;
  }

  const clientId = regParsed.data.client_id;
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const state = crypto.randomBytes(16).toString("base64url");
  const resource = `${baseUrl}/mcp`;

  const authorization = {
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    resource,
  };

  let decisionPayload:
    | { _tag: "browser-session"; access: string; csrfToken: string }
    | { _tag: "pairing-code"; access: string; code: string }
    | null = null;

  if (envToken) {
    const approvalRes = await fetch(`${baseUrl}/oauth/mcp/approval`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${envToken}`,
      },
      body: JSON.stringify(authorization),
    });
    if (approvalRes.ok) {
      const approvalParsed = McpApprovalResultSchema.safeParse(await approvalRes.json());
      if (approvalParsed.success && approvalParsed.data.csrfToken) {
        const available = approvalParsed.data.oneClickAccess ?? [];
        const access =
          ACCESS_PREFERENCE.find((level) => available.includes(level)) ?? "full-access";
        decisionPayload = {
          _tag: "browser-session",
          access,
          csrfToken: approvalParsed.data.csrfToken,
        };
      }
    }
  }

  if (!decisionPayload) {
    decisionPayload = {
      _tag: "pairing-code",
      access: "full-access",
      code: rawCode,
    };
  }

  const decisionHeaders: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (envToken) {
    decisionHeaders.Authorization = `Bearer ${envToken}`;
  }

  const decisionRes = await fetch(`${baseUrl}/oauth/mcp/decision`, {
    method: "POST",
    headers: decisionHeaders,
    body: JSON.stringify({
      authorization,
      decision: decisionPayload,
    }),
  });
  if (!decisionRes.ok) {
    return null;
  }
  const decisionParsed = McpDecisionResultSchema.safeParse(await decisionRes.json());
  if (!decisionParsed.success) {
    return null;
  }

  const redirectUrl = new URL(decisionParsed.data.redirectTo);
  const authCode = redirectUrl.searchParams.get("code");
  if (!authCode) {
    return null;
  }

  const tokenForm = new URLSearchParams({
    grant_type: "authorization_code",
    code: authCode,
    redirect_uri: REDIRECT_URI,
    client_id: clientId,
    code_verifier: verifier,
    resource,
  });
  const tokenRes = await fetch(`${baseUrl}/oauth/mcp/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenForm.toString(),
  });
  if (!tokenRes.ok) {
    return null;
  }
  const tokenParsed = AccessTokenResultSchema.safeParse(await tokenRes.json());
  return tokenParsed.success ? tokenParsed.data.access_token : null;
}

export interface ResolvedT3Credentials {
  readonly baseUrl: string;
  readonly accessToken: string;
  readonly mcpToken: string | null;
  readonly suggestedName: string | null;
}

export async function resolveT3Credentials(options: {
  baseUrl: string;
  rawToken: string;
  clientLabel?: string;
}): Promise<ResolvedT3Credentials> {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const clientLabel = options.clientLabel ?? "T3 Office";
  let accessToken = options.rawToken;
  let exchangedEnvToken: string | null = null;

  try {
    const form = new URLSearchParams({
      grant_type: GRANT_TYPE,
      subject_token: options.rawToken,
      subject_token_type: BOOTSTRAP_TOKEN_TYPE,
      requested_token_type: ACCESS_TOKEN_TYPE,
      client_label: clientLabel,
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
        exchangedEnvToken = accessToken;
      }
    }
  } catch {
    accessToken = options.rawToken;
  }

  let mcpToken: string | null = null;
  try {
    mcpToken = await mintMcpAccessToken({
      baseUrl,
      envToken: exchangedEnvToken ?? accessToken,
      rawCode: options.rawToken,
      clientLabel,
    });
  } catch {
    mcpToken = null;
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

  return { baseUrl, accessToken, mcpToken, suggestedName };
}
