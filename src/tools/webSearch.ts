import type Anthropic from "@anthropic-ai/sdk";

import type { FetchLike } from "../model/gateway";

export interface Source {
  title: string;
  url: string;
}

export interface SearchResult {
  text: string;
  sources: Source[];
}

interface TavilyResult {
  title?: string;
  url?: string;
  content?: string;
}

const TAVILY_URL = "https://api.tavily.com/search";
const DEFAULT_RESULTS = 5;

export const webSearchTool: Anthropic.Tool = {
  name: "web_search",
  description:
    "Search the web for current information. Use it for recent events, prices, releases, documentation, " +
    "or facts that may have changed or that you are unsure about. Returns numbered results with title, URL, " +
    "and an excerpt. Cite results in the answer as [n].",
  input_schema: {
    type: "object",
    properties: {
      query: { type: "string", description: "The search query." },
      max_results: { type: "integer", minimum: 1, maximum: 10, description: "Number of results, default 5." },
    },
    required: ["query"],
    additionalProperties: false,
  },
};

export function parseSearchInput(input: unknown): { query: string; maxResults: number } {
  const value = (input ?? {}) as { query?: unknown; max_results?: unknown };
  if (typeof value.query !== "string" || value.query.trim() === "") {
    throw new Error("web_search needs a non-empty query");
  }
  const max = typeof value.max_results === "number" ? Math.round(value.max_results) : DEFAULT_RESULTS;
  return { query: value.query.trim(), maxResults: Math.min(10, Math.max(1, max)) };
}

export function formatResults(results: TavilyResult[]): SearchResult {
  const usable = results.filter((r): r is Required<TavilyResult> => Boolean(r.url && r.title));
  if (usable.length === 0) return { text: "No results.", sources: [] };
  return {
    text: usable.map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n${(r.content ?? "").trim()}`).join("\n\n"),
    sources: usable.map((r) => ({ title: r.title, url: r.url })),
  };
}

export async function tavilySearch(
  query: string,
  maxResults: number,
  apiKey: string,
  fetchImpl: FetchLike,
  signal?: AbortSignal,
): Promise<SearchResult> {
  const res = await fetchImpl(TAVILY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ query, max_results: maxResults, search_depth: "basic" }),
    signal,
  });
  if (!res.ok) {
    throw new Error(`Tavily answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  const body = (await res.json()) as { results?: TavilyResult[] };
  return formatResults(body.results ?? []);
}
