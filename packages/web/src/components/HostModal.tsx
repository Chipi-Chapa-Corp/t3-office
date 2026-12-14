import { useEffect, useState } from "react";
import { Check, Copy, Trash2, X } from "lucide-react";
import type { T3HostSummary } from "@t3-office/protocol";

export interface HostModalProps {
  readonly defaultOwner: string;
  readonly selfId: string | null;
  readonly publicOrigin: string | null;
  readonly hosts: readonly T3HostSummary[];
  readonly onClose: () => void;
  readonly onRegisterPairing: (payload: {
    pairingInput: string;
    name?: string;
    ownerName: string;
  }) => void;
  readonly onRegisterDirect: (payload: {
    name: string;
    baseUrl: string;
    token: string;
    ownerName: string;
  }) => void;
  readonly onRemoveHost: (hostId: string) => void;
}

type HostTab = "quick" | "connector" | "direct";
type CopiedPlatform = "unix" | "windows" | null;

export function HostModal({
  defaultOwner,
  selfId,
  publicOrigin,
  hosts,
  onClose,
  onRegisterPairing,
  onRegisterDirect,
  onRemoveHost,
}: HostModalProps) {
  const [tab, setTab] = useState<HostTab>("quick");
  const [pairingInput, setPairingInput] = useState("");
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:3773");
  const [token, setToken] = useState("");
  const [ownerName, setOwnerName] = useState(defaultOwner);
  const [copied, setCopied] = useState<CopiedPlatform>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const origin = (publicOrigin || window.location.origin).replace(/\/+$/, "");
  const wsUrl = origin.replace(/^http/i, "ws");
  const isRemoteHost = !/(?:localhost|127\.0\.0\.1)/i.test(origin);
  const pairingLooksPrivate =
    isRemoteHost &&
    /(?:localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(pairingInput);

  const ownerArg = ownerName.trim() || defaultOwner;
  const ownerIdFlag = selfId ? ` --owner-id="${selfId}"` : "";
  const pairOrPlaceholder = pairingInput.trim() || "<PASTE_PAIRING_LINK>";
  const unixCommand = `curl -fsSL ${origin}/api/connector.mjs | node - --server=${wsUrl} --pair="${pairOrPlaceholder}" --owner="${ownerArg}"${ownerIdFlag}`;
  const windowsCommand = `irm ${origin}/api/connector.mjs | node - --server=${wsUrl} --pair="${pairOrPlaceholder}" --owner="${ownerArg}"${ownerIdFlag}`;

  const copyCommand = async (platform: Exclude<CopiedPlatform, null>, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(platform);
      window.setTimeout(() => {
        setCopied((curr) => (curr === platform ? null : curr));
      }, 1800);
    } catch {
      setCopied(null);
    }
  };

  const submitQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairingInput.trim()) return;
    onRegisterPairing({
      pairingInput: pairingInput.trim(),
      name: name.trim() || undefined,
      ownerName: ownerName.trim() || defaultOwner,
    });
    onClose();
  };

  const submitDirect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseUrl.trim() || !token.trim()) return;
    onRegisterDirect({
      name: name.trim() || `${ownerName}'s T3`,
      baseUrl: baseUrl.trim(),
      token: token.trim(),
      ownerName: ownerName.trim() || defaultOwner,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3 className="modal-title">Connect T3 Code</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="tabs">
          <button
            type="button"
            className={`tab ${tab === "quick" ? "active" : ""}`}
            onClick={() => setTab("quick")}
          >
            Quick Link
          </button>
          <button
            type="button"
            className={`tab ${tab === "connector" ? "active" : ""}`}
            onClick={() => setTab("connector")}
          >
            Home PC (Behind NAT)
          </button>
          <button
            type="button"
            className={`tab is-secondary ${tab === "direct" ? "active" : ""}`}
            onClick={() => setTab("direct")}
          >
            Direct
          </button>
        </div>

        {tab === "quick" ? (
          <form onSubmit={submitQuick} className="modal-form">
            <p className="modal-subtitle">
              In T3 Code open <strong>Settings → Sharing &amp; access → Pair another device</strong>{" "}
              and paste the link below. Works instantly when T3 is reachable directly, on the same
              LAN, or over Tailscale — zero downloads.
            </p>
            <div className="field">
              <label htmlFor="host-pairing-input">T3 Pairing Link</label>
              <input
                id="host-pairing-input"
                className="input"
                value={pairingInput}
                onChange={(e) => setPairingInput(e.target.value)}
                placeholder="https://my-pc.ts.net/pair#token=... or http://127.0.0.1:3773/pair#token=..."
                autoFocus
                required
              />
            </div>
            {pairingLooksPrivate && (
              <div className="modal-callout">
                That address looks private to your local machine or LAN. Switch to{" "}
                <button
                  type="button"
                  className="modal-callout-link"
                  onClick={() => setTab("connector")}
                >
                  Home PC (Behind NAT)
                </button>{" "}
                — your pairing link is already pre-filled there.
              </div>
            )}
            <div className="field">
              <label htmlFor="host-label-quick">Label (optional)</label>
              <input
                id="host-label-quick"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${defaultOwner}'s T3`}
              />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn primary">
                Connect
              </button>
            </div>
          </form>
        ) : tab === "connector" ? (
          <div className="modal-form">
            <p className="modal-subtitle">
              Paste your T3 Pairing Link (optional) to pre-fill the command, then run it on your home
              PC to bridge your local T3 through any NAT or firewall.
            </p>
            <div className="field">
              <label htmlFor="host-pairing-nat">T3 Pairing Link (optional)</label>
              <input
                id="host-pairing-nat"
                className="input"
                value={pairingInput}
                onChange={(e) => setPairingInput(e.target.value)}
                placeholder="http://127.0.0.1:3773/pair#token=..."
                autoFocus
              />
            </div>

            <div className="cmd-card">
              <div className="cmd-card-head">
                <span className="cmd-card-label">macOS / Linux</span>
                <button
                  type="button"
                  className={`cmd-copy-btn ${copied === "unix" ? "is-copied" : ""}`}
                  onClick={() => void copyCommand("unix", unixCommand)}
                >
                  {copied === "unix" ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied === "unix" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <div className="code-block">{unixCommand}</div>
            </div>

            <div className="cmd-card">
              <div className="cmd-card-head">
                <span className="cmd-card-label">Windows PowerShell</span>
                <button
                  type="button"
                  className={`cmd-copy-btn ${copied === "windows" ? "is-copied" : ""}`}
                  onClick={() => void copyCommand("windows", windowsCommand)}
                >
                  {copied === "windows" ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied === "windows" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <div className="code-block">{windowsCommand}</div>
            </div>

            <div className="cmd-footnote">
              Requires Node.js 22+. Nothing to install — streams directly and bridges your local T3
              securely.
            </div>
          </div>
        ) : (
          <form onSubmit={submitDirect} className="modal-form">
            <div className="field">
              <label htmlFor="host-direct-name">Host Label</label>
              <input
                id="host-direct-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${defaultOwner}'s T3`}
              />
            </div>
            <div className="field">
              <label htmlFor="host-direct-owner">Owner Name</label>
              <input
                id="host-direct-owner"
                className="input"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="host-direct-url">T3 Code Base URL</label>
              <input
                id="host-direct-url"
                className="input"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="host-direct-token">Bearer Token</label>
              <input
                id="host-direct-token"
                className="input"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste T3 bearer token"
                required
              />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn primary">
                Connect Host
              </button>
            </div>
          </form>
        )}

        {hosts.length > 0 && (
          <div className="hosts-section">
            <div className="hosts-section-title">Connected Hosts ({hosts.length})</div>
            <div className="hosts-list">
              {hosts.map((host) => {
                const online = host.enabled && host.connected;
                return (
                  <div key={host.id} className="host-item">
                    <div className="host-item-main">
                      <span className={`hud-status-dot ${online ? "is-online" : ""}`} />
                      <div className="host-item-info">
                        <div className="host-item-name">{host.name}</div>
                        <div className="host-item-meta">
                          {host.ownerName} · {host.mode} · {host.threadsCount}{" "}
                          {host.threadsCount === 1 ? "thread" : "threads"}
                          {!host.enabled ? " · paused" : !host.connected ? " · offline" : ""}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="host-remove-btn"
                      onClick={() => onRemoveHost(host.id)}
                      title={`Remove ${host.name}`}
                      aria-label={`Remove ${host.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
