import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, ExternalLink, Mic, Power, Trash2, X } from "lucide-react";
import type { T3HostSummary } from "@t3-office/protocol";
import { useBackdropDismiss } from "../lib/useBackdropDismiss.ts";

const DISALLOWED_HOST_WARNING =
  "Localhost and private LAN (192.168/10/172) URLs are not supported — use T3 Connect or a Tailscale (*.ts.net) public HTTPS link.";

const URL_QUERY_KEYS = ["pairingUrl", "host", "url", "baseUrl", "server", "endpoint"] as const;

function parseUrlLenient(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes("://")) {
    try {
      return new URL(trimmed);
    } catch {
      return null;
    }
  }
  try {
    return new URL(`https://${trimmed}`);
  } catch {
    return null;
  }
}

function isDisallowedPrivateHost(rawHost: string): boolean {
  const cleaned = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!cleaned) return false;
  if (cleaned === "localhost" || cleaned.endsWith(".localhost") || cleaned.endsWith(".local")) {
    return true;
  }
  if (cleaned === "::1" || cleaned === "::" || cleaned === "0:0:0:0:0:0:0:1") {
    return true;
  }
  const ipv4 = cleaned.startsWith("::ffff:") ? cleaned.slice(7) : cleaned;
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ipv4);
  if (match) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const c = Number(match[3]);
    const d = Number(match[4]);
    if (a <= 255 && b <= 255 && c <= 255 && d <= 255) {
      if (a === 127 || a === 10 || a === 0) return true;
      if (a === 192 && b === 168) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 169 && b === 254) return true;
    }
  }
  return false;
}

function containsDisallowedHost(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  const queue: string[] = [trimmed];
  const seen = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (seen.has(current)) continue;
    seen.add(current);

    const parsed = parseUrlLenient(current);
    if (!parsed) continue;
    if (isDisallowedPrivateHost(parsed.hostname)) {
      return true;
    }

    for (const key of URL_QUERY_KEYS) {
      const val = parsed.searchParams.get(key);
      if (val && val.trim().length > 0) {
        queue.push(val.trim());
      }
    }

    if (parsed.hash.length > 1) {
      const hashParams = new URLSearchParams(parsed.hash.slice(1));
      for (const key of URL_QUERY_KEYS) {
        const val = hashParams.get(key);
        if (val && val.trim().length > 0) {
          queue.push(val.trim());
        }
      }
    }
  }
  return false;
}

export interface HostModalProps {
  readonly defaultOwner: string;
  readonly selfId: string | null;
  readonly publicOrigin: string | null;
  readonly hosts: readonly T3HostSummary[];
  readonly oauthAuthorizeUrl?: string | null;
  readonly onClose: () => void;
  readonly onStartMcpOAuth: (payload: {
    mcpUrl: string;
    name?: string;
    ownerName: string;
  }) => void;
  readonly onRegisterPairing: (payload: {
    pairingInput: string;
    name?: string;
    ownerName: string;
    targetHostId?: string;
  }) => void;
  readonly onRegisterDirect: (payload: {
    name: string;
    baseUrl: string;
    token: string;
    ownerName: string;
  }) => void;
  readonly onToggleHost: (hostId: string, enabled: boolean) => void;
  readonly onRemoveHost: (hostId: string) => void;
}

function isPairingLinkInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (/^t3(?:code|nitro):\/\//i.test(trimmed)) return true;
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return true;
  try {
    const u = new URL(trimmed);
    const hashParams = new URLSearchParams(u.hash.startsWith("#") ? u.hash.slice(1) : u.hash);
    return Boolean(
      hashParams.get("token") ||
        hashParams.get("code") ||
        u.searchParams.get("token") ||
        u.searchParams.get("code"),
    );
  } catch {
    return false;
  }
}

