import { useLayoutEffect, type ClipboardEvent, type KeyboardEvent, type ReactElement, type ReactNode } from "react";

import type { PreparedImage } from "../images/prepare";
import { ArrowUpIcon, CloseIcon, CropIcon, GearIcon, GlobeIcon, StopIcon } from "./icons";

interface ComposerProps {
  draft: string;
  onDraftChange(value: string): void;
  attachments: PreparedImage[];
  onRemoveAttachment(index: number): void;
  onPaste(event: ClipboardEvent<HTMLElement>): void;
  onSend(): void;
  onStop(): void;
  onCapture(): void;
  onToggleSearch(): void;
  onOpenSettings(): void;
  /** Panel only: opens the conversation in the main window. */
  onOpenInWindow?: () => void;
  variant: "panel" | "main";
  busy: boolean;
  webSearch: boolean;
  searchAvailable: boolean;
  model: string;
  latencyMs: number | null;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
}

const MAX_INPUT_HEIGHT = 160;

function IconButton(props: {
  title: string;
  onClick(): void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <button
      type="button"
      title={props.title}
      aria-label={props.title}
      aria-pressed={props.active}
      disabled={props.disabled}
      onClick={props.onClick}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-35"
      style={{
        color: props.active ? "var(--qc-accent)" : "var(--qc-fg-muted)",
        background: props.active ? "color-mix(in srgb, var(--qc-accent) 14%, transparent)" : "transparent",
      }}
    >
      {props.children}
    </button>
  );
}

export function Composer(props: ComposerProps): ReactElement {
  const { inputRef, draft } = props;
  const canSend = draft.trim().length > 0 || props.attachments.length > 0;

  // Grow the text field with its content up to a limit, then scroll.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_INPUT_HEIGHT)}px`;
  }, [draft, inputRef]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === "Enter" && e.metaKey && props.onOpenInWindow && !canSend) {
      e.preventDefault();
      props.onOpenInWindow();
    } else if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!props.busy && canSend) props.onSend();
    }
  };

  return (
    <div className="px-3 pb-2.5 pt-2.5">
      {props.attachments.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2 px-1">
          {props.attachments.map((img, i) => (
            <div key={img.previewUrl} className="relative">
              <img
                src={img.previewUrl}
                alt=""
                className="h-14 w-14 rounded-lg object-cover"
                style={{ border: "1px solid var(--qc-border)" }}
              />
              <button
                type="button"
                title="Remove"
                aria-label="Remove image"
                onClick={() => props.onRemoveAttachment(i)}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full"
                style={{ background: "var(--qc-fg)", color: "var(--qc-surface-strong)" }}
              >
                <CloseIcon width={11} height={11} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-end gap-1">
        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          autoFocus
          spellCheck={false}
          placeholder={props.variant === "main" ? "Message Quickchat" : "Ask anything"}
          onChange={(e) => props.onDraftChange(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={props.onPaste}
          className="qc-scroll min-h-8 flex-1 resize-none bg-transparent px-2 py-1 text-[16px] leading-6 outline-none placeholder:text-[var(--qc-fg-faint)]"
          style={{ color: "var(--qc-fg)", cursor: "text", userSelect: "text" }}
        />
        <IconButton title="Screenshot (⌥⇧Space)" onClick={props.onCapture}>
          <CropIcon />
        </IconButton>
        <IconButton
          title={props.searchAvailable ? "Web search (⌘K)" : "Web search needs a Tavily key"}
          onClick={props.onToggleSearch}
          active={props.webSearch && props.searchAvailable}
          disabled={!props.searchAvailable}
        >
          <GlobeIcon />
        </IconButton>
        {props.busy ? (
          <button
            type="button"
            title="Stop (Esc)"
            aria-label="Stop"
            onClick={props.onStop}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
            style={{ background: "var(--qc-fg)", color: "var(--qc-surface-strong)" }}
          >
            <StopIcon />
          </button>
        ) : (
          <button
            type="button"
            title="Send (↩)"
            aria-label="Send"
            disabled={!canSend}
            onClick={props.onSend}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-30"
            style={{ background: "var(--qc-accent)", color: "white" }}
          >
            <ArrowUpIcon />
          </button>
        )}
      </div>
      <div className="mt-1 flex items-center justify-between px-2 text-[11px]" style={{ color: "var(--qc-fg-faint)" }}>
        <button type="button" onClick={props.onOpenSettings} className="flex items-center gap-1 hover:opacity-80">
          <GearIcon width={11} height={11} />
          <span className="max-w-[300px] truncate">{props.model || "Set up model"}</span>
        </button>
        <span className="flex items-center gap-3">
          {props.latencyMs !== null && <span title="Hotkey to visible panel">⌥Space {props.latencyMs} ms</span>}
          {props.onOpenInWindow && (
            <button type="button" onClick={props.onOpenInWindow} className="hover:opacity-80" title="Open in window (⌘O)">
              Open in window
            </button>
          )}
        </span>
      </div>
    </div>
  );
}
