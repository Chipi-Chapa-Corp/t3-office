import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUp, Film, FileText, Lock, Mic, MicOff, Music, Paperclip, Presentation, X } from "lucide-react";
import type { T3SendMode, UploadAttachmentInput } from "@t3-office/protocol";
import type { ComposerDraft } from "../lib/composerDraft.ts";
import { shouldIgnoreGlobalVoiceShortcut } from "../lib/keyboardShortcuts.ts";

export interface ComposerLiveAuthor {
  readonly name: string;
  readonly color?: string;
  readonly recording: boolean;
}

export interface ComposerBarProps {
  readonly autoFocus?: boolean;
  readonly draft: ComposerDraft;
  readonly attachments: readonly UploadAttachmentInput[];
  readonly recording: boolean;
  readonly disabled: boolean;
  readonly lockedReason?: string | null;
  readonly liveAuthor?: ComposerLiveAuthor | null;
  readonly headerSlot?: React.ReactNode;
  readonly onChangeDraft: (next: string) => void;
  readonly onChangeAttachments: (
    next:
      | UploadAttachmentInput[]
      | ((prev: readonly UploadAttachmentInput[]) => UploadAttachmentInput[]),
  ) => void;
  readonly onAttachBoard: (() => void) | null;
  readonly onTypingPulse: () => void;
  readonly onToggleVoice: (autoSendOnStop?: boolean) => void;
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

export function releaseComposerFocus() {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused.closest(".composer-shell")) focused.blur();
}

export const ComposerBar = memo(function ComposerBar(props: ComposerBarProps) {
  const {
    draft,
    attachments,
    recording,
    disabled,
    lockedReason,
    liveAuthor,
    headerSlot,
    onChangeDraft,
    onChangeAttachments,
    onAttachBoard,
    onTypingPulse,
    onToggleVoice,
    onSend,
  } = props;

  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const { text, tentativeVoice } = useSyncExternalStore(draft.subscribe, draft.read);
  const displayedText =
    tentativeVoice.length > 0 ? (text.length > 0 ? `${text} ${tentativeVoice}` : tentativeVoice) : text;

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [displayedText]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shouldIgnoreGlobalVoiceShortcut(e, disabled)) return;
      e.preventDefault();
      onToggleVoice(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, onToggleVoice]);

  const submit = (mode: T3SendMode) => {
    if (disabled) return;
    const clean = displayedText.trim();
    if (clean.length === 0 && attachments.length === 0) return;
    const sent = onSend(clean, mode, [...attachments]);
    if (sent) {
      releaseComposerFocus();
      onChangeDraft("");
      onChangeAttachments([]);
    }
  };

  const addFiles = async (files: readonly File[]) => {
    if (disabled || files.length === 0) return;
    const converted = await Promise.all(files.map(fileToUpload));
    onChangeAttachments((prev) => [...prev, ...converted].slice(0, 8));
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (disabled) return;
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
    if (disabled) return;
    await addFiles(Array.from(e.target.files ?? []));
    e.target.value = "";
  };

  const placeholderText = disabled
    ? recording
      ? `${liveAuthor?.name ? `${liveAuthor.name}: ` : ""}Listening…`
      : lockedReason || "Message…"
    : recording
      ? "Listening… (V or Stop)"
      : "Message… (Ctrl+Enter to queue)";

  return (
    <div className="composer-shell">
      <div
        className={`composer ${dragging ? "composer-drag" : ""} ${disabled ? "is-locked" : ""}`}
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
        {(headerSlot || liveAuthor) && (
          <div className="composer-header">
            {headerSlot}
            {liveAuthor && (
              <span className={`composer-live-author ${liveAuthor.recording ? "is-recording" : ""}`}>
                <span
                  className="composer-live-dot"
                  style={{ backgroundColor: liveAuthor.color ?? "#38bdf8" }}
                />
                <span className="composer-live-name">{liveAuthor.name}</span>
                {liveAuthor.recording && <Mic size={13} className="composer-live-mic" />}
              </span>
            )}
          </div>
        )}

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
                      <X size={14} strokeWidth={2.4} />
                    </button>
                  </div>
                );
              }

              if (att.mimeType.startsWith("video/")) {
                return (
                  <div key={`${att.name}-${idx}`} className="att-tile is-media" title={att.name}>
                    <Film size={24} className="att-tile-icon" />
                    <span className="att-tile-label">{att.name || "Video"}</span>
                    <button
                      type="button"
                      className="att-tile-remove"
                      aria-label={`Remove ${att.name}`}
                      onClick={removeAttachment}
                    >
                      <X size={14} strokeWidth={2.4} />
                    </button>
                  </div>
                );
              }

              return (
                <span key={`${att.name}-${idx}`} className="att-file-chip" title={att.name}>
                  {att.mimeType.startsWith("audio/") ? (
                    <Music size={16} className="att-file-icon" />
                  ) : (
                    <FileText size={16} className="att-file-icon" />
                  )}
                  <span className="att-name">{att.name}</span>
                  <button
                    type="button"
                    className="att-remove-btn"
                    aria-label={`Remove ${att.name}`}
                    onClick={removeAttachment}
                  >
                    <X size={14} />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        <textarea
          autoFocus={props.autoFocus}
          ref={textareaRef}
          rows={1}
          className="composer-textarea"
          placeholder={placeholderText}
          value={displayedText}
          onChange={(e) => {
            if (disabled) return;
            onChangeDraft(e.target.value);
            if (e.target.value.length > 0) {
              onTypingPulse();
            }
          }}
          onPaste={(e) => void handlePaste(e)}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key !== "Escape") {
              e.stopPropagation();
            }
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
              onClick={() => {
                if (!disabled) onToggleVoice(false);
              }}
              title={
                disabled
                  ? lockedReason || "Locked"
                  : "Toggle voice dictation (V to record & send)"
              }
            >
              {recording ? <MicOff size={17} /> : <Mic size={17} />}
              <span>{recording ? "Stop" : "Talk"}</span>
            </button>

            <button
              type="button"
              className="btn-circle"
              disabled={disabled}
              onClick={() => {
                if (!disabled) fileInputRef.current?.click();
              }}
              title={disabled ? lockedReason || "Locked" : "Attach media or file"}
            >
              <Paperclip size={19} />
            </button>
            {onAttachBoard && !disabled && (
              <button type="button" className="btn-circle" onClick={onAttachBoard} title="Attach the whiteboard" aria-label="Attach the whiteboard">
                <Presentation size={19} />
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*,audio/*,.pdf,.txt,.md,.json,.csv,.zip"
              multiple
              disabled={disabled}
              style={{ display: "none" }}
              onChange={(e) => void handleFilesSelected(e)}
            />
            {disabled && lockedReason && (
              <span className="composer-locked-hint" title={lockedReason}>
                <Lock size={14} />
              </span>
            )}
          </div>

          <button
            type="button"
            className="btn-circle send"
            disabled={disabled || (displayedText.trim().length === 0 && attachments.length === 0)}
            onClick={() => submit("auto")}
            title={disabled ? lockedReason || "Locked" : "Send (Enter = steer/send, Ctrl+Enter = queue)"}
          >
            <ArrowUp size={20} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </div>
  );
});
