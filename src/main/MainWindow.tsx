import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";

import { useAttachments } from "../chat/useAttachments";
import { isReady, useChat } from "../chat/useChat";
import { emitConversationsChanged, onConversationsChanged, onMainOpen } from "../lib/events";
import { native } from "../lib/native";
import { useAppConfig } from "../lib/useAppConfig";
import { Composer } from "../panel/Composer";
import { MessageView } from "../panel/MessageView";
import { SettingsView } from "../panel/SettingsView";
import { deleteConversation, listConversations, type ConversationSummary } from "../store/conversations";
import { Sidebar } from "./Sidebar";

export function MainWindow(): ReactElement {
  const config = useAppConfig();
  const { settings, keys } = config;
  const chat = useChat(settings, keys);
  const files = useAttachments();
  const [draft, setDraft] = useState("");
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const chatRef = useRef(chat);
  chatRef.current = chat;

  const refreshList = useCallback(async () => {
    try {
      setConversations(await listConversations());
      setLoadError(null);
    } catch (e) {
      setLoadError(`Could not load chats: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, []);

  const openConversation = useCallback(
    async (id: string) => {
      try {
        await chatRef.current.open(id);
        files.clear();
        requestAnimationFrame(() => {
          if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          inputRef.current?.focus();
        });
      } catch (e) {
        setLoadError(`Could not open chat: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
    [files.clear],
  );

  const newConversation = useCallback(() => {
    chatRef.current.reset();
    files.clear();
    setDraft("");
    inputRef.current?.focus();
  }, [files.clear]);

  useEffect(() => {
    void refreshList();
    const unlisten = [
      onConversationsChanged(() => void refreshList()),
      // The panel's "Open in window" (⌘↩).
      onMainOpen((id) => {
        if (id) void openConversation(id);
        else newConversation();
      }),
    ];
    return () => unlisten.forEach((p) => void p.then((fn) => fn()));
  }, [newConversation, openConversation, refreshList]);

  const sendAndClear = useCallback(() => {
    if (chat.busy || (!draft.trim() && files.attachments.length === 0)) return;
    if (!isReady(settings, keys)) {
      files.setError("Set the gateway URL, LiteLLM key, and model first.");
      setSettingsOpen(true);
      return;
    }
    void chat.send(draft, files.attachments);
    setDraft("");
    files.clear();
    files.setError(null);
    requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    });
  }, [chat, draft, files, keys, settings]);

  const remove = useCallback(
    async (id: string) => {
      await deleteConversation(id);
      if (chatRef.current.conversationId === id) newConversation();
      await refreshList();
      await emitConversationsChanged(id);
    },
    [newConversation, refreshList],
  );

  const capture = useCallback(async () => {
    const path = await native.captureRegion();
    if (!path) return;
    const bytes = await native.readCapture(path);
    await files.add(new Blob([bytes], { type: "image/png" }), true);
    inputRef.current?.focus();
  }, [files.add]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        if (settingsOpen) setSettingsOpen(false);
        else if (chatRef.current.busy) chatRef.current.stop();
      } else if (e.metaKey && e.key === "n") {
        e.preventDefault();
        newConversation();
      } else if (e.metaKey && e.key === ",") {
        e.preventDefault();
        setSettingsOpen((o) => !o);
      } else if (e.metaKey && e.key === "k") {
        e.preventDefault();
        config.update({ webSearch: !settings.webSearch });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [config, newConversation, settings.webSearch, settingsOpen]);

  // Follow the stream while the user is at the bottom.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !chat.busy) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [chat.messages, chat.busy]);

  const title = conversations.find((c) => c.id === chat.conversationId)?.title ?? "";
  const empty = chat.messages.length === 0;

  return (
    <div
      className="flex h-screen"
      style={{ background: "var(--qc-bg)" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={files.onDrop}
    >
      <Sidebar
        conversations={conversations}
        activeId={chat.conversationId}
        onSelect={(id) => void openConversation(id)}
        onNew={newConversation}
        onDelete={(id) => void remove(id)}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header data-tauri-drag-region className="flex h-[52px] shrink-0 items-center justify-center px-6">
          <span data-tauri-drag-region className="truncate text-[13px] font-medium" style={{ color: "var(--qc-fg-muted)" }}>
            {title}
          </span>
        </header>

        <div ref={scrollRef} className="qc-scroll min-h-0 flex-1 overflow-y-auto">
          {empty ? (
            <div className="flex h-full items-center justify-center pb-16">
              <h1 className="text-[24px] font-semibold" style={{ color: "var(--qc-fg)" }}>
                What can I help with?
              </h1>
            </div>
          ) : (
            <div className="mx-auto flex max-w-[720px] flex-col gap-6 px-6 pb-8 pt-2 text-[15px]">
              {chat.messages.map((m) => (
                <MessageView key={m.id} message={m} />
              ))}
            </div>
          )}
        </div>

        <div className="mx-auto w-full max-w-[768px] shrink-0 px-6 pb-5">
          {(files.error ?? loadError) && (
            <div className="px-2 pb-1.5 text-[12px]" style={{ color: "var(--qc-danger)" }}>
              {files.error ?? loadError}
            </div>
          )}
          <div
            className="rounded-[22px] shadow-[0_2px_12px_rgb(0_0_0/0.06)]"
            style={{ background: "var(--qc-bg)", border: "1px solid var(--qc-border)" }}
          >
            <Composer
              variant="main"
              inputRef={inputRef}
              draft={draft}
              onDraftChange={setDraft}
              attachments={files.attachments}
              onRemoveAttachment={files.remove}
              onPaste={files.onPaste}
              onSend={sendAndClear}
              onStop={chat.stop}
              onCapture={() => void capture()}
              onToggleSearch={() => config.update({ webSearch: !settings.webSearch })}
              onOpenSettings={() => setSettingsOpen(true)}
              busy={chat.busy}
              webSearch={settings.webSearch}
              searchAvailable={Boolean(keys.tavily)}
              model={settings.model}
              latencyMs={null}
            />
          </div>
        </div>
      </main>

      {settingsOpen && (
        <div
          className="fixed inset-0 z-10 flex items-center justify-center"
          style={{ background: "rgb(0 0 0 / 0.25)" }}
          onMouseDown={(e) => e.target === e.currentTarget && setSettingsOpen(false)}
        >
          <div
            className="qc-scroll max-h-[85vh] w-[640px] overflow-y-auto rounded-2xl pb-3 shadow-2xl"
            style={{ background: "var(--qc-bg)", border: "1px solid var(--qc-border)" }}
          >
            <SettingsView
              settings={settings}
              hasKeys={{ litellm: Boolean(keys.litellm), tavily: Boolean(keys.tavily) }}
              onSave={config.save}
              onClose={() => setSettingsOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
