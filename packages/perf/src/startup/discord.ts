import { execFileSync } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import http2 from "node:http2";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import WebSocket, { WebSocketServer } from "ws";
import { CLIENT_ID, GUILD_ID, USER } from "./office.ts";

export interface Network {
  readonly edgeMs: number;
  readonly originMs: number;
  readonly bytesPerMs: number;
}

export const NETWORKS = {
  fast: { edgeMs: 35, originMs: 95, bytesPerMs: 6_000 },
  average: { edgeMs: 90, originMs: 160, bytesPerMs: 1_250 },
  slow: { edgeMs: 180, originMs: 260, bytesPerMs: 250 },
} satisfies Record<string, Network>;

export interface Transfer {
  readonly path: string;
  readonly status: number;
  readonly bytes: number;
  readonly startedAt: number;
}

const RPC_DELAYS_MS = { READY: 100, AUTHORIZE: 400, AUTHENTICATE: 200, OTHER: 50 };
const EDGE_CACHED = /\.(js|css|webp|png|ogg|woff2|bin)$/;
const ACTIVITY_ORIGIN = `https://${CLIENT_ID}.discordsays.com`;
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-eval' 'nonce-discord' blob:",
  "style-src 'self' 'unsafe-inline' blob:",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  `connect-src ${ACTIVITY_ORIGIN}/ ${ACTIVITY_ORIGIN.replace("https", "wss")}/ data: blob:`,
  "media-src 'self' blob: data:",
  "worker-src 'self' blob:",
].join("; ");

const CLIENT_PAGE = `<!doctype html><title>Discord client</title>
<style>body,iframe{margin:0;border:0;width:100vw;height:100vh;display:block}</style>
<script>
const delays = ${JSON.stringify(RPC_DELAYS_MS)};
const answers = {
  AUTHORIZE: { code: "code" },
  AUTHENTICATE: {
    access_token: "access", expires: "", scopes: ["identify", "guilds", "rpc.voice.read"],
    application: { id: "${CLIENT_ID}", name: "office", description: "" },
    user: ${JSON.stringify({ ...USER, discriminator: "0", public_flags: 0 })},
  },
};
addEventListener("message", ({ source, origin, data: [opcode, payload] }) => {
  const reply = (kind, frame) => setTimeout(() => source.postMessage([1, frame], origin), delays[kind] ?? delays.OTHER);
  if (opcode === 0) {
    reply("READY", { cmd: "DISPATCH", evt: "READY", nonce: null, data: { v: 1, config: { api_endpoint: origin, environment: "test" } } });
  } else if (opcode === 1) {
    reply(payload.cmd, { cmd: payload.cmd, nonce: payload.nonce, evt: null, data: answers[payload.cmd] ?? { evt: payload.evt } });
  }
});
function launchActivity() {
  const frame = document.createElement("iframe");
  frame.allow = "autoplay; microphone";
  frame.src = "${ACTIVITY_ORIGIN}/?instance_id=i-1&channel_id=channel&guild_id=${GUILD_ID}&frame_id=frame&platform=desktop";
  document.body.append(frame);
}
</script>`;

