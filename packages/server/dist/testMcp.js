import http from "node:http";
import { text } from "node:stream/consumers";
import { expect } from "vitest";
export async function callMcp(port, body, headers = {}) {
    const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...headers,
        },
        body: JSON.stringify(body),
    });
    const answer = await res.text();
    return {
        status: res.status,
        json: answer ? JSON.parse(answer) : null,
    };
}
async function requestOffice(port, method, params, ownerToken) {
    const { status, json } = await callMcp(port, { jsonrpc: "2.0", id: 1, method, params }, ownerToken === undefined ? {} : { "X-T3-Office-Owner-Token": ownerToken });
    expect(status).toBe(200);
    return json.result;
}
export const callOfficeTool = (port, name, args = {}, ownerToken) => requestOffice(port, "tools/call", { name, arguments: args }, ownerToken);
export const listOfficeTools = async (port, ownerToken) => (await requestOffice(port, "tools/list", {}, ownerToken)).tools.map(({ name }) => name);
export function answerWithTasks(threadIds) {
    const updatedAt = new Date().toISOString();
    const answers = {
        t3_project_list: { projects: [{ id: "project", name: "App", path: "/tmp/app" }] },
        t3_thread_list: {
            threads: threadIds.map((id) => ({ id, projectId: "project", title: `Task ${id}`, status: "running", updatedAt })),
        },
    };
    return (tool) => answers[tool] ?? {};
}
export async function startFakeT3Host(token, answer) {
    const calls = [];
    const server = http.createServer(async (req, res) => {
        if (req.headers.authorization !== `Bearer ${token}`)
            return res.writeHead(401).end();
        if (req.url !== "/mcp" || req.method !== "POST")
            return res.writeHead(404).end();
        const { id, method, params } = JSON.parse(await text(req));
        let result = { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "t3", version: "1" }, tools: [] };
        if (method === "tools/call") {
            const call = { name: params.name, args: params.arguments ?? {} };
            calls.push(call);
            result = { content: [{ type: "text", text: JSON.stringify(answer(call.name, call.args)) }] };
        }
        return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id, result }));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    return {
        port: server.address().port,
        calls,
        close: () => new Promise((resolve) => server.close(() => resolve())),
    };
}
