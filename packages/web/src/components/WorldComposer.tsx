import { useState, type ReactNode, type Ref } from "react";
import { ChevronDown, Folder, Maximize2, X } from "lucide-react";

interface WorldComposerProps {
  readonly anchor: Ref<HTMLDivElement>;
  readonly project: ReactNode;
  readonly model: string | undefined;
  readonly settings: ReactNode;
  readonly onClose?: () => void;
  readonly onExpand?: () => void;
  readonly children: ReactNode;
}

export function WorldComposer({
  anchor, project, model, settings, onClose, onExpand, children,
}: WorldComposerProps) {
  const [expanded, setExpanded] = useState(false);
  const projectIsCustom = typeof project !== "string";
  return (
    <div
      className="world-composer"
      ref={anchor}
      onWheel={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="world-composer-head">
        {projectIsCustom && project}
        {settings ? (
          <button
            type="button"
            className="world-composer-summary"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {!projectIsCustom && <><Folder size={16} /><span>{project}</span></>}
            <span title={model}>{model || "Default model"}</span>
            <ChevronDown size={16} />
          </button>
        ) : !projectIsCustom && <span className="floating-agent-name">{project}</span>}
        <div className="world-composer-actions">
          {onExpand && (
            <button
              type="button"
              className="floating-expand-btn"
              onClick={onExpand}
              title="Expand full-screen chat"
            >
              <Maximize2 size={16} />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              className="floating-expand-btn"
              onClick={onClose}
              title="Close"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>
      {expanded && settings && <div className="world-composer-settings">{settings}</div>}
      {children}
    </div>
  );
}