export function HostModal({
  defaultOwner,
  hosts,
  oauthAuthorizeUrl,
  onClose,
  onStartMcpOAuth,
  onRegisterPairing,
  onRegisterDirect,
  onToggleHost,
  onRemoveHost,
}: HostModalProps) {
  const [pairingInput, setPairingInput] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [oauthPending, setOauthPending] = useState(false);
  const [unlockingHostId, setUnlockingHostId] = useState<string | null>(null);
  const [unlockCode, setUnlockCode] = useState("");
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("https://my-pc.ts.net");
  const [token, setToken] = useState("");
  const backdropDismiss = useBackdropDismiss(onClose);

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
  const upgradeTargetHost = useMemo(
    () =>
      hosts.find((h) => h.mode === "direct" && h.enabled && h.connected && !h.speechAvailable) ??
      hosts.find((h) => h.mode === "direct" && h.enabled && h.connected) ??
      null,
    [hosts],
  );
  const isPairingForExistingHost = useMemo(
    () =>
      upgradeTargetHost !== null &&
      trimmedPair.length > 0 &&
      isPairingLinkInput(trimmedPair) &&
      (!trimmedPair.includes("://") || containsDisallowedHost(trimmedPair)),
    [trimmedPair, upgradeTargetHost],
  );
  const pairingDisallowed = useMemo(
    () => !isPairingForExistingHost && containsDisallowedHost(trimmedPair),
    [isPairingForExistingHost, trimmedPair],
  );
  const directDisallowed = useMemo(() => containsDisallowedHost(baseUrl), [baseUrl]);

  const submitQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedPair || pairingDisallowed) return;
    if (isPairingLinkInput(trimmedPair)) {
      onRegisterPairing({
        pairingInput: trimmedPair,
        name: name.trim() || undefined,
        ownerName: ownerArg,
        targetHostId: isPairingForExistingHost ? upgradeTargetHost?.id : undefined,
      });
      onClose();
      return;
    }
    setOauthPending(true);
    onStartMcpOAuth({
      mcpUrl: trimmedPair,
      name: name.trim() || undefined,
      ownerName: ownerArg,
    });
  };

  const submitUnlock = (e: React.FormEvent, hostId: string) => {
    e.preventDefault();
    const trimmed = unlockCode.trim();
    if (!trimmed) return;
    onRegisterPairing({
      pairingInput: trimmed,
      ownerName: ownerArg,
      targetHostId: hostId,
    });
    setUnlockingHostId(null);
    setUnlockCode("");
  };

  const submitDirect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseUrl.trim() || !token.trim() || directDisallowed) return;
    onRegisterDirect({
      name: name.trim() || `${ownerArg}'s T3`,
      baseUrl: baseUrl.trim(),
      token: token.trim(),
      ownerName: ownerArg,
    });
    onClose();
  };

  const step1Done = trimmedPair.length > 0 && !pairingDisallowed;

  return (
    <div className="modal-backdrop" {...backdropDismiss}>
      <div className="modal">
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
                <span className="connect-step-dot">{step1Done ? <Check size={15} /> : "1"}</span>
                <span className="connect-step-line" />
              </div>
              <div className="connect-step-body">
                <div className="connect-step-title">Copy link in T3 Code</div>
                <div className="connect-options-grid">
                  <div className="connect-option-col">
                    <div className="connect-option-label">Pairing link</div>
                    <div className="connect-crumbs">
                      <span>Settings</span>
                      <span className="connect-crumb-sep">›</span>
                      <span>Sharing &amp; access</span>
                      <span className="connect-crumb-sep">›</span>
                      <span>Authorized clients</span>
                      <span className="connect-crumb-sep">›</span>
                      <span>Create link</span>
                    </div>
                  </div>
                  <div className="connect-option-col">
                    <div className="connect-option-label">MCP URL</div>
                    <div className="connect-crumbs">
                      <span>Settings</span>
                      <span className="connect-crumb-sep">›</span>
                      <span>Sharing &amp; access</span>
                      <span className="connect-crumb-sep">›</span>
                      <span>T3 Connect</span>
                      <span className="connect-crumb-sep">›</span>
                      <span>MCP URL</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className={`connect-step ${step1Done ? "is-active" : ""}`}>
              <div className="connect-step-rail">
                <span className="connect-step-dot">2</span>
              </div>
              <div className="connect-step-body">
                <label htmlFor="host-pairing-input" className="connect-step-title">
                  Paste pairing link or MCP URL
                </label>
                <div className="connect-input-row">
                  <input
                    id="host-pairing-input"
                    className={`input ${pairingDisallowed ? "is-invalid" : ""}`}
                    value={pairingInput}
                    onChange={(e) => {
                      setPairingInput(e.target.value);
                      setOauthPending(false);
                    }}
                    placeholder="https://...t3coderelay.com/#token=..."
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="btn primary"
                    disabled={!trimmedPair || pairingDisallowed}
                  >
                    {oauthPending ? "Approve…" : "Connect"}
                  </button>
                </div>
                {oauthAuthorizeUrl && (
                  <a
                    href={oauthAuthorizeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="connect-alt-link"
                    style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 8 }}
                  >
                    <ExternalLink size={18} />
                    <span>Open T3 approval page</span>
                  </a>
                )}
                {pairingDisallowed && (
                  <div className="host-url-warning" role="alert">
                    <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{DISALLOWED_HOST_WARNING}</span>
                  </div>
                )}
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
                className={`input ${directDisallowed ? "is-invalid" : ""}`}
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://... or https://my-pc.ts.net"
                required
              />
              {directDisallowed && (
                <div className="host-url-warning" role="alert">
                  <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{DISALLOWED_HOST_WARNING}</span>
                </div>
              )}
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
              <button
                type="submit"
                className="btn primary"
                disabled={!baseUrl.trim() || !token.trim() || directDisallowed}
              >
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
                const canUnlockVoice = host.mode === "direct" && online && !host.speechAvailable;
                const isUnlocking = unlockingHostId === host.id;
                return (
                  <div key={host.id} className={`host-item-card ${online ? "is-online" : "is-muted"}`}>
                    <div className="host-item">
                      <div className="host-item-main">
                        <span className={`host-presence-ring ${online ? "is-online" : ""}`}>
                          <span className="host-presence-core" />
                        </span>
                        <div className="host-item-info">
                          <div className="host-item-title-row">
                            <span className="host-item-name">{host.name}</span>
                            <span className="host-owner-chip">{host.ownerName}</span>
                          </div>
                          <div className="host-item-chips">
                            <span className="host-stat-chip">
                              {host.threadsCount} {host.threadsCount === 1 ? "room" : "rooms"}
                            </span>
                            {host.speechAvailable && (
                              <span className="host-stat-chip is-voice">
                                <Mic size={12} />
                                <span>Voice</span>
                              </span>
                            )}
                            {!host.enabled ? (
                              <span className="host-stat-chip is-paused">Paused</span>
                            ) : !host.connected ? (
                              <span
                                className="host-stat-chip is-offline"
                                title={host.lastError ?? undefined}
                              >
                                Offline
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="host-item-actions">
                        {canUnlockVoice && (
                          <button
                            type="button"
                            className={`host-toggle-btn ${isUnlocking ? "is-enabled" : ""}`}
                            onClick={() => {
                              setUnlockingHostId(isUnlocking ? null : host.id);
                              setUnlockCode("");
                            }}
                            title="Unlock voice & live device video with a T3 pairing code"
                          >
                            <Mic size={18} />
                            <span>Unlock voice</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className={`host-toggle-btn ${host.enabled ? "is-enabled" : ""}`}
                          onClick={() => onToggleHost(host.id, !host.enabled)}
                          title={host.enabled ? `Pause ${host.name}` : `Resume ${host.name}`}
                          aria-label={host.enabled ? `Pause ${host.name}` : `Resume ${host.name}`}
                        >
                          <Power size={18} />
                          <span>{host.enabled ? "On" : "Off"}</span>
                        </button>
                        <button
                          type="button"
                          className="host-remove-btn"
                          onClick={() => onRemoveHost(host.id)}
                          title={`Remove ${host.name}`}
                          aria-label={`Remove ${host.name}`}
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                    {isUnlocking && (
                      <form
                        className="host-unlock-form"
                        onSubmit={(e) => submitUnlock(e, host.id)}
                      >
                        <div className="connect-crumbs">
                          <span>Settings</span>
                          <span className="connect-crumb-sep">›</span>
                          <span>Sharing &amp; access</span>
                          <span className="connect-crumb-sep">›</span>
                          <span>Authorized clients</span>
                          <span className="connect-crumb-sep">›</span>
                          <span>Create link</span>
                          <span className="connect-crumb-sep">›</span>
                          <span>Copy code only</span>
                        </div>
                        <div className="connect-input-row">
                          <input
                            className="input"
                            value={unlockCode}
                            onChange={(e) => setUnlockCode(e.target.value)}
                            placeholder="Paste code or http://192.168.../pair#token=..."
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="btn primary"
                            disabled={!unlockCode.trim()}
                          >
                            Unlock
                          </button>
                        </div>
                      </form>
                    )}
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
