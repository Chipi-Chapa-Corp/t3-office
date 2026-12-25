import http from "node:http";
import { expect, it } from "vitest";
import { startOfficeServer } from "./index.js";
it("reports the office as busy until a running request is answered", async () => {
    const office = await startOfficeServer({ port: 0, host: "127.0.0.1", mcpToken: "secret" });
    try {
        expect(office.getActivityPhase()).toBe("offline");
        const request = http.request({
            host: "127.0.0.1",
            port: office.port,
            path: "/mcp",
            method: "POST",
            headers: { Authorization: "Bearer secret", "Content-Type": "application/json" },
        });
        const answered = new Promise((resolve, reject) => {
            request.on("response", (response) => response.resume().on("end", resolve));
            request.on("error", reject);
        });
        request.write('{"jsonrpc":"2.0","id":1,');
        await expect.poll(() => office.getActivityPhase()).toBe("thinking");
        request.end('"method":"ping"}');
        await answered;
        await expect.poll(() => office.getActivityPhase()).toBe("offline");
    }
    finally {
        await office.close();
    }
});