function selfSignedCertificate(): { readonly key: Buffer; readonly cert: Buffer } {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "t3-office-tls-"));
  const key = path.join(directory, "key.pem");
  const cert = path.join(directory, "cert.pem");
  execFileSync(
    "openssl",
    ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=discord.com", "-keyout", key, "-out", cert],
    { stdio: "ignore" },
  );
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class FakeDiscord {
  readonly transfers: Transfer[] = [];
  readonly #edgeCache = new Set<string>();
  readonly #officePort: number;
  readonly #network: Network;
  readonly #server: http2.Http2SecureServer;
  readonly publicKeyHash: string;
  #linkFreeAt = 0;

  private constructor(officePort: number, network: Network) {
    this.#officePort = officePort;
    this.#network = network;
    const certificate = selfSignedCertificate();
    this.publicKeyHash = createHash("sha256")
      .update(new X509Certificate(certificate.cert).publicKey.export({ type: "spki", format: "der" }))
      .digest("base64");
    this.#server = http2.createSecureServer({ ...certificate, allowHTTP1: true });
    this.#server.on("request", (req, res) => void this.#respond(req, res));
    this.#relayWebSockets();
  }

  static async start(officePort: number, network: Network): Promise<FakeDiscord> {
    const discord = new FakeDiscord(officePort, network);
    await new Promise<void>((resolve) => discord.#server.listen(0, "127.0.0.1", resolve));
    return discord;
  }

  get port(): number {
    return (this.#server.address() as AddressInfo).port;
  }

  async #respond(req: http2.Http2ServerRequest, res: http2.Http2ServerResponse): Promise<void> {
    const host = req.headers[":authority"] ?? req.headers.host ?? "";
    if (host.startsWith("discord.com")) {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(CLIENT_PAGE);
      return;
    }
    const startedAt = Date.now();
    const target = req.url.replace(/^\/\.proxy(?=\/)/, "");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([name]) => !name.startsWith(":")));
    const upstream = await new Promise<{ readonly head: http.IncomingMessage; readonly body: Buffer }>((resolve, reject) => {
      const request = http.request(
        { port: this.#officePort, path: target, method: req.method, headers: { ...headers, host } },
        (head) => {
          const parts: Buffer[] = [];
          head.on("data", (part: Buffer) => parts.push(part));
          head.on("end", () => resolve({ head, body: Buffer.concat(parts) }));
        },
      );
      request.on("error", reject);
      request.end(Buffer.concat(chunks));
    });
    const cached = EDGE_CACHED.test(target.split("?")[0]!) && this.#edgeCache.has(target);
    this.#edgeCache.add(target);
    const { edgeMs, originMs } = this.#network;
    await sleep(Math.max(0, startedAt + (cached ? edgeMs : originMs) - Date.now()));
    const { connection: _connection, "keep-alive": _keepAlive, "transfer-encoding": _encoding, ...responseHeaders } = upstream.head.headers;
    res.writeHead(upstream.head.statusCode!, { ...responseHeaders, "content-security-policy": CONTENT_SECURITY_POLICY });
    for (let offset = 0; offset < upstream.body.length; offset += 16_384) {
      const chunk = upstream.body.subarray(offset, offset + 16_384);
      this.#linkFreeAt = Math.max(this.#linkFreeAt, performance.now()) + chunk.length / this.#network.bytesPerMs;
      const wait = this.#linkFreeAt - performance.now();
      if (wait > 1) await sleep(wait);
      res.write(chunk);
    }
    res.end();
    this.transfers.push({ path: target, status: upstream.head.statusCode!, bytes: upstream.body.length, startedAt });
  }

  #relayWebSockets(): void {
    const downstreams = new WebSocketServer({ noServer: true });
    const oneWayMs = this.#network.originMs / 2;
    this.#server.on("upgrade", (req: http.IncomingMessage, socket, head) => {
      const target = req.url!.replace(/^\/\.proxy(?=\/)/, "");
      const startedAt = Date.now();
      const headers = { cookie: req.headers.cookie ?? "", host: req.headers.host ?? "" };
      const upstream = new WebSocket(`ws://127.0.0.1:${this.#officePort}${target}`, { headers });
      const early: Array<readonly [WebSocket.RawData, boolean]> = [];
      const keep = (data: WebSocket.RawData, binary: boolean) => void early.push([data, binary]);
      upstream.on("message", keep);
      upstream.on("error", () => socket.destroy());
      socket.on("error", () => upstream.terminate());
      upstream.on("unexpected-response", (_request, response) => {
        this.transfers.push({ path: "/ws/room", status: response.statusCode!, bytes: 0, startedAt });
        setTimeout(() => socket.end(`HTTP/1.1 ${response.statusCode} Rejected\r\nConnection: close\r\n\r\n`), oneWayMs * 2);
      });
      upstream.on("open", () => {
        this.transfers.push({ path: "/ws/room", status: 101, bytes: 0, startedAt });
        setTimeout(() => {
          downstreams.handleUpgrade(req, socket, head, (downstream) => {
            const forward = (data: WebSocket.RawData, binary: boolean) =>
              void setTimeout(() => downstream.readyState === downstream.OPEN && downstream.send(data, { binary }), oneWayMs);
            upstream.off("message", keep);
            for (const [data, binary] of early) forward(data, binary);
            upstream.on("message", forward);
            downstream.on("message", (data, binary) => void setTimeout(() => upstream.readyState === upstream.OPEN && upstream.send(data, { binary }), oneWayMs));
            downstream.on("close", () => upstream.close());
            upstream.on("close", () => downstream.close());
          });
        }, oneWayMs * 2);
      });
    });
  }
}
