import { useEffect, useRef, useState } from "react";
import { Film, FileText, Mic, MicOff, Music, Paperclip, Send, X } from "lucide-react";
import type { T3SendMode, UploadAttachmentInput } from "@t3-office/protocol";

export interface ComposerBarProps {
  readonly draft: string;
  readonly tentativeVoice: string;
  readonly recording: boolean;
  readonly sttLabel: string;
  readonly disabled: boolean;
  readonly onChangeDraft: (next: string) => void;
  readonly onStartVoice: () => void;
  readonly onStopVoice: () => void;
  readonly onSend: (text: string, mode: T3SendMode, attachments: UploadAttachmentInput[]) => void;
}

async function fileToUpload(file: File): Promise<UploadAttachmentInput> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return {
    name: file.name || `paste-${Date.now()}.png`,
    mimeType: file.type || "image/png",
    base64: btoa(binary),
  };
}

export function ComposerBar(props: ComposerBarProps) {
  const {
    draft,
    tentativeVoice,
    recording,
    sttLabel,
    disabled,
    onChangeDraft,
    onStartVoice,
    onStopVoice,
    onSend,
  } = props;

  const [mode, setMode] = useState<T3SendMode>("auto");
  const [attachments, setAttachments] = useState<UploadAttachmentInput[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const spaceHoldingRef = useRef(false);

  const displayedText =
    tentativeVoice.length > 0
      ? draft.length > 0
        ? `${draft} ${tentativeVoice}`
        : tentativeVoice
      : draft;

  useEffect(() => {
    const isTyping = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled || e.repeat || e.code !== "Space" || isTyping(e.target)) return;
      e.preventDefault();
      spaceHoldingRef.current = true;
      onStartVoice();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" && spaceHoldingRef.current) {
        e.preventDefault();
        spaceHoldingRef.current = false;
        onStopVoice();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [disabled, onStartVoice, onStopVoice]);

  const submit = () => {
    const clean = displayedText.trim();
    if (clean.length === 0 && attachments.length === 0) return;
    onSend(clean, mode, attachments);
    onChangeDraft("");
    setAttachments([]);
  };

  const addFiles = async (files: readonly File[]) => {
    if (files.length === 0) return;
    const converted = await Promise.all(files.map(fileToUpload));
    setAttachments((prev) => [...prev, ...converted].slice(0, 8));
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files: File[] = [];
    for (const item of Array.from(e.clipboardData.items)) {
      if (item.kind === "file") {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length === 0) return;
    e.preventDefault();
    await addFiles(files);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await addFiles(Array.from(e.target.files ?? []));
    e.target.value = "";
  };

  return (
    <div
      className={`composer ${dragging ? "composer-drag" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (disabled) return;
        void addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      {attachments.length > 0 && (
        <div className="composer-attachments">
          {attachments.map((att, idx) => (
            <span key={`${att.name}-${idx}`} className="att-chip">
              {att.mimeType.startsWith("image/") ? (
                <img
                  src={`data:${att.mimeType};base64,${att.base64}`}
                  alt={att.name}
                  className="att-thumb"
                />
              ) : att.mimeType.startsWith("video/") ? (
                <Film size={12} />
              ) : att.mimeType.startsWith("audio/") ? (
                <Music size={12} />
              ) : (
                <FileText size={12} />
              )}
              <span className="att-name">{att.name}</span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  display: "flex",
                }}
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      <textarea
        className="composer-textarea"
        placeholder={
          recording
            ? "Listening via T3 /ws/voice — transcript appears live here…"
            : "Hold PTT (or Space outside input), drop/paste image, video, audio or file, Enter to send…"
        }
        value={displayedText}
        onChange={(e) => onChangeDraft(e.target.value)}
        onPaste={(e) => void handlePaste(e)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        disabled={disabled}
      />

      <div className="composer-row">
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className={`btn ptt ${recording ? "recording" : ""}`}
            disabled={disabled}
            onPointerDown={(e) => {
              e.preventDefault();
              onStartVoice();
            }}
            onPointerUp={() => onStopVoice()}
            onPointerLeave={() => {
              if (recording) onStopVoice();
            }}
            title={`Push-to-talk (${sttLabel})`}
          >
            {recording ? <MicOff size={14} /> : <Mic size={14} />}
            {recording ? "Release to Finish" : "Hold to Talk"}
          </button>

          <button
            type="button"
            className="btn"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            title="Attach image, video, audio, or file"
          >
            <Paperclip size={14} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*,audio/*,.pdf,.txt,.md,.json,.csv,.zip"
            multiple
            style={{ display: "none" }}
            onChange={(e) => void handleFilesSelected(e)}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <select
            className="select-compact"
            value={mode}
            onChange={(e) => setMode(e.target.value as T3SendMode)}
            title="Delivery mode"
          >
            <option value="auto">Auto</option>
            <option value="steer">Steer</option>
            <option value="queue">Queue</option>
          </select>

          <button
            type="button"
            className="btn primary"
            disabled={disabled || (displayedText.trim().length === 0 && attachments.length === 0)}
            onClick={submit}
          >
            <Send size={13} /> Send
          </button>
        </div>
      </div>

      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{sttLabel}</div>
    </div>
  );
}
