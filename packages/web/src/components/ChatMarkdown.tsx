import { createContext, memo, useContext, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Check, Copy, Download, FileText, Film, Maximize2, Music } from "lucide-react";
import type { T3AttachmentKind } from "@t3-office/protocol";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { withBasePath } from "../lib/appUrl.ts";

export interface ChatMarkdownProps {
  readonly text: string;
  readonly hostId: string | null;
  readonly threadId: string | null;
  readonly onOpenLightbox: (url: string, caption?: string) => void;
}

type MediaContextValue = Omit<ChatMarkdownProps, "text">;
const MediaContext = createContext<MediaContextValue | null>(null);

function useMedia() {
  const media = useContext(MediaContext);
  if (!media) throw new Error("Missing markdown media context");
  return media;
}

const REMARK_PLUGINS = [remarkGfm];

const IMAGE_CACHE_LIMIT = 600;
const loadedImageUrls = new Set<string>();
const failedImageUrls = new Set<string>();

function addBounded(set: Set<string>, key: string): void {
  if (set.size >= IMAGE_CACHE_LIMIT) {
    const oldest = set.values().next().value;
    if (oldest !== undefined) set.delete(oldest);
  }
  set.add(key);
}

export function isImageLoaded(url: string): boolean {
  return loadedImageUrls.has(url);
}

export function isImageFailed(url: string): boolean {
  return failedImageUrls.has(url);
}

export function markImageLoaded(url: string): void {
  failedImageUrls.delete(url);
  addBounded(loadedImageUrls, url);
}

export function markImageFailed(url: string): void {
  loadedImageUrls.delete(url);
  addBounded(failedImageUrls, url);
}

export function detectMediaKind(src: string): T3AttachmentKind {
  const clean = src.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  if (/\.(mp4|webm|mov|m4v|ogv|mkv)$/.test(clean)) return "video";
  if (/\.(mp3|wav|ogg|m4a|flac|aac|opus)$/.test(clean)) return "audio";
  if (/\.(pdf|zip|tar|gz|dmg|apk)$/.test(clean)) return "file";
  return "image";
}

export function resolveMediaSrc(
  src: string,
  hostId: string | null,
  threadId: string | null,
): string {
  if (
    src.startsWith("http://") ||
    src.startsWith("https://") ||
    src.startsWith("data:") ||
    src.startsWith("/api/hosts/") ||
    src.startsWith("/api/office-attachments/") ||
    src.startsWith("/.proxy/")
  ) {
    return withBasePath(src);
  }
  if (!hostId) {
    return src;
  }
  const endpoint = withBasePath(`/api/hosts/${encodeURIComponent(hostId)}/asset`);
  const normalizedPath = src.startsWith("file://")
    ? decodeURIComponent(src.slice("file://".length))
    : src;
  if (threadId && !src.startsWith("/api/") && !src.startsWith("/assets/")) {
    const params = new URLSearchParams({
      threadId,
      mediaPath: normalizedPath,
    });
    return `${endpoint}?${params.toString()}`;
  }
  return `${endpoint}?path=${encodeURIComponent(normalizedPath)}`;
}

