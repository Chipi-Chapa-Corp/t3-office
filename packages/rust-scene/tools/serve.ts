import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";

const root = new URL("..", import.meta.url).pathname;
const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".bin": "application/octet-stream",
};
const FOLDERS: Readonly<Record<string, string>> = { scenes: "scenes", pkg: "pkg" };

export async function serve(port = 0): Promise<{ readonly port: number; close(): void }> {
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url!, "http://localhost");
    const parts = pathname.split("/").filter(Boolean);
    const name = path.basename(parts.at(-1) ?? "index.html");
    const folder = parts.length > 1 ? FOLDERS[parts[0]!] : name === "player.js" ? "pkg" : "web";
    const file = folder && path.join(root, folder, name);
    if (!file || !fs.existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-embedder-policy": "require-corp",
      "cache-control": "no-store",
    });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { port: (server.address() as AddressInfo).port, close: () => server.close() };
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  const { port } = await serve(Number(process.env.PORT ?? 4180));
  console.log(`http://127.0.0.1:${port}/?engine=rust&world=crowd`);
}
