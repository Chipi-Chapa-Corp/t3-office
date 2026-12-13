import { useState } from "react";
import { X } from "lucide-react";

export interface HostModalProps {
  readonly defaultOwner: string;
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
  onClose,
  onRegisterPairing,
  onRegisterDirect,
}: HostModalProps) {
  const [tab, setTab] = useState<"quick" | "direct" | "connector">("quick");
  const [pairingInput, setPairingInput] = useState("");
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:3773");
  const [token, setToken] = useState("");
  const [ownerName, setOwnerName] = useState(defaultOwner);

  const serverWs = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
  const connectorCmd = `pnpm connector -- --server=${serverWs} --t3=http://127.0.0.1:3773 --token=<T3_TOKEN> --name="${name || `${defaultOwner}'s T3`}" --owner="${ownerName}"`;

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
          <h3 style={{ margin: 0, fontSize: 16 }}>Connect T3 Code</h3>
          <button className="btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="tabs">
          <button
            className={`tab ${tab === "quick" ? "active" : ""}`}
            onClick={() => setTab("quick")}
          >
            1-Paste Pairing Link
          </button>
          <button
            className={`tab ${tab === "direct" ? "active" : ""}`}
            onClick={() => setTab("direct")}
          >
            Manual URL
          </button>
          <button
            className={`tab ${tab === "connector" ? "active" : ""}`}
            onClick={() => setTab("connector")}
          >
            Behind NAT (CLI)
          </button>
        </div>

        {tab === "quick" ? (
          <form onSubmit={submitQuick} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
              In T3 Code open <strong>Settings → Sharing &amp; access → Pair another device</strong>,
              copy the pairing link and paste it below. Works with <code>localhost</code> and{" "}
              <code>*.ts.net</code>.
            </div>
            <div className="field">
              <label>T3 Pairing Link or Token</label>
              <input
                className="input"
                value={pairingInput}
                onChange={(e) => setPairingInput(e.target.value)}
                placeholder="http://127.0.0.1:3773/pair#token=... or https://pc.ts.net/pair#token=..."
                autoFocus
                required
              />
            </div>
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
        ) : tab === "direct" ? (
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
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
            <div style={{ color: "var(--text-muted)", lineHeight: 1.5 }}>
              Run this on a teammate&apos;s machine to link their local T3 Code (including their
              local <code>/ws/voice</code> STT) behind any NAT:
            </div>
            <div className="code-block">{connectorCmd}</div>
          </div>
        )}
      </div>
    </div>
  );
}
