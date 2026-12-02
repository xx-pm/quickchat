import { describe, expect, test } from "bun:test";

import { formatResults, parseSearchInput } from "../src/tools/webSearch";

describe("parseSearchInput", () => {
  test("trims the query and defaults to five results", () => {
    expect(parseSearchInput({ query: "  tauri panels " })).toEqual({ query: "tauri panels", maxResults: 5 });
  });

  test("clamps max_results to 1..10", () => {
    expect(parseSearchInput({ query: "x", max_results: 50 }).maxResults).toBe(10);
    expect(parseSearchInput({ query: "x", max_results: 0 }).maxResults).toBe(1);
  });

  test("rejects an empty query", () => {
    expect(() => parseSearchInput({ query: " " })).toThrow();
    expect(() => parseSearchInput(undefined)).toThrow();
  });
});

describe("formatResults", () => {
  test("numbers results and returns sources in the same order", () => {
    const out = formatResults([
      { title: "A", url: "https://a.example", content: "alpha" },
      { title: "B", url: "https://b.example", content: "beta" },
    ]);
    expect(out.text).toBe("[1] A\nhttps://a.example\nalpha\n\n[2] B\nhttps://b.example\nbeta");
    expect(out.sources).toEqual([
      { title: "A", url: "https://a.example" },
      { title: "B", url: "https://b.example" },
    ]);
  });

  test("skips results without title or URL", () => {
    expect(formatResults([{ content: "orphan" }])).toEqual({ text: "No results.", sources: [] });
  });
});
