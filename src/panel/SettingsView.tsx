import { useEffect, useState, type ReactElement, type ReactNode } from "react";

import { buildParams } from "../chat/runTurn";
import { readPanelLatencies, summarise } from "../lib/metrics";
import { native } from "../lib/native";
import type { Effort, Settings, Transport } from "../lib/settings";
import { createGatewayClient, listGatewayModels } from "../model/gateway";

interface SettingsViewProps {
  settings: Settings;
  onSave(settings: Settings, keys: { litellm?: string; tavily?: string }): Promise<void>;
  onClose(): void;
  hasKeys: { litellm: boolean; tavily: boolean };
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }): ReactElement {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[12px] font-medium" style={{ color: "var(--qc-fg-muted)" }}>
        {label}
      </span>
      {children}
      {hint && (
        <span className="text-[11px]" style={{ color: "var(--qc-fg-faint)" }}>
          {hint}
        </span>
      )}
    </label>
  );
}

const inputClass = "rounded-lg px-2.5 py-1.5 text-[13px] outline-none";
const inputStyle = { background: "var(--qc-bubble)", color: "var(--qc-fg)", cursor: "text", userSelect: "text" } as const;

// Segmented buttons instead of native <select>: a native menu would take key focus and hide the panel.
function Segmented<T extends string>(props: { value: T; options: T[]; onChange(value: T): void }): ReactElement {
  return (
    <div className="flex gap-1">
      {props.options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => props.onChange(o)}
          className="rounded-md px-2.5 py-1 text-[12px]"
          style={{
            background: props.value === o ? "var(--qc-accent)" : "var(--qc-bubble)",
            color: props.value === o ? "white" : "var(--qc-fg)",
          }}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function Toggle(props: { label: string; checked: boolean; onChange(value: boolean): void }): ReactElement {
  return (
    <label className="flex items-center gap-2 text-[12.5px]">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.label}
    </label>
  );
}

export function SettingsView(props: SettingsViewProps): ReactElement {
  const [draft, setDraft] = useState<Settings>(props.settings);
  const [litellmKey, setLitellmKey] = useState("");
  const [tavilyKey, setTavilyKey] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState<string>("");
  const latency = summarise(readPanelLatencies());

  useEffect(() => setDraft(props.settings), [props.settings]);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]): void =>
    setDraft((d) => ({ ...d, [key]: value }));

  const keyForRequests = async (): Promise<string | null> =>
    litellmKey.trim() || (await native.getSecret("litellm_key"));

  const loadModels = async (): Promise<void> => {
    setStatus("Loading models…");
    try {
      const key = await keyForRequests();
      if (!key) throw new Error("Enter the LiteLLM key first.");
      const list = await listGatewayModels(draft, key);
      setModels(list);
      setStatus(`${list.length} models.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    }
  };

  // M0 check: does a request with the Claude fields (effort, thinking summary, caching) pass the gateway?
  const testRequest = async (): Promise<void> => {
    setStatus("Testing…");
    const started = performance.now();
    try {
      const key = await keyForRequests();
      if (!key) throw new Error("Enter the LiteLLM key first.");
      const client = createGatewayClient(draft, key);
      const params = buildParams(draft, [{ role: "user", content: "Reply with the single word OK." }], []);
      const stream = client.messages.stream({ ...params, max_tokens: 2048 });
      const msg = await stream.finalMessage();
      const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      const thinking = msg.content.some((b) => b.type === "thinking");
      setStatus(
        `OK in ${Math.round(performance.now() - started)} ms · model ${msg.model} · stop ${msg.stop_reason} · ` +
          `thinking block ${thinking ? "yes" : "no"} · cache read ${msg.usage.cache_read_input_tokens ?? 0} · ` +
          `answer "${text.trim().slice(0, 40)}"`,
      );
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    }
  };

  const save = async (): Promise<void> => {
    try {
      await props.onSave(draft, {
        litellm: litellmKey.trim() || undefined,
        tavily: tavilyKey.trim() || undefined,
      });
      setLitellmKey("");
      setTavilyKey("");
      props.onClose();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="flex flex-col gap-3 px-5 pb-1 pt-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[14px] font-semibold">Settings</h2>
        <span className="text-[11px]" style={{ color: "var(--qc-fg-faint)" }}>
          Esc closes without saving
        </span>
      </div>

      <Field label="LiteLLM gateway URL" hint="Base URL without /v1">
        <input
          className={inputClass}
          style={inputStyle}
          value={draft.gatewayUrl}
          placeholder="https://llm.example.com"
          onChange={(e) => set("gatewayUrl", e.target.value)}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="LiteLLM virtual key" hint={props.hasKeys.litellm ? "Saved in Keychain. Leave empty to keep." : "Stored in the macOS Keychain."}>
          <input type="password" className={inputClass} style={inputStyle} value={litellmKey} onChange={(e) => setLitellmKey(e.target.value)} />
        </Field>
        <Field label="Tavily API key" hint={props.hasKeys.tavily ? "Saved in Keychain. Leave empty to keep." : "Needed for web search."}>
          <input type="password" className={inputClass} style={inputStyle} value={tavilyKey} onChange={(e) => setTavilyKey(e.target.value)} />
        </Field>
      </div>

      <Field label="Model" hint="Alias as configured in LiteLLM">
        <div className="flex gap-2">
          <input
            className={`${inputClass} flex-1`}
            style={inputStyle}
            value={draft.model}
            placeholder="e.g. claude-opus-5-5"
            onChange={(e) => set("model", e.target.value)}
          />
          <button type="button" onClick={() => void loadModels()} className="rounded-lg px-2.5 text-[12px]" style={{ background: "var(--qc-bubble)" }}>
            Load list
          </button>
        </div>
      </Field>
      {models.length > 0 && (
        <div className="qc-scroll flex max-h-24 flex-wrap gap-1 overflow-y-auto">
          {models.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => set("model", m)}
              className="rounded-md px-2 py-0.5 text-[11.5px]"
              style={{
                background: draft.model === m ? "var(--qc-accent)" : "var(--qc-bubble)",
                color: draft.model === m ? "white" : "var(--qc-fg)",
              }}
            >
              {m}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Reasoning effort (Claude)">
          <Segmented<Effort> value={draft.effort} options={["low", "medium", "high"]} onChange={(v) => set("effort", v)} />
        </Field>
        <Field label="HTTP transport" hint="tauri: no CORS needed">
          <Segmented<Transport> value={draft.transport} options={["tauri", "webview"]} onChange={(v) => set("transport", v)} />
        </Field>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        <Toggle label="Hide panel on blur" checked={draft.hideOnBlur} onChange={(v) => set("hideOnBlur", v)} />
        <Toggle label="Web search" checked={draft.webSearch} onChange={(v) => set("webSearch", v)} />
        <Toggle label="Send effort" checked={draft.sendEffort} onChange={(v) => set("sendEffort", v)} />
        <Toggle label="Thinking summary" checked={draft.sendThinkingSummary} onChange={(v) => set("sendThinkingSummary", v)} />
        <Toggle label="Prompt caching" checked={draft.sendPromptCaching} onChange={(v) => set("sendPromptCaching", v)} />
      </div>

      <Field label="System prompt" hint="Optional. Empty uses the built-in short-answer prompt.">
        <textarea
          rows={2}
          className={`${inputClass} resize-none`}
          style={inputStyle}
          value={draft.systemPrompt}
          onChange={(e) => set("systemPrompt", e.target.value)}
        />
      </Field>

      <div className="text-[11px]" style={{ color: "var(--qc-fg-faint)" }}>
        {latency
          ? `Hotkey → panel: median ${latency.median} ms · p95 ${latency.p95} ms · max ${latency.max} ms (${latency.count} samples)`
          : "Hotkey → panel: no samples yet"}
      </div>

      {status && (
        <div className="rounded-lg px-2.5 py-1.5 text-[12px] qc-selectable" style={{ background: "var(--qc-bubble)" }}>
          {status}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => void testRequest()} className="rounded-lg px-3 py-1.5 text-[12.5px]" style={{ background: "var(--qc-bubble)" }}>
          Test request
        </button>
        <button type="button" onClick={() => void save()} className="rounded-lg px-3 py-1.5 text-[12.5px] text-white" style={{ background: "var(--qc-accent)" }}>
          Save
        </button>
      </div>
    </div>
  );
}
