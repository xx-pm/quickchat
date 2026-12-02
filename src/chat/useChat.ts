import Anthropic from "@anthropic-ai/sdk";
import { useCallback, useEffect, useRef, useState } from "react";

import type { PreparedImage } from "../images/prepare";
import { emitConversationsChanged, onConversationsChanged } from "../lib/events";
import type { Keys } from "../lib/useAppConfig";
import type { Settings } from "../lib/settings";
import { createGatewayClient, fetchFor } from "../model/gateway";
import { appendMessage, createConversation, loadConversation, titleFrom } from "../store/conversations";
import { runTurn, type TurnCallbacks } from "./runTurn";
import { newId, type AssistantMessage, type ChatMessage, type UserMessage } from "./types";

export type SendResult = "sent" | "empty" | "busy" | "needs-setup";

export interface Chat {
  conversationId: string | null;
  messages: ChatMessage[];
  busy: boolean;
  /** Epoch ms of the last send or answer. */
  lastActivity: () => number;
  send(text: string, images: PreparedImage[]): Promise<SendResult>;
  stop(): void;
  reset(): void;
  open(id: string): Promise<void>;
}

export function isReady(settings: Settings, keys: Keys): boolean {
  return Boolean(settings.gatewayUrl && settings.model && keys.litellm);
}

/** Drops a trailing assistant message whose tool calls never got results, so the next request is valid. */
export function repairHistory(history: Anthropic.MessageParam[]): void {
  const last = history[history.length - 1];
  if (last?.role === "assistant" && Array.isArray(last.content) && last.content.some((b) => b.type === "tool_use")) {
    history.pop();
  }
}

function describeError(error: unknown): string {
  if (error instanceof Anthropic.APIError) {
    const detail = error.message.replace(/^\d{3}\s*/, "");
    return `Gateway error ${error.status ?? ""}: ${detail}`.slice(0, 400);
  }
  return error instanceof Error ? error.message : String(error);
}

const OUTCOME_NOTICE: Record<string, string | undefined> = {
  refusal: "The model declined this request.",
  max_tokens: "The answer was cut off (token limit).",
  round_limit: "Stopped after 10 tool rounds.",
};

