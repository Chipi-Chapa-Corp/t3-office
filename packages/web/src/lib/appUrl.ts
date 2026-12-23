let activeSessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  activeSessionToken = token && token.trim().length > 0 ? token.trim() : null;
}

export function getSessionToken(): string | null {
  return activeSessionToken;
}

export function isDiscordActivity(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get("frame_id") && params.get("instance_id"));
}

export function isDiscordProxyHost(): boolean {
  return typeof window !== "undefined" && window.location.hostname.endsWith(".discordsays.com");
}

function appendSessionToken(path: string): string {
  if (!activeSessionToken) return path;
  const needsAuth =
    path.startsWith("/api/") ||
    path.startsWith("/ws/") ||
    path.startsWith("/.proxy/api/") ||
    path.startsWith("/.proxy/ws/");
  if (!needsAuth || /[?&]token=/.test(path)) return path;
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}token=${encodeURIComponent(activeSessionToken)}`;
}

export function withBasePath(path: string): string {
  const proxied =
    !isDiscordProxyHost() || !/^\/(?!\/|\.proxy(?:[/?#]|$))/.test(path)
      ? path
      : `/.proxy${path}`;
  return appendSessionToken(proxied);
}

export function buildWsUrl(path: string): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${withBasePath(path)}`;
}
