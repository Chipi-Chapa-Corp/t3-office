import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DiscordGuildAccessGuard } from "./auth.js";
const HOUR_MS = 60 * 60_000;
const discord = vi.fn();
const openGuard = () => new DiscordGuildAccessGuard({ botToken: "bot", getLiveBotGuildIds: () => ["guild"] });
const answer = (status) => discord.mockImplementation(async () => new Response(null, { status }));
beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", discord);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});
it.each([
    ["is overloaded", () => answer(503)],
    ["limits requests", () => answer(429)],
    ["cannot be reached", () => discord.mockRejectedValue(new Error("timeout"))],
])("keeps a known member in when Discord %s, and nobody else", async (_, fail) => {
    const guard = openGuard();
    answer(200);
    expect(await guard.isUserAllowed("ann")).toBe(true);
    fail();
    vi.advanceTimersByTime(HOUR_MS);
    expect(await guard.isUserAllowed("ann")).toBe(true);
    expect(await guard.isUserAllowed("stranger")).toBe(false);
});
it("lets go of a member who left the server", async () => {
    const guard = openGuard();
    answer(200);
    expect(await guard.isUserAllowed("ann")).toBe(true);
    answer(404);
    vi.advanceTimersByTime(HOUR_MS);
    expect(await guard.isUserAllowed("ann")).toBe(false);
});
