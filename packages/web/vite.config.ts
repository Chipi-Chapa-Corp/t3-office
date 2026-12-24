import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

function computePublicAssetsHash(publicDir: string): string {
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

const assetVersion = computePublicAssetsHash(path.resolve(__dirname, "public"));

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
          if (output.isEntry) {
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

export default defineConfig({
  define: {
    __ASSET_VERSION__: JSON.stringify(assetVersion),
  },
  plugins: [react(), emitFrontendBuildManifest()],
  build: {
    target: ["chrome107", "edge107", "firefox104", "safari16"],
    rollupOptions: {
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
