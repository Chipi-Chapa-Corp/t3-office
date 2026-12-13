import { useState } from "react";
import { Check, Copy, FileText } from "lucide-react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

export interface ChatMarkdownProps {
  readonly text: string;
  readonly hostId: string | null;
  readonly threadId: string | null;
  readonly onOpenLightbox: (url: string) => void;
}

type MediaKind = "image" | "video" | "audio" | "file";

function detectMediaKind(src: string): MediaKind {
  const clean = src.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  if (/\.(mp4|webm|mov|m4v|ogv|mkv)$/.test(clean)) return "video";
  if (/\.(mp3|wav|ogg|m4a|flac|aac|opus)$/.test(clean)) return "audio";
  if (/\.(pdf|zip|tar|gz|dmg|apk)$/.test(clean)) return "file";
  return "image";
}

function resolveMediaSrc(src: string, hostId: string | null, threadId: string | null): string {
  if (
    src.startsWith("http://") ||
    src.startsWith("https://") ||
    src.startsWith("data:") ||
    src.startsWith("/api/hosts/")
  ) {
    return src;
  }
  if (!hostId) {
    return src;
  }
  if (src.startsWith("/api/") || src.startsWith("/assets/")) {
    return `/api/hosts/${encodeURIComponent(hostId)}/asset?path=${encodeURIComponent(src)}`;
  }
  const normalizedPath = src.startsWith("file://")
    ? decodeURIComponent(src.slice("file://".length))
    : src;
  if (threadId) {
    const params = new URLSearchParams({
      threadId,
      mediaPath: normalizedPath,
    });
    return `/api/hosts/${encodeURIComponent(hostId)}/asset?${params.toString()}`;
  }
  return `/api/hosts/${encodeURIComponent(hostId)}/asset?path=${encodeURIComponent(normalizedPath)}`;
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
          {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>
      </div>
      <pre className="md-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function ChatMarkdown({ text, hostId, threadId, onOpenLightbox }: ChatMarkdownProps) {
  return (
    <div className="md-body">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a({ href, children }) {
            const url = href ?? "";
            const isLocalFile = url.startsWith("file://");
            const resolved = isLocalFile ? resolveMediaSrc(url, hostId, threadId) : url;
            return (
              <a href={resolved} target="_blank" rel="noreferrer" className="md-link">
                {children}
              </a>
            );
          },
          img({ src, alt }) {
            const raw = src ?? "";
            if (!raw) return null;
            const resolved = resolveMediaSrc(raw, hostId, threadId);
            const kind = detectMediaKind(raw);
            if (kind === "video") {
              return (
                <div className="md-media-card">
                  <video
                    src={resolved}
                    controls
                    playsInline
                    preload="metadata"
                    className="msg-video"
                  />
                  {alt && <div className="md-media-caption">{alt}</div>}
                </div>
              );
            }
            if (kind === "audio") {
              return (
                <div className="md-media-card">
                  {alt && <div className="md-media-caption">{alt}</div>}
                  <audio src={resolved} controls preload="metadata" className="msg-audio" />
                </div>
              );
            }
            if (kind === "file") {
              return (
                <a href={resolved} target="_blank" rel="noreferrer" className="file-chip">
                  <FileText size={14} /> {alt || raw.split("/").pop() || "File"}
                </a>
              );
            }
            return (
              <img
                src={resolved}
                alt={alt ?? "image"}
                className="msg-image md-image"
                loading="lazy"
                onClick={() => onOpenLightbox(resolved)}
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
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
