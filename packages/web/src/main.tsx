import { StrictMode, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FrontendBuildInfo } from "@t3-office/protocol";
import { App } from "./App.tsx";
import { withBasePath } from "./lib/appUrl.ts";
import { getDiscordUser } from "./lib/discordActivity.ts";
import { reachLaunchStage } from "./lib/launchTimings.ts";
import "./index.css";

export { App };

interface HotRuntimeState {
  root: Root;
  currentEntryFile: string | null;
  currentBuildId: string | null;
  applyingBuildId: string | null;
  pendingNextApp: ComponentType | null;
  applyUpdate: (build: FrontendBuildInfo) => void;
  registerNextApp: (nextApp: ComponentType) => void;
}

declare global {
  interface Window {
    __T3_OFFICE_HOT__?: HotRuntimeState;
  }
}

function extractFileName(urlOrPath: string): string | null {
  try {
    const clean = urlOrPath.split("?")[0] ?? "";
    const parts = clean.split("/").filter(Boolean);
    return parts.length > 0 ? parts[parts.length - 1]! : null;
  } catch {
    return null;
  }
}

function loadStylesheet(href: string): Promise<HTMLLinkElement> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLLinkElement>(
      `link[rel="stylesheet"][href="${href}"]`,
    );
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
    window.__T3_OFFICE_HOT__.registerNextApp(App);
    return;
  }
  const container = document.getElementById("root");
  if (!container) return;
  const root = createRoot(container);
  const initialEntryFile = extractFileName(import.meta.url);

  const state: HotRuntimeState = {
    root,
    currentEntryFile: initialEntryFile,
    currentBuildId: null,
    applyingBuildId: null,
    pendingNextApp: null,
    registerNextApp(nextApp: ComponentType) {
      state.pendingNextApp = nextApp;
    },
    applyUpdate(build: FrontendBuildInfo) {
      if (!build.buildId || !build.entryJs) return;
      const targetFile = extractFileName(build.entryJs);
      if (state.currentBuildId === build.buildId || state.applyingBuildId === build.buildId) {
        return;
      }
      if (state.currentEntryFile && targetFile && state.currentEntryFile === targetFile) {
        state.currentBuildId = build.buildId;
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
          state.pendingNextApp = null;
          const entryUrl = `${withBasePath(build.entryJs)}?v=${encodeURIComponent(build.buildId)}`;
          const mod = (await import(/* @vite-ignore */ entryUrl)) as { App?: ComponentType };
          const NextApp = state.pendingNextApp ?? mod.App ?? null;
          if (typeof NextApp !== "function") {
            return;
          }
          state.pendingNextApp = null;
          state.currentBuildId = build.buildId;
          state.currentEntryFile = targetFile;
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

  reachLaunchStage("script");
  window.__T3_OFFICE_HOT__ = state;
  getDiscordUser().catch(() => undefined);
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

initHotRoot();
