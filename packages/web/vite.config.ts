import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { bakeCat } from "./bake/bakeCat.ts";
import { bakePack } from "./bake/bakeModels.ts";
import { venuePacks } from "./bake/venuePacks.ts";
import { CAT_PACK } from "./src/lib/cat/catPack.ts";
import { packSheet } from "./src/lib/world/patterns/patternPack.ts";
import { paintPatterns } from "./src/lib/world/patterns/patterns.ts";
import { packOf, SHEET_NAMES, SHEETS, TEXTURE_PACK, TEXTURES } from "./src/lib/world/patterns/sheet.ts";
import { paintTextures } from "./src/lib/world/patterns/textures.ts";
import { MODEL_PACKS, type PackName } from "./src/lib/models/modelKeys.ts";

function computeAssetsHash(publicDir: string): string {
  const hash = crypto.createHash("sha256");
  for (const pack of modelPacks.values()) hash.update(pack);
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        hash.update(path.relative(publicDir, full));
        hash.update(fs.readFileSync(full));
      }
    }
  };
  walk(path.join(publicDir, "models"));
  walk(path.join(publicDir, "textures"));
  walk(path.join(publicDir, "sounds"));
  return hash.digest("hex").slice(0, 12);
}

const packNames = Object.keys(MODEL_PACKS) as PackName[];
const painted = paintPatterns();
const modelPacks: ReadonlyMap<string, Uint8Array> = new Map([
  ...(await Promise.all(packNames.map(async (name) => [`models/${name}.bin`, await bakePack(name)] as const))),
  [CAT_PACK, await bakeCat()],
  [TEXTURE_PACK, packSheet(TEXTURES, paintTextures())],
  ...SHEET_NAMES.map((name) => [packOf(name), packSheet(SHEETS[name], painted[name])] as const),
]);
const assetVersion = computeAssetsHash(path.resolve(import.meta.dirname, "public"));

function serveModelPacks(): Plugin {
  return {
    name: "serve-model-packs",
    generateBundle() {
      for (const [fileName, source] of modelPacks) this.emitFile({ type: "asset", fileName, source });
    },
    configureServer(server) {
      server.watcher.on("change", (file) => {
        if (file.endsWith(".glb")) void server.restart();
      });
      server.middlewares.use((request, response, next) => {
        const pack = modelPacks.get(request.url!.slice(1).split("?")[0]!);
        if (pack) response.end(pack);
        else next();
      });
    },
  };
}

const EXCALIDRAW_FONTS = path.join(path.dirname(createRequire(import.meta.url).resolve("@excalidraw/excalidraw")), "fonts");
const CHINESE_FONT = "Xiaolai";

function serveExcalidrawFonts(): Plugin {
  const fonts = fs
    .readdirSync(EXCALIDRAW_FONTS)
    .filter((family) => family !== CHINESE_FONT)
    .flatMap((family) => fs.readdirSync(path.join(EXCALIDRAW_FONTS, family)).map((name) => `${family}/${name}`));
  return {
    name: "serve-excalidraw-fonts",
    generateBundle() {
      for (const font of fonts) this.emitFile({ type: "asset", fileName: `assets/excalidraw/fonts/${font}`, source: fs.readFileSync(path.join(EXCALIDRAW_FONTS, font)) });
    },
    configureServer(server) {
      server.middlewares.use("/assets/excalidraw/fonts/", (request, response, next) => {
        const font = fonts.find((name) => request.url === `/${name}`);
        if (font) response.end(fs.readFileSync(path.join(EXCALIDRAW_FONTS, font)));
        else next();
      });
    },
  };
}

function emitFrontendBuildManifest(): Plugin {
  return {
    name: "emit-frontend-build-manifest",
    apply: "build",
    generateBundle(_options, bundle) {
      let entryJs: string | null = null;
      const cssFiles: string[] = [];
      const hash = crypto.createHash("sha256");
      hash.update(assetVersion);

      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type === "chunk") {
          hash.update(fileName);
          if (output.isEntry && output.name === "index") {
            entryJs = `/${fileName.replace(/^\/+/, "")}`;
            hash.update(output.code);
          }
        } else if (output.type === "asset" && fileName.endsWith(".css")) {
          cssFiles.push(`/${fileName.replace(/^\/+/, "")}`);
          hash.update(fileName);
          hash.update(typeof output.source === "string" ? output.source : Buffer.from(output.source));
        }
      }

      if (!entryJs) return;
      const buildId = hash.digest("hex").slice(0, 12);
      this.emitFile({
        type: "asset",
        fileName: "build-manifest.json",
        source: JSON.stringify({ buildId, assetVersion, entryJs, cssFiles }, null, 2),
      });
    },
  };
}

function runEarlyScriptFirst(): Plugin {
  let base: string;
  return {
    name: "run-early-script-first",
    apply: "build",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post",
      handler(_html, { bundle }) {
        const early = Object.values(bundle!).find((output) => output.type === "chunk" && output.isEntry && output.name === "early")!;
        return [{ tag: "script", attrs: { type: "module", async: true, crossorigin: true, src: base + early.fileName }, injectTo: "head-prepend" }];
      },
    },
  };
}

export default defineConfig({
  define: {
    __ASSET_VERSION__: JSON.stringify(assetVersion),
  },
  plugins: [react(), serveModelPacks(), venuePacks(), serveExcalidrawFonts(), emitFrontendBuildManifest(), runEarlyScriptFirst()],
  esbuild: { charset: "ascii" },
  build: {
    target: ["chrome110", "edge110", "firefox115", "safari16"],
    rollupOptions: {
      input: { index: path.resolve(import.meta.dirname, "index.html"), early: path.resolve(import.meta.dirname, "src/early.ts") },
      preserveEntrySignatures: "exports-only",
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three/")) return "vendor-three";
          if (id.includes("node_modules/react/") || id.includes("node_modules/react-dom/")) {
            return "vendor-react";
          }
          if (
            id.includes("node_modules/react-markdown/") ||
            id.includes("node_modules/remark-") ||
            id.includes("node_modules/unified/") ||
            id.includes("node_modules/mdast-") ||
            id.includes("node_modules/micromark")
          ) {
            return "vendor-markdown";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:4100",
      "/ws": {
        target: "ws://127.0.0.1:4100",
        ws: true,
      },
    },
  },
});
