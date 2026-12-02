import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

/** Cross-window events. `source` is the emitting window's label, so a window can skip its own events. */

const label = getCurrentWindow().label;

interface ConversationsChanged {
  id: string | null;
  source: string;
}

export function windowLabel(): string {
  return label;
}

export function emitConversationsChanged(id: string | null): Promise<void> {
  return emit("conversations:changed", { id, source: label } satisfies ConversationsChanged);
}

export function onConversationsChanged(cb: (id: string | null, fromSelf: boolean) => void): Promise<UnlistenFn> {
  return listen<ConversationsChanged>("conversations:changed", (e) => cb(e.payload.id, e.payload.source === label));
}

export function emitConfigChanged(): Promise<void> {
  return emit("config:changed", { source: label });
}

export function onConfigChanged(cb: () => void): Promise<UnlistenFn> {
  return listen<{ source: string }>("config:changed", (e) => {
    if (e.payload.source !== label) cb();
  });
}

export function onMainOpen(cb: (conversationId: string | null) => void): Promise<UnlistenFn> {
  return listen<{ conversation_id: string | null }>("main:open", (e) => cb(e.payload.conversation_id));
}
