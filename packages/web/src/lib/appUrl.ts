export function isDiscordActivity(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get("frame_id") && params.get("instance_id"));
}

export function isDiscordProxyHost(): boolean {
  return typeof window !== "undefined" && window.location.hostname.endsWith(".discordsays.com");
}

export function withBasePath(path: string): string {
  if (!isDiscordProxyHost() || !/^\/(?!\/|\.proxy(?:[/?#]|$))/.test(path)) return path;
  return `/.proxy${path}`;
}

export function buildWsUrl(path: string): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${withBasePath(path)}`;
}
