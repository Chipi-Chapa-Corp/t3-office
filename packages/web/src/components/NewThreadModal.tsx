import { useState } from "react";
import { X } from "lucide-react";
import type { T3HostSummary } from "@t3-office/protocol";

export interface NewThreadModalProps {
  readonly hosts: readonly T3HostSummary[];
  readonly onClose: () => void;
  readonly onLaunch: (payload: {
    hostId: string;
    projectId: string | null;
    title: string;
    message?: string;
    scratch: boolean;
    worktree: boolean;
  }) => void;
}

export function NewThreadModal({ hosts, onClose, onLaunch }: NewThreadModalProps) {
  const connectedHosts = hosts.filter((h) => h.connected);
  const [hostId, setHostId] = useState(connectedHosts[0]?.id ?? "");
  const selectedHost = connectedHosts.find((h) => h.id === hostId) ?? null;
  const [projectId, setProjectId] = useState<string>(selectedHost?.projects[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [scratch, setScratch] = useState(false);
  const [worktree, setWorktree] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostId || !title.trim()) return;
    onLaunch({
      hostId,
      projectId: scratch ? null : projectId || selectedHost?.projects[0]?.id || null,
      title: title.trim(),
      message: message.trim() || undefined,
      scratch,
      worktree,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Open a New Room (T3 Thread)</h3>
          <button className="btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="field">
            <label>T3 Host</label>
            <select
              className="input"
              value={hostId}
              onChange={(e) => {
                setHostId(e.target.value);
                const nextHost = connectedHosts.find((h) => h.id === e.target.value);
                setProjectId(nextHost?.projects[0]?.id ?? "");
              }}
              required
            >
              {connectedHosts.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.ownerName})
                </option>
              ))}
            </select>
          </div>

          {!scratch && selectedHost && selectedHost.projects.length > 0 && (
            <div className="field">
              <label>Project</label>
              <select
                className="input"
                value={projectId || selectedHost.projects[0]!.id}
                onChange={(e) => setProjectId(e.target.value)}
              >
                {selectedHost.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field">
            <label>Room / Thread Title</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Refactor auth middleware"
              required
            />
          </div>

          <div className="field">
            <label>Initial Prompt (optional)</label>
            <textarea
              className="composer-textarea"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Kick off the agent immediately or leave blank to walk in first"
            />
          </div>

          <div style={{ display: "flex", gap: 16, fontSize: 12 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={worktree}
                disabled={scratch}
                onChange={(e) => setWorktree(e.target.checked)}
              />
              Isolated Git Worktree
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={scratch}
                onChange={(e) => setScratch(e.target.checked)}
              />
              Scratch folder
            </label>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={connectedHosts.length === 0}>
              Create Room
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
