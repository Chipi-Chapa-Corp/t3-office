export const STANDALONE_CONNECTOR_SCRIPT = `import crypto from "node:crypto";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    if (eq !== -1) {
      out[arg.slice(2, eq)] = arg.slice(eq + 1);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      out[arg.slice(2)] = argv[++i];
    } else {
      out[arg.slice(2)] = "1";
    }
  }
  return out;
}

function parsePairing(input) {
  const trimmed = input.trim();
  const parsed = new URL(trimmed);
  const hash = parsed.hash.replace(/^#/, "");
  const hashParams = new URLSearchParams(hash);
  const rawToken =
    hashParams.get("token") ||
    parsed.searchParams.get("token") ||
    hashParams.get("pairingToken") ||
    parsed.searchParams.get("pairingToken");
  if (!rawToken) throw new Error("Pairing link is missing token parameter");
  const hostParam = parsed.searchParams.get("host");
  const baseUrl = hostParam ? new URL(hostParam).origin : parsed.origin;
  return { baseUrl, rawToken };
}

async function resolveLocalCredentials(baseUrl, rawToken, clientLabel) {
  let accessToken = rawToken;
  const ex = await fetch(\`\${baseUrl}/oauth/token\`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      subject_token: rawToken,
      subject_token_type: "urn:t3:params:oauth:token-type:pairing-bootstrap",
    }),
  }).catch(() => null);
  if (ex && ex.ok) {
    const data = await ex.json();
    if (data.access_token) accessToken = data.access_token;
  }

  let suggestedName = null;
  const envRes = await fetch(\`\${baseUrl}/.well-known/t3/environment\`, {
    headers: { Authorization: \`Bearer \${accessToken}\` },
  }).catch(() => null);
  if (envRes && envRes.ok) {
    const env = await envRes.json().catch(() => null);
    if (env && typeof env.label === "string") suggestedName = env.label;
  }

  let mcpToken = null;
  try {
    const verifier = crypto.randomBytes(32).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    const redirectUri = "http://127.0.0.1/callback";
    const reg = await fetch(\`\${baseUrl}/oauth/mcp/register\`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: clientLabel,
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    });
    if (reg.ok) {
      const { client_id } = await reg.json();
      const state = crypto.randomBytes(12).toString("hex");
      const approval = await fetch(\`\${baseUrl}/oauth/mcp/approval\`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: \`Bearer \${accessToken}\`,
        },
        body: JSON.stringify({
          clientId: client_id,
          redirectUri,
          state,
          codeChallenge: challenge,
          codeChallengeMethod: "S256",
          scope: "orchestration:read orchestration:operate",
        }),
      });
      if (approval.ok) {
        const appr = await approval.json();
        const decision = await fetch(\`\${baseUrl}/oauth/mcp/decision\`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: \`Bearer \${accessToken}\`,
          },
          body: JSON.stringify({
            clientId: client_id,
            redirectUri,
            state,
            codeChallenge: challenge,
            codeChallengeMethod: "S256",
            scope: "orchestration:read orchestration:operate",
            csrfToken: appr.csrfToken,
            decision: "approve",
            accessLevel: "full-access",
          }),
        });
        if (decision.ok) {
          const dec = await decision.json();
          const code = new URL(dec.redirectTo).searchParams.get("code");
          if (code) {
            const tok = await fetch(\`\${baseUrl}/oauth/mcp/token\`, {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                grant_type: "authorization_code",
                client_id,
                redirect_uri: redirectUri,
                code,
                code_verifier: verifier,
              }),
            });
            if (tok.ok) {
              const td = await tok.json();
              if (td.access_token) mcpToken = td.access_token;
            }
          }
        }
      }
    }
  } catch {}

  return { accessToken, mcpToken, suggestedName };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const server = (args.server || "").replace(/\\/+$/, "");
  const owner = args.owner || "User";
  const ownerId = args["owner-id"] || undefined;
  const secret = args.secret || undefined;

  let baseUrl = (args.t3 || "").replace(/\\/+$/, "");
  let rawToken = args.token || "";
  if (args.pair) {
    const parsed = parsePairing(args.pair);
    baseUrl = parsed.baseUrl;
    rawToken = parsed.rawToken;
  }

  if (!server || !baseUrl || !rawToken) {
    console.error("Usage: node t3-link.mjs --server=wss://host --pair=<T3_PAIRING_LINK> --owner=<NAME>");
    process.exit(1);
  }

  const creds = await resolveLocalCredentials(baseUrl, rawToken, \`T3 Office (\${owner})\`);
  const hostName = args.name || creds.suggestedName || \`\${owner}'s T3\`;
  const wsUrl = server.endsWith("/ws/tunnel") ? server : \`\${server}/ws/tunnel\`;

  function connect() {
    const ws = new WebSocket(wsUrl);
    const streams = new Map();

    ws.addEventListener("open", () => {
      ws.send(JSON.stringify({
        type: "tunnel_hello",
        hostName,
        ownerName: owner,
        ownerUserId: ownerId,
        secret,
      }));
    });

    ws.addEventListener("message", async (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.type === "tunnel_welcome") {
        console.log(\`[t3-office] Linked "\${hostName}" as \${owner} (id: \${msg.hostId})\`);
        return;
      }
      if (msg.type === "http_req") {
        try {
          const headers = { ...msg.headers };
          const tokenToUse = msg.path.startsWith("/mcp") && creds.mcpToken ? creds.mcpToken : creds.accessToken;
          headers.authorization = \`Bearer \${tokenToUse}\`;
          const res = await fetch(\`\${baseUrl}\${msg.path}\`, {
            method: msg.method,
            headers,
            body: msg.bodyBase64 ? Buffer.from(msg.bodyBase64, "base64") : undefined,
          });
          const body = Buffer.from(await res.arrayBuffer()).toString("base64");
          const outHeaders = {};
          res.headers.forEach((v, k) => { outHeaders[k] = v; });
          ws.send(JSON.stringify({
            type: "http_res",
            reqId: msg.reqId,
            status: res.status,
            headers: outHeaders,
            bodyBase64: body,
          }));
        } catch (err) {
          ws.send(JSON.stringify({
            type: "http_err",
            reqId: msg.reqId,
            message: err instanceof Error ? err.message : String(err),
          }));
        }
        return;
      }
      if (msg.type === "ws_open") {
        try {
          const localWsUrl = baseUrl.replace(/^http/, "ws") + msg.path;
          const localWs = new WebSocket(localWsUrl);
          localWs.binaryType = "arraybuffer";
          streams.set(msg.streamId, localWs);
          localWs.addEventListener("open", () => {
            ws.send(JSON.stringify({ type: "ws_opened", streamId: msg.streamId }));
          });
          localWs.addEventListener("message", (lev) => {
            const isBinary = lev.data instanceof ArrayBuffer;
            const buf = isBinary ? Buffer.from(lev.data) : Buffer.from(String(lev.data), "utf8");
            ws.send(JSON.stringify({
              type: "ws_frame",
              streamId: msg.streamId,
              isBinary,
              dataBase64: buf.toString("base64"),
            }));
          });
          localWs.addEventListener("close", (cev) => {
            streams.delete(msg.streamId);
            ws.send(JSON.stringify({
              type: "ws_close",
              streamId: msg.streamId,
              code: cev.code,
              reason: cev.reason,
            }));
          });
          localWs.addEventListener("error", () => {
            streams.delete(msg.streamId);
            ws.send(JSON.stringify({
              type: "ws_close",
              streamId: msg.streamId,
              code: 1011,
              reason: "Local T3 WebSocket error",
            }));
          });
        } catch (err) {
          ws.send(JSON.stringify({
            type: "ws_close",
            streamId: msg.streamId,
            code: 1011,
            reason: err instanceof Error ? err.message : "Failed to open local WS",
          }));
        }
        return;
      }
      if (msg.type === "ws_frame") {
        const localWs = streams.get(msg.streamId);
        if (!localWs || localWs.readyState !== 1) return;
        const buf = Buffer.from(msg.dataBase64, "base64");
        localWs.send(msg.isBinary ? buf : buf.toString("utf8"));
        return;
      }
      if (msg.type === "ws_close") {
        const localWs = streams.get(msg.streamId);
        if (localWs) {
          streams.delete(msg.streamId);
          localWs.close(msg.code || 1000, msg.reason || "");
        }
      }
    });

    ws.addEventListener("close", () => {
      for (const s of streams.values()) s.close();
      streams.clear();
      console.log("[t3-office] Tunnel disconnected — reconnecting in 3s...");
      setTimeout(connect, 3000);
    });
  }

  connect();
}

main().catch((err) => {
  console.error("[t3-office]", err instanceof Error ? err.message : err);
  process.exit(1);
});
`;