function CodeBlock({ language, code }: { readonly language: string | null; readonly code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div className="md-code-wrap">
      <div className="md-code-head">
        <span>{language ?? "code"}</span>
        <button type="button" className="icon-btn" onClick={copy} title="Copy code">
          {copied ? <Check size={15} /> : <Copy size={15} />}
        </button>
      </div>
      <pre className="md-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MediaCard({
  kind,
  url: source,
  name,
  mimeType,
  onOpenLightbox,
  onError,
}: {
  readonly kind: T3AttachmentKind;
  readonly url: string;
  readonly name: string;
  readonly mimeType?: string;
  readonly onOpenLightbox: ChatMarkdownProps["onOpenLightbox"];
  readonly onError?: () => void;
}) {
  const url = withBasePath(source);
  const [failed, setFailed] = useState(() => kind === "image" && isImageFailed(url));
  const [playable, setPlayable] = useState(
    () => kind === "file" || (kind === "image" && isImageLoaded(url)),
  );

  useEffect(() => {
    setFailed(kind === "image" && isImageFailed(url));
    setPlayable(kind === "file" || (kind === "image" && isImageLoaded(url)));
  }, [url, kind]);

  if (!url || failed) {
    return null;
  }

  const handleLoadError = () => {
    if (kind === "image") {
      markImageFailed(url);
    }
    setFailed(true);
    onError?.();
  };

  const handleLoadedMetadata = (el: HTMLMediaElement) => {
    const validDuration = Number.isFinite(el.duration) && el.duration > 0;
    const validVideo =
      el instanceof HTMLVideoElement && el.videoWidth > 0 && el.videoHeight > 0;
    if (validDuration || validVideo) {
      setPlayable(true);
    } else {
      handleLoadError();
    }
  };

  if (kind === "file") {
    return (
      <a className="media-card media-file-card" href={url} download target="_blank" rel="noreferrer">
        <FileText size={22} />
        <span className="media-name">
          {name}
          {mimeType && <span className="media-mime">{mimeType}</span>}
        </span>
        <Download size={18} aria-label="Download" />
      </a>
    );
  }

  const open = (
    <a
      className="media-action"
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label="Open original"
      title="Open original"
    >
      <ArrowUpRight size={18} />
    </a>
  );

  if (kind === "image") {
    return (
      <span
        className="media-card media-image-card"
        style={playable ? undefined : { display: "none" }}
      >
        <span className="media-preview">
          <button
            type="button"
            aria-label={name ? `Expand ${name}` : "Expand image"}
            onClick={(event) => {
              event.preventDefault();
              onOpenLightbox(url, name);
            }}
          >
            <img
              src={url}
              alt={name}
              loading="eager"
              onError={handleLoadError}
              onLoad={(e) => {
                if (e.currentTarget.naturalWidth === 0) {
                  handleLoadError();
                } else {
                  markImageLoaded(url);
                  setPlayable(true);
                }
              }}
            />
            <span className="media-action">
              <Maximize2 size={17} /> Expand
            </span>
          </button>
          {open}
        </span>
        {name && <span className="media-caption">{name}</span>}
      </span>
    );
  }

  const isVideo = kind === "video";
  const Icon = isVideo ? Film : Music;
  return (
    <span
      className={`media-card media-${kind}-card`}
      style={playable ? undefined : { display: "none" }}
    >
      {isVideo && (
        <video
          src={url}
          controls
          playsInline
          preload="metadata"
          aria-label={name}
          onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget)}
          onError={handleLoadError}
        />
      )}
      <span className="media-caption">
        <Icon size={18} />
        <span className="media-name">{name}</span>
        {open}
      </span>
      {!isVideo && (
        <audio
          src={url}
          controls
          preload="metadata"
          aria-label={name}
          onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget)}
          onError={handleLoadError}
        />
      )}
    </span>
  );
}

const MARKDOWN_COMPONENTS: Components = {
  a({ href = "", children }) {
    const { hostId, threadId } = useMedia();
    const resolved = href.startsWith("file://") ? resolveMediaSrc(href, hostId, threadId) : withBasePath(href);
    return (
      <a href={resolved} target="_blank" rel="noreferrer" className="md-link">
        {children}
      </a>
    );
  },
  img({ src, alt }) {
    const { hostId, threadId, onOpenLightbox } = useMedia();
    if (!src) return null;
    const kind = detectMediaKind(src);
    const filename = src.split(/[?#]/)[0]?.split("/").pop();
    return (
      <MediaCard
        kind={kind}
        url={resolveMediaSrc(src, hostId, threadId)}
        name={alt || (kind === "image" ? "" : filename || kind)}
        onOpenLightbox={onOpenLightbox}
      />
    );
  },
  pre({ children }) {
    return <>{children}</>;
  },
  code({ className, children }) {
    const raw = String(children).replace(/\n$/, "");
    const langMatch = /language-([^\s]+)/.exec(className ?? "");
    const isBlock = Boolean(langMatch) || raw.includes("\n");
    if (!isBlock) {
      return <code className="md-inline-code">{raw}</code>;
    }
    return <CodeBlock language={langMatch?.[1] ?? null} code={raw} />;
  },
  table({ children }) {
    return (
      <div className="md-table-wrap">
        <table className="md-table">{children}</table>
      </div>
    );
  },
};

export const ChatMarkdown = memo(function ChatMarkdown({
  text,
  hostId,
  threadId,
  onOpenLightbox,
}: ChatMarkdownProps) {
  const media = useMemo(
    () => ({ hostId, threadId, onOpenLightbox }),
    [hostId, threadId, onOpenLightbox],
  );

  return (
    <div className="md-body">
      <MediaContext.Provider value={media}>
        <Markdown remarkPlugins={REMARK_PLUGINS} components={MARKDOWN_COMPONENTS}>
          {text}
        </Markdown>
      </MediaContext.Provider>
    </div>
  );
});
