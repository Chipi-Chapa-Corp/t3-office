import { useState } from "react";
import { X } from "lucide-react";

export interface HostModalProps {
  readonly defaultOwner: string;
  readonly onClose: () => void;
  readonly onRegisterDirect: (payload: {
    name: string;
    baseUrl: string;
    token: string;
    ownerName: string;
  }) => void;
}

export function HostModal({ defaultOwner, onClose, onRegisterDirect }: HostModalProps) {
  const [tab, setTab] = useState<"direct" | "connector">("direct");
  const [name, setName] = useState(`${defaultOwner}'s T3`);
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:3773");
  const [token, setToken] = useState("");
  const [ownerName, setOwnerName] = useState(defaultOwner);

  const serverWs = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
  const connectorCmd = `pnpm connector -- --server=${serverWs} --t3=http://127.0.0.1:3773 --token=<T3_TOKEN> --name="${name}" --owner="${ownerName}"`;

  const submitDirect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseUrl.trim() || !token.trim() || !name.trim()) return;
    onRegisterDirect({
      name: name.trim(),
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
          <h3 style={{ margin: 0, fontSize: 16 }}>Connect a T3 Code Host</h3>
          <button className="btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="tabs">
          <button
            className={`tab ${tab === "direct" ? "active" : ""}`}
            onClick={() => setTab("direct")}
          >
            Direct URL (ts.net / LAN)
          </button>
          <button
            className={`tab ${tab === "connector" ? "active" : ""}`}
            onClick={() => setTab("connector")}
          >
            Local Connector CLI (Behind NAT)
          </button>
        </div>

        {tab === "direct" ? (
          <form onSubmit={submitDirect} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="field">
              <label>Host Label</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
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
              <label>T3 Code Base URL (e.g. https://my-pc.tailnet.ts.net)</label>
              <input
                className="input"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Bearer Token (run `t3 auth session issue` on your T3 machine)</label>
              <input
                className="input"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste T3 bearer access token"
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
              Run this on any teammate&apos;s machine to link their local T3 Code (including their
              local `/ws/voice` STT!) into this office without opening ports:
            </div>
            <div className="code-block">{connectorCmd}</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Once connected, their T3 host appears automatically and can be picked as their
              personal STT engine in the top bar.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
