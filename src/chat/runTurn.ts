import type Anthropic from "@anthropic-ai/sdk";

import { isClaudeModel, type FetchLike } from "../model/gateway";
import type { Settings } from "../lib/settings";
import { formatResults, parseSearchInput, tavilySearch, webSearchTool, type Source } from "../tools/webSearch";
import type { SearchStep, TurnMetrics } from "./types";

export const MAX_ROUNDS = 10;

export interface TurnCallbacks {
  onText(delta: string): void;
  onThinking(delta: string): void;
  onRoundStart(round: number): void;
  onStep(step: SearchStep): void;
  onSources(sources: Source[]): void;
  onMetrics(metrics: TurnMetrics): void;
}

export interface TurnInput {
  client: Anthropic;
  settings: Settings;
  /** API history. The turn appends assistant and tool-result messages to it in place. */
  history: Anthropic.MessageParam[];
  tavilyKey: string | null;
  fetchImpl: FetchLike;
  signal: AbortSignal;
  callbacks: TurnCallbacks;
}

export type TurnOutcome = "done" | "refusal" | "max_tokens" | "round_limit";

function systemPrompt(settings: Settings, withSearch: boolean): string {
  const today = new Date().toISOString().slice(0, 10);
  const base =
    settings.systemPrompt.trim() ||
    "You are a fast, concise assistant in a quick-access panel on the user's Mac. " +
      "Answer directly and keep answers short unless the user asks for depth. Use Markdown when it helps.";
  const search = withSearch
    ? " You can search the web with the web_search tool. Cite results as [n] with the numbers from the tool result."
    : "";
  return `${base}${search}\n\nToday's date: ${today}.`;
}

export function buildParams(
  settings: Settings,
  history: Anthropic.MessageParam[],
  tools: Anthropic.Tool[],
): Anthropic.MessageStreamParams {
  const claude = isClaudeModel(settings.model);
  const params: Anthropic.MessageStreamParams = {
    model: settings.model,
    max_tokens: claude ? 32000 : 8192,
    system: systemPrompt(settings, tools.length > 0),
    messages: history,
  };
  if (tools.length > 0) params.tools = tools;
  if (claude && settings.sendThinkingSummary) params.thinking = { type: "adaptive", display: "summarized" };
  if (claude && settings.sendEffort) params.output_config = { effort: settings.effort };
  if (claude && settings.sendPromptCaching) params.cache_control = { type: "ephemeral" };
  return params;
}

/** Runs one user turn: streams the answer and executes tool calls until the model stops. */
export async function runTurn(input: TurnInput): Promise<TurnOutcome> {
  const { client, settings, history, tavilyKey, fetchImpl, signal, callbacks } = input;
  const tools = settings.webSearch && tavilyKey ? [webSearchTool] : [];
  const started = performance.now();
  const metrics: TurnMetrics = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    rounds: 0,
  };
  const markFirstToken = (): void => {
    if (metrics.firstTokenMs === undefined) {
      metrics.firstTokenMs = Math.round(performance.now() - started);
      callbacks.onMetrics({ ...metrics });
    }
  };

  // Sources cited in this turn. Index n-1 is citation [n]; the UI gets them in the same order.
  const cited: Source[] = [];
  for (let round = 0; round < MAX_ROUNDS; round++) {
    callbacks.onRoundStart(round);
    const stream = client.messages.stream(buildParams(settings, history, tools), { signal });
    stream.on("text", (delta) => {
      markFirstToken();
      callbacks.onText(delta);
    });
    stream.on("thinking", (delta) => {
      markFirstToken();
      callbacks.onThinking(delta);
    });
    const message = await stream.finalMessage();

    metrics.rounds = round + 1;
    metrics.inputTokens += message.usage.input_tokens;
    metrics.outputTokens += message.usage.output_tokens;
    metrics.cacheReadTokens += message.usage.cache_read_input_tokens ?? 0;
    metrics.cacheWriteTokens += message.usage.cache_creation_input_tokens ?? 0;
    metrics.totalMs = Math.round(performance.now() - started);
    callbacks.onMetrics({ ...metrics });

    // Keep the raw blocks (thinking included) so the next request replays them unchanged.
    history.push({ role: "assistant", content: message.content });

    if (message.stop_reason === "refusal") return "refusal";
    if (message.stop_reason === "max_tokens") return "max_tokens";
    if (message.stop_reason !== "tool_use") return "done";

    const calls = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    const results = await Promise.all(
      calls.map((call) => runTool(call, tavilyKey, fetchImpl, signal, callbacks, cited)),
    );
    // All results of one round go back in a single user message.
    history.push({ role: "user", content: results });
  }
  return "round_limit";
}

async function runTool(
  call: Anthropic.ToolUseBlock,
  tavilyKey: string | null,
  fetchImpl: FetchLike,
  signal: AbortSignal,
  callbacks: TurnCallbacks,
  cited: Source[],
): Promise<Anthropic.ToolResultBlockParam> {
  if (call.name !== webSearchTool.name || !tavilyKey) {
    return { type: "tool_result", tool_use_id: call.id, is_error: true, content: `Unknown tool: ${call.name}` };
  }
  let query = "";
  try {
    const parsed = parseSearchInput(call.input);
    query = parsed.query;
    callbacks.onStep({ id: call.id, kind: "search", query, status: "running" });
    const results = await tavilySearch(parsed.query, parsed.maxResults, tavilyKey, fetchImpl, signal);
    // Number and register in one synchronous step, so parallel searches never hand out the same [n].
    const result = formatResults(results, cited);
    cited.push(...result.sources);
    callbacks.onStep({ id: call.id, kind: "search", query, status: "done", resultCount: result.count });
    callbacks.onSources(result.sources);
    return { type: "tool_result", tool_use_id: call.id, content: result.text };
  } catch (error) {
    if (signal.aborted) throw error;
    const message = error instanceof Error ? error.message : String(error);
    callbacks.onStep({ id: call.id, kind: "search", query, status: "error", error: message });
    return { type: "tool_result", tool_use_id: call.id, is_error: true, content: message };
  }
}
