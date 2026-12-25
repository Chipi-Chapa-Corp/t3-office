import { describe, expect, it } from "vitest";
import { isPrivateOrLocalHostname, parsePairingLink } from "./auth.ts";

describe("parsePairingLink", () => {
  it("parses direct pairing URLs", () => {
    expect(parsePairingLink("https://my-machine.ts.net:3773/pair#token=abc123")).toEqual({
      baseUrl: "https://my-machine.ts.net:3773",
      rawToken: "abc123",
    });
  });

  it("extracts the target host from hosted T3 Connect pairing URLs", () => {
    expect(
      parsePairingLink(
        "https://preview.t3.codes/pair?host=https%3A%2F%2Fmy-box.t3connect.example#token=PAIR99",
      ),
    ).toEqual({
      baseUrl: "https://my-box.t3connect.example",
      rawToken: "PAIR99",
    });
  });

  it("unwraps t3code:// and t3nitro:// deep links with pairingUrl", () => {
    expect(
      parsePairingLink(
        "t3code://pair?pairingUrl=https%3A%2F%2Fmy-box.ts.net%2Fpair%23token%3DDEEP42",
      ),
    ).toEqual({
      baseUrl: "https://my-box.ts.net",
      rawToken: "DEEP42",
    });

    expect(
      parsePairingLink(
        "t3nitro://pair?pairingUrl=https%3A%2F%2Fconnect.t3.codes%2Fpair%3Fhost%3Dhttps%253A%252F%252Fbox.t3.codes%23token%3DNITRO7",
      ),
    ).toEqual({
      baseUrl: "https://box.t3.codes",
      rawToken: "NITRO7",
    });
  });

  it("falls back to defaultBaseUrl for bare pairing tokens", () => {
    expect(parsePairingLink("RAWTOKEN", "http://127.0.0.1:3773")).toEqual({
      baseUrl: "http://127.0.0.1:3773",
      rawToken: "RAWTOKEN",
    });
  });

  it("extracts the token from local network pairing links for relay upgrade", () => {
    expect(parsePairingLink("http://192.168.0.111:3773/pair#token=UXJC52PV9EF5")).toEqual({
      baseUrl: "http://192.168.0.111:3773",
      rawToken: "UXJC52PV9EF5",
    });
  });
});

describe("isPrivateOrLocalHostname", () => {
  it("rejects localhost, local mDNS, loopback, and RFC1918 private IPs", () => {
    for (const host of [
      "localhost",
      "sub.localhost",
      "workstation.local",
      "0.0.0.0",
      "::1",
      "[::1]",
      "127.0.0.1",
      "127.10.0.1",
      "10.0.0.2",
      "192.168.1.5",
      "169.254.10.2",
      "172.16.0.1",
      "172.31.255.254",
    ]) {
      expect(isPrivateOrLocalHostname(host)).toBe(true);
    }
  });

  it("allows Tailscale MagicDNS, Tailscale CGNAT, and public hostnames", () => {
    for (const host of [
      "my-pc.ts.net",
      "100.82.53.91",
      "connect.t3.codes",
      "172.15.0.1",
      "172.32.0.1",
      "8.8.8.8",
    ]) {
      expect(isPrivateOrLocalHostname(host)).toBe(false);
    }
  });
});
