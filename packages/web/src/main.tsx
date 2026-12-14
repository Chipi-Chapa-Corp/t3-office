import { StrictMode, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FrontendBuildInfo } from "@t3-office/protocol";
import { App } from "./App.tsx";
import { withBasePath } from "./lib/appUrl.ts";
import "./index.css";

export { App };

interface HotRuntimeState {
  root: Root;
  currentBuildId: string | null;
  applyingBuildId: string | null;
  applyUpdate: (build: FrontendBuildInfo) => void;
}

declare global {
  interface Window {
    __T3_OFFICE_HOT__?: {
      applyUpdate: (build: FrontendBuildInfo) => void;
    };
  }
}

function loadStylesheet(href: string): Promise<HTMLLinkElement> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLLinkElement>(`link[rel="stylesheet"][href="${href}"]`);
    if (existing) {
      resolve(existing);
      return;
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.t3HotCss = "1";
    link.onload = () => resolve(link);
    link.onerror = () => reject(new Error(`Failed to load stylesheet ${href}`));
    document.head.appendChild(link);
  });
}

function initHotRoot(): void {
  if (window.__T3_OFFICE_HOT__) {
    return;
  }
  const container = document.getElementById("root");
  if (!container) return;
  const root = createRoot(container);

  const state: HotRuntimeState = {
    root,
    currentBuildId: null,
    applyingBuildId: null,
    applyUpdate(build: FrontendBuildInfo) {
      if (!build.buildId || !build.entryJs) return;
      if (state.currentBuildId === null) {
        state.currentBuildId = build.buildId;
        return;
      }
      if (build.buildId === state.currentBuildId || build.buildId === state.applyingBuildId) {
        return;
      }
      state.applyingBuildId = build.buildId;
      void (async () => {
        try {
          const prevLinks = Array.from(
            document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
          );
          const nextCssUrls = build.cssFiles.map((css) => withBasePath(css));
          await Promise.all(nextCssUrls.map((href) => loadStylesheet(href)));
          const entryUrl = `${withBasePath(build.entryJs)}?v=${encodeURIComponent(build.buildId)}`;
          const mod = (await import(/* @vite-ignore */ entryUrl)) as { App?: ComponentType };
          if (typeof mod.App !== "function") {
            return;
          }
          const NextApp = mod.App;
          state.currentBuildId = build.buildId;
          state.root.render(
            <StrictMode>
              <NextApp />
            </StrictMode>,
          );
          const keep = new Set(nextCssUrls);
          for (const oldLink of prevLinks) {
            const hrefAttr = oldLink.getAttribute("href") ?? "";
            if (!keep.has(hrefAttr) && !keep.has(oldLink.href)) {
              oldLink.remove();
            }
          }
        } catch (err) {
          console.error("[t3-office] live frontend hot-swap failed:", err);
        } finally {
          state.applyingBuildId = null;
        }
      })();
    },
  };

  window.__T3_OFFICE_HOT__ = state;
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

initHotRoot();
