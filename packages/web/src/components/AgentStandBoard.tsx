import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Film,
  Globe,
  Images,
  Maximize2,
  Music,
  RefreshCw,
  Smartphone,
  X,
} from "lucide-react";
import type {
  AgentStandKind,
  T3ActivityItem,
  T3AttachmentKind,
  T3BrowserTab,
  T3DeviceSession,
  T3Message,
} from "@t3-office/protocol";
import { withBasePath } from "../lib/appUrl.ts";
import { detectMediaKind, resolveMediaSrc } from "./ChatMarkdown.tsx";
import "./AgentStandBoard.css";

export interface AgentStandMediaItem {
  readonly id: string;
  readonly kind: T3AttachmentKind;
  readonly url: string;
  readonly name: string;
  readonly mimeType?: string;
  readonly createdAt?: string;
}

export interface AgentStandBoardProps {
  readonly open: boolean;
  readonly activeKind: AgentStandKind;
  readonly availableKinds: readonly AgentStandKind[];
  readonly agentTitle: string;
  readonly agentSubtitle?: string | null;
  readonly hostId: string | null;
  readonly threadId: string | null;
  readonly messages: readonly T3Message[];
  readonly activity: readonly T3ActivityItem[];
  readonly browserTabs: readonly T3BrowserTab[];
  readonly devices: readonly T3DeviceSession[];
  readonly onSelectKind: (kind: AgentStandKind) => void;
  readonly onClose: () => void;
  readonly onRefresh?: () => void;
}

const MARKDOWN_MEDIA_RE = /!\[([^\]]*)\]\(([^)\s]+)\)/g;

const KIND_LABELS: Record<AgentStandKind, string> = {
  media: "Media",
  browser: "Browser",
  device: "Device",
};

function isDisplayableMediaKind(kind: T3AttachmentKind): boolean {
  return kind === "image" || kind === "video" || kind === "audio";
}

function normalizeDisplayUrl(rawUrl: string): string {
  return withBasePath(rawUrl);
}

function isHttpUrl(url: string): boolean {
  return url.startsWith("http://") || url.startsWith("https://");
}

function formatPlatformLabel(platform: T3DeviceSession["platform"]): string {
  if (platform === "ios") return "iOS";
  if (platform === "android") return "Android";
  return "Device";
}

function formatDeviceStatus(status: T3DeviceSession["status"]): string {
  if (status === "booted") return "Booted";
  if (status === "open") return "Open";
  if (status === "offline") return "Offline";
  return "Idle";
}

function formatUpdatedTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function collectAgentMediaItems(
  messages: readonly T3Message[],
  activity: readonly T3ActivityItem[],
  hostId: string | null,
  threadId: string | null,
): AgentStandMediaItem[] {
  const items: AgentStandMediaItem[] = [];
  const seenUrls = new Set<string>();

  const pushItem = (item: AgentStandMediaItem) => {
    if (!isDisplayableMediaKind(item.kind)) return;
    const key = item.url.trim();
    if (key.length === 0 || seenUrls.has(key)) return;
    seenUrls.add(key);
    items.push(item);
  };

  for (const msg of messages) {
    for (const att of msg.attachments) {
      if (!isDisplayableMediaKind(att.kind)) continue;
      pushItem({
        id: `att:${msg.id}:${att.id}`,
        kind: att.kind,
        url: normalizeDisplayUrl(resolveMediaSrc(att.url, hostId, threadId)),
        name: att.name || att.kind,
        mimeType: att.mimeType,
        createdAt: msg.createdAt,
      });
    }

    if (msg.text.includes("![")) {
      MARKDOWN_MEDIA_RE.lastIndex = 0;
      let match = MARKDOWN_MEDIA_RE.exec(msg.text);
      let idx = 0;
      while (match !== null) {
        const alt = match[1]?.trim() ?? "";
        const rawSrc = match[2]?.trim() ?? "";
        if (rawSrc.length > 0) {
          const kind = detectMediaKind(rawSrc);
          if (isDisplayableMediaKind(kind)) {
            const fileName = rawSrc.split(/[?#]/)[0]?.split("/").pop() || kind;
            pushItem({
              id: `md:${msg.id}:${idx++}`,
              kind,
              url: normalizeDisplayUrl(resolveMediaSrc(rawSrc, hostId, threadId)),
              name: alt || fileName,
              createdAt: msg.createdAt,
            });
          }
        }
        match = MARKDOWN_MEDIA_RE.exec(msg.text);
      }
    }
  }

  for (const act of activity) {
    if (act.kind !== "media" || !act.detail) continue;
    const kind = detectMediaKind(act.detail);
    if (!isDisplayableMediaKind(kind)) continue;
    pushItem({
      id: `act:${act.id}`,
      kind,
      url: normalizeDisplayUrl(resolveMediaSrc(act.detail, hostId, threadId)),
      name: act.title || kind,
      createdAt: act.updatedAt,
    });
  }

  return items;
}

export const AgentStandBoard = memo(function AgentStandBoard(props: AgentStandBoardProps) {
  const {
    open,
    activeKind,
    availableKinds,
    agentTitle,
    agentSubtitle,
    hostId,
    threadId,
    messages,
    activity,
    browserTabs,
    devices,
    onSelectKind,
    onClose,
    onRefresh,
  } = props;

  const [failedMediaIds, setFailedMediaIds] = useState<ReadonlySet<string>>(() => new Set());
  const [focusedMediaId, setFocusedMediaId] = useState<string | null>(null);
  const [focusedTabId, setFocusedTabId] = useState<string | null>(null);
  const [browserViewMode, setBrowserViewMode] = useState<"snapshot" | "live">("snapshot");
  const [focusedDeviceId, setFocusedDeviceId] = useState<string | null>(null);

  const allMedia = useMemo(
    () => collectAgentMediaItems(messages, activity, hostId, threadId),
    [messages, activity, hostId, threadId],
  );

  const visibleMedia = useMemo(
    () => allMedia.filter((item) => !failedMediaIds.has(item.id)),
    [allMedia, failedMediaIds],
  );

  const visualMedia = useMemo(
    () => visibleMedia.filter((item) => item.kind === "image" || item.kind === "video"),
    [visibleMedia],
  );

  const focusedMediaIndex = useMemo(() => {
    if (!focusedMediaId) return -1;
    return visualMedia.findIndex((item) => item.id === focusedMediaId);
  }, [focusedMediaId, visualMedia]);

  const focusedMedia = focusedMediaIndex >= 0 ? visualMedia[focusedMediaIndex]! : null;

  const focusedTab = useMemo(
    () => (focusedTabId ? browserTabs.find((tab) => tab.id === focusedTabId) ?? null : null),
    [browserTabs, focusedTabId],
  );

  const focusedDevice = useMemo(
    () => (focusedDeviceId ? devices.find((dev) => dev.id === focusedDeviceId) ?? null : null),
    [devices, focusedDeviceId],
  );

  useEffect(() => {
    setFocusedMediaId(null);
    setFocusedTabId(null);
    setFocusedDeviceId(null);
  }, [activeKind, threadId, open]);

  useEffect(() => {
    if (!focusedTab) return;
    setBrowserViewMode(focusedTab.screenshotUrl ? "snapshot" : "live");
  }, [focusedTab?.id, focusedTab?.screenshotUrl]);

  const markMediaFailed = useCallback((id: string) => {
    setFailedMediaIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const stepMedia = useCallback(
    (delta: number) => {
      if (visualMedia.length <= 1 || focusedMediaIndex < 0) return;
      const nextIndex = (focusedMediaIndex + delta + visualMedia.length) % visualMedia.length;
      setFocusedMediaId(visualMedia[nextIndex]!.id);
    },
    [focusedMediaIndex, visualMedia],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === "Escape") {
        event.preventDefault();
        if (focusedMedia) {
          setFocusedMediaId(null);
        } else if (focusedTab) {
          setFocusedTabId(null);
        } else if (focusedDevice) {
          setFocusedDeviceId(null);
        } else {
          onClose();
        }
        return;
      }
      if (activeKind === "media" && focusedMedia) {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          stepMedia(-1);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          stepMedia(1);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, activeKind, focusedMedia, focusedTab, focusedDevice, onClose, stepMedia]);

  if (!open) {
    return null;
  }

  const tabsToRender: readonly AgentStandKind[] =
    availableKinds.length > 0 ? availableKinds : [activeKind];

  const countForKind = (kind: AgentStandKind): number => {
    if (kind === "media") return visibleMedia.length;
    if (kind === "browser") return browserTabs.length;
    return devices.length;
  };

  const renderKindIcon = (kind: AgentStandKind) => {
    if (kind === "media") return <Images size={18} />;
    if (kind === "browser") return <Globe size={18} />;
    return <Smartphone size={18} />;
  };

  const renderMediaMode = () => {
    if (visibleMedia.length === 0) {
      return (
        <div className="stand-board-empty">
          <Images size={36} />
          <span>No media items in this thread yet.</span>
        </div>
      );
    }

    if (focusedMedia) {
      const hasMultiple = visualMedia.length > 1;
      return (
        <div className="stand-stage-view">
          <div className="stand-stage-bar">
            <div className="stand-stage-bar-left">
              <button
                type="button"
                className="stand-board-btn"
                onClick={() => setFocusedMediaId(null)}
              >
                <ArrowLeft size={18} />
                <span>All media</span>
              </button>
              <span className="stand-stage-caption">{focusedMedia.name}</span>
              {hasMultiple && (
                <span className="stand-stage-counter">
                  {focusedMediaIndex + 1} / {visualMedia.length}
                </span>
              )}
            </div>
            <div className="stand-stage-bar-right">
              <a
                className="stand-board-btn"
                href={focusedMedia.url}
                target="_blank"
                rel="noreferrer"
              >
                <ArrowUpRight size={18} />
                <span>Open</span>
              </a>
            </div>
          </div>

          <div className="stand-stage-frame">
            {hasMultiple && (
              <button
                type="button"
                className="stand-stage-nav is-prev"
                aria-label="Previous media"
                onClick={() => stepMedia(-1)}
              >
                <ChevronLeft size={24} />
              </button>
            )}
            {focusedMedia.kind === "video" ? (
              <video
                key={focusedMedia.id}
                src={focusedMedia.url}
                controls
                autoPlay
                playsInline
                aria-label={focusedMedia.name}
              />
            ) : (
              <img src={focusedMedia.url} alt={focusedMedia.name} />
            )}
            {hasMultiple && (
              <button
                type="button"
                className="stand-stage-nav is-next"
                aria-label="Next media"
                onClick={() => stepMedia(1)}
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="stand-media-grid">
        {visibleMedia.map((item) => (
          <article key={item.id} className="stand-media-card">
            {item.kind === "image" && (
              <button
                type="button"
                className="stand-media-preview-btn"
                onClick={() => setFocusedMediaId(item.id)}
                aria-label={`View ${item.name}`}
              >
                <img
                  src={item.url}
                  alt={item.name}
                  loading="lazy"
                  onError={() => markMediaFailed(item.id)}
                />
              </button>
            )}
            {item.kind === "video" && (
              <div className="stand-media-video-wrap">
                <video
                  src={item.url}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={item.name}
                  onError={() => markMediaFailed(item.id)}
                />
              </div>
            )}
            {item.kind === "audio" && (
              <div className="stand-media-audio-wrap">
                <span className="stand-media-audio-icon">
                  <Music size={22} />
                </span>
                <audio
                  src={item.url}
                  controls
                  preload="metadata"
                  aria-label={item.name}
                  onError={() => markMediaFailed(item.id)}
                />
              </div>
            )}

            <div className="stand-media-footer">
              <span className="stand-media-name" title={item.name}>
                {item.name}
              </span>
              <div className="stand-media-footer-actions">
                {item.kind === "video" && (
                  <button
                    type="button"
                    className="stand-media-link"
                    onClick={() => setFocusedMediaId(item.id)}
                    aria-label={`Expand ${item.name}`}
                  >
                    <Maximize2 size={16} />
                  </button>
                )}
                <a
                  className="stand-media-link"
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ArrowUpRight size={16} />
                  <span>Open</span>
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
    );
  };

  const renderBrowserMode = () => {
    if (browserTabs.length === 0) {
      return (
        <div className="stand-board-empty">
          <Globe size={36} />
          <span>No browser tabs open in this thread.</span>
        </div>
      );
    }

    if (focusedTab) {
      const screenshotSrc = focusedTab.screenshotUrl ? normalizeDisplayUrl(focusedTab.screenshotUrl) : null;
      const canEmbedLive = isHttpUrl(focusedTab.url);
      const showLiveIframe = browserViewMode === "live" && canEmbedLive;

      return (
        <div className="stand-stage-view">
          <div className="stand-stage-bar">
            <div className="stand-stage-bar-left">
              <button
                type="button"
                className="stand-board-btn"
                onClick={() => setFocusedTabId(null)}
              >
                <ArrowLeft size={18} />
                <span>All tabs</span>
              </button>
              <div className="stand-url-bar" title={focusedTab.url || focusedTab.title}>
                {focusedTab.url || focusedTab.title}
              </div>
            </div>
            <div className="stand-stage-bar-right">
              {screenshotSrc && canEmbedLive && (
                <>
                  <button
                    type="button"
                    className={`stand-board-btn ${browserViewMode === "snapshot" ? "is-active" : ""}`}
                    onClick={() => setBrowserViewMode("snapshot")}
                  >
                    Snapshot
                  </button>
                  <button
                    type="button"
                    className={`stand-board-btn ${browserViewMode === "live" ? "is-active" : ""}`}
                    onClick={() => setBrowserViewMode("live")}
                  >
                    Live frame
                  </button>
                </>
              )}
              {canEmbedLive && (
                <a
                  className="stand-board-btn"
                  href={focusedTab.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ArrowUpRight size={18} />
                  <span>Open</span>
                </a>
              )}
            </div>
          </div>

          {browserTabs.length > 1 && (
            <div className="stand-substrip">
              {browserTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`stand-substrip-pill ${tab.id === focusedTab.id ? "is-active" : ""}`}
                  onClick={() => setFocusedTabId(tab.id)}
                >
                  <span className={`stand-status-dot ${tab.active ? "is-active" : ""}`} />
                  <span>{tab.title}</span>
                </button>
              ))}
            </div>
          )}

          <div className="stand-browser-viewport">
            {showLiveIframe ? (
              <iframe
                key={focusedTab.url}
                src={focusedTab.url}
                title={focusedTab.title}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              />
            ) : screenshotSrc ? (
              <img src={screenshotSrc} alt={focusedTab.title} />
            ) : (
              <div className="stand-browser-placeholder">
                <Globe size={38} />
                <span>{focusedTab.title}</span>
                {focusedTab.url && <span>{focusedTab.url}</span>}
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="stand-browser-grid">
        {browserTabs.map((tab) => {
          const thumbSrc = tab.screenshotUrl ? normalizeDisplayUrl(tab.screenshotUrl) : null;
          return (
            <button
              key={tab.id}
              type="button"
              className="stand-browser-tile"
              onClick={() => setFocusedTabId(tab.id)}
            >
              <div className="stand-browser-tile-head">
                <span className={`stand-status-dot ${tab.active ? "is-active" : ""}`} />
                <span className="stand-browser-tile-title">{tab.title}</span>
              </div>
              <div className="stand-browser-tile-preview">
                {thumbSrc ? (
                  <img src={thumbSrc} alt={tab.title} loading="lazy" />
                ) : (
                  <div className="stand-browser-placeholder">
                    <Globe size={32} />
                    <span>Open tab view</span>
                  </div>
                )}
              </div>
              <div className="stand-browser-tile-foot">
                <span className="stand-browser-url">{tab.url || tab.id}</span>
                {tab.viewport && (
                  <span className="stand-stage-counter">
                    {tab.viewport.width}×{tab.viewport.height}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const renderDeviceMode = () => {
    if (devices.length === 0) {
      return (
        <div className="stand-board-empty">
          <Smartphone size={36} />
          <span>No devices open in this thread.</span>
        </div>
      );
    }

    if (focusedDevice) {
      const screenSrc = focusedDevice.screenshotUrl
        ? normalizeDisplayUrl(focusedDevice.screenshotUrl)
        : null;
      return (
        <div className="stand-stage-view">
          <div className="stand-stage-bar">
            <div className="stand-stage-bar-left">
              <button
                type="button"
                className="stand-board-btn"
                onClick={() => setFocusedDeviceId(null)}
              >
                <ArrowLeft size={18} />
                <span>All devices</span>
              </button>
              <span className="stand-stage-caption">{focusedDevice.name}</span>
            </div>
            <div className="stand-stage-bar-right">
              {screenSrc && (
                <a className="stand-board-btn" href={screenSrc} target="_blank" rel="noreferrer">
                  <ArrowUpRight size={18} />
                  <span>Open</span>
                </a>
              )}
            </div>
          </div>

          {devices.length > 1 && (
            <div className="stand-substrip">
              {devices.map((dev) => (
                <button
                  key={dev.id}
                  type="button"
                  className={`stand-substrip-pill ${dev.id === focusedDevice.id ? "is-active" : ""}`}
                  onClick={() => setFocusedDeviceId(dev.id)}
                >
                  <span
                    className={`stand-status-dot ${dev.status === "booted" || dev.status === "open" ? "is-active" : ""}`}
                  />
                  <span>{dev.name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="stand-device-focus-layout">
            <div className="stand-device-stage">
              <div className="stand-device-bezel">
                <div className="stand-device-bezel-screen">
                  {screenSrc ? (
                    <img src={screenSrc} alt={focusedDevice.name} />
                  ) : (
                    <div className="stand-browser-placeholder">
                      <Smartphone size={40} />
                      <span>Waiting for screenshot</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <aside className="stand-device-info-panel">
              <h3 className="stand-device-info-title">{focusedDevice.name}</h3>
              <dl className="stand-device-info-list">
                <div className="stand-device-info-row">
                  <dt>Platform</dt>
                  <dd>{formatPlatformLabel(focusedDevice.platform)}</dd>
                </div>
                {focusedDevice.osVersion && (
                  <div className="stand-device-info-row">
                    <dt>System</dt>
                    <dd>{focusedDevice.osVersion}</dd>
                  </div>
                )}
                <div className="stand-device-info-row">
                  <dt>Status</dt>
                  <dd>{formatDeviceStatus(focusedDevice.status)}</dd>
                </div>
                <div className="stand-device-info-row">
                  <dt>Type</dt>
                  <dd>{focusedDevice.physical ? "Physical device" : "Simulator / Emulator"}</dd>
                </div>
                {focusedDevice.hostId && (
                  <div className="stand-device-info-row">
                    <dt>Host</dt>
                    <dd>{focusedDevice.hostId}</dd>
                  </div>
                )}
                <div className="stand-device-info-row">
                  <dt>Device ID</dt>
                  <dd>{focusedDevice.id}</dd>
                </div>
                <div className="stand-device-info-row">
                  <dt>Updated</dt>
                  <dd>{formatUpdatedTime(focusedDevice.updatedAt)}</dd>
                </div>
              </dl>
            </aside>
          </div>
        </div>
      );
    }

    return (
      <div className="stand-device-grid">
        {devices.map((dev) => {
          const thumbSrc = dev.screenshotUrl ? normalizeDisplayUrl(dev.screenshotUrl) : null;
          const isOnline = dev.status === "booted" || dev.status === "open";
          return (
            <button
              key={dev.id}
              type="button"
              className="stand-device-tile"
              onClick={() => setFocusedDeviceId(dev.id)}
            >
              <div className="stand-device-thumb-shell">
                <div className="stand-device-thumb-screen">
                  {thumbSrc ? (
                    <img src={thumbSrc} alt={dev.name} loading="lazy" />
                  ) : (
                    <Smartphone size={32} color="rgba(226, 232, 240, 0.44)" />
                  )}
                </div>
              </div>
              <div className="stand-device-tile-meta">
                <div className="stand-device-tile-title-row">
                  <span className="stand-device-tile-name">{dev.name}</span>
                  <span className={`stand-status-dot ${isOnline ? "is-active" : ""}`} />
                </div>
                <span className="stand-device-tile-sub">
                  {formatPlatformLabel(dev.platform)}
                  {dev.osVersion ? ` · ${dev.osVersion}` : ""}
                  {` · ${formatDeviceStatus(dev.status)}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  return createPortal(
    <div
      className="stand-board-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${agentTitle} ${KIND_LABELS[activeKind]}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <header className="stand-board-header">
        <div className="stand-board-identity">
          <h2 className="stand-board-title">{agentTitle}</h2>
          {agentSubtitle && <span className="stand-board-subtitle">{agentSubtitle}</span>}
        </div>

        <nav className="stand-board-tabs" aria-label="Stand mode">
          {tabsToRender.map((kind) => (
            <button
              key={kind}
              type="button"
              className={`stand-board-tab ${kind === activeKind ? "is-active" : ""}`}
              onClick={() => onSelectKind(kind)}
            >
              {renderKindIcon(kind)}
              <span>{KIND_LABELS[kind]}</span>
              <span className="stand-board-tab-count">{countForKind(kind)}</span>
            </button>
          ))}
        </nav>

        <div className="stand-board-actions">
          {onRefresh && (
            <button
              type="button"
              className="stand-board-btn is-icon"
              aria-label="Refresh stand"
              title="Refresh"
              onClick={onRefresh}
            >
              <RefreshCw size={18} />
            </button>
          )}
          <button
            type="button"
            className="stand-board-btn is-icon"
            aria-label="Close canvas board"
            title="Close (Esc)"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
      </header>

      <main className="stand-board-body">
        {activeKind === "media" && renderMediaMode()}
        {activeKind === "browser" && renderBrowserMode()}
        {activeKind === "device" && renderDeviceMode()}
      </main>
    </div>,
    document.body,
  );
});

export function getMediaKindIcon(kind: T3AttachmentKind) {
  if (kind === "video") return Film;
  if (kind === "audio") return Music;
  return Images;
}
