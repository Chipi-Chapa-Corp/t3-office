import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, Film, FileText, Mic, MicOff, Music, Paperclip, X } from "lucide-react";
import type { T3SendMode, UploadAttachmentInput } from "@t3-office/protocol";

export interface ComposerBarProps {
  readonly draft: string;
  readonly attachments: readonly UploadAttachmentInput[];
  readonly tentativeVoice: string;
  readonly recording: boolean;
  readonly disabled: boolean;
  readonly headerSlot?: React.ReactNode;
  readonly onChangeDraft: (next: string) => void;
  readonly onChangeAttachments: (
    next:
      | UploadAttachmentInput[]
      | ((prev: readonly UploadAttachmentInput[]) => UploadAttachmentInput[]),
  ) => void;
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
    attachments,
    tentativeVoice,
    recording,
    disabled,
    headerSlot,
    onChangeDraft,
    onChangeAttachments,
    onTypingPulse,
    onToggleVoice,
    onSend,
  } = props;

  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const displayedText =
    tentativeVoice.length > 0
      ? draft.length > 0
        ? `${draft} ${tentativeVoice}`
        : tentativeVoice
      : draft;

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(240, Math.max(44, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 240 ? "auto" : "hidden";
  }, [displayedText]);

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
    const sent = onSend(clean, mode, [...attachments]);
    if (sent) {
      onChangeDraft("");
      onChangeAttachments([]);
    }
  };

  const addFiles = async (files: readonly File[]) => {
    if (files.length === 0) return;
    const converted = await Promise.all(files.map(fileToUpload));
    onChangeAttachments((prev) => [...prev, ...converted].slice(0, 8));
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
        {headerSlot && <div className="composer-header">{headerSlot}</div>}

        {attachments.length > 0 && (
          <div className="composer-attachments">
            {attachments.map((att, idx) => {
              const removeAttachment = () =>
                onChangeAttachments((prev) => prev.filter((_, i) => i !== idx));

              if (att.mimeType.startsWith("image/")) {
                return (
                  <div key={`${att.name}-${idx}`} className="att-tile is-image" title={att.name}>
                    <img
                      src={`data:${att.mimeType};base64,${att.base64}`}
                      alt={att.name}
                      className="att-tile-img"
                    />
                    <button
                      type="button"
                      className="att-tile-remove"
                      aria-label={`Remove ${att.name}`}
                      onClick={removeAttachment}
                    >
                      <X size={11} strokeWidth={2.4} />
                    </button>
                  </div>
                );
              }

              if (att.mimeType.startsWith("video/")) {
                return (
                  <div key={`${att.name}-${idx}`} className="att-tile is-media" title={att.name}>
                    <Film size={20} className="att-tile-icon" />
                    <span className="att-tile-label">{att.name || "Video"}</span>
                    <button
                      type="button"
                      className="att-tile-remove"
                      aria-label={`Remove ${att.name}`}
                      onClick={removeAttachment}
                    >
                      <X size={11} strokeWidth={2.4} />
                    </button>
                  </div>
                );
              }

              return (
                <span key={`${att.name}-${idx}`} className="att-file-chip" title={att.name}>
                  {att.mimeType.startsWith("audio/") ? (
                    <Music size={13} className="att-file-icon" />
                  ) : (
                    <FileText size={13} className="att-file-icon" />
                  )}
                  <span className="att-name">{att.name}</span>
                  <button
                    type="button"
                    className="att-remove-btn"
                    aria-label={`Remove ${att.name}`}
                    onClick={removeAttachment}
                  >
                    <X size={11} />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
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
          <div className="composer-controls">
            <button
              type="button"
              className={`btn ptt ${recording ? "recording" : ""}`}
              disabled={disabled}
              onClick={onToggleVoice}
              title="Toggle voice dictation (V)"
            >
              {recording ? <MicOff size={13} /> : <Mic size={13} />}
              <span>{recording ? "Stop" : "Talk"}</span>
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
            <ArrowUp size={16} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </div>
  );
});
