import { openUrl } from "@tauri-apps/plugin-opener";
import { memo, useMemo, type ReactElement } from "react";
import ReactMarkdown, { type Components, type Options } from "react-markdown";
import remarkGfm from "remark-gfm";

import type { AssistantMessage, ChatMessage, SearchStep, TurnMetrics } from "../chat/types";
import type { Source } from "../tools/webSearch";
import { remarkCitations } from "./citations";
import { SearchIcon } from "./icons";

const markdownComponents: Components = {
  a: ({ href, title, className, children }) => (
    <a
      href={href}
      title={title}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        if (href) void openUrl(href);
      }}
    >
      {children}
    </a>
  ),
};

const NO_SOURCES: Source[] = [];

/** Memoised so finished answers do not re-render while a new one streams. */
const Markdown = memo(function Markdown({
  text,
  sources = NO_SOURCES,
}: {
  text: string;
  sources?: Source[];
}): ReactElement {
  const plugins = useMemo<Options["remarkPlugins"]>(() => [remarkGfm, [remarkCitations, sources]], [sources]);
  return (
    <div className="qc-md qc-selectable">
      <ReactMarkdown remarkPlugins={plugins} components={markdownComponents}>
        {text}
      </ReactMarkdown>
    </div>
  );
});

function domain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function StepLine({ step }: { step: SearchStep }): ReactElement {
  const label =
    step.status === "running"
      ? `Searching: ${step.query}`
      : step.status === "done"
        ? `Searched: ${step.query} · ${step.resultCount ?? 0} results`
        : `Search failed: ${step.error ?? step.query}`;
  return (
    <div
      className="flex items-center gap-1.5 text-[12.5px]"
      style={{ color: step.status === "error" ? "var(--qc-danger)" : "var(--qc-fg-muted)" }}
    >
      <SearchIcon width={13} height={13} />
      <span className={step.status === "running" ? "qc-shimmer" : "truncate"}>{label}</span>
    </div>
  );
}

function SourceChips({ sources }: { sources: Source[] }): ReactElement {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {sources.map((s, i) => (
        <button
          key={s.url}
          type="button"
          title={s.title}
          onClick={() => void openUrl(s.url)}
          className="max-w-[220px] truncate rounded-full px-2.5 py-0.5 text-[11.5px] hover:brightness-95"
          style={{ background: "var(--qc-bubble)", color: "var(--qc-fg-muted)" }}
        >
          {i + 1} · {domain(s.url)}
        </button>
      ))}
    </div>
  );
}

function formatTokens(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

/** Spike diagnostics: shows whether streaming, caching, and tool rounds work through the gateway. */
function MetricsLine({ m }: { m: TurnMetrics }): ReactElement {
  const parts = [
    m.firstTokenMs !== undefined ? `first token ${m.firstTokenMs} ms` : null,
    m.totalMs !== undefined ? `total ${(m.totalMs / 1000).toFixed(1)} s` : null,
    `in ${formatTokens(m.inputTokens)} · out ${formatTokens(m.outputTokens)}`,
    `cache read ${formatTokens(m.cacheReadTokens)} · write ${formatTokens(m.cacheWriteTokens)}`,
    m.rounds > 1 ? `${m.rounds} rounds` : null,
  ].filter(Boolean);
  return (
    <div className="mt-1.5 text-[10.5px]" style={{ color: "var(--qc-fg-faint)" }}>
      {parts.join(" · ")}
    </div>
  );
}

function AssistantView({ m }: { m: AssistantMessage }): ReactElement {
  const streaming = m.status === "streaming";
  const waiting = streaming && !m.text && m.steps.every((s) => s.status !== "running");
  return (
    <div className="min-w-0">
      {m.thinking && (
        <details className="mb-1.5 text-[12.5px]" style={{ color: "var(--qc-fg-muted)" }}>
          <summary className={`cursor-pointer select-none ${streaming && !m.text ? "qc-shimmer" : ""}`}>
            Thinking
          </summary>
          <div className="mt-1 whitespace-pre-wrap pl-3 qc-selectable" style={{ borderLeft: "2px solid var(--qc-border)" }}>
            {m.thinking}
          </div>
        </details>
      )}
      {m.steps.length > 0 && (
        <div className="mb-2 flex flex-col gap-0.5">
          {m.steps.map((s) => (
            <StepLine key={s.id} step={s} />
          ))}
        </div>
      )}
      {waiting && !m.thinking && <div className="qc-shimmer text-[13px]">Working…</div>}
      {m.text && <Markdown text={m.text} sources={m.sources} />}
      {m.sources.length > 0 && !streaming && <SourceChips sources={m.sources} />}
      {m.notice && (
        <div className="mt-1.5 text-[12.5px]" style={{ color: "var(--qc-fg-muted)" }}>
          {m.notice}
        </div>
      )}
      {m.status === "stopped" && (
        <div className="mt-1.5 text-[12px]" style={{ color: "var(--qc-fg-faint)" }}>
          Stopped.
        </div>
      )}
      {m.error && (
        <div className="mt-1.5 text-[12.5px] qc-selectable" style={{ color: "var(--qc-danger)" }}>
          {m.error}
        </div>
      )}
      {m.metrics && !streaming && <MetricsLine m={m.metrics} />}
    </div>
  );
}

export function MessageView({ message }: { message: ChatMessage }): ReactElement {
  if (message.role === "assistant") return <AssistantView m={message} />;
  return (
    <div className="flex flex-col items-end gap-1.5">
      {message.images.length > 0 && (
        <div className="flex flex-wrap justify-end gap-1.5">
          {message.images.map((img) => (
            <img
              key={img.previewUrl}
              src={img.previewUrl}
              alt=""
              className="max-h-28 max-w-[220px] rounded-xl object-cover"
              style={{ border: "1px solid var(--qc-border)" }}
            />
          ))}
        </div>
      )}
      {message.text && (
        <div
          className="max-w-[80%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 qc-selectable"
          style={{ background: "var(--qc-bubble)" }}
        >
          {message.text}
        </div>
      )}
    </div>
  );
}
