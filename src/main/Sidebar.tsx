import { useState, type ReactElement } from "react";

import type { ConversationSummary } from "../store/conversations";
import { CloseIcon } from "../panel/icons";

interface SidebarProps {
  conversations: ConversationSummary[];
  activeId: string | null;
  onSelect(id: string): void;
  onNew(): void;
  onDelete(id: string): void;
}

const DAY = 24 * 60 * 60 * 1000;

function groupLabel(updatedAt: number, now: Date): string {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (updatedAt >= startOfToday) return "Today";
  if (updatedAt >= startOfToday - DAY) return "Yesterday";
  if (updatedAt >= startOfToday - 7 * DAY) return "Previous 7 days";
  if (updatedAt >= startOfToday - 30 * DAY) return "Previous 30 days";
  return "Older";
}

export function groupConversations(list: ConversationSummary[], now = new Date()): [string, ConversationSummary[]][] {
  const groups = new Map<string, ConversationSummary[]>();
  for (const c of list) {
    const label = groupLabel(c.updatedAt, now);
    groups.set(label, [...(groups.get(label) ?? []), c]);
  }
  return [...groups.entries()];
}

function NewChatIcon(): ReactElement {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

export function Sidebar(props: SidebarProps): ReactElement {
  // Two-step delete: the first click arms the button, the second deletes.
  const [armed, setArmed] = useState<string | null>(null);

  return (
    <aside className="flex w-[260px] shrink-0 flex-col" style={{ background: "var(--qc-sidebar)", borderRight: "1px solid var(--qc-border)" }}>
      {/* Title bar area: the traffic lights sit at the left; the rest drags the window. */}
      <div data-tauri-drag-region className="flex h-[52px] shrink-0 items-center justify-end px-3">
        <button
          type="button"
          title="New chat (⌘N)"
          aria-label="New chat"
          onClick={props.onNew}
          className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--qc-hover)]"
          style={{ color: "var(--qc-fg-muted)" }}
        >
          <NewChatIcon />
        </button>
      </div>
      <nav className="qc-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {props.conversations.length === 0 && (
          <p className="px-3 pt-2 text-[12.5px]" style={{ color: "var(--qc-fg-faint)" }}>
            No chats yet.
          </p>
        )}
        {groupConversations(props.conversations).map(([label, items]) => (
          <section key={label} className="mb-3">
            <h3 className="px-3 pb-1 pt-2 text-[11.5px] font-medium" style={{ color: "var(--qc-fg-faint)" }}>
              {label}
            </h3>
            {items.map((c) => {
              const active = c.id === props.activeId;
              return (
                <div
                  key={c.id}
                  className="group relative flex items-center rounded-lg"
                  style={{ background: active ? "var(--qc-hover)" : undefined }}
                  onMouseLeave={() => armed === c.id && setArmed(null)}
                >
                  <button
                    type="button"
                    onClick={() => props.onSelect(c.id)}
                    className="min-w-0 flex-1 truncate rounded-lg px-3 py-1.5 text-left text-[13.5px] hover:bg-[var(--qc-hover)]"
                    style={{ color: "var(--qc-fg)" }}
                    title={c.title}
                  >
                    {c.title}
                  </button>
                  <button
                    type="button"
                    title={armed === c.id ? "Click again to delete" : "Delete chat"}
                    aria-label="Delete chat"
                    onClick={() => {
                      if (armed === c.id) {
                        setArmed(null);
                        props.onDelete(c.id);
                      } else {
                        setArmed(c.id);
                      }
                    }}
                    className={`absolute right-1 flex h-6 items-center justify-center rounded-md px-1.5 text-[11px] ${armed === c.id ? "" : "opacity-0 group-hover:opacity-100"}`}
                    style={{
                      background: armed === c.id ? "var(--qc-danger)" : "var(--qc-sidebar)",
                      color: armed === c.id ? "white" : "var(--qc-fg-muted)",
                    }}
                  >
                    {armed === c.id ? "Delete" : <CloseIcon width={12} height={12} />}
                  </button>
                </div>
              );
            })}
          </section>
        ))}
      </nav>
    </aside>
  );
}
