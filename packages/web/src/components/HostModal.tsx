import { useState } from "react";
import { Check, Copy, X } from "lucide-react";

export interface HostModalProps {
  readonly defaultOwner: string;
  readonly selfId: string | null;
  readonly publicOrigin: string | null;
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
}

export function HostModal({
  defaultOwner,
  selfId,
  publicOrigin,
  onClose,
  onRegisterPairing,
  onRegisterDirect,
}: HostModalProps) {
  const [tab, setTab] = useState<"quick" | "connector" | "direct">("quick");
  const [pairingInput, setPairingInput] = useState("");
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:3773");
  const [token, setToken] = useState("");
  const [ownerName, setOwnerName] = useState(defaultOwner);
  const [copied, setCopied] = useState(false);

  const origin = (publicOrigin || window.location.origin).replace(/\/+$/, "");
  const wsOrigin = origin.replace(/^http/i, "ws");
  const isRemoteHost = !/(?:localhost|127\.0\.0\.1)/i.test(origin);
  const pairingLooksPrivate =
    isRemoteHost &&
    /(?:localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(pairingInput);

  const ownerArg = ownerName.trim() || defaultOwner;
  const ownerIdFlag = selfId ? ` --owner-id="${selfId}"` : "";
  const pairPlaceholder = pairingInput.trim() || "<PASTE_T3_PAIRING_LINK>";
  const oneLineCmd = `curl -fsSL ${origin}/api/connector.mjs -o /tmp/t3-link.mjs && node /tmp/t3-link.mjs --server=${wsOrigin} --pair="${pairPlaceholder}" --owner="${ownerArg}"${ownerIdFlag}`;

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(oneLineCmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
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
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0, fontSize: 18 }}>Connect T3 Code</h3>
          <button className="btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="tabs">
          <button
            className={`tab ${tab === "quick" ? "active" : ""}`}
            onClick={() => setTab("quick")}
          >
            Pairing Link
          </button>
          <button
            className={`tab ${tab === "connector" ? "active" : ""}`}
            onClick={() => setTab("connector")}
          >
            Behind NAT (1-Command)
          </button>
          <button
            className={`tab ${tab === "direct" ? "active" : ""}`}
            onClick={() => setTab("direct")}
          >
            Manual URL
          </button>
        </div>

        {tab === "quick" ? (
          <form onSubmit={submitQuick} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.5 }}>
              In T3 Code open <strong>Settings → Sharing &amp; access → Pair another device</strong>{" "}
              and paste the link below. Works directly with public <code>https://*.ts.net</code>{" "}
              links; for local <code>127.0.0.1</code> or <code>192.168.x.x</code> on another
              network, use <strong>Behind NAT (1-Command)</strong>.
            </div>
            <div className="field">
              <label>T3 Pairing Link</label>
              <input
                className="input"
                value={pairingInput}
                onChange={(e) => setPairingInput(e.target.value)}
                placeholder="https://my-pc.ts.net/pair#token=... or http://127.0.0.1:3773/pair#token=..."
                autoFocus
                required
              />
            </div>
            {pairingLooksPrivate && (
              <div
                style={{
                  fontSize: 13,
                  color: "#fde68a",
                  background: "rgba(251, 191, 36, 0.1)",
                  border: "1px solid rgba(251, 191, 36, 0.28)",
                  borderRadius: 10,
                  padding: "9px 12px",
                  lineHeight: 1.45,
                }}
              >
                That looks like a private LAN / localhost address. If your PC isn&apos;t on the
                same LAN as this server, switch to{" "}
                <button
                  type="button"
                  onClick={() => setTab("connector")}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#38bdf8",
                    textDecoration: "underline",
                    cursor: "pointer",
                    padding: 0,
                    fontSize: "inherit",
                  }}
                >
                  Behind NAT (1-Command)
                </button>{" "}
                — your pairing link is already filled in there.
              </div>
            )}
            <div className="field">
              <label>Label (optional — auto-detected from T3)</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${defaultOwner}'s T3`}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn primary">
                Connect in 1 Click
              </button>
            </div>
          </form>
        ) : tab === "connector" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 14 }}>
            <div style={{ color: "var(--text-muted)", lineHeight: 1.5 }}>
              Works behind any NAT / firewall with zero repo checkout (requires Node 22+). Paste
              your T3 pairing link below and run the 1-line command on your computer:
            </div>
            <div className="field">
              <label>Your T3 Pairing Link</label>
              <input
                className="input"
                value={pairingInput}
                onChange={(e) => setPairingInput(e.target.value)}
                placeholder="http://127.0.0.1:3773/pair#token=..."
              />
            </div>
            <div className="code-block" style={{ wordBreak: "break-all", fontSize: 13 }}>
              {oneLineCmd}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn primary" onClick={() => void copyCommand()}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Copied!" : "Copy 1-Line Command"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submitDirect} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="field">
              <label>Host Label</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${defaultOwner}'s T3`}
              />
            </div>
            <div className="field">
              <label>Owner Name</label>
              <input
                className="input"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
              />
            </div>
            <div className="field">
              <label>T3 Code Base URL</label>
              <input
                className="input"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Bearer Token</label>
              <input
                className="input"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste T3 bearer token"
                required
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn primary">
                Connect Host
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
