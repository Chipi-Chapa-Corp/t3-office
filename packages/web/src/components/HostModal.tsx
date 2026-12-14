import { useEffect, useState } from "react";
import { Check, Trash2, X } from "lucide-react";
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

export function HostModal({
  defaultOwner,
  hosts,
  onClose,
  onRegisterPairing,
  onRegisterDirect,
  onRemoveHost,
}: HostModalProps) {
  const [pairingInput, setPairingInput] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("https://my-pc.ts.net");
  const [token, setToken] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const trimmedPair = pairingInput.trim();
  const ownerArg = defaultOwner;

  const submitQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedPair) return;
    onRegisterPairing({
      pairingInput: trimmedPair,
      name: name.trim() || undefined,
      ownerName: ownerArg,
    });
    onClose();
  };

  const submitDirect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseUrl.trim() || !token.trim()) return;
    onRegisterDirect({
      name: name.trim() || `${ownerArg}'s T3`,
      baseUrl: baseUrl.trim(),
      token: token.trim(),
      ownerName: ownerArg,
    });
    onClose();
  };

  const step1Done = trimmedPair.length > 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3 className="modal-title">Connect T3 Code</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {!showManual ? (
          <form onSubmit={submitQuick} className="connect-stepper">
            <div className={`connect-step ${step1Done ? "is-done" : "is-active"}`}>
              <div className="connect-step-rail">
                <span className="connect-step-dot">{step1Done ? <Check size={12} /> : "1"}</span>
                <span className="connect-step-line" />
              </div>
              <div className="connect-step-body">
                <div className="connect-step-title">Copy pairing link in T3 Code</div>
                <div className="connect-crumbs">
                  <span>Settings</span>
                  <span className="connect-crumb-sep">›</span>
                  <span>Sharing &amp; access</span>
                  <span className="connect-crumb-sep">›</span>
                  <span>Pair device</span>
                </div>
              </div>
            </div>

            <div className={`connect-step ${step1Done ? "is-active" : ""}`}>
              <div className="connect-step-rail">
                <span className="connect-step-dot">2</span>
              </div>
              <div className="connect-step-body">
                <label htmlFor="host-pairing-input" className="connect-step-title">
                  Paste public or Tailscale link
                </label>
                <div className="connect-input-row">
                  <input
                    id="host-pairing-input"
                    className="input"
                    value={pairingInput}
                    onChange={(e) => setPairingInput(e.target.value)}
                    placeholder="https://my-pc.ts.net/pair#token=..."
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="btn primary"
                    disabled={!trimmedPair}
                  >
                    Connect
                  </button>
                </div>
              </div>
            </div>

            <div className="connect-alt-row">
              <button
                type="button"
                className="connect-alt-link"
                onClick={() => setShowManual(true)}
              >
                Manual URL &amp; token
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={submitDirect} className="modal-form">
            <div className="field">
              <label htmlFor="host-direct-name">Label</label>
              <input
                id="host-direct-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${defaultOwner}'s T3`}
              />
            </div>
            <div className="field">
              <label htmlFor="host-direct-url">Base URL</label>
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
                placeholder="Paste bearer token"
                required
              />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowManual(false)}>
                Back
              </button>
              <button type="submit" className="btn primary">
                Connect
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
