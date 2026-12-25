export const USER_COLORS = [0x38bdf8, 0xa78bfa, 0xf472b6, 0x34d399, 0xfbbf24, 0xfb923c, 0x2dd4bf, 0x818cf8] as const;

export function userColorOf(name: string): (typeof USER_COLORS)[number] {
  const normalized = name.trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return USER_COLORS[(hash >>> 0) % USER_COLORS.length]!;
}

export function colorForUser(name: string): string {
  return `#${userColorOf(name).toString(16).padStart(6, "0")}`;
}