/** One conversation: streaming, tool loop, and persistence to SQLite. Used by the panel and the main window. */
export function useChat(settings: Settings, keys: Keys): Chat {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);

  const conversationRef = useRef<string | null>(null);
  const historyRef = useRef<Anthropic.MessageParam[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const lastActivityRef = useRef(Date.now());

  // Streamed deltas are collected and applied once per animation frame.
  const pendingRef = useRef<{ text: string; thinking: string; apply: ((d: { text: string; thinking: string }) => void) | null }>({
    text: "",
    thinking: "",
    apply: null,
  });
  const frameRef = useRef<number | null>(null);

  const flush = useCallback(() => {
    frameRef.current = null;
    const p = pendingRef.current;
    if (!p.apply || (!p.text && !p.thinking)) return;
    const delta = { text: p.text, thinking: p.thinking };
    p.text = "";
    p.thinking = "";
    p.apply(delta);
  }, []);

  const scheduleFlush = useCallback(() => {
    if (frameRef.current === null) frameRef.current = requestAnimationFrame(flush);
  }, [flush]);

  const setConversation = useCallback((id: string | null) => {
    conversationRef.current = id;
    setConversationId(id);
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    historyRef.current = [];
    setMessages([]);
    setConversation(null);
  }, [setConversation]);

  const open = useCallback(
    async (id: string) => {
      abortRef.current?.abort();
      const loaded = await loadConversation(id);
      historyRef.current = loaded.history;
      setMessages(loaded.messages);
      setConversation(id);
      lastActivityRef.current = Date.now();
    },
    [setConversation],
  );

  // Reload when the other window changed this conversation; reset when it was deleted.
  useEffect(() => {
    const unlisten = onConversationsChanged((id, fromSelf) => {
      if (fromSelf || busyRef.current || id === null || id !== conversationRef.current) return;
      void open(id).catch(() => reset());
    });
    return () => void unlisten.then((fn) => fn());
  }, [open, reset]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const send = useCallback(
    async (text: string, images: PreparedImage[]): Promise<SendResult> => {
      const trimmed = text.trim();
      if (!trimmed && images.length === 0) return "empty";
      if (busyRef.current) return "busy";
      const virtualKey = keys.litellm;
      if (!isReady(settings, keys) || !virtualKey) return "needs-setup";

      busyRef.current = true;
      setBusy(true);
      lastActivityRef.current = Date.now();

      const isNew = conversationRef.current === null;
      const convId = conversationRef.current ?? newId();
      if (isNew) setConversation(convId);

      const user: UserMessage = { id: newId(), role: "user", text: trimmed, images };
      let current: AssistantMessage = {
        id: newId(),
        role: "assistant",
        model: settings.model,
        text: "",
        thinking: "",
        steps: [],
        sources: [],
        status: "streaming",
      };
      // `current` is the source of truth for this answer; React state mirrors it.
      const apply = (fn: (m: AssistantMessage) => AssistantMessage): void => {
        current = fn(current);
        const snapshot = current;
        setMessages((ms) => ms.map((m) => (m.id === snapshot.id ? snapshot : m)));
      };
      setMessages((ms) => [...ms, user, current]);

      const userParam: Anthropic.MessageParam = {
        role: "user",
        content: [
          ...images.map(
            (img): Anthropic.ImageBlockParam => ({
              type: "image",
              source: { type: "base64", media_type: img.mediaType, data: img.data },
            }),
          ),
          ...(trimmed ? [{ type: "text" as const, text: trimmed }] : []),
        ],
      };
      // Keep a local handle: a reset during the turn swaps historyRef, but this turn keeps its own history.
      const history = historyRef.current;
      history.push(userParam);
      const turnStart = history.length;

      // Persist the user message without delaying the request.
      const persistedUser = (async () => {
        if (isNew) await createConversation(convId, titleFrom(trimmed, images.length), settings.model);
        await appendMessage(convId, user, [userParam]);
        await emitConversationsChanged(convId);
      })();

      const controller = new AbortController();
      abortRef.current = controller;
      pendingRef.current = {
        text: "",
        thinking: "",
        apply: (d) => apply((m) => ({ ...m, text: m.text + d.text, thinking: m.thinking + d.thinking })),
      };
      let textSoFar = "";

      const callbacks: TurnCallbacks = {
        onText(delta) {
          textSoFar += delta;
          pendingRef.current.text += delta;
          scheduleFlush();
        },
        onThinking(delta) {
          pendingRef.current.thinking += delta;
          scheduleFlush();
        },
        onRoundStart(round) {
          // Separate the text before and after a tool call.
          if (round > 0 && textSoFar && !textSoFar.endsWith("\n")) {
            textSoFar += "\n\n";
            pendingRef.current.text += "\n\n";
          }
        },
        onStep(step) {
          apply((m) => {
            const exists = m.steps.some((s) => s.id === step.id);
            return { ...m, steps: exists ? m.steps.map((s) => (s.id === step.id ? step : s)) : [...m.steps, step] };
          });
        },
        onSources(sources) {
          apply((m) => {
            const seen = new Set(m.sources.map((s) => s.url));
            return { ...m, sources: [...m.sources, ...sources.filter((s) => !seen.has(s.url))] };
          });
        },
        onMetrics(metrics) {
          apply((m) => ({ ...m, metrics }));
        },
      };

      try {
        const outcome = await runTurn({
          client: createGatewayClient(settings, virtualKey),
          settings,
          history,
          tavilyKey: keys.tavily,
          fetchImpl: fetchFor(settings),
          signal: controller.signal,
          callbacks,
        });
        flush();
        apply((m) => ({ ...m, status: "done", notice: OUTCOME_NOTICE[outcome] }));
      } catch (error) {
        flush();
        apply((m) =>
          controller.signal.aborted ? { ...m, status: "stopped" } : { ...m, status: "error", error: describeError(error) },
        );
        repairHistory(history);
      } finally {
        pendingRef.current.apply = null;
        abortRef.current = null;
        busyRef.current = false;
        lastActivityRef.current = Date.now();
        setBusy(false);
      }

      try {
        await persistedUser;
        await appendMessage(convId, current, history.slice(turnStart));
        await emitConversationsChanged(convId);
      } catch (error) {
        apply((m) => ({ ...m, notice: `Could not save this answer: ${describeError(error)}` }));
      }
      return "sent";
    },
    [flush, keys, scheduleFlush, setConversation, settings],
  );

  return {
    conversationId,
    messages,
    busy,
    lastActivity: () => lastActivityRef.current,
    send,
    stop,
    reset,
    open,
  };
}
