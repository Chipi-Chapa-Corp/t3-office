import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getStandBoardKeyAction } from "../lib/keyboardShortcuts.ts";
import {
  ArrowLeft,
  ArrowUpRight,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Film,
  Globe,
  Home,
  Images,
  Link,
  Loader2,
  Maximize2,
  Moon,
  MoreHorizontal,
  Music,
  Power,
  RefreshCw,
  RotateCcw,
  Send,
  Smartphone,
  Square,
  Sun,
  Type,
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
  readonly stepGroup?: number;
  readonly orderKey?: number;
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

type DeviceStreamState = "connecting" | "streaming" | "unauthorized" | "error";
type DevicePopoverKind = "none" | "switcher" | "type" | "more" | "url";
type DeviceOrientationValue = "portrait" | "landscape_left";
type DeviceAppearanceValue = "dark" | "light";

type DeviceActionPayload =
  | { readonly type: "home" }
  | { readonly type: "back" }
  | { readonly type: "recents" }
  | { readonly type: "rotate"; readonly orientation: DeviceOrientationValue }
  | { readonly type: "setAppearance"; readonly value: DeviceAppearanceValue }
  | { readonly type: "typeText"; readonly text: string }
  | { readonly type: "openUrl"; readonly url: string }
  | { readonly type: "tap"; readonly x: number; readonly y: number }
  | {
      readonly type: "swipe";
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
      readonly durationMs: number;
    }
  | { readonly type: "shutdown" };

interface PointerTrack {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly startNormX: number;
  readonly startNormY: number;
  readonly startedAt: number;
}

interface TouchRipple {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

const MARKDOWN_MEDIA_RE = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
const PAIRING_REQUIRED_MESSAGE =
  "Pair via Settings › Sharing & access › Authorized clients › Create link for live video & touch";
const DEVICE_RAIL_INSET_PX = 84;
const DEVICE_STAGE_PAD_PX = 36;
const DOWNLOAD_URL_LIFETIME_MS = 60_000;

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

function resolveStreamPlatform(platform: T3DeviceSession["platform"]): "ios" | "android" {
  return platform === "ios" ? "ios" : "android";
}

function formatDeviceMetadata(device: T3DeviceSession): string {
  const hostLabel = device.hostLabel?.trim() || "This machine";
  const osLabel = device.osVersion?.trim() || formatPlatformLabel(device.platform);
  return `${hostLabel} · ${osLabel}`;
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

function fitDeviceStageFrame(
  aspect: number,
  containerWidth: number,
  containerHeight: number,
  framed: boolean,
): { readonly width: number; readonly height: number } {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.15 && aspect < 6 ? aspect : 9 / 19.5;
  const bezelPad = framed ? 24 : 0;
  const availW = Math.max(180, containerWidth - DEVICE_RAIL_INSET_PX - DEVICE_STAGE_PAD_PX - bezelPad);
  const availH = Math.max(180, containerHeight - DEVICE_STAGE_PAD_PX - bezelPad);
  if (availW / availH > safeAspect) {
    const height = Math.floor(availH);
    return { width: Math.max(120, Math.floor(height * safeAspect)), height };
  }
  const width = Math.floor(availW);
  return { width, height: Math.max(120, Math.floor(width / safeAspect)) };
}

const MAX_MEDIA_STEPS = 10;

export function collectAgentMediaItems(
  messages: readonly T3Message[],
  activity: readonly T3ActivityItem[],
  hostId: string | null,
  threadId: string | null,
): AgentStandMediaItem[] {
  const recentMessages = messages.slice(-MAX_MEDIA_STEPS);
  const firstPositioned = recentMessages.find((m) => m.position !== undefined)?.position;
  const maxMessagePos = recentMessages.reduce(
    (acc, m, idx) => Math.max(acc, m.position ?? idx),
    -1,
  );
  const byUrl = new Map<string, AgentStandMediaItem>();
  let sequence = 0;

  const pushItem = (item: AgentStandMediaItem) => {
    if (!isDisplayableMediaKind(item.kind)) return;
    const key = item.url.trim();
    if (key.length === 0) return;
    const existing = byUrl.get(key);
    if (!existing || (item.orderKey ?? 0) >= (existing.orderKey ?? 0)) {
      byUrl.set(key, item);
    }
  };

  for (let msgIdx = 0; msgIdx < recentMessages.length; msgIdx += 1) {
    const msg = recentMessages[msgIdx]!;
    const stepGroup = msg.position ?? msgIdx;
    for (const att of msg.attachments) {
      if (!isDisplayableMediaKind(att.kind)) continue;
      sequence += 1;
      pushItem({
        id: `att:${msg.id}:${att.id}`,
        kind: att.kind,
        url: normalizeDisplayUrl(resolveMediaSrc(att.url, hostId, threadId)),
        name: att.name || att.kind,
        mimeType: att.mimeType,
        createdAt: msg.createdAt,
        stepGroup,
        orderKey: stepGroup * 1000 + sequence,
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
            sequence += 1;
            pushItem({
              id: `md:${msg.id}:${idx++}`,
              kind,
              url: normalizeDisplayUrl(resolveMediaSrc(rawSrc, hostId, threadId)),
              name: alt || fileName,
              createdAt: msg.createdAt,
              stepGroup,
              orderKey: stepGroup * 1000 + sequence,
            });
          }
        }
        match = MARKDOWN_MEDIA_RE.exec(msg.text);
      }
    }
  }

  const mediaActivities = activity.filter((act) => act.kind === "media" && Boolean(act.detail));
  const recentMediaActivities =
    firstPositioned !== undefined
      ? mediaActivities.filter(
          (act) => act.position === undefined || act.position >= firstPositioned,
        )
      : mediaActivities.slice(-MAX_MEDIA_STEPS);

  const resolveTurnGroup = (pos: number | undefined, fallbackGroup: number): number => {
    if (pos === undefined) return fallbackGroup;
    let bucket = fallbackGroup;
    for (let i = 0; i < recentMessages.length; i += 1) {
      const mp = recentMessages[i]!.position;
      if (mp !== undefined && pos > mp) {
        bucket = mp + 0.5;
      }
    }
    return bucket;
  };

  for (let actIdx = 0; actIdx < recentMediaActivities.length; actIdx += 1) {
    const act = recentMediaActivities[actIdx]!;
    const detail = act.detail!;
    const kind = detectMediaKind(detail);
    if (!isDisplayableMediaKind(kind)) continue;
    sequence += 1;
    const basePos = act.position ?? maxMessagePos + 1 + actIdx;
    const stepGroup = resolveTurnGroup(act.position, maxMessagePos + 1);
    pushItem({
      id: `act:${act.id}`,
      kind,
      url: normalizeDisplayUrl(resolveMediaSrc(detail, hostId, threadId)),
      name: act.title || kind,
      createdAt: act.updatedAt,
      stepGroup,
      orderKey: basePos * 1000 + sequence,
    });
  }

  const sorted = Array.from(byUrl.values()).sort((a, b) => {
    const orderDiff = (b.orderKey ?? 0) - (a.orderKey ?? 0);
    if (orderDiff !== 0) return orderDiff;
    const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
    const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });

  const allowedGroups = new Set<number>();
  const capped: AgentStandMediaItem[] = [];
  for (const item of sorted) {
    const group = item.stepGroup ?? 0;
    if (!allowedGroups.has(group)) {
      if (allowedGroups.size >= MAX_MEDIA_STEPS) break;
      allowedGroups.add(group);
    }
    capped.push(item);
  }
  return capped;
}

export const AgentStandBoard = memo(function AgentStandBoard(props: AgentStandBoardProps) {
  const {
    open,
    activeKind,
    availableKinds,
    agentTitle,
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

  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [streamGen, setStreamGen] = useState(1);
  const [streamState, setStreamState] = useState<DeviceStreamState>("connecting");
  const [streamErrorText, setStreamErrorText] = useState<string | null>(null);
  const [frameAspect, setFrameAspect] = useState<number | null>(null);
  const [stageSize, setStageSize] = useState({ width: 960, height: 680 });
  const [framed, setFramed] = useState(false);
  const [orientation, setOrientation] = useState<DeviceOrientationValue>("portrait");
  const [appearance, setAppearance] = useState<DeviceAppearanceValue>("dark");
  const [openPopover, setOpenPopover] = useState<DevicePopoverKind>("none");
  const [typeInput, setTypeInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [screenshotBusy, setScreenshotBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [touchRipple, setTouchRipple] = useState<TouchRipple | null>(null);

  const stageElRef = useRef<HTMLDivElement | null>(null);
  const streamImgRef = useRef<HTMLImageElement | null>(null);
  const pointerTrackRef = useRef<PointerTrack | null>(null);
  const typeInputRef = useRef<HTMLInputElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rippleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const activeDevice = useMemo(() => {
    if (devices.length === 0) return null;
    if (selectedDeviceId) {
      const found = devices.find((dev) => dev.id === selectedDeviceId);
      if (found) return found;
    }
    return (
      devices.find((dev) => dev.status === "booted" || dev.status === "open") ?? devices[0] ?? null
    );
  }, [devices, selectedDeviceId]);

  const activeStreamPlatform: "ios" | "android" = activeDevice
    ? resolveStreamPlatform(activeDevice.platform)
    : "android";

  const activeDeviceHostId = activeDevice?.hostId?.trim() || "local";

  const streamUrl = useMemo(() => {
    if (!open || activeKind !== "device" || !activeDevice || !hostId) return null;
    const qs = new URLSearchParams({
      deviceId: activeDevice.id,
      platform: activeStreamPlatform,
      hostDeviceId: activeDeviceHostId,
      gen: String(streamGen),
    });
    return withBasePath(
      `/api/hosts/${encodeURIComponent(hostId)}/device-stream?${qs.toString()}`,
    );
  }, [open, activeKind, activeDevice, hostId, activeStreamPlatform, activeDeviceHostId, streamGen]);

  const showActionNotice = useCallback((message: string, persistent = false) => {
    if (noticeTimerRef.current !== null) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setActionNotice(message);
    if (!persistent) {
      noticeTimerRef.current = setTimeout(() => {
        noticeTimerRef.current = null;
        setActionNotice(null);
      }, 4200);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) clearTimeout(noticeTimerRef.current);
      if (rippleTimerRef.current !== null) clearTimeout(rippleTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setFocusedMediaId(null);
    setFocusedTabId(null);
    setOpenPopover("none");
    setActionNotice(null);
  }, [activeKind, threadId, open]);

  useEffect(() => {
    if (!focusedTab) return;
    setBrowserViewMode(focusedTab.screenshotUrl ? "snapshot" : "live");
  }, [focusedTab?.id, focusedTab?.screenshotUrl]);

  useEffect(() => {
    if (!open || activeKind !== "device" || !activeDevice) return;
    setStreamState("connecting");
    setStreamErrorText(null);
    setFrameAspect(null);
    setOpenPopover("none");
  }, [open, activeKind, activeDevice?.id, activeDeviceHostId, streamGen]);

  useEffect(() => {
    if (!open || activeKind !== "device" || !streamUrl || streamState !== "connecting") return;
    let active = true;
    const check = () => {
      if (!active) return;
      const img = streamImgRef.current;
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setFrameAspect(img.naturalWidth / img.naturalHeight);
        setStreamState("streaming");
      }
    };
    const interval = setInterval(check, 200);
    check();
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [open, activeKind, streamUrl, streamState]);

  useEffect(() => {
    if (!open || activeKind !== "device") return;
    const el = stageElRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize((prev) =>
          Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1
            ? prev
            : { width: rect.width, height: rect.height },
        );
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, activeKind, activeDevice?.id]);

  useEffect(() => {
    if (openPopover === "type") {
      typeInputRef.current?.focus();
    } else if (openPopover === "url") {
      urlInputRef.current?.focus();
    }
  }, [openPopover]);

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

  const handleReconnectStream = useCallback(() => {
    setOpenPopover("none");
    setActionNotice(null);
    setStreamState("connecting");
    setStreamErrorText(null);
    setStreamGen((prev) => prev + 1);
  }, []);

  const probeStreamFailure = useCallback(
    async (failedUrl: string) => {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), 5000);
      try {
        const res = await fetch(failedUrl, {
          method: "GET",
          signal: abort.signal,
          cache: "no-store",
        });
        abort.abort();
        if (res.status === 401 || res.status === 403) {
          setStreamState("unauthorized");
          setStreamErrorText(PAIRING_REQUIRED_MESSAGE);
          return;
        }
        setStreamState("error");
        setStreamErrorText(`Stream unavailable (${res.status}).`);
      } catch {
        setStreamState("error");
        setStreamErrorText("Could not connect to live video stream.");
      } finally {
        clearTimeout(timer);
      }
    },
    [],
  );

  const sendDeviceAction = useCallback(
    async (action: DeviceActionPayload): Promise<boolean> => {
      if (!hostId || !activeDevice) return false;
      setActionBusy(true);
      try {
        const res = await fetch(
          withBasePath(`/api/hosts/${encodeURIComponent(hostId)}/device-action`),
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              deviceId: activeDevice.id,
              platform: activeStreamPlatform,
              hostDeviceId: activeDeviceHostId,
              action,
            }),
          },
        );
        if (res.status === 401 || res.status === 403) {
          setStreamState("unauthorized");
          showActionNotice(PAIRING_REQUIRED_MESSAGE, true);
          return false;
        }
        if (!res.ok) {
          let detail = `Action failed (${res.status})`;
          try {
            const payload = (await res.json()) as { error?: unknown; detail?: unknown };
            if (typeof payload.detail === "string" && payload.detail.length > 0) {
              detail = payload.detail;
            } else if (typeof payload.error === "string" && payload.error.length > 0) {
              detail = payload.error;
            }
          } catch {
            void 0;
          }
          showActionNotice(detail);
          return false;
        }
        return true;
      } catch {
        showActionNotice("Failed to reach device action endpoint.");
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [hostId, activeDevice, activeStreamPlatform, activeDeviceHostId, showActionNotice],
  );

  const handleDownloadScreenshot = useCallback(async () => {
    if (!hostId || !activeDevice || screenshotBusy) return;
    setScreenshotBusy(true);
    try {
      const qs = new URLSearchParams({
        deviceId: activeDevice.id,
        platform: activeStreamPlatform,
        hostDeviceId: activeDeviceHostId,
      });
      const res = await fetch(
        withBasePath(`/api/hosts/${encodeURIComponent(hostId)}/device-screenshot?${qs.toString()}`),
        { cache: "no-store" },
      );
      if (res.status === 401 || res.status === 403) {
        showActionNotice(PAIRING_REQUIRED_MESSAGE, true);
        return;
      }
      if (!res.ok) {
        showActionNotice(`Screenshot failed (${res.status}).`);
        return;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const ext = blob.type.includes("jpeg") ? "jpg" : "png";
      const safeName = activeDevice.name.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "") || "device";
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `${safeName}-${Date.now()}.${ext}`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), DOWNLOAD_URL_LIFETIME_MS);
    } catch {
      showActionNotice("Screenshot capture failed.");
    } finally {
      setScreenshotBusy(false);
    }
  }, [hostId, activeDevice, activeStreamPlatform, activeDeviceHostId, screenshotBusy, showActionNotice]);

  const handleSubmitTypeText = useCallback(async () => {
    const value = typeInput;
    if (value.length === 0) return;
    const ok = await sendDeviceAction({ type: "typeText", text: value });
    if (ok) {
      setTypeInput("");
      setOpenPopover("none");
    }
  }, [typeInput, sendDeviceAction]);

  const handleSubmitOpenUrl = useCallback(async () => {
    const value = urlInput.trim();
    if (value.length === 0) return;
    const ok = await sendDeviceAction({ type: "openUrl", url: value });
    if (ok) {
      setUrlInput("");
      setOpenPopover("none");
    }
  }, [urlInput, sendDeviceAction]);

  const triggerRipple = useCallback((x: number, y: number) => {
    if (rippleTimerRef.current !== null) {
      clearTimeout(rippleTimerRef.current);
    }
    setTouchRipple({ id: Date.now(), x, y });
    rippleTimerRef.current = setTimeout(() => {
      rippleTimerRef.current = null;
      setTouchRipple(null);
    }, 360);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const action = getStandBoardKeyAction(event, activeKind === "media" && Boolean(focusedMedia));
      if (action === "pass") return;
      event.stopPropagation();
      if (action === "escape") {
        event.preventDefault();
        if (openPopover !== "none") {
          setOpenPopover("none");
        } else if (focusedMedia) {
          setFocusedMediaId(null);
        } else if (focusedTab) {
          setFocusedTabId(null);
        } else {
          onClose();
        }
        return;
      }
      if (action === "prev_media") {
        event.preventDefault();
        stepMedia(-1);
      } else if (action === "next_media") {
        event.preventDefault();
        stepMedia(1);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, activeKind, focusedMedia, focusedTab, openPopover, onClose, stepMedia]);

  if (!open) {
    return null;
  }

  const tabsToRender: readonly AgentStandKind[] =
    availableKinds.length > 0 ? availableKinds : [activeKind];

  const renderKindIcon = (kind: AgentStandKind) => {
    if (kind === "media") return <Images size={18} />;
    if (kind === "browser") return <Globe size={18} />;
    return <Smartphone size={18} />;
  };

  const renderMediaCard = (item: AgentStandMediaItem, featured: boolean) => (
    <article
      key={item.id}
      className={`stand-media-card ${featured ? "is-featured" : ""} ${
        item.kind === "image" ? "is-image-only" : ""
      }`}
    >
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
      {item.kind !== "image" && (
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
      )}
    </article>
  );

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

    const latestGroup = visibleMedia[0]?.stepGroup;
    const latestItems =
      latestGroup !== undefined
        ? visibleMedia.filter((item) => item.stepGroup === latestGroup)
        : visibleMedia.slice(0, 1);
    const earlierItems = visibleMedia.slice(latestItems.length);

    return (
      <div className="stand-media-flow">
        <section
          className={`stand-media-latest ${latestItems.length === 1 ? "is-single" : "is-multi"}`}
          aria-label="Latest media"
        >
          {latestItems.map((item) => renderMediaCard(item, true))}
        </section>

        {earlierItems.length > 0 && (
          <>
            <div className="stand-media-divider" aria-hidden="true" />
            <section className="stand-media-grid" aria-label="Earlier media">
              {earlierItems.map((item) => renderMediaCard(item, false))}
            </section>
          </>
        )}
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
      const screenshotSrc = focusedTab.screenshotUrl
        ? normalizeDisplayUrl(focusedTab.screenshotUrl)
        : null;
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
    if (!activeDevice) {
      return (
        <div className="stand-board-empty">
          <Smartphone size={36} />
          <span>No devices open in this thread.</span>
        </div>
      );
    }

    const deviceMeta = formatDeviceMetadata(activeDevice);
    const fallbackScreenshotSrc = activeDevice.screenshotUrl
      ? normalizeDisplayUrl(activeDevice.screenshotUrl)
      : null;
    const isAndroid = activeStreamPlatform === "android";
    const defaultAspect = isAndroid ? 9 / 20 : 9 / 19.5;
    const fitted = fitDeviceStageFrame(
      frameAspect ?? defaultAspect,
      stageSize.width,
      stageSize.height,
      framed,
    );
    const showFallbackShot = streamState === "unauthorized" && fallbackScreenshotSrc !== null;
    const showLoadingOverlay = !showFallbackShot && streamState !== "streaming";
    const isLiveOnline =
      streamState === "streaming" ||
      activeDevice.status === "booted" ||
      activeDevice.status === "open";
    const nextAppearance: DeviceAppearanceValue = appearance === "dark" ? "light" : "dark";
    const nextOrientation: DeviceOrientationValue =
      orientation === "portrait" ? "landscape_left" : "portrait";

    const handleSurfacePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || streamState !== "streaming") return;
      if (openPopover !== "none") {
        setOpenPopover("none");
      }
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerTrackRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startNormX: clampUnit((event.clientX - rect.left) / rect.width),
        startNormY: clampUnit((event.clientY - rect.top) / rect.height),
        startedAt: Date.now(),
      };
    };

    const handleSurfacePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
      const track = pointerTrackRef.current;
      if (!track || track.pointerId !== event.pointerId) return;
      pointerTrackRef.current = null;
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const endNormX = clampUnit((event.clientX - rect.left) / rect.width);
      const endNormY = clampUnit((event.clientY - rect.top) / rect.height);
      const dx = event.clientX - track.startX;
      const dy = event.clientY - track.startY;
      if (dx * dx + dy * dy < 100) {
        triggerRipple(endNormX, endNormY);
        void sendDeviceAction({ type: "tap", x: endNormX, y: endNormY });
      } else {
        const durationMs = Math.min(1200, Math.max(80, Date.now() - track.startedAt));
        void sendDeviceAction({
          type: "swipe",
          x1: track.startNormX,
          y1: track.startNormY,
          x2: endNormX,
          y2: endNormY,
          durationMs,
        });
      }
    };

    const handleSurfacePointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
      if (pointerTrackRef.current?.pointerId === event.pointerId) {
        pointerTrackRef.current = null;
      }
    };

    return (
      <div
        className="stand-device-viewport"
        ref={stageElRef}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && openPopover !== "none") {
            setOpenPopover("none");
          }
        }}
      >
        <div className="stand-device-top-pill-wrap">
          {devices.length > 1 ? (
            <button
              type="button"
              className="stand-device-top-pill is-interactive"
              aria-expanded={openPopover === "switcher"}
              onClick={() =>
                setOpenPopover((prev) => (prev === "switcher" ? "none" : "switcher"))
              }
            >
              <span className={`stand-status-dot ${isLiveOnline ? "is-active" : ""}`} />
              <span className="stand-device-top-pill-name">{activeDevice.name}</span>
              <ChevronDown size={18} />
            </button>
          ) : (
            <div className="stand-device-top-pill">
              <span className={`stand-status-dot ${isLiveOnline ? "is-active" : ""}`} />
              <span className="stand-device-top-pill-name">{activeDevice.name}</span>
            </div>
          )}

          {openPopover === "switcher" && devices.length > 1 && (
            <div className="stand-device-switcher-menu" role="menu">
              {devices.map((dev) => {
                const online = dev.status === "booted" || dev.status === "open";
                const active = dev.id === activeDevice.id;
                return (
                  <button
                    key={dev.id}
                    type="button"
                    role="menuitem"
                    className={`stand-device-switcher-item ${active ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedDeviceId(dev.id);
                      setOpenPopover("none");
                    }}
                  >
                    <span className={`stand-status-dot ${online ? "is-active" : ""}`} />
                    <span className="stand-device-switcher-text">
                      <span className="stand-device-switcher-name">{dev.name}</span>
                      <span className="stand-device-switcher-meta">
                        {formatDeviceMetadata(dev)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="stand-device-center">
          <div className={`stand-device-surface ${framed ? "is-framed" : ""}`}>
            <div
              className={`stand-device-screen ${streamState === "streaming" ? "is-interactive" : ""}`}
              style={{ width: fitted.width, height: fitted.height }}
              onPointerDown={handleSurfacePointerDown}
              onPointerUp={handleSurfacePointerUp}
              onPointerCancel={handleSurfacePointerCancel}
              onLostPointerCapture={handleSurfacePointerCancel}
            >
              {streamUrl && streamState !== "unauthorized" && streamState !== "error" && (
                <img
                  key={`${activeDevice.id}:${activeDeviceHostId}:${streamGen}`}
                  ref={streamImgRef}
                  src={streamUrl}
                  alt={activeDevice.name}
                  draggable={false}
                  className={streamState === "streaming" ? "is-visible" : "is-hidden"}
                  onLoad={(event) => {
                    const img = event.currentTarget;
                    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                      setFrameAspect(img.naturalWidth / img.naturalHeight);
                      setStreamState("streaming");
                    }
                  }}
                  onError={() => {
                    if (streamUrl) {
                      void probeStreamFailure(streamUrl);
                    }
                  }}
                />
              )}

              {showFallbackShot && fallbackScreenshotSrc && (
                <img
                  src={fallbackScreenshotSrc}
                  alt={activeDevice.name}
                  draggable={false}
                  className="is-visible"
                  onLoad={(event) => {
                    const img = event.currentTarget;
                    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                      setFrameAspect(img.naturalWidth / img.naturalHeight);
                    }
                  }}
                />
              )}

              {touchRipple && (
                <span
                  key={touchRipple.id}
                  className="stand-device-ripple"
                  style={{
                    left: `${touchRipple.x * 100}%`,
                    top: `${touchRipple.y * 100}%`,
                  }}
                />
              )}
            </div>
          </div>

          {showLoadingOverlay && (
            <div
              className="stand-device-loading-overlay"
              role={streamState === "connecting" ? "status" : "alert"}
            >
              <div className="stand-device-loading-card">
                <div className="stand-device-loading-icon">
                  <Smartphone size={26} />
                </div>
                <div className="stand-device-loading-titles">
                  <p className="stand-device-loading-name">{activeDevice.name}</p>
                  <p className="stand-device-loading-meta">{deviceMeta}</p>
                </div>
                <div className="stand-device-loading-status">
                  {streamState === "connecting" && (
                    <Loader2 size={18} className="stand-device-spin" />
                  )}
                  <span>
                    {streamState === "connecting"
                      ? "Connecting video…"
                      : streamErrorText ?? "Stream disconnected."}
                  </span>
                </div>
                {streamState === "connecting" ? (
                  <div className="stand-device-progress" aria-hidden="true">
                    <span className="is-filled" />
                    <span className="is-filled" />
                  </div>
                ) : (
                  <button
                    type="button"
                    className="stand-board-btn"
                    onClick={handleReconnectStream}
                  >
                    <RefreshCw size={18} />
                    <span>Reconnect</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {(showFallbackShot || actionNotice) && (
            <div className="stand-device-bottom-notice" role="status">
              <span>{actionNotice ?? PAIRING_REQUIRED_MESSAGE}</span>
            </div>
          )}
        </div>

        <aside className="stand-device-rail-wrap" aria-label="Device controls">
          <div className="stand-device-rail">
            <button
              type="button"
              className="stand-device-rail-btn"
              aria-label="Home"
              title="Home"
              disabled={actionBusy}
              onClick={() => void sendDeviceAction({ type: "home" })}
            >
              <Home size={19} />
            </button>

            {isAndroid && (
              <>
                <button
                  type="button"
                  className="stand-device-rail-btn"
                  aria-label="Back"
                  title="Back"
                  disabled={actionBusy}
                  onClick={() => void sendDeviceAction({ type: "back" })}
                >
                  <ChevronLeft size={19} />
                </button>
                <button
                  type="button"
                  className="stand-device-rail-btn"
                  aria-label="Recents"
                  title="Recents"
                  disabled={actionBusy}
                  onClick={() => void sendDeviceAction({ type: "recents" })}
                >
                  <Square size={17} />
                </button>
              </>
            )}

            <button
              type="button"
              className="stand-device-rail-btn"
              aria-label="Rotate device"
              title="Rotate"
              disabled={actionBusy}
              onClick={() => {
                setOrientation(nextOrientation);
                void sendDeviceAction({ type: "rotate", orientation: nextOrientation });
              }}
            >
              <RotateCcw size={18} />
            </button>

            <div className="stand-device-rail-divider" aria-hidden="true" />

            <button
              type="button"
              className="stand-device-rail-btn"
              aria-label={
                nextAppearance === "light" ? "Switch to light mode" : "Switch to dark mode"
              }
              title={nextAppearance === "light" ? "Light mode" : "Dark mode"}
              disabled={actionBusy}
              onClick={() => {
                setAppearance(nextAppearance);
                void sendDeviceAction({ type: "setAppearance", value: nextAppearance });
              }}
            >
              {appearance === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <button
              type="button"
              className={`stand-device-rail-btn ${openPopover === "type" ? "is-active" : ""}`}
              aria-label="Type text"
              aria-pressed={openPopover === "type"}
              title="Type text"
              onClick={() => setOpenPopover((prev) => (prev === "type" ? "none" : "type"))}
            >
              <Type size={18} />
            </button>

            <button
              type="button"
              className="stand-device-rail-btn"
              aria-label="Reconnect video"
              title="Reconnect"
              onClick={handleReconnectStream}
            >
              <RefreshCw size={18} className={streamState === "connecting" ? "stand-device-spin" : ""} />
            </button>

            <button
              type="button"
              className="stand-device-rail-btn"
              aria-label={screenshotBusy ? "Capturing screenshot" : "Save screenshot"}
              title="Screenshot"
              disabled={screenshotBusy}
              onClick={() => void handleDownloadScreenshot()}
            >
              {screenshotBusy ? (
                <Loader2 size={18} className="stand-device-spin" />
              ) : (
                <Camera size={18} />
              )}
            </button>

            <button
              type="button"
              className={`stand-device-rail-btn ${openPopover === "more" || openPopover === "url" ? "is-active" : ""}`}
              aria-label="More device actions"
              aria-expanded={openPopover === "more" || openPopover === "url"}
              title="More"
              onClick={() =>
                setOpenPopover((prev) => (prev === "more" || prev === "url" ? "none" : "more"))
              }
            >
              <MoreHorizontal size={18} />
            </button>

            <div className="stand-device-rail-divider" aria-hidden="true" />

            <button
              type="button"
              className={`stand-device-rail-btn ${framed ? "is-active" : ""}`}
              aria-label={framed ? "Edge-to-edge view" : "Framed device view"}
              aria-pressed={framed}
              title={framed ? "Edge-to-edge fit" : "Device frame"}
              onClick={() => setFramed((prev) => !prev)}
            >
              <Smartphone size={18} />
            </button>
          </div>

          {openPopover === "type" && (
            <form
              className="stand-device-popover"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmitTypeText();
              }}
            >
              <input
                ref={typeInputRef}
                type="text"
                className="stand-device-popover-input"
                placeholder="Type text to device…"
                value={typeInput}
                onChange={(event) => setTypeInput(event.target.value)}
              />
              <button
                type="submit"
                className="stand-device-popover-submit"
                aria-label="Send text"
                disabled={actionBusy || typeInput.length === 0}
              >
                <Send size={18} />
              </button>
            </form>
          )}

          {openPopover === "url" && (
            <form
              className="stand-device-popover"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmitOpenUrl();
              }}
            >
              <input
                ref={urlInputRef}
                type="text"
                className="stand-device-popover-input"
                placeholder="https:// or deep link…"
                value={urlInput}
                onChange={(event) => setUrlInput(event.target.value)}
              />
              <button
                type="submit"
                className="stand-device-popover-submit"
                aria-label="Open URL"
                disabled={actionBusy || urlInput.trim().length === 0}
              >
                <ArrowUpRight size={18} />
              </button>
            </form>
          )}

          {openPopover === "more" && (
            <div className="stand-device-more-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="stand-device-more-item"
                onClick={() => setOpenPopover("url")}
              >
                <Link size={18} />
                <span>Open URL</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="stand-device-more-item"
                onClick={handleReconnectStream}
              >
                <RefreshCw size={18} />
                <span>Reconnect stream</span>
              </button>
              <div className="stand-device-more-divider" aria-hidden="true" />
              <button
                type="button"
                role="menuitem"
                className="stand-device-more-item is-danger"
                disabled={actionBusy}
                onClick={() => {
                  setOpenPopover("none");
                  void sendDeviceAction({ type: "shutdown" });
                }}
              >
                <Power size={18} />
                <span>Power off</span>
              </button>
            </div>
          )}
        </aside>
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
      {tabsToRender.length > 1 && (
        <nav className="stand-board-floating-tabs" aria-label="Stand mode">
          {tabsToRender.map((kind) => (
            <button
              key={kind}
              type="button"
              className={`stand-board-tab ${kind === activeKind ? "is-active" : ""}`}
              onClick={() => onSelectKind(kind)}
            >
              {renderKindIcon(kind)}
              <span>{KIND_LABELS[kind]}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="stand-board-floating-actions">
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

      <main className={`stand-board-body ${activeKind === "device" ? "is-device-mode" : ""}`}>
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
