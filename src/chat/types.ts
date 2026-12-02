import type { PreparedImage } from "../images/prepare";
import type { Source } from "../tools/webSearch";

export interface UserMessage {
  id: string;
  role: "user";
  text: string;
  images: PreparedImage[];
}

export interface SearchStep {
  id: string;
  kind: "search";
  query: string;
  status: "running" | "done" | "error";
  resultCount?: number;
  error?: string;
}

export type Step = SearchStep;

export interface TurnMetrics {
  /** Send to first streamed token (text or thinking), ms. */
  firstTokenMs?: number;
  totalMs?: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  rounds: number;
}

export interface AssistantMessage {
  id: string;
  role: "assistant";
  model: string;
  text: string;
  thinking: string;
  steps: Step[];
  sources: Source[];
  status: "streaming" | "done" | "stopped" | "error";
  error?: string;
  notice?: string;
  metrics?: TurnMetrics;
}

export type ChatMessage = UserMessage | AssistantMessage;

export function newId(): string {
  return crypto.randomUUID();
}
