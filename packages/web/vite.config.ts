import crypto from "node:crypto";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

function emitFrontendBuildManifest(): Plugin {
  return {
    name: "emit-frontend-build-manifest",
    apply: "build",
    generateBundle(_options, bundle) {
      let entryJs: string | null = null;
      const cssFiles: string[] = [];
      const hash = crypto.createHash("sha256");

      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type === "chunk" && output.isEntry) {
          entryJs = `/${fileName.replace(/^\/+/, "")}`;
          hash.update(fileName);
          hash.update(output.code);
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
        source: JSON.stringify({ buildId, entryJs, cssFiles }, null, 2),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), emitFrontendBuildManifest()],
  build: {
    rollupOptions: {
      preserveEntrySignatures: "exports-only",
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
