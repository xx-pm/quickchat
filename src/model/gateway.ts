import Anthropic from "@anthropic-ai/sdk";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";

import { normaliseGatewayUrl, type Settings } from "../lib/settings";

export type FetchLike = typeof fetch;

export function fetchFor(settings: Settings): FetchLike {
  return settings.transport === "tauri" ? (tauriFetch as FetchLike) : fetch.bind(globalThis);
}

/**
 * Client for LiteLLM's Anthropic-compatible endpoint (`/v1/messages`).
 * The SDK appends `/v1/...` itself, so the base URL has no `/v1`.
 */
export function createGatewayClient(settings: Settings, virtualKey: string): Anthropic {
  return new Anthropic({
    baseURL: normaliseGatewayUrl(settings.gatewayUrl),
    authToken: virtualKey,
    // Local single-user app; the key comes from the user's own Keychain.
    dangerouslyAllowBrowser: true,
    fetch: fetchFor(settings),
    maxRetries: 1,
  });
}

/** Model aliases the gateway exposes for this key (`GET /v1/models`). */
export async function listGatewayModels(settings: Settings, virtualKey: string): Promise<string[]> {
  const res = await fetchFor(settings)(`${normaliseGatewayUrl(settings.gatewayUrl)}/v1/models`, {
    headers: { Authorization: `Bearer ${virtualKey}` },
  });
  if (!res.ok) throw new Error(`Gateway answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { data?: { id?: unknown }[] };
  return (body.data ?? [])
    .map((m) => m.id)
    .filter((id): id is string => typeof id === "string")
    .sort();
}

/** Claude-specific request fields are only sent to models that look like Claude. */
export function isClaudeModel(model: string): boolean {
  return /claude|anthropic|opus|sonnet|haiku|fable/i.test(model);
}
