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
  return (
    <div
      className="world-composer"
      ref={anchor}
      onWheel={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="world-composer-head">
        {onClose && project}
        {settings ? (
          <button
            type="button"
            className="world-composer-summary"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {!onClose && <><Folder size={16} /><span>{project}</span></>}
            <span title={model}>{model || "Default model"}</span>
            <ChevronDown size={16} />
          </button>
        ) : <span className="floating-agent-name">{project}</span>}
        <button
          type="button"
          className="floating-expand-btn"
          onClick={onClose ?? onExpand}
          title={onClose ? "Close" : "Expand full-screen chat"}
        >
          {onClose ? <X size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      {expanded && settings && <div className="world-composer-settings">{settings}</div>}
      {children}
    </div>
  );
}
