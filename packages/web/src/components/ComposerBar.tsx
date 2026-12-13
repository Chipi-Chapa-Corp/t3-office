import { memo, useEffect, useRef, useState } from "react";
import { ArrowUp, Film, FileText, Mic, MicOff, Music, Paperclip, X } from "lucide-react";
import type { T3SendMode, UploadAttachmentInput } from "@t3-office/protocol";

export interface ComposerBarProps {
  readonly draft: string;
  readonly tentativeVoice: string;
  readonly recording: boolean;
  readonly disabled: boolean;
  readonly onChangeDraft: (next: string) => void;
  readonly onTypingPulse: () => void;
  readonly onToggleVoice: () => void;
  readonly onSend: (
    text: string,
    mode: T3SendMode,
    attachments: UploadAttachmentInput[],
  ) => boolean;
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

export const ComposerBar = memo(function ComposerBar(props: ComposerBarProps) {
  const {
    draft,
    tentativeVoice,
    recording,
    disabled,
    onChangeDraft,
    onTypingPulse,
    onToggleVoice,
    onSend,
  } = props;

  const [attachments, setAttachments] = useState<UploadAttachmentInput[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
      if (disabled || e.repeat || e.code !== "KeyV" || isTyping(e.target)) return;
      e.preventDefault();
      onToggleVoice();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, onToggleVoice]);

  const submit = (mode: T3SendMode) => {
    const clean = displayedText.trim();
    if (clean.length === 0 && attachments.length === 0) return;
    const sent = onSend(clean, mode, attachments);
    if (sent) {
      onChangeDraft("");
      setAttachments([]);
    }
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
    <div className="composer-shell">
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
          placeholder={recording ? "Listening… (V or Stop)" : "Message… (Ctrl+Enter to queue)"}
          value={displayedText}
          onChange={(e) => {
            onChangeDraft(e.target.value);
            if (e.target.value.length > 0) {
              onTypingPulse();
            }
          }}
          onPaste={(e) => void handlePaste(e)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              submit("queue");
              return;
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit("auto");
            }
          }}
          disabled={disabled}
        />

        <div className="composer-row">
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button
              type="button"
              className={`btn ptt ${recording ? "recording" : ""}`}
              disabled={disabled}
              onClick={onToggleVoice}
              title="Toggle voice dictation (V)"
            >
              {recording ? <MicOff size={13} /> : <Mic size={13} />}
              {recording ? "Stop" : "Talk"}
            </button>

            <button
              type="button"
              className="btn-circle"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
              title="Attach media or file"
            >
              <Paperclip size={15} />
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

          <button
            type="button"
            className="btn-circle send"
            disabled={disabled || (displayedText.trim().length === 0 && attachments.length === 0)}
            onClick={() => submit("auto")}
            title="Send (Enter = steer/send, Ctrl+Enter = queue)"
          >
            <ArrowUp size={16} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </div>
  );
});
