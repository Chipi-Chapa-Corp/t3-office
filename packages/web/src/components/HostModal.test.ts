import { expect, it } from "vitest";
import { containsDisallowedHost } from "./HostModal.tsx";

it.each([
  "localhost:3773",
  "  localhost",
  "http://192.168.1.4/pair",
  "http://[::1]:3773",
  "t3code://pair?url=http%3A%2F%2F10.0.0.2",
  "https://my-pc.ts.net/pair?host=%20172.16.0.9",
  "https://my-pc.ts.net/pair#baseUrl=http%3A%2F%2Flocalhost",
  "https://my-pc.ts.net/?url=https%3A%2F%2Fexample.com%2F%23server%3D127.0.0.1",
])("warns about the private address in %s", (input) => {
  expect(containsDisallowedHost(input)).toBe(true);
});

it.each([
  "",
  "   ",
  "https://",
  "my-pc.ts.net",
  "http://172.32.0.1",
  "https://my-pc.ts.net/pair?host=%20#token=abc",
  "https://my-pc.ts.net/?note=localhost",
])("lets %s through", (input) => {
  expect(containsDisallowedHost(input)).toBe(false);
});
