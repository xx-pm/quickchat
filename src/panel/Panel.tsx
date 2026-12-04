import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";

import { useAttachments } from "../chat/useAttachments";
import { isReady, useChat } from "../chat/useChat";
import { recordPanelLatency } from "../lib/metrics";
import { native, onPanelShown, onScreenshotCaptured } from "../lib/native";
import { useAppConfig } from "../lib/useAppConfig";
import { Composer } from "./Composer";
import { MessageView } from "./MessageView";
import { SettingsView } from "./SettingsView";

/** A panel conversation idle for longer than this starts fresh on the next show (spec F4). */
const IDLE_RESET_MS = 30 * 60 * 1000;
/** Requested height while a conversation shows. Rust caps it at the panel's maximum height. */
const FULL_HEIGHT = 10_000;

export function Panel(): ReactElement {
  const config = useAppConfig();
  const { settings, keys } = config;
  const chat = useChat(settings, keys);
  const files = useAttachments();
  const [draft, setDraft] = useState("");
  const [view, setView] = useState<"chat" | "settings">("chat");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const chatRef = useRef(chat);
  chatRef.current = chat;

  useEffect(() => {
    void native.setHideOnBlur(settings.hideOnBlur);
  }, [settings.hideOnBlur]);

  const addCapture = useCallback(
    async (path: string) => {
      const bytes = await native.readCapture(path);
      await files.add(new Blob([bytes], { type: "image/png" }), true);
      inputRef.current?.focus();
    },
    [files.add],
  );

  // Native events: panel shown (focus, latency, idle reset) and hotkey screenshots.
  useEffect(() => {
    const unlisten = [
      onPanelShown((hotkeyMs) => {
        const c = chatRef.current;
        if (!c.busy && Date.now() - c.lastActivity() > IDLE_RESET_MS) c.reset();
        inputRef.current?.focus();
        if (hotkeyMs !== null) {
          // Two frames: the second runs after the panel has painted.
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              const ms = Date.now() - hotkeyMs;
              setLatencyMs(ms);
              recordPanelLatency(ms);
            }),
          );
        }
      }),
      onScreenshotCaptured((path) => void addCapture(path)),
    ];
    return () => unlisten.forEach((p) => void p.then((fn) => fn()));
  }, [addCapture]);

  const sendAndClear = useCallback(() => {
    if (chat.busy || (!draft.trim() && files.attachments.length === 0)) return;
    if (!isReady(settings, keys)) {
      files.setError("Set the gateway URL, LiteLLM key, and model first.");
      setView("settings");
      return;
    }
    void chat.send(draft, files.attachments);
    setDraft("");
    files.clear();
    files.setError(null);
  }, [chat, draft, files, keys, settings]);

  const capture = useCallback(async () => {
    await native.hidePanel();
    const path = await native.captureRegion();
    await native.showPanel();
    if (path) await addCapture(path);
  }, [addCapture]);

  const { reset } = chat;
  const { clear } = files;
  const newConversation = useCallback(() => {
    reset();
    clear();
    setView("chat");
  }, [reset, clear]);

  const toggleSearch = useCallback(() => config.update({ webSearch: !settings.webSearch }), [config, settings.webSearch]);

  const openInWindow = useCallback(() => void native.openMain(chat.conversationId), [chat.conversationId]);

  // Keyboard shortcuts inside the panel (spec section 7).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (chatRef.current.busy) chatRef.current.stop();
        else if (view === "settings") setView("chat");
        else void native.hidePanel();
      } else if (e.metaKey && e.key === "n") {
        e.preventDefault();
        newConversation();
      } else if (e.metaKey && e.key === ",") {
        e.preventDefault();
        setView((v) => (v === "settings" ? "chat" : "settings"));
      } else if (e.metaKey && e.key === "k") {
        e.preventDefault();
        toggleSearch();
      } else if (e.metaKey && e.key === "o") {
        e.preventDefault();
        openInWindow();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newConversation, toggleSearch, openInWindow, view]);

  const showChat = view === "chat" && chat.messages.length > 0;

  // Size the native window: to the content for the composer and settings, to the full height once
  // a conversation shows. Growing with a streaming answer resized the window on every chunk, and
  // the panel flickered. Rust caps the height and the message list scrolls.
  useLayoutEffect(() => {
    let frame: number | null = null;
    let lastHeight = 0;
    const measure = (): void => {
      frame = null;
      const height = showChat
        ? FULL_HEIGHT
        : (contentRef.current?.offsetHeight ?? 0) + (bottomRef.current?.offsetHeight ?? 0);
      if (height !== lastHeight) {
        lastHeight = height;
        void native.resizePanel(height);
      }
    };
    const observer = new ResizeObserver(() => {
      if (frame === null) frame = requestAnimationFrame(measure);
    });
    if (contentRef.current) observer.observe(contentRef.current);
    if (bottomRef.current) observer.observe(bottomRef.current);
    measure();
    return () => {
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [view, showChat]);

  // Follow the stream while the user is at the bottom.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !chat.busy) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) el.scrollTop = el.scrollHeight;
  }, [chat.messages, chat.busy]);

  return (
    <div
      className="flex h-screen flex-col overflow-hidden rounded-[16px]"
      style={{ background: "var(--qc-bg)" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={files.onDrop}
    >
      {view === "settings" && (
        <div ref={scrollRef} className="qc-scroll min-h-0 flex-1 overflow-y-auto">
          <div ref={contentRef}>
            <SettingsView
              settings={settings}
              hasKeys={{ litellm: Boolean(keys.litellm), tavily: Boolean(keys.tavily) }}
              onSave={config.save}
              onClose={() => setView("chat")}
            />
          </div>
        </div>
      )}
      {showChat && (
        <div ref={scrollRef} className="qc-scroll min-h-0 flex-1 overflow-y-auto">
          <div ref={contentRef} className="flex flex-col gap-4 px-5 pb-1 pt-4">
            {chat.messages.map((m) => (
              <MessageView key={m.id} message={m} />
            ))}
          </div>
        </div>
      )}
      <div ref={bottomRef} className="shrink-0">
        {(showChat || view === "settings") && <div className="mx-4 h-px" style={{ background: "var(--qc-border)" }} />}
        {files.error && (
          <div className="px-5 pt-2 text-[12px]" style={{ color: "var(--qc-danger)" }}>
            {files.error}
          </div>
        )}
        <Composer
          variant="panel"
          inputRef={inputRef}
          draft={draft}
          onDraftChange={setDraft}
          attachments={files.attachments}
          onRemoveAttachment={files.remove}
          onPaste={files.onPaste}
          onSend={sendAndClear}
          onStop={chat.stop}
          onCapture={() => void capture()}
          onToggleSearch={toggleSearch}
          onOpenSettings={() => setView((v) => (v === "settings" ? "chat" : "settings"))}
          onOpenInWindow={openInWindow}
          busy={chat.busy}
          webSearch={settings.webSearch}
          searchAvailable={Boolean(keys.tavily)}
          model={settings.model}
          latencyMs={latencyMs}
        />
      </div>
    </div>
  );
}
