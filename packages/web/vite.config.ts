import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import react from "@vitejs/plugin-react";
import type { FrontendBuildInfo } from "@t3-office/protocol";
import { defineConfig, type Plugin, type Rollup } from "vite";
import { bakeCat } from "./bake/bakeCat.ts";
import { bakePack } from "./bake/bakeModels.ts";
import { bakePatterns } from "./bake/bakePatterns.ts";
import { venuePacks } from "./bake/venuePacks.ts";
import { MODEL_PACKS, type PackName } from "./src/lib/models/modelKeys.ts";

function computeAssetsHash(publicDir: string): string {
  const hash = crypto.createHash("sha256");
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
const packContents = [...(await Promise.all(packNames.map(async (name) => [name, await bakePack(name)] as const))), ["cat", await bakeCat()] as const, ...bakePatterns()];
const modelPacks = packContents.map(([name, source]) => ({ name, source, fileName: `assets/${name}-${crypto.createHash("sha256").update(source).digest("hex").slice(0, 8)}.bin` }));
const assetVersion = computeAssetsHash(path.resolve(import.meta.dirname, "public"));

function serveModelPacks(): Plugin {
  return {
    name: "serve-model-packs",
    generateBundle() {
      for (const { fileName, source } of modelPacks) this.emitFile({ type: "asset", fileName, source });
    },
    configureServer(server) {
      server.watcher.on("change", (file) => {
        if (file.endsWith(".glb")) void server.restart();
      });
      server.middlewares.use((request, response, next) => {
        const pack = modelPacks.find(({ fileName }) => request.url === `/${fileName}`);
        if (pack) response.end(pack.source);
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

type Bundle = Rollup.OutputBundle;

function entryNamed(bundle: Bundle, name: string): Rollup.OutputChunk {
  return Object.values(bundle).find((output): output is Rollup.OutputChunk => output.type === "chunk" && output.isEntry && output.name === name)!;
}

function chunksOf(bundle: Bundle, entry: Rollup.OutputChunk, found = new Set<Rollup.OutputChunk>()): ReadonlySet<Rollup.OutputChunk> {
  if (found.has(entry)) return found;
  found.add(entry);
  for (const file of entry.imports) chunksOf(bundle, bundle[file] as Rollup.OutputChunk, found);
  return found;
}

function describeBuild(bundle: Bundle): FrontendBuildInfo {
  const [entry, early] = [entryNamed(bundle, "index"), entryNamed(bundle, "early")];
  const chunks = [...chunksOf(bundle, entry)];
  const hash = crypto.createHash("sha256").update(assetVersion);
  for (const fileName of Object.keys(bundle).sort()) if (fileName !== "index.html") hash.update(fileName);
  const styles = chunks.flatMap(({ viteMetadata }) => [...viteMetadata!.importedCss]);
  const startFiles = [...chunks.map(({ fileName }) => fileName), early.fileName, ...styles, ...modelPacks.map(({ fileName }) => fileName)];
  return {
    buildId: hash.digest("hex").slice(0, 12),
    entryJs: `/${entry.fileName}`,
    earlyJs: `/${early.fileName}`,
    cssFiles: Object.keys(bundle).filter((file) => file.endsWith(".css")).map((file) => `/${file}`),
    startFiles: [...new Set(startFiles)].map((file) => `/${file}`),
  };
}

function openThroughVersions(): Plugin {
  let build: FrontendBuildInfo;
  return {
    name: "open-through-versions",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        build = describeBuild(bundle!);
        return {
          html: html.replace(/\s*<(script type="module"|link rel="(modulepreload|stylesheet)")[^>]*>(<\/script>)?/g, ""),
          tags: [
            { tag: "meta", attrs: { name: "build", content: JSON.stringify(build) }, injectTo: "head-prepend" },
            { tag: "script", attrs: { type: "module", async: true, crossorigin: true, src: `./${entryNamed(bundle!, "open").fileName}` }, injectTo: "head-prepend" },
          ],
        };
      },
    },
    generateBundle: {
      order: "post",
      handler() {
        this.emitFile({ type: "asset", fileName: "build-manifest.json", source: JSON.stringify({ ...build, assetVersion }, null, 2) });
      },
    },
  };
}

const [OFFICE, EARLY] = ["src/main.tsx", "src/early.ts"].map((file) => path.resolve(import.meta.dirname, file)) as [string, string];
const startModules = new Map<string, "opening" | "office">();

interface ModuleGraph {
  getModuleInfo(id: string): Rollup.ModuleInfo | null;
}

function modulesOf(id: string, graph: ModuleGraph, found = new Set<string>()): ReadonlySet<string> {
  if (found.has(id)) return found;
  found.add(id);
  for (const imported of [...graph.getModuleInfo(id)!.importedIds]) modulesOf(imported, graph, found);
  return found;
}

function startChunkOf(id: string, graph: ModuleGraph): "opening" | "office" | null {
  if (startModules.size === 0) {
    for (const module of modulesOf(OFFICE, graph)) startModules.set(module, "office");
    for (const module of modulesOf(EARLY, graph)) startModules.set(module, "opening");
    for (const entry of [OFFICE, EARLY]) startModules.delete(entry);
  }
  return startModules.get(id) ?? null;
}

export default defineConfig({
  define: {
    __ASSET_VERSION__: JSON.stringify(assetVersion),
    __PACK_FILES__: JSON.stringify(Object.fromEntries(modelPacks.map(({ name, fileName }) => [name, `/${fileName}`]))),
  },
  plugins: [react(), serveModelPacks(), venuePacks(), serveExcalidrawFonts(), openThroughVersions()],
  build: {
    target: ["chrome110", "edge110", "firefox115", "safari16"],
    rolldownOptions: {
      input: { index: path.resolve(import.meta.dirname, "index.html"), early: EARLY, open: path.resolve(import.meta.dirname, "src/open.ts") },
      preserveEntrySignatures: "exports-only",
      output: {
        charset: "ascii",
        codeSplitting: {
          groups: [
            { name: "vendor-three", test: /node_modules\/three\// },
            { name: "protocol", test: /node_modules\/zod\/|packages\/protocol\/src\/(?!.*\/bowling\/|bowling\/)/ },
            { name: "vendor-react", test: /node_modules\/react(-dom)?\// },
            { name: "vendor-markdown", test: /node_modules\/(react-markdown\/|remark-|unified\/|mdast-|micromark)/ },
            { name: (id, graph) => (startChunkOf(id, graph) === "opening" ? "opening" : null) },
            { name: startChunkOf },
          ],
        },
      },
    },
  },
  worker: { rolldownOptions: { output: { charset: "ascii" } } },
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
