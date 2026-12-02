import type Anthropic from "@anthropic-ai/sdk";

import type { ChatMessage } from "../chat/types";
import { dataUrl, type ImageMediaType, type PreparedImage } from "../images/prepare";
import { db } from "./db";

export interface ConversationSummary {
  id: string;
  title: string;
  model: string;
  updatedAt: number;
}

export interface LoadedConversation {
  messages: ChatMessage[];
  history: Anthropic.MessageParam[];
}

interface ConversationRow {
  id: string;
  title: string;
  model: string;
  updated_at: number;
}

interface MessageRow {
  ui: string;
  api: string;
}

const TITLE_LENGTH = 60;

export function titleFrom(text: string, imageCount: number): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line) return line.length > TITLE_LENGTH ? `${line.slice(0, TITLE_LENGTH - 1)}…` : line;
  return imageCount > 0 ? "Image" : "New chat";
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const rows = await (await db()).select<ConversationRow[]>(
    "SELECT id, title, model, updated_at FROM conversations ORDER BY updated_at DESC LIMIT 500",
  );
  return rows.map((r) => ({ id: r.id, title: r.title, model: r.model, updatedAt: r.updated_at }));
}

export async function createConversation(id: string, title: string, model: string): Promise<void> {
  const now = Date.now();
  await (await db()).execute(
    "INSERT INTO conversations (id, title, model, created_at, updated_at) VALUES ($1, $2, $3, $4, $4)",
    [id, title, model, now],
  );
}

/**
 * Stores one UI message with the API messages it produced. A user row holds its user message;
 * an assistant row holds the assistant and tool-result messages of that turn.
 * Image data lives only in the API JSON; the UI copy is rebuilt from it on load.
 */
export async function appendMessage(
  conversationId: string,
  message: ChatMessage,
  api: Anthropic.MessageParam[],
): Promise<void> {
  const database = await db();
  const now = Date.now();
  const ui = message.role === "user" ? { ...message, images: [] } : message;
  await database.execute(
    `INSERT INTO messages (id, conversation_id, seq, role, ui, api, created_at)
     VALUES ($1, $2, (SELECT COALESCE(MAX(seq), -1) + 1 FROM messages WHERE conversation_id = $2), $3, $4, $5, $6)`,
    [message.id, conversationId, message.role, JSON.stringify(ui), JSON.stringify(api), now],
  );
  if (message.role === "assistant") {
    await database.execute("UPDATE conversations SET updated_at = $1, model = $2 WHERE id = $3", [
      now,
      message.model,
      conversationId,
    ]);
  } else {
    await database.execute("UPDATE conversations SET updated_at = $1 WHERE id = $2", [now, conversationId]);
  }
}

function imagesFrom(api: Anthropic.MessageParam[]): PreparedImage[] {
  const content = api[0]?.content;
  if (!Array.isArray(content)) return [];
  return content.flatMap((block): PreparedImage[] => {
    if (block.type !== "image" || block.source.type !== "base64") return [];
    const mediaType = block.source.media_type as ImageMediaType;
    return [{ mediaType, data: block.source.data, previewUrl: dataUrl(mediaType, block.source.data), width: 0, height: 0 }];
  });
}

export async function loadConversation(id: string): Promise<LoadedConversation> {
  const rows = await (await db()).select<MessageRow[]>(
    "SELECT ui, api FROM messages WHERE conversation_id = $1 ORDER BY seq",
    [id],
  );
  const messages: ChatMessage[] = [];
  const history: Anthropic.MessageParam[] = [];
  for (const row of rows) {
    const ui = JSON.parse(row.ui) as ChatMessage;
    const api = JSON.parse(row.api) as Anthropic.MessageParam[];
    if (ui.role === "user") ui.images = imagesFrom(api);
    if (ui.role === "assistant" && ui.status === "streaming") ui.status = "stopped";
    messages.push(ui);
    history.push(...api);
  }
  return { messages, history };
}

export async function deleteConversation(id: string): Promise<void> {
  const database = await db();
  await database.execute("DELETE FROM messages WHERE conversation_id = $1", [id]);
  await database.execute("DELETE FROM conversations WHERE id = $1", [id]);
}
