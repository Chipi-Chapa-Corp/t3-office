#!/usr/bin/env node
import os from "node:os";
import { T3OfficeConnector } from "./tunnelClient.ts";

function readArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const match = process.argv.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

const serverUrl = readArg("--server") ?? process.env.T3_OFFICE_SERVER ?? "ws://127.0.0.1:4100";
const localT3Url = readArg("--t3") ?? process.env.T3_LOCAL_URL ?? "http://127.0.0.1:3773";
const localT3Token = readArg("--token") ?? process.env.T3_LOCAL_TOKEN ?? "";
const hostName = readArg("--name") ?? process.env.T3_HOST_NAME ?? `${os.hostname()} T3`;
const ownerName = readArg("--owner") ?? process.env.T3_OWNER_NAME ?? os.userInfo().username;
const secret = readArg("--secret") ?? process.env.T3_OFFICE_TUNNEL_SECRET;

const connector = new T3OfficeConnector({
  serverUrl,
  localT3Url,
  localT3Token,
  hostName,
  ownerName,
  secret,
});

process.stdout.write(
  `[t3-office-link] linking local ${localT3Url} -> ${serverUrl} as "${hostName}" (${ownerName})\n`,
);
connector.start();

const shutdown = () => {
  connector.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
