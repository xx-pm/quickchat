import { describe, expect, test } from "bun:test";

import { gatewayBaseUrl } from "../src/lib/settings";

describe("gatewayBaseUrl", () => {
  test("strips trailing slashes and /v1", () => {
    expect(gatewayBaseUrl(" https://llm.example.com/v1/ ")).toBe("https://llm.example.com");
  });

  test("allows a local http gateway", () => {
    expect(gatewayBaseUrl("http://localhost:4000")).toBe("http://localhost:4000");
  });

  test("rejects an empty URL instead of resolving it against the app origin", () => {
    expect(() => gatewayBaseUrl("")).toThrow("Enter the gateway URL first");
  });

  test("rejects a URL without scheme", () => {
    expect(() => gatewayBaseUrl("llm.example.com")).toThrow("is not a URL");
  });

  test("rejects other schemes", () => {
    expect(() => gatewayBaseUrl("tauri://localhost")).toThrow("must start with https://");
  });
});
