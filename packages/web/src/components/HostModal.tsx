import { useEffect, useState } from "react";
import { Check, Copy, Download, Trash2, X } from "lucide-react";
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

type Platform = "unix" | "windows";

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
  const [pairingInput, setPairingInput] = useState("");
  const [forceTunnel, setForceTunnel] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [platform, setPlatform] = useState<Platform>(() =>
    /win/i.test(navigator.platform || navigator.userAgent) ? "windows" : "unix",
  );
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:3773");
  const [token, setToken] = useState("");
  const [copied, setCopied] = useState(false);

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
  const isRemoteHost = !/(?:localhost|127\.0\.0\.1)/i.test(origin);
  const trimmedPair = pairingInput.trim();
  const pairingLooksPrivate = (() => {
    if (!isRemoteHost || !trimmedPair) return false;
    try {
      const parsed = new URL(trimmedPair);
      const targetHost = parsed.searchParams.get("host") || parsed.origin;
      return /(?:localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(targetHost);
    } catch {
      return /(?:localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(trimmedPair);
    }
  })();
  const useTunnel = forceTunnel || pairingLooksPrivate;

  const ownerArg = defaultOwner;
  const ownerIdFlag = selfId ? ` --owner-id="${selfId}"` : "";
  const pairArg = trimmedPair || "<PASTE_PAIRING_LINK>";
  const psParams = new URLSearchParams();
  psParams.set("pair", pairArg);
  psParams.set("owner", ownerArg);
  if (selfId) psParams.set("ownerId", selfId);
  const command =
    platform === "unix"
      ? `curl -fsSL ${origin}/api/link.sh | sh -s -- --pair="${pairArg}" --owner="${ownerArg}"${ownerIdFlag}`
      : `irm "${origin}/api/link.ps1?${psParams.toString()}" | iex`;
  const isMac = /mac/i.test(navigator.platform || navigator.userAgent);
  const binaryFileName =
    platform === "windows"
      ? "t3-office-link-windows-amd64.exe"
      : isMac
        ? "t3-office-link-darwin-arm64"
        : "t3-office-link-linux-amd64";
  const binaryDownloadUrl = `${origin}/api/bin/${binaryFileName}`;

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const submitQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedPair || useTunnel) return;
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
  const step2Done = trimmedPair.length > 0 && !useTunnel;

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

            <div className={`connect-step ${step2Done ? "is-done" : step1Done ? "is-active" : ""}`}>
              <div className="connect-step-rail">
                <span className="connect-step-dot">{step2Done ? <Check size={12} /> : "2"}</span>
                {useTunnel && <span className="connect-step-line" />}
              </div>
              <div className="connect-step-body">
                <div className="connect-step-row-head">
                  <label htmlFor="host-pairing-input" className="connect-step-title">
                    Paste link
                  </label>
                  <button
                    type="button"
                    className={`connect-mode-pill ${useTunnel ? "is-on" : ""}`}
                    onClick={() => setForceTunnel((v) => !v)}
                  >
                    {useTunnel ? "Behind NAT" : "Behind NAT?"}
                  </button>
                </div>
                <div className="connect-input-row">
                  <input
                    id="host-pairing-input"
                    className="input"
                    value={pairingInput}
                    onChange={(e) => setPairingInput(e.target.value)}
                    placeholder="https://.../pair#token=... or http://127.0.0.1:3773/pair#token=..."
                    autoFocus
                  />
                  {!useTunnel && (
                    <button
                      type="submit"
                      className="btn primary"
                      disabled={!trimmedPair}
                    >
                      Connect
                    </button>
                  )}
                </div>
              </div>
            </div>

            {useTunnel && (
              <div className="connect-step is-active">
                <div className="connect-step-rail">
                  <span className="connect-step-dot">3</span>
                </div>
                <div className="connect-step-body">
                  <div className="connect-step-row-head">
                    <span className="connect-step-title">Run on your PC</span>
                    <div className="connect-os-switch">
                      <button
                        type="button"
                        className={platform === "unix" ? "is-active" : ""}
                        onClick={() => setPlatform("unix")}
                      >
                        macOS / Linux
                      </button>
                      <button
                        type="button"
                        className={platform === "windows" ? "is-active" : ""}
                        onClick={() => setPlatform("windows")}
                      >
                        Windows
                      </button>
                    </div>
                  </div>
                  <div className="cmd-card">
                    <div className="cmd-card-head">
                      <span className="cmd-card-label">Zero dependencies · Ctrl+C to stop</span>
                      <div className="cmd-card-actions">
                        <a
                          className="cmd-copy-btn"
                          href={binaryDownloadUrl}
                          download={binaryFileName}
                          title={`Download ${binaryFileName}`}
                        >
                          <Download size={12} />
                          <span>Binary</span>
                        </a>
                        <button
                          type="button"
                          className={`cmd-copy-btn ${copied ? "is-copied" : ""}`}
                          onClick={() => void copyCommand()}
                        >
                          {copied ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copied ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                    </div>
                    <div className="code-block">{command}</div>
                  </div>
                </div>
              </div>
            )}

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
