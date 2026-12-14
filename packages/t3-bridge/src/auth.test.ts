import { describe, expect, it } from "vitest";
import { parsePairingLink } from "./auth.ts";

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

  it("falls back to defaultBaseUrl for bare pairing tokens", () => {
    expect(parsePairingLink("RAWTOKEN", "http://127.0.0.1:3773")).toEqual({
      baseUrl: "http://127.0.0.1:3773",
      rawToken: "RAWTOKEN",
    });
  });
});
